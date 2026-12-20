"use client";

import { useState } from "react";

interface BoostPreviewProduct {
  name: string;
  prix_locaplux?: number;
  image?: string;
}

export default function BoostPreviewCard({
  product,
  fallbackImage = "/images/slide1.JPG",
}: {
  product: BoostPreviewProduct;
  fallbackImage?: string;
}) {
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const [isLandscape, setIsLandscape] = useState(false);

  const imgSrc =
    product.image && product.image.trim().length > 0
      ? product.image
      : fallbackImage;

  return (
    <div className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-[#141417] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-400 text-black">
            Boosté
          </span>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Aperçu vitrine
          </span>
        </div>

        <div className="inline-flex rounded-full bg-neutral-100 dark:bg-white/10 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("desktop")}
            className={`px-2.5 py-1 rounded-full transition ${
              mode === "desktop"
                ? "bg-neutral-900 text-white dark:bg-white dark:text-black font-medium"
                : "text-neutral-600 dark:text-neutral-300"
            }`}
          >
            PC
          </button>
          <button
            type="button"
            onClick={() => setMode("mobile")}
            className={`px-2.5 py-1 rounded-full transition ${
              mode === "mobile"
                ? "bg-neutral-900 text-white dark:bg-white dark:text-black font-medium"
                : "text-neutral-600 dark:text-neutral-300"
            }`}
          >
            Mobile
          </button>
        </div>
      </div>

      <div className={mode === "mobile" ? "max-w-[280px] mx-auto" : "max-w-[340px]"}>
        <div className="group relative aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-100 dark:bg-[#141417] shadow-md">
          {isLandscape && (
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-45"
            />
          )}
          <img
            src={imgSrc}
            alt={product.name}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth && naturalHeight) {
                setIsLandscape(naturalWidth / naturalHeight > 1.25);
              }
            }}
            className={`relative z-10 w-full h-full transition-transform duration-700 ease-out group-hover:scale-105 ${
              isLandscape ? "object-contain" : "object-cover object-center"
            }`}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-30 flex items-baseline justify-between gap-3 text-white">
            <p className="text-base font-semibold tracking-tight truncate drop-shadow">
              {product.name || "Produit"}
            </p>
            {typeof product.prix_locaplux === "number" && (
              <span className="text-sm font-bold shrink-0 drop-shadow">
                {product.prix_locaplux} €
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}