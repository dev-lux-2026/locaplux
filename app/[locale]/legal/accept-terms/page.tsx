"use client";

import { useState } from "react";
import Link from "next/link";

export default function AcceptTermsPage() {
  const [loading, setLoading] = useState(false);

  async function accept() {
    setLoading(true);
    try {
      await fetch("/api/user/accept-terms", { method: "POST" });
      window.location.href = "/account";
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-16 px-4">
      <h1 className="text-3xl font-semibold mb-4">Conditions d’utilisation</h1>

      <p className="text-gray-600 dark:text-gray-300 mb-6">
        Pour continuer à utiliser Locaplux, veuillez prendre connaissance et
        accepter les Conditions Générales d’Utilisation applicables aux
        acheteurs.
      </p>

      <div className="space-y-2 mb-6 text-sm">
        <Link href="/legal/terms" className="underline block">
          Lire les CGU — Acheteurs
        </Link>
        <Link href="/legal/cgv" className="underline block">
          Lire les CGV — Partenaires Professionnels
        </Link>
        <Link href="/legal/privacy" className="underline block">
          Politique de confidentialité
        </Link>
      </div>

      <button
        type="button"
        onClick={accept}
        disabled={loading}
        className="px-4 py-3 bg-black text-white rounded disabled:opacity-50"
      >
        {loading ? "Validation..." : "J’accepte"}
      </button>
    </div>
  );
}