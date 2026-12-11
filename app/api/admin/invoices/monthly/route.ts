export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  generateMonthlyB2BInvoicesForPartner,
  getMonthPeriodBounds,
} from "@/lib/billing/monthlyB2B";

function isAuthorizedCronOrAdmin(req: Request, sessionRole?: string | null): boolean {
  if (sessionRole === "admin") return true;

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }

  return false;
}

async function runMonthlyInvoicesGeneration(params: {
  period?: string;
  partnerId?: string;
  forceRegenerate?: boolean;
}) {
  const period = typeof params.period === "string" ? params.period : undefined;
  const partnerId =
    typeof params.partnerId === "string" && params.partnerId.trim()
      ? params.partnerId.trim()
      : undefined;
  const forceRegenerate = Boolean(params.forceRegenerate);

  const { periodKey } = getMonthPeriodBounds(period);

  const partners = partnerId
    ? await prisma.user.findMany({
        where: { id: partnerId },
        select: { id: true },
      })
    : await prisma.user.findMany({
        where: {
          OR: [{ role: "partner" }, { status: "approved" }],
        },
        select: { id: true },
      });

  if (partnerId && partners.length === 0) {
    return { status: 404 as const, payload: { error: "Partner not found" } };
  }

  const results = [];
  for (const p of partners) {
    const res = await generateMonthlyB2BInvoicesForPartner({
      partnerId: p.id,
      period: periodKey,
      forceRegenerate,
    });
    results.push(res);
  }

  const totalCreated = results.reduce(
    (sum, r) => sum + r.createdInvoiceIds.length,
    0
  );

  return {
    status: 200 as const,
    payload: {
      ok: true,
      period: periodKey,
      partnersProcessed: results.length,
      invoicesGenerated: totalCreated,
      results,
    },
  };
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorizedCronOrAdmin(req, session?.user?.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") || undefined;
    const partnerId = searchParams.get("partnerId") || undefined;
    const forceRegenerate = searchParams.get("forceRegenerate") === "true";

    const out = await runMonthlyInvoicesGeneration({
      period,
      partnerId,
      forceRegenerate,
    });

    return NextResponse.json(out.payload, { status: out.status });
  } catch (error) {
    console.error("MONTHLY B2B INVOICE GENERATION ERROR (GET):", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorizedCronOrAdmin(req, session?.user?.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const out = await runMonthlyInvoicesGeneration({
      period: body.period,
      partnerId: body.partnerId,
      forceRegenerate: body.forceRegenerate,
    });

    return NextResponse.json(out.payload, { status: out.status });
  } catch (error) {
    console.error("MONTHLY B2B INVOICE GENERATION ERROR (POST):", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}