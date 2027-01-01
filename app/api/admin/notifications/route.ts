export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

type AdminAlertItem = {
  id: string;
  type:
    | "vat_submitted"
    | "partner_pending"
    | "product_pending"
    | "support_ticket"
    | "category_pending"
    | "product_report"
    | "fraud_attempt";
  title: string;
  description: string;
  href: string;
  createdAt: string;
};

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

  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [
    pendingPartners,
    vatSubmittedLogs,
    vatResolvedLogs,
    pendingProductsCount,
    openTicketsCount,
    pendingCategoriesCount,
    openReportsCount,
    recentFraudCount,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { role: "partner", status: "pending", deletedAt: null },
      select: { id: true, company: true, publicName: true, email: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.adminLog.findMany({
      where: { action: "vat:partner_submitted", createdAt: { gte: fourteenDaysAgo } },
      include: {
        partner: { select: { id: true, company: true, publicName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.adminLog.findMany({
      where: {
        action: { in: ["vat:confirmed", "vat:request_info"] },
        createdAt: { gte: fourteenDaysAgo },
      },
      select: { partnerId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.count({
      where: { status: "pending" },
    }),
    prisma.supportTicket.count({
      where: { status: { notIn: ["closed", "resolved"] } },
    }),
    prisma.category.count({
      where: { validated: false },
    }),
    prisma.productReport.count({
      where: { status: { in: ["open", "under_review"] } },
    }),
    prisma.fraudAttempt.count({
      where: { createdAt: { gte: fortyEightHoursAgo } },
    }),
  ]);

  // Dernière date de traitement TVA par partenaire
  const latestResolvedByPartner = new Map<string, number>();
  for (const log of vatResolvedLogs) {
    const ts = log.createdAt.getTime();
    const prev = latestResolvedByPartner.get(log.partnerId) ?? 0;
    if (ts > prev) latestResolvedByPartner.set(log.partnerId, ts);
  }

  // Ne garder qu'une alerte TVA non traitée par partenaire
  const seenVatPartners = new Set<string>();
  const unresolvedVatLogs = vatSubmittedLogs.filter((log) => {
    if (seenVatPartners.has(log.partnerId)) return false;
    const resolvedAt = latestResolvedByPartner.get(log.partnerId) ?? 0;
    if (resolvedAt >= log.createdAt.getTime()) return false;
    seenVatPartners.add(log.partnerId);
    return true;
  });

  const items: AdminAlertItem[] = [
    ...pendingPartners.map((p) => ({
      id: `partner-${p.id}`,
      type: "partner_pending" as const,
      title: `Nouveau partenaire : ${p.company || p.publicName || p.email || "Dossier"}`,
      description: "Dossier en attente de validation.",
      href: `/admin/partners/${p.id}`,
      createdAt: p.createdAt.toISOString(),
    })),
    ...unresolvedVatLogs.map((log) => ({
      id: `vat-${log.id}`,
      type: "vat_submitted" as const,
      title: `TVA modifiée : ${log.partner?.company || log.partner?.publicName || "Partenaire"}`,
      description: log.comment || "Nouveau numéro de TVA à vérifier.",
      href: `/admin/partners/${log.partnerId}`,
      createdAt: log.createdAt.toISOString(),
    })),
    ...(pendingProductsCount > 0
      ? [
          {
            id: "products-pending",
            type: "product_pending" as const,
            title: `${pendingProductsCount} produit(s) en attente`,
            description: "Ouvrir la file de validation produits.",
            href: "/admin/products/pending",
            createdAt: new Date().toISOString(),
          },
        ]
      : []),
    ...(openTicketsCount > 0
      ? [
          {
            id: "support-open",
            type: "support_ticket" as const,
            title: `${openTicketsCount} ticket(s) support ouvert(s)`,
            description: "Consulter les demandes support.",
            href: "/admin/support",
            createdAt: new Date().toISOString(),
          },
        ]
      : []),
    ...(pendingCategoriesCount > 0
      ? [
          {
            id: "categories-pending",
            type: "category_pending" as const,
            title: `${pendingCategoriesCount} catégorie(s) à valider`,
            description: "Vérifier les nouvelles catégories.",
            href: "/admin/categories",
            createdAt: new Date().toISOString(),
          },
        ]
      : []),
    ...(openReportsCount > 0
      ? [
          {
            id: "reports-open",
            type: "product_report" as const,
            title: `${openReportsCount} signalement(s) produit`,
            description: "Examiner les signalements ouverts.",
            href: "/admin/products",
            createdAt: new Date().toISOString(),
          },
        ]
      : []),
    ...(recentFraudCount > 0
      ? [
          {
            id: "fraud-recent",
            type: "fraud_attempt" as const,
            title: `${recentFraudCount} alerte(s) fraude (48h)`,
            description: "Vérifier les tentatives détectées.",
            href: "/admin/fraud-attempts",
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