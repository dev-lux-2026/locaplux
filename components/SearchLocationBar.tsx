"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  clearVisitorLocation,
  getVisitorLocation,
  setVisitorLocation,
  VISITOR_LOCATION_EVENT,
  DEFAULT_PICKUP_RADIUS_KM,
  syncAccountLocationToVisitorZone,
  clearAccountLocationIfSourceAccount,
  type VisitorLocationZone,
} from "@/lib/visitorLocation";

const COUNTRY_PRESETS: Array<{
  value: string;
  label: string;
  lat: number;
  lng: number;
}> = [
  { value: "", label: "Pas de localisation (tout voir)", lat: 0, lng: 0 },
  { value: "Luxembourg", label: "Luxembourg (LU)", lat: 49.6116, lng: 6.1319 },
  { value: "Belgium", label: "Belgique (BE)", lat: 50.6326, lng: 5.5797 },
  { value: "France", label: "France (FR)", lat: 49.1193, lng: 6.1757 },
  { value: "Germany", label: "Allemagne (DE)", lat: 49.2401, lng: 6.9969 },
];

function formatZoneLabel(zone: VisitorLocationZone | null): string | null {
  if (!zone) return null;
  const parts = [zone.postal, zone.city, zone.country].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export default function SearchLocationBar({
  locale,
  placeholder = "Rechercher une pièce, une marque, un modèle d'expo...",
  submitLabel = "Rechercher",
}: {
  locale: string;
  placeholder?: string;
  submitLabel?: string;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<VisitorLocationZone | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [country, setCountry] = useState("");
  const [postal, setPostal] = useState("");
  const [city, setCity] = useState("");
  const [radiusKm, setRadiusKm] = useState<number | null>(null);

  const { data: session, status: sessionStatus } = useSession();
  const [cityTouchedManually, setCityTouchedManually] = useState(false);
  const [showCityInput, setShowCityInput] = useState(false);
  const [postalSuggestions, setPostalSuggestions] = useState<Array<{ postal: string; city: string; country: string; lat?: number; lng?: number }>>([]);
  const [loadingPostal, setLoadingPostal] = useState(false);
  const [postalLookupFailed, setPostalLookupFailed] = useState(false);
  useEffect(() => {
    const sync = () => {
      const current = getVisitorLocation();
      setZone(current);
      if (current) {
        setCountry(current.country || "");
        setPostal(current.postal || "");
        setCity(current.city || "");
        setRadiusKm(
          typeof current.radiusKm === "number" && Number.isFinite(current.radiusKm) && current.radiusKm > 0
            ? current.radiusKm
            : null
        );
      }
    };
    sync();
    window.addEventListener(VISITOR_LOCATION_EVENT, sync);
    return () => window.removeEventListener(VISITOR_LOCATION_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  const handleApplyZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!country && !postal.trim() && !city.trim()) {
      clearVisitorLocation();
      setZone(null);
      setGeoNotice(null);
      setMenuOpen(false);
      return;
    }
    const preset = COUNTRY_PRESETS.find((c) => c.value === country && c.value !== "");
    const saved = setVisitorLocation({
      street: zone?.street || "",
      number: zone?.number || "",
      country,
      postal: postal.trim(),
      city: city.trim(),
      lat: preset?.lat,
      lng: preset?.lng,
      radiusKm: radiusKm ?? undefined,
    });
    setZone(saved);
    setGeoNotice(null);
    setMenuOpen(false);
  };

  const handleClearZone = () => {
    clearVisitorLocation();
    setZone(null);
    setCountry("");
    setPostal("");
    setCity(""); setCityTouchedManually(false); setPostalSuggestions([]); setPostalLookupFailed(false);
    setRadiusKm(null);
    setGeoNotice(null);
    setMenuOpen(false);
  };

  const handleGeoLocate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoNotice("Géolocalisation indisponible : saisissez votre zone.");
      return;
    }
    setLocating(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const saved = setVisitorLocation({
          street: zone?.street || "",
          number: zone?.number || "",
          country: country || "",
          postal: postal.trim(),
          city: city.trim() || "Position actuelle",
          lat: Number(latitude.toFixed(4)),
          lng: Number(longitude.toFixed(4)),
          radiusKm: radiusKm ?? undefined,
        });
        setZone(saved);
        setCity(saved?.city || "");
        setLocating(false);
        setMenuOpen(false);
      },
      () => {
        setLocating(false);
        setGeoNotice("Autorisation refusée : choisissez un pays ou code postal.");
      },
      { timeout: 7000 }
    );
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (zone?.country) params.set("country", zone.country);
    if (zone?.postal) params.set("postal", zone.postal);
    if (zone?.city) params.set("city", zone.city);
    if (typeof zone?.lat === "number") params.set("lat", String(zone.lat));
    if (typeof zone?.lng === "number") params.set("lng", String(zone.lng));
    if (typeof zone?.radiusKm === "number") {
      params.set("radius", String(zone.radiusKm));
    }
    const qs = params.toString();
    router.push(qs ? `/${locale}/search?${qs}` : `/${locale}/search`);
  };

  const zoneLabel = formatZoneLabel(zone);

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-4xl">
      <form
        onSubmit={handleSearch}
        className="flex flex-col sm:flex-row items-stretch sm:items-center rounded-2xl sm:rounded-full border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#141417] p-1.5 shadow-sm focus-within:border-neutral-400 dark:focus-within:border-white/30 transition"
      >
        {/* Bloc gauche : Zone / Localisation */}
        <div className="relative flex items-center justify-between sm:justify-start gap-2 rounded-xl sm:rounded-full bg-neutral-100/80 dark:bg-white/[0.06] px-3.5 py-2 sm:py-2.5 sm:min-w-[230px] sm:max-w-[280px]">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 text-left min-w-0 flex-1"
            aria-expanded={menuOpen}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                zoneLabel
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : "bg-amber-500"
              }`}
            />
            <span className="truncate text-xs font-medium text-neutral-900 dark:text-white">
              {zoneLabel ? zoneLabel : "Zone : non définie"}
            </span>
            <span className="text-[10px] text-neutral-500 shrink-0">▾</span>
          </button>

          <div className="relative group/zinfo inline-flex items-center shrink-0">
            <button
              type="button"
              aria-describedby="hero-zone-tooltip"
              aria-label="À quoi sert la zone de recherche ?"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-neutral-300 dark:border-white/20 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 cursor-help"
            >
              i
            </button>
            <div
              id="hero-zone-tooltip"
              role="tooltip"
              className="pointer-events-none opacity-0 translate-y-1 group-hover/zinfo:opacity-100 group-focus-within/zinfo:opacity-100 group-hover/zinfo:translate-y-0 transition-all duration-150 absolute left-0 top-full mt-3 z-50 w-80 rounded-2xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-neutral-900 p-3.5 text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-200 shadow-xl"
            >
              <p className="font-semibold text-neutral-900 dark:text-white mb-1">
                Évitez les mauvaises surprises sur le retrait et la livraison
              </p>
              <p className="mb-1.5">
                Sans zone, le catalogue n&apos;est pas trié par proximité : vous
                voyez l&apos;ensemble des pièces, mais vous risquez de découvrir
                trop tard qu&apos;un article n&apos;est pas livrable ou trop loin
                pour un retrait. Indiquer votre pays, code postal ou ville (ou
                utiliser « Me localiser ») vous évite d&apos;être bloqué ou
                frustré.
              </p>
              <p className="text-neutral-500 dark:text-neutral-400">
                Astuce : sur la page de recherche, cochez{" "}
                <strong className="text-neutral-700 dark:text-neutral-200">
                  « Disponibles dans ma zone »
                </strong>{" "}
                pour filtrer selon votre secteur, puis repérez les badges{" "}
                <strong className="text-neutral-700 dark:text-neutral-200">
                  « Retrait »
                </strong>{" "}
                (à emporter) et{" "}
                <strong className="text-neutral-700 dark:text-neutral-200">
                  « Livraison dispo »
                </strong>
                . Vous pouvez aussi tester un autre lieu de livraison, un pays
                frontalier (LU, BE, FR, DE) ou élargir votre recherche si vous
                êtes prêt à vous déplacer et que les kilomètres ne vous font pas
                peur — vous aurez ainsi accès à davantage d&apos;offres.
              </p>
            </div>
          </div>
        </div>

        {/* Séparateur vertical desktop */}
        <div className="hidden sm:block h-6 w-px bg-neutral-200 dark:bg-white/10 mx-2" />

        {/* Bloc droit : Champ de recherche raccourci */}
        <div className="flex flex-1 items-center gap-2 pl-2 sm:pl-1">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent px-2 py-2 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-black dark:bg-white text-white dark:text-black px-5 py-2.5 text-xs sm:text-sm font-semibold hover:opacity-90 transition"
          >
            {submitLabel}
          </button>
        </div>
      </form>

      {/* Sous-menu déroulant de zone */}
      {menuOpen && (
        <div className="absolute left-0 top-full mt-2 z-50 w-full max-w-md rounded-2xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#141417] p-4 shadow-2xl text-left">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                Lieu de recherche &amp; retrait
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {zoneLabel
                  ? `Actif : ${zoneLabel}`
                  : "Catalogue global non trié par zone"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeoLocate}
              disabled={locating}
              className="rounded-full border border-neutral-300 dark:border-white/15 px-3 py-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-white/10 transition disabled:opacity-50"
            >
              {locating ? "Localisation..." : "Me localiser"}
            </button>
          </div>

          <form onSubmit={handleApplyZone} className="space-y-2.5">
            <select
              value={country}
              onChange={(e) => {
              const next = e.target.value;
              setCountry(next);
              if (!next) {
                setPostal("");
                setCity(""); setCityTouchedManually(false); setPostalSuggestions([]); setPostalLookupFailed(false);
              }
            }}
              aria-label="Pays"
              className="w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#0B0B0C] px-3 py-2 text-xs text-neutral-900 dark:text-white"
            >
              {COUNTRY_PRESETS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={postal}
                disabled={!country}
                onChange={(e) => { setCityTouchedManually(false); setPostal(e.target.value); }}
                placeholder="Code postal (ex. 5318)"
                className="rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#0B0B0C] px-3 py-2 text-xs text-neutral-900 dark:text-white"
              />
              {showCityInput || postalSuggestions.length > 1 || postalLookupFailed || loadingPostal ? (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => { setCityTouchedManually(true); setCity(e.target.value); }}
                    placeholder={loadingPostal ? "Recherche de la ville..." : "Ville (ex. Contern)"}
                    disabled={loadingPostal}
                    className="w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#0B0B0C] px-3 py-2 text-xs text-neutral-900 dark:text-white"
                  />
                  {postalSuggestions.length > 1 && (
                    <div className="flex flex-wrap gap-1">
                      {postalSuggestions.map((s) => (
                        <button
                          key={`${s.postal}-${s.city}`}
                          type="button"
                          onClick={() => {
                            setCity(s.city);
                            setCityTouchedManually(true);
                          }}
                          className="rounded-full border border-neutral-200 dark:border-white/15 px-2 py-0.5 text-[10px] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10"
                        >
                          {s.city}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCityInput(true)}
                  className="rounded-xl border border-dashed border-neutral-300 dark:border-white/15 px-3 py-2 text-left text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5"
                >
                  {city ? `Ville : ${city} (modifier)` : "Préciser la ville"}
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label
                htmlFor="hero-zone-radius"
                className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300"
              >
                Rayon de retrait (à emporter)
              </label>
              <select
                id="hero-zone-radius"
                value={radiusKm ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || val === "0") {
                    setRadiusKm(null);
                  } else {
                    const num = Number(val);
                    setRadiusKm(Number.isFinite(num) && num > 0 ? num : null);
                  }
                }}
                className="rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-white"
              >
                <option value="">Sans limite</option>
                <option value={15}>15 km</option>
                <option value={30}>30 km</option>
                <option value={50}>50 km</option>
                <option value={100}>100 km</option>
              </select>
            </div>

            {geoNotice && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {geoNotice}
              </p>
            )}

            <div className="flex items-center justify-between pt-1">
              {zoneLabel ? (
                <button
                  type="button"
                  onClick={handleClearZone}
                  className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition"
                >
                  Effacer la zone
                </button>
              ) : (
                <span className="text-[11px] text-neutral-400">
                  Optionnel
                </span>
              )}
              <button
                type="submit"
                className="rounded-xl bg-[#1A3A5F] dark:bg-white text-white dark:text-black px-4 py-1.5 text-xs font-semibold hover:opacity-90 transition"
              >
                Appliquer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}