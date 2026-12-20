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

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session || session.user?.role !== "partner") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const existing = await prisma.partnerManufacturerPreset.findUnique({
    where: { id: params.id },
  });

  if (!existing || existing.partnerId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json();
  const nextIsDefault =
    typeof body?.isDefault === "boolean" ? body.isDefault : existing.isDefault;

  if (nextIsDefault && !existing.isDefault) {
    await prisma.partnerManufacturerPreset.updateMany({
      where: { partnerId: session.user.id },
      data: { isDefault: false },
    });
  }

  const updated = await prisma.partnerManufacturerPreset.update({
    where: { id: params.id },
    data: {
      label:
        typeof body?.label === "string" && body.label.trim()
          ? body.label.trim()
          : existing.label,
      manufacturerName:
        typeof body?.manufacturerName === "string" && body.manufacturerName.trim()
          ? body.manufacturerName.trim()
          : existing.manufacturerName,
      manufacturerAddress:
        body?.manufacturerAddress !== undefined
          ? cleanOptional(body.manufacturerAddress) ?? ""
          : existing.manufacturerAddress,
      manufacturerEmail:
        body?.manufacturerEmail !== undefined
          ? cleanOptional(body.manufacturerEmail) ?? ""
          : existing.manufacturerEmail,
      euResponsibleName:
        body?.euResponsibleName !== undefined
          ? cleanOptional(body.euResponsibleName) ?? ""
          : existing.euResponsibleName,
      euResponsibleAddress:
        body?.euResponsibleAddress !== undefined
          ? cleanOptional(body.euResponsibleAddress) ?? ""
          : existing.euResponsibleAddress,
      euResponsibleEmail:
        body?.euResponsibleEmail !== undefined
          ? cleanOptional(body.euResponsibleEmail)
          : existing.euResponsibleEmail,
      safetyWarnings:
        body?.safetyWarnings !== undefined
          ? cleanOptional(body.safetyWarnings)
          : existing.safetyWarnings,
      isDefault: nextIsDefault,
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session || session.user?.role !== "partner") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const existing = await prisma.partnerManufacturerPreset.findUnique({
    where: { id: params.id },
  });

  if (!existing || existing.partnerId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.partnerManufacturerPreset.delete({
    where: { id: params.id },
  });

  return NextResponse.json({ ok: true });
}