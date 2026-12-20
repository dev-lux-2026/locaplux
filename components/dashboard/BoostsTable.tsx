"use client";

import { useEffect, useState } from "react";
import BoostPreviewCard from "@/components/BoostPreviewCard";

interface BoostItem {
  id: string;
  type: string;
  startDate: string | Date;
  endDate: string | Date;
  product?: {
    name?: string;
    images?: string[];
    prix_locaplux?: number;
  };
}

export default function BoostsTable({ boosts }: { boosts: BoostItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(
    boosts[0]?.id ?? null
  );

  useEffect(() => {
    if (boosts.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !boosts.some((b) => b.id === selectedId)) {
      setSelectedId(boosts[0].id);
    }
  }, [boosts, selectedId]);

  const selectedBoost =
    boosts.find((b) => b.id === selectedId) ?? boosts[0] ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] items-start">
      <div className="rounded-xl bg-white dark:bg-neutral-900 shadow-sm border border-neutral-200 dark:border-neutral-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Boosts actifs</h2>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              <th className="py-2 text-left">Produit</th>
              <th className="py-2 text-left">Type</th>
              <th className="py-2 text-left">Début</th>
              <th className="py-2 text-left">Fin</th>
            </tr>
          </thead>

          <tbody>
            {boosts.map((b) => {
              const isSelected = b.id === selectedBoost?.id;

              return (
                <tr
                  key={b.id}
                  onClick={() => setSelectedId(b.id)}
                  onMouseEnter={() => setSelectedId(b.id)}
                  className={`border-b border-neutral-100 dark:border-neutral-800 cursor-pointer transition ${
                    isSelected ? "bg-amber-50/70 dark:bg-amber-500/10" : ""
                  }`}
                >
                  <td className="py-3 font-medium">{b.product?.name}</td>
                  <td>{b.type}</td>
                  <td>{new Date(b.startDate).toLocaleDateString()}</td>
                  <td>{new Date(b.endDate).toLocaleDateString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedBoost && (
        <BoostPreviewCard
          product={{
            name: selectedBoost.product?.name || "Produit",
            prix_locaplux: selectedBoost.product?.prix_locaplux,
            image: selectedBoost.product?.images?.[0],
          }}
        />
      )}
    </div>
  );
}