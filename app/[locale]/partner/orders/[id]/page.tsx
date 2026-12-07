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
            items: Array.isArray(data.order?.items) ? data.order.items : prev?.items ?? [],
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
            Détails complets de la commande et gestion de la livraison.
          </p>
        </header>

        {/* LIVRAISON */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Livraison</h2>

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

        {/* CLIENT */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Client</h2>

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
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Articles</h2>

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