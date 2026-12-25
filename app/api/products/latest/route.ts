import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  parseZoneParams,
  isProductEligibleForZone,
  sortProductsByZone,
} from "@/lib/zoneEligibility";

export async function GET(req: NextRequest) {
  try {
    const zone = parseZoneParams(req.nextUrl.searchParams);
    const products = await prisma.product.findMany({
      where: {
        active: true,
        stock: { gt: 0 },
        OR: [{ pickup_available: true }, { delivery_available: true }],
      },
      orderBy: { createdAt: "desc" },
      take: 80,
      include: {
        partner: {
          select: {
            id: true,
            name: true,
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

    const filtered = zone.hasZoneFilter
      ? products.filter((p) => isProductEligibleForZone(p, zone))
      : products;

    const baseList =
      zone.strictZone || zone.hasZoneFilter ? filtered : products;

    const finalList = sortProductsByZone(baseList, zone)
      .slice(0, 20)
      .map(({ partner: _partner, ...rest }) => rest);

    return NextResponse.json(finalList);
  } catch (err) {
    console.error("GET /api/products/latest error:", err);
    return NextResponse.json([], { status: 200 });
  }
}
