"use client";

import { useState } from "react";

export default function AcceptPartnerTermsPage() {
  const [loading, setLoading] = useState(false);
  const [eprConfirmed, setEprConfirmed] = useState(false);

  async function accept() {
    if (!eprConfirmed) return;
    setLoading(true);
    await fetch("/api/user/accept-partner-terms", { method: "POST" });
    window.location.href = "/partner/account";
  }

  return (
    <div className="max-w-lg mx-auto py-16 px-4 space-y-6">
      <h1 className="text-3xl font-semibold">Conditions Partenaires</h1>

      <p className="text-gray-600 dark:text-gray-300">
        Pour continuer à utiliser votre compte partenaire, vous devez accepter les
        Conditions Générales de Vente Partenaires (incluant les obligations
        GPSR, REP / éco-contributions et garanties légales).
      </p>

      <a href="/legal/cgv" className="underline block">
        Lire les CGV Partenaires
      </a>

      <label className="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
        <input
          type="checkbox"
          checked={eprConfirmed}
          onChange={(e) => setEprConfirmed(e.target.checked)}
          className="mt-1"
        />
        <span>
          Je certifie respecter la conformité produit (GPSR) et mes obligations
          REP dans les pays où je vends, et je renseignerai mes identifiants
          sur mon compte partenaire.
        </span>
      </label>

      <button
        onClick={accept}
        disabled={loading || !eprConfirmed}
        className="px-4 py-3 bg-black text-white rounded disabled:opacity-50"
      >
        {loading ? "Validation..." : "J’accepte"}
      </button>
    </div>
  );
}