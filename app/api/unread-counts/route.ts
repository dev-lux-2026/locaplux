export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ unreadMessages: 0, unreadQuestions: 0 });
    }

    const userId = session.user.id;
    const role = (session.user as any).role;

    const unreadMessages = await prisma.message.count({
      where: {
        read: false,
        senderId: { not: userId },
        conversation: {
          OR: [{ buyerId: userId }, { partnerId: userId }],
        },
      },
    });

    const unreadQuestions =
      role === "partner"
        ? await prisma.question.count({
            where: {
              partnerId: userId,
              hiddenByPartner: false,
              answer: null,
            },
          })
        : await prisma.question.count({
            where: {
              buyerId: userId,
              hiddenByBuyer: false,
              answer: { not: null },
              buyerRead: false,
            },
          });

    return NextResponse.json({
      unreadMessages,
      unreadQuestions,
    });
  } catch (error) {
    console.error("Erreur API /unread-counts :", error);
    return NextResponse.json({ unreadMessages: 0, unreadQuestions: 0 });
  }
}