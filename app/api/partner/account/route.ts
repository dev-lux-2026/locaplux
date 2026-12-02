export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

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

  const partner = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  if (!partner || (partner.role !== "partner" && partner.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Ne jamais renvoyer le hash de mot de passe
  const { password, ...safePartner } = partner;
  return NextResponse.json(safePartner);
}

export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const currentUser = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, role: true },
  });

  if (
    !currentUser ||
    (currentUser.role !== "partner" && currentUser.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const data = await req.json();

  // Sécurité : empêcher toute modification d'email, rôle ou statut via ce endpoint
  delete data.email;
  delete data.role;
  delete data.status;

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

  const updated = await prisma.user.update({
    where: { email: session.user.email },
    data: {
      // Identité
      firstName: data.firstName,
      lastName: data.lastName,

      // Entreprise
      publicName: data.publicName,
      company: data.company,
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
  return NextResponse.json(safeUpdated);
}