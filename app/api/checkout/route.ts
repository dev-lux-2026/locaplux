export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { evaluateFulfillmentForProduct } from "@/lib/delivery";
import prisma from "@/lib/prisma";

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Missing STRIPE_SECRET_KEY environment variable");
  }
  return new Stripe(key, {
    apiVersion: "2026-02-25.clover",
  });
}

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
    const stripe = getStripeClient();
    const sessionAuth = await getServerSession(authOptions);

    if (!sessionAuth?.user?.email && !sessionAuth?.user?.id) {
      return NextResponse.json(
        { error: "Authentification requise pour passer commande." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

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
    const { firstName, lastName, phone, street, number, postal, city, country } =
      customer;

    if (!rawItems.length) {
      return NextResponse.json({ error: "Panier vide" }, { status: 400 });
    }

    const phoneDigits = String(phone || "").replace(/\D/g, "");
    const phoneValid = /^[+\d\s().-]+$/.test(String(phone || "").trim()) && phoneDigits.length >= 6 && phoneDigits.length <= 15;
    if (!firstName || !lastName || !phone || !phoneValid) {
      return NextResponse.json(
        { error: "Informations client incomplètes" },
        { status: 400 }
      );
    }

    for (const item of rawItems) {
      const qty = Number(item?.quantity ?? 0);
      if (!item?.productId || !Number.isInteger(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "Quantité ou produit invalide dans le panier" },
          { status: 400 }
        );
      }
    }

    // 1. Résoudre l'acheteur connecté via la session authentifiée
    const buyerUser = sessionAuth.user.id
      ? await prisma.user.findUnique({ where: { id: sessionAuth.user.id } })
      : await prisma.user.findUnique({
          where: { email: String(sessionAuth.user.email).trim().toLowerCase() },
        });

    if (!buyerUser || !buyerUser.email) {
      return NextResponse.json(
        { error: "Compte acheteur introuvable. Veuillez vous reconnecter." },
        { status: 401 }
      );
    }

    const buyerEmail = buyerUser.email;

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
          { error: `Le produit « ${product.name} » n'est plus disponible.` },
          { status: 400 }
        );
      }

      const buyerEmail = String(sessionAuth?.user?.email ?? "").trim().toLowerCase();
      const sellerEmail = String(product.partner?.email ?? "").trim().toLowerCase();
      const isSelfPurchase =
        (Boolean(sessionAuth?.user?.id) && product.partnerId === sessionAuth.user.id) ||
        (Boolean(buyerEmail) && Boolean(sellerEmail) && buyerEmail === sellerEmail);

      if (isSelfPurchase) {
        return NextResponse.json(
          { error: `Vous ne pouvez pas acheter votre propre produit : « ${product.name} ».` },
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
          {
            error: `Livraison indisponible pour ${product.name}.`,
            code: "NO_DELIVERY",
            pickupFallbackAvailable: product.pickup_available !== false,
          },
          { status: 400 }
        );
      }

      if (mode === "delivery") {
        const hasCustomerAddr = Boolean(
          body?.customer?.city || body?.customer?.postal || body?.customer?.street
        );
        const evalRes = await evaluateFulfillmentForProduct({
          productId: product.id,
          userId: null,
          customAddress: hasCustomerAddr
            ? {
                street: body.customer.street || null,
                number: body.customer.number || null,
                postal: body.customer.postal || null,
                city: body.customer.city || null,
                country: body.customer.country || null,
              }
            : null,
        });

        if (
          evalRes.ok &&
          !evalRes.evaluation.delivery.eligible &&
          (evalRes.evaluation.delivery.code === "OUT_OF_RANGE" ||
            evalRes.evaluation.delivery.code === "COUNTRY_NOT_ALLOWED")
        ) {
          return NextResponse.json(
            {
              error:
                evalRes.evaluation.delivery.reason ||
                `Livraison hors zone pour ${product.name}.`,
              code: evalRes.evaluation.delivery.code,
              pickupFallbackAvailable: evalRes.evaluation.pickup.available,
              pickupDistanceKm: evalRes.evaluation.pickup.distanceKm,
            },
            { status: 400 }
          );
        }
      }
    }

    // 3. Cumuler la quantité totale demandée par productId
    const totalQtyByProduct = new Map<string, number>();
    for (const item of rawItems) {
      const qty = Math.max(1, Number(item.quantity || 1));
      totalQtyByProduct.set(
        item.productId,
        (totalQtyByProduct.get(item.productId) || 0) + qty
      );
    }

    // 4. Regrouper les lignes du panier par vendeur professionnel (partnerId)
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

        const now = new Date();
        const partnerFreeUntil = (bucket.partner as any).freeUntil
          ? new Date((bucket.partner as any).freeUntil)
          : null;
        const isFreePeriodActive =
          partnerFreeUntil !== null && partnerFreeUntil > now;

        const configuredFreeItems =
          typeof (bucket.partner as any).freeItemsLimit === "number" &&
          (bucket.partner as any).freeItemsLimit > 0
            ? (bucket.partner as any).freeItemsLimit
            : typeof (bucket.partner as any).freeProductLimit === "number" &&
              (bucket.partner as any).freeProductLimit > 0
            ? (bucket.partner as any).freeProductLimit
            : 0;

        const usedFreeItems = Number((bucket.partner as any).freeItemsUsed ?? 0);
        const remainingFreeItems = Math.max(
          0,
          configuredFreeItems - usedFreeItems
        );

        const totalUnitsSold = bucket.items.reduce(
          (sum, i) => sum + i.quantity,
          0
        );

        const allProductFlaggedFree = bucket.items.every((i) => i.product.isFree);
        const baseRate = Number((bucket.partner as any).commissionRate ?? 0.12);

        let commissionAmount = 0;
        let effectiveCommissionRate = baseRate;

        if (isFreePeriodActive || allProductFlaggedFree) {
          effectiveCommissionRate = 0;
          commissionAmount = 0;
        } else if (remainingFreeItems > 0) {
          const freeUnitsApplied = Math.min(totalUnitsSold, remainingFreeItems);
          const chargeableRatio =
            totalUnitsSold > 0
              ? (totalUnitsSold - freeUnitsApplied) / totalUnitsSold
              : 1;

          commissionAmount =
            Math.round(itemsSubtotal * baseRate * chargeableRatio * 100) / 100;
          effectiveCommissionRate =
            itemsSubtotal > 0
              ? Math.round((commissionAmount / itemsSubtotal) * 10000) / 10000
              : 0;

          await tx.user.update({
            where: { id: bucket.partner.id },
            data: {
              freeItemsUsed: { increment: freeUnitsApplied },
            },
          });
        } else {
          commissionAmount =
            Math.round(itemsSubtotal * baseRate * 100) / 100;
        }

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
            commissionRate: effectiveCommissionRate,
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

    // 6. Construction des line_items Stripe avec transparence vendeur
    const stripeLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

    for (const entry of createdOrders) {
      const sellerLabel =
        entry.partner.publicName ||
        entry.partner.company ||
        entry.partner.name ||
        "Vendeur professionnel";

      for (const i of entry.items) {
        const modeLabel =
          i.deliveryMode === "delivery" ? "Livraison" : "Retrait sur place";
        stripeLineItems.push({
          price_data: {
            currency: "eur",
            product_data: {
              name: `${i.product.name} — Vendeur : ${sellerLabel} (${modeLabel})`,
              metadata: {
                productId: i.product.id,
                partnerId: entry.partner.id,
                sellerVat: entry.partner.vat || "",
                intermediation: "transparent",
              },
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
              name: `Livraison — ${sellerLabel}`,
              metadata: {
                partnerId: entry.partner.id,
                intermediation: "transparent",
              },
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

    const enableAutomaticTax = process.env.STRIPE_ENABLE_AUTOMATIC_TAX === "true";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: buyerEmail,
      ...(enableAutomaticTax
        ? {
            automatic_tax: { enabled: true },
            billing_address_collection: "required" as const,
          }
        : {}),
      metadata: {
        orderIds: JSON.stringify(orderIds),
        buyerId: buyerUser.id,
        transferGroup,
        intermediationMode: "transparent_agent",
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
