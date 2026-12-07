export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ questionId: string }> | { questionId: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Vous devez être connecté." },
        { status: 401 }
      );
    }

    const { questionId } = await Promise.resolve(context.params);

    if (!questionId) {
      return NextResponse.json(
        { error: "Identifiant de question manquant." },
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

    const userId = session.user.id;
    const isBuyer = question.buyerId === userId;
    const isPartner = question.partnerId === userId;

    if (!isBuyer && !isPartner) {
      return NextResponse.json(
        { error: "Vous n'êtes pas autorisé à supprimer cette question." },
        { status: 403 }
      );
    }

    await prisma.question.update({
      where: { id: question.id },
      data: isBuyer
        ? { hiddenByBuyer: true }
        : { hiddenByPartner: true },
    });

    return NextResponse.json({ success: true, deletedId: question.id });
  } catch (error) {
    console.error("Erreur suppression question :", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression." },
      { status: 500 }
    );
  }
}