export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { buildDac7Report, buildEtvaReport } from "@/lib/accounting/etvaDac7";
import { sendMonthlyAdminReminder } from "@/lib/emails/alerts/sendMonthlyAdminReminder";

function getPreviousMonthKey(referenceDate = new Date()): string {
  const prev = new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() - 1, 1)
  );
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function GET(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") || getPreviousMonthKey();
    const year = period.slice(0, 4);

    const [etva, dac7, invoicesCount] = await Promise.all([
      buildEtvaReport(period),
      buildDac7Report(year),
      prisma.invoice.count({
        where: {
          metadata: {
            path: ["period"],
            equals: period,
          },
        },
      }),
    ]);

    const incompleteSellers = dac7.sellers
      .filter((s) => !s.dac7Complete)
      .map((s) => ({
        partnerId: s.partnerId,
        companyName: s.companyName,
        email: s.email,
        missingFields: s.missingFields,
      }));

    const checklist = [
      {
        id: "monthly-invoices",
        label: `Générer / vérifier les factures mensuelles B2B (${period})`,
        done: invoicesCount > 0,
        detail: `${invoicesCount} facture(s) enregistrée(s) pour ${period}`,
      },
      {
        id: "etva-export",
        label: `Exporter et transmettre le relevé eTVA (${period})`,
        done: false,
        detail: `HT total : ${etva.summary.totalNetHt.toFixed(2)} € | TVA : ${etva.summary.totalVatCollected.toFixed(2)} €`,
      },
      {
        id: "dac7-check",
        label: `Vérifier les dossiers partenaires DAC7 / TVA (${year})`,
        done: incompleteSellers.length === 0,
        detail: `${incompleteSellers.length} partenaire(s) incomplet(s) ou en échec TVA`,
      },
    ];

    const emailResult = await sendMonthlyAdminReminder({
      period,
      year,
      checklist,
      etvaSummary: etva.summary,
      incompleteSellers,
    });

    return NextResponse.json({
      ok: true,
      period,
      year,
      emailSent: emailResult,
      checklist,
      etvaSummary: etva.summary,
      incompleteSellers,
    });
  } catch (error) {
    console.error("MONTHLY ADMIN REMINDER ERROR:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}