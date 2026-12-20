// lib/autoCategory.ts — VERSION FINALE AVEC SOURCE + CONFIANCE + FILTRAGE OUTDOOR + CONSOLIDATION

import OpenAI from "openai";
import * as categories from "./categories";

export interface CategoryMatch {
  category: string;
  parent: string;
  root: string;
  source: "text" | "text-embedding" | "image" | "fallback";
  confidence: number;
}

// ---------------------------------------------------------
// 1) NORMALISATION
// ---------------------------------------------------------
export function normalize(str: string | null | undefined): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------
// 2) CHARGEMENT STATIQUE DE TOUTES LES CATÉGORIES
// ---------------------------------------------------------
function buildCategoryMap() {
  const map: Record<string, { category: string; parent: string; root: string }> = {};

  for (const moduleName of Object.keys(categories)) {
    const mod: any = (categories as any)[moduleName];
    const data = mod.default || mod;

    for (const [keyword, info] of Object.entries(data)) {
      const key = normalize(keyword);
      if (!key) continue;
      map[key] = info as any;
    }
  }

  return map;
}

const CATEGORY_MAP = buildCategoryMap();
const CATEGORY_KEYS = Object.keys(CATEGORY_MAP);

// Ensemble des racines/parents connus pour consolider sans inventer
const KNOWN_ROOTS = new Set(
  Object.values(CATEGORY_MAP)
    .flatMap((v) => [v?.root, v?.parent])
    .filter(Boolean)
    .map((v) => normalize(String(v)))
);

// ---------------------------------------------------------
// 3) IA TEXTE (fallback local + embeddings OpenAI avec cache)
// ---------------------------------------------------------
const openai =
  process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    : null;

type EmbeddingVector = number[];
let cachedKeyVectors: EmbeddingVector[] | null = null;

function cosine(a: EmbeddingVector, b: EmbeddingVector): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

async function embed(texts: string[]): Promise<EmbeddingVector[]> {
  if (!openai) return texts.map(() => []);
  const res = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts,
  });
  return res.data.map((d) => d.embedding as EmbeddingVector);
}

async function getKeyVectors(): Promise<EmbeddingVector[]> {
  if (cachedKeyVectors) return cachedKeyVectors;
  cachedKeyVectors = await embed(CATEGORY_KEYS);
  return cachedKeyVectors;
}

// ---------------------------------------------------------
// 4) DÉTECTION TEXTE
// ---------------------------------------------------------
export async function inferCategoryFromText(text: string): Promise<CategoryMatch | null> {
  const norm = normalize(text);
  if (!norm) return null;

  let bestScore = 0;
  let bestMatch: any = null;

  for (const [keyword, info] of Object.entries(CATEGORY_MAP)) {
    if (norm.includes(keyword)) {
      const score = keyword.length;
      if (score > bestScore) {
        bestScore = score;
        bestMatch = info;
      }
    }
  }

  if (bestMatch) {
    return {
      ...bestMatch,
      source: "text",
      confidence: 70,
    };
  }

  // Embeddings fallback (avec cache des clés)
  if (openai && CATEGORY_KEYS.length > 0) {
    const [productVec] = await embed([norm]);
    const keyVecs = await getKeyVectors();

    let best = { score: 0, key: null as string | null };
    CATEGORY_KEYS.forEach((k, i) => {
      const keyVec = keyVecs[i];
      if (!keyVec || keyVec.length === 0) return;
      const score = cosine(productVec, keyVec);
      if (score > best.score) best = { score, key: k };
    });

    if (best.key) {
      return {
        ...CATEGORY_MAP[best.key],
        source: "text-embedding",
        confidence: Math.round(best.score * 100),
      };
    }
  }

  return null;
}

// ---------------------------------------------------------
// 5) DÉTECTION IMAGE (AVEC FILTRAGE OUTDOOR)
// ---------------------------------------------------------
const BAD_OUTDOOR_TAGS = [
  "outdoor",
  "garden",
  "patio",
  "backyard",
  "outside",
  "exterior",
  "yard",
];

