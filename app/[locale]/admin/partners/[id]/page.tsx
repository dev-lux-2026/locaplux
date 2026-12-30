"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import ConfirmModal from "../../components/ConfirmModal";
import Toast from "../../components/Toast";

interface Product {
  id: string;
  name: string;
  status: string;
  price?: number;
  prix_normal?: number | null;
  prix_locaplux?: number | null;
  prix_achat?: number | null;
}

interface Partner {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  phonePrefix?: string;
  company?: string;
  publicName?: string;
  vat?: string;
  website?: string;
  street?: string;
  number?: string;
  postal?: string;
  city?: string;
  country?: string;
  status?: string;
  offerId?: string | null;
  offer?: {
    id: string;
    name: string;
    commissionRate: number;
    subscriptionPrice: number;
    boostDiscount: number;
  } | null;
  commissionRate?: number | null;
  freeUntil?: string | null;
  freeDaysLimit?: number | null;
  freeItemsLimit?: number | null;
  freeItemsUsed?: number | null;
  freeProductLimit?: number | null;
  freeBoostCredits?: number | null;

  vatCheckFailed?: boolean;
  vatManualOverride?: boolean;
  vatReviewNote?: string | null;
  vatCorrectionRequestedAt?: string | null;
  products?: Product[];
}

interface KycData {
  status: "approved" | "rejected" | "pending";
  adminComment?: string;
  documents?: string[];
}

interface LogEntry {
  id: string;
  action: string;
  comment?: string;
  admin?: {
    name?: string;
    email?: string;
  };
  createdAt: string;
}

