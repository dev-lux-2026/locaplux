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
    <section className="w-full bg-white dark:bg-[#0B0B0C] pt-8 pb-5 px-4 transition-colors">
      <div className="max-w-4xl mx-auto text-center flex flex-col items-center gap-3.5">
        <h1 className="text-3xl sm:text-4xl md:text-[42px] font-semibold text-gray-950 dark:text-white tracking-tight leading-[1.12]">
          Les pièces rares des commerçants près de chez vous.
        </h1>

        <p className="text-gray-600 dark:text-gray-300 text-sm sm:text-base max-w-2xl leading-relaxed">
          Accédez facilement aux fins de collection, modèles d’exposition,
          derniers exemplaires et pièces uniques proposés par des professionnels
          vérifiés — des opportunités d’exception que l’on ne découvre
          d’ordinaire que par hasard.
        </p>

        {/* BARRE DE RECHERCHE FINE ET ÉLÉGANTE */}
        <form
          onSubmit={handleSearch}
          className="w-full max-w-xl mt-1 flex items-center bg-gray-50 dark:bg-[#141417] border border-gray-300/90 dark:border-white/15 rounded-full p-1.5 shadow-sm focus-within:border-black dark:focus-within:border-white/40 transition"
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

        {/* LIGNE FINE & ÉLÉGANTE : CONNEXION, COMPTE ACHETEUR & DEVENIR PARTENAIRE */}
        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 text-xs sm:text-[13px] text-gray-500 dark:text-gray-400 mt-1">
          <span>Déjà membre ?</span>

          <Link
            href={`/${locale}/login`}
            className="font-medium text-gray-900 dark:text-white underline underline-offset-4 hover:opacity-80 transition"
          >
            Se connecter
          </Link>

          <span className="text-gray-300 dark:text-gray-700">•</span>

          <Link
            href={`/${locale}/register`}
            className="font-bold text-gray-950 dark:text-white underline underline-offset-4 hover:opacity-80 transition"
          >
            Créer un compte acheteur
          </Link>

          <span className="text-gray-300 dark:text-gray-700">•</span>

          <a
            href="#espace-partenaire"
            className="font-medium text-[#1A3A5F] dark:text-[#D4AF37] underline underline-offset-4 hover:opacity-80 transition"
          >
            Devenir partenaire
          </a>
        </div>
      </div>
    </section>
  );
}