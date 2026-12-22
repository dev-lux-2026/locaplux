export const dynamic = "force-dynamic";

import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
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
      },
    });

    return NextResponse.json(products);
  } catch (error) {
    return NextResponse.json(
      { error: "Erreur lors du chargement des produits." },
      { status: 500 }
    );
  }
}