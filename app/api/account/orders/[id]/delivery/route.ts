import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = params;

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      partnerId: true,
      status: true,
      total: true,
      createdAt: true,
      updatedAt: true,
      paidAt: true,
      paymentIntentId: true,
      city: true,
      country: true,
      number: true,
      postal: true,
      street: true,
      commissionAmount: true,
      commissionRate: true,
      partnerAmount: true,
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const isAdmin = (session.user as { role?: string }).role === "admin";
  if (order.userId !== session.user.id && !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, partnerId, ...safeOrder } = order;
  return NextResponse.json(safeOrder);
}