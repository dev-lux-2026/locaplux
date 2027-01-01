export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, role: true },
  });

  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [pendingPartners, vatLogs, pendingProductsCount] = await Promise.all([
    prisma.user.findMany({
      where: { role: "partner", status: "pending", deletedAt: null },
      select: { id: true, company: true, publicName: true, email: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.adminLog.findMany({
      where: { action: "vat:partner_submitted", createdAt: { gte: sevenDaysAgo } },
      include: {
        partner: { select: { id: true, company: true, publicName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.product.count({
      where: { status: "pending" },
    }),
  ]);

  const items = [
    ...vatLogs.map((log) => ({
      id: `vat-${log.id}`,
      type: "vat_submitted" as const,
      title: `TVA modifiée : ${log.partner?.company || log.partner?.publicName || "Partenaire"}`,
      description: log.comment || "Nouveau numéro de TVA à vérifier.",
      href: `/admin/partners/${log.partnerId}`,
      createdAt: log.createdAt.toISOString(),
    })),
    ...pendingPartners.map((p) => ({
      id: `partner-${p.id}`,
      type: "partner_pending" as const,
      title: `Nouveau partenaire : ${p.company || p.publicName || p.email || "Dossier"}`,
      description: "Dossier en attente de validation.",
      href: `/admin/partners/${p.id}`,
      createdAt: p.createdAt.toISOString(),
    })),
    ...(pendingProductsCount > 0
      ? [
          {
            id: "products-pending",
            type: "product_pending" as const,
            title: `${pendingProductsCount} produit(s) en attente de validation`,
            description: "Ouvrir la file de modération produits.",
            href: "/admin/products/pending",
            createdAt: new Date().toISOString(),
          },
        ]
      : []),
  ];

  return NextResponse.json(
    {
      count: items.length,
      items,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}