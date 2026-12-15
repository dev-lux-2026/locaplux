export const dynamic = "force-dynamic";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const now = new Date();

    const boosts = await prisma.boost.findMany({
      where: {
        productId: { not: null },
        createdAt: {
          lte: now,
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            images: true,
            prix_locaplux: true,
            stock: true,
            active: true,
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const activeBoosts = boosts.filter((boost) => {
      if (boost.expiresAt) {
        return new Date(boost.expiresAt) > now;
      }
      const endDate = new Date(boost.createdAt);
      endDate.setDate(endDate.getDate() + (Number(boost.duration) || 7));
      return endDate > now;
    });

    const seenIds = new Set<string>();
    const featuredProducts = activeBoosts
      .map((boost) => boost.product)
      .filter((p): p is NonNullable<typeof p> => {
        if (!p || seenIds.has(p.id)) return false;
        const isValid =
          p.active === true &&
          p.status === "approved" &&
          Number(p.stock ?? 0) > 0 &&
          Array.isArray(p.images) &&
          p.images.length > 0;
        if (isValid) {
          seenIds.add(p.id);
          return true;
        }
        return false;
      })
      .slice(0, 10);

    return NextResponse.json(featuredProducts);
  } catch (error) {
    console.error("Erreur featured:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits mis en avant." },
      { status: 500 }
    );
  }
}