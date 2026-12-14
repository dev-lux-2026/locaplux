export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const createWithdrawalSchema = z.object({
  orderId: z.string().regex(uuidRegex, "Identifiant de commande invalide"),
  productId: z.string().min(1).optional().nullable(),
  buyerEmail: z.string().email("Adresse e-mail invalide"),
  reason: z.string().max(1500).optional().nullable(),
  confirmedExplicitly: z.literal(true, {
    message: "La confirmation explicite de rétractation est obligatoire.",
  }),
});

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const withdrawals = await prisma.withdrawalRequest.findMany({
      where: { buyerId: session.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        order: {
          select: {
            id: true,
            total: true,
            status: true,
            createdAt: true,
            paidAt: true,
          },
        },
        product: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json(withdrawals);
  } catch (error) {
    console.error("GET /api/withdrawal error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const json = await req.json();

    const parsed = createWithdrawalSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Données de rétractation invalides",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { orderId, productId, buyerEmail, reason } = parsed.data;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { id: true, email: true } },
        items: { select: { productId: true } },
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Commande introuvable." },
        { status: 404 }
      );
    }

    if (session?.user?.id && order.userId !== session.user.id) {
      return NextResponse.json(
        { error: "Cette commande n'appartient pas à votre compte." },
        { status: 403 }
      );
    }

    const normalizedEmail = buyerEmail.trim().toLowerCase();
    const orderOwnerEmail = order.user?.email?.trim().toLowerCase();
    if (orderOwnerEmail && orderOwnerEmail !== normalizedEmail) {
      return NextResponse.json(
        { error: "L'adresse e-mail ne correspond pas à la commande." },
        { status: 400 }
      );
    }

    const resolvedProductId =
      productId || order.items?.[0]?.productId || null;

    const now = new Date();
    const acknowledgementRef = `RET-${now
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "")}-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;

    const withdrawal = await prisma.withdrawalRequest.create({
      data: {
        orderId: order.id,
        buyerId: session?.user?.id || order.userId || null,
        buyerEmail: normalizedEmail,
        productId: resolvedProductId,
        reason: reason?.trim() ? reason.trim() : null,
        status: "acknowledged",
        acknowledgedAt: now,
        acknowledgementRef,
      },
      include: {
        product: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json(
      {
        withdrawal,
        acknowledgement: {
          reference: withdrawal.acknowledgementRef,
          acknowledgedAt: withdrawal.acknowledgedAt,
          orderId: withdrawal.orderId,
          productName: withdrawal.product?.name || null,
          buyerEmail: withdrawal.buyerEmail,
          reason: withdrawal.reason,
          status: withdrawal.status,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/withdrawal error:", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}