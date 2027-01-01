import React from "react";
import { sendTemplatedEmail } from "@/lib/emails/sendTemplatedEmail";
import { logAdminAction } from "@/lib/logAdminAction";
import { createPartnerVatCorrectionToken } from "@/lib/auth/partnerVatCorrectionToken";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

// ---------------------------------------------
// 1) Validation syntaxique stricte TVA par pays
// ---------------------------------------------
function validateVatFormat(vat: string): boolean {
  const country = vat.slice(0, 2).toUpperCase();
  const number = vat.slice(2);

  const rules: Record<string, RegExp> = {
    LU: /^[0-9]{8}$/,
    BE: /^[0-9]{10}$/,
    FR: /^[0-9A-Z]{11}$/,
    DE: /^[0-9]{9}$/,
    NL: /^[0-9A-Z]{12}$/,
    IT: /^[0-9]{11}$/,
    ES: /^[0-9A-Z]{9}$/,
    PT: /^[0-9]{9}$/,
    AT: /^[0-9A-Z]{9}$/,
    DK: /^[0-9]{8}$/,
    SE: /^[0-9]{12}$/,
  };

  return rules[country]?.test(number) ?? false;
}

// ---------------------------------------------
// 2) Vérification VIES (premium + retry + parsing robuste)
// ---------------------------------------------
async function callViesOnce(vat: string) {
  const countryCode = vat.slice(0, 2);
  const vatNumber = vat.slice(2);

  const xml = `
    <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
      <soap:Body>
        <checkVat xmlns="urn:ec.europa.eu:taxud:vies:services:checkVat:types">
          <countryCode>${countryCode}</countryCode>
          <vatNumber>${vatNumber}</vatNumber>
        </checkVat>
      </soap:Body>
    </soap:Envelope>
  `;

  try {
    const res = await fetch(
      "https://ec.europa.eu/taxation_customs/vies/services/checkVatService",
      {
        method: "POST",
        headers: {
          "Content-Type": "text/xml;charset=UTF-8",
          "SOAPAction": "checkVat",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
        },
        body: xml,
      }
    );

    const text = await res.text();
    const normalized = text.replace(/\s+/g, "").toLowerCase();

    if (normalized.includes("<valid>true</valid>")) return { valid: true };
    if (normalized.includes("<valid>false</valid>")) return { valid: false };

    return { error: true };
  } catch {
    return { error: true };
  }
}

// Retry intelligent (3 tentatives)
async function checkVatWithVies(vat: string) {
  for (let i = 0; i < 3; i++) {
    const result = await callViesOnce(vat);
    if (!result.error) return result;
    await new Promise((r) => setTimeout(r, 300)); // petit délai
  }
  return { error: true };
}

// ---------------------------------------------
// 3) Fallback API tierce (Apilayer)
// ---------------------------------------------
async function checkVatFallback(vat: string) {
  try {
    const res = await fetch(
      `https://api.apilayer.com/vat/validate?vat_number=${vat}`,
      {
        headers: {
          apikey: process.env.VAT_API_KEY || "",
        },
      }
    );

    const data = await res.json();

    if (data.valid === true) return { valid: true };
    if (data.valid === false) return { valid: false };

    return { error: true };
  } catch {
    return { error: true };
  }
}

// ---------------------------------------------
// 4) Cache 24h en base
// ---------------------------------------------
async function getCachedVat(vat: string) {
  const cache = await prisma.vatCache.findUnique({
    where: { vat },
  });

  if (!cache) return null;

  const age = Date.now() - cache.updatedAt.getTime();
  if (age > 24 * 60 * 60 * 1000) return null; // expiré

  return cache.valid;
}

async function setCachedVat(vat: string, valid: boolean) {
  await prisma.vatCache.upsert({
    where: { vat },
    update: { valid, updatedAt: new Date() },
    create: { vat, valid },
  });
}

