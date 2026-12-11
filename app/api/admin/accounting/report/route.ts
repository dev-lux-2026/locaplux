export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  buildDac7Report,
  buildEtvaReport,
  dac7ReportToCsv,
  etvaReportToCsv,
} from "@/lib/accounting/etvaDac7";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user?.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "both").toLowerCase();
    const format = (searchParams.get("format") || "json").toLowerCase();

    const now = new Date();
    const defaultPeriod = `${now.getUTCFullYear()}-${String(
      now.getUTCMonth() + 1
    ).padStart(2, "0")}`;
    const period = searchParams.get("period") || defaultPeriod;

    if (format === "csv") {
      if (type === "dac7") {
        const dac7 = await buildDac7Report(period);
        const csv = dac7ReportToCsv(dac7);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="dac7-${dac7.period}.csv"`,
          },
        });
      }

      const etva = await buildEtvaReport(period);
      const csv = etvaReportToCsv(etva);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="etva-${etva.period}.csv"`,
        },
      });
    }

    if (type === "etva") {
      const etva = await buildEtvaReport(period);
      return NextResponse.json({ ok: true, etva });
    }

    if (type === "dac7") {
      const dac7 = await buildDac7Report(period);
      return NextResponse.json({ ok: true, dac7 });
    }

    const [etva, dac7] = await Promise.all([
      buildEtvaReport(period),
      buildDac7Report(period),
    ]);

    return NextResponse.json({
      ok: true,
      period: etva.period,
      etva,
      dac7,
    });
  } catch (error) {
    console.error("ACCOUNTING REPORT ERROR:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}