export const dynamic = "force-dynamic";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

function normalizeCountry(raw: string | null | undefined): string {
  if (!raw) return "";
  const v = raw.trim().toLowerCase();
  if (["lu", "lux", "luxembourg", "l"].includes(v)) return "LU";
  if (["be", "bel", "belgium", "belgique", "belgie", "b"].includes(v)) return "BE";
  if (["fr", "fra", "france", "f"].includes(v)) return "FR";
  if (["de", "deu", "ger", "germany", "allemagne", "deutschland", "d"].includes(v)) return "DE";
  if (["nl", "nld", "netherlands", "pays-bas", "hollande"].includes(v)) return "NL";
  return v.toUpperCase();
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isProductEligibleForZone(
  p: any,
  visitorCountry: string,
  visitorLat: number | null,
  visitorLng: number | null,
  maxPickupKm: number
): boolean {
  if (!visitorCountry && (visitorLat === null || visitorLng === null)) return true;
  const partner = p?.partner;
  if (!partner) return false;

  const originLat = partner.pickup_lat ?? partner.lat;
  const originLng = partner.pickup_lng ?? partner.lng;
  const originCountry = normalizeCountry(partner.pickup_country ?? partner.country);

  const distanceKm =
    visitorLat !== null &&
    visitorLng !== null &&
    typeof originLat === "number" &&
    typeof originLng === "number"
      ? haversineKm(visitorLat, visitorLng, originLat, originLng)
      : null;

  const deliveryEnabled = Boolean(p.delivery_available);
  if (deliveryEnabled) {
    const allowedCountries = (partner.delivery_allowed_countries || []).map(normalizeCountry);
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

    if (countryOk && rangeOk) return true;
  }

  const pickupEnabled = Boolean(partner.default_pickup_available);
  if (pickupEnabled) {
    if (distanceKm !== null) return distanceKm <= maxPickupKm;
    if (visitorCountry && originCountry) return visitorCountry === originCountry;
  }

  return false;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const visitorCountry = normalizeCountry(searchParams.get("country"));
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");
    const visitorLat =
      latParam !== null && Number.isFinite(Number(latParam)) ? Number(latParam) : null;
    const visitorLng =
      lngParam !== null && Number.isFinite(Number(lngParam)) ? Number(lngParam) : null;
    const maxPickupKm = Math.max(1, Number(searchParams.get("radius")) || 50);
    const strictZone = searchParams.get("strictZone") === "1";

    const products = await prisma.product.findMany({
      where: {
        active: true,
        status: "approved",
        stock: { gt: 0 },
        images: { isEmpty: false },
        prix_locaplux: { not: null },
        category: { isNot: null },
      },
      orderBy: { stock: "asc" },
      take: 60,
      select: {
        id: true,
        name: true,
        description: true,
        prix_locaplux: true,
        prix_normal: true,
        images: true,
        stock: true,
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
          },
        },
      },
    });

    const hasZoneFilter =
      Boolean(visitorCountry) || (visitorLat !== null && visitorLng !== null);

    const eligible = hasZoneFilter
      ? products.filter((p) =>
          isProductEligibleForZone(p, visitorCountry, visitorLat, visitorLng, maxPickupKm)
        )
      : products;

    const finalList = (strictZone ? eligible : eligible.length > 0 ? eligible : products)
      .slice(0, 20)
      .map(({ partner: _partner, delivery_available: _d, ...rest }) => rest);

    return NextResponse.json(finalList);
  } catch (error) {
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits populaires." },
      { status: 500 }
    );
  }
}