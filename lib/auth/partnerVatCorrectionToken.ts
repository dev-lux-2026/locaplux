import crypto from "crypto";
import prisma from "@/lib/prisma";

const TOKEN_TYPE = "partner_vat_correction";
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

export async function createPartnerVatCorrectionToken(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();

  await prisma.passwordResetToken.deleteMany({
    where: {
      userId,
      type: TOKEN_TYPE,
      OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }],
    },
  });

  await prisma.passwordResetToken.create({
    data: {
      userId,
      token,
      type: TOKEN_TYPE,
      expiresAt: new Date(now.getTime() + TTL_MS),
    },
  });

  return token;
}

export async function findValidVatCorrectionToken(rawToken: string) {
  const token = rawToken.trim();
  if (!token) return null;

  const record = await prisma.passwordResetToken.findUnique({
    where: { token },
    include: {
      user: {
        select: {
          id: true,
          company: true,
          publicName: true,
          vat: true,
          status: true,
          role: true,
        },
      },
    },
  });

  if (!record || record.type !== TOKEN_TYPE) return null;
  if (record.usedAt) return null;
  if (record.expiresAt <= new Date()) return null;
  if (!record.user || record.user.role !== "partner") return null;
  if (record.user.status === "approved") return null;

  return record;
}