// ---------------------------------------------
// 5) Route GET
// ---------------------------------------------
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      return NextResponse.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    const vat = user.vat;

    if (!vat) {
      return NextResponse.json(
        { status: "missing", message: "Aucun numéro de TVA fourni." },
        { status: 200 }
      );
    }

    // 1) Validation syntaxique
    if (!validateVatFormat(vat)) {
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: true },
      });

      return NextResponse.json(
        { status: "invalid", message: "Format TVA incorrect." },
        { status: 200 }
      );
    }

    // 2) Cache 24h
    const cached = await getCachedVat(vat);
    if (cached !== null) {
      return NextResponse.json({
        status: cached ? "valid" : "invalid",
        message: cached
          ? "TVA valide (cache 24h)."
          : "TVA invalide (cache 24h).",
      });
    }

    // 3) Vérification VIES (retry)
    const vies = await checkVatWithVies(vat);

    if (vies.valid === true) {
      await setCachedVat(vat, true);
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: false },
      });

      return NextResponse.json(
        { status: "valid", message: "TVA valide." },
        { status: 200 }
      );
    }

    if (vies.valid === false) {
      await setCachedVat(vat, false);
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: true },
      });

      return NextResponse.json(
        { status: "invalid", message: "TVA invalide selon VIES." },
        { status: 200 }
      );
    }

    // 4) Fallback API tierce
    const fallback = await checkVatFallback(vat);

    if (fallback.valid === true) {
      await setCachedVat(vat, true);
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: false },
      });

      return NextResponse.json(
        { status: "valid", message: "TVA valide (fallback API)." },
        { status: 200 }
      );
    }

    if (fallback.valid === false) {
      await setCachedVat(vat, false);
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: true },
      });

      return NextResponse.json(
        { status: "invalid", message: "TVA invalide (fallback API)." },
        { status: 200 }
      );
    }

    // 5) VIES + fallback indisponibles
    await prisma.user.update({
      where: { id },
      data: { vatCheckFailed: true },
    });

    return NextResponse.json(
      {
        status: "unknown",
        message:
          "Impossible de vérifier la TVA (VIES + fallback). Vérification manuelle requise.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Erreur API check-vat :", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "").trim().toLowerCase();
    const comment =
      typeof body?.comment === "string" && body.comment.trim()
        ? body.comment.trim().slice(0, 500)
        : null;

    if (!["confirm_manual", "request_correction"].includes(action)) {
      return NextResponse.json(
        { error: "Action invalide (confirm_manual ou request_correction)." },
        { status: 400 }
      );
    }

    const partner = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        publicName: true,
        company: true,
        vat: true,
        vatCheckFailed: true,
      },
    });

    if (!partner) {
      return NextResponse.json(
        { error: "Partenaire introuvable." },
        { status: 404 }
      );
    }

    if (action === "confirm_manual") {
      await prisma.user.update({
        where: { id },
        data: { vatCheckFailed: false },
      });

      await logAdminAction({
        partnerId: id,
        action: "vat:confirm_manual",
        comment: comment || "TVA confirmée manuellement par l'administrateur.",
      });

      return NextResponse.json({
        status: "valid",
        vatCheckFailed: false,
        message: "TVA confirmée manuellement. L'approbation KYC est débloquée.",
      });
    }

    await prisma.user.update({
      where: { id },
      data: { vatCheckFailed: true },
    });

    await logAdminAction({
      partnerId: id,
      action: "vat:request_correction",
      comment: comment || "Demande de correction TVA envoyée au partenaire.",
    });

    if (partner.email) {
      const displayName =
        partner.publicName || partner.company || partner.email || "";
      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.NEXTAUTH_URL ||
        "https://locaplux.com";

const correctionToken = await createPartnerVatCorrectionToken(id);
      const correctionUrl = `${baseUrl}/fr/partner/vat-correction?token=${encodeURIComponent(correctionToken)}`;
      await sendTemplatedEmail({
        to: partner.email,
        subject: "Action requise : vérification de votre numéro de TVA",
        title: "Vérification de votre numéro de TVA",
        content: React.createElement(
          "div",
          null,
          React.createElement("p", null, `Bonjour ${displayName},`),
          React.createElement(
            "p",
            null,
            "Nous n'avons pas pu valider votre numéro de TVA",
            partner.vat ? ` (${partner.vat})` : "",
            " lors de la vérification de votre dossier partenaire."
          ),
          comment
            ? React.createElement(
                "p",
                null,
                React.createElement("strong", null, "Message de l'équipe : "),
                comment
              )
            : null,
          React.createElement(
            "p",
            null,
            "Merci de mettre à jour votre numéro de TVA sur cette page dédiée : ",
            React.createElement(
              "a",
              { href: correctionUrl }, correctionUrl
            ),
            "."
          ),
          React.createElement("p", null, "L'équipe Locaplux")
        ),
      });
    }

    return NextResponse.json({
      status: "correction_requested",
      vatCheckFailed: true,
      message: "Demande de correction TVA envoyée au partenaire.",
    });
  } catch (error) {
    console.error("Erreur PATCH /api/admin/partners/[id]/vat :", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur." },
      { status: 500 }
    );
  }
}