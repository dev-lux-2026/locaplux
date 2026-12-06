export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

import { rateLimit } from "@/lib/rateLimit";
import { antiSpamMessage } from "@/lib/security/antiSpam";
import { antiAbuseIP } from "@/lib/security/antiAbuseIP";

import { messageCreateSchema } from "@/lib/validation/messages";

async function sanitizeMessage(message: string) {
  let clean = message;

  const partners = await prisma.user.findMany({
    where: { role: "partner" },
    select: { name: true, company: true },
  });

  const patterns = [
    /\b[\w.%+-]+@[\w.-]+\.\w{2,}\b/gi,
    /\b[\w.%+-]+\s*(?:at|@)\s*[\w.-]+\s*(?:dot|point|\.)\s*\w{2,}\b/gi,
    /\+?\d{1,3}[-.\s]?\(?\d{1,4}\)?[-.\s]?\d{2,4}[-.\s]?\d{2,4}/gi,
    /\b(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)(\s|-)?(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)+\b/gi,
    /https?:\/\/\S+/gi,
    /www\.\S+/gi,
    /\b(bit\.ly|tinyurl\.com|t\.co|wa\.me|linktr\.ee|goo\.gl)\/\S+/gi,
    /\b(instagram|facebook|whatsapp|tiktok|snapchat|telegram|messenger)\b/gi,
    /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi,
    /\b(rue|avenue|boulevard|impasse|chemin|route|allée|place)\b\s+\w+/gi,
    /\b(L-\d{4}|\d{4,5})\b/gi,
    /data:image\/png;base64,[A-Za-z0-9+/=]+/gi,
    /\b(sarl|sa|gmbh|sprl|sàrl|ltd|inc)\b/gi,
  ];

  patterns.forEach((pattern) => {
    clean = clean.replace(pattern, "[contenu masqué]");
  });

  partners.forEach((p) => {
    if (p.name) clean = clean.replace(new RegExp(p.name, "gi"), "[contenu masqué]");
    if (p.company) clean = clean.replace(new RegExp(p.company, "gi"), "[contenu masqué]");
  });

  return clean;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "unknown";

  if (!rateLimit(ip)) {
    return NextResponse.json(
      { error: "Trop de requêtes. Veuillez patienter une minute." },
      { status: 429 }
    );
  }

  const abuseCheck = antiAbuseIP(ip);
  if (!abuseCheck.ok) {
    return NextResponse.json(
      { error: abuseCheck.reason },
      { status: 429 }
    );
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Utilisateur introuvable" },
      { status: 404 }
    );
  }

  const spamCheck = antiSpamMessage(ip, user.id);
  if (!spamCheck.ok) {
    return NextResponse.json(
      { error: spamCheck.reason },
      { status: 429 }
    );
  }

  const json = await req.json();
  const parsed = messageCreateSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données invalides", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { conversationId, text, image } = parsed.data;

  // 🔒 Vérification d’accès à la conversation
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation) {
    return NextResponse.json(
      { error: "Conversation introuvable" },
      { status: 404 }
    );
  }

  if (![conversation.buyerId, conversation.partnerId].includes(user.id)) {
    return NextResponse.json(
      { error: "Accès refusé" },
      { status: 403 }
    );
  }

  // 🔒 Filtre anti-détournement sur le texte du message
  const safeText = text ? await sanitizeMessage(text) : null;

  // --- Création du message ---
  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: user.id,
      text: safeText,
      image: image || null,
    },
  });

  // --- Mise à jour de la conversation ---
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });

  return NextResponse.json(message);
}