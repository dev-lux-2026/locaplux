export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getLocale } from "next-intl/server";
import { isProductEligibleForZone, parseZoneParams } from "@/lib/zoneEligibility";

const approvedProductWhere = {
  status: "approved" as const,
};

export async function GET(req: Request) {
  try {
    const locale = await getLocale();
    const zone = parseZoneParams(new URL(req.url).searchParams);

    const categories = await prisma.category.findMany({
      where: {
        products: {
          some: approvedProductWhere,
        },
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        name_fr: true,
        name_en: true,
        name_lu: true,
        products: {
          where: approvedProductWhere,
          select: {
            images: true,
            delivery_available: true,
            partner: {
              select: {
                country: true,
                lat: true,
                lng: true,
                pickup_country: true,
                pickup_lat: true,
                pickup_lng: true,
                delivery_allowed_countries: true,
                delivery_max_km: true,
                default_pickup_available: true,
              },
            },
          },
          take: 30,
        },
      },
    });

    const mapped = categories
      .map((c) => {
        const eligibleProducts = zone.hasZoneFilter
          ? c.products.filter((p) => isProductEligibleForZone(p, zone))
          : c.products;

        const pool = zone.strictZone
          ? eligibleProducts
          : eligibleProducts.length > 0
          ? eligibleProducts
          : c.products;

        if (zone.strictZone && eligibleProducts.length === 0) return null;

        const imgProduct = pool.find((p) => Array.isArray(p.images) && p.images[0]) ?? c.products[0];
        return {
          id: c.id,
          name:
            locale === "fr"
              ? c.name_fr || c.name
              : locale === "en"
              ? c.name_en || c.name_fr || c.name
              : c.name_lu || c.name_fr || c.name,
          image: imgProduct?.images?.[0] || null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return NextResponse.json(mapped);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}