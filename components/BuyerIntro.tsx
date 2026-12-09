"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function BuyerIntro() {
  const params = useParams();
  const locale = String(params?.locale || "fr");

  return (
    <section className="w-full bg-white dark:bg-[#0B0B0C] border-b border-gray-200/80 dark:border-white/10 py-10 md:py-12 px-4 transition-colors">
      <div className="max-w-3xl mx-auto text-center flex flex-col items-center gap-5">
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-[#18181A] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-white/10">
          Fins de collection • Modèles d’exposition • Pièces uniques
        </span>

        <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white tracking-tight">
          Achetez mieux, vivez mieux.
        </h2>

        <p className="text-gray-700 dark:text-gray-300 text-[15px] md:text-base leading-relaxed max-w-2xl">
          <strong className="text-gray-900 dark:text-white">
            Locaplux vous aide à acheter mieux, en toute confiance.
          </strong>{" "}
          Dénichez des opportunités rares auprès de professionnels vérifiés :
          fins de collections, modèles d’exposition, pièces uniques et articles
          mis de côté pour laisser place aux nouvelles saisons, à des conditions
          privilégiées.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-2">
          <Link
            href={`/${locale}/search`}
            className="text-sm font-medium px-6 py-2.5 rounded-xl bg-black dark:bg-white text-white dark:text-black hover:bg-gray-800 dark:hover:bg-gray-200 transition"
          >
            Explorer les pièces disponibles
          </Link>

          <Link
            href={`/${locale}/login`}
            className="text-sm font-medium px-5 py-2.5 rounded-xl border border-gray-300 dark:border-white/20 text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition"
          >
            Se connecter
          </Link>
        </div>
      </div>
    </section>
  );
}