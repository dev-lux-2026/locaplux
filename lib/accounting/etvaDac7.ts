import prisma from "@/lib/prisma";
import { validateEuVatFormat } from "@/lib/validation/partner";

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getMetadataObject(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    return metadata as Record<string, unknown>;
  }
  return {};
}

export function resolvePeriodRange(period: string): {
  label: string;
  start: Date;
  end: Date;
} {
  // Format année "YYYY" (ex. "2026")
  if (/^\d{4}$/.test(period)) {
    const year = Number(period);
    return {
      label: String(year),
      start: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
    };
  }

  // Format mois "YYYY-MM" (ex. "2026-11")
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    const [year, month] = period.split("-").map(Number);
    return {
      label: period,
      start: new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
    };
  }

  throw new Error(
    `Invalid period "${period}". Expected "YYYY" or "YYYY-MM".`
  );
}

export interface EtvaCountryBreakdown {
  countryCode: string;
  vatRule: string;
  invoiceCount: number;
  creditNoteCount: number;
  netHt: number;
  vatAmount: number;
  netTtc: number;
}

export interface EtvaReport {
  period: string;
  start: string;
  end: string;
  issuerCountry: "LU";
  summary: {
    luStandardHt: number;
    luStandardVat: number;
    luStandardTtc: number;
    euReverseChargeHt: number;
    euReverseChargeVat: number;
    creditNotesHt: number;
    creditNotesVat: number;
    creditNotesTtc: number;
    totalNetHt: number;
    totalVatCollected: number;
    totalNetTtc: number;
  };
  byCountry: EtvaCountryBreakdown[];
}

