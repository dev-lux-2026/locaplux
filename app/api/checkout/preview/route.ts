export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { evaluateFulfillmentForProduct, DeliveryAddressInput } from "@/lib/delivery";

interface PreviewItemInput {
  productId?: string;
  id?: string;
  quantity?: number;
  deliveryMode?: "pickup" | "delivery";
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const body = await req.json().catch(() => ({}));

    const items: PreviewItemInput[] = Array.isArray(body?.items) ? body.items : [];
    const address: DeliveryAddressInput | null =
      body?.address && typeof body.address === "object" ? body.address : null;

    if (!items.length) {
      return NextResponse.json({
        ok: true,
        delivery: { price: 0, distanceKm: null },
        items: [],
      });
    }

    const evaluatedItems = await Promise.all(
      items.map(async (item) => {
        const productId = String(item?.productId || item?.id || "").trim();
        const mode = item?.deliveryMode === "delivery" ? "delivery" : "pickup";
        const quantity = Math.max(1, Number(item?.quantity || 1));

        if (!productId) {
          return {
            productId: "",
            mode,
            quantity,
            ok: false,
            error: "Identifiant produit manquant.",
          };
        }

        const evalRes = await evaluateFulfillmentForProduct({
          productId,
          userId: session?.user?.id || null,
          customAddress: address,
        });

        if (!evalRes.ok) {
          return {
            productId,
            mode,
            quantity,
            ok: false,
            error: evalRes.error,
          };
        }

        const { pickup, delivery } = evalRes.evaluation;
        const deliveryEligible = mode === "delivery" ? delivery.eligible : true;
        const itemDeliveryPrice =
          mode === "delivery" && delivery.eligible && delivery.price != null
            ? Number(delivery.price)
            : 0;

        return {
          productId,
          mode,
          quantity,
          ok: mode === "pickup" ? pickup.available : deliveryEligible,
          pickup: {
            available: pickup.available,
            addressLabel: pickup.addressLabel,
            distanceKm: pickup.distanceKm,
          },
          delivery: {
            available: delivery.available,
            eligible: delivery.eligible,
            code: delivery.code ?? null,
            reason: delivery.reason ?? null,
            distanceKm: delivery.distanceKm,
            maxKm: delivery.maxKm,
            price: itemDeliveryPrice,
            destinationLabel: delivery.destinationLabel,
          },
        };
      })
    );

    const deliveryItems = evaluatedItems.filter(
      (i) => i.mode === "delivery" && i.delivery?.eligible
    );
    const totalDeliveryPrice =
      Math.round(
        deliveryItems.reduce((sum, i) => sum + Number(i.delivery?.price || 0), 0) *
          100
      ) / 100;

    const distances = deliveryItems
      .map((i) => i.delivery?.distanceKm)
      .filter((d): d is number => typeof d === "number" && Number.isFinite(d));

    const maxDistanceKm = distances.length ? Math.max(...distances) : null;

    return NextResponse.json({
      ok: true,
      delivery: {
        price: totalDeliveryPrice,
        distanceKm: maxDistanceKm,
      },
      items: evaluatedItems,
    });
  } catch (err) {
    console.error("Erreur /api/checkout/preview:", err);
    return NextResponse.json(
      { ok: false, error: "Erreur lors de l'aperçu de livraison." },
      { status: 500 }
    );
  }
}