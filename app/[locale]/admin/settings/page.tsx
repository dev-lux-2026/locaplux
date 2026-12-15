"use client";

import { useEffect, useState } from "react";
import { ADMIN_QUICK_ACTION_OPTIONS, AdminQuickActionId, getAdminQuickActionId, setAdminQuickActionId, useAdminViewMode } from "@/lib/adminQuickAction";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [quickActionId, setQuickActionId] = useState<AdminQuickActionId>("dashboard");
  const [adminViewMode, setAdminViewMode] = useAdminViewMode();

  useEffect(() => {
    setQuickActionId(getAdminQuickActionId());
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((data) => {
        const mapped: any = {};
        data.forEach((s: any) => {
          mapped[s.key] = s.value ? JSON.parse(s.value) : "";
        });
        setSettings(mapped);
        setLoading(false);
      });
  }, []);

  const update = (key: string, value: any) => {
    setSettings((prev: any) => ({ ...prev, [key]: value }));
  };

    const [offers, setOffers] = useState<any[]>([]);
  const [savingOfferId, setSavingOfferId] = useState<string | null>(null);
  const [offerFeedback, setOfferFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/offers")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.offers)) {
          setOffers(data.offers);
        }
      })
      .catch(() => {});
  }, []);

  const updateOfferField = (offerId: string, field: string, value: any) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, [field]: value } : o))
    );
  };

  const saveOffer = async (offer: any) => {
    setSavingOfferId(offer.id);
    setOfferFeedback(null);
    try {
      const res = await fetch("/api/admin/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: offer.id,
          name: offer.name,
          commissionRate: Number(offer.commissionRate),
          subscriptionPrice: Number(offer.subscriptionPrice),
          boostDiscount: Number(offer.boostDiscount),
          features: offer.features,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.offer) {
        setOffers((prev) =>
          prev.map((o) => (o.id === offer.id ? data.offer : o))
        );
        setOfferFeedback(`${data.offer.name} enregistrée.`);
      } else {
        setOfferFeedback(data?.error || "Erreur lors de l'enregistrement de l'offre.");
      }
    } finally {
      setSavingOfferId(null);
    }
  };

  const save = async () => {
    await fetch("/api/admin/settings", {
      method: "POST",
      body: JSON.stringify(settings)
    });
    alert("Paramètres mis à jour");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        Chargement des paramètres…
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-12 space-y-10">
      <h1 className="text-3xl font-bold">Paramètres Locaplux</h1>

            {/* INTERFACE & RACCOURCI ADMIN */}
      <section className="p-6 rounded-2xl border border-gray-200 bg-white shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Interface & Raccourci Admin</h2>
          <p className="text-sm text-gray-500 mt-1">
            Choisissez la destination du bouton rapide affiché dans la barre de navigation et sur l&apos;accueil lorsque vous êtes connecté en tant qu&apos;administrateur.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Destination du bouton rapide Admin
          </label>
          <select
            className="border border-gray-300 p-2.5 rounded-xl w-full bg-white text-sm"
            value={quickActionId}
            onChange={(e) => {
              const next = e.target.value as AdminQuickActionId;
              setQuickActionId(next);
              setAdminQuickActionId(next);
            }}
          >
            {Object.entries(ADMIN_QUICK_ACTION_OPTIONS).map(([id, opt]) => (
              <option key={id} value={id}>
                {opt.label} ({opt.path})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
          <div>
            <p className="text-sm font-medium text-gray-800">Mode actif du menu profil</p>
            <p className="text-xs text-gray-500">
              En mode Admin, les liens acheteurs (commandes, questions produits) sont masqués.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-gray-300 overflow-hidden text-sm">
            <button
              type="button"
              onClick={() => setAdminViewMode("admin")}
              className={`px-3.5 py-1.5 font-medium transition ${
                adminViewMode === "admin"
                  ? "bg-gray-900 text-white"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              Mode Admin
            </button>
            <button
              type="button"
              onClick={() => setAdminViewMode("buyer")}
              className={`px-3.5 py-1.5 font-medium transition ${
                adminViewMode === "buyer"
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              Mode Acheteur
            </button>
          </div>
        </div>
      </section>
            {/* OFFRES BRONZE / ARGENT / GOLD */}
      <section className="p-6 rounded-2xl border border-gray-200 bg-white shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Offres Bronze / Argent / Gold (Cadre global &amp; Grands comptes)
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Bronze et Argent suivent le cadre de l&apos;offre (modifiable globalement). Gold est entièrement adaptable selon le volume, le taux de réussite, les mises en avant incluses, le support niveau 2 et l&apos;accompagnement dédié.
            </p>
          </div>
          {offerFeedback && (
            <span className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              {offerFeedback}
            </span>
          )}
        </div>

        <div className="space-y-4">
          {offers.map((offer) => {
            const isGold = offer.id === "gold";
            return (
              <div
                key={offer.id}
                className={`p-4 rounded-xl border space-y-3 ${
                  isGold
                    ? "bg-amber-50/60 border-amber-200"
                    : "bg-gray-50/70 border-gray-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">{offer.name}</p>
                    <p className="text-xs text-gray-600">
                      {isGold
                        ? "Formule grand compte : commission négociée (volume & taux de réussite), mises en avant incluses, support niveau 2, accompagnement dédié."
                        : "Offre standard : paramètres ajustables globalement pour les partenaires rattachés à cette offre."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingOfferId === offer.id}
                    onClick={() => saveOffer(offer)}
                    className="px-4 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-50"
                  >
                    {savingOfferId === offer.id ? "Enregistrement..." : "Enregistrer l'offre"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">
                      Commission (décimal, ex. 0.12 = 12 %)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="1"
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 w-full bg-white"
                      value={offer.commissionRate ?? 0}
                      onChange={(e) =>
                        updateOfferField(offer.id, "commissionRate", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">
                      Abonnement mensuel (€)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 w-full bg-white"
                      value={offer.subscriptionPrice ?? 0}
                      onChange={(e) =>
                        updateOfferField(offer.id, "subscriptionPrice", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">
                      Remise boost (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 w-full bg-white"
                      value={offer.boostDiscount ?? 0}
                      onChange={(e) =>
                        updateOfferField(offer.id, "boostDiscount", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
{/* BUSINESS */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Business</h2>

        <div className="space-y-2">
          <label className="text-sm text-gray-600">Commission (%)</label>
          <input
            type="number"
            className="border p-2 rounded w-full"
            value={settings.commissionRate || ""}
            onChange={(e) => update("commissionRate", Number(e.target.value))}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm text-gray-600">Limite produits gratuits</label>
          <input
            type="number"
            className="border p-2 rounded w-full"
            value={settings.freeProductLimit || ""}
            onChange={(e) => update("freeProductLimit", Number(e.target.value))}
          />
        </div>
      </section>

      {/* SYSTEM */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Système</h2>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={settings.maintenanceMode || false}
            onChange={(e) => update("maintenanceMode", e.target.checked)}
          />
          <label>Mode maintenance</label>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={settings.enablePartnerSignup || false}
            onChange={(e) => update("enablePartnerSignup", e.target.checked)}
          />
          <label>Activer inscriptions partenaires</label>
        </div>
        <div className="space-y-2 pl-6">
          <label className="block text-sm text-gray-600">
            Message affiché lorsque les inscriptions partenaires sont désactivées
          </label>
          <textarea
            rows={3}
            className="border border-gray-300 p-2.5 rounded-xl w-full text-sm bg-white"
            placeholder="Ex. : Les inscriptions partenaires sont momentanément suspendues pendant la mise à jour de nos offres."
            value={settings.partnerSignupDisabledMessage || ""}
            onChange={(e) => update("partnerSignupDisabledMessage", e.target.value)}
          />
        </div>
      </section>

      {/* LEGAL */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Légal</h2>

        <div className="space-y-2">
          <label className="text-sm text-gray-600">URL CGV</label>
          <input
            type="text"
            className="border p-2 rounded w-full"
            value={settings.cgvUrl || ""}
            onChange={(e) => update("cgvUrl", e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm text-gray-600">URL Politique de confidentialité</label>
          <input
            type="text"
            className="border p-2 rounded w-full"
            value={settings.privacyUrl || ""}
            onChange={(e) => update("privacyUrl", e.target.value)}
          />
        </div>
      </section>

      <button
        onClick={save}
        className="px-6 py-3 bg-black text-white rounded-lg shadow"
      >
        Sauvegarder
      </button>
    </div>
  );
}
