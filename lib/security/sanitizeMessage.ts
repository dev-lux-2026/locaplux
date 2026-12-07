import prisma from "@/lib/prisma";

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalise le texte pour déjouer les obfuscations visuelles :
 * - caractères invisibles (zero-width)
 * - emojis chiffres et chiffres cerclés
 * - caractères isolés espacés ("0 6 1 2 3 4" ou "m o n s i t e")
 */
function normalizeObfuscation(input: string): string {
  // 1. Supprimer les caractères invisibles (zero-width spaces, joiners, etc.)
  let text = input.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "");

  // 2. Remplacer les emojis chiffres (0️⃣..9️⃣) et keycaps
  text = text.replace(/([0-9])\uFE0F?\u20E3/g, "$1");

  // 3. Remplacer les chiffres cerclés Unicode (①..⑨, ⓪)
  const circledMap: Record<string, string> = {
    "⓪": "0",
    "①": "1",
    "②": "2",
    "③": "3",
    "④": "4",
    "⑤": "5",
    "⑥": "6",
    "⑦": "7",
    "⑧": "8",
    "⑨": "9",
  };
  text = text.replace(/[⓪①②③④⑤⑥⑦⑧⑨]/g, (ch) => circledMap[ch] || ch);

  // 4. Compresser les suites de caractères isolés séparés par espaces ou séparateurs courts
  // Ex: "0 6 1 2 3 4" -> "061234", "d u p o n t" -> "dupont", "g m a i l" -> "gmail"
  text = text.replace(
    /(?<![a-zA-Z0-9À-ÿ])([a-zA-Z0-9À-ÿ])(?:[\s._-]{1,2}([a-zA-Z0-9À-ÿ])){3,}(?![a-zA-Z0-9À-ÿ])/g,
    (match) => match.replace(/[\s._-]+/g, "")
  );

  return text;
}

/**
 * Convertit les substituts leetspeak courants pour tester les noms de partenaires/domaines
 */
function normalizeLeet(input: string): string {
  return input
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/4|@/g, "a")
    .replace(/5|\$/g, "s")
    .replace(/7/g, "t")
    .replace(/8/g, "b");
}

