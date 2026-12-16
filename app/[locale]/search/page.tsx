"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";

type Category = {
  id: string;
  name: string;
};

type SearchResultItem = {
  id: string;
  name: string;
  description?: string | null;
  prix_locaplux?: number | null;
  images?: string[] | null;
  imageUrl?: string | null;
  image?: string | null;
  category?: {
    id: string;
    name: string;
  } | null;
};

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

  const [query, setQuery] = useState(queryParam);
  const [selectedCategory, setSelectedCategory] = useState(categoryParam);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allResults, setAllResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);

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
    if (queryParam.trim().length >= 2) {
      executeSearch(queryParam.trim());
    } else {
      setAllResults([]);
    }
  }, [queryParam, categoryParam]);

  async function executeSearch(searchQuery: string) {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/search?query=${encodeURIComponent(searchQuery)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setAllResults(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Erreur recherche :", err);
      setAllResults([]);
    }
    setLoading(false);
  }

  function syncUrl(nextQuery: string, nextCategory: string) {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextCategory) params.set("category", nextCategory);
    const qs = params.toString();
    router.replace(qs ? `/${locale}/search?${qs}` : `/${locale}/search`);
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = query.trim();
    syncUrl(trimmed, selectedCategory);
    if (trimmed.length >= 2) {
      executeSearch(trimmed);
    } else {
      setAllResults([]);
    }
  }

  function handleSelectCategory(catId: string) {
    setSelectedCategory(catId);
    syncUrl(query, catId);
  }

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

  const filteredResults = useMemo(() => {
    if (!selectedCategory) return allResults;
    return allResults.filter((item) => item.category?.id === selectedCategory);
  }, [allResults, selectedCategory]);

  const selectedCategoryName =
    categoryFacets.find((c) => c.id === selectedCategory)?.name ||
    categories.find((c) => c.id === selectedCategory)?.name ||
    "";

  return (
    <div className="max-w-3xl mx-auto py-12 px-4">
      <h1 className="text-3xl font-bold mb-6">Recherche</h1>

      <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="search-q" className="sr-only">
            Mot-clé
          </label>
          <input
            id="search-q"
            className="w-full border rounded-xl px-4 py-3 bg-white dark:bg-[#1A1A1D] border-gray-300 dark:border-white/10 text-sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Que recherchez-vous ? (ex. chaise, table, canapé...)"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-black text-white dark:bg-white dark:text-black font-medium rounded-xl text-sm transition hover:opacity-90 shrink-0"
        >
          {loading ? "Recherche..." : "Rechercher"}
        </button>
      </form>

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-semibold">
            Résultats
            {!loading && query.trim().length >= 2 && (
              <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                ({filteredResults.length})
              </span>
            )}
          </h2>

          {selectedCategory && (
            <button
              type="button"
              onClick={() => handleSelectCategory("")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Réinitialiser le filtre catégorie
            </button>
          )}
        </div>

        {allResults.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            <button
              type="button"
              onClick={() => handleSelectCategory("")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                selectedCategory === ""
                  ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white"
                  : "bg-white dark:bg-[#18181A] text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5"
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                    active
                      ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white"
                      : "bg-white dark:bg-[#18181A] text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5"
                  }`}
                >
                  {facet.name} ({facet.count})
                </button>
              );
            })}
          </div>
        )}

        {loading && <p className="text-gray-500">Recherche en cours...</p>}

        {!loading && filteredResults.length === 0 && allResults.length > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20 p-5">
            <p className="text-sm text-gray-800 dark:text-gray-200">
              Aucun résultat pour <strong>{query}</strong> dans la catégorie{" "}
              <strong>{selectedCategoryName || "sélectionnée"}</strong>, mais{" "}
              <strong>{allResults.length}</strong> résultat(s) existent dans d&apos;autres catégories.
            </p>
            <button
              type="button"
              onClick={() => handleSelectCategory("")}
              className="mt-3 px-4 py-2 rounded-lg bg-black text-white dark:bg-white dark:text-black text-xs font-medium hover:opacity-90 transition"
            >
              Voir tous les résultats ({allResults.length})
            </button>
          </div>
        )}

        {!loading && allResults.length === 0 && (
          <p className="text-gray-500">Aucun résultat trouvé.</p>
        )}

        <ul className="space-y-4">
          {filteredResults.map((item) => (
            <li
              key={item.id}
              className="border border-gray-200 dark:border-white/10 rounded-xl p-4 bg-white dark:bg-[#18181A] hover:shadow-sm transition"
            >
              <Link
                href={`/${locale}/product/${item.id}`}
                className="flex items-center gap-4 group"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-[#222226] border border-gray-200/70 dark:border-white/10">
                  <img
                    src={getResultImage(item)}
                    alt={item.name}
                    onError={(e) => {
                      if (e.currentTarget.src !== `${window.location.origin}/placeholder.jpg`) {
                        e.currentTarget.src = "/placeholder.jpg";
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-base sm:text-lg group-hover:underline text-black dark:text-white truncate">
                      {item.name}
                    </h3>
                    {item.category?.name && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300">
                        {item.category.name}
                      </span>
                    )}
                  </div>

                  {item.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  )}

                  {typeof item.prix_locaplux === "number" && (
                    <p className="text-sm font-semibold mt-2 text-[#1A3A5F] dark:text-[#D4AF37]">
                      {item.prix_locaplux} €
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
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