export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || (!session.user?.id && !session.user?.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedParams = await context.params;
    const rawId = resolvedParams?.id;
    const id = typeof rawId === "string" ? rawId.trim() : "";

    if (!id) {
      console.warn("GET /api/orders/[id] : ID de commande manquant");
      return NextResponse.json(
        { error: "ID de commande manquant" },
        { status: 400 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: true,
          },
        },
        partner: true,
        user: true,
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Commande introuvable" },
        { status: 404 }
      );
    }

    const currentUser = session.user.id
      ? await prisma.user.findUnique({ where: { id: session.user.id } })
      : session.user.email
      ? await prisma.user.findUnique({ where: { email: session.user.email } })
      : null;

    const currentUserId = currentUser?.id ?? session.user.id;
    const role = currentUser?.role ?? session.user.role;

    const isBuyer = order.userId === currentUserId;
    const isPartner = order.partnerId === currentUserId;
    const isAdmin = role === "admin";

    if (!isBuyer && !isPartner && !isAdmin) {
      console.warn("GET /api/orders/[id] : accès refusé", {
        orderId: id,
        currentUserId,
        role,
      });
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    return NextResponse.json(order);
  } catch (error) {
    console.error("Erreur API commande :", error);
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500 }
    );
  }
}