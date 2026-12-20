export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(req: Request) {
  const { name, description, prix_locaplux, images, categoryName, partnerId } =
    await req.json();

  if (!partnerId) {
    return NextResponse.json(
      { error: "partnerId manquant" },
      { status: 400 }
    );
  }

  const safeCategoryName =
    typeof categoryName === "string" && categoryName.trim().length > 0
      ? categoryName.trim()
      : "Inclassables";

  // 1) Vérifier si la catégorie existe déjà (insensible à la casse)
  let category = await prisma.category.findFirst({
    where: {
      OR: [
        { name: { equals: safeCategoryName, mode: "insensitive" } },
        { name_fr: { equals: safeCategoryName, mode: "insensitive" } },
      ],
    },
  });

  // 2) Si elle n'existe pas → création inactive en attente de validation admin
  if (!category) {
    category = await prisma.category.create({
      data: {
        id: randomUUID(),
        name: safeCategoryName,
        root: safeCategoryName,
        parent: safeCategoryName,
        validated: false,
        active: false,
      },
    });
  }

  const baseSlug = slugify(String(name || ""));
  const finalSlug = baseSlug || `produit-${randomUUID().slice(0, 8)}`;

  // 3) Créer le produit lié à la catégorie
  const product = await prisma.product.create({
    data: {
      id: randomUUID(),
      name,
      slug: finalSlug,
      description,
      prix_locaplux,
      images,
      categoryId: category.id,
      partnerId,
      active: true,
      status: "pending",
    },
  });

  return NextResponse.json(product);
}