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

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C] py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-[0.2em] text-gray-500 dark:text-gray-400 uppercase">
              Locaplux • Espace acheteur
            </div>
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mt-1">
              Mes questions & réponses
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
            {questions.map((q) => (
              <div
                key={q.id}
                className="bg-white dark:bg-[#141416] rounded-2xl p-5 border border-gray-200 dark:border-white/10 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <Link
                    href={`/${locale}/product/${q.product.id}`}
                    className="font-semibold text-gray-900 dark:text-white hover:underline"
                  >
                    {q.product.name}
                  </Link>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {new Date(q.createdAt).toLocaleString("fr-FR")}
                  </span>
                </div>

                {q.product.category?.name && (
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    Catégorie : {q.product.category.name}
                  </div>
                )}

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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}