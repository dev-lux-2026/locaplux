export const dynamic = "force-dynamic";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  try {
    const products = await prisma.product.findMany({
      where: {
        active: true,
        status: "approved",
        stock: {
          gt: 0,
        },
        images: {
          isEmpty: false, // ✔ au moins une image
        },
        prix_locaplux: {
          not: null, // ✔ prix valide
        },
        category: {
          // ✔ la catégorie doit exister et être active
          isNot: null,
        },
      },
      orderBy: {
        stock: "asc", // ✔ ta logique conservée
      },
      take: 20,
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
      { error: "Erreur lors du chargement des produits populaires." },
      { status: 500 }
    );
  }
}