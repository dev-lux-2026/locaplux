export const dynamic = "force-dynamic";

import { CURRENT_PARTNER_TERMS_VERSION } from "@/lib/terms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  partnerRegisterSchema,
  validateEuVatFormat,
} from "@/lib/validation/partner";
import { sendAdminPartnerNotification } from "@/lib/emails/partner/sendAdminPartnerNotification";
import { sendVatCheckFailedAlert } from "@/lib/emails/alerts/sendVatCheckFailed";

async function checkVatWithVies(countryCode: string, vatNumber: string) {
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
          "Content-Type": "text/xml",
          "User-Agent": "Locaplux VAT Validator",
        },
        body: xml,
      }
    );

    const text = await res.text();

    if (text.includes("<valid>true</valid>")) {
      return { valid: true as const, error: false };
    }
    if (text.includes("<valid>false</valid>")) {
      return { valid: false as const, error: false };
    }

    return { valid: false as const, error: true };
  } catch {
    return { valid: false as const, error: true };
  }
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

    const parsed = partnerRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Champs obligatoires manquants ou invalides.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cet email." },
        { status: 400 }
      );
    }

    const resolvedLegalForm =
      data.legalForm === "AUTRE" && typeof rawBody.customLegalForm === "string"
        ? rawBody.customLegalForm.trim() || null
        : data.legalForm || null;

    const vatCheck = validateEuVatFormat(data.vat);
    const vies = vatCheck.valid
      ? await checkVatWithVies(vatCheck.countryCode, vatCheck.vatNumber)
      : { valid: false as const, error: false };

    const vatCheckFailed = !vatCheck.valid || !vies.valid || vies.error;

    if (vatCheckFailed) {
      await sendVatCheckFailedAlert({
        company: data.company,
        publicName: data.publicName,
        vat: vatCheck.normalized,
        email: normalizedEmail,
      }).catch((err) => {
        console.error("❌ Erreur envoi alerte TVA :", err);
      });
    }

    const now = new Date();
    const formattedAddress = [
      [data.street, data.number].filter(Boolean).join(" "),
      [data.postal, data.city].filter(Boolean).join(" "),
      data.country,
    ]
      .filter(Boolean)
      .join(", ");

    const complianceMetadata = {
      onboardingCompliance: {
        dsaArt30: {
          legalForm: resolvedLegalForm,
          registrationNumber: data.registrationNumber ?? null,
          registrationAuthority: data.registrationAuthority ?? null,
          certifiedCompliant: Boolean(data.dsaCertifiedCompliant),
          certifiedAt: data.dsaCertifiedCompliant ? now.toISOString() : null,
        },
        billingMandate: {
          accepted: Boolean(data.billingMandateAccepted),
          acceptedAt: data.billingMandateAccepted ? now.toISOString() : null,
        },
        dac7: {
          taxIdentificationNumber: data.taxIdentificationNumber ?? null,
          vatDeclarationStatus: data.vatDeclarationStatus,
        },
        vies: {
          normalizedVat: vatCheck.normalized,
          countryCode: vatCheck.countryCode,
          formatValid: vatCheck.valid,
          viesValid: vies.valid,
          viesServiceError: vies.error,
          checkedAt: now.toISOString(),
        },
      },
    };

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        role: "partner",
        status: "pending",
        firstName: data.firstName,
        lastName: data.lastName,
        name: `${data.firstName} ${data.lastName}`.trim(),
        company: data.company,
        legalForm: resolvedLegalForm,
        publicName: data.publicName,
        vat: vatCheck.normalized,
        phonePrefix: data.phonePrefix,
        phone: data.phone,
        street: data.street ?? null,
        number: data.number ?? null,
        postal: data.postal,
        city: data.city ?? null,
        country: data.country,
        address: formattedAddress || null,
        website: data.website || null,
        vatCheckFailed,
        acceptedPartnerTermsAt:
          rawBody.acceptPartnerTerms || data.billingMandateAccepted ? now : null,
        partnerTermsVersion:
          rawBody.acceptPartnerTerms || data.billingMandateAccepted
            ? CURRENT_PARTNER_TERMS_VERSION
            : null,
        preferences: complianceMetadata,
      },
    });

    await sendAdminPartnerNotification({
      ...data,
      legalForm: resolvedLegalForm,
      email: normalizedEmail,
      vat: vatCheck.normalized,
      vatCheckFailed,
    }).catch((err) => {
      console.error("❌ Erreur envoi email admin :", err);
    });

    return NextResponse.json(
      {
        message:
          "Votre demande a été envoyée. Un administrateur doit valider votre compte avant activation.",
        userId: user.id,
        vatCheckFailed,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("❌ Erreur API register/partner :", error);
    return NextResponse.json(
      { error: "Erreur interne du serveur." },
      { status: 500 }
    );
  }
}