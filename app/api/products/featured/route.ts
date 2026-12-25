export const dynamic = "force-dynamic";
import prisma from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";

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

type BoostProductWithPartner = {
  id: string;
  name: string;
  slug: string;
  images: string[];
  prix_locaplux: number | null;
  stock: number;
  active: boolean;
  status: string;
  pickup_available: boolean | null;
  delivery_available: boolean | null;
  partner: {
    country: string | null;
    city: string | null;
    lat: number | null;
    lng: number | null;
    pickup_country: string | null;
    pickup_city: string | null;
    pickup_lat: number | null;
    pickup_lng: number | null;
    delivery_allowed_countries: string[];
    delivery_max_km: unknown;
    default_pickup_available: boolean | null;
    default_delivery_available: boolean | null;
  };
};

function isBoostEligibleForZone(
  p: BoostProductWithPartner,
  visitorCountry: string,
  visitorLat: number | null,
  visitorLng: number | null,
  maxPickupKm: number | null
): boolean {
  if (!visitorCountry && (visitorLat === null || visitorLng === null)) {
    return true;
  }

  const partner = p.partner;
  const originLat = partner.pickup_lat ?? partner.lat;
  const originLng = partner.pickup_lng ?? partner.lng;
  const originCountry = normalizeCountry(partner.pickup_country ?? partner.country);

  const distanceKm =
    visitorLat !== null &&
    visitorLng !== null &&
    originLat !== null &&
    originLng !== null
      ? haversineKm(visitorLat, visitorLng, originLat, originLng)
      : null;

  // 1. Livraison possible pour la zone du visiteur
  const deliveryEnabled =
    p.delivery_available === true ||
    (p.delivery_available === null && partner.default_delivery_available === true);

  if (deliveryEnabled) {
    const allowedCountries = (partner.delivery_allowed_countries || []).map(
      normalizeCountry
    );
    const countryOk =
      allowedCountries.length === 0
        ? Boolean(visitorCountry && originCountry && visitorCountry === originCountry)
        : Boolean(visitorCountry && allowedCountries.includes(visitorCountry));

    const maxDeliveryKm =
      partner.delivery_max_km !== null && partner.delivery_max_km !== undefined
        ? Number(partner.delivery_max_km)
        : null;

    const rangeOk =
      distanceKm === null ||
      maxDeliveryKm === null ||
      !Number.isFinite(maxDeliveryKm) ||
      distanceKm <= maxDeliveryKm;

    if (countryOk && rangeOk) {
      return true;
    }
  }

  // 2. Sinon : retrait sur place à proximité (ou même pays si pas de GPS)
  const pickupEnabled =
    p.pickup_available === false
      ? false
      : p.pickup_available === true || partner.default_pickup_available !== false;

  if (pickupEnabled) {
    if (maxPickupKm === null) { return true; }
    if (distanceKm !== null) { return distanceKm <= maxPickupKm; }
    if (visitorCountry && originCountry) {
      return visitorCountry === originCountry;
    }
  }

  return false;
}

export async function GET(req: NextRequest) {
  try {
    const now = new Date();
    const { searchParams } = new URL(req.url);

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
    const rawMaxPickup = searchParams.get("maxPickupKm");
    const unlimitedRadius = searchParams.get("unlimitedRadius") === "1" || rawMaxPickup === "0" || rawMaxPickup === "unlimited";
    const maxPickupKm: number | null = unlimitedRadius ? null : Math.max(1, Math.min(200, Number(rawMaxPickup ?? 30) || 30));
    const strictZone = searchParams.get("strictZone") === "1";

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
            pickup_available: true,
            delivery_available: true,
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
    const validBoostProducts = activeBoosts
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
      });

    const hasZoneFilter =
      Boolean(visitorCountry) || (visitorLat !== null && visitorLng !== null);

    const eligibleProducts = hasZoneFilter
      ? validBoostProducts.filter((p) =>
          isBoostEligibleForZone(
            p as unknown as BoostProductWithPartner,
            visitorCountry,
            visitorLat,
            visitorLng,
            maxPickupKm
          )
        )
      : validBoostProducts;

    const zoneFallbackNotice = hasZoneFilter && eligibleProducts.length === 0 && !strictZone;
    const baseList = strictZone
      ? eligibleProducts
      : eligibleProducts.length > 0
        ? eligibleProducts
        : validBoostProducts;

    const finalProducts = baseList
      .slice(0, 10)
      .map(({ partner: _partner, ...rest }) => ({ ...rest, zoneFallbackNotice }));

    return NextResponse.json(finalProducts);
  } catch (error) {
    console.error("Erreur featured:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits mis en avant." },
      { status: 500 }
    );
  }
}