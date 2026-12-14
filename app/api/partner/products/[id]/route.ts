import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { productUpdateSchema } from "@/lib/validation/products";
import cloudinary from "@/lib/cloudinary";

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    const role = session?.user?.role ?? "";
    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const product = await prisma.product.findUnique({
      where: { id: params.id },
      include: { category: true },
    });

    if (!product || product.partnerId !== session.user!.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({
      ...product,
      imageUrl: product.images?.[0] || null,
      categoryName: product.category?.name || "Sans catégorie",
    });
  } catch (error) {
    console.error("GET /api/partner/products/[id] error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    const role = session?.user?.role ?? "";
    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const product = await prisma.product.findUnique({
      where: { id: params.id },
    });

    if (!product || product.partnerId !== session.user!.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const json = await req.json();
    const parsed = productUpdateSchema.safeParse({
      ...json,
      productId: params.id,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (
      data.prix_normal &&
      data.prix_locaplux &&
      data.prix_locaplux > data.prix_normal
    ) {
      return NextResponse.json(
        { error: "Le prix Locaplux ne peut pas dépasser le prix normal." },
        { status: 400 }
      );
    }

    const updated = await prisma.product.update({
      where: { id: params.id },
      data: {
        name: data.name ?? undefined,
        description: data.description ?? undefined,

        prix_normal: data.prix_normal ?? undefined,
        prix_locaplux: data.prix_locaplux ?? undefined,
        prix_achat: data.prix_achat ?? undefined,

        stock: data.stock ?? undefined,
        images: data.images ?? undefined,

        condition: data.condition !== undefined ? data.condition || "new" : undefined,
        reason: data.reason !== undefined ? data.reason || null : undefined,
        reference: data.reference !== undefined ? data.reference || null : undefined,
        dimensions: data.dimensions !== undefined ? data.dimensions || null : undefined,
        materials: data.materials !== undefined ? data.materials || null : undefined,
        brand: data.brand !== undefined ? data.brand || null : undefined,

        ean: data.ean !== undefined ? data.ean || null : undefined,
        manufacturerName:
          data.manufacturerName !== undefined ? data.manufacturerName || null : undefined,
        manufacturerAddress:
          data.manufacturerAddress !== undefined
            ? data.manufacturerAddress || null
            : undefined,
        manufacturerEmail:
          data.manufacturerEmail !== undefined ? data.manufacturerEmail || null : undefined,
        euResponsibleName:
          data.euResponsibleName !== undefined
            ? data.euResponsibleName || null
            : undefined,
        euResponsibleAddress:
          data.euResponsibleAddress !== undefined
            ? data.euResponsibleAddress || null
            : undefined,
        euResponsibleEmail:
          data.euResponsibleEmail !== undefined
            ? data.euResponsibleEmail || null
            : undefined,
        safetyWarnings:
          data.safetyWarnings !== undefined ? data.safetyWarnings || null : undefined,

        damage_type: data.damage_type ?? undefined,
        damage_description: data.damage_description ?? undefined,

        ...(data.categoryId !== undefined
          ? {
              category: data.categoryId
                ? { connect: { id: data.categoryId } }
                : { disconnect: true },
            }
          : {}),

        pickup_available: data.pickup_available ?? undefined,
        delivery_available: data.delivery_available ?? undefined,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/partner/products/[id] error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    const role = session?.user?.role ?? "";
    if (!session || role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const product = await prisma.product.findUnique({
      where: { id: params.id },
    });

    if (!product || product.partnerId !== session.user!.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (product.images && product.images.length > 0) {
      for (const url of product.images) {
        try {
          const publicId = url.split("/").slice(-1)[0].split(".")[0];
          await cloudinary.uploader.destroy(`mobile-capture/${publicId}`);
        } catch (err) {
          console.error("Erreur suppression Cloudinary:", err);
        }
      }
    }

    await prisma.product.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/partner/products/[id] error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}