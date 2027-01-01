"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function PartnerVatCorrectionPage() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [loading, setLoading] = useState(true);
  const [validToken, setValidToken] = useState(false);
  const [company, setCompany] = useState("");
  const [vatMasked, setVatMasked] = useState<string | null>(null);
  const [vat, setVat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Lien de correction incomplet.");
      setLoading(false);
      return;
    }

    let active = true;
    fetch(`/api/partner/vat-correction?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.valid) {
          setError(data?.error || "Lien invalide ou expiré.");
          setValidToken(false);
        } else {
          setCompany(data.company || "");
          setVatMasked(data.vatMasked || null);
          setValidToken(true);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Impossible de vérifier le lien pour le moment.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/partner/vat-correction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, vat }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Enregistrement impossible.");
      } else {
        setSubmittedMessage(
          data?.message || "Votre numéro de TVA a bien été transmis."
        );
        setValidToken(false);
      }
    } catch {
      setError("Erreur réseau lors de l'envoi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto my-16 p-6 rounded-xl border bg-white space-y-4">
      <h1 className="text-xl font-semibold">Correction de votre numéro de TVA</h1>

      {loading ? (
        <p className="text-sm text-gray-600">Vérification du lien en cours…</p>
      ) : submittedMessage ? (
        <div className="p-4 rounded-lg bg-emerald-50 text-emerald-900 text-sm">
          {submittedMessage}
        </div>
      ) : !validToken ? (
        <div className="p-4 rounded-lg bg-red-50 text-red-900 text-sm">
          {error || "Ce lien n'est plus valide."}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-gray-600">
            Dossier : <strong>{company}</strong>
            {vatMasked ? ` — TVA actuelle : ${vatMasked}` : ""}
          </p>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="vat-input">
              Nouveau numéro de TVA intracommunautaire
            </label>
            <input
              id="vat-input"
              type="text"
              required
              value={vat}
              onChange={(e) => setVat(e.target.value)}
              placeholder="ex. LU12345678"
              className="w-full px-3 py-2 border rounded-lg text-sm uppercase"
            />
          </div>

          {error && (
            <p className="text-sm text-red-700">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-black text-white text-sm disabled:opacity-50"
          >
            {submitting ? "Envoi…" : "Transmettre le numéro de TVA"}
          </button>
        </form>
      )}
    </div>
  );
}