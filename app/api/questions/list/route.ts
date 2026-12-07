export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Non autorisé." },
        { status: 401 }
      );
    }

    const questions = await prisma.question.findMany({
      where: {
        buyerId: session.user.id,
        hiddenByBuyer: false,
      },
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          include: {
            category: true,
          },
        },
      },
    });

    await prisma.question.updateMany({
      where: {
        buyerId: session.user.id,
        hiddenByBuyer: false,
        answer: { not: null },
        buyerRead: false,
      },
      data: { buyerRead: true },
    });

    return NextResponse.json({ questions });
  } catch (error) {
    console.error("Erreur API /questions/list :", error);
    return NextResponse.json(
      { error: "Erreur serveur." },
      { status: 500 }
    );
  }
}