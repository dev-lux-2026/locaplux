import prisma from "@/lib/prisma";

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalise les contournements visuels (emojis chiffres, espaces entre caractères)
 * pour détecter les numéros ou noms déguisés.
 */
function normalizeObfuscation(input: string): string {
  // Remplacer les emojis chiffres (0️⃣..9️⃣) par des chiffres standard
  let text = input.replace(/([0-9])\uFE0F?\u20E3/g, "$1");

  // Compresser les suites de caractères isolés séparés par des espaces (ex: "0 6 1 2 3 4" -> "061234", "d u p o n t" -> "dupont")
  text = text.replace(
    /(?<![a-zA-Z0-9À-ÿ])([a-zA-Z0-9À-ÿ])(?:\s+([a-zA-Z0-9À-ÿ])){3,}(?![a-zA-Z0-9À-ÿ])/g,
    (match) => match.replace(/\s+/g, "")
  );

  return text;
}

export async function sanitizeMessage(message: string): Promise<{
  clean: string;
  hadBlockedContent: boolean;
}> {
  const original = message;
  let clean = normalizeObfuscation(message);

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
    // Emails classiques, obfusqués avec at/arobase/dot/point, OU sans "@" ("bon hotmail.com")
    /\b[\w.%+-]+@[\w.-]+\.\w{2,}\b/gi,
    /\b[\w.%+-]+\s*(?:at|@|arobase)\s*[\w.-]+\s*(?:dot|point|\.)\s*\w{2,}\b/gi,
    /\b[\w.%+-]+\s+(?:gmail|hotmail|outlook|yahoo|icloud|live|msn|protonmail|gmx|laposte|orange|free|sfr|wanadoo|voila)\s*(?:\s+|\.|dot|point)\s*(?:com|fr|lu|be|ch|de|eu|net|org|io|co)\b/gi,
    /\b[\w.%+-]+\s+[\w-]{2,}\.(?:com|fr|lu|be|ch|de|eu|net|org|io|co)\b/gi,
    // Téléphones (classiques, collés, fractionnés avec mots de liaison, écrits en lettres)
    /\+?\d{1,3}[-.\s]?\(?\d{1,4}\)?[-.\s]?\d{2,4}[-.\s]?\d{2,4}/gi,
    /\b\d{6,15}\b/g,
    /(?:\b\d{1,4}\b(?:\s+(?:puis|apres|après|et|ensuite|suivi de|le|mon|numéro|numero|tel|téléphone|telephone)\s+|\s*[-.,;/]\s*)){2,}\b\d{1,4}\b/gi,
    /\b(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)(\s|-)?(zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf)+\b/gi,
    // Liens web, réseaux sociaux et handles @pseudo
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

  const sortedTerms = Array.from(forbiddenTerms).sort(
    (a, b) => b.length - a.length
  );

  sortedTerms.forEach((term) => {
    const regex = new RegExp(`\\b${escapeRegex(term)}\\b`, "gi");
    clean = clean.replace(regex, "[contenu masqué]");
  });

  return {
    clean,
    hadBlockedContent: clean !== original,
  };
}