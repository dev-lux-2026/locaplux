import prisma from "@/lib/prisma";
import { validateEuVatFormat } from "@/lib/validation/partner";
import { InvoiceType, Prisma } from "@prisma/client";

const LU_STANDARD_VAT_RATE = 0.17;

export interface B2BVatResult {
  vatRate: number;
  vatRule: "LU_STANDARD" | "EU_REVERSE_CHARGE";
  legalNotice: string;
  normalizedVat: string | null;
  countryCode: string;
}

export function resolveB2BVat(params: {
  country?: string | null;
  vat?: string | null;
  vatCheckFailed?: boolean | null;
}): B2BVatResult {
  const rawCountry = (params.country || "").trim().toUpperCase();
  const parsedVat = params.vat ? validateEuVatFormat(params.vat) : null;

  const countryCode =
    parsedVat && parsedVat.countryCode.length === 2
      ? parsedVat.countryCode
      : rawCountry === "LUXEMBOURG" || rawCountry === "LU"
        ? "LU"
        : rawCountry.slice(0, 2) || "LU";

  const hasValidEuVat =
    Boolean(parsedVat?.valid) && !params.vatCheckFailed && countryCode !== "LU";

  if (hasValidEuVat && parsedVat) {
    return {
      vatRate: 0,
      vatRule: "EU_REVERSE_CHARGE",
      legalNotice:
        "Autoliquidation — TVA due par le preneur (Art. 44 & 196 Directive 2006/112/CE).",
      normalizedVat: parsedVat.normalized,
      countryCode,
    };
  }

  return {
    vatRate: LU_STANDARD_VAT_RATE,
    vatRule: "LU_STANDARD",
    legalNotice: "TVA applicable au Grand-Duché de Luxembourg (17%).",
    normalizedVat: parsedVat?.normalized || null,
    countryCode,
  };
}

