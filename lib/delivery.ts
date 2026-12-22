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

export type DeliveryBlockCode =
  | "NO_DELIVERY"
  | "SELLER_NO_COORDS"
  | "ADDRESS_REQUIRED"
  | "COUNTRY_NOT_ALLOWED"
  | "ADDRESS_NOT_FOUND"
  | "OUT_OF_RANGE";

export interface FulfillmentEvaluation {
  productId: string;
  partnerId: string;
  pickup: {
    available: boolean;
    addressLabel: string | null;
    distanceKm: number | null;
    coords: { lat: number; lng: number } | null;
  };
  delivery: {
    available: boolean;
    eligible: boolean;
    code?: DeliveryBlockCode;
    reason?: string;
    distanceKm: number | null;
    maxKm: number | null;
    price: number | null;
    destinationLabel: string | null;
    address: {
      street: string;
      number: string;
      postal: string;
      city: string;
      country: string;
    } | null;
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

function resolveMaxDeliveryKm(seller: {
  delivery_max_km: unknown;
  deliveryRadius: number | null;
}): number | null {
  if (seller.delivery_max_km != null) {
    const val = Number(seller.delivery_max_km);
    if (Number.isFinite(val) && val > 0) return val;
  }
  if (seller.deliveryRadius != null && Number.isFinite(seller.deliveryRadius) && seller.deliveryRadius > 0) {
    return Number(seller.deliveryRadius);
  }
  return null;
}

function computeDeliveryPrice(
  distanceKm: number,
  seller: {
    delivery_price_per_km: unknown;
    delivery_min_price: unknown;
    delivery_max_price: unknown;
  }
): number {
  let price = distanceKm * Number(seller.delivery_price_per_km ?? 0.8);

  if (seller.delivery_min_price != null) {
    price = Math.max(price, Number(seller.delivery_min_price));
  }
  if (seller.delivery_max_price != null) {
    price = Math.min(price, Number(seller.delivery_max_price));
  }

  return Math.round(price * 100) / 100;
}

async function resolveSellerCoords(seller: {
  id: string;
  address: string | null;
  street: string | null;
  number: string | null;
  postal: string | null;
  city: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  pickup_street: string | null;
  pickup_number: string | null;
  pickup_postal: string | null;
  pickup_city: string | null;
  pickup_country: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
}): Promise<{
  deliveryCoords: { lat: number; lng: number } | null;
  pickupCoords: { lat: number; lng: number } | null;
  pickupAddressLabel: string | null;
}> {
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

  let pickupCoords: { lat: number; lng: number } | null = null;

  if (hasPickupAddress) {
    if (seller.pickup_lat != null && seller.pickup_lng != null) {
      pickupCoords = {
        lat: Number(seller.pickup_lat),
        lng: Number(seller.pickup_lng),
      };
    } else {
      pickupCoords = await geocodeAddress(pickupAddr);
      if (pickupCoords) {
        try {
          await prisma.user.update({
            where: { id: seller.id },
            data: {
              pickup_lat: pickupCoords.lat,
              pickup_lng: pickupCoords.lng,
            },
          });
        } catch (err) {
          console.error("Erreur mise à jour coordonnées pickup vendeur:", err);
        }
      }
    }
  }

  let mainCoords: { lat: number; lng: number } | null = null;
  if (seller.lat != null && seller.lng != null) {
    mainCoords = { lat: Number(seller.lat), lng: Number(seller.lng) };
  } else {
    const mainAddr = {
      street: cleanStr(seller.street) || cleanStr(seller.address),
      number: cleanStr(seller.number),
      postal: cleanStr(seller.postal),
      city: cleanStr(seller.city),
      country: cleanStr(seller.country),
    };

    if (mainAddr.street || mainAddr.postal || mainAddr.city) {
      mainCoords = await geocodeAddress(mainAddr);
      if (mainCoords) {
        try {
          await prisma.user.update({
            where: { id: seller.id },
            data: { lat: mainCoords.lat, lng: mainCoords.lng },
          });
        } catch (err) {
          console.error("Erreur mise à jour coordonnées vendeur:", err);
        }
      }
    }
  }

  const deliveryCoords = pickupCoords ?? mainCoords;
  const effectivePickupCoords = pickupCoords ?? mainCoords;
  const pickupAddressLabel = hasPickupAddress
    ? formatDestinationLabel(pickupAddr)
    : formatDestinationLabel({
        street: cleanStr(seller.street) || cleanStr(seller.address),
        number: cleanStr(seller.number),
        postal: cleanStr(seller.postal),
        city: cleanStr(seller.city),
        country: cleanStr(seller.country),
      }) || null;

  return {
    deliveryCoords,
    pickupCoords: effectivePickupCoords,
    pickupAddressLabel,
  };
}

export async function evaluateFulfillmentForProduct(params: {
  productId: string;
  userId?: string | null;
  customAddress?: DeliveryAddressInput | null;
}): Promise<
  | { ok: true; evaluation: FulfillmentEvaluation }
  | { ok: false; error: string; status: number }
> {
  const { productId, userId, customAddress } = params;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      partnerId: true,
      delivery_available: true,
      pickup_available: true,
    },
  });

  if (!product) {
    return { ok: false, error: "Produit introuvable.", status: 404 };
  }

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
      deliveryRadius: true,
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
      default_pickup_available: true,
    },
  });

  if (!seller) {
    return { ok: false, error: "Vendeur introuvable.", status: 404 };
  }

  const pickupAvailable =
    product.pickup_available !== false && seller.default_pickup_available !== false;
  const deliveryAvailable = Boolean(product.delivery_available);
  const maxKm = resolveMaxDeliveryKm(seller);

  const { deliveryCoords, pickupCoords, pickupAddressLabel } =
    await resolveSellerCoords(seller);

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

  const hasBuyerAddress = Boolean(resolvedAddress.city || resolvedAddress.postal);

  let buyerCoords: { lat: number; lng: number } | null = null;
  if (hasBuyerAddress) {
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
  }

  const pickupDistanceKm =
    pickupCoords && buyerCoords
      ? Math.round(
          haversine(
            pickupCoords.lat,
            pickupCoords.lng,
            buyerCoords.lat,
            buyerCoords.lng
          ) * 10
        ) / 10
      : null;

  const baseDelivery: FulfillmentEvaluation["delivery"] = {
    available: deliveryAvailable,
    eligible: false,
    distanceKm: null,
    maxKm,
    price: null,
    destinationLabel: hasBuyerAddress
      ? formatDestinationLabel(resolvedAddress)
      : null,
    address: hasBuyerAddress ? resolvedAddress : null,
  };

  if (!deliveryAvailable) {
    baseDelivery.code = "NO_DELIVERY";
    baseDelivery.reason =
      "La livraison n'est pas proposée pour ce produit. Le retrait sur place reste possible selon la fiche.";
  } else if (!deliveryCoords) {
    baseDelivery.code = "SELLER_NO_COORDS";
    baseDelivery.reason =
      "L'adresse d'expédition du vendeur n'est pas encore renseignée.";
  } else if (!hasBuyerAddress) {
    baseDelivery.code = "ADDRESS_REQUIRED";
    baseDelivery.reason =
      "Veuillez renseigner votre adresse de livraison (code postal et ville) pour calculer le tarif.";
  } else if (
    Array.isArray(seller.delivery_allowed_countries) &&
    seller.delivery_allowed_countries.length > 0 &&
    resolvedAddress.country
  ) {
    const targetCode = normalizeCountryCode(resolvedAddress.country);
    const allowed = seller.delivery_allowed_countries.some(
      (c) => normalizeCountryCode(c) === targetCode
    );
    if (!allowed) {
      baseDelivery.code = "COUNTRY_NOT_ALLOWED";
      baseDelivery.reason = `Ce vendeur ne livre pas vers ${resolvedAddress.country}. Vous pouvez choisir le retrait sur place si vous souhaitez vous déplacer.`;
    }
  }

  if (!baseDelivery.code) {
    if (!buyerCoords || !deliveryCoords) {
      baseDelivery.code = "ADDRESS_NOT_FOUND";
      baseDelivery.reason =
        "Adresse de livraison introuvable. Vérifiez le code postal, la ville et le pays.";
    } else {
      const distanceKm = haversine(
        deliveryCoords.lat,
        deliveryCoords.lng,
        buyerCoords.lat,
        buyerCoords.lng
      );
      const roundedDistance = Math.round(distanceKm * 10) / 10;
      baseDelivery.distanceKm = roundedDistance;

      if (maxKm != null && distanceKm > maxKm) {
        baseDelivery.code = "OUT_OF_RANGE";
        baseDelivery.reason = `Hors zone de livraison (${roundedDistance.toFixed(
          1
        )} km / max ${maxKm} km). Le retrait sur place reste possible à votre convenance.`;
      } else {
        baseDelivery.eligible = true;
        baseDelivery.price = computeDeliveryPrice(distanceKm, seller);
      }
    }
  }

  return {
    ok: true,
    evaluation: {
      productId: product.id,
      partnerId: seller.id,
      pickup: {
        available: pickupAvailable,
        addressLabel: pickupAddressLabel,
        distanceKm: pickupDistanceKm,
        coords: pickupCoords,
      },
      delivery: baseDelivery,
    },
  };
}

