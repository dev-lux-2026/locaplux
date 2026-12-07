export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { sanitizeMessage } from "@/lib/security/sanitizeMessage";
import { reportFraudAttempt } from "@/lib/security/reportFraudAttempt";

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

    // Optionnel : vérifier si l'acheteur a déjà une commande livrée sur ce produit
    const deliveredOrder = await prisma.order.findFirst({
      where: {
        userId: question.buyerId,
        status: "delivered",
        items: { some: { productId: question.productId } },
      },
    });

    let safeAnswer = answer;

    if (!deliveredOrder) {
      const sanitized = await sanitizeMessage(answer);
      safeAnswer = sanitized.clean;

      if (sanitized.hadBlockedContent) {
        await reportFraudAttempt({
          userId: session.user.id,
          userRole: (session.user as { role?: string }).role || "partner",
          context: "question_answer",
          originalText: answer,
          sanitizedText: sanitized.clean,
        });
      }
    }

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