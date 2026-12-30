"use client";

import { useEffect, useState } from "react";

interface Offer {
  id: string;
  name?: string | null;
  slug?: string | null;
  monthlyPrice?: number | null;
  commissionRate?: number | null;
}

interface OfferState {
  currentOffer: Offer | null;
  commissionRate: number | null;
  pendingOfferId: string | null;
  pendingOfferEffectiveAt: string | null;
  goldRequestStatus: string;
  goldRequestNote: string | null;
  offers: Offer[];
}

export default function PartnerOfferCard() {
  const [data, setData] = useState<OfferState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [goldNote, setGoldNote] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  async function loadOffer() {
    setLoading(true);
    try {
      const res = await fetch("/api/partner/offer");
      if (!res.ok) throw new Error("Impossible de charger votre offre.");
      const json = (await res.json()) as OfferState;
      setData(json);
    } catch (e) {
      setFeedback({
        text: e instanceof Error ? e.message : "Erreur lors du chargement.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOffer();
  }, []);

  async function updateOffer(payload: Record<string, unknown>) {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/partner/offer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setFeedback({
        text: json.message || json.error || (res.ok ? "Offre mise à jour." : "Erreur."),
        type: res.ok ? "success" : "error",
      });
      if (res.ok) {
        setGoldNote("");
        await loadOffer();
      }
    } catch {
      setFeedback({ text: "Erreur réseau.", type: "error" });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">
        Chargement de votre offre partenaire…
      </div>
    );
  }

  if (!data) return null;

  const currentName = (data.currentOffer?.name || data.currentOffer?.slug || "Bronze").toString();
  const currentKey = currentName.toLowerCase();
  const isBronze = currentKey.includes("bronze");
  const isArgent = currentKey.includes("argent") || currentKey.includes("silver");
  const isGold = currentKey.includes("gold");

  const effectiveDate = data.pendingOfferEffectiveAt
    ? new Date(data.pendingOfferEffectiveAt).toLocaleDateString("fr-FR")
    : null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Votre offre partenaire</h3>
          <p className="text-sm text-gray-600">
            Offre active : <span className="font-semibold text-gray-900">{currentName}</span>
            {typeof data.commissionRate === "number" && (
              <> — Commission : <span className="font-medium">{(data.commissionRate * 100).toFixed(1)} %</span></>
            )}
          </p>
        </div>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
          Tout mois entamé est dû
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-sm ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {data.pendingOfferId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <span>
            Changement programmé vers <strong>Bronze</strong>
            {effectiveDate ? ` le ${effectiveDate}` : " au 1er du mois suivant"}.
            Vous conservez votre offre actuelle jusqu&apos;à la fin du mois.
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => updateOffer({ action: "cancel_pending" })}
            className="rounded-md bg-white px-3 py-1 text-xs font-medium text-amber-800 border border-amber-300 hover:bg-amber-100 disabled:opacity-50"
          >
            Annuler le changement
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {isBronze && (
          <button
            type="button"
            disabled={saving}
            onClick={() => updateOffer({ offer: "argent" })}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Passer à Argent (effet immédiat)
          </button>
        )}

        {isArgent && !data.pendingOfferId && (
          <button
            type="button"
            disabled={saving}
            onClick={() => updateOffer({ offer: "bronze" })}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Programmer le passage à Bronze (1er du mois suivant)
          </button>
        )}
      </div>

      {!isGold && (
        <div className="border-t border-gray-100 pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-800">Demander l&apos;offre Gold (sur validation)</span>
            {data.goldRequestStatus === "pending" && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                Demande en attente
              </span>
            )}
          </div>
          {data.goldRequestStatus !== "pending" && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={goldNote}
                onChange={(e) => setGoldNote(e.target.value)}
                placeholder="Volume estimé ou commentaire (optionnel)"
                className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => updateOffer({ offer: "gold", note: goldNote })}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Envoyer la demande Gold
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}