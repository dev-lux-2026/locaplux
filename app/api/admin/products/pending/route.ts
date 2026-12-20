export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);

  const role = session?.user?.role;
  if (role !== "admin") {
    return NextResponse.json(
      { error: "Accès refusé : administrateur requis." },
      { status: 403 }
    );
  }

  const products = await prisma.product.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      stock: true,
      active: true,
      status: true,
      images: true,
      createdAt: true,
      updatedAt: true,
      partnerId: true,

      prix_normal: true,
      prix_locaplux: true,
      prix_achat: true,

      partner: {
        select: {
          id: true,
          name: true,
          firstName: true,
          lastName: true,
          publicName: true,
          company: true,
          email: true,
        },
      },

      category: {
        select: {
          id: true,
          name: true,
          name_fr: true,
        },
      },
    },
  });

  const partnerIds = [...new Set(products.map((p) => p.partnerId).filter(Boolean))];
  const applications = partnerIds.length
    ? await prisma.partnerApplication.findMany({
        where: { userId: { in: partnerIds } },
        select: { userId: true, company: true },
      })
    : [];

  const companyByUserId = new Map(
    applications.map((app) => [app.userId, app.company])
  );

  const enriched = products.map((p) => ({
    ...p,
    partnerCompany: companyByUserId.get(p.partnerId) || null,
  }));

  return NextResponse.json(enriched);
}