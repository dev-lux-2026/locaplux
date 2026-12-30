import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { logAdminAction } from "@/lib/logAdminAction";

import {
  sendPartnerKycApprovedEmail,
  sendPartnerKycRejectedEmail,
} from "@/lib/emails/partner/sendPartnerEmails";

import { createPartnerActivationToken } from "@/lib/auth/createPartnerActivationToken";

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  const { status, comment } = await req.json();

  const validStatuses = [
    "pending",
    "approved",
    "active",
    "paused",
    "banned",
    "rejected",
  ];

  if (!validStatuses.includes(status)) {
    return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
  }

  const partner = await prisma.user.findUnique({ where: { id } });

  if (!partner) {
    return NextResponse.json(
      { error: "Partenaire introuvable" },
      { status: 404 }
    );
  }

  if (status === "approved" && partner.vatCheckFailed) {
    return NextResponse.json(
      {
        error:
          "Approbation bloquée : la TVA n'est pas validée. Confirmez la TVA manuellement ou demandez une correction au partenaire avant d'approuver.",
      },
      { status: 409 }
    );
  }
  const updated = await prisma.user.update({
    where: { id },
    data: { status },
  });

  // Log admin
  await logAdminAction({
    partnerId: id,
    action: `status:${status}`,
    comment: comment || null,
  });

  const displayName =
    partner.publicName || partner.company || partner.email || "";

  // APPROVED → créer token + envoyer email
  if (status === "approved") {
    const token = await createPartnerActivationToken(partner.id);

    // 💡 Sécurité ajoutée : si NEXT_PUBLIC_APP_URL est introuvable, on bascule sur NEXTAUTH_URL ou sur ton domaine direct
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXTAUTH_URL ||
      "https://locaplux.com";

    const createPasswordUrl = `${baseUrl}/auth/create-password?token=${token}`;

    await sendPartnerKycApprovedEmail(
      partner.email ?? "",
      displayName,
      createPasswordUrl
    );
  }

  // REJECTED → email rejet
  if (status === "rejected") {
    await sendPartnerKycRejectedEmail(
      partner.email ?? "",
      displayName,
      "Votre dossier n’a pas été accepté."
    );
  }

  // 🔥 Appeler les événements partenaires (emails, workflows, etc.)

  return NextResponse.json(updated);
}
