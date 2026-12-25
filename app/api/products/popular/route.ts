export const dynamic = "force-dynamic";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import {
  isProductEligibleForZone,
  parseZoneParams,
  sortProductsByZone,
} from "@/lib/zoneEligibility";

export async function GET(req: Request) {
  try {
    const zone = parseZoneParams(new URL(req.url).searchParams);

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
        pickup_available: true,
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

    const eligible = zone.hasZoneFilter
      ? products.filter((p) => isProductEligibleForZone(p, zone))
      : products;

    const baseList =
      zone.strictZone || zone.hasZoneFilter ? eligible : products;

    const finalList = sortProductsByZone(baseList, zone)
      .slice(0, 20)
      .map(({ partner: _partner, delivery_available: _d, ...rest }) => rest);

    return NextResponse.json(finalList);
  } catch {
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits populaires." },
      { status: 500 }
    );
  }
}
