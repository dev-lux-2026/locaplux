export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { antiSpamMessage } from "@/lib/security/antiSpam";
import { sanitizeMessage } from "@/lib/security/sanitizeMessage";
import { reportFraudAttempt } from "@/lib/security/reportFraudAttempt";

const AFTER_PAYMENT_STATUSES = [
  "paid",
  "processing",
  "shipped",
  "delivered",
  "completed",
];

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Vous devez être connecté." }, { status: 401 });
    }

    const spamCheck = antiSpamMessage("questions", session.user.id);
    if (!spamCheck.ok) {
      return NextResponse.json({ error: spamCheck.reason }, { status: 429 });
    }

    const contentType = req.headers.get("content-type") || "";
    let productId: string;
    let message: string;
    let files: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      productId = form.get("productId") as string;
      message = form.get("message") as string;
      files = form.getAll("files").filter((f) => f instanceof File) as File[];
    } else {
      const body = await req.json();
      productId = body.productId;
      message = body.message;
    }

    if (!productId || !message) {
      return NextResponse.json({ error: "Produit et message requis." }, { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { partner: true },
    });

    if (!product) {
      return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });
    }

    const order = await prisma.order.findFirst({
      where: {
        userId: session.user.id,
        items: { some: { productId } },
        OR: [
          { paidAt: { not: null } },
          { status: { in: AFTER_PAYMENT_STATUSES as any } },
        ],
      },
    });

    const unlocked = !!order;

    if (!unlocked && files.length > 0) {
      return NextResponse.json(
        { error: "Les fichiers ne peuvent pas être envoyés avant le paiement." },
        { status: 400 }
      );
    }

    let finalMessage = message;

    if (!unlocked) {
      const sanitized = await sanitizeMessage(message);
      finalMessage = sanitized.clean;

      if (sanitized.hadBlockedContent) {
        await reportFraudAttempt({
          userId: session.user.id,
          userRole: (session.user as { role?: string }).role || "user",
          context: "question_send",
          originalText: message,
          sanitizedText: sanitized.clean,
        });
      }
    }

    const question = await prisma.question.create({
      data: {
        productId,
        buyerId: session.user.id,
        partnerId: product.partnerId,
        message: finalMessage,
      },
    });

    return NextResponse.json({ success: true, question });
  } catch (error) {
    console.error("Erreur API /questions/send :", error);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}