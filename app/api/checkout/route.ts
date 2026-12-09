export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

type CheckoutItemInput = {
  productId: string;
  quantity: number;
  deliveryMode?: "pickup" | "delivery";
  deliveryPrice?: number;
  deliveryDistanceKm?: number | null;
  deliveryDistance?: number | null;
};

function toSafeDistanceKm(source: any): number {
  const raw = source?.deliveryDistanceKm ?? source?.deliveryDistance ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 10) / 10 : 0;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const rawItems: CheckoutItemInput[] = Array.isArray(body?.items)
      ? body.items
      : Array.isArray(body?.cart)
      ? body.cart.map((c: any) => ({
          productId: c.productId || c.id || c._id,
          quantity: Number(c.quantity || 1),
          deliveryMode: c.deliveryMode || "pickup",
          deliveryPrice: Number(c.deliveryPrice || 0),
          deliveryDistanceKm: toSafeDistanceKm(c),
        }))
      : [];

    const customer = body?.customer || {};
    const {
      firstName,
      lastName,
      email,
      phone,
      street,
      number,
      postal,
      city,
      country,
    } = customer;

    if (!rawItems.length) {
      return NextResponse.json({ error: "Panier vide" }, { status: 400 });
    }

    if (!firstName || !lastName || !email || !phone) {
      return NextResponse.json(
        { error: "Informations client incomplètes" },
        { status: 400 }
      );
    }

    // 1. Résoudre l'acheteur connecté (OrderBuyer -> Order.user)
    let buyerUser = null;

    if (body?.buyerId) {
      buyerUser = await prisma.user.findUnique({
        where: { id: String(body.buyerId) },
      });
    }

    if (!buyerUser && email) {
      buyerUser = await prisma.user.findUnique({
        where: { email: String(email).trim().toLowerCase() },
      });
    }

    if (!buyerUser) {
      return NextResponse.json(
        { error: "Compte acheteur introuvable. Veuillez vous reconnecter." },
        { status: 401 }
      );
    }

    // 2. Charger tous les produits et leurs partenaires (User) respectifs
    const productIds = Array.from(
      new Set(rawItems.map((i) => String(i.productId)).filter(Boolean))
    );

    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { partner: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of rawItems) {
      const product = productMap.get(item.productId);
      if (!product) {
        return NextResponse.json(
          { error: `Produit introuvable : ${item.productId}` },
          { status: 400 }
        );
      }

      if (!product.active || product.status !== "approved") {
        return NextResponse.json(
          { error: `Le produit ${product.name} n'est plus disponible.` },
          { status: 400 }
        );
      }

      if (!product.partner?.stripeAccountId) {
        return NextResponse.json(
          {
            error: `Le vendeur de « ${product.name} » n'est pas encore configuré pour recevoir des paiements.`,
          },
          { status: 400 }
        );
      }

      const mode = item.deliveryMode || "pickup";
      if (mode === "pickup" && product.pickup_available === false) {
        return NextResponse.json(
          { error: `Retrait indisponible pour ${product.name}.` },
          { status: 400 }
        );
      }
      if (mode === "delivery" && product.delivery_available === false) {
        return NextResponse.json(
          { error: `Livraison indisponible pour ${product.name}.` },
          { status: 400 }
        );
      }
    }

    // 3. Cumuler la quantité totale demandée par productId (pour la décrémentation atomique)
    const totalQtyByProduct = new Map<string, number>();
    for (const item of rawItems) {
      const qty = Math.max(1, Number(item.quantity || 1));
      totalQtyByProduct.set(
        item.productId,
        (totalQtyByProduct.get(item.productId) || 0) + qty
      );
    }

    // 4. Regrouper les lignes du panier par vendeur (partnerId)
    type PartnerBucket = {
      partner: (typeof products)[number]["partner"];
      items: Array<{
        product: (typeof products)[number];
        quantity: number;
        unitPrice: number;
        deliveryMode: "pickup" | "delivery";
        deliveryPrice: number;
        deliveryDistanceKm: number;
      }>;
    };

    const bucketsByPartner = new Map<string, PartnerBucket>();

    for (const item of rawItems) {
      const product = productMap.get(item.productId)!;
      const partnerId = product.partnerId;
      const unitPrice = Math.round(
        Number(product.prix_locaplux ?? product.prix_achat ?? 0)
      );
      const quantity = Math.max(1, Number(item.quantity || 1));
      const deliveryMode: "pickup" | "delivery" =
        item.deliveryMode === "delivery" ? "delivery" : "pickup";
      const deliveryPrice =
        deliveryMode === "delivery"
          ? Math.max(0, Math.round(Number(item.deliveryPrice || 0)))
          : 0;
      const deliveryDistanceKm =
        deliveryMode === "delivery" ? toSafeDistanceKm(item) : 0;

      if (!bucketsByPartner.has(partnerId)) {
        bucketsByPartner.set(partnerId, {
          partner: product.partner,
          items: [],
        });
      }

      bucketsByPartner.get(partnerId)!.items.push({
        product,
        quantity,
        unitPrice,
        deliveryMode,
        deliveryPrice,
        deliveryDistanceKm,
      });
    }

    const partnerList = Array.from(bucketsByPartner.values());
    const deliveringPartners = partnerList.filter((b) =>
      b.items.some((i) => i.deliveryMode === "delivery")
    );
    const globalDeliveryFee = Math.max(
      0,
      Math.round(Number(body?.deliveryFee ?? 0))
    );
    const globalDeliveryDistance = toSafeDistanceKm(body);

    // 5. Transaction atomique : décrémentation du stock + création d'une Order par vendeur
    const createdOrders = await prisma.$transaction(async (tx) => {
      for (const [productId, requiredQty] of totalQtyByProduct.entries()) {
        const updated = await tx.product.updateMany({
          where: {
            id: productId,
            active: true,
            status: "approved",
            stock: { gte: requiredQty },
          },
          data: {
            stock: { decrement: requiredQty },
          },
        });

        if (updated.count === 0) {
          const prod = productMap.get(productId);
          throw new Error(`STOCK_UNAVAILABLE:${prod?.name || productId}`);
        }
      }

      const orders = [];

      for (const bucket of partnerList) {
        const itemsSubtotal = bucket.items.reduce(
          (sum, i) => sum + i.unitPrice * i.quantity,
          0
        );

        let partnerDeliveryFee = bucket.items.reduce(
          (sum, i) => sum + i.deliveryPrice,
          0
        );

        if (
          partnerDeliveryFee === 0 &&
          globalDeliveryFee > 0 &&
          deliveringPartners.length === 1 &&
          deliveringPartners[0].partner.id === bucket.partner.id
        ) {
          partnerDeliveryFee = globalDeliveryFee;
        }

        const hasDelivery = bucket.items.some(
          (i) => i.deliveryMode === "delivery"
        );
        const maxItemDistance = bucket.items.reduce(
          (max, i) => (i.deliveryDistanceKm > max ? i.deliveryDistanceKm : max),
          0
        );
        const partnerDeliveryDistance = hasDelivery
          ? maxItemDistance > 0
            ? maxItemDistance
            : globalDeliveryDistance
          : 0;

        const partnerGrossTotal = Math.round(itemsSubtotal + partnerDeliveryFee);

        const allFree = bucket.items.every((i) => i.product.isFree);
        const commissionRate = allFree
          ? 0
          : (bucket.partner as any).commissionRate ?? 0.12;

        const commissionAmount =
          Math.round(itemsSubtotal * commissionRate * 100) / 100;
        const partnerAmount =
          Math.round((partnerGrossTotal - commissionAmount) * 100) / 100;

        const order = await tx.order.create({
          data: {
            user: { connect: { id: buyerUser.id } },
            partner: { connect: { id: bucket.partner.id } },
            total: partnerGrossTotal,
            status: "pending",
            deliveryMode: hasDelivery ? "Livraison" : "Retrait sur place",
            deliveryDistance: partnerDeliveryDistance,
            deliveryPrice: partnerDeliveryFee,
            commissionRate,
            commissionAmount,
            partnerAmount,
            street: street || null,
            number: number || null,
            postal: postal || null,
            city: city || null,
            country: country || "Luxembourg",
            items: {
              create: bucket.items.map((i) => ({
                product: { connect: { id: i.product.id } },
                quantity: i.quantity,
                price: i.unitPrice,
              })),
            },
          },
        });

        orders.push({
          order,
          partner: bucket.partner,
          items: bucket.items,
          partnerDeliveryFee,
        });
      }

      return orders;
    });

    // 6. Construction des line_items Stripe pour tout le panier
    const stripeLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

    for (const entry of createdOrders) {
      for (const i of entry.items) {
        const modeLabel =
          i.deliveryMode === "delivery" ? "Livraison" : "Retrait sur place";
        stripeLineItems.push({
          price_data: {
            currency: "eur",
            product_data: {
              name: `${i.product.name} (${modeLabel})`,
            },
            unit_amount: Math.round(i.unitPrice * 100),
          },
          quantity: i.quantity,
        });
      }

      if (entry.partnerDeliveryFee > 0) {
        stripeLineItems.push({
          price_data: {
            currency: "eur",
            product_data: {
              name: `Livraison — ${entry.partner.name || "Partenaire"}`,
            },
            unit_amount: Math.round(entry.partnerDeliveryFee * 100),
          },
          quantity: 1,
        });
      }
    }

    const orderIds = createdOrders.map((e) => e.order.id);
    const transferGroup = `grp_${orderIds.join("_")}`.slice(0, 200);

    const baseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    // 7. Session Stripe avec transfer_group (la ventilation par vendeur se fait au webhook)
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: email,
      metadata: {
        orderIds: JSON.stringify(orderIds),
        buyerId: buyerUser.id,
        transferGroup,
      },
      line_items: stripeLineItems,
      payment_intent_data: {
        transfer_group: transferGroup,
        metadata: {
          orderIds: JSON.stringify(orderIds),
          buyerId: buyerUser.id,
        },
      },
      success_url: `${baseUrl}/success?orderId=${orderIds[0]}&orders=${orderIds.join(",")}`,
      cancel_url: `${baseUrl}/checkout?cancelled=true&orders=${orderIds.join(",")}`,
    });

    return NextResponse.json({
      url: session.url,
      orderIds,
    });
  } catch (err: any) {
    if (
      typeof err?.message === "string" &&
      err.message.startsWith("STOCK_UNAVAILABLE:")
    ) {
      const productLabel = err.message.replace("STOCK_UNAVAILABLE:", "");
      return NextResponse.json(
        {
          error: `Désolé, le stock disponible pour « ${productLabel} » vient d'être réservé par un autre acheteur.`,
        },
        { status: 409 }
      );
    }

    console.error("Checkout error:", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}