export async function sanitizeMessage(message: string): Promise<{
  clean: string;
  hadBlockedContent: boolean;
}> {
  const original = message;
  let clean = normalizeObfuscation(message);

  // Récupération dynamique des identifiants de tous les partenaires inscrits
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

  const tlds =
    "(?:com|fr|lu|be|ch|de|eu|net|org|io|co|info|biz|me|online|shop|store|site|website|app|xyz)";
  const mailProviders =
    "(?:gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|proton|protonmail|pm|gmx|laposte|orange|wanadoo|free|sfr|neuf|bbox|bouygues|voila|aol|zoho|yandex|mail|tutanota|pt|post|voo|skynet|proximus|telenet|bluewin|sunrise)";

  const patterns: RegExp[] = [
    // 1. E-mails classiques, obfusqués (at / arobase / dot / point) ou sans "@" ("bon hotmail.com", "bon hotmail com")
    /\b[\w.%+-]+\s*(?:@|\(at\)|\[at\]|\{at\}|\bat\b|\barobase\b)\s*[\w.-]+\s*(?:\.|\(dot\)|\[dot\]|\bdot\b|\bpoint\b)\s*[a-z]{2,}\b/gi,
    new RegExp(
      `\\b[\\w.%+-]+\\s+${mailProviders}(?:\\s*(?:\\.|dot|point|\\s+)\\s*${tlds})?\\b`,
      "gi"
    ),
    new RegExp(`\\b[\\w.%+-]+\\s+[\\w-]{2,}\\.${tlds}\\b`, "gi"),

    // 2. Téléphones numériques (classiques, internationaux +352/+33/+32, collés, fractionnés)
    /(?:\+|00)\s*\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{1,4}){2,5}/g,
    /\b0\d(?:[\s.,/-]?\d{2}){3,5}\b/g,
    /\b\d{6,15}\b/g,
    /(?:\b\d{1,4}\b(?:\s+(?:puis|apres|après|et|ensuite|suivi de|le|mon|numéro|numero|tel|téléphone|telephone)\s+|\s*[-.,;/]\s*)){2,}\b\d{1,4}\b/gi,

    // 3. Nombres écrits en toutes lettres (unités, dizaines, centaines, milliers)
    // Bloque aussi bien "zéro six douze..." que "trois cent vingt trois mille deux cent cinquante deux"
    /\b(?:(?:z[eé]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|vingts|trente|quarante|cinquante|soixante|septante|octante|huitante|nonante|cent|cents|mille|milles)(?:[-\s]+(?:et\s+)?)?){2,}\b/gi,

    // 4. Liens web, domaines nus, réseaux sociaux, messageries externes et handles @pseudo
    /https?:\/\/\S+/gi,
    /www\.\S+/gi,
    new RegExp(`\\b[a-zA-Z0-9-]{2,}\\.${tlds}(?:\\/\\S*)?\\b`, "gi"),
    /(^|\s)@[a-zA-Z0-9._-]{2,}/g,
    /\b(instagram|insta|ig|facebook|fb|whatsapp|whats\s*app|wa|tiktok|tik\s*tok|snapchat|snap|telegram|télégram|messenger|viber|signal|discord|skype|linkedin|google\s*maps|waze)\b/gi,
    /\b(bit\.ly|tinyurl\.com|t\.co|wa\.me|t\.me|linktr\.ee|goo\.gl)\/\S*/gi,

    // 5. Coordonnées bancaires, fiscales et registres légaux (IBAN, TVA, RCS, SIRET)
    /\b[A-Z]{2}\d{2}[A-Z0-9]{8,30}\b/gi,
    /\b(iban|bic|swift|tva|vat|rcs|siret|siren|matricule)\s*:?\s*[A-Z0-9.-]{4,24}\b/gi,

    // 6. Adresses postales et codes postaux (Luxembourg L-xxxx, France/Belgique/Allemagne 4-5 chiffres)
    /\b\d{0,4}\s*(?:rue|avenue|av\.|boulevard|bd\.|impasse|chemin|route|allée|allee|place|cours|quai|passage|zone\s+industrielle|zi|za|parc\s+d['’]activit[eé]s?)\b[^\n.?!]*/gi,
    /\b(?:L-\d{4}|\d{4,5})\b/gi,

    // 7. Formes juridiques et auto-identification d'enseigne / magasin / identité
    /\b(sarl|s\.a\.r\.l|sàrl|sa|s\.a|gmbh|sprl|srl|sas|sasu|eurl|ltd|inc|llc)\b/gi,
    /\b(mon\s+magasin|ma\s+boutique|notre\s+magasin|notre\s+boutique|notre\s+enseigne|mon\s+enseigne|ma\s+soci[eé]t[eé]|notre\s+soci[eé]t[eé]|mon\s+entreprise|notre\s+entreprise|je\s+m['’]appelle|nous\s+sommes|chez\s+nous\s+c['’]est)\s+(?:est|s['’]appelle|:)?\s*[^\n.?!]*/gi,

    // 8. Images encodées en base64
    /data:image\/[a-zA-Z]+;base64,[A-Za-z0-9+/=]+/gi,
  ];

  for (const pattern of patterns) {
    clean = clean.replace(pattern, "[contenu masqué]");
  }

  // 9. Filtrage dynamique des noms, sociétés et identifiants des partenaires
  const forbiddenTerms = new Set<string>();
  const genericWords = new Set([
    "shop",
    "store",
    "boutique",
    "magasin",
    "maison",
    "atelier",
    "studio",
    "group",
    "groupe",
    "services",
    "service",
    "auto",
    "luxembourg",
    "france",
    "belgique",
    "paris",
    "plus",
    "pro",
    "vente",
    "location",
    "locaplux",
  ]);

  for (const p of partners) {
    const rawValues = [
      p.name,
      p.publicName,
      p.company,
      p.firstName,
      p.lastName,
      p.email ? p.email.split("@")[0] : null,
    ];

    for (const val of rawValues) {
      if (!val) continue;
      const trimmed = val.trim();
      if (trimmed.length >= 2) {
        forbiddenTerms.add(trimmed);
      }
      for (const part of trimmed.split(/[\s._-]+/)) {
        const cleanPart = part.trim();
        if (
          cleanPart.length >= 4 &&
          !genericWords.has(cleanPart.toLowerCase())
        ) {
          forbiddenTerms.add(cleanPart);
        }
      }
    }
  }

  const sortedTerms = Array.from(forbiddenTerms).sort(
    (a, b) => b.length - a.length
  );

  for (const term of sortedTerms) {
    const exactRegex = new RegExp(`\\b${escapeRegex(term)}\\b`, "gi");
    clean = clean.replace(exactRegex, "[contenu masqué]");
  }

  // 10. Passe anti-leetspeak sur les mots individuels (ex: "h0tma1l", "wh4tsapp", ou nom de société en chiffres)
  const leetForbidden = new Set<string>([
    "gmail",
    "hotmail",
    "outlook",
    "yahoo",
    "icloud",
    "whatsapp",
    "telegram",
    "instagram",
    "facebook",
    "snapchat",
    "tiktok",
    ...sortedTerms
      .filter((t) => t.length >= 5)
      .map((t) => normalizeLeet(t)),
  ]);

  clean = clean.replace(/\b[a-zA-Z0-9À-ÿ@!$]{4,}\b/g, (word) => {
    const normalized = normalizeLeet(word);
    if (leetForbidden.has(normalized)) {
      return "[contenu masqué]";
    }
    return word;
  });

  // 11. Nettoyage des répétitions consécutives de "[contenu masqué]"
  clean = clean.replace(
    /(?:\[contenu masqué\](?:\s*[,;/.-]?\s*)){2,}/g,
    "[contenu masqué] "
  ).trim();

  return {
    clean,
    hadBlockedContent: clean !== original,
  };
}