import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  isProductEligibleForZone,
  parseZoneParams,
  sortProductsByZone,
} from "@/lib/zoneEligibility";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const zone = parseZoneParams(searchParams);
    const onlyFulfillable = searchParams.get("onlyFulfillable") === "1";

    const products = await prisma.product.findMany({
      where: {
        active: true,
        status: "approved",
        stock: {
          gt: 0,
        },
        ...(onlyFulfillable
          ? {
              AND: [
                {
                  OR: [
                    { pickup_available: true },
                    { delivery_available: true },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        name: true,
        description: true,
        prix_locaplux: true,
        prix_normal: true,
        images: true,
        stock: true,
        pickup_available: true,
        delivery_available: true,
        createdAt: true,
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
            default_delivery_available: true,
          },
        },
      },
    });

    const eligible = zone.hasZoneFilter
      ? products.filter((p) => isProductEligibleForZone(p, zone))
      : products;

    const baseList = zone.strictZone
      ? eligible
      : eligible.length > 0
      ? eligible
      : products;

    const finalList = sortProductsByZone(baseList, zone).map(
      ({ partner: _partner, pickup_available: _p, delivery_available: _d, ...rest }) => rest
    );

    return NextResponse.json(finalList);
  } catch (error) {
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits." },
      { status: 500 }
    );
  }
}
