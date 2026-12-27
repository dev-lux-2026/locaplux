export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

const AFTER_PAYMENT_STATUSES = [
  "confirmed",
  "shipped",
  "delivered",
] as const;

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ unlocked: false }, { status: 200 });
    }

    let body: { productId?: unknown } | null = null;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }

    const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
    if (!productId) {
      return NextResponse.json({ error: "Produit requis." }, { status: 400 });
    }

    const order = await prisma.order.findFirst({
      where: {
        userId: session.user.id,
        items: { some: { productId } },
        OR: [
          { paidAt: { not: null } },
          { status: { in: [...AFTER_PAYMENT_STATUSES] } },
        ],
      },
      include: {
        partner: {
          select: {
            id: true,
            name: true,
            company: true,
            publicName: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            country: true,
            vat: true,
            vatCheckFailed: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ unlocked: false }, { status: 200 });
    }

    if (!order.partner) {
      return NextResponse.json({
        unlocked: true,
        partner: null,
      });
    }

    return NextResponse.json({
      unlocked: true,
      partner: {
        company: order.partner.company || order.partner.name,
        name: order.partner.name,
        publicName: order.partner.publicName,
        email: order.partner.email,
        phone: order.partner.phone,
        address: order.partner.address,
        city: order.partner.city,
        country: order.partner.country,
        vat: order.partner.vat,
        vatCheckFailed: order.partner.vatCheckFailed,
      },
    });
  } catch (error) {
    console.error("Erreur API /questions/unlock :", error);
    return NextResponse.json({ unlocked: false, error: "Erreur serveur." }, { status: 500 });
  }
}