export async function buildEtvaReport(period: string): Promise<EtvaReport> {
  const { label, start, end } = resolvePeriodRange(period);

  const invoices = await prisma.invoice.findMany({
    where: {
      createdAt: {
        gte: start,
        lte: end,
      },
    },
    include: {
      partner: {
        select: {
          country: true,
          vat: true,
          vatCheckFailed: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  let luStandardHt = 0;
  let luStandardVat = 0;
  let euReverseChargeHt = 0;
  let euReverseChargeVat = 0;
  let creditNotesHt = 0;
  let creditNotesVat = 0;
  let creditNotesTtc = 0;

  const countryMap = new Map<
    string,
    {
      countryCode: string;
      vatRule: string;
      invoiceCount: number;
      creditNoteCount: number;
      netHt: number;
      vatAmount: number;
      netTtc: number;
    }
  >();

  for (const inv of invoices) {
    const meta = getMetadataObject(inv.metadata);
    const isCreditNote =
      meta.isCreditNote === true || Number(inv.amount) < 0;

    const snapshot =
      meta.partnerSnapshot &&
      typeof meta.partnerSnapshot === "object" &&
      !Array.isArray(meta.partnerSnapshot)
        ? (meta.partnerSnapshot as Record<string, unknown>)
        : null;

    const rawCountry =
      (typeof snapshot?.country === "string" && snapshot.country) ||
      inv.partner?.country ||
      "LU";
    const parsedVat = inv.partner?.vat
      ? validateEuVatFormat(inv.partner.vat)
      : null;

    const countryCode =
      parsedVat && parsedVat.countryCode.length === 2
        ? parsedVat.countryCode
        : rawCountry.trim().toUpperCase() === "LUXEMBOURG"
          ? "LU"
          : rawCountry.trim().toUpperCase().slice(0, 2) || "LU";

    const vatRule =
      (typeof meta.vatRule === "string" && meta.vatRule) ||
      (countryCode !== "LU" && parsedVat?.valid && !inv.partner?.vatCheckFailed
        ? "EU_REVERSE_CHARGE"
        : "LU_STANDARD");

    const amt = Number(inv.amount || 0);
    const vat = Number(inv.vat || 0);
    const tot = Number(inv.total || 0);

    if (isCreditNote) {
      creditNotesHt += amt;
      creditNotesVat += vat;
      creditNotesTtc += tot;
    }

    if (vatRule === "EU_REVERSE_CHARGE") {
      euReverseChargeHt += amt;
      euReverseChargeVat += vat;
    } else {
      luStandardHt += amt;
      luStandardVat += vat;
    }

    const key = `${countryCode}__${vatRule}`;
    const current = countryMap.get(key) || {
      countryCode,
      vatRule,
      invoiceCount: 0,
      creditNoteCount: 0,
      netHt: 0,
      vatAmount: 0,
      netTtc: 0,
    };

    if (isCreditNote) {
      current.creditNoteCount += 1;
    } else {
      current.invoiceCount += 1;
    }
    current.netHt += amt;
    current.vatAmount += vat;
    current.netTtc += tot;

    countryMap.set(key, current);
  }

  const totalNetHt = roundMoney(luStandardHt + euReverseChargeHt);
  const totalVatCollected = roundMoney(luStandardVat + euReverseChargeVat);
  const totalNetTtc = roundMoney(totalNetHt + totalVatCollected);

  const byCountry = Array.from(countryMap.values())
    .map((entry) => ({
      ...entry,
      netHt: roundMoney(entry.netHt),
      vatAmount: roundMoney(entry.vatAmount),
      netTtc: roundMoney(entry.netTtc),
    }))
    .sort((a, b) => a.countryCode.localeCompare(b.countryCode));

  return {
    period: label,
    start: start.toISOString(),
    end: end.toISOString(),
    issuerCountry: "LU",
    summary: {
      luStandardHt: roundMoney(luStandardHt),
      luStandardVat: roundMoney(luStandardVat),
      luStandardTtc: roundMoney(luStandardHt + luStandardVat),
      euReverseChargeHt: roundMoney(euReverseChargeHt),
      euReverseChargeVat: roundMoney(euReverseChargeVat),
      creditNotesHt: roundMoney(creditNotesHt),
      creditNotesVat: roundMoney(creditNotesVat),
      creditNotesTtc: roundMoney(creditNotesTtc),
      totalNetHt,
      totalVatCollected,
      totalNetTtc,
    },
    byCountry,
  };
}

export interface Dac7SellerRow {
  partnerId: string;
  companyName: string;
  email: string;
  country: string;
  address: string;
  vatNumber: string | null;
  vatValidFormat: boolean;
  vatCheckFailed: boolean;
  paidOrderCount: number;
  grossSalesVolume: number;
  platformCommissionsHt: number;
  platformInvoicesTotalTtc: number;
  missingFields: string[];
  dac7Complete: boolean;
}

export interface Dac7Report {
  period: string;
  start: string;
  end: string;
  sellers: Dac7SellerRow[];
}

export async function buildDac7Report(period: string): Promise<Dac7Report> {
  const { label, start, end } = resolvePeriodRange(period);

  const partners = await prisma.user.findMany({
    where: {
      OR: [
        { role: "partner" },
        { status: "approved" },
        {
          ordersAsPartner: {
            some: {
              paidAt: { not: null, gte: start, lte: end },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      company: true,
      publicName: true,
      country: true,
      street: true,
      number: true,
      postal: true,
      city: true,
      vat: true,
      vatCheckFailed: true,
      ordersAsPartner: {
        where: {
          paidAt: {
            not: null,
            gte: start,
            lte: end,
          },
          status: {
            not: "cancelled",
          },
        },
        select: {
          total: true,
          commissionAmount: true,
        },
      },
      invoices: {
        where: {
          createdAt: {
            gte: start,
            lte: end,
          },
        },
        select: {
          amount: true,
          total: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const sellers: Dac7SellerRow[] = partners.map((p) => {
    const companyName = (p.company || p.publicName || p.name || "").trim();
    const country = (p.country || "").trim().toUpperCase();
    const address = [
      [p.number, p.street].filter(Boolean).join(" ").trim(),
      [p.postal, p.city].filter(Boolean).join(" ").trim(),
    ]
      .filter(Boolean)
      .join(", ");

    const parsedVat = p.vat ? validateEuVatFormat(p.vat) : null;
    const vatValidFormat = Boolean(parsedVat?.valid);

    const paidOrderCount = p.ordersAsPartner.length;
    const grossSalesVolume = roundMoney(
      p.ordersAsPartner.reduce((sum, o) => sum + Number(o.total || 0), 0)
    );
    const platformCommissionsHt = roundMoney(
      p.ordersAsPartner.reduce(
        (sum, o) => sum + Number(o.commissionAmount || 0),
        0
      )
    );
    const platformInvoicesTotalTtc = roundMoney(
      p.invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0)
    );

    const missingFields: string[] = [];
    if (!companyName) missingFields.push("companyName");
    if (!country) missingFields.push("country");
    if (!address) missingFields.push("address");
    if (!p.vat) {
      missingFields.push("vat");
    } else if (!vatValidFormat) {
      missingFields.push("vatFormat");
    }
    if (p.vatCheckFailed) {
      missingFields.push("vatCheckFailed");
    }

    return {
      partnerId: p.id,
      companyName,
      email: p.email || "",
      country,
      address,
      vatNumber: parsedVat?.normalized || p.vat || null,
      vatValidFormat,
      vatCheckFailed: Boolean(p.vatCheckFailed),
      paidOrderCount,
      grossSalesVolume,
      platformCommissionsHt,
      platformInvoicesTotalTtc,
      missingFields,
      dac7Complete: missingFields.length === 0,
    };
  });

  return {
    period: label,
    start: start.toISOString(),
    end: end.toISOString(),
    sellers,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function etvaReportToCsv(report: EtvaReport): string {
  const headers = [
    "Period",
    "IssuerCountry",
    "BuyerCountry",
    "VatRule",
    "InvoiceCount",
    "CreditNoteCount",
    "NetHt",
    "VatAmount",
    "NetTtc",
  ];
  const rows = report.byCountry.map((row) =>
    [
      report.period,
      report.issuerCountry,
      row.countryCode,
      row.vatRule,
      row.invoiceCount,
      row.creditNoteCount,
      row.netHt.toFixed(2),
      row.vatAmount.toFixed(2),
      row.netTtc.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(";")
  );
  return [headers.join(";"), ...rows].join("\n");
}

export function dac7ReportToCsv(report: Dac7Report): string {
  const headers = [
    "Period",
    "PartnerId",
    "CompanyName",
    "Email",
    "Country",
    "Address",
    "VatNumber",
    "VatValidFormat",
    "VatCheckFailed",
    "PaidOrderCount",
    "GrossSalesVolume",
    "PlatformCommissionsHt",
    "PlatformInvoicesTotalTtc",
    "Dac7Complete",
    "MissingFields",
  ];
  const rows = report.sellers.map((s) =>
    [
      report.period,
      s.partnerId,
      s.companyName,
      s.email,
      s.country,
      s.address,
      s.vatNumber || "",
      s.vatValidFormat ? "true" : "false",
      s.vatCheckFailed ? "true" : "false",
      s.paidOrderCount,
      s.grossSalesVolume.toFixed(2),
      s.platformCommissionsHt.toFixed(2),
      s.platformInvoicesTotalTtc.toFixed(2),
      s.dac7Complete ? "true" : "false",
      s.missingFields.join("|"),
    ]
      .map(escapeCsvCell)
      .join(";")
  );
  return [headers.join(";"), ...rows].join("\n");
}