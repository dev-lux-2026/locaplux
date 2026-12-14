"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";

interface AcknowledgementData {
  reference: string;
  acknowledgedAt: string;
  orderId: string;
  productName: string | null;
  buyerEmail: string;
  reason: string | null;
  status: string;
}

function RetractationContent() {
  const params = useParams() as { locale?: string };
  const searchParams = useSearchParams();
  const locale = params?.locale || "fr";

  const initialOrderId = searchParams.get("orderId") || "";
  const initialProductId = searchParams.get("productId") || "";

  const [orderId, setOrderId] = useState(initialOrderId);
  const [productId, setProductId] = useState(initialProductId);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [reason, setReason] = useState("");

  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [acknowledgement, setAcknowledgement] =
    useState<AcknowledgementData | null>(null);

  useEffect(() => {
    if (initialOrderId) setOrderId(initialOrderId);
    if (initialProductId) setProductId(initialProductId);
  }, [initialOrderId, initialProductId]);

  function handleGoToConfirm(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!orderId.trim()) {
      setErrorMsg("Veuillez renseigner l'identifiant de la commande.");
      return;
    }
    if (!buyerEmail.trim() || !buyerEmail.includes("@")) {
      setErrorMsg("Veuillez renseigner une adresse e-mail valide.");
      return;
    }

    setStep("confirm");
  }

  async function handleConfirmWithdrawal() {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/withdrawal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: orderId.trim(),
          productId: productId.trim() || null,
          buyerEmail: buyerEmail.trim(),
          reason: reason.trim() || null,
          confirmedExplicitly: true,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(
          data.error || "Impossible d'enregistrer la demande de rétractation."
        );
        setSubmitting(false);
        return;
      }

      setAcknowledgement(data.acknowledgement);
      setStep("done");
    } catch {
      setErrorMsg("Erreur réseau lors de l'envoi de la rétractation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C] py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-8">
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500 dark:text-gray-400">
            Locaplux • Droits des consommateurs (UE)
          </p>
          <h1 className="text-3xl font-semibold text-gray-900 dark:text-white">
            Rétractation en ligne
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Exercez votre droit de rétractation dans le délai légal de 14 jours
            pour un achat à distance effectué sur Locaplux. Un accusé de
            réception vous est délivré immédiatement.
          </p>
        </header>

        {errorMsg && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {step === "form" && (
          <form
            onSubmit={handleGoToConfirm}
            className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-5"
          >
            <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Étape 1 sur 2 — Informations de la demande
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Numéro / identifiant de commande *
              </label>
              <input
                type="text"
                required
                placeholder="Ex. : 550e8400-e29b-41d4-a716-446655440000"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Adresse e-mail utilisée lors de la commande *
              </label>
              <input
                type="email"
                required
                placeholder="vous@exemple.lu"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Identifiant produit (optionnel, si rétractation partielle)
              </label>
              <input
                type="text"
                placeholder="Laisser vide pour la commande concernée"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Motif de rétractation (optionnel)
              </label>
              <textarea
                rows={3}
                placeholder="Facultatif — vous n'avez pas à justifier votre décision"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white text-sm"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <Link
                href={`/${locale}/account/orders`}
                className="text-sm text-gray-600 dark:text-gray-400 hover:underline"
              >
                Voir mes commandes
              </Link>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-black dark:bg-white text-white dark:text-black text-sm font-medium hover:bg-gray-900 dark:hover:bg-gray-200 transition"
              >
                Continuer vers la confirmation
              </button>
            </div>
          </form>
        )}

        {step === "confirm" && (
          <div className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Étape 2 sur 2 — Confirmation de rétractation
            </div>

            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Confirmer votre déclaration de rétractation
            </h2>

            <dl className="divide-y divide-gray-200 dark:divide-white/10 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">Commande</dt>
                <dd className="font-mono text-gray-900 dark:text-white break-all">
                  {orderId.trim()}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">E-mail</dt>
                <dd className="text-gray-900 dark:text-white">
                  {buyerEmail.trim()}
                </dd>
              </div>
              {productId.trim() && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-400">Produit</dt>
                  <dd className="font-mono text-gray-900 dark:text-white break-all">
                    {productId.trim()}
                  </dd>
                </div>
              )}
              {reason.trim() && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-400">Motif</dt>
                  <dd className="text-gray-900 dark:text-white text-right">
                    {reason.trim()}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex items-center justify-between gap-4 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep("form")}
                className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-white/15 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 transition"
              >
                Modifier
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmWithdrawal}
                className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {submitting ? "Enregistrement…" : "Confirmer la rétractation"}
              </button>
            </div>
          </div>
        )}

        {step === "done" && acknowledgement && (
          <div className="bg-white dark:bg-[#0F0F10] border border-emerald-300 dark:border-emerald-700/60 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Accusé de réception enregistré
              </p>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                Votre demande de rétractation a bien été reçue
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Conservez cette page ou imprimez-la comme preuve sur support
                durable.
              </p>
            </div>

            <dl className="divide-y divide-gray-200 dark:divide-white/10 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">Référence</dt>
                <dd className="font-mono font-semibold text-gray-900 dark:text-white">
                  {acknowledgement.reference}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">
                  Date et heure
                </dt>
                <dd className="text-gray-900 dark:text-white">
                  {new Date(acknowledgement.acknowledgedAt).toLocaleString(
                    "fr-LU"
                  )}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">Commande</dt>
                <dd className="font-mono text-gray-900 dark:text-white break-all">
                  {acknowledgement.orderId}
                </dd>
              </div>
              {acknowledgement.productName && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-400">Produit</dt>
                  <dd className="text-gray-900 dark:text-white">
                    {acknowledgement.productName}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-gray-500 dark:text-gray-400">E-mail</dt>
                <dd className="text-gray-900 dark:text-white">
                  {acknowledgement.buyerEmail}
                </dd>
              </div>
              {acknowledgement.reason && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-400">Motif</dt>
                  <dd className="text-gray-900 dark:text-white text-right">
                    {acknowledgement.reason}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-white/15 text-sm font-medium text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 transition"
              >
                Imprimer / enregistrer l&apos;accusé
              </button>

              <Link
                href={`/${locale}/account/orders`}
                className="px-5 py-2.5 rounded-xl bg-black dark:bg-white text-white dark:text-black text-sm font-medium hover:bg-gray-900 dark:hover:bg-gray-200 transition"
              >
                Retour à mes commandes
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RetractationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-600 dark:text-gray-300">
          Chargement…
        </div>
      }
    >
      <RetractationContent />
    </Suspense>
  );
}