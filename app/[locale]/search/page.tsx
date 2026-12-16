"use client";

import { useState, useEffect, Suspense } from "react";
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

  const [query, setQuery] = useState(queryParam);
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await fetch(`/api/categories/list`);
        const data = await res.json();
        setCategories(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Erreur chargement catégories :", err);
      }
    }
    loadCategories();
  }, []);

  useEffect(() => {
    if (queryParam) {
      setQuery(queryParam);
      executeSearch(queryParam, category);
    }
  }, [searchParams]);

  async function executeSearch(searchQuery: string, catId: string) {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/search?query=${encodeURIComponent(searchQuery)}&category=${encodeURIComponent(catId)}`
      );
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Erreur recherche :", err);
      setResults([]);
    }
    setLoading(false);
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    router.replace(`/${locale}/search?${params.toString()}`);
    executeSearch(query, category);
  }

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <h1 className="text-3xl font-bold mb-8">Recherche</h1>

      <form onSubmit={handleFormSubmit} className="flex flex-col gap-6">
        <div>
          <label className="block mb-1 text-sm font-medium">Mot-clé</label>
          <input
            className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-[#1A1A1D] border-gray-300 dark:border-white/10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher..."
          />
        </div>

        <div>
          <label className="block mb-1 text-sm font-medium">Catégorie</label>
          <select
            className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-[#1A1A1D] border-gray-300 dark:border-white/10"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="px-4 py-3 bg-black text-white dark:bg-white dark:text-black font-medium rounded-lg text-sm transition hover:opacity-90"
        >
          {loading ? "Recherche..." : "Rechercher"}
        </button>
      </form>

      <div className="mt-10">
        <h2 className="text-xl font-semibold mb-4">Résultats</h2>

        {results.length === 0 && !loading && (
          <p className="text-gray-500">Aucun résultat trouvé.</p>
        )}

        <ul className="space-y-4">
          {results.map((item) => (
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
                  <h3 className="font-semibold text-base sm:text-lg group-hover:underline text-black dark:text-white truncate">
                    {item.name}
                  </h3>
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