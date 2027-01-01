export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ensureDefaultOffers } from "@/lib/offers/ensureDefaultOffers";

const normalizeEprValue = (value: unknown, max = 120): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
};

async function geocodeAddressParts(addr: {
  street?: string | null;
  number?: string | null;
  postal?: string | null;
  city?: string | null;
  country?: string | null;
}): Promise<{ lat: number; lng: number } | null> {
  const streetPart = [addr.street, addr.number]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .join(" ");
  const cityPart = [addr.postal, addr.city]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .join(" ");
  const countryPart = typeof addr.country === "string" ? addr.country.trim() : "";

  const query = [streetPart, cityPart, countryPart].filter(Boolean).join(", ");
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

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { bronze, argent } = await ensureDefaultOffers();

  const partner = await prisma.user.findUnique({
    where: { email: session.user.email },
    include: { offer: true },
  });

  if (!partner || (partner.role !== "partner" && partner.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (partner.role === "partner" && partner.status !== "approved" && partner.status !== "active") {
    return NextResponse.json({ error: "Partner not approved", status: partner.status }, { status: 403 });
  }

  const { password, ...safePartner } = partner;
  const prefs =
    partner.preferences &&
    typeof partner.preferences === "object" &&
    !Array.isArray(partner.preferences)
      ? (partner.preferences as Record<string, unknown>)
      : {};

  return NextResponse.json({
    ...safePartner,
    partnerSalesTerms:
      typeof prefs.partnerSalesTerms === "string"
        ? prefs.partnerSalesTerms
        : "",
    availableOffers: [bronze, argent],
  });
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const currentUser = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: {
      id: true,
      role: true,
      offerId: true,
      commissionRate: true,
      preferences: true,
    },
  });

  if (
    !currentUser ||
    (currentUser.role !== "partner" && currentUser.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { bronze, argent } = await ensureDefaultOffers();
  const data = await req.json();

  // Sécurité : empêcher toute modification d'email, rôle ou statut via ce endpoint
  delete data.email;
  delete data.role;
  delete data.status;

  // Gestion sécurisée du choix d'offre : uniquement "bronze" ou "argent" en libre-service
  // ("gold" est attribué exclusivement par l'administration Locaplux après accord)
  let offerUpdateData: { offerId?: string; commissionRate?: number } = {};
  if (typeof data.offerId === "string" && data.offerId.trim() !== "") {
    const requestedOfferId = data.offerId.trim().toLowerCase();
    if (requestedOfferId === "bronze") {
      offerUpdateData = {
        offerId: bronze.id,
        commissionRate: bronze.commissionRate,
      };
    } else if (requestedOfferId === "argent") {
      offerUpdateData = {
        offerId: argent.id,
        commissionRate: argent.commissionRate,
      };
    } else if (requestedOfferId === "gold" && currentUser.offerId === "gold") {
      offerUpdateData = {};
    } else {
      return NextResponse.json(
        {
          error:
            "L'offre Gold est accessible uniquement sur demande et après accord de Locaplux.",
        },
        { status: 400 }
      );
    }
  }

  // Normalisation des pays autorisés
  const delivery_allowed_countries =
    typeof data.delivery_allowed_countries === "string"
      ? data.delivery_allowed_countries
          .split(",")
          .map((c: string) => c.trim())
          .filter((c: string) => c.length > 0)
      : Array.isArray(data.delivery_allowed_countries)
      ? data.delivery_allowed_countries
      : [];

  // Géocodage de l'adresse principale
  const mainCoords = await geocodeAddressParts({
    street: data.street,
    number: data.number,
    postal: data.postal,
    city: data.city,
    country: data.country,
  });

  // Géocodage de l'adresse d'enlèvement / d'expédition (si renseignée)
  const hasPickup = Boolean(
    (data.pickup_street && String(data.pickup_street).trim()) ||
      (data.pickup_postal && String(data.pickup_postal).trim()) ||
      (data.pickup_city && String(data.pickup_city).trim())
  );

  const pickupCoords = hasPickup
    ? await geocodeAddressParts({
        street: data.pickup_street,
        number: data.pickup_number,
        postal: data.pickup_postal,
        city: data.pickup_city,
        country: data.pickup_country,
      })
    : null;

  // Fusion sécurisée des conditions de vente propres au partenaire dans preferences
  const existingPrefs =
    currentUser.preferences &&
    typeof currentUser.preferences === "object" &&
    !Array.isArray(currentUser.preferences)
      ? (currentUser.preferences as Record<string, unknown>)
      : {};

  const preferencesUpdateData =
    data.partnerSalesTerms !== undefined
      ? {
          preferences: {
            ...existingPrefs,
            partnerSalesTerms:
              typeof data.partnerSalesTerms === "string" &&
              data.partnerSalesTerms.trim() !== ""
                ? data.partnerSalesTerms.trim()
                : null,
          } as any,
        }
      : {};

  // Conformité REP (France, Allemagne, Luxembourg)
  const eprDeclarationAccepted =
    typeof data?.eprDeclarationAccepted === "boolean"
      ? data.eprDeclarationAccepted
      : undefined;
  const eprFranceId = normalizeEprValue(data?.eprFranceId);
  const eprGermanyLucid = normalizeEprValue(data?.eprGermanyLucid);
  const eprGermanyWeee = normalizeEprValue(data?.eprGermanyWeee);
  const eprLuxembourgId = normalizeEprValue(data?.eprLuxembourgId);
  const eprNotes = normalizeEprValue(data?.eprNotes, 500);

  const hasEprChange =
    eprDeclarationAccepted !== undefined ||
    eprFranceId !== undefined ||
    eprGermanyLucid !== undefined ||
    eprGermanyWeee !== undefined ||
    eprLuxembourgId !== undefined ||
    eprNotes !== undefined;

  const updated = await prisma.user.update({
    where: { email: session.user.email },
    include: { offer: true },
    data: {
      // Offre partenaire (Bronze ou Argent)
      ...offerUpdateData,

      // Préférences & CGV propres au partenaire
      ...preferencesUpdateData,

      // Conformité REP
      ...(eprDeclarationAccepted !== undefined ? { eprDeclarationAccepted } : {}),
      ...(eprFranceId !== undefined ? { eprFranceId } : {}),
      ...(eprGermanyLucid !== undefined ? { eprGermanyLucid } : {}),
      ...(eprGermanyWeee !== undefined ? { eprGermanyWeee } : {}),
      ...(eprLuxembourgId !== undefined ? { eprLuxembourgId } : {}),
      ...(eprNotes !== undefined ? { eprNotes } : {}),
      ...(hasEprChange ? { eprUpdatedAt: new Date() } : {}),

      // Identité
      firstName: data.firstName,
      lastName: data.lastName,

      // Entreprise
      publicName: data.publicName,
      company: data.company,
      legalForm:
        data.legalForm !== undefined
          ? typeof data.legalForm === "string" && data.legalForm.trim() !== ""
            ? data.legalForm.trim()
            : null
          : undefined,
      vat: data.vat,

      // Contact
      phonePrefix: data.phonePrefix,
      phone: data.phone,
      website: data.website,

      // Adresse principale (siège / boutique)
      street: data.street,
      number: data.number,
      postal: data.postal,
      city: data.city,
      country: data.country,
      lat: mainCoords ? mainCoords.lat : null,
      lng: mainCoords ? mainCoords.lng : null,

      // Adresse d'enlèvement / d'expédition (dépôt, si différente)
      pickup_street: hasPickup ? data.pickup_street || null : null,
      pickup_number: hasPickup ? data.pickup_number || null : null,
      pickup_postal: hasPickup ? data.pickup_postal || null : null,
      pickup_city: hasPickup ? data.pickup_city || null : null,
      pickup_country: hasPickup ? data.pickup_country || null : null,
      pickup_lat: pickupCoords ? pickupCoords.lat : null,
      pickup_lng: pickupCoords ? pickupCoords.lng : null,

      // Présentation, visuels & folder
      ...(data.description !== undefined
        ? { description: data.description || null }
        : {}),
      ...(data.avatar !== undefined ? { avatar: data.avatar || null } : {}),
      ...(data.bannerUrl !== undefined
        ? { bannerUrl: data.bannerUrl || null }
        : {}),
      ...(data.folderUrl !== undefined
        ? {
            folderUrl: data.folderUrl ? String(data.folderUrl).trim() : null,
            folderUpdatedAt: new Date(),
          }
        : {}),

      // Paramètres de livraison
      delivery_price_per_km:
        data.delivery_price_per_km !== "" &&
        data.delivery_price_per_km !== null
          ? Number(data.delivery_price_per_km)
          : null,

      delivery_min_price:
        data.delivery_min_price !== "" && data.delivery_min_price !== null
          ? Number(data.delivery_min_price)
          : null,

      delivery_max_price:
        data.delivery_max_price !== "" && data.delivery_max_price !== null
          ? Number(data.delivery_max_price)
          : null,

      delivery_max_km:
        data.delivery_max_km !== "" && data.delivery_max_km !== null
          ? Number(data.delivery_max_km)
          : null,

      delivery_allowed_countries,

      default_pickup_available:
        data.default_pickup_available === undefined
          ? true
          : Boolean(data.default_pickup_available),

      default_delivery_available:
        data.default_delivery_available === undefined
          ? true
          : Boolean(data.default_delivery_available),
    },
  });

  const { password, ...safeUpdated } = updated;
  const updatedPrefs =
    updated.preferences &&
    typeof updated.preferences === "object" &&
    !Array.isArray(updated.preferences)
      ? (updated.preferences as Record<string, unknown>)
      : {};

  return NextResponse.json({
    ...safeUpdated,
    partnerSalesTerms:
      typeof updatedPrefs.partnerSalesTerms === "string"
        ? updatedPrefs.partnerSalesTerms
        : "",
    availableOffers: [bronze, argent],
  });
}