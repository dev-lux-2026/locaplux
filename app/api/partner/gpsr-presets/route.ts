export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function cleanOptional(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET() {
  const session = await getServerSession(authOptions);
  const partnerId = session?.user?.id;
  if (!session || session.user?.role !== "partner" || !partnerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const presets = await prisma.partnerManufacturerPreset.findMany({
    where: { partnerId },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });

  return NextResponse.json(presets);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const partnerId = session?.user?.id;
  if (!session || session.user?.role !== "partner" || !partnerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const label = typeof body?.label === "string" ? body.label.trim() : "";
  const manufacturerName =
    typeof body?.manufacturerName === "string" ? body.manufacturerName.trim() : "";

  if (!label || !manufacturerName) {
    return NextResponse.json(
      { error: "Le libellé et le nom du fabricant sont requis." },
      { status: 400 }
    );
  }

  const isDefault = Boolean(body?.isDefault);

  if (isDefault) {
    await prisma.partnerManufacturerPreset.updateMany({
      where: { partnerId },
      data: { isDefault: false },
    });
  }

  const created = await prisma.partnerManufacturerPreset.create({
    data: {
      partner: {
        connect: { id: partnerId },
      },
      label,
      manufacturerName,
      manufacturerAddress: cleanOptional(body?.manufacturerAddress) ?? "",
      manufacturerEmail: cleanOptional(body?.manufacturerEmail) ?? "",
      euResponsibleName: cleanOptional(body?.euResponsibleName) ?? "",
      euResponsibleAddress: cleanOptional(body?.euResponsibleAddress) ?? "",
      euResponsibleEmail: cleanOptional(body?.euResponsibleEmail),
      safetyWarnings: cleanOptional(body?.safetyWarnings),
      isDefault,
    },
  });

  return NextResponse.json(created, { status: 201 });
}