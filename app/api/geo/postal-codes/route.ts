import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export interface PostalCitySuggestion {
  postal: string;
  city: string;
  country: string;
  lat?: number;
  lng?: number;
}

const COUNTRY_TO_ISO2: Record<string, string> = {
  BE: "BE",
  BELGIUM: "BE",
  BELGIQUE: "BE",
  LU: "LU",
  LUXEMBOURG: "LU",
  FR: "FR",
  FRANCE: "FR",
  DE: "DE",
  GERMANY: "DE",
  ALLEMAGNE: "DE",
  NL: "NL",
  NETHERLANDS: "NL",
  "PAYS-BAS": "NL",
};

const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
const cache = new Map<string, { expiresAt: number; cities: PostalCitySuggestion[] }>();

function normalizeCountry(raw: string | null): string {
  if (!raw) return "";
  const cleaned = raw.trim().toUpperCase();
  if (COUNTRY_TO_ISO2[cleaned]) return COUNTRY_TO_ISO2[cleaned];
  const match = cleaned.match(/\(([A-Z]{2})\)/);
  if (match && COUNTRY_TO_ISO2[match[1]]) return match[1];
  return cleaned.length === 2 ? cleaned : "";
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const country = normalizeCountry(searchParams.get("country"));
  const postal = (searchParams.get("postal") || "").trim().replace(/\s+/g, "");

  if (!country || postal.length < 3) {
    return NextResponse.json({ cities: [] });
  }

  const cacheKey = `${country}:${postal.toUpperCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ cities: cached.cities });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://api.zippopotam.us/${country.toLowerCase()}/${encodeURIComponent(postal)}`,
      { signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json({ cities: [] });
    }

    const data = (await res.json()) as {
      places?: Array<{
        "place name"?: string;
        latitude?: string;
        longitude?: string;
      }>;
    };

    const seen = new Set<string>();
    const cities: PostalCitySuggestion[] = [];

    for (const place of data.places || []) {
      const name = (place["place name"] || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const lat = Number(place.latitude);
      const lng = Number(place.longitude);
      cities.push({
        postal,
        city: name,
        country,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
      });
    }

    cache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      cities,
    });

    return NextResponse.json({ cities });
  } catch {
    return NextResponse.json({ cities: [] });
  }
}