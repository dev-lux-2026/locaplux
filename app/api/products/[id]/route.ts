export const dynamic = "force-dynamic";

import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;

    if (!id) {
      return NextResponse.json(
        { error: "Missing product ID" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        partner: true,
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Produit introuvable" },
        { status: 404 }
      );
    }

    if (product.status !== "approved" || !product.active) {
      return NextResponse.json(
        { error: "Produit non disponible" },
        { status: 403 }
      );
    }

    if (!product.images || product.images.length === 0) {
      return NextResponse.json(
        { error: "Produit incomplet (pas d’image)" },
        { status: 403 }
      );
    }

    if (!product.category) {
      return NextResponse.json(
        { error: "Produit sans catégorie" },
        { status: 403 }
      );
    }

    const partnerPrefs =
      product.partner?.preferences &&
      typeof product.partner.preferences === "object" &&
      !Array.isArray(product.partner.preferences)
        ? (product.partner.preferences as Record<string, unknown>)
        : {};

    const partnerSalesTerms =
      typeof partnerPrefs.partnerSalesTerms === "string" &&
      partnerPrefs.partnerSalesTerms.trim() !== ""
        ? partnerPrefs.partnerSalesTerms.trim()
        : null;

    return NextResponse.json({
      id: product.id,
      name: product.name,
      description: product.description,
      prix_normal: product.prix_normal,
      prix_locaplux: product.prix_locaplux,
      prix_achat: product.prix_achat,
      stock: product.stock,
      active: product.active,
      images: product.images,

      pickup_available: product.pickup_available,
      delivery_available: product.delivery_available,
      condition: product.condition,
      reason: product.reason,
      reference: product.reference,
      dimensions: product.dimensions,
      materials: product.materials,
      brand: product.brand,
      ean: product.ean,
      manufacturerName: product.manufacturerName,
      manufacturerAddress: product.manufacturerAddress,
      manufacturerEmail: product.manufacturerEmail,
      euResponsibleName: product.euResponsibleName,
      euResponsibleAddress: product.euResponsibleAddress,
      euResponsibleEmail: product.euResponsibleEmail,
      safetyWarnings: product.safetyWarnings,
      damage_type: product.damage_type,
      damage_description: product.damage_description,

      category: {
        id: product.category.id,
        name: product.category.name,
      },

      partnerId: product.partnerId,
      partner: {
        id: product.partner?.id,
        publicName: product.partner?.publicName ?? null,
        company: product.partner?.company ?? null,
        legalForm: product.partner?.legalForm ?? null,
        vat: product.partner?.vat ?? null,
        vatCheckFailed: Boolean(product.partner?.vatCheckFailed),
        registrationNumber: product.partner?.registrationNumber ?? null,
        street: product.partner?.street ?? null,
        number: product.partner?.number ?? null,
        postal: product.partner?.postal ?? null,
        city: product.partner?.city ?? null,
        country: product.partner?.country ?? null,
        partnerSalesTerms,
        isPro: product.partner?.role === "partner",
      },

      status: product.status,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    });
  } catch (error) {
    console.error("Erreur GET /api/products/[id] :", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement du produit." },
      { status: 500 }
    );
  }
}