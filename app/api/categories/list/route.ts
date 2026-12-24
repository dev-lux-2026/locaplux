export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getLocale } from "next-intl/server";

const approvedProductWhere = {
  status: "approved" as const,
};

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
    const locale = await getLocale();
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
    const hasZoneFilter =
      Boolean(visitorCountry) || (visitorLat !== null && visitorLng !== null);

    const categories = await prisma.category.findMany({
      where: {
        products: {
          some: approvedProductWhere,
        },
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        name_fr: true,
        name_en: true,
        name_lu: true,
        products: {
          where: approvedProductWhere,
          select: {
            images: true,
            delivery_available: true,
            partner: {
              select: {
                country: true,
                lat: true,
                lng: true,
                pickup_country: true,
                pickup_lat: true,
                pickup_lng: true,
                delivery_allowed_countries: true,
                delivery_max_km: true,
                default_pickup_available: true,
              },
            },
          },
          take: 30,
        },
      },
    });

    const mapped = categories
      .map((c) => {
        const eligibleProducts = hasZoneFilter
          ? c.products.filter((p) =>
              isProductEligibleForZone(p, visitorCountry, visitorLat, visitorLng, maxPickupKm)
            )
          : c.products;

        const pool = strictZone
          ? eligibleProducts
          : eligibleProducts.length > 0
          ? eligibleProducts
          : c.products;

        if (strictZone && eligibleProducts.length === 0) return null;

        const imgProduct = pool.find((p) => Array.isArray(p.images) && p.images[0]) ?? c.products[0];
        return {
          id: c.id,
          name:
            locale === "fr"
              ? c.name_fr || c.name
              : locale === "en"
              ? c.name_en || c.name_fr || c.name
              : c.name_lu || c.name_fr || c.name,
          image: imgProduct?.images?.[0] || null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return NextResponse.json(mapped);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}