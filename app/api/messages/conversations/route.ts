export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  if (!user) {
    return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });
  }

  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [
        { buyerId: user.id },
        { partnerId: user.id },
      ],
    },
    include: {
      buyer: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          name: true,
          publicName: true,
        },
      },
      partner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          name: true,
          publicName: true,
        },
      },
      order: {
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true } },
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          text: true,
          createdAt: true,
          senderId: true,
          read: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const enriched = conversations.map((c) => {
    const other = c.buyerId === user.id ? c.partner : c.buyer;
    const fullName = other
      ? [other.firstName, other.lastName].filter(Boolean).join(" ") ||
        other.publicName ||
        other.name ||
        null
      : null;

    return {
      ...c,
      otherUser: other
        ? {
            ...other,
            name: fullName ?? other.name,
          }
        : null,
    };
  });

  return NextResponse.json(enriched);
}
