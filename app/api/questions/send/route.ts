export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { antiSpamMessage } from "@/lib/security/antiSpam";

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 🔒 Filtre anti-détournement renforcé (coordonnées + identité vendeur/magasin)
async function sanitizeMessage(message: string) {
  let clean = message;

  const partners = await prisma.user.findMany({
    where: { role: "partner" },
    select: {
      name: true,
      publicName: true,
      company: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  });

  const patterns = [
    // Emails (classiques et obfusqués)
    /\b[\w.%+-]+@[\w.-]+\.\w{2,}\b/gi,
    /\b[\w.%+-]+\s*(?:at|@|arobase)\s*[\w.-]+\s*(?:dot|point|\.)\s*\w{2,}\b/gi,
    // Téléphones (classiques, collés, fractionnés avec mots de liaison, écrits en lettres)
    /\+?\d{1,3}[-.\s]?\(?\d{1,4}\)?[-.\s]?\d{2,4}[-.\s]?\d{2,4}/gi,
    /\b\d{6,15}\b/g,
    /(?:\b\d{1,4}\b(?:\s+(?:puis|apres|après|et|ensuite|suivi de|le|mon|numéro|numero|tel|téléphone|telephone)\s+|\s*[-.,;/]\s*)){2,}\b\d{1,4}\b/gi,
    /\b(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)(\s|-)?(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)+\b/gi,
    // Liens web et réseaux sociaux / handles @pseudo
    /https?:\/\/\S+/gi,
    /www\.\S+/gi,
    /(^|\s)@[a-zA-Z0-9._-]{2,}/g,
    /\b(instagram|insta|facebook|fb|whatsapp|tiktok|snapchat|snap|telegram|messenger|linkedin|google\s*maps)\b/gi,
    /\b(bit\.ly|tinyurl\.com|t\.co|wa\.me|linktr\.ee|goo\.gl)\/\S+/gi,
    // IBAN / TVA / RCS / Matricules
    /\b[A-Z]{2}\d{2}[A-Z0-9]{8,30}\b/gi,
    /\b(tva|rcs|siret|siren|matricule)\s*:?\s*[A-Z0-9.-]{4,20}\b/gi,
    // Adresses postales et codes postaux
    /\b\d{0,4}\s*(rue|avenue|boulevard|impasse|chemin|route|allée|allee|place|zone\s+industrielle|zi|za)\b[^\n.?!]*/gi,
    /\b(L-\d{4}|\d{4,5})\b/gi,
    // Formes juridiques et révélation d'enseigne / magasin
    /\b(sarl|sa|gmbh|sprl|sàrl|sas|sasu|eurl|ltd|inc)\b/gi,
    /\b(mon\s+magasin|ma\s+boutique|notre\s+magasin|notre\s+boutique|notre\s+enseigne|mon\s+enseigne|ma\s+soci[eé]t[eé]|notre\s+soci[eé]t[eé]|je\s+m['’]appelle|nous\s+sommes)\s+(?:est|s['’]appelle|:)?\s*[^\n.?!]*/gi,
    /data:image\/png;base64,[A-Za-z0-9+/=]+/gi,
  ];

  patterns.forEach((pattern) => {
    clean = clean.replace(pattern, "[contenu masqué]");
  });

  // Masquer tout nom permettant d'identifier le vendeur, son magasin ou sa société
  const forbiddenTerms = new Set<string>();
  const genericWords = new Set([
    "shop", "store", "boutique", "magasin", "maison", "atelier",
    "studio", "group", "groupe", "services", "service", "auto",
    "luxembourg", "france", "belgique", "paris", "plus", "pro",
  ]);

  partners.forEach((p) => {
    const rawValues = [
      p.name,
      p.publicName,
      p.company,
      p.firstName,
      p.lastName,
      p.email ? p.email.split("@")[0] : null,
    ];

    rawValues.forEach((val) => {
      if (!val) return;
      const trimmed = val.trim();
      if (trimmed.length >= 2) {
        forbiddenTerms.add(trimmed);
      }
      // Ajouter aussi chaque mot distinctif d'une enseigne ou nom composé
      trimmed.split(/[\s._-]+/).forEach((part) => {
        const cleanPart = part.trim();
        if (
          cleanPart.length >= 4 &&
          !genericWords.has(cleanPart.toLowerCase())
        ) {
          forbiddenTerms.add(cleanPart);
        }
      });
    });
  });

  // Trier du plus long au plus court pour masquer l'expression complète avant ses morceaux
  const sortedTerms = Array.from(forbiddenTerms).sort(
    (a, b) => b.length - a.length
  );

  sortedTerms.forEach((term) => {
    const regex = new RegExp(`\\b${escapeRegex(term)}\\b`, "gi");
    clean = clean.replace(regex, "[contenu masqué]");
  });

  return clean;
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Vous devez être connecté." }, { status: 401 });
    }

    // Anti-spam léger
    const spamCheck = antiSpamMessage("questions", session.user.id);
    if (!spamCheck.ok) {
      return NextResponse.json({ error: spamCheck.reason }, { status: 429 });
    }

    const contentType = req.headers.get("content-type") || "";

    let productId: string;
    let message: string;
    let files: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      productId = form.get("productId") as string;
      message = form.get("message") as string;
      files = form.getAll("files").filter((f) => f instanceof File) as File[];
    } else {
      const body = await req.json();
      productId = body.productId;
      message = body.message;
    }

    if (!productId || !message) {
      return NextResponse.json({ error: "Produit et message requis." }, { status: 400 });
    }

    // Vérifier produit
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { partner: true },
    });

    if (!product) {
      return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });
    }

    // Vérifier achat (post-vente)
    const order = await prisma.order.findFirst({
      where: {
        userId: session.user.id,
        status: "delivered",
        items: { some: { productId } },
      },
    });

    const unlocked = !!order;

    // Fichiers interdits avant achat
    if (!unlocked && files.length > 0) {
      return NextResponse.json(
        { error: "Les fichiers ne peuvent pas être envoyés avant le paiement." },
        { status: 400 }
      );
    }

    // Filtrage avant achat
    const finalMessage = unlocked ? message : await sanitizeMessage(message);

    const question = await prisma.question.create({
      data: {
        productId,
        buyerId: session.user.id,
        partnerId: product.partnerId,
        message: finalMessage,
      },
    });

    return NextResponse.json({ success: true, question });
  } catch (error) {
    console.error("Erreur API /questions/send :", error);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}