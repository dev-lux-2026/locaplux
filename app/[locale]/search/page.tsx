"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  DEFAULT_PICKUP_RADIUS_KM,
  getVisitorLocation,
  VISITOR_LOCATION_EVENT,
  type VisitorLocationZone,
} from "@/lib/visitorLocation";

type Category = {
  id: string;
  name: string;
  image?: string | null;
};

type SearchResultItem = {
  id: string;
  name: string;
  description?: string | null;
  prix_locaplux?: number | null;
  prix_normal?: number | null;
  condition?: string | null;
  stock?: number | null;
  createdAt?: string | null;
  images?: string[] | null;
  imageUrl?: string | null;
  image?: string | null;
  isBoosted?: boolean;
  category?: {
    id: string;
    name: string;
  } | null;
  fulfillment?: {
    deliveryEnabled?: boolean;
    pickupEnabled?: boolean;
    canDeliverToZone?: boolean;
    deliveryCountries?: string[];
    originCity?: string | null;
    originCountry?: string | null;
    distanceKm?: number | null;
  } | null;
};

type SortMode = "relevance" | "distance_asc" | "price_asc" | "price_desc" | "newest";

function getResultImage(item: SearchResultItem): string {
  if (Array.isArray(item.images) && typeof item.images[0] === "string" && item.images[0].trim()) {
    return item.images[0];
  }
  if (typeof item.imageUrl === "string" && item.imageUrl.trim()) {
    return item.imageUrl;
  }
  if (typeof item.image === "string" && item.image.trim()) {
    return item.image;
  }
  return "/placeholder.jpg";
}

function SearchContent() {
  const { locale } = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const queryParam = searchParams.get("q") || "";
  const categoryParam = searchParams.get("category") || "";
  const onlyFulfillableParam = searchParams.get("onlyFulfillable") === "1";
  const countryParam = searchParams.get("country") || "";
  const postalParam = searchParams.get("postal") || "";
  const cityParam = searchParams.get("city") || "";
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const radiusParam = searchParams.get("radius");

  const [query, setQuery] = useState(queryParam);
  const [selectedCategory, setSelectedCategory] = useState(categoryParam);
  const [onlyFulfillable, setOnlyFulfillable] = useState(onlyFulfillableParam);
  const [sortMode, setSortMode] = useState<SortMode>("relevance");
  const [userPickedSort, setUserPickedSort] = useState(false);
  const [showNoZoneHint, setShowNoZoneHint] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allResults, setAllResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeZone, setActiveZone] = useState<VisitorLocationZone | null>(null);

  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await fetch(`/api/categories/list`, { cache: "no-store" });
        const data = await res.json();
        setCategories(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Erreur chargement catégories :", err);
      }
    }
    loadCategories();
  }, []);

  useEffect(() => {
    setQuery(queryParam);
    setSelectedCategory(categoryParam);
    setOnlyFulfillable(onlyFulfillableParam);
  }, [queryParam, categoryParam, onlyFulfillableParam]);

  // Recherche réactive (debounce léger pour éviter les appels inutiles à chaque frappe)
  useEffect(() => {
    const trimmed = query.trim();
    const timer = setTimeout(() => {
      executeSearch(trimmed, selectedCategory, onlyFulfillable);
    }, 240);

    return () => clearTimeout(timer);
  }, [query, selectedCategory, onlyFulfillable]);

  const effectiveZone = useMemo<VisitorLocationZone | null>(() => {
    const stored = getVisitorLocation();
    const parsedLat = latParam !== null ? Number(latParam) : undefined;
    const parsedLng = lngParam !== null ? Number(lngParam) : undefined;
    const parsedRadius = radiusParam !== null ? Number(radiusParam) : undefined;

    const hasUrlZone = Boolean(
      countryParam ||
        postalParam ||
        cityParam ||
        (typeof parsedLat === "number" && Number.isFinite(parsedLat)) ||
        (typeof parsedLng === "number" && Number.isFinite(parsedLng))
    );

    if (!hasUrlZone && !stored) return activeZone;

    return {
      street: stored?.street || "",
      number: stored?.number || "",
      country: countryParam || stored?.country || "",
      postal: postalParam || stored?.postal || "",
      city: cityParam || stored?.city || "",
      lat:
        typeof parsedLat === "number" && Number.isFinite(parsedLat)
          ? parsedLat
          : stored?.lat,
      lng:
        typeof parsedLng === "number" && Number.isFinite(parsedLng)
          ? parsedLng
          : stored?.lng,
      radiusKm:
        typeof parsedRadius === "number" && Number.isFinite(parsedRadius) && parsedRadius > 0
          ? Math.round(parsedRadius)
          : typeof stored?.radiusKm === "number" && Number.isFinite(stored.radiusKm) && stored.radiusKm > 0
            ? stored.radiusKm
            : undefined,
    };
  }, [
    activeZone,
    countryParam,
    postalParam,
    cityParam,
    latParam,
    lngParam,
    radiusParam,
  ]);
    const hasActiveZone = Boolean(
    effectiveZone?.country ||
      effectiveZone?.postal ||
      effectiveZone?.city ||
      (typeof effectiveZone?.lat === "number" && typeof effectiveZone?.lng === "number")
  );

