export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { sanitizeMessage } from "@/lib/security/sanitizeMessage";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Vous devez être connecté." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { questionId, answer } = body;

    if (!questionId || !answer) {
      return NextResponse.json(
        { error: "Question et réponse requises." },
        { status: 400 }
      );
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
    });

    if (!question) {
      return NextResponse.json(
        { error: "Question introuvable." },
        { status: 404 }
      );
    }

    if (question.partnerId !== session.user.id) {
      return NextResponse.json(
        { error: "Vous n'êtes pas autorisé à répondre à cette question." },
        { status: 403 }
      );
    }

    const { clean: safeAnswer } = await sanitizeMessage(answer);

    const updated = await prisma.question.update({
      where: { id: questionId },
      data: {
        answer: safeAnswer,
        answeredAt: new Date(),
        buyerRead: false,
      },
    });

    return NextResponse.json({ success: true, question: updated });
  } catch (error) {
    console.error("Erreur API /questions/answer :", error);
    return NextResponse.json(
      { error: "Erreur serveur." },
      { status: 500 }
    );
  }
}