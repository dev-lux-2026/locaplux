import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ensureDefaultOffers } from "@/lib/offers/ensureDefaultOffers";

function getFirstDayOfNextMonthUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const [partner, offers] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        offerId: true,
        commissionRate: true,
        pendingOfferId: true,
        pendingOfferEffectiveAt: true,
        goldRequestStatus: true,
        goldRequestNote: true,
        offer: true,
      },
    }),
    ensureDefaultOffers(),
  ]);

  if (!partner) {
    return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 });
  }

  return NextResponse.json({
    currentOffer: partner.offer,
    commissionRate: partner.commissionRate,
    pendingOfferId: partner.pendingOfferId,
    pendingOfferEffectiveAt: partner.pendingOfferEffectiveAt,
    goldRequestStatus: partner.goldRequestStatus ?? "none",
    goldRequestNote: partner.goldRequestNote ?? null,
    offers: [offers.bronze, offers.argent, offers.gold],
  });
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const body = await req.json();
  const action = String(body?.action ?? "").trim().toLowerCase();
  const requestedOffer = String(body?.offer ?? "").trim().toLowerCase();
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : null;

  const { bronze, argent, gold } = await ensureDefaultOffers();

  const partner = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      offerId: true,
      pendingOfferId: true,
      goldRequestStatus: true,
    },
  });

  if (!partner) {
    return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 });
  }

  // Annuler un changement programmé avant le 1er du mois suivant
  if (action === "cancel_pending") {
    const updated = await prisma.user.update({
      where: { id: partner.id },
      data: {
        pendingOfferId: null,
        pendingOfferEffectiveAt: null,
      },
      include: { offer: true },
    });
    return NextResponse.json({
      message: "Changement programmé annulé.",
      partner: updated,
    });
  }

  // Demande d'offre Gold (soumise à validation admin)
  if (requestedOffer === "gold") {
    if (partner.offerId === gold.id) {
      return NextResponse.json(
        { error: "Vous bénéficiez déjà de l’offre Gold." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: partner.id },
      data: {
        goldRequestStatus: "pending",
        goldRequestNote: note,
      },
      select: {
        id: true,
        offerId: true,
        goldRequestStatus: true,
        goldRequestNote: true,
      },
    });

    return NextResponse.json({
      message: "Votre demande Gold a bien été envoyée pour validation.",
      partner: updated,
    });
  }

  // Upgrade Bronze → Argent : effet immédiat (le mois entamé est dû)
  if (requestedOffer === "argent") {
    if (partner.offerId === argent.id) {
      return NextResponse.json(
        { error: "Vous êtes déjà sur l’offre Argent." },
        { status: 400 }
      );
    }
    if (partner.offerId === gold.id) {
      return NextResponse.json(
        { error: "Contactez l’équipe Locaplux pour modifier une offre Gold." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: partner.id },
      data: {
        offerId: argent.id,
        commissionRate: argent.commissionRate,
        pendingOfferId: null,
        pendingOfferEffectiveAt: null,
      },
      include: { offer: true },
    });

    return NextResponse.json({
      message:
        "Offre Argent activée immédiatement. Le taux réduit s’applique aux nouvelles commandes et l’abonnement du mois entamé est dû.",
      partner: updated,
    });
  }

  // Downgrade Argent → Bronze : effectif au 1er du mois suivant (tout mois entamé reste dû)
  if (requestedOffer === "bronze") {
    if (partner.offerId === bronze.id) {
      return NextResponse.json(
        { error: "Vous êtes déjà sur l’offre Bronze." },
        { status: 400 }
      );
    }

    const effectiveAt = getFirstDayOfNextMonthUtc();
    const updated = await prisma.user.update({
      where: { id: partner.id },
      data: {
        pendingOfferId: bronze.id,
        pendingOfferEffectiveAt: effectiveAt,
      },
      include: { offer: true },
    });

    return NextResponse.json({
      message:
        "Passage à l’offre Bronze programmé pour le 1er du mois suivant. Tout mois entamé reste dû et vous conservez l’offre Argent jusqu’à la fin du mois.",
      effectiveAt,
      partner: updated,
    });
  }

  return NextResponse.json({ error: "Offre invalide" }, { status: 400 });
}