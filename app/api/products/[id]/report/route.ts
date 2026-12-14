import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

const ALLOWED_REASONS = [
  "counterfeit",
  "unsafe_product",
  "illegal_content",
  "misleading_info",
  "other",
] as const;

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const productId = params?.id;
    if (!productId) {
      return NextResponse.json(
        { error: "Identifiant produit manquant." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const reason = String(body?.reason || "");
    const description = String(body?.description || "").trim();
    const reporterEmail = body?.reporterEmail
      ? String(body.reporterEmail).trim()
      : null;

    if (!ALLOWED_REASONS.includes(reason as (typeof ALLOWED_REASONS)[number])) {
      return NextResponse.json(
        { error: "Veuillez sélectionner un motif valide." },
        { status: 400 }
      );
    }

    if (description.length < 10) {
      return NextResponse.json(
        {
          error:
            "Veuillez détailler votre signalement (10 caractères minimum).",
        },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Produit introuvable." },
        { status: 404 }
      );
    }

    const session = await getServerSession(authOptions);
    const reporterId = (session?.user as { id?: string } | undefined)?.id ?? null;

    if (!reporterId && !reporterEmail) {
      return NextResponse.json(
        {
          error:
            "Veuillez renseigner votre adresse e-mail afin de recevoir un accusé de réception (DSA Art. 16).",
        },
        { status: 400 }
      );
    }

    const report = await prisma.productReport.create({
      data: {
        productId,
        reporterId,
        reporterEmail: reporterEmail || session?.user?.email || null,
        reason: reason as (typeof ALLOWED_REASONS)[number],
        description: description.slice(0, 2000),
      },
    });

    return NextResponse.json({ ok: true, reportId: report.id });
  } catch (error) {
    console.error("Erreur création signalement DSA:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'enregistrement du signalement." },
      { status: 500 }
    );
  }
}