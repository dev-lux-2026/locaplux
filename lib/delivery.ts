import prisma from "@/lib/prisma";
import { haversine } from "@/app/utils/haversine";

export interface DeliveryAddressInput {
  street?: string | null;
  number?: string | null;
  postal?: string | null;
  city?: string | null;
  country?: string | null;
}

export interface DeliveryQuoteResult {
  distanceKm: number;
  price: number;
  destinationLabel: string;
  address: {
    street: string;
    number: string;
    postal: string;
    city: string;
    country: string;
  };
  coords: {
    lat: number;
    lng: number;
  };
}

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

export function formatDestinationLabel(addr: {
  street?: string;
  number?: string;
  postal?: string;
  city?: string;
  country?: string;
}): string {
  const streetPart = [addr.street, addr.number].filter(Boolean).join(" ");
  const cityPart = [addr.postal, addr.city].filter(Boolean).join(" ");
  return [streetPart, cityPart, addr.country].filter(Boolean).join(", ");
}

async function geocodeAddress(addr: {
  street?: string;
  number?: string;
  postal?: string;
  city?: string;
  country?: string;
}): Promise<{ lat: number; lng: number } | null> {
  const query = formatDestinationLabel(addr);
  if (!query) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "LocapluxMarketplace/1.0 (contact@locaplux.com)",
        "Accept-Language": "fr",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;

    const lat = Number(data[0].lat);
    const lng = Number(data[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    return { lat, lng };
  } catch {
    return null;
  }
}

export async function calculateDeliveryForProduct(params: {
  productId: string;
  userId?: string | null;
  customAddress?: DeliveryAddressInput | null;
}): Promise<
  | { ok: true; quote: DeliveryQuoteResult }
  | { ok: false; error: string; status: number; code?: string }
> {
  const { productId, userId, customAddress } = params;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      partnerId: true,
      delivery_available: true,
    },
  });

  if (!product) {
    return { ok: false, error: "Produit introuvable.", status: 404 };
  }

  if (!product.delivery_available) {
    return {
      ok: false,
      error: "La livraison n'est pas proposée pour ce produit.",
      status: 400,
    };
  }

  const partner = await prisma.user.findUnique({
    where: { id: product.partnerId },
    select: {
      lat: true,
      lng: true,
      delivery_price_per_km: true,
      delivery_min_price: true,
      delivery_max_price: true,
      delivery_max_km: true,
      delivery_allowed_countries: true,
    },
  });

  if (!partner || partner.lat == null || partner.lng == null) {
    return {
      ok: false,
      error: "Le partenaire n'a pas encore configuré son adresse d'expédition.",
      status: 400,
    };
  }

  const user = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          street: true,
          number: true,
          postal: true,
          city: true,
          country: true,
          lat: true,
          lng: true,
        },
      })
    : null;

  const hasCustom =
    Boolean(cleanStr(customAddress?.city)) ||
    Boolean(cleanStr(customAddress?.postal)) ||
    Boolean(cleanStr(customAddress?.street));

  const resolvedAddress = hasCustom
    ? {
        street: cleanStr(customAddress?.street),
        number: cleanStr(customAddress?.number),
        postal: cleanStr(customAddress?.postal),
        city: cleanStr(customAddress?.city),
        country: cleanStr(customAddress?.country) || cleanStr(user?.country) || "Luxembourg",
      }
    : {
        street: cleanStr(user?.street),
        number: cleanStr(user?.number),
        postal: cleanStr(user?.postal),
        city: cleanStr(user?.city),
        country: cleanStr(user?.country),
      };

  if (!resolvedAddress.city && !resolvedAddress.postal) {
    return {
      ok: false,
      code: "ADDRESS_REQUIRED",
      error:
        "Veuillez renseigner votre adresse de livraison (code postal et ville) pour calculer le tarif.",
      status: 400,
    };
  }

  // Vérification des pays autorisés par le partenaire (si configuré)
  if (
    Array.isArray(partner.delivery_allowed_countries) &&
    partner.delivery_allowed_countries.length > 0 &&
    resolvedAddress.country
  ) {
    const normalizedTarget = resolvedAddress.country.toLowerCase();
    const allowed = partner.delivery_allowed_countries.some(
      (c) => c.trim().toLowerCase() === normalizedTarget
    );
    if (!allowed) {
      return {
        ok: false,
        error: `Ce partenaire ne livre pas vers ${resolvedAddress.country}.`,
        status: 400,
      };
    }
  }

  let coords: { lat: number; lng: number } | null = null;

  // Si on utilise l'adresse du compte et que lat/lng sont déjà en cache sur User
  if (!hasCustom && user?.lat != null && user?.lng != null) {
    coords = { lat: Number(user.lat), lng: Number(user.lng) };
  } else {
    coords = await geocodeAddress(resolvedAddress);

    // Mise en cache des coordonnées sur le profil User si c'est son adresse principale
    if (!hasCustom && userId && coords) {
      await prisma.user
        .update({
          where: { id: userId },
          data: { lat: coords.lat, lng: coords.lng },
        })
        .catch(() => {});
    }
  }

  if (!coords) {
    return {
      ok: false,
      error:
        "Adresse introuvable. Vérifiez le code postal, la ville et le pays.",
      status: 400,
    };
  }

  const distanceKm = haversine(
    Number(partner.lat),
    Number(partner.lng),
    coords.lat,
    coords.lng
  );

  if (
    partner.delivery_max_km != null &&
    distanceKm > Number(partner.delivery_max_km)
  ) {
    return {
      ok: false,
      error: `Livraison impossible : distance de ${distanceKm.toFixed(
        1
      )} km supérieure au rayon maximal du partenaire (${Number(
        partner.delivery_max_km
      )} km).`,
      status: 400,
    };
  }

  let price = distanceKm * Number(partner.delivery_price_per_km ?? 0.8);

  if (partner.delivery_min_price != null) {
    price = Math.max(price, Number(partner.delivery_min_price));
  }
  if (partner.delivery_max_price != null) {
    price = Math.min(price, Number(partner.delivery_max_price));
  }

  const roundedDistance = Math.round(distanceKm * 10) / 10;
  const roundedPrice = Math.round(price * 100) / 100;

  return {
    ok: true,
    quote: {
      distanceKm: roundedDistance,
      price: roundedPrice,
      destinationLabel: formatDestinationLabel(resolvedAddress),
      address: resolvedAddress,
      coords,
    },
  };
}