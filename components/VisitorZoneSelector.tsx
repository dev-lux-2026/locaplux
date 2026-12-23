"use client";

import { useEffect, useState } from "react";
import {
  clearVisitorLocation,
  getVisitorLocation,
  setVisitorLocation,
  VISITOR_LOCATION_EVENT,
  type VisitorLocationZone,
} from "@/lib/visitorLocation";

const COUNTRY_PRESETS: Array<{
  value: string;
  label: string;
  lat: number;
  lng: number;
}> = [
  { value: "Luxembourg", label: "Luxembourg (LU)", lat: 49.6116, lng: 6.1319 },
  { value: "Belgium", label: "Belgique (BE)", lat: 50.6326, lng: 5.5797 },
  { value: "France", label: "France (FR)", lat: 49.1193, lng: 6.1757 },
  { value: "Germany", label: "Allemagne (DE)", lat: 49.2401, lng: 6.9969 },
];

function formatZoneSummary(zone: VisitorLocationZone | null): string | null {
  if (!zone) return null;
  const parts = [zone.postal, zone.city, zone.country].filter(Boolean);
  return parts.length > 0 ? parts.join(" • ") : null;
}

export default function VisitorZoneSelector({
  compact = false,
  autoOpenWhenEmpty = false,
}: {
  compact?: boolean;
  autoOpenWhenEmpty?: boolean;
}) {
  const [zone, setZone] = useState<VisitorLocationZone | null>(null);
  const [open, setOpen] = useState(false);

  const [country, setCountry] = useState("Luxembourg");
  const [postal, setPostal] = useState("");
  const [city, setCity] = useState("");

  useEffect(() => {
    const sync = () => {
      const current = getVisitorLocation();
      setZone(current);
      if (current) {
        setCountry(current.country || "Luxembourg");
        setPostal(current.postal || "");
        setCity(current.city || "");
      } else if (autoOpenWhenEmpty) {
        setOpen(true);
      }
    };

    sync();
    window.addEventListener(VISITOR_LOCATION_EVENT, sync);
    return () => window.removeEventListener(VISITOR_LOCATION_EVENT, sync);
  }, [autoOpenWhenEmpty]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const preset = COUNTRY_PRESETS.find((c) => c.value === country);
    const saved = setVisitorLocation({
      street: zone?.street || "",
      number: zone?.number || "",
      country,
      postal: postal.trim(),
      city: city.trim(),
      lat: typeof zone?.lat === "number" ? zone.lat : preset?.lat,
      lng: typeof zone?.lng === "number" ? zone.lng : preset?.lng,
    });
    setZone(saved);
    setOpen(false);
  };

  const handleClear = () => {
    clearVisitorLocation();
    setZone(null);
    setPostal("");
    setCity("");
    setOpen(false);
  };

  const summary = formatZoneSummary(zone);

  return (
    <div className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/80 dark:bg-white/[0.03] px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-neutral-600 dark:text-neutral-300">
          {summary ? (
            <>
              <span>Zone active :</span>
              <strong className="text-neutral-900 dark:text-white">{summary}</strong>
            </>
          ) : (
            <>
              <span>Catalogue non trié par zone —</span>
              <strong className="text-neutral-900 dark:text-white">
                renseignez votre zone pour la proximité
              </strong>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {summary && (
            <button
              type="button"
              onClick={handleClear}
              className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition"
            >
              Réinitialiser
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="font-semibold text-[#1A3A5F] dark:text-[#D4AF37] hover:underline"
          >
            {open ? "Fermer" : summary ? "Modifier ma zone" : "Définir ma zone"}
          </button>
        </div>
      </div>

      {open && (
        <form
          onSubmit={handleSave}
          className={`mt-3 grid grid-cols-1 ${
            compact ? "sm:grid-cols-4" : "sm:grid-cols-4"
          } gap-2 border-t border-neutral-200/70 dark:border-white/10 pt-3`}
        >
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            aria-label="Pays"
            className="rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141417] px-3 py-2 text-xs text-neutral-900 dark:text-white"
          >
            {COUNTRY_PRESETS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={postal}
            onChange={(e) => setPostal(e.target.value)}
            placeholder="Code postal (ex. 4000)"
            className="rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141417] px-3 py-2 text-xs text-neutral-900 dark:text-white"
          />

          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Ville (ex. Liège, Contern)"
            className="rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141417] px-3 py-2 text-xs text-neutral-900 dark:text-white"
          />

          <button
            type="submit"
            className="rounded-xl bg-black dark:bg-white text-white dark:text-black px-4 py-2 text-xs font-semibold hover:opacity-90 transition"
          >
            Appliquer
          </button>
        </form>
      )}
    </div>
  );
}