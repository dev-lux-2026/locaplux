"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";

export default function PartnerOrderDetailsPage() {
  const params = useParams<{ locale?: string; id?: string }>();
  const router = useRouter();
  const locale = params?.locale || "fr";
  const id = params?.id;

  const [order, setOrder] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  // États du module Remboursements & Avoirs (total & partiel)
  const [refundMode, setRefundMode] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState<string>("");
  const [refundReason, setRefundReason] = useState<string>("");
  const [restoreStock, setRestoreStock] = useState<boolean>(true);
  const [refunding, setRefunding] = useState(false);
  const [refundFeedback, setRefundFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const deliveryLabels: Record<string, string> = {
    pending: "En attente",
    confirmed: "Confirmée",
    pending_delivery: "En livraison",
    shipped: "Expédiée",
    delivered: "Livrée",
    cancelled: "Annulée",
  };

  const deliveryColors: Record<string, string> = {
    pending:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
    confirmed:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    pending_delivery:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
    shipped:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
    delivered:
      "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
    cancelled:
      "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  };

  const loadOrder = useCallback(async () => {
    if (!id) {
      setErrorMsg("Identifiant de commande manquant.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/partner/orders/${id}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (!res.ok) {
        setOrder(null);
        setErrorMsg(data?.error || "Impossible de charger la commande.");
      } else {
        setOrder(data);
      }
    } catch {
      setOrder(null);
      setErrorMsg("Erreur réseau lors du chargement de la commande.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  async function markDelivered() {
    if (!id) return;
    setUpdating(true);

    try {
      const res = await fetch(`/api/partner/orders/${id}/delivery`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      });

      const data = await res.json();

      if (res.ok) {
        if (data?.order) {
          setOrder((prev: any) => ({
            ...prev,
            ...data.order,
            items: Array.isArray(data.order?.items)
              ? data.order.items
              : prev?.items ?? [],
          }));
        } else {
          await loadOrder();
        }
      } else {
        alert(data?.error || "Erreur lors de la mise à jour");
      }
    } catch {
      alert("Erreur réseau lors de la mise à jour");
    } finally {
      setUpdating(false);
    }
  }

  async function handleRefundSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!id || refunding) return;

    setRefundFeedback(null);

    const parsedPartial =
      refundMode === "partial"
        ? Number(String(partialAmount).replace(",", "."))
        : undefined;

    if (refundMode === "partial") {
      if (
        typeof parsedPartial !== "number" ||
        !Number.isFinite(parsedPartial) ||
        parsedPartial <= 0
      ) {
        setRefundFeedback({
          type: "error",
          message: "Veuillez saisir un montant partiel valide en euros.",
        });
        return;
      }
    }

    const confirmLabel =
      refundMode === "full"
        ? `Confirmer le remboursement TOTAL de cette commande (${order.total} €) ?`
        : `Confirmer le remboursement PARTIEL de ${parsedPartial?.toFixed(2)} € ?`;

    if (!window.confirm(confirmLabel)) {
      return;
    }

    setRefunding(true);

    try {
      const res = await fetch(`/api/orders/${id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(refundMode === "partial" ? { amount: parsedPartial } : {}),
          ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
          restoreStock,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setRefundFeedback({
          type: "error",
          message: data?.error || "Impossible d'effectuer le remboursement.",
        });
      } else {
        setRefundFeedback({
          type: "success",
          message: `Remboursement de ${Number(
            data?.refund?.amount ?? parsedPartial ?? order.total
          ).toFixed(2)} € effectué${
            data?.creditNote?.id ? ` (Avoir #${data.creditNote.id})` : ""
          }.`,
        });
        setPartialAmount("");
        setRefundReason("");
        await loadOrder();
      }
    } catch {
      setRefundFeedback({
        type: "error",
        message: "Erreur réseau lors du remboursement.",
      });
    } finally {
      setRefunding(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-[#0B0B0C]">
        Chargement de la commande…
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-[#0B0B0C] px-4">
        <p>{errorMsg || "Commande introuvable."}</p>
        <button
          onClick={() => router.push(`/${locale}/partner/orders`)}
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 text-sm hover:bg-gray-100 dark:hover:bg-[#1A1A1C] transition"
        >
          Retour aux commandes
        </button>
      </div>
    );
  }

  const currentStatus: string = order.status || order.deliveryStatus || "pending";
  const items = Array.isArray(order.items) ? order.items : [];
  const canRefund = currentStatus !== "pending" && currentStatus !== "cancelled";

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C]">
      <div className="max-w-4xl mx-auto py-12 px-4 lg:px-0 space-y-10">
        {/* HEADER */}
        <header>
          <p className="text-xs font-medium tracking-[0.2em] text-gray-500 dark:text-gray-400 uppercase">
            Locaplux • Commande
          </p>

          <h1 className="mt-2 text-3xl lg:text-4xl font-semibold text-gray-900 dark:text-white">
            Commande #{order.id}
          </h1>

          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
            Détails complets de la commande, gestion de la livraison et remboursements.
          </p>
        </header>

        {/* LIVRAISON */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Livraison
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span
              className={`px-4 py-2 rounded-full text-sm font-medium ${
                deliveryColors[currentStatus] ||
                "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300"
              }`}
            >
              {deliveryLabels[currentStatus] || currentStatus}
            </span>

            {order.deliveryMode && (
              <span className="text-gray-500 dark:text-gray-400 text-sm">
                Mode : {order.deliveryMode}
              </span>
            )}
          </div>

          {order.deliveryDistance != null && (
            <p className="text-gray-700 dark:text-gray-300">
              Distance : <strong>{order.deliveryDistance} km</strong>
            </p>
          )}

          {order.deliveryPrice != null && (
            <p className="text-gray-700 dark:text-gray-300">
              Prix livraison : <strong>{order.deliveryPrice} €</strong>
            </p>
          )}

          {currentStatus !== "delivered" && currentStatus !== "cancelled" && (
            <button
              onClick={markDelivered}
              disabled={updating}
              className="mt-4 px-5 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 transition disabled:opacity-50"
            >
              {updating ? "Mise à jour..." : "Marquer comme livrée"}
            </button>
          )}
        </section>

        {/* REMBOURSEMENTS & AVOIRS (RESPONSABILITÉ PARTENAIRE) */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-5 shadow-sm">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Remboursements & retours
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Le remboursement (total ou partiel) est à la charge du partenaire, inverse la part correspondante sur votre transfert et génère un avoir de commission.
            </p>
          </div>

          {refundFeedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm ${
                refundFeedback.type === "success"
                  ? "bg-green-50 text-green-800 border border-green-200 dark:bg-green-950/40 dark:text-green-200 dark:border-green-800/50"
                  : "bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-800/50"
              }`}
            >
              {refundFeedback.message}
            </div>
          )}

          {canRefund ? (
            <form onSubmit={handleRefundSubmit} className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setRefundMode("full")}
                  className={`px-4 py-2 rounded-xl text-sm font-medium border transition ${
                    refundMode === "full"
                      ? "bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-black dark:border-white"
                      : "bg-transparent text-gray-700 dark:text-gray-300 border-gray-300 dark:border-white/15"
                  }`}
                >
                  Remboursement total ({order.total} €)
                </button>

                <button
                  type="button"
                  onClick={() => setRefundMode("partial")}
                  className={`px-4 py-2 rounded-xl text-sm font-medium border transition ${
                    refundMode === "partial"
                      ? "bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-black dark:border-white"
                      : "bg-transparent text-gray-700 dark:text-gray-300 border-gray-300 dark:border-white/15"
                  }`}
                >
                  Remboursement partiel
                </button>
              </div>

              {refundMode === "partial" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Montant à rembourser (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={Number(order.total || 0)}
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder="Ex: 25.00"
                    className="w-full sm:w-64 rounded-xl border border-gray-300 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2 text-sm text-gray-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Motif (optionnel)
                </label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Ex: Retour client, article indisponible, geste commercial..."
                  className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-white dark:bg-[#141416] px-3.5 py-2 text-sm text-gray-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreStock}
                  onChange={(e) => setRestoreStock(e.target.checked)}
                  className="rounded border-gray-300 dark:border-white/20"
                />
                Recréditer automatiquement le stock des articles
              </label>

              <button
                type="submit"
                disabled={refunding}
                className="px-5 py-2.5 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition disabled:opacity-50"
              >
                {refunding
                  ? "Traitement du remboursement..."
                  : refundMode === "full"
                  ? "Effectuer le remboursement total"
                  : "Effectuer le remboursement partiel"}
              </button>
            </form>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Aucun remboursement disponible pour le statut actuel ({currentStatus}).
            </p>
          )}
        </section>

        {/* CLIENT */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Client
          </h2>

          <div className="space-y-1 text-gray-700 dark:text-gray-300">
            <p className="font-medium">
              {order.customerFirstName} {order.customerLastName}
            </p>
            <p>{order.customerEmail}</p>
            {order.customerPhone && <p>Téléphone : {order.customerPhone}</p>}
          </div>
        </section>

        {/* ADRESSE */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-2 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Adresse de livraison
          </h2>

          <p className="text-gray-700 dark:text-gray-300">
            {order.street} {order.number}
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            {order.postal} {order.city}
          </p>
          <p className="text-gray-700 dark:text-gray-300">{order.country}</p>
        </section>

        {/* ARTICLES */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Articles
          </h2>

          <div className="space-y-4">
            {items.map((item: any) => (
              <div
                key={item.id}
                className="flex justify-between border-b border-gray-100 dark:border-white/10 pb-4"
              >
                <span className="text-gray-800 dark:text-gray-200">
                  {item.product?.name ?? "Article"} × {item.quantity}
                </span>

                <span className="font-semibold text-gray-900 dark:text-white">
                  {(item.price ?? 0) * (item.quantity ?? 1)} €
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-gray-200 dark:border-white/10 flex justify-between">
            <span className="text-gray-600 dark:text-gray-400">Total</span>
            <span className="text-xl font-semibold text-gray-900 dark:text-white">
              {order.total} €
            </span>
          </div>
        </section>

        {/* RETOUR */}
        <div className="flex justify-end">
          <button
            onClick={() => router.push(`/${locale}/partner/orders`)}
            className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-white/10 text-gray-700 dark:text-gray-300 text-sm hover:bg-gray-100 dark:hover:bg-[#1A1A1C] transition"
          >
            Retour
          </button>
        </div>
      </div>
    </div>
  );
}