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

const COUNTRY_ALIASES: Record<string, string> = {
  lu: "LU",
  luxembourg: "LU",
  luxemburg: "LU",
  letzebuerg: "LU",
  "lëtzebuerg": "LU",
  fr: "FR",
  france: "FR",
  be: "BE",
  belgique: "BE",
  belgie: "BE",
  "belgië": "BE",
  belgium: "BE",
  de: "DE",
  allemagne: "DE",
  deutschland: "DE",
  germany: "DE",
  nl: "NL",
  "pays-bas": "NL",
  nederland: "NL",
  netherlands: "NL",
};

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function normalizeCountryCode(value: string): string {
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return "";
  return COUNTRY_ALIASES[cleaned] ?? cleaned.toUpperCase();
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

async function geocodeSingleQuery(
  query: string
): Promise<{ lat: number; lng: number } | null> {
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

async function geocodeAddress(addr: {
  street?: string;
  number?: string;
  postal?: string;
  city?: string;
  country?: string;
}): Promise<{ lat: number; lng: number } | null> {
  const fullQuery = formatDestinationLabel(addr);
  const fullResult = await geocodeSingleQuery(fullQuery);
  if (fullResult) return fullResult;

  const fallbackQuery = [addr.postal, addr.city, addr.country]
    .filter(Boolean)
    .join(", ");
  if (fallbackQuery && fallbackQuery !== fullQuery) {
    return geocodeSingleQuery(fallbackQuery);
  }

  return null;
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

  // Récupération du vendeur (stocké sous partnerId)
  const seller = await prisma.user.findUnique({
    where: { id: product.partnerId },
    select: {
      id: true,
      address: true,
      street: true,
      number: true,
      postal: true,
      city: true,
      country: true,
      lat: true,
      lng: true,
      pickup_street: true,
      pickup_number: true,
      pickup_postal: true,
      pickup_city: true,
      pickup_country: true,
      pickup_lat: true,
      pickup_lng: true,
      delivery_price_per_km: true,
      delivery_min_price: true,
      delivery_max_price: true,
      delivery_max_km: true,
      delivery_allowed_countries: true,
    },
  });

  if (!seller) {
    return {
      ok: false,
      error: "Vendeur introuvable.",
      status: 404,
    };
  }

  const pickupAddr = {
    street: cleanStr(seller.pickup_street),
    number: cleanStr(seller.pickup_number),
    postal: cleanStr(seller.pickup_postal),
    city: cleanStr(seller.pickup_city),
    country: cleanStr(seller.pickup_country),
  };

  const hasPickupAddress = Boolean(
    pickupAddr.street || pickupAddr.postal || pickupAddr.city
  );

  let sellerCoords: { lat: number; lng: number } | null = null;

  if (hasPickupAddress) {
    // 1. Priorité à l'adresse d'enlèvement / d'expédition du vendeur
    if (seller.pickup_lat != null && seller.pickup_lng != null) {
      sellerCoords = {
        lat: Number(seller.pickup_lat),
        lng: Number(seller.pickup_lng),
      };
    } else {
      sellerCoords = await geocodeAddress(pickupAddr);
      if (sellerCoords) {
        try {
          await prisma.user.update({
            where: { id: seller.id },
            data: {
              pickup_lat: sellerCoords.lat,
              pickup_lng: sellerCoords.lng,
            },
          });
        } catch (err) {
          console.error(
            "Erreur mise à jour coordonnées pickup vendeur:",
            err
          );
        }
      }
    }
  } else {
    // 2. Repli sur l'adresse principale du vendeur
    if (seller.lat != null && seller.lng != null) {
      sellerCoords = { lat: Number(seller.lat), lng: Number(seller.lng) };
    } else {
      const mainAddr = {
        street: cleanStr(seller.street) || cleanStr(seller.address),
        number: cleanStr(seller.number),
        postal: cleanStr(seller.postal),
        city: cleanStr(seller.city),
        country: cleanStr(seller.country),
      };

      sellerCoords = await geocodeAddress(mainAddr);
      if (sellerCoords) {
        try {
          await prisma.user.update({
            where: { id: seller.id },
            data: { lat: sellerCoords.lat, lng: sellerCoords.lng },
          });
        } catch (err) {
          console.error("Erreur mise à jour coordonnées vendeur:", err);
        }
      }
    }
  }

  if (!sellerCoords) {
    return {
      ok: false,
      error: "L'adresse d'expédition du vendeur n'est pas encore renseignée.",
      status: 400,
    };
  }

  // Récupération de l'adresse de l'acheteur connecté
  const buyer = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          address: true,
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
        country:
          cleanStr(customAddress?.country) ||
          cleanStr(buyer?.country) ||
          "Luxembourg",
      }
    : {
        street: cleanStr(buyer?.street) || cleanStr(buyer?.address),
        number: cleanStr(buyer?.number),
        postal: cleanStr(buyer?.postal),
        city: cleanStr(buyer?.city),
        country: cleanStr(buyer?.country) || "Luxembourg",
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

  // Vérification des pays autorisés par le vendeur (si configuré)
  if (
    Array.isArray(seller.delivery_allowed_countries) &&
    seller.delivery_allowed_countries.length > 0 &&
    resolvedAddress.country
  ) {
    const targetCode = normalizeCountryCode(resolvedAddress.country);
    const allowed = seller.delivery_allowed_countries.some(
      (c) => normalizeCountryCode(c) === targetCode
    );
    if (!allowed) {
      return {
        ok: false,
        error: `Ce vendeur ne livre pas vers ${resolvedAddress.country}.`,
        status: 400,
      };
    }
  }

  let buyerCoords: { lat: number; lng: number } | null = null;

  if (!hasCustom && buyer?.lat != null && buyer?.lng != null) {
    buyerCoords = { lat: Number(buyer.lat), lng: Number(buyer.lng) };
  } else {
    buyerCoords = await geocodeAddress(resolvedAddress);

    if (!hasCustom && userId && buyerCoords) {
      try {
        await prisma.user.update({
          where: { id: userId },
          data: { lat: buyerCoords.lat, lng: buyerCoords.lng },
        });
      } catch (err) {
        console.error("Erreur mise à jour coordonnées acheteur:", err);
      }
    }
  }

  if (!buyerCoords) {
    return {
      ok: false,
      error:
        "Adresse de livraison introuvable. Vérifiez le code postal, la ville et le pays.",
      status: 400,
    };
  }

  const distanceKm = haversine(
    sellerCoords.lat,
    sellerCoords.lng,
    buyerCoords.lat,
    buyerCoords.lng
  );

  if (
    seller.delivery_max_km != null &&
    distanceKm > Number(seller.delivery_max_km)
  ) {
    return {
      ok: false,
      error: `Livraison impossible : distance de ${distanceKm.toFixed(
        1
      )} km supérieure au rayon maximal du vendeur (${Number(
        seller.delivery_max_km
      )} km).`,
      status: 400,
    };
  }

  let price = distanceKm * Number(seller.delivery_price_per_km ?? 0.8);

  if (seller.delivery_min_price != null) {
    price = Math.max(price, Number(seller.delivery_min_price));
  }
  if (seller.delivery_max_price != null) {
    price = Math.min(price, Number(seller.delivery_max_price));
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
      coords: buyerCoords,
    },
  };
}