export default function AdminPartnerDetail() {
  const params = useParams();
  const id = params?.id as string;

  const [partner, setPartner] = useState<Partner | null>(null);
  const [kyc, setKyc] = useState<KycData | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [selectedOfferId, setSelectedOfferId] = useState("bronze");
  const [customCommissionPct, setCustomCommissionPct] = useState("12");
  const [offerSaving, setOfferSaving] = useState(false);

  const [daysInput, setDaysInput] = useState("14");
  const [freeUntilInput, setFreeUntilInput] = useState("");
  const [itemsLimitInput, setItemsLimitInput] = useState("10");
  const [limitsSaving, setLimitsSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [actionType, setActionType] = useState<string | null>(null);

  const [adminComment, setAdminComment] = useState("");
  const [toast, setToast] = useState<
    null | { message: string; type: "success" | "error" }
  >(null);

  function syncFormFromPartner(p: Partner) {
    setSelectedOfferId(p.offerId || "bronze");
    const pct = Math.round(((p.commissionRate ?? 0.12) * 100) * 100) / 100;
    setCustomCommissionPct(String(pct));

    if (typeof p.freeDaysLimit === "number" && p.freeDaysLimit > 0) {
      setDaysInput(String(p.freeDaysLimit));
    }
    const quota = p.freeItemsLimit ?? p.freeProductLimit;
    if (typeof quota === "number" && quota > 0) {
      setItemsLimitInput(String(quota));
    }
  }

  async function refreshPartner() {
    if (!id) return;
    const p = await fetch(`/api/admin/partners/${id}`).then((r) =>
      r.ok ? r.json() : null
    );
    if (p) {
      setPartner(p);
      syncFormFromPartner(p);
    }
  }

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const pRes = await fetch(`/api/admin/partners/${id}`);
        const p = pRes.ok ? await pRes.json() : null;
        const k = await fetch(`/api/admin/partners/${id}/kyc`).then((r) =>
          r.status === 200 ? r.json() : null
        );
        const l = await fetch(`/api/admin/partners/${id}/logs`).then((r) =>
          r.status === 200 ? r.json() : []
        );
        if (cancelled) return;
        setPartner(p);
        if (p) {
          syncFormFromPartner(p);
        }
        setKyc(k);
        setLogs(l);
      } catch {
        if (cancelled) return;
        setPartner(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  function handleOfferSelectChange(newOfferId: string) {
    setSelectedOfferId(newOfferId);
    if (newOfferId === "bronze") setCustomCommissionPct("12");
    else if (newOfferId === "argent") setCustomCommissionPct("10");
    else if (newOfferId === "gold") setCustomCommissionPct("8");
  }

  async function handleSaveOffer() {
    if (!id) return;
    const pct = Number(customCommissionPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setToast({
        message: "Indique un taux de commission valide entre 0 et 100 %",
        type: "error",
      });
      return;
    }

    setOfferSaving(true);
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerId: selectedOfferId,
          commissionRate: Math.round((pct / 100) * 10000) / 10000,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setToast({
          message: data?.error || "Erreur lors de la mise à jour de l'offre",
          type: "error",
        });
      } else {
        setToast({
          message: "Offre et taux de commission mis à jour",
          type: "success",
        });
        await refreshPartner();
      }
    } catch {
      setToast({
        message: "Erreur réseau lors de la mise à jour de l'offre",
        type: "error",
      });
    } finally {
      setOfferSaving(false);
    }
  }

  async function applyLimitsPayload(
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    if (!id) return;
    setLimitsSaving(true);
    try {
      const res = await fetch(`/api/admin/partners/${id}/limits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setToast({
          message: data?.error || "Erreur lors de la mise à jour des commissions",
          type: "error",
        });
      } else {
        setToast({ message: successMsg, type: "success" });
        await refreshPartner();
      }
    } catch {
      setToast({
        message: "Erreur réseau lors de la mise à jour",
        type: "error",
      });
    } finally {
      setLimitsSaving(false);
    }
  }

  async function handleSetPeriod() {
    if (freeUntilInput.trim()) {
      await applyLimitsPayload(
        { action: "set_period", freeUntil: new Date(freeUntilInput).toISOString() },
        "Période d'exonération de commission enregistrée"
      );
      return;
    }

    const days = Number(daysInput);
    if (!Number.isFinite(days) || days <= 0) {
      setToast({
        message: "Indique un nombre de jours supérieur à 0 ou une date de fin",
        type: "error",
      });
      return;
    }

    await applyLimitsPayload(
      { action: "extend", days },
      `Commission offerte pendant ${days} jour(s)`
    );
  }

  async function handleSetItemsQuota() {
    const quota = Number(itemsLimitInput);
    if (!Number.isFinite(quota) || quota < 0) {
      setToast({
        message: "Indique un nombre d'articles valide (>= 0)",
        type: "error",
      });
      return;
    }

    await applyLimitsPayload(
      { action: "set_items_limit", freeItemsLimit: quota },
      `Quota de ${quota} article(s) sans commission activé`
    );
  }

  async function handleResetLimits() {
    setFreeUntilInput("");
    await applyLimitsPayload(
      { action: "reset" },
      "Exonérations de commission réinitialisées"
    );
  }

  const [freeBoostCreditsInput, setFreeBoostCreditsInput] = useState("0");
  const [boostSaving, setBoostSaving] = useState(false);

  async function handleSaveBoostCredits() {
    if (!id) return;
    const credits = Number(freeBoostCreditsInput);
    if (!Number.isInteger(credits) || credits < 0) {
      setToast({
        message: "Indique un nombre entier de crédits boost (>= 0)",
        type: "error",
      });
      return;
    }

    setBoostSaving(true);
    try {
      const res = await fetch(`/api/admin/partners/${id}/boost-credits`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ freeBoostCredits: credits }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({
          message: data?.error || "Erreur lors de la mise à jour des boosts gratuits",
          type: "error",
        });
      } else {
        setToast({
          message: `${credits} crédit(s) boost gratuit(s) enregistré(s)`,
          type: "success",
        });
        await refreshPartner();
      }
    } finally {
      setBoostSaving(false);
    }
  }

  function openModal(type: string) {
    setActionType(type);
    setModalOpen(true);
  }

  async function confirmAction() {
    if (!actionType) return;

    setProcessing(true);

    let endpoint = `/api/admin/partners/${id}`;
    let method = "PATCH";
    let body: any = null;

    if (
      ["approved", "active", "paused", "banned", "rejected", "pending"].includes(
        actionType
      )
    ) {
      body = JSON.stringify({ status: actionType });
    }

    if (actionType === "delete") {
      method = "DELETE";
    }

    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body && { body }),
    });

    if (res.ok) {
      setToast({ message: "Action effectuée", type: "success" });

      if (actionType === "delete") {
        window.location.href = "/admin/partners";
        return;
      }

      if (body) {
        const newStatus = JSON.parse(body).status;
        setPartner((prev) => (prev ? { ...prev, status: newStatus } : prev));
      }
    } else {
      setToast({ message: "Erreur lors de l'action", type: "error" });
    }

    setProcessing(false);
    setModalOpen(false);
  }

  async function updateVatAction(action: "confirm_manual" | "request_correction") {
    if (!partner?.id) return;
    setProcessing(true);
    try {
      const res = await fetch(`/api/admin/partners/${partner.id}/vat`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setToast({
          message:
            action === "confirm_manual"
              ? "TVA confirmée manuellement"
              : "Demande de correction TVA envoyée",
          type: "success",
        });
        const updated = await fetch(`/api/admin/partners/${partner.id}`).then((r) => r.json());
        setPartner(updated);
      } else {
        setToast({
          message: data?.error || data?.message || "Action TVA refusée",
          type: "error",
        });
      }
    } catch {
      setToast({ message: "Erreur réseau lors de l'action TVA", type: "error" });
    } finally {
      setProcessing(false);
    }
  }
  async function updateKYC(newStatus: "approved" | "rejected") {
    setProcessing(true);

    const res = await fetch(`/api/admin/partners/${id}/kyc`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: newStatus,
        adminComment,
      }),
    });

    if (res.ok) {
      setToast({ message: "KYC mis à jour", type: "success" });
      const updated = await res.json();
      setKyc(updated);

      setPartner((prev) =>
        prev
          ? {
              ...prev,
              status: newStatus === "approved" ? "approved" : "rejected",
            }
          : prev
      );
    } else {
      setToast({ message: "Erreur lors de la mise à jour KYC", type: "error" });
    }

    setProcessing(false);
  }

  if (loading) return <p>Chargement...</p>;
  if (!partner) return <p>Partenaire introuvable.</p>;

  const statusColors: Record<string, string> = {
    approved: "bg-green-100 text-green-700",
    active: "bg-green-200 text-green-800",
    paused: "bg-yellow-100 text-yellow-700",
    banned: "bg-red-100 text-red-700",
    pending: "bg-gray-100 text-gray-700",
    rejected: "bg-red-200 text-red-800",
  };

  const now = new Date();
  const freeUntilDate = partner.freeUntil ? new Date(partner.freeUntil) : null;
  const periodActive = freeUntilDate !== null && freeUntilDate > now;

  const activeQuota = Number(
    partner.freeItemsLimit ?? partner.freeProductLimit ?? 0
  );
  const usedQuota = Number(partner.freeItemsUsed ?? 0);
  const remainingQuota = Math.max(0, activeQuota - usedQuota);
  const commissionPct =
    Math.round((partner.commissionRate ?? 0.12) * 100 * 100) / 100;

  return (
    <div className="max-w-3xl mx-auto py-10 space-y-8">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <Link href="/admin/partners" className="text-blue-600 hover:underline">
        ← Retour
      </Link>

      <h1 className="text-2xl font-bold">Partenaire #{partner.id}</h1>

      <Link
        href={`/partner/dashboard?asAdmin=1&partnerId=${partner.id}`}
        className="inline-block px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
      >
        👁️ Voir comme ce partenaire
      </Link>

      <ConfirmModal
        open={modalOpen}
        onClose={() => !processing && setModalOpen(false)}
        onConfirm={confirmAction}
        title="Confirmation"
        message={
          processing ? "Traitement en cours..." : "Confirmer cette action ?"
        }
      />

      {/* Offre & abonnement partenaire (Bronze / Argent / Gold sur accord) */}
      <div className="space-y-4 bg-white p-6 shadow rounded">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">
            Offre &amp; abonnement partenaire
          </h2>
          <span className="text-sm text-gray-600">
            Offre active :{" "}
            <strong>
              {partner.offer?.name ||
                (partner.offerId === "gold"
                  ? "Offre Gold"
                  : partner.offerId === "argent"
                  ? "Offre Argent"
                  : "Offre Bronze")}
            </strong>
          </span>
        </div>

        <p className="text-sm text-gray-600">
          L&apos;offre Gold est attribuée uniquement après accord de Locaplux.
          Le taux de commission ci-dessous s&apos;applique sur le prix des
          articles vendus (hors transport).
        </p>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Offre</label>
            <select
              value={selectedOfferId}
              onChange={(e) => handleOfferSelectChange(e.target.value)}
              className="border rounded px-3 py-1.5 text-sm bg-white"
            >
              <option value="bronze">Offre Bronze (0 €/mois — 12 %)</option>
              <option value="argent">
                Offre Argent (99 € HTVA/mois — 10 %)
              </option>
              <option value="gold">
                Offre Gold (Sur mesure — accord Locaplux)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Taux de commission HTVA (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={customCommissionPct}
              onChange={(e) => setCustomCommissionPct(e.target.value)}
              className="w-32 border rounded px-2.5 py-1.5 text-sm"
            />
          </div>

          <button
            type="button"
            disabled={offerSaving}
            onClick={handleSaveOffer}
            className="px-4 py-1.5 bg-black text-white rounded hover:bg-gray-800 text-sm disabled:opacity-50"
          >
            {offerSaving ? "Enregistrement..." : "Enregistrer l'offre"}
          </button>
        </div>
      </div>

              {selectedOfferId === "gold" && (
          <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 space-y-1">
            <p className="font-semibold">Avantages Gold (négociés / grands comptes) :</p>
            <p>Mises en avant incluses • Support prioritaire niveau 2 • Accompagnement dédié • Commission négociée selon volume &amp; taux de réussite.</p>
          </div>
        )}

      {/* Gratuité des commissions de vente (au coup par coup) */}
      <div className="space-y-4 bg-white p-6 shadow rounded">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">
            Gratuité des commissions de vente
          </h2>
          <span className="text-sm text-gray-600">
            Taux normal : <strong>{commissionPct} %</strong>
          </span>
        </div>

        <p className="text-sm text-gray-600">
          L&apos;insertion des produits reste gratuite hors boosts. Cette section
          exonère uniquement la commission Locaplux lors de la vente, au coup par
          coup, par période ou par nombre d&apos;articles vendus.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded text-sm">
          <div>
            <span className="text-gray-500 block">Période gratuite</span>
            {periodActive && freeUntilDate ? (
              <span className="font-medium text-green-700">
                Active jusqu&apos;au {freeUntilDate.toLocaleDateString()}
              </span>
            ) : (
              <span className="text-gray-700">Inactive</span>
            )}
          </div>
          <div>
            <span className="text-gray-500 block">Quota d&apos;articles</span>
            <span className="font-medium">
              {activeQuota > 0
                ? `${remainingQuota} restant(s) sur ${activeQuota} (${usedQuota} utilisé(s))`
                : "Aucun quota actif"}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block">Dernière durée</span>
            <span className="font-medium">
              {partner.freeDaysLimit ? `${partner.freeDaysLimit} jour(s)` : "—"}
            </span>
          </div>
        </div>

        {/* Option 1 : Durée en jours ou date de fin */}
        <div className="border-t pt-4 space-y-2">
          <label className="block text-sm font-medium">
            Option 1 — Offrir la commission pendant une période
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-xs text-gray-500 mb-1">
                Nombre de jours
              </span>
              <input
                type="number"
                min={1}
                value={daysInput}
                onChange={(e) => setDaysInput(e.target.value)}
                className="w-28 border rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <span className="block text-xs text-gray-500 mb-1">
                Ou date de fin précise (optionnel)
              </span>
              <input
                type="datetime-local"
                value={freeUntilInput}
                onChange={(e) => setFreeUntilInput(e.target.value)}
                className="border rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={limitsSaving}
              onClick={handleSetPeriod}
              className="px-3.5 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50"
            >
              Appliquer la période
            </button>
          </div>
        </div>

        {/* Option 2 : Quota d'articles exonérés */}
        <div className="border-t pt-4 space-y-2">
          <label className="block text-sm font-medium">
            Option 2 — Offrir la commission sur un nombre d&apos;articles vendus
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-xs text-gray-500 mb-1">
                Nombre d&apos;articles sans commission
              </span>
              <input
                type="number"
                min={0}
                value={itemsLimitInput}
                onChange={(e) => setItemsLimitInput(e.target.value)}
                className="w-36 border rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={limitsSaving}
              onClick={handleSetItemsQuota}
              className="px-3.5 py-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm disabled:opacity-50"
            >
              Définir le quota d&apos;articles
            </button>
          </div>
        </div>

                {/* Boosts gratuits */}
        <div className="border-t pt-4 space-y-2">
          <label className="block text-sm font-medium">
            Option 3 — Offrir des crédits boost gratuits (toutes offres confondues)
          </label>
          <p className="text-xs text-gray-500">
            Crédits actuellement disponibles : <strong>{Number(partner.freeBoostCredits ?? 0)}</strong>
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-xs text-gray-500 mb-1">
                Nombre de crédits boost gratuits
              </span>
              <input
                type="number"
                min={0}
                step={1}
                value={freeBoostCreditsInput}
                onChange={(e) => setFreeBoostCreditsInput(e.target.value)}
                className="w-32 border rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={boostSaving}
              onClick={handleSaveBoostCredits}
              className="px-3.5 py-1.5 bg-purple-700 text-white rounded hover:bg-purple-800 text-sm disabled:opacity-50"
            >
              {boostSaving ? "Enregistrement..." : "Enregistrer les boosts gratuits"}
            </button>
          </div>
        </div>

        {/* Réinitialisation */}
        <div className="border-t pt-4 flex justify-end">
          <button
            type="button"
            disabled={limitsSaving}
            onClick={handleResetLimits}
            className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded hover:bg-gray-100 text-sm disabled:opacity-50"
          >
            Réinitialiser l&apos;exonération
          </button>
        </div>
      </div>

      {/* Infos partenaires */}
      <div className="space-y-2 bg-white p-6 shadow rounded">
        <p><span className="font-semibold">Nom public :</span> {partner.publicName || "—"}</p>
        <p><span className="font-semibold">Entreprise :</span> {partner.company || "—"}</p>

        <p><span className="font-semibold">Nom :</span> {partner.firstName} {partner.lastName}</p>
        <p><span className="font-semibold">Email :</span> {partner.email}</p>

        <p>
          <span className="font-semibold">Téléphone :</span>{" "}
          {partner.phonePrefix} {partner.phone}
        </p>

        <p><span className="font-semibold">TVA :</span> {partner.vat || "—"}</p>

        {partner.vat && (
          <p>
            <span className="font-semibold">Statut TVA :</span>{" "}
            {partner.vatCheckFailed === false && (
              <span className="px-3 py-1 rounded text-sm bg-green-100 text-green-700">
                TVA valide
              </span>
            )}

            {partner.vatCheckFailed === true && (
              <span className="px-3 py-1 rounded text-sm bg-red-100 text-red-700">
                TVA invalide
              </span>
            )}

            {(partner.vatCheckFailed === null ||
              partner.vatCheckFailed === undefined) && (
              <span className="px-3 py-1 rounded text-sm bg-yellow-100 text-yellow-700">
                TVA non vérifiée
              </span>
            )}
          </p>
        )}

        <button
          onClick={async () => {
            const res = await fetch(`/api/admin/partners/${partner.id}/vat`);
            const data = await res.json();

            setToast({
              message: data.message,
              type: data.status === "valid" ? "success" : "error",
            });

            const updated = await fetch(`/api/admin/partners/${partner.id}`).then(r => r.json());
            setPartner(updated);
          }}
          className="mt-2 px-3 py-1.5 bg-black text-white rounded hover:bg-gray-800 text-sm"
        >
          Vérifier TVA maintenant
        </button>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={() => updateVatAction("confirm_manual")}
            className="px-3 py-1.5 bg-emerald-700 text-white rounded hover:bg-emerald-800 disabled:opacity-50 text-sm"
          >
            Valider TVA manuellement
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => updateVatAction("request_correction")}
            className="px-3 py-1.5 bg-amber-700 text-white rounded hover:bg-amber-800 disabled:opacity-50 text-sm"
          >
            Demander correction TVA
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={() => ("approve")}
            className="px-3 py-1.5 bg-emerald-700 text-white rounded hover:bg-emerald-800 disabled:opacity-50 text-sm"
          >
            Valider TVA manuellement
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => ("reject")}
            className="px-3 py-1.5 bg-red-700 text-white rounded hover:bg-red-800 disabled:opacity-50 text-sm"
          >
            Invalider TVA
          </button>
        </div>

        <p><span className="font-semibold">Site web :</span> {partner.website || "—"}</p>

        <p className="mt-3">
          <span className="font-semibold">Adresse :</span><br />
          {partner.street && (
            <>
              {partner.street} {partner.number}
              <br />
            </>
          )}
          {partner.postal} {partner.city}
          <br />
          {partner.country}
        </p>

        <p className="mt-3">
          <span className="font-semibold">Statut :</span>{" "}
          <span className={`px-3 py-1 rounded text-sm ${statusColors[partner.status ?? "pending"]}`}>
            {partner.status}
          </span>
        </p>
      </div>

      {/* Actions statut */}
      <div className="space-x-3 bg-white p-6 shadow rounded">
        {partner.status !== "approved" && (
          <button
            disabled={processing || (partner.vatCheckFailed === true && !partner.vatManualOverride)}
            title={partner.vatCheckFailed === true && !partner.vatManualOverride ? "TVA invalide : confirmez manuellement avant approbation" : undefined}
            onClick={() => openModal("approved")}
            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
          >
            Approuver
          </button>
        )}

        {partner.status !== "paused" && (
          <button
            disabled={processing}
            onClick={() => openModal("paused")}
            className="px-3 py-1 bg-yellow-600 text-white rounded hover:bg-yellow-700"
          >
            Mettre en pause
          </button>
        )}

        {partner.status !== "banned" && (
          <button
            disabled={processing}
            onClick={() => openModal("banned")}
            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Bannir
          </button>
        )}
      </div>

      {/* Produits */}
      <div className="space-y-4 bg-white p-6 shadow rounded">
        <h2 className="text-xl font-semibold">Produits du partenaire</h2>

        {partner.products?.length === 0 && (
          <p>Aucun produit pour ce partenaire.</p>
        )}

        {partner.products?.map((product) => (
          <div key={product.id} className="border p-4 rounded">
            <p><strong>Nom :</strong> {product.name}</p>
            <p><strong>Statut :</strong> {product.status}</p>
            <p><strong>Prix :</strong> {product.price ?? product.prix_locaplux ?? product.prix_achat ?? product.prix_normal ?? "—"} €</p>

            <Link
              href={`/admin/products/${product.id}`}
              className="text-blue-600 underline"
            >
              Voir le produit
            </Link>
          </div>
        ))}
      </div>

      {/* KYC */}
      <div className="space-y-4 bg-white p-6 shadow rounded">
        <h2 className="text-xl font-semibold">Documents KYC</h2>

        {Array.isArray(kyc?.documents) && kyc.documents.length > 0 ? (
          <ul className="list-disc ml-6">
            {kyc.documents.map((doc, i) => (
              <li key={i}>
                <a
                  href={doc}
                  target="_blank"
                  className="text-blue-600 hover:underline"
                >
                  Document {i + 1}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p>Aucun document envoyé.</p>
        )}

        <textarea
          placeholder="Commentaire admin (optionnel)"
          className="w-full border p-2 rounded"
          value={adminComment}
          onChange={(e) => setAdminComment(e.target.value)}
        />

        <div className="space-x-3">
          <button
            disabled={processing}
            onClick={() => updateKYC("approved")}
            className="px-3 py-1 bg-green-600 text-white rounded"
          >
            Approuver KYC
          </button>

          <button
            disabled={processing}
            onClick={() => updateKYC("rejected")}
            className="px-3 py-1 bg-red-600 text-white rounded"
          >
            Rejeter KYC
          </button>
        </div>
      </div>

      {/* Logs admin */}
      <div className="space-y-4 bg-white p-6 shadow rounded">
        <h2 className="text-xl font-semibold">Historique des actions admin</h2>

        {logs.length === 0 && <p>Aucune action enregistrée.</p>}

        {logs.map((log) => (
          <div key={log.id} className="border p-3 rounded">
            <p>
              <strong>Action :</strong> {log.action}
            </p>
            {log.comment && (
              <p>
                <strong>Commentaire :</strong> {log.comment}
              </p>
            )}
            <p>
              <strong>Admin :</strong>{" "}
              {log.admin?.name || log.admin?.email || "Admin inconnu"}
            </p>
            <p className="text-sm text-gray-500">
              {new Date(log.createdAt).toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}