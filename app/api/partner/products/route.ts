export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

import { productCreateSchema } from "@/lib/validation/products";

function cleanOptional(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const role = session?.user?.role ?? "";

    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const partnerId = session.user!.id;

    const products = await prisma.product.findMany({
      where: { partnerId },
      orderBy: { createdAt: "desc" },
      include: {
        category: true,
      },
    });

    const formatted = products.map((p) => ({
      id: p.id,
      name: p.name,

      prix_normal: p.prix_normal,
      prix_locaplux: p.prix_locaplux,
      prix_achat: p.prix_achat,

      stock: p.stock,
      active: p.active,
      condition: p.condition,
      reason: p.reason,
      reference: p.reference,
      dimensions: p.dimensions,
      materials: p.materials,
      brand: p.brand,

      ean: p.ean,
      manufacturerName: p.manufacturerName,
      manufacturerAddress: p.manufacturerAddress,
      manufacturerEmail: p.manufacturerEmail,
      euResponsibleName: p.euResponsibleName,
      euResponsibleAddress: p.euResponsibleAddress,
      euResponsibleEmail: p.euResponsibleEmail,
      safetyWarnings: p.safetyWarnings,

      damage_type: p.damage_type,
      damage_description: p.damage_description,

      pickup_available: p.pickup_available,
      delivery_available: p.delivery_available,

      status: p.status,
      createdAt: p.createdAt,
      imageUrl: p.images?.[0] || null,
      categoryName: p.category?.name || "Sans catégorie",
      partnerId: p.partnerId,
    }));

    return NextResponse.json(formatted);
  } catch (error) {
    console.error("GET /api/partner/products error:", error);
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const role = session?.user?.role ?? "";

    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const partnerId = session.user!.id;
    const json = await req.json();

    const parsed = productCreateSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Données invalides",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      name,
      description,
      prix_normal,
      prix_locaplux,
      prix_achat,
      stock,
      images,
      condition,
      reason,
      reference,
      dimensions,
      materials,
      brand,
      ean,
      manufacturerName,
      manufacturerAddress,
      manufacturerEmail,
      euResponsibleName,
      euResponsibleAddress,
      euResponsibleEmail,
      safetyWarnings,
      damage_type,
      damage_description,
      categoryId,
      pickup_available,
      delivery_available,
    } = parsed.data;

    if (prix_locaplux > prix_normal) {
      return NextResponse.json(
        { error: "Le prix Locaplux ne peut pas dépasser le prix normal." },
        { status: 400 }
      );
    }

    const slugBase = name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const slug = `${slugBase}-${Date.now()}`;

    const product = await prisma.product.create({
      data: {
        partner: {
          connect: { id: partnerId },
        },

        name: name.trim(),
        slug,
        description: cleanOptional(description),

        prix_normal,
        prix_locaplux,
        prix_achat: prix_achat ?? null,

        stock,
        images,

        condition: condition ? condition : "new",
        reason: cleanOptional(reason),
        reference: cleanOptional(reference),
        dimensions: cleanOptional(dimensions),
        materials: cleanOptional(materials),
        brand: cleanOptional(brand),

        ean: cleanOptional(ean),
        manufacturerName: cleanOptional(manufacturerName),
        manufacturerAddress: cleanOptional(manufacturerAddress),
        manufacturerEmail: cleanOptional(manufacturerEmail),
        euResponsibleName: cleanOptional(euResponsibleName),
        euResponsibleAddress: cleanOptional(euResponsibleAddress),
        euResponsibleEmail: cleanOptional(euResponsibleEmail),
        safetyWarnings: cleanOptional(safetyWarnings),

        damage_type,
        damage_description: cleanOptional(damage_description),

        ...(categoryId
          ? { category: { connect: { id: categoryId } } }
          : {}),

        pickup_available: pickup_available ?? true,
        delivery_available: delivery_available ?? false,

        status: "pending",
        active: true,
        isFree: false,
      },
    });

    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    console.error("POST /api/partner/products error:", error);
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500 }
    );
  }
}