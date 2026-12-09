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
    <section className="w-full bg-white dark:bg-[#0B0B0C] pt-8 pb-6 px-4 transition-colors">
      <div className="max-w-4xl mx-auto text-center flex flex-col items-center gap-4">
        <h1 className="text-3xl sm:text-4xl md:text-[44px] font-semibold text-gray-950 dark:text-white tracking-tight leading-[1.12]">
          Le cercle privé des pièces rares et fins de collection.
        </h1>

        <p className="text-gray-600 dark:text-gray-300 text-sm sm:text-base max-w-2xl leading-relaxed">
          Accédez aux ventes confidentielles de commerçants vérifiés au
          Luxembourg et en Grande Région : modèles d’exposition, derniers
          exemplaires et pièces uniques mis de côté avant l’arrivée des
          nouvelles collections. Des opportunités introuvables en rayon,
          réservées aux membres.
        </p>

        {/* BARRE DE RECHERCHE FINE */}
        <form
          onSubmit={handleSearch}
          className="w-full max-w-xl mt-1 flex items-center bg-gray-50 dark:bg-[#141417] border border-gray-300/90 dark:border-white/15 rounded-full p-1.5 shadow-sm focus-within:border-black dark:focus-within:border-white/40 transition"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une pièce unique, une marque, un modèle d’exposition..."
            className="flex-1 bg-transparent px-4 py-1.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none"
          />
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs sm:text-sm font-medium hover:bg-gray-800 dark:hover:bg-gray-200 transition shrink-0"
          >
            Rechercher
          </button>
        </form>

        {/* BOUTONS D'ACCÈS MEMBRE CLAIRS ET VISIBLES */}
        <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
          <Link
            href={`/${locale}/register`}
            className="px-5 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs sm:text-sm font-medium hover:bg-gray-800 dark:hover:bg-gray-200 transition shadow-sm"
          >
            Rejoindre le club gratuitement
          </Link>

          <Link
            href={`/${locale}/login`}
            className="px-5 py-2 rounded-full border border-gray-300 dark:border-white/25 text-gray-900 dark:text-white text-xs sm:text-sm font-medium hover:bg-gray-100 dark:hover:bg-white/10 transition"
          >
            Se connecter
          </Link>
        </div>
      </div>
    </section>
  );
}