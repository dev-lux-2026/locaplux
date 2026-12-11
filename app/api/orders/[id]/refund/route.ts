export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { refundOrder } from "@/lib/refundOrder";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || (!session.user?.id && !session.user?.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resolvedParams = await context.params;
    const id = typeof resolvedParams?.id === "string" ? resolvedParams.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { error: "ID de commande manquant" },
        { status: 400 }
      );
    }

    const currentUser = session.user.id
      ? await prisma.user.findUnique({ where: { id: session.user.id } })
      : session.user.email
      ? await prisma.user.findUnique({ where: { email: session.user.email } })
      : null;

    const actorUserId = currentUser?.id ?? session.user.id;
    const actorRole = currentUser?.role ?? session.user.role ?? "user";

    if (!actorUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const amount =
      typeof body?.amount === "number"
        ? body.amount
        : typeof body?.amount === "string" && body.amount.trim() !== ""
        ? Number(body.amount)
        : undefined;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : undefined;
    const restoreStock =
      typeof body?.restoreStock === "boolean" ? body.restoreStock : undefined;

    const outcome = await refundOrder({
      orderId: id,
      actorUserId,
      actorRole,
      amount,
      reason,
      restoreStock,
    });

    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json({
      success: true,
      order: outcome.order,
      creditNote: outcome.creditNote,
      refund: outcome.refund,
    });
  } catch (error) {
    console.error("Erreur POST /api/orders/[id]/refund :", error);
    return NextResponse.json(
      { error: "Erreur serveur lors du remboursement" },
      { status: 500 }
    );
  }
}