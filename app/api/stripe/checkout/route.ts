export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      items,
      customer: {
        firstName,
        lastName,
        email,
        phone,
        street,
        number,
        postal,
        city,
        country,
      },
    } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Panier vide" }, { status: 400 });
    }

    if (!firstName || !lastName || !email || !phone) {
      return NextResponse.json(
        { error: "Informations client incomplètes" },
        { status: 400 }
      );
    }

    for (const item of items) {
      const qty = Number(item?.quantity ?? 0);
      if (!item?.productId || !Number.isInteger(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "Quantité ou produit invalide dans le panier" },
          { status: 400 }
        );
      }
    }

    const productIds = items.map((i: any) => i.productId);

    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { partner: true },
    });

    for (const item of items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) {
        return NextResponse.json(
          { error: `Produit introuvable : ${item.productId}` },
          { status: 400 }
        );
      }

      if (!product.active || product.status !== "approved") {
        return NextResponse.json(
          { error: `Le produit "${product.name}" n'est plus disponible.` },
          { status: 400 }
        );
      }

      if (product.stock < item.quantity) {
        return NextResponse.json(
          {
            error: `Stock insuffisant pour ${product.name}. Stock actuel : ${product.stock}`,
          },
          { status: 400 }
        );
      }
    }

    const partner = products[0].partner;

    if (!partner?.stripeAccountId) {
      return NextResponse.json(
        { error: "Partenaire non configuré pour les paiements" },
        { status: 400 }
      );
    }

    const grossTotal = items.reduce((sum: number, i: any) => {
      const product = products.find((p) => p.id === i.productId)!;
      const price = product.prix_locaplux ?? 0;
      return sum + price * i.quantity;
    }, 0);

    const commissionRate = products.every((p) => p.isFree)
      ? 0
      : partner.commissionRate ?? 0.12;

    const commissionAmount = Math.round(grossTotal * commissionRate * 100) / 100;
    const partnerAmount = Math.round((grossTotal - commissionAmount) * 100) / 100;

    // Transaction atomique : réservation/décrémentation du stock + création de la commande
    const order = await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const qty = Number(item.quantity);
        const updated = await tx.product.updateMany({
          where: {
            id: item.productId,
            active: true,
            status: "approved",
            stock: { gte: qty },
          },
          data: {
            stock: { decrement: qty },
          },
        });

        if (updated.count === 0) {
          throw new Error(`OUT_OF_STOCK:${item.productId}`);
        }
      }

      return tx.order.create({
        data: {
          user: { connect: { id: partner.id } },
          partner: { connect: { id: partner.id } },
          total: grossTotal,
          status: "pending",
          commissionRate,
          commissionAmount,
          partnerAmount,
          street,
          number,
          postal,
          city,
          country,
          items: {
            create: items.map((i: any) => ({
              product: { connect: { id: i.productId } },
              quantity: i.quantity,
              price:
                products.find((p) => p.id === i.productId)!.prix_locaplux ?? 0,
            })),
          },
        },
      });
    });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: email,
      metadata: {
        orderId: order.id,
      },
      line_items: items.map((i: any) => {
        const product = products.find((p) => p.id === i.productId)!;
        const price = product.prix_locaplux ?? 0;

        return {
          price_data: {
            currency: "eur",
            product_data: {
              name: product.name,
            },
            unit_amount: Math.round(price * 100),
          },
          quantity: i.quantity,
        };
      }),
      payment_intent_data: {
        application_fee_amount: Math.round(commissionAmount * 100),
        transfer_data: {
          destination: partner.stripeAccountId,
        },
      },
      success_url: `${process.env.NEXTAUTH_URL}/success?orderId=${order.id}`,
      cancel_url: `${process.env.NEXTAUTH_URL}/checkout?cancelled=true`,
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    if (typeof err?.message === "string" && err.message.startsWith("OUT_OF_STOCK:")) {
      const prodId = err.message.replace("OUT_OF_STOCK:", "");
      return NextResponse.json(
        { error: `Stock insuffisant ou produit indisponible (${prodId}).` },
        { status: 400 }
      );
    }

    console.error(err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}