export function getMonthPeriodBounds(period?: string): {
  periodKey: string;
  periodStart: Date;
  periodEnd: Date;
} {
  let year: number;
  let monthIndex: number; // 0-11

  if (period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    const [y, m] = period.split("-").map(Number);
    year = y;
    monthIndex = m - 1;
  } else {
    // Par défaut : mois calendaire précédent en UTC
    const now = new Date();
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    year = prev.getUTCFullYear();
    monthIndex = prev.getUTCMonth();
  }

  const periodStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const periodEnd = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
  const periodKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

  return { periodKey, periodStart, periodEnd };
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function buildInvoiceNumber(
  type: InvoiceType,
  periodKey: string,
  partnerId: string
): string {
  const prefixMap: Record<InvoiceType, string> = {
    commission: "INV-COM",
    subscription: "INV-SUB",
    boost: "INV-BST",
  };
  const compactPeriod = periodKey.replace("-", "");
  const shortPartner = partnerId.slice(-6).toUpperCase();
  return `${prefixMap[type]}-${compactPeriod}-${shortPartner}`;
}

export interface MonthlyPartnerBillingResult {
  partnerId: string;
  period: string;
  createdInvoiceIds: string[];
  skippedTypes: InvoiceType[];
}

export async function generateMonthlyB2BInvoicesForPartner(params: {
  partnerId: string;
  period?: string;
  forceRegenerate?: boolean;
}): Promise<MonthlyPartnerBillingResult> {
  const { periodKey, periodStart, periodEnd } = getMonthPeriodBounds(params.period);

  const partner = await prisma.user.findUnique({
    where: { id: params.partnerId },
    include: { offer: true },
  });

  if (!partner) {
    throw new Error(`Partner not found: ${params.partnerId}`);
  }

  const vatInfo = resolveB2BVat({
    country: partner.country,
    vat: partner.vat,
    vatCheckFailed: partner.vatCheckFailed,
  });

  const partnerSnapshot = {
    company: partner.company || partner.publicName || partner.name || "",
    publicName: partner.publicName || "",
    email: partner.email || "",
    vat: vatInfo.normalizedVat,
    country: vatInfo.countryCode,
    address: [
      [partner.number, partner.street].filter(Boolean).join(" "),
      [partner.postal, partner.city].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join(", "),
  };

  // 1. Commissions brutes sur commandes confirmées/payées de la période
  const commissions = await prisma.commission.findMany({
    where: {
      partnerId: partner.id,
      createdAt: {
        gte: periodStart,
        lte: periodEnd,
      },
      order: {
        paidAt: { not: null },
      },
    },
    include: {
      order: {
        select: {
          id: true,
          status: true,
          total: true,
        },
      },
    },
  });

  const grossCommissions = roundMoney(
    commissions.reduce((acc, c) => acc + Number(c.commissionAmount || 0), 0)
  );

  // 2. Avoirs émis sur la période (Module 1 : isCreditNote === true, montants négatifs)
  const periodInvoices = await prisma.invoice.findMany({
    where: {
      partnerId: partner.id,
      createdAt: {
        gte: periodStart,
        lte: periodEnd,
      },
    },
  });

  const creditNotesOnPeriod = periodInvoices.filter((inv) => {
    const meta = (inv.metadata || {}) as Record<string, unknown>;
    return meta.isCreditNote === true;
  });

  const creditsAmount = roundMoney(
    creditNotesOnPeriod.reduce((acc, cn) => acc + Number(cn.amount || 0), 0)
  ); // négatif ou 0

  const netCommissionAmount = roundMoney(grossCommissions + creditsAmount);

  // 3. Abonnement mensuel (si offre associée et hors période gratuite active)
  const isFreePeriodActive =
    partner.freeUntil !== null && partner.freeUntil > periodEnd;
  const rawSubscriptionPrice = Number(partner.offer?.subscriptionPrice || 0);
  const subscriptionAmount =
    !isFreePeriodActive && rawSubscriptionPrice > 0
      ? roundMoney(rawSubscriptionPrice)
      : 0;

  // 4. Boosts créés sur la période (avec remise éventuelle de l'offre en %)
  const boosts = await prisma.boost.findMany({
    where: {
      partnerId: partner.id,
      createdAt: {
        gte: periodStart,
        lte: periodEnd,
      },
    },
  });

  const boostDiscountRate = Math.min(
    Math.max(Number(partner.offer?.boostDiscount || 0), 0),
    100
  );
  const boostAmount = roundMoney(
    boosts.reduce((acc, b) => {
      const unitPrice = Number(b.price || 0);
      const discounted = unitPrice * (1 - boostDiscountRate / 100);
      return acc + discounted;
    }, 0)
  );

  const candidates: Array<{
    type: InvoiceType;
    amount: number;
    extraMeta: Record<string, unknown>;
  }> = [
    {
      type: "commission",
      amount: netCommissionAmount,
      extraMeta: {
        grossCommissions,
        creditsAmount,
        commissionCount: commissions.length,
        creditNotesCount: creditNotesOnPeriod.length,
      },
    },
    {
      type: "subscription",
      amount: subscriptionAmount,
      extraMeta: {
        offerId: partner.offerId || null,
        offerName: partner.offer?.name || null,
        freeUntil: partner.freeUntil ? partner.freeUntil.toISOString() : null,
      },
    },
    {
      type: "boost",
      amount: boostAmount,
      extraMeta: {
        boostCount: boosts.length,
        boostDiscountRate,
      },
    },
  ];

  const createdInvoiceIds: string[] = [];
  const skippedTypes: InvoiceType[] = [];

  for (const item of candidates) {
    if (item.amount <= 0) {
      skippedTypes.push(item.type);
      continue;
    }

    const existing = await prisma.invoice.findFirst({
      where: {
        partnerId: partner.id,
        type: item.type,
        periodStart,
        periodEnd,
      },
    });

    if (existing && !params.forceRegenerate) {
      skippedTypes.push(item.type);
      continue;
    }

    const vatAmount = roundMoney(item.amount * vatInfo.vatRate);
    const totalAmount = roundMoney(item.amount + vatAmount);
    const invoiceNumber = buildInvoiceNumber(item.type, periodKey, partner.id);

    const metadata: Prisma.InputJsonValue = {
      invoiceNumber,
      billingCycle: "monthly_b2b",
      period: periodKey,
      issuerCountry: "LU",
      vatRule: vatInfo.vatRule,
      vatRate: vatInfo.vatRate,
      vatLegalNotice: vatInfo.legalNotice,
      partnerSnapshot,
      ...item.extraMeta,
    };

    if (existing && params.forceRegenerate) {
      const updated = await prisma.invoice.update({
        where: { id: existing.id },
        data: {
          amount: item.amount,
          vat: vatAmount,
          total: totalAmount,
          metadata,
        },
      });
      createdInvoiceIds.push(updated.id);
    } else {
      const created = await prisma.invoice.create({
        data: {
          partnerId: partner.id,
          type: item.type,
          amount: item.amount,
          vat: vatAmount,
          total: totalAmount,
          periodStart,
          periodEnd,
          paid: false,
          metadata,
        },
      });
      createdInvoiceIds.push(created.id);
    }
  }

  return {
    partnerId: partner.id,
    period: periodKey,
    createdInvoiceIds,
    skippedTypes,
  };
}