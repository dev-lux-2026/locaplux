import prisma from "@/lib/prisma";
import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

const FRAUD_THRESHOLD = 4; // Nombre d'essais bloqués sur 24h avant alerte admin
const WINDOW_HOURS = 24;

export async function reportFraudAttempt(params: {
  userId: string;
  userRole: string;
  context: "question_send" | "question_answer" | "message_send";
  originalText: string;
  sanitizedText: string;
}) {
  try {
    // 1. Enregistrer la tentative bloquée
    const attempt = await prisma.fraudAttempt.create({
      data: {
        userId: params.userId,
        userRole: params.userRole,
        context: params.context,
        originalText: params.originalText,
        sanitizedText: params.sanitizedText,
      },
    });

    // 2. Compter les tentatives de cet utilisateur sur les dernières 24h
    const since = new Date(Date.now() - WINDOW_HOURS * 60 * 60 * 1000);

    const recentAttempts = await prisma.fraudAttempt.findMany({
      where: {
        userId: params.userId,
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "desc" },
    });

    const alreadyAlerted = recentAttempts.some((a) => a.alertSent);

    // 3. Déclencher l'alerte admin si le seuil est atteint et pas encore signalé sur 24h
    if (recentAttempts.length >= FRAUD_THRESHOLD && !alreadyAlerted) {
      const offender = await prisma.user.findUnique({
        where: { id: params.userId },
        select: {
          id: true,
          email: true,
          name: true,
          publicName: true,
          company: true,
          role: true,
        },
      });

      let adminEmail = process.env.ADMIN_ALERT_EMAIL;
      if (!adminEmail) {
        const adminUser = await prisma.user.findFirst({
          where: { role: "admin" },
          select: { email: true },
        });
        adminEmail = adminUser?.email || undefined;
      }

      if (adminEmail && resend) {
        const historyHtml = recentAttempts
          .map(
            (item) => `
              <li style="margin-bottom:10px;">
                <strong>[${new Date(item.createdAt).toLocaleString("fr-LU")}] (${item.context})</strong><br/>
                <span style="color:#b91c1c;">Original :</span> ${escapeHtml(item.originalText)}<br/>
                <span style="color:#15803d;">Affiché :</span> ${escapeHtml(item.sanitizedText)}
              </li>
            `
          )
          .join("");

        await resend.emails.send({
          from: process.env.EMAIL_FROM || "Locaplux Sécurité <noreply@locaplux.lu>",
          to: adminEmail,
          subject: `[Alerte Sécurité] Tentatives répétées de contournement (${recentAttempts.length}x)`,
          html: `
            <h2>Alerte anti-contournement récurrent</h2>
            <p>Un utilisateur a déclenché <strong>${recentAttempts.length} blocages</strong> au cours des dernières ${WINDOW_HOURS} heures.</p>
            <ul>
              <li><strong>ID :</strong> ${offender?.id || params.userId}</li>
              <li><strong>Nom / Enseigne :</strong> ${escapeHtml(offender?.publicName || offender?.company || offender?.name || "N/A")}</li>
              <li><strong>Email :</strong> ${escapeHtml(offender?.email || "N/A")}</li>
              <li><strong>Rôle :</strong> ${escapeHtml(offender?.role || params.userRole)}</li>
            </ul>
            <h3>Dernières tentatives interceptées :</h3>
            <ul>${historyHtml}</ul>
          `,
        });

        await prisma.fraudAttempt.update({
          where: { id: attempt.id },
          data: { alertSent: true },
        });
      }
    }
  } catch (err) {
    console.error("Erreur lors du signalement anti-fraude :", err);
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}