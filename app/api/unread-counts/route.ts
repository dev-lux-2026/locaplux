export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { OrderStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({
        unreadMessages: 0,
        unreadQuestions: 0,
        newOrders: 0,
      });
    }

    const userId = session.user.id;
    const role = (session.user as { role?: string }).role;

    const [unreadMessages, unreadQuestions, newOrders] = await Promise.all([
      prisma.message.count({
        where: {
          read: false,
          senderId: { not: userId },
          conversation: {
            OR: [{ buyerId: userId }, { partnerId: userId }],
          },
        },
      }),

      role === "partner"
        ? prisma.question.count({
            where: {
              partnerId: userId,
              hiddenByPartner: false,
              answer: null,
            },
          })
        : prisma.question.count({
            where: {
              buyerId: userId,
              hiddenByBuyer: false,
              answer: { not: null },
              buyerRead: false,
            },
          }),

      role === "partner"
        ? prisma.order.count({
            where: {
              status: OrderStatus.confirmed,
              items: {
                some: {
                  product: {
                    partnerId: userId,
                  },
                },
              },
            },
          })
        : Promise.resolve(0),
    ]);

    return NextResponse.json({
      unreadMessages,
      unreadQuestions,
      newOrders,
    });
  } catch (error) {
    console.error("Erreur API /unread-counts :", error);
    return NextResponse.json({
      unreadMessages: 0,
      unreadQuestions: 0,
      newOrders: 0,
    });
  }
}