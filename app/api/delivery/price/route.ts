export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { calculateDeliveryForProduct } from "@/lib/delivery";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const body = await req.json().catch(() => ({}));

    const { productId, address } = body || {};

    if (!productId || typeof productId !== "string") {
      return NextResponse.json(
        { error: "Identifiant produit manquant." },
        { status: 400 }
      );
    }

    const result = await calculateDeliveryForProduct({
      productId,
      userId: session?.user?.id || null,
      customAddress: address || null,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status }
      );
    }

    return NextResponse.json(result.quote);
  } catch (err) {
    console.error("Erreur /api/delivery/price:", err);
    return NextResponse.json(
      { error: "Erreur lors du calcul de la livraison." },
      { status: 500 }
    );
  }
}