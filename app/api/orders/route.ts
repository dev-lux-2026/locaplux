export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session || (!session.user?.id && !session.user?.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = session.user.id
      ? await prisma.user.findUnique({ where: { id: session.user.id } })
      : session.user.email
      ? await prisma.user.findUnique({ where: { email: session.user.email } })
      : null;

    const userId = currentUser?.id ?? session.user.id;
    const role = currentUser?.role ?? session.user.role;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orders = await prisma.order.findMany({
      where:
        role === "admin"
          ? undefined
          : role === "partner"
          ? { OR: [{ userId }, { partnerId: userId }] }
          : { userId },
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            product: true,
          },
        },
        partner: {
          select: {
            id: true,
            publicName: true,
            email: true,
          },
        },
      },
    });

    return NextResponse.json(orders);
  } catch (error) {
    console.error("Erreur GET /api/orders :", error);
    return NextResponse.json(
      { error: "Erreur serveur lors du chargement des commandes" },
      { status: 500 }
    );
  }
}