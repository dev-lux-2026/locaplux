export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { calculateDeliveryForProduct } from "@/lib/delivery";

const stripeSecret = process.env.STRIPE_SECRET_KEY;

if (!stripeSecret) {
  throw new Error("Missing STRIPE_SECRET_KEY environment variable");
}

const stripe = new Stripe(stripeSecret);

export async function POST(req: Request) {
  try {
    const sessionUser = await getServerSession(authOptions);

    if (!sessionUser?.user?.id) {
      return NextResponse.json(
        { error: "Non autorisé. Veuillez vous connecter." },
        { status: 401 }
      );
    }

    const buyerUserId = sessionUser.user.id;
    const body = await req.json();
    const { cart, customer, fulfillmentMode } = body || {};

    if (!Array.isArray(cart) || cart.length === 0) {
      return NextResponse.json({ error: "Panier vide" }, { status: 400 });
    }

    const item = cart[0];
    if (!item?.id) {
      return NextResponse.json({ error: "Article invalide" }, { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id: item.id },
      select: {
        id: true,
        name: true,
        prix_locaplux: true,
        partnerId: true,
        pickup_available: true,
        delivery_available: true,
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: `Produit introuvable : ${item.id}` },
        { status: 404 }
      );
    }

    const requestedMode =
      fulfillmentMode === "pickup" || fulfillmentMode === "delivery"
        ? fulfillmentMode
        : product.delivery_available
        ? "delivery"
        : "pickup";

    if (requestedMode === "pickup" && !product.pickup_available) {
      return NextResponse.json(
        { error: "Le retrait sur place n'est pas disponible pour ce produit." },
        { status: 400 }
      );
    }

    if (requestedMode === "delivery" && !product.delivery_available) {
      return NextResponse.json(
        { error: "La livraison n'est pas disponible pour ce produit." },
        { status: 400 }
      );
    }

    const productPrice = Number(product.prix_locaplux || 0);
    const quantity = Math.max(1, Number(item.quantity || 1));

    const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      {
        price_data: {
          currency: "eur",
          product_data: {
            name: product.name,
            images: Array.isArray(item.images) ? item.images.slice(0, 8) : [],
          },
          unit_amount: Math.round(productPrice * 100),
        },
        quantity,
      },
    ];

    let deliveryPrice = 0;
    let orderAddress = {
      street: customer?.street || null,
      number: customer?.number || null,
      postal: customer?.postal || null,
      city: customer?.city || null,
      country: customer?.country || null,
    };

    if (requestedMode === "delivery") {
      const deliveryResult = await calculateDeliveryForProduct({
        productId: product.id,
        userId: buyerUserId,
        customAddress: customer || null,
      });

      if (!deliveryResult.ok) {
        return NextResponse.json(
          { error: deliveryResult.error, code: deliveryResult.code },
          { status: deliveryResult.status }
        );
      }

      deliveryPrice = deliveryResult.quote.price;
      orderAddress = {
        street: deliveryResult.quote.address.street || null,
        number: deliveryResult.quote.address.number || null,
        postal: deliveryResult.quote.address.postal || null,
        city: deliveryResult.quote.address.city || null,
        country: deliveryResult.quote.address.country || null,
      };

      line_items.push({
        price_data: {
          currency: "eur",
          product_data: {
            name: `Livraison vers ${deliveryResult.quote.destinationLabel} (${deliveryResult.quote.distanceKm} km)`,
          },
          unit_amount: Math.round(deliveryPrice * 100),
        },
        quantity: 1,
      });
    } else {
      // Retrait sur place : 0 € de livraison, adresse acheteur conservée depuis son profil
      const buyer = await prisma.user.findUnique({
        where: { id: buyerUserId },
        select: {
          street: true,
          number: true,
          postal: true,
          city: true,
          country: true,
        },
      });
      if (buyer) {
        orderAddress = {
          street: buyer.street || null,
          number: buyer.number || null,
          postal: buyer.postal || null,
          city: buyer.city || null,
          country: buyer.country || null,
        };
      }
    }

    const order = await prisma.order.create({
      data: {
        userId: buyerUserId,
        partnerId: product.partnerId,
        status: "pending",
        total: Math.round(productPrice * quantity + deliveryPrice),
        street: orderAddress.street,
        number: orderAddress.number,
        postal: orderAddress.postal,
        city: orderAddress.city,
        country: orderAddress.country,
      },
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_URL ||
      process.env.NEXTAUTH_URL ||
      "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items,
      mode: "payment",
      success_url: `${baseUrl}/success`,
      cancel_url: `${baseUrl}/cancel`,
      metadata: {
        orderId: order.id,
        fulfillmentMode: requestedMode,
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("Erreur /api/checkout:", err);
    return NextResponse.json(
      { error: "Impossible de créer la commande" },
      { status: 500 }
    );
  }
}