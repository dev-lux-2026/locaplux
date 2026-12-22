import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(
  req: Request,
  context: { params: { conversationId: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  const conversation = await prisma.conversation.findUnique({
    where: { id: context.params.conversationId },
    include: {
      buyer: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          name: true,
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
        orderBy: { createdAt: "asc" },
        include: { sender: true },
      },
    },
  });

  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation introuvable" },
      { status: 404 }
    );
  }

  if (conversation.buyerId !== user?.id && conversation.partnerId !== user?.id) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  return NextResponse.json(conversation);
}

export async function DELETE(
  req: Request,
  context: { params: { conversationId: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Utilisateur introuvable" },
        { status: 404 }
      );
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: context.params.conversationId },
      include: { order: true },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation introuvable" },
        { status: 404 }
      );
    }

    if (conversation.buyerId !== user.id && conversation.partnerId !== user.id) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const closedStatuses = ["delivered", "cancelled"];
    if (!closedStatuses.includes(conversation.order.status)) {
      return NextResponse.json(
        {
          error:
            "Seules les conversations liées à une commande livrée ou annulée peuvent être supprimées définitivement.",
        },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.message.deleteMany({
        where: { conversationId: conversation.id },
      }),
      prisma.conversation.delete({
        where: { id: conversation.id },
      }),
    ]);

    return NextResponse.json({ success: true, deletedId: conversation.id });
  } catch (error) {
    console.error("Erreur suppression conversation :", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression." },
      { status: 500 }
    );
  }
}