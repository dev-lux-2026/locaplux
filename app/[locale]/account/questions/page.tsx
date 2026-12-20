"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type BuyerQuestion = {
  id: string;
  message: string;
  answer: string | null;
  createdAt: string;
  answeredAt: string | null;
  product: {
    id: string;
    name: string;
    images?: string[] | null;
    category?: {
      name: string;
    } | null;
  };
};

export default function AccountQuestionsPage() {
  const params = useParams();
  const locale = (params?.locale as string) || "fr";
  const [questions, setQuestions] = useState<BuyerQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const loadQuestions = async () => {
      try {
        const res = await fetch("/api/questions/list");
        if (res.ok) {
          const data = await res.json();
          setQuestions(Array.isArray(data.questions) ? data.questions : []);
        }
      } finally {
        setLoading(false);
      }
    };

    loadQuestions();
  }, []);

  const handleDelete = async (questionId: string) => {
    if (deletingId) return;
    const confirmed = window.confirm(
      "Supprimer définitivement cette question ?"
    );
    if (!confirmed) return;

    setDeletingId(questionId);
    try {
      const res = await fetch(`/api/questions/${questionId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setQuestions((prev) => prev.filter((item) => item.id !== questionId));
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C] py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-[0.2em] text-gray-500 dark:text-gray-400 uppercase">
              Locaplux • Espace acheteur
            </div>
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mt-1">
              Mes questions &amp; réponses
            </h1>
          </div>

          <Link
            href={`/${locale}/home`}
            className="text-sm px-4 py-2 rounded-xl border border-gray-300 dark:border-white/15 text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5 transition"
          >
            Retour au catalogue
          </Link>
        </div>

        {loading ? (
          <div className="bg-white dark:bg-[#141416] rounded-2xl p-6 border border-gray-200 dark:border-white/10 text-sm text-gray-500 dark:text-gray-400">
            Chargement de vos questions...
          </div>
        ) : questions.length === 0 ? (
          <div className="bg-white dark:bg-[#141416] rounded-2xl p-8 border border-gray-200 dark:border-white/10 text-center space-y-2">
            <p className="text-gray-800 dark:text-gray-200 font-medium">
              Vous n&apos;avez posé aucune question pour le moment.
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Depuis la fiche d&apos;un produit, cliquez sur « Poser une question » pour interroger le partenaire.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((q) => {
              const firstImage =
                Array.isArray(q.product?.images) && q.product.images.length > 0
                  ? q.product.images[0]
                  : null;

              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#141416] rounded-2xl p-5 border border-gray-200 dark:border-white/10 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      {firstImage && (
                        <img
                          src={firstImage}
                          alt={q.product.name}
                          className="w-20 h-20 rounded-xl object-contain shrink-0 border border-gray-200 dark:border-white/10"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <Link
                          href={`/${locale}/product/${q.product.id}`}
                          className="font-semibold text-base text-gray-900 dark:text-white hover:underline block truncate"
                        >
                          {q.product.name}
                        </Link>
                        {q.product.category?.name && (
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            Catégorie : {q.product.category.name}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {new Date(q.createdAt).toLocaleString("fr-FR")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(q.id)}
                        disabled={deletingId === q.id}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                      >
                        {deletingId === q.id ? "Suppression..." : "Supprimer"}
                      </button>
                    </div>
                  </div>

                  <div className="text-sm text-gray-800 dark:text-gray-200">
                    <span className="font-medium text-gray-600 dark:text-gray-400">
                      Votre question :{" "}
                    </span>
                    {q.message}
                  </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-white/10 text-sm">
                    {q.answer ? (
                      <div className="text-emerald-700 dark:text-emerald-400">
                        <span className="font-medium">Réponse du partenaire : </span>
                        {q.answer}
                      </div>
                    ) : (
                      <div className="text-amber-600 dark:text-amber-400 italic">
                        En attente de réponse du partenaire...
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