export async function inferCategoryFromImageTags(
  tags: string[]
): Promise<CategoryMatch | null> {
  if (!tags || tags.length === 0) return null;

  const normTags = tags.map(normalize);

  // 🔥 Si Cloudinary renvoie un tag outdoor → on ignore l’image
  if (normTags.some((t) => BAD_OUTDOOR_TAGS.includes(t))) {
    return null;
  }

  let bestScore = 0;
  let bestMatch: any = null;

  for (const [keyword, info] of Object.entries(CATEGORY_MAP)) {
    for (const tag of normTags) {
      if (tag.includes(keyword) || keyword.includes(tag)) {
        const score = keyword.length;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = info;
        }
      }
    }
  }

  if (bestMatch) {
    return {
      ...bestMatch,
      source: "image",
      confidence: 85,
    };
  }

  return null;
}

// ---------------------------------------------------------
// 6) FALLBACK INTELLIGENT
// ---------------------------------------------------------
function fallbackCategory(tags: string[]): CategoryMatch | null {
  if (!tags || tags.length === 0) return null;

  const t = tags.join(" ").toLowerCase();

  if (
    t.includes("bed") ||
    t.includes("mattress") ||
    t.includes("boxspring") ||
    t.includes("bedroom") ||
    t.includes("bedding")
  ) {
    return {
      category: "Literie",
      parent: "Maison",
      root: "Maison",
      source: "fallback",
      confidence: 40,
    };
  }

  if (
    t.includes("toaster") ||
    t.includes("blender") ||
    t.includes("mixer") ||
    t.includes("kitchen machine")
  ) {
    return {
      category: "Électroménager",
      parent: "Maison",
      root: "Maison",
      source: "fallback",
      confidence: 40,
    };
  }

  if (
    t.includes("kitchen") ||
    t.includes("pan") ||
    t.includes("pot") ||
    t.includes("plate") ||
    t.includes("cook")
  ) {
    return {
      category: "Maison",
      parent: "Cuisine",
      root: "Maison",
      source: "fallback",
      confidence: 40,
    };
  }

  if (
    t.includes("furniture") ||
    t.includes("wood") ||
    t.includes("table") ||
    t.includes("chair") ||
    t.includes("sofa")
  ) {
    return {
      category: "Meubles",
      parent: "Maison",
      root: "Maison",
      source: "fallback",
      confidence: 40,
    };
  }

  return null;
}

// ---------------------------------------------------------
// 6b) CONSOLIDATION DOUCE (évite l'explosion de micro-catégories)
// ---------------------------------------------------------
export function consolidateCategory(match: CategoryMatch): CategoryMatch {
  const root = match.root || match.parent || match.category;
  const parent = match.parent || root;
  const catNorm = normalize(match.category);

  // Si confiance faible ou fallback, on ramène vers parent/root
  if (match.source === "fallback" || match.confidence < 75) {
    const target = KNOWN_ROOTS.has(normalize(parent)) ? parent : root;
    return {
      ...match,
      category: target,
      parent,
      root,
    };
  }

  // Si la catégorie n'est pas déjà une racine/parent connue, on garde la structure intacte
  // mais on s'assure que parent/root sont cohérents
  if (!catNorm) {
    return { ...match, category: root, parent, root };
  }

  return { ...match, parent, root };
}

// ---------------------------------------------------------
// 7) FUSION TEXTE + IMAGE + FALLBACK
// ---------------------------------------------------------
export async function inferCategoryUnified({
  name,
  description,
  imageTags,
}: {
  name: string;
  description: string;
  imageTags: string[];
}): Promise<CategoryMatch | null> {
  const text = `${name} ${description}`.trim();

  const textResult = await inferCategoryFromText(text);
  const imageResult = await inferCategoryFromImageTags(imageTags);

  // 1) Image → priorité si fiable
  if (imageResult) return consolidateCategory(imageResult);

  // 2) Texte
  if (textResult) return consolidateCategory(textResult);

  // 3) Fallback
  const fallback = fallbackCategory(imageTags);
  if (fallback) return consolidateCategory(fallback);

  // 4) Rien trouvé
  return null;
}