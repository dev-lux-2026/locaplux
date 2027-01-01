export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { logAdminAction } from "@/lib/logAdminAction";
import { findValidVatCorrectionToken } from "@/lib/auth/partnerVatCorrectionToken";

function normalizeVat(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function validateVatFormat(vat: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(vat)) return false;
  const country = vat.slice(0, 2);
  const num = vat.slice(2);
  const rules: Record<string, RegExp> = {
    LU: /^\d{8}$/,
    FR: /^[A-Z0-9]{2}\d{9}$/,
    BE: /^0?\d{9}$/,
    DE: /^\d{9}$/,
    NL: /^[A-Z0-9]{9}B\d{2}$/,
    IT: /^\d{11}$/,
    ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/,
  };
  return rules[country] ? rules[country].test(num) : /^[A-Z0-9]{4,12}$/.test(num);
}

function maskVat(vat: string | null): string | null {
  if (!vat) return null;
  if (vat.length <= 4) return "****";
  return `${vat.slice(0, 2)}****${vat.slice(-2)}`;
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const record = await findValidVatCorrectionToken(token);

  if (!record) {
    return NextResponse.json(
      { valid: false, error: "Lien invalide, expiré ou déjà utilisé." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    valid: true,
    company: record.user.company || record.user.publicName || "Partenaire",
    vatMasked: maskVat(record.user.vat),
    expiresAt: record.expiresAt.toISOString(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body?.token || "").trim();
    const rawVat = String(body?.vat || "");
    const vat = normalizeVat(rawVat);

    const record = await findValidVatCorrectionToken(token);
    if (!record) {
      return NextResponse.json(
        { error: "Lien invalide, expiré ou déjà utilisé." },
        { status: 400 }
      );
    }

    if (!validateVatFormat(vat)) {
      return NextResponse.json(
        { error: "Format de numéro de TVA invalide (ex. LU12345678, FR12345678901)." },
        { status: 400 }
      );
    }

    const previousVat = record.user.vat || null;
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count === 0) {
        return null;
      }

      return tx.user.update({
        where: { id: record.userId },
        data: {
          vat,
          vatCheckFailed: true, // Repasse en attente de re-vérification admin
        },
        select: { id: true, vat: true },
      });
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Ce lien a déjà été utilisé ou a expiré." },
        { status: 400 }
      );
    }

    await logAdminAction({
      partnerId: record.userId,
      action: "vat:partner_submitted",
      comment: `TVA mise à jour par le partenaire (${previousVat || "aucune"} -> ${vat}). À re-vérifier.`,
    });

    return NextResponse.json({
      ok: true,
      vat: updated.vat,
      message: "Votre numéro de TVA a bien été transmis. Notre équipe va le vérifier.",
    });
  } catch (err) {
    console.error("POST /api/partner/vat-correction error:", err);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'enregistrement." },
      { status: 500 }
    );
  }
}