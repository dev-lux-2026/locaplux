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
  default_delivery_available?: boolean | null;
};

export type ZoneProductLike = {
  pickup_available?: boolean | null;
  delivery_available?: boolean | null;
  partner?: ZonePartnerLike | null;
};

export type ParsedZoneParams = {
  visitorCountry: string;
  visitorLat: number | null;
  visitorLng: number | null;
  maxPickupKm: number | null;
  unlimitedRadius: boolean;
  strictZone: boolean;
  hasZoneFilter: boolean;
};

export function normalizeCountry(raw: string | null | undefined): string {
  if (!raw) return "";
  const v = raw.trim().toUpperCase();
  if (v === "BE" || v === "BELGIQUE" || v === "BELGIUM" || v === "BELGIE") return "BE";
  if (v === "LU" || v === "LUXEMBOURG") return "LU";
  if (v === "FR" || v === "FRANCE") return "FR";
  if (v === "NL" || v === "PAYS-BAS" || v === "PAYS BAS" || v === "NETHERLANDS") return "NL";
  if (v === "DE" || v === "ALLEMAGNE" || v === "GERMANY") return "DE";
  return v.slice(0, 2);
}

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function parseZoneParams(searchParams: URLSearchParams): ParsedZoneParams {
  const visitorCountry = normalizeCountry(searchParams.get("country"));
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const latNum = latParam !== null && latParam !== "" ? Number(latParam) : NaN;
  const lngNum = lngParam !== null && lngParam !== "" ? Number(lngParam) : NaN;
  const visitorLat = Number.isFinite(latNum) ? latNum : null;
  const visitorLng = Number.isFinite(lngNum) ? lngNum : null;

  const rawMaxPickup = searchParams.get("maxPickupKm") ?? searchParams.get("radius");
  const unlimitedRadius =
    searchParams.get("unlimitedRadius") === "1" ||
    rawMaxPickup === "0" ||
    rawMaxPickup === "unlimited";

  const parsedRadius =
    !unlimitedRadius && rawMaxPickup !== null && rawMaxPickup !== ""
      ? Number(rawMaxPickup)
      : null;

  const maxPickupKm =
    unlimitedRadius
      ? null
      : parsedRadius !== null && Number.isFinite(parsedRadius) && parsedRadius > 0
      ? Math.max(1, Math.min(200, parsedRadius))
      : 30;

  const strictZone = searchParams.get("strictZone") === "1";
  const hasZoneFilter =
    Boolean(visitorCountry) || (visitorLat !== null && visitorLng !== null);

  return {
    visitorCountry,
    visitorLat,
    visitorLng,
    maxPickupKm,
    unlimitedRadius,
    strictZone,
    hasZoneFilter,
  };
}

export function computeZoneDistanceKm(
  p: ZoneProductLike,
  zone: Pick<ParsedZoneParams, "visitorLat" | "visitorLng">
): number | null {
  const partner = p.partner;
  if (!partner) return null;
  const originLat = partner.pickup_lat ?? partner.lat;
  const originLng = partner.pickup_lng ?? partner.lng;
  if (
    zone.visitorLat === null ||
    zone.visitorLng === null ||
    typeof originLat !== "number" ||
    typeof originLng !== "number" ||
    !Number.isFinite(originLat) ||
    !Number.isFinite(originLng)
  ) {
    return null;
  }
  return haversineKm(zone.visitorLat, zone.visitorLng, originLat, originLng);
}

export function isProductEligibleForZone(
  p: ZoneProductLike,
  zone: Pick<
    ParsedZoneParams,
    "visitorCountry" | "visitorLat" | "visitorLng" | "maxPickupKm"
  >
): boolean {
  const { visitorCountry, visitorLat, visitorLng, maxPickupKm } = zone;
  const hasVisitorCoords = visitorLat !== null && visitorLng !== null;
  if (!visitorCountry && !hasVisitorCoords) return true;

  const partner = p.partner;
  if (!partner) return false;

  const originCountry = normalizeCountry(partner.pickup_country ?? partner.country);
  const distanceKm = computeZoneDistanceKm(p, { visitorLat, visitorLng });

  // 1. Livraison dans la zone
  const deliveryEnabled =
    p.delivery_available === true ||
    (p.delivery_available == null && partner.default_delivery_available === true);

  if (deliveryEnabled) {
    const allowedCountries = (partner.delivery_allowed_countries || [])
      .map(normalizeCountry)
      .filter(Boolean);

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

  // 2. Retrait (à emporter) : transfrontalier si coords + rayon X km, sinon pays seul ou sans limite
  const pickupEnabled =
    p.pickup_available === false
      ? false
      : p.pickup_available === true || partner.default_pickup_available !== false;

  if (pickupEnabled) {
    if (maxPickupKm === null) return true; // "Sans limite" avec zone définie
    if (distanceKm !== null) return distanceKm <= maxPickupKm;
    if (!hasVisitorCoords && visitorCountry && originCountry) {
      return visitorCountry === originCountry;
    }
    return false;
  }

  return false;
}

export function sortProductsByZone<T extends ZoneProductLike & { isBoosted?: boolean; createdAt?: string | Date }>(
  items: T[],
  zone: Pick<ParsedZoneParams, "visitorCountry" | "visitorLat" | "visitorLng">
): T[] {
  return [...items].sort((a, b) => {
    const aBoost = a.isBoosted ? 1 : 0;
    const bBoost = b.isBoosted ? 1 : 0;
    if (aBoost !== bBoost) return bBoost - aBoost;

    const dA = computeZoneDistanceKm(a, zone);
    const dB = computeZoneDistanceKm(b, zone);
    if (dA !== null && dB !== null && dA !== dB) return dA - dB;
    if (dA !== null && dB === null) return -1;
    if (dA === null && dB !== null) return 1;

    const cA = a.partner?.country ? normalizeCountry(a.partner.country) : "";
    const cB = b.partner?.country ? normalizeCountry(b.partner.country) : "";
    if (zone.visitorCountry) {
      const mA = cA === zone.visitorCountry ? 1 : 0;
      const mB = cB === zone.visitorCountry ? 1 : 0;
      if (mA !== mB) return mB - mA;
    }

    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });
}
