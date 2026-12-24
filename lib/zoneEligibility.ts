export type ZonePartnerLike = {
  country?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  pickup_country?: string | null;
  pickup_city?: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  delivery_allowed_countries?: string[] | null;
  delivery_max_km?: unknown;
  default_pickup_available?: boolean | null;
};

export type ZoneProductLike = {
  delivery_available?: boolean | null;
  partner?: ZonePartnerLike | null;
};

export type ParsedZoneParams = {
  visitorCountry: string;
  visitorLat: number | null;
  visitorLng: number | null;
  maxPickupKm: number | null;
  strictZone: boolean;
  hasZoneFilter: boolean;
};

export function normalizeCountry(raw: string | null | undefined): string {
  if (!raw) return "";
  const v = raw.trim().toLowerCase();
  if (["lu", "lux", "luxembourg", "l"].includes(v)) return "LU";
  if (["be", "bel", "belgium", "belgique", "belgie", "b"].includes(v)) return "BE";
  if (["fr", "fra", "france", "f"].includes(v)) return "FR";
  if (["de", "deu", "ger", "germany", "allemagne", "deutschland", "d"].includes(v)) return "DE";
  if (["nl", "nld", "netherlands", "pays-bas", "hollande"].includes(v)) return "NL";
  return v.toUpperCase();
}

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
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

export function parseZoneParams(searchParams: URLSearchParams): ParsedZoneParams {
  const visitorCountry = normalizeCountry(searchParams.get("country"));
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const radiusParam = searchParams.get("radius");

  const visitorLat =
    latParam !== null && latParam !== "" && Number.isFinite(Number(latParam))
      ? Number(latParam)
      : null;
  const visitorLng =
    lngParam !== null && lngParam !== "" && Number.isFinite(Number(lngParam))
      ? Number(lngParam)
      : null;

  const parsedRadius =
    radiusParam !== null && radiusParam !== "" && radiusParam !== "unlimited"
      ? Number(radiusParam)
      : null;
  const maxPickupKm =
    parsedRadius !== null && Number.isFinite(parsedRadius) && parsedRadius > 0
      ? parsedRadius
      : null;

  const strictZone = searchParams.get("strictZone") === "1";
  const hasZoneFilter =
    Boolean(visitorCountry) || (visitorLat !== null && visitorLng !== null);

  return {
    visitorCountry,
    visitorLat,
    visitorLng,
    maxPickupKm,
    strictZone,
    hasZoneFilter,
  };
}

export function isProductEligibleForZone(
  p: ZoneProductLike,
  zone: Pick<ParsedZoneParams, "visitorCountry" | "visitorLat" | "visitorLng" | "maxPickupKm">
): boolean {
  const { visitorCountry, visitorLat, visitorLng, maxPickupKm } = zone;
  if (!visitorCountry && (visitorLat === null || visitorLng === null)) return true;

  const partner = p.partner;
  if (!partner) return false;

  const originLat = partner.pickup_lat ?? partner.lat;
  const originLng = partner.pickup_lng ?? partner.lng;
  const originCountry = normalizeCountry(partner.pickup_country ?? partner.country);

  const hasCoords =
    visitorLat !== null &&
    visitorLng !== null &&
    typeof originLat === "number" &&
    typeof originLng === "number";

  const distanceKm = hasCoords
    ? haversineKm(visitorLat, visitorLng, originLat, originLng)
    : null;

  if (maxPickupKm !== null && distanceKm !== null && distanceKm <= maxPickupKm) {
    return true;
  }

  if (p.delivery_available) {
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

  if (partner.default_pickup_available) {
    if (distanceKm !== null) {
      return maxPickupKm === null ? true : distanceKm <= maxPickupKm;
    }
    return maxPickupKm === null || Boolean(visitorCountry && originCountry);
  }

  return false;
}