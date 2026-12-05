import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";

// --- Next.js 14 / Vercel Route Config ---
export const dynamic = "force-dynamic";     // Stripe webhook = dynamique obligatoire
export const runtime = "nodejs";            // Stripe nécessite Node.js runtime
export const preferredRegion = "auto";      // Région automatique
export const maxDuration = 300;             // Permet les webhooks longs

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

// Buffer helper
async function buffer(readable: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  const reader = readable.getReader();
  let done = false;
  let value: Uint8Array | undefined;

  while (!done) {
    ({ done, value } = await reader.read());
    if (value) chunks.push(value);
  }

  return Buffer.concat(chunks);
}

function parseOrderIds(session: Stripe.Checkout.Session): string[] {
  const rawList = session.metadata?.orderIds;
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        return parsed.map(String).filter(Boolean);
      }
    } catch {
      return rawList
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (session.metadata?.orderId) {
    return [String(session.metadata.orderId)];
  }

  return [];
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "stripe";
  const allowed = rateLimit(ip);
  if (allowed === false) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const buf = await buffer(req.body!);
  const signature = req.headers.get("stripe-signature")!;

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      buf,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("Invalid signature", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // 1) Paiement d'une commande (mono-vendeur ou multi-vendeurs)
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderIds = parseOrderIds(session);
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id || null;
    const transferGroup = session.metadata?.transferGroup || undefined;

    if (!orderIds.length) {
      return NextResponse.json({ error: "Missing orderId(s)" }, { status: 400 });
    }

    let chargeId: string | undefined;
    if (paymentIntentId) {
      try {
        const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (typeof pi.latest_charge === "string") {
          chargeId = pi.latest_charge;
        }
      } catch (err) {
        console.error("Unable to retrieve PaymentIntent charge:", err);
      }
    }

    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      include: {
        items: { include: { product: true } },
        partner: true,
      },
    });

    if (!orders.length) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    for (const order of orders) {
      // Idempotence : ne traiter que les commandes encore en attente ("pending")
      if (order.status !== "pending") {
        continue;
      }

      const itemsSubtotal = order.items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );

      const orderTotal = Math.round(
        typeof order.total === "number" && order.total >= itemsSubtotal
          ? order.total
          : itemsSubtotal
      );

      const commissionRate =
        order.commissionRate ?? order.partner.commissionRate ?? 0.12;

      const commissionAmount =
        order.commissionAmount ??
        Math.round(itemsSubtotal * commissionRate * 100) / 100;

      const partnerAmount =
        order.partnerAmount ??
        Math.round((orderTotal - commissionAmount) * 100) / 100;

      // Ventilation Stripe individuelle vers CE vendeur uniquement
      const partnerAmountCents = Math.round(partnerAmount * 100);
      if (partnerAmountCents > 0 && order.partner?.stripeAccountId) {
        await stripe.transfers.create(
          {
            amount: partnerAmountCents,
            currency: "eur",
            destination: order.partner.stripeAccountId,
            ...(transferGroup ? { transfer_group: transferGroup } : {}),
            ...(chargeId ? { source_transaction: chargeId } : {}),
            metadata: {
              orderId: order.id,
              partnerId: order.partnerId,
            },
          },
          {
            idempotencyKey: `transfer_order_${order.id}`,
          }
        );
      }

      const updatedOrder = await prisma.order.update({
        where: { id: order.id },
        data: {
          paidAt: new Date(),
          paymentIntentId,
          total: orderTotal,
          commissionRate,
          commissionAmount,
          partnerAmount,
        },
      });

      await prisma.commission.create({
        data: {
          orderId: updatedOrder.id,
          partnerId: updatedOrder.partnerId,
          commissionRate,
          commissionAmount,
        },
      });

      const vatRate = 0.17;
      const vat = Math.round(commissionAmount * vatRate * 100) / 100;
      const totalInvoice = Math.round((commissionAmount + vat) * 100) / 100;

      await prisma.invoice.create({
        data: {
          partnerId: updatedOrder.partnerId,
          type: "commission",
          amount: commissionAmount,
          vat,
          total: totalInvoice,
          createdAt: new Date(),
          paid: true,
          metadata: {
            orderId: updatedOrder.id,
            paymentIntentId,
          },
        },
      });
    }

    return NextResponse.json({ received: true });
  }

  // 1b) Session expirée -> restitution du stock uniquement des commandes encore en attente
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderIds = parseOrderIds(session);

    if (orderIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        const pendingOrders = await tx.order.findMany({
          where: {
            id: { in: orderIds },
            status: "pending",
          },
          include: { items: true },
        });

        for (const order of pendingOrders) {
          for (const item of order.items) {
            await tx.product.update({
              where: { id: item.productId },
              data: {
                stock: { increment: item.quantity },
                active: true,
              },
            });
          }

          await tx.order.update({
            where: { id: order.id },
            data: { status: "cancelled" },
          });
        }
      });
    }

    return NextResponse.json({ received: true });
  }

  // 2) Abonnements PRO
  if (event.type === "customer.subscription.created") {
    const subscription = event.data.object as any;

    await prisma.user.updateMany({
      where: { email: subscription.customer_email },
      data: { status: "active" },
    });

    return NextResponse.json({ received: true });
  }

  if (event.type === "customer.subscription.deleted") {
    const subscription = event.data.object as any;

    await prisma.user.updateMany({
      where: { stripeAccountId: subscription.id },
      data: { status: "paused" },
    });

    return NextResponse.json({ received: true });
  }

  return NextResponse.json({ received: true });
}