export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { ensureDefaultOffers } from "@/lib/offers/ensureDefaultOffers";

const ORDER_MAP: Record<string, number> = {
  bronze: 1,
  argent: 2,
  gold: 3,
};

export async function GET() {
  try {
    await ensureDefaultOffers();
    const offers = await prisma.offer.findMany();
    offers.sort((a, b) => (ORDER_MAP[a.id] ?? 99) - (ORDER_MAP[b.id] ?? 99));
    return NextResponse.json({ offers });
  } catch (err) {
    console.error("Erreur lecture offres admin:", err);
    return NextResponse.json(
      { error: "Erreur lors du chargement des offres" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = String(body?.id || "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "Identifiant d'offre requis" },
        { status: 400 }
      );
    }

    await ensureDefaultOffers();

    const updateData: Record<string, any> = {};
    if (typeof body?.name === "string" && body.name.trim()) {
      updateData.name = body.name.trim();
    }
    if (body?.commissionRate !== undefined && body?.commissionRate !== "") {
      const rate = Number(body.commissionRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
        return NextResponse.json(
          { error: "Le taux de commission doit être compris entre 0 et 1 (ex. : 0.12 pour 12 %)" },
          { status: 400 }
        );
      }
      updateData.commissionRate = rate;
    }
    if (body?.subscriptionPrice !== undefined && body?.subscriptionPrice !== "") {
      const price = Number(body.subscriptionPrice);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json(
          { error: "Le tarif d'abonnement doit être positif ou nul" },
          { status: 400 }
        );
      }
      updateData.subscriptionPrice = price;
    }
    if (body?.boostDiscount !== undefined && body?.boostDiscount !== "") {
      const discount = Number(body.boostDiscount);
      if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
        return NextResponse.json(
          { error: "La remise boost doit être comprise entre 0 et 100 (%)" },
          { status: 400 }
        );
      }
      updateData.boostDiscount = discount;
    }
    if (Array.isArray(body?.features)) {
      updateData.features = body.features.map((f: any) => String(f)).filter(Boolean);
    }

    const updated = await prisma.offer.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ offer: updated });
  } catch (err) {
    console.error("Erreur mise à jour offre admin:", err);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour de l'offre" },
      { status: 500 }
    );
  }
}