useEffect(() => {
    if (userPickedSort) return;
    const hasCoords =
      typeof effectiveZone?.lat === "number" && typeof effectiveZone?.lng === "number";
    if (hasCoords && sortMode === "relevance") {
      setSortMode("distance_asc");
    }
  }, [effectiveZone, sortMode, userPickedSort]);

  useEffect(() => {
    const syncZone = () => {
      setActiveZone(getVisitorLocation());
    };
    syncZone();
    window.addEventListener(VISITOR_LOCATION_EVENT, syncZone);
    return () => window.removeEventListener(VISITOR_LOCATION_EVENT, syncZone);
  }, []);

  async function executeSearch(
    searchQuery: string,
    catId: string,
    fulfillableOnly: boolean
  ) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.length >= 2) params.set("query", searchQuery);
      // Si un mot-clé est saisi, on charge tous les résultats correspondants pour calculer
      // les facettes par catégorie et permettre un filtrage instantané sans cul-de-sac
      if (searchQuery.length < 2 && catId) params.set("category", catId);
      if (fulfillableOnly) params.set("onlyFulfillable", "1");
      const loc = effectiveZone ?? getVisitorLocation();
      if (loc?.country) params.set("country", loc.country);
      if (loc?.postal) params.set("postal", loc.postal);
      if (loc?.city) params.set("city", loc.city);
      if (typeof loc?.lat === "number") params.set("lat", String(loc.lat));
      if (typeof loc?.lng === "number") params.set("lng", String(loc.lng));
      if (typeof loc?.radiusKm === "number") params.set("radius", String(loc.radiusKm));

      const url = params.toString() ? `/api/search?${params.toString()}` : `/api/search`;
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      setAllResults(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Erreur recherche :", err);
      setAllResults([]);
    } finally {
      setLoading(false);
    }
  }

  function syncUrl(
    nextQuery: string,
    nextCategory: string,
    nextOnlyFulfillable: boolean
  ) {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextCategory) params.set("category", nextCategory);
    if (nextOnlyFulfillable) params.set("onlyFulfillable", "1");
    const qs = params.toString();
    router.replace(qs ? `/${locale}/search?${qs}` : `/${locale}/search`);
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = query.trim();
    syncUrl(trimmed, selectedCategory, onlyFulfillable);
    executeSearch(trimmed, selectedCategory, onlyFulfillable);
  }

  function handleSelectCategory(catId: string) {
    setSelectedCategory(catId);
    syncUrl(query, catId, onlyFulfillable);
  }

  function handleToggleFulfillable(checked: boolean) {
    if (checked && !hasActiveZone) {
      setShowNoZoneHint(true);
      setOnlyFulfillable(false);
      syncUrl(query, selectedCategory, false);
      return;
    }
    setShowNoZoneHint(false);
    setOnlyFulfillable(checked);
    syncUrl(query, selectedCategory, checked);
  }

  function handleClearAll() {
    setQuery("");
    setSelectedCategory("");
    setOnlyFulfillable(false);
    setSortMode("relevance");
    router.replace(`/${locale}/search`);
  }

  const hasKeyword = query.trim().length >= 2;

  const categoryFacets = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const item of allResults) {
      if (item.category?.id && item.category?.name) {
        const existing = counts.get(item.category.id);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(item.category.id, {
            id: item.category.id,
            name: item.category.name,
            count: 1,
          });
        }
      }
    }
    return Array.from(counts.values());
  }, [allResults]);

  const activeRadiusKm =
    typeof effectiveZone?.radiusKm === "number" && effectiveZone.radiusKm > 0
      ? effectiveZone.radiusKm
      : null;

  const filteredAndSortedResults = useMemo(() => {
    let base =
      hasKeyword && selectedCategory
        ? allResults.filter((item) => item.category?.id === selectedCategory)
        : allResults;

    if (onlyFulfillable) {
      base = base.filter((item) => {
        const f = item.fulfillment;
        if (!f) return false;
        const canDeliver = Boolean(f.canDeliverToZone);
        const dist = typeof f.distanceKm === "number" ? f.distanceKm : null;
        const pickupOk =
          Boolean(f.pickupEnabled) &&
          (activeRadiusKm === null || activeRadiusKm === 0 || (dist !== null && dist <= activeRadiusKm));
        return canDeliver || pickupOk;
      });
    }

    const list = [...base];
    if (sortMode === "distance_asc") {
      list.sort((a, b) => {
        const da = typeof a.fulfillment?.distanceKm === "number" ? a.fulfillment.distanceKm : Number.POSITIVE_INFINITY;
        const db = typeof b.fulfillment?.distanceKm === "number" ? b.fulfillment.distanceKm : Number.POSITIVE_INFINITY;
        return da - db;
      });
    } else if (sortMode === "price_asc") {
      list.sort((a, b) => Number(a.prix_locaplux ?? 0) - Number(b.prix_locaplux ?? 0));
    } else if (sortMode === "price_desc") {
      list.sort((a, b) => Number(b.prix_locaplux ?? 0) - Number(a.prix_locaplux ?? 0));
    } else if (sortMode === "newest") {
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    }
    return list;
  }, [allResults, hasKeyword, selectedCategory, onlyFulfillable, activeRadiusKm, sortMode]);

  const selectedCategoryName =
    categoryFacets.find((c) => c.id === selectedCategory)?.name ||
    categories.find((c) => c.id === selectedCategory)?.name ||
    "";

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-8">
      {/* EN-TÊTE + BARRE DE RECHERCHE */}
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500 dark:text-gray-400">
            Catalogue Locaplux
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mt-1">
            Rechercher ou explorer par catégorie
          </h1>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              id="search-q"
              type="text"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                syncUrl(next, selectedCategory, onlyFulfillable);
              }}
              placeholder="Un produit, une marque, une matière... (ex. chaise, table, luminaire)"
              className="w-full border rounded-2xl pl-4 pr-10 py-3.5 bg-white dark:bg-[#161619] border-gray-300 dark:border-white/15 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => {
                  setQuery("");
                  syncUrl("", selectedCategory, onlyFulfillable);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-200 dark:bg-white/15 text-gray-700 dark:text-gray-200 text-xs flex items-center justify-center hover:opacity-80"
              >
                ×
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-7 py-3.5 bg-black text-white dark:bg-white dark:text-black font-semibold rounded-2xl text-sm transition hover:opacity-90 shrink-0 shadow-sm"
          >
            {loading ? "Recherche..." : "Rechercher"}
          </button>
        </form>
      </div>

      {/* EXPLORATION PAR CATÉGORIE (TOUJOURS ACCESSIBLE) */}
      {categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Explorer par catégorie
            </h2>
            {(selectedCategory || hasKeyword || onlyFulfillable) && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Tout afficher
              </button>
            )}
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => handleSelectCategory("")}
              className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold border transition ${
                selectedCategory === ""
                  ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-sm"
                  : "bg-white dark:bg-[#161619] text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5"
              }`}
            >
              Toutes les catégories
            </button>

            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(active ? "" : cat.id)}
                  className={`shrink-0 flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                    active
                      ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-sm"
                      : "bg-white dark:bg-[#161619] text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5"
                  }`}
                >
                  <img
                    src={cat.image || "/placeholder.jpg"}
                    alt={cat.name}
                    className="w-6 h-6 rounded-full object-contain bg-gray-100"
                  />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* FACETTES DYNAMIQUES QUAND UN MOT-CLÉ EST SAISI */}
      {hasKeyword && categoryFacets.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-gray-500 dark:text-gray-400 mr-1">
            Affiner dans :
          </span>
          <button
            type="button"
            onClick={() => handleSelectCategory("")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
              selectedCategory === ""
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300 border-transparent"
            }`}
          >
            Toutes ({allResults.length})
          </button>
          {categoryFacets.map((facet) => {
            const active = selectedCategory === facet.id;
            return (
              <button
                key={facet.id}
                type="button"
                onClick={() => handleSelectCategory(active ? "" : facet.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300 border-transparent"
                }`}
              >
                {facet.name} ({facet.count})
              </button>
            );
          })}
        </div>
      )}

      {/* EN-TÊTE DES RÉSULTATS + FILTRE ZONE + TRI */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {hasKeyword
                ? `Résultats pour « ${query.trim()} »`
                : selectedCategoryName
                  ? `Catégorie : ${selectedCategoryName}`
                  : "Découvrir les produits disponibles"}
              {!loading && (
                <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                  ({filteredAndSortedResults.length})
                </span>
              )}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="only-fulfillable-toggle"
              className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none px-3 py-2 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#161619] hover:bg-gray-50 dark:hover:bg-white/5 transition"
            >
              <input
                id="only-fulfillable-toggle"
                type="checkbox"
                checked={onlyFulfillable}
                onChange={(e) => handleToggleFulfillable(e.target.checked)}
                className="rounded border-gray-300 text-black focus:ring-black dark:border-white/25 dark:bg-[#222226]"
              />
              <span>Disponibles dans ma zone</span>
            </label>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs text-gray-500 dark:text-gray-400">
                Trier par :
              </label>
              <select
                id="sort-select"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="text-xs rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#161619] px-3 py-2 text-gray-800 dark:text-gray-200"
              >
                <option value="relevance">Pertinence</option>
                  <option value="distance_asc">Plus proches (retrait)</option>
                <option value="price_asc">Prix croissant</option>
                <option value="price_desc">Prix décroissant</option>
                <option value="newest">Plus récents</option>
              </select>
            </div>
          </div>
        </div>

        {/* CHARGEMENT SQUELETTE */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-gray-100 dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        )}

        {/* REPLI SANS CUL-DE-SAC SI MOT-CLÉ TROUVÉ DANS UNE AUTRE CATÉGORIE */}
        {!loading && hasKeyword && filteredAndSortedResults.length === 0 && allResults.length > 0 && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-gray-800 dark:text-gray-200">
              Aucun résultat pour <strong>{query.trim()}</strong> dans{" "}
              <strong>{selectedCategoryName || "cette catégorie"}</strong>, mais{" "}
              <strong>{allResults.length}</strong> article(s) correspondent dans d&apos;autres catégories.
            </p>
            <button
              type="button"
              onClick={() => handleSelectCategory("")}
              className="px-4 py-2.5 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90 transition shrink-0"
            >
              Voir les {allResults.length} résultat(s)
            </button>
          </div>
        )}

        {/* AUCUN RÉSULTAT */}
        {!loading && allResults.length === 0 && (
          <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#161619] p-8 text-center space-y-3">
            <p className="text-base font-medium text-gray-900 dark:text-white">
              {onlyFulfillable
                ? "Aucun produit éligible trouvé avec le filtre « Disponibles dans ma zone »."
                : "Aucun produit trouvé pour cette recherche."}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {onlyFulfillable
                ? "Désactivez ce filtre pour voir tout le catalogue (retrait sur place ou autres zones)."
                : "Essayez un mot plus général ou parcourez directement nos catégories ci-dessus."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {onlyFulfillable && (
                <button
                  type="button"
                  onClick={() => handleToggleFulfillable(false)}
                  className="px-5 py-2.5 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90 transition"
                >
                  Afficher tout le catalogue
                </button>
              )}
              {(hasKeyword || selectedCategory) && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-5 py-2.5 rounded-xl border border-gray-300 dark:border-white/20 text-gray-800 dark:text-gray-200 text-xs font-semibold hover:bg-gray-50 dark:hover:bg-white/5 transition"
                >
                  Réinitialiser la recherche
                </button>
              )}
            </div>
          </div>
        )}

                {showNoZoneHint && !hasActiveZone && (
          <div className="mb-4 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-gray-800 dark:text-gray-200">
              Aucune localisation n&apos;est définie. Indiquez votre adresse sur la page d&apos;accueil pour filtrer les produits disponibles dans votre zone.
            </p>
            <Link
              href={`/${locale}/home`}
              className="shrink-0 inline-flex items-center justify-center rounded-xl bg-black dark:bg-white text-white dark:text-black px-3.5 py-2 text-xs font-medium hover:opacity-90"
            >
              Définir ma localisation
            </Link>
          </div>
        )}

        {/* LISTE DES RÉSULTATS */}
        {!loading && filteredAndSortedResults.length > 0 && (
          <ul className="space-y-3.5">
            {filteredAndSortedResults.map((item) => {
              const isOutOfStock = typeof item.stock === "number" && item.stock <= 0;

              return (
                <li
                  key={item.id}
                  className="border border-gray-200 dark:border-white/10 rounded-2xl p-4 bg-white dark:bg-[#161619] hover:shadow-md hover:border-gray-300 dark:hover:border-white/20 transition"
                >
                  <Link
                    href={`/${locale}/product/${item.id}`}
                    className="flex items-center gap-4 group"
                  >
                    <div className="relative w-22 h-22 sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-gray-100 dark:bg-[#222226] border border-gray-200/70 dark:border-white/10">
                      <img
                        src={getResultImage(item)}
                        alt={item.name}
                        onError={(e) => {
                          if (e.currentTarget.src !== `${window.location.origin}/placeholder.jpg`) {
                            e.currentTarget.src = "/placeholder.jpg";
                          }
                        }}
                        className="w-full h-full object-contain group-hover:scale-105 transition duration-300"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-base sm:text-lg group-hover:underline text-gray-900 dark:text-white truncate">
                          {item.name}
                        </h3>
                        {item.category?.name && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300">
                            {item.category.name}
                          </span>
                        )}
                        {item.stock === 1 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400 text-black shadow-sm">
                            Pièce unique
                          </span>
                        )}
                        {isOutOfStock && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300">
                            Rupture de stock
                          </span>
                        )}
                        {item.fulfillment?.canDeliverToZone && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40">
                            Livraison dispo
                          </span>
                        )}
                        {item.fulfillment?.pickupEnabled && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/40">
                            {typeof item.fulfillment.distanceKm === "number"
                              ? `Retrait • ${item.fulfillment.distanceKm} km`
                              : item.fulfillment.originCity
                                ? `Retrait : ${item.fulfillment.originCity}`
                                : "Retrait sur place"}
                          </span>
                        )}
                        {item.fulfillment &&
                          !item.fulfillment.canDeliverToZone &&
                          !item.fulfillment.pickupEnabled && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400">
                              Hors zone
                            </span>
                          )}
                      </div>

                      {item.description && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                          {item.description}
                        </p>
                      )}

                      <div className="flex items-baseline gap-2.5 pt-1">
                        {typeof item.prix_locaplux === "number" && (
                          <span className="text-base font-bold text-[#1A3A5F] dark:text-[#D4AF37]">
                            {item.prix_locaplux} €
                          </span>
                        )}
                        {typeof item.prix_normal === "number" &&
                          typeof item.prix_locaplux === "number" &&
                          item.prix_normal > item.prix_locaplux && (
                            <span className="text-xs text-gray-400 line-through">
                              {item.prix_normal} €
                            </span>
                          )}
                      </div>
                    </div>

                    <span className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-medium bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200 group-hover:bg-black group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-black transition shrink-0">
                      Voir →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="text-center py-12">Chargement...</div>}>
      <SearchContent />
    </Suspense>
  );
}