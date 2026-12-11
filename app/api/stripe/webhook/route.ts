import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const preferredRegion = "auto";
export const maxDuration = 300;

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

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

function parseOrderIds(session: {
  metadata?: Record<string, string> | null;
}): string[] {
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

/**
 * Calcule dynamiquement le taux de TVA applicable selon la situation fiscale
 * et la déclaration du partenaire (jamais figé à 17 %).
 */
function resolveDynamicVatRate(partner: {
  country?: string | null;
  vat?: string | null;
  preferences?: unknown;
}): { vatRate: number; regime: string; countryCode: string } {
  const prefs =
    partner.preferences &&
    typeof partner.preferences === "object" &&
    !Array.isArray(partner.preferences)
      ? (partner.preferences as Record<string, any>)
      : {};

  const dac7 = prefs?.onboardingCompliance?.dac7 || {};
  const declarationStatus: string =
    typeof dac7.vatDeclarationStatus === "string"
      ? dac7.vatDeclarationStatus
      : "standard_eu";

  const rawCountry = (
    partner.vat?.slice(0, 2) ||
    partner.country ||
    "LU"
  )
    .trim()
    .toUpperCase();

  const countryMap: Record<string, string> = {
    LUXEMBOURG: "LU",
    BELGIQUE: "BE",
    BELGIUM: "BE",
    FRANCE: "FR",
    ALLEMAGNE: "DE",
    GERMANY: "DE",
    "PAYS-BAS": "NL",
    NETHERLANDS: "NL",
    ITALIE: "IT",
    ITALY: "IT",
    ESPAGNE: "ES",
    SPAIN: "ES",
    PORTUGAL: "PT",
    AUTRICHE: "AT",
    AUSTRIA: "AT",
  };

  const countryCode = /^[A-Z]{2}$/.test(rawCountry)
    ? rawCountry
    : countryMap[rawCountry] || "LU";

  // Régimes d'exonération / autoliquidation déclarés
  if (
    declarationStatus === "reverse_charge" ||
    declarationStatus === "exempt_small_business"
  ) {
    return { vatRate: 0, regime: declarationStatus, countryCode };
  }

  // Taux standard indicatif par pays UE selon la situation/déclaration du vendeur
  const euStandardRates: Record<string, number> = {
    LU: 0.17,
    BE: 0.21,
    FR: 0.2,
    DE: 0.19,
    NL: 0.21,
    IT: 0.22,
    ES: 0.21,
    PT: 0.23,
    AT: 0.2,
    DK: 0.25,
    SE: 0.25,
    FI: 0.255,
    IE: 0.23,
    PL: 0.23,
    CZ: 0.21,
    SK: 0.23,
    HU: 0.27,
    RO: 0.19,
    BG: 0.2,
    HR: 0.25,
    SI: 0.22,
    CY: 0.19,
    MT: 0.18,
    EE: 0.22,
    LV: 0.21,
    LT: 0.21,
    EL: 0.24,
    GR: 0.24,
  };

  const vatRate = euStandardRates[countryCode] ?? 0;
  return { vatRate, regime: declarationStatus, countryCode };
}

async function cancelPendingOrdersAndRestoreStock(orderIds: string[]) {
  if (!orderIds.length) return;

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
          status: "confirmed",
          paidAt: new Date(),
          paymentIntentId,
          total: orderTotal,
          commissionRate,
          commissionAmount,
          partnerAmount,
        },
      });

      const existingCommission = await prisma.commission.findUnique({
        where: { orderId: updatedOrder.id },
      });

      if (!existingCommission) {
        await prisma.commission.create({
          data: {
            orderId: updatedOrder.id,
            partnerId: updatedOrder.partnerId,
            commissionRate,
            commissionAmount,
          },
        });
      }

      const { vatRate, regime, countryCode } = resolveDynamicVatRate(
        order.partner
      );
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
            vatRate,
            vatRegime: regime,
            taxCountryCode: countryCode,
            dynamicTax: true,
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
    await cancelPendingOrdersAndRestoreStock(orderIds);
    return NextResponse.json({ received: true });
  }

  // 1c) Échec de paiement -> restitution du stock des commandes encore en attente
  if (event.type === "payment_intent.payment_failed") {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    const orderIds = parseOrderIds(paymentIntent);
    await cancelPendingOrdersAndRestoreStock(orderIds);
    return NextResponse.json({ received: true });
  }

  // 2) Abonnements PRO
  if (event.type === "customer.subscription.created") {
    const subscription = event.data.object as any;

    if (subscription.customer_email) {
      await prisma.user.updateMany({
        where: { email: subscription.customer_email },
        data: { status: "active" },
      });
    }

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