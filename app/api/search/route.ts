export const dynamic = "force-dynamic";

import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

function buildTrigrams(input: string): string[] {
  const normalized = input.trim().toLowerCase();
  const fragments: string[] = [];
  for (let i = 0; i <= normalized.length - 3; i++) {
    const frag = normalized.substring(i, i + 3).trim();
    if (frag.length === 3 && !fragments.includes(frag)) {
      fragments.push(frag);
    }
  }
  if (fragments.length === 0 && normalized.length > 0) {
    fragments.push(normalized);
  }
  return fragments;
}

function scoreProduct(
  product: {
    name: string;
    description?: string | null;
    category?: { name?: string | null } | null;
    isBoosted?: boolean;
  },
  query: string,
  fragments: string[]
): number {
  const qLower = query.toLowerCase();
  const nameLower = product.name.toLowerCase();
  const descLower = (product.description || "").toLowerCase();
  const catLower = (product.category?.name || "").toLowerCase();

  let score = 0;
  if (product.isBoosted) score += 25;
  if (nameLower === qLower) score += 100;
  else if (nameLower.startsWith(qLower)) score += 60;
  else if (nameLower.includes(qLower)) score += 40;

  if (catLower.includes(qLower)) score += 20;
  if (descLower.includes(qLower)) score += 15;

  const matchedFragments = fragments.filter((f) => nameLower.includes(f)).length;
  score += matchedFragments * 5;

  return score;
}

async function getActiveBoostedProductIds(): Promise<Set<string>> {
  try {
    const now = new Date();
    const boosts = await prisma.boost.findMany({
      where: {
        productId: { not: null },
        createdAt: { lte: now },
      },
      select: {
        productId: true,
        createdAt: true,
        expiresAt: true,
        duration: true,
      },
    });

    const ids = new Set<string>();
    for (const boost of boosts) {
      if (!boost.productId) continue;
      const isActive = boost.expiresAt
        ? new Date(boost.expiresAt) > now
        : (() => {
            const endDate = new Date(boost.createdAt);
            endDate.setDate(endDate.getDate() + (Number(boost.duration) || 7));
            return endDate > now;
          })();
      if (isActive) {
        ids.add(boost.productId);
      }
    }
    return ids;
  } catch (err) {
    console.error("Erreur récupération boosts actifs search:", err);
    return new Set();
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawQ = searchParams.get("q") || searchParams.get("query") || "";
  const rawCategory = searchParams.get("category") || "";
  const onlyFulfillable = searchParams.get("onlyFulfillable") === "1";

  const query = rawQ.trim();
  const categoryId = rawCategory.trim();

  const fulfillableClause = onlyFulfillable
    ? {
        OR: [
          { pickup_available: true },
          { delivery_available: true },
        ],
      }
    : undefined;

  const productSelect = {
    id: true,
    name: true,
    images: true,
    prix_locaplux: true,
    prix_normal: true,
    condition: true,
    stock: true,
    description: true,
    createdAt: true,
    category: {
      select: {
        id: true,
        name: true,
        name_fr: true,
      },
    },
  } as const;

  try {
    const boostedIds = await getActiveBoostedProductIds();

    const mapProduct = (p: any) => ({
      id: p.id,
      name: p.name,
      images: p.images,
      prix_locaplux: p.prix_locaplux,
      prix_normal: p.prix_normal,
      condition: p.condition,
      stock: p.stock,
      description: p.description,
      createdAt: p.createdAt,
      category: p.category
        ? {
            id: p.category.id,
            name: p.category.name_fr || p.category.name,
          }
        : null,
      isBoosted: boostedIds.has(p.id),
    });

    // Mode 1 : Aucun mot-clé et aucune catégorie -> suggestions récentes (boostés en premier)
    if (query.length < 2 && !categoryId) {
      const recent = await prisma.product.findMany({
        where: {
          active: true,
          status: "approved",
          ...(fulfillableClause ? { AND: [fulfillableClause] } : {}),
        },
        select: productSelect,
        orderBy: { createdAt: "desc" },
        take: 24,
      });

      const mapped = recent.map(mapProduct);
      return NextResponse.json(mapped);
    }

    // Mode 2 : Navigation par catégorie seule (sans mot-clé)
    if (query.length < 2 && categoryId) {
      const byCategory = await prisma.product.findMany({
        where: {
          active: true,
          status: "approved",
          categoryId,
          ...(fulfillableClause ? { AND: [fulfillableClause] } : {}),
        },
        select: productSelect,
        orderBy: { createdAt: "desc" },
        take: 40,
      });

      const mapped = byCategory.map(mapProduct);
      return NextResponse.json(mapped);
    }

    // Mode 3 : Recherche par mot-clé (avec ou sans catégorie)
    const fragments = buildTrigrams(query);
    const fragmentConditions = fragments.map((frag) => ({
      name: { contains: frag, mode: "insensitive" as const },
    }));

    const baseWhere: any = {
      active: true,
      status: "approved",
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { description: { contains: query, mode: "insensitive" } },
        { category: { name: { contains: query, mode: "insensitive" } } },
        { category: { name_fr: { contains: query, mode: "insensitive" } } },
        ...fragmentConditions,
      ],
      ...(fulfillableClause ? { AND: [fulfillableClause] } : {}),
    };

    const allMatchesRaw = await prisma.product.findMany({
      where: baseWhere,
      select: productSelect,
      take: 50,
    });

    const allMatches = allMatchesRaw
      .map(mapProduct)
      .sort((a, b) => scoreProduct(b, query, fragments) - scoreProduct(a, query, fragments));

    if (!categoryId) {
      return NextResponse.json(allMatches);
    }

    const inCategory = allMatches.filter((p) => p.category?.id === categoryId);
    if (inCategory.length > 0) {
      return NextResponse.json(inCategory);
    }

    return NextResponse.json(allMatches);
  } catch (error) {
    console.error("Erreur moteur de recherche :", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}