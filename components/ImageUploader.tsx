"use client";

import { useState } from "react";

type ImageOrientation = "portrait" | "landscape" | "square" | null;

export default function ImageUploader({
  onUpload,
  onDelete,
  images,
}: {
  onUpload: (data: { url: string; autoCategory?: any }) => void;
  onDelete: (url: string) => void;
  images: string[];
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [orientations, setOrientations] = useState<Record<string, ImageOrientation>>({});

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setUploading(true);
    setProgress({ current: 0, total: files.length });

    const nameInput = document.querySelector("input[name='name']") as HTMLInputElement | null;
    const descInput = document.querySelector("textarea[name='description']") as HTMLTextAreaElement | null;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress({ current: i + 1, total: files.length });

      const fd = new FormData();
      fd.append("file", file);
      fd.append("name", nameInput?.value || "");
      fd.append("description", descInput?.value || "");

      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: fd,
          credentials: "include",
        });

        const data = await res.json();
        console.log("UPLOAD RESULT:", data);

        if (data.url) {
          onUpload({
            url: data.url,
            autoCategory: data.autoCategory,
          });
        }
      } catch (err) {
        console.error("Erreur upload fichier:", file.name, err);
      }
    }

    setUploading(false);
    setProgress(null);
    // Réinitialise l'input pour pouvoir re-sélectionner des fichiers ensuite
    e.target.value = "";
  }

  function handleImageLoad(src: string, e: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;

    const ratio = naturalWidth / naturalHeight;
    let orientation: ImageOrientation = "square";
    if (ratio < 0.85) orientation = "portrait";
    else if (ratio > 1.2) orientation = "landscape";

    setOrientations((prev) => (prev[src] === orientation ? prev : { ...prev, [src]: orientation }));
  }

  const hasPortrait = Object.values(orientations).some((o) => o === "portrait");

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={handleFiles}
          disabled={uploading}
          className="block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-black file:text-white dark:file:bg-white dark:file:text-black hover:file:opacity-90"
        />
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Conseil : pour un rendu homogène en vitrine, privilégiez un format carré (1:1) ou légèrement vertical (4:5), bien centré. Les autres formats restent acceptés sans blocage.
        </p>
        {hasPortrait && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Photo verticale détectée : l&apos;article s&apos;affichera en entier sans recadrage forcé.
          </p>
        )}
      </div>

      {uploading && (
        <p className="text-sm text-gray-500">
          Upload en cours… {progress ? `(${progress.current}/${progress.total})` : ""}
        </p>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {images.map((img, i) => {
            const src = typeof img === "string" ? img : (img as any).url;
            const orientation = orientations[src];
            return (
              <div key={`${src}-${i}`} className="relative group space-y-1">
                <div className="relative rounded-xl border border-gray-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-900/60 p-2 overflow-hidden">
                  <img
                    src={src}
                    alt={`Produit ${i + 1}`}
                    onLoad={(e) => handleImageLoad(src, e)}
                    className="w-full h-32 object-contain"
                  />

                  <button
                    type="button"
                    onClick={() => onDelete(src)}
                    className="absolute top-2 right-2 bg-black/75 text-white text-xs px-2.5 py-1 rounded-lg opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition"
                  >
                    Supprimer
                  </button>
                </div>

                {orientation === "portrait" && (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Vertical (conservé entier)
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}