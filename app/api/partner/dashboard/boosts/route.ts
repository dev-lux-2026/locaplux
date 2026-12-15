export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

const DEFAULT_BOOST_DURATION_DAYS = 7;
const DEFAULT_BOOST_BASE_PRICE = 15;

export async function GET() {
  const session = await getServerSession(authOptions);

  const role = session?.user?.role ?? "";
  if (!session || role !== "partner") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const partnerId = session.user!.id;

  const [boosts, partner] = await Promise.all([
    prisma.boost.findMany({
      where: {
        partnerId,
        expiresAt: { gte: new Date() },
      },
      include: {
        product: true,
      },
      orderBy: { expiresAt: "asc" },
    }),
    prisma.user.findUnique({
      where: { id: partnerId },
      select: {
        freeBoostCredits: true,
        offer: {
          select: {
            name: true,
            boostDiscount: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json({
    boosts,
    freeBoostCredits: partner?.freeBoostCredits ?? 0,
    boostDiscount: partner?.offer?.boostDiscount ?? 0,
    offerName: partner?.offer?.name ?? null,
    defaultDurationDays: DEFAULT_BOOST_DURATION_DAYS,
    defaultBasePrice: DEFAULT_BOOST_BASE_PRICE,
  });
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const role = session?.user?.role ?? "";
    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const partnerId = session.user!.id;
    const body = await req.json();
    const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
    const durationDays = Number(body?.durationDays) > 0 ? Math.min(Number(body.durationDays), 30) : DEFAULT_BOOST_DURATION_DAYS;

    if (!productId) {
      return NextResponse.json({ error: "Identifiant produit requis." }, { status: 400 });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        partnerId,
      },
      select: {
        id: true,
        name: true,
        status: true,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });
    }

    if (product.status !== "approved") {
      return NextResponse.json(
        { error: "Seul un produit en ligne peut être mis en avant." },
        { status: 400 }
      );
    }

    const now = new Date();
    const existingActiveBoost = await prisma.boost.findFirst({
      where: {
        partnerId,
        productId: product.id,
        expiresAt: { gt: now },
      },
    });

    if (existingActiveBoost) {
      return NextResponse.json(
        { error: "Ce produit bénéficie déjà d'une mise en avant active." },
        { status: 409 }
      );
    }

    const partner = await prisma.user.findUnique({
      where: { id: partnerId },
      select: {
        freeBoostCredits: true,
        offer: {
          select: {
            boostDiscount: true,
          },
        },
      },
    });

    const availableCredits = Number(partner?.freeBoostCredits ?? 0);
    const usedFreeCredit = availableCredits > 0;
    const unitPrice = usedFreeCredit ? 0 : DEFAULT_BOOST_BASE_PRICE;
    const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const createdBoost = await prisma.$transaction(async (tx) => {
      if (usedFreeCredit) {
        await tx.user.update({
          where: { id: partnerId },
          data: {
            freeBoostCredits: { decrement: 1 },
          },
        });
      }

      return tx.boost.create({
        data: {
          title: `Mise en avant ${durationDays}j — ${product.name}`,
          price: unitPrice,
          duration: durationDays,
          partnerId,
          productId: product.id,
          expiresAt,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      boost: createdBoost,
      usedFreeCredit,
      remainingFreeCredits: usedFreeCredit ? availableCredits - 1 : 0,
      discountRate: partner?.offer?.boostDiscount ?? 0,
    });
  } catch (error) {
    console.error("POST /api/partner/dashboard/boosts error:", error);
    return NextResponse.json(
      { error: "Impossible d'activer le boost sur ce produit." },
      { status: 500 }
    );
  }
}