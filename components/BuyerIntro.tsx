"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";

export default function BuyerIntro() {
  const params = useParams();
  const router = useRouter();
  const locale = String(params?.locale || "fr");
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      router.push(`/${locale}/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push(`/${locale}/search`);
    }
  };

  return (
    <section className="w-full bg-white dark:bg-[#0B0B0C] pt-7 pb-5 px-4 transition-colors">
      <div className="max-w-4xl mx-auto text-center flex flex-col items-center gap-3.5">
        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-medium tracking-wide bg-gray-100 dark:bg-white/[0.06] text-gray-700 dark:text-gray-300 border border-gray-200/80 dark:border-white/10">
          Fins de collection • Modèles d’exposition • Pièces uniques
        </span>

        <h1 className="text-2xl sm:text-4xl md:text-[42px] font-semibold text-gray-950 dark:text-white tracking-tight leading-[1.12]">
          Les pièces rares des commerçants près de chez vous.
        </h1>

        <p className="text-gray-600 dark:text-gray-400 text-sm md:text-[15px] max-w-2xl leading-relaxed">
          Dénichez en exclusivité les derniers exemplaires, articles d’exposition
          et fins de série mis de côté par des professionnels vérifiés au
          Luxembourg et en Grande Région.
        </p>

        {/* BARRE DE RECHERCHE FINE ET ÉLÉGANTE */}
        <form
          onSubmit={handleSearch}
          className="w-full max-w-xl mt-1 flex items-center bg-gray-50 dark:bg-[#141417] border border-gray-200 dark:border-white/15 rounded-full p-1.5 shadow-sm focus-within:border-gray-900 dark:focus-within:border-white/40 transition"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un article, une marque, un modèle d’exposition..."
            className="flex-1 bg-transparent px-4 py-1.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none"
          />
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs sm:text-sm font-medium hover:bg-gray-800 dark:hover:bg-gray-200 transition shrink-0"
          >
            Rechercher
          </button>
        </form>

        {/* ACCÈS RAPIDE CONNEXION / INSCRIPTION */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          <span>Déjà membre ?</span>
          <Link
            href={`/${locale}/login`}
            className="font-medium text-gray-900 dark:text-white underline underline-offset-4 hover:opacity-80"
          >
            Se connecter
          </Link>
          <span>•</span>
          <Link
            href={`/${locale}/register`}
            className="font-medium text-gray-900 dark:text-white underline underline-offset-4 hover:opacity-80"
          >
            Créer un compte acheteur
          </Link>
        </div>
      </div>
    </section>
  );
}