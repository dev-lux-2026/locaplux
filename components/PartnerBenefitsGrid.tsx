"use client";

import { useState } from "react";

export interface PartnerBenefit {
  badge: string;
  title: string;
  description: string;
}

export default function PartnerBenefitsGrid({
  benefits,
  initialCount = 6,
}: {
  benefits: PartnerBenefit[];
  initialCount?: number;
}) {
  const [showAll, setShowAll] = useState(false);

  const visibleBenefits = showAll ? benefits : benefits.slice(0, initialCount);
  const remainingCount = benefits.length - initialCount;

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleBenefits.map((item) => (
          <div
            key={item.title}
            className="p-6 rounded-2xl bg-gray-50 dark:bg-[#18181A] border border-gray-200/80 dark:border-white/10 flex flex-col justify-between transition hover:border-gray-300 dark:hover:border-white/20"
          >
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#1A3A5F] dark:text-[#D4AF37] mb-2">
                {item.badge}
              </span>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white leading-snug">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                {item.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      {remainingCount > 0 && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-6 py-2.5 rounded-full border border-gray-300 dark:border-white/20 bg-white dark:bg-[#141417] text-gray-900 dark:text-white text-xs sm:text-sm font-medium hover:bg-gray-100 dark:hover:bg-white/10 transition shadow-sm"
          >
            {showAll
              ? "Afficher moins d’avantages"
              : `Voir plus d’avantages (+${remainingCount})`}
          </button>
        </div>
      )}
    </div>
  );
}