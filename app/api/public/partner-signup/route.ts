export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const DEFAULT_DISABLED_MESSAGE =
  "Les inscriptions partenaires sont temporairement fermées. Contactez notre équipe support pour toute demande.";

function parseSettingValue(raw: string | null | undefined, fallback: any) {
  if (raw === null || raw === undefined || raw === "") return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export async function GET() {
  try {
    const rows = await prisma.setting.findMany({
      where: {
        key: {
          in: ["enablePartnerSignup", "partnerSignupDisabledMessage"],
        },
      },
    });

    const map: Record<string, any> = {};
    for (const row of rows) {
      map[row.key] = parseSettingValue(row.value, null);
    }

    const enabled =
      map.enablePartnerSignup === undefined || map.enablePartnerSignup === null
        ? true
        : Boolean(map.enablePartnerSignup);

    const message =
      typeof map.partnerSignupDisabledMessage === "string" &&
      map.partnerSignupDisabledMessage.trim().length > 0
        ? map.partnerSignupDisabledMessage.trim()
        : DEFAULT_DISABLED_MESSAGE;

    return NextResponse.json({ enabled, message });
  } catch (err) {
    console.error("Erreur lecture statut inscription partenaire:", err);
    return NextResponse.json({
      enabled: true,
      message: DEFAULT_DISABLED_MESSAGE,
    });
  }
}