import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Prisma } from "@prisma/client";

export type UnavailableReason =
  | "sold_out"
  | "inactive"
  | "insufficient_stock"
  | null;

export interface CartSyncItem {
  productId: string;
  name?: string;
  price?: number;
  quantity: number;
  image?: string | null;
  partnerId?: string | null;
  unavailable?: boolean;
  unavailableReason?: UnavailableReason;
  availableStock?: number;
}

async function resolveUserId(session: { user?: { id?: string | null; email?: string | null } } | null) {
  if (!session?.user) return null;
  if (session.user.id) return session.user.id;
  if (!session.user.email) return null;
  const user = await prisma.user.findUnique({
    where: { email: String(session.user.email).trim().toLowerCase() },
    select: { id: true },
  });
  return user?.id ?? null;
}

async function validateItems(rawItems: unknown): Promise<{
  items: CartSyncItem[];
  hasUnavailable: boolean;
}> {
  const list = Array.isArray(rawItems) ? rawItems : [];
  const normalized: CartSyncItem[] = list
    .map((i) => ({
      productId: String(i.productId ?? i.id ?? ""),
      name: typeof i.name === "string" ? i.name : undefined,
      price: typeof i.price === "number" ? i.price : undefined,
      quantity: Math.max(1, Number(i.quantity) || 1),
      image: typeof i.image === "string" ? i.image : null,
      partnerId: typeof i.partnerId === "string" ? i.partnerId : null,
    }))
    .filter((i) => String(i.productId).length > 0);

  if (normalized.length === 0) {
    return { items: [], hasUnavailable: false };
  }

  const productIds = Array.from(new Set(normalized.map((i) => i.productId)));
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      name: true,
      stock: true,
      active: true,
      status: true,
      prix_locaplux: true,
      images: true,
      partnerId: true,
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  let hasUnavailable = false;
  const items: CartSyncItem[] = normalized.map((item) => {
    const product = byId.get(item.productId);
    let unavailable = false;
    let unavailableReason: UnavailableReason = null;

    if (!product || !product.active || product.status !== "approved") {
      unavailable = true;
      unavailableReason = !product || product.stock <= 0 ? "sold_out" : "inactive";
    } else if (product.stock <= 0) {
      unavailable = true;
      unavailableReason = "sold_out";
    } else if (product.stock < item.quantity) {
      unavailable = true;
      unavailableReason = "insufficient_stock";
    }

    if (unavailable) hasUnavailable = true;

    return {
      ...item,
      name: product?.name ?? item.name,
      price: typeof product?.prix_locaplux === "number" ? product.prix_locaplux : item.price,
      image: Array.isArray(product?.images) && product.images[0] ? product.images[0] : item.image,
      partnerId: product?.partnerId ?? item.partnerId,
      availableStock: product?.stock ?? 0,
      unavailable,
      unavailableReason,
    };
  });

  return { items, hasUnavailable };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = await resolveUserId(session);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const record = await prisma.userCart.findUnique({ where: { userId } });
  const { items, hasUnavailable } = await validateItems(record?.items ?? []);
  return NextResponse.json({ items, hasUnavailable });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = await resolveUserId(session);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const incoming = Array.isArray(body?.items) ? body.items : [];
  const forceEmpty = Boolean(body?.forceEmpty);

  const existing = await prisma.userCart.findUnique({ where: { userId } });
  const existingItems = Array.isArray(existing?.items) ? existing.items : [];

  // Garde-fou anti-perte : ne pas écraser un panier DB non vide par [] sans forceEmpty
  if (incoming.length === 0 && existingItems.length > 0 && !forceEmpty) {
    const validated = await validateItems(existingItems);
    return NextResponse.json({ ...validated, skippedEmptyOverwrite: true });
  }

  const sanitized: CartSyncItem[] = (Array.isArray(incoming) ? incoming : [])
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    .map((i: Record<string, unknown>): CartSyncItem => ({
      productId: String(i.productId ?? i.id ?? ""),
      name: typeof i.name === "string" ? i.name : undefined,
      price: typeof i.price === "number" ? i.price : undefined,
      quantity: Math.max(1, Number(i.quantity) || 1),
      image: typeof i.image === "string" ? i.image : null,
      partnerId: typeof i.partnerId === "string" ? i.partnerId : null,
    }))
    .filter((i: CartSyncItem) => i.productId.length > 0);

  await prisma.userCart.upsert({
    where: { userId },
    create: { userId, items: JSON.parse(JSON.stringify(sanitized)) as Prisma.InputJsonValue },
    update: { items: JSON.parse(JSON.stringify(sanitized)) as Prisma.InputJsonValue },
  });

  const validated = await validateItems(sanitized);
  return NextResponse.json(validated);
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  const userId = await resolveUserId(session);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await prisma.userCart.deleteMany({ where: { userId } });
  return NextResponse.json({ ok: true, items: [], hasUnavailable: false });
}