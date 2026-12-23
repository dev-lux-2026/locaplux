export const dynamic = "force-dynamic";

import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

function normalizeCountry(raw: string | null | undefined): string {
  if (!raw) return "";
  const v = raw.trim().toLowerCase();
  if (["lu", "lux", "luxembourg", "l"].includes(v)) return "LU";
  if (["be", "bel", "belgique", "belgium", "b"].includes(v)) return "BE";
  if (["fr", "fra", "france", "f"].includes(v)) return "FR";
  if (["de", "deu", "germany", "allemagne", "d"].includes(v)) return "DE";
  return v.toUpperCase();
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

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
  const visitorCountry = normalizeCountry(searchParams.get("country"));
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const visitorLat =
    latParam !== null && Number.isFinite(Number(latParam))
      ? Number(latParam)
      : null;
  const visitorLng =
    lngParam !== null && Number.isFinite(Number(lngParam))
      ? Number(lngParam)
      : null;

  const visitorPostal = (searchParams.get("postal") || "").trim().toLowerCase();
  const visitorCity = (searchParams.get("city") || "").trim().toLowerCase();
  const radiusParam = searchParams.get("radius");
  const parsedRadius =
    radiusParam !== null && Number.isFinite(Number(radiusParam))
      ? Math.max(0, Math.round(Number(radiusParam)))
      : 50;

  const query = rawQ.trim();
  const categoryId = rawCategory.trim();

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
    pickup_available: true,
    delivery_available: true,
    category: {
      select: {
        id: true,
        name: true,
        name_fr: true,
      },
    },
    partner: {
      select: {
        country: true,
        city: true,
        lat: true,
        lng: true,
        pickup_country: true,
        pickup_city: true,
        pickup_lat: true,
        pickup_lng: true,
        delivery_allowed_countries: true,
        delivery_max_km: true,
        default_pickup_available: true,
        default_delivery_available: true,
      },
    },
  } as const;

  try {
    const boostedIds = await getActiveBoostedProductIds();

    const matchesVisitorZone = (item: ReturnType<typeof mapProduct>) => {
      if (!onlyFulfillable) return true;
      const f = item.fulfillment;
      if (!f) return false;
      const pickupOk =
        Boolean(f.pickupEnabled) &&
        (parsedRadius === 0 ||
          (typeof f.distanceKm === "number" && f.distanceKm <= parsedRadius));
      return Boolean(f.canDeliverToZone) || pickupOk;
    };

    const mapProduct = (p: any) => {
      const partner = p.partner || {};
      const originLat = partner.pickup_lat ?? partner.lat ?? null;
      const originLng = partner.pickup_lng ?? partner.lng ?? null;
      const originCountry = normalizeCountry(partner.pickup_country ?? partner.country);
      const originCity = partner.pickup_city || partner.city || null;

      const distanceKm =
        visitorLat !== null &&
        visitorLng !== null &&
        typeof originLat === "number" &&
        typeof originLng === "number"
          ? Math.round(haversineKm(visitorLat, visitorLng, originLat, originLng) * 10) / 10
          : null;

      const deliveryEnabled =
        p.delivery_available === true ||
        (p.delivery_available === null && partner.default_delivery_available === true);

      const pickupEnabled =
        p.pickup_available === true ||
        (p.pickup_available === null && partner.default_pickup_available !== false);

      const allowedCountries = Array.isArray(partner.delivery_allowed_countries)
        ? partner.delivery_allowed_countries.map(normalizeCountry).filter(Boolean)
        : [];

      const maxDeliveryKm =
        partner.delivery_max_km !== null && partner.delivery_max_km !== undefined
          ? Number(partner.delivery_max_km)
          : null;

      const canDeliverToZone =
        deliveryEnabled &&
        (!visitorCountry ||
          (allowedCountries.length > 0
            ? allowedCountries.includes(visitorCountry)
            : originCountry === visitorCountry)) &&
        (distanceKm === null ||
          maxDeliveryKm === null ||
          !Number.isFinite(maxDeliveryKm) ||
          distanceKm <= maxDeliveryKm) &&
        (!visitorPostal || !originCity || originCity.toLowerCase().includes(visitorCity) || true) &&
        (!visitorCity || true);

      return {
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
        fulfillment: {
          deliveryEnabled,
          pickupEnabled,
          canDeliverToZone,
          deliveryCountries: allowedCountries,
          originCity,
          originCountry: originCountry || null,
          distanceKm,
        },
      };
    };

    // Mode 1 : Aucun mot-clé et aucune catégorie -> suggestions récentes (boostés en premier)
    if (query.length < 2 && !categoryId) {
      const recent = await prisma.product.findMany({
        where: {
          active: true,
          status: "approved",
          
        },
        select: productSelect,
        orderBy: { createdAt: "desc" },
        take: onlyFulfillable ? 120 : 24,
      });

      return NextResponse.json(recent.map(mapProduct).filter(matchesVisitorZone).slice(0, 24));
    }

    // Mode 2 : Navigation par catégorie seule (sans mot-clé)
    if (query.length < 2 && categoryId) {
      const byCategory = await prisma.product.findMany({
        where: {
          active: true,
          status: "approved",
          categoryId,
          
        },
        select: productSelect,
        orderBy: { createdAt: "desc" },
        take: onlyFulfillable ? 150 : 40,
      });

      return NextResponse.json(byCategory.map(mapProduct).filter(matchesVisitorZone).slice(0, 40));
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
      
    };

    const allMatchesRaw = await prisma.product.findMany({
      where: baseWhere,
      select: productSelect,
      take: onlyFulfillable ? 180 : 50,
    });

    const allMatches = allMatchesRaw
      .map(mapProduct)
      .filter(matchesVisitorZone)
      .sort(
        (a, b) =>
          scoreProduct(b, query, fragments) - scoreProduct(a, query, fragments)
      );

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