export async function calculateDeliveryForProduct(params: {
  productId: string;
  userId?: string | null;
  customAddress?: DeliveryAddressInput | null;
}): Promise<
  | { ok: true; quote: DeliveryQuoteResult }
  | { ok: false; error: string; status: number; code?: string }
> {
  const evalRes = await evaluateFulfillmentForProduct(params);
  if (!evalRes.ok) {
    return { ok: false, error: evalRes.error, status: evalRes.status };
  }

  const { delivery, pickup } = evalRes.evaluation;

  if (!delivery.available) {
    return {
      ok: false,
      error: "La livraison n'est pas proposée pour ce produit.",
      status: 400,
      code: "NO_DELIVERY",
    };
  }

  if (!pickup.coords) {
    return {
      ok: false,
      error: "L'adresse d'expédition du vendeur n'est pas encore renseignée.",
      status: 400,
      code: "SELLER_NO_COORDS",
    };
  }

  if (!delivery.address || delivery.code === "ADDRESS_REQUIRED") {
    return {
      ok: false,
      code: "ADDRESS_REQUIRED",
      error:
        "Veuillez renseigner votre adresse de livraison (code postal et ville) pour calculer le tarif.",
      status: 400,
    };
  }

  if (!delivery.eligible || delivery.price == null || delivery.distanceKm == null) {
    return {
      ok: false,
      code: delivery.code,
      error: delivery.reason || "Impossible de calculer la livraison.",
      status: 400,
    };
  }

  // Coordonnées acheteur recalculées côté quote uniquement si besoin via adresse résolue
  const buyerCoords =
    (await geocodeAddress(delivery.address)) ?? { lat: 0, lng: 0 };

  return {
    ok: true,
    quote: {
      distanceKm: delivery.distanceKm,
      price: delivery.price,
      destinationLabel: delivery.destinationLabel || "",
      address: delivery.address,
      coords: buyerCoords,
    },
  };
}
