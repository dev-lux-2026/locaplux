"use client";

import { useParams } from "next/navigation";
import SearchLocationBar from "@/components/SearchLocationBar";

export default function BuyerIntro() {
  const params = useParams();
  const locale = String(params?.locale || "fr");

  return (
    <section className="w-full bg-white dark:bg-[#0B0B0C] pt-7 pb-4 px-4 transition-colors">
      <div className="max-w-4xl mx-auto text-center flex flex-col items-center gap-3.5">
        <h1 className="text-3xl sm:text-4xl md:text-[42px] font-semibold text-gray-950 dark:text-white tracking-tight leading-[1.12]">
          Les pièces rares des commerçants près de chez vous.
        </h1>

        <p className="text-gray-600 dark:text-gray-300 text-sm sm:text-base max-w-2xl leading-relaxed">
          Fins de collection, modèles d’exposition, derniers exemplaires et
          pièces uniques auprès de commerçants vérifiés — des opportunités que
          l’on ne découvre d’ordinaire que par hasard.
        </p>

        {/* BARRE DE RECHERCHE + SÉLECTEUR DE ZONE */}
        <div className="w-full mt-1">
          <SearchLocationBar
            locale={locale}
            placeholder="Rechercher une pièce, une marque, un modèle d’expo..."
            submitLabel="Rechercher"
          />
        </div>
      </div>
    </section>
  );
}