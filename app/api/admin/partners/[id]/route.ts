import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { createPartnerActivationToken } from "@/lib/auth/createPartnerActivationToken";
import { sendPartnerKycApprovedEmail } from "@/lib/emails/partner/sendPartnerEmails";
import { ensureDefaultOffers } from "@/lib/offers/ensureDefaultOffers";

// GET — Détails complet du partenaire
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await ensureDefaultOffers();

  const partner = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      status: true,
      createdAt: true,

      publicName: true,
      company: true,
      firstName: true,
      lastName: true,
      phonePrefix: true,
      phone: true,

      street: true,
      number: true,
      postal: true,
      city: true,
      country: true,

      website: true,

      vat: true,
      vatCheckFailed: true,

      freeProductLimit: true,
      freeDaysLimit: true,
      freeUntil: true,
      freeItemsLimit: true,
      freeItemsUsed: true,

      offerId: true,
      offer: {
        select: {
          id: true,
          name: true,
          commissionRate: true,
          subscriptionPrice: true,
          boostDiscount: true,
        },
      },
      commissionRate: true,

      products: {
        select: {
          id: true,
          name: true,
          status: true,
          prix_normal: true,
          prix_locaplux: true,
          prix_achat: true,
        },
      },

      ordersAsPartner: {
        select: {
          id: true,
          total: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!partner) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let activationEmailSent: boolean | undefined;
}

// PATCH — Mise à jour du statut et/ou de l'offre & taux de commission
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();

  const updateData: Record<string, unknown> = {};

  if (body.status !== undefined) {
    const validStatuses = [
      "pending",
      "approved",
      "active",
      "paused",
      "banned",
      "rejected",
    ];

    if (!validStatuses.includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const currentPartner = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        vat: true,
        vatCheckFailed: true,
      },
    });

    if (!currentPartner) {
      return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 });
    }

    if (
      (body.status === "approved" || body.status === "active") &&
      currentPartner.vatCheckFailed === true
    ) {
      return NextResponse.json(
        {
          error:
            "Approbation bloquée : TVA invalide. Confirmez manuellement ou demandez une correction TVA.",
          code: "VAT_APPROVAL_BLOCKED",
        },
        { status: 409 }
      );
    }

    updateData.status = body.status;
  }

  if (body.offerId !== undefined) {
    const { bronze, argent, gold } = await ensureDefaultOffers();
    const requested = String(body.offerId).trim().toLowerCase();

    if (requested === "bronze") {
      updateData.offerId = bronze.id;
      updateData.commissionRate =
        body.commissionRate !== undefined
          ? Number(body.commissionRate)
          : bronze.commissionRate;
    } else if (requested === "argent") {
      updateData.offerId = argent.id;
      updateData.commissionRate =
        body.commissionRate !== undefined
          ? Number(body.commissionRate)
          : argent.commissionRate;
    } else if (requested === "gold") {
      updateData.offerId = gold.id;
      updateData.commissionRate =
        body.commissionRate !== undefined
          ? Number(body.commissionRate)
          : gold.commissionRate;
    } else {
      return NextResponse.json({ error: "Offre invalide" }, { status: 400 });
    }
  } else if (body.commissionRate !== undefined) {
    const rate = Number(body.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      return NextResponse.json(
        { error: "Taux de commission invalide (doit être entre 0 et 1)" },
        { status: 400 }
      );
    }
    updateData.commissionRate = rate;
  }

  const previousPartner = body.status === "approved"
    ? await prisma.user.findUnique({
        where: { id },
        select: { id: true, status: true, email: true, publicName: true, company: true },
      })
    : null;

  const partner = await prisma.user.update({
    where: { id },
    data: updateData,
    include: { offer: true },
  });

  let activationEmailSent: boolean | undefined;

  if (body.status === "approved" && previousPartner?.status !== "approved") {
    const displayName = partner.publicName || partner.company || partner.email || "";
    try {
      const token = await createPartnerActivationToken(partner.id);
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "https://locaplux.com";
      const createPasswordUrl = `${baseUrl}/auth/create-password?token=${token}`;
      const mailResult = await sendPartnerKycApprovedEmail(partner.email ?? "", displayName, createPasswordUrl);
      activationEmailSent = typeof mailResult === "object" && mailResult !== null ? Boolean((mailResult as { success?: boolean }).success ?? true) : true;
      if (!activationEmailSent) {
        console.error("Partner activation email failed after PATCH approve:", mailResult);
      }
    } catch (mailErr) {
      activationEmailSent = false;
      console.error("Partner activation email exception after PATCH approve:", mailErr);
    }
  }

  return NextResponse.json(activationEmailSent === undefined ? partner : { ...partner, activationEmailSent });
}

// DELETE — Interdit
export async function DELETE(
  _req: Request,
  _context: { params: Promise<{ id: string }> }
) {
  return NextResponse.json(
    { error: "Suppression interdite — utilisez PATCH pour suspendre/bannir" },
    { status: 400 }
  );
}
