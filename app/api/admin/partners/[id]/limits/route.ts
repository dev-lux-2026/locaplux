import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

// Next.js 15+ : params doit être awaited
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide" },
        { status: 400 }
      );
    }

    const { action, days, freeUntil, freeItemsLimit, freeProductLimit } =
      body as {
        action?: string;
        days?: number;
        freeUntil?: string;
        freeItemsLimit?: number;
        freeProductLimit?: number;
      };

    if (action === "reset") {
      const updated = await prisma.user.update({
        where: { id },
        data: {
          freeUntil: null,
          freeDaysLimit: null,
          freeItemsLimit: null,
          freeProductLimit: 0,
          freeItemsUsed: 0,
        },
      });
      return NextResponse.json(updated);
    }

    const data: Record<string, unknown> = {};

    if (action === "extend" || action === "set_period") {
      if (typeof freeUntil === "string" && freeUntil.trim().length > 0) {
        const parsedDate = new Date(freeUntil);
        if (Number.isNaN(parsedDate.getTime())) {
          return NextResponse.json(
            { error: "Date freeUntil invalide" },
            { status: 400 }
          );
        }
        data.freeUntil = parsedDate;
      } else if (typeof days === "number" && Number.isFinite(days) && days > 0) {
        data.freeDaysLimit = days;
        data.freeUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      } else {
        return NextResponse.json(
          { error: "Nombre de jours (days > 0) ou date freeUntil requis" },
          { status: 400 }
        );
      }
    }

    if (
      action === "set_items_limit" ||
      typeof freeItemsLimit === "number" ||
      typeof freeProductLimit === "number"
    ) {
      const rawLimit =
        typeof freeItemsLimit === "number"
          ? freeItemsLimit
          : typeof freeProductLimit === "number"
          ? freeProductLimit
          : null;

      if (rawLimit === null || !Number.isFinite(rawLimit) || rawLimit < 0) {
        return NextResponse.json(
          { error: "Quota d'articles invalide (doit être >= 0)" },
          { status: 400 }
        );
      }

      data.freeItemsLimit = rawLimit;
      data.freeProductLimit = rawLimit;
      data.freeItemsUsed = 0;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        {
          error:
            "Action ou paramètre invalide (reset | extend | set_period | set_items_limit)",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error("Admin limits update error:", err);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour des limites partenaire" },
      { status: 500 }
    );
  }
}