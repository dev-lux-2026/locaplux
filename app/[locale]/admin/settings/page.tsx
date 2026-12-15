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
