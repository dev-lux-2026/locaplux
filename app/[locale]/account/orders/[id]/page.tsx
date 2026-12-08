"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

interface OrderItem {
  id: string;
  quantity?: number | null;
  price?: number | null;
  product?: {
    name?: string | null;
    images?: string[] | null;
  } | null;
}

interface ClientOrder {
  id: string;
  createdAt: string;
  deliveryStatus?: string | null;
  deliveryMode?: string | null;
  deliveryDistance?: number | string | null;
  deliveryPrice?: number | string | null;
  street?: string | null;
  number?: string | null;
  postal?: string | null;
  city?: string | null;
  country?: string | null;
  total?: number | string | null;
  items?: OrderItem[] | null;
}

const DELIVERY_LABELS: Record<string, string> = {
  pending_delivery: "En livraison",
  delivered: "Livrée",
  cancelled: "Annulée",
};

const DELIVERY_COLORS: Record<string, string> = {
  pending_delivery:
    "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  delivered:
    "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  cancelled:
    "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

export default function ClientOrderDetailsPage() {
  const params = useParams<{ id?: string; locale?: string }>();
  const router = useRouter();

  const id = typeof params?.id === "string" ? params.id : "";
  const locale =
    typeof params?.locale === "string" && params.locale.length > 0
      ? params.locale
      : "fr";

  const [order, setOrder] = useState<ClientOrder | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!id) {
      setOrder(null);
      setLoading(false);
      return;
    }

    let active = true;

    async function fetchOrderDetail() {
      setLoading(true);
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const data: unknown = await res.json().catch(() => null);

        if (!active) return;

        if (!res.ok || !data || typeof data !== "object") {
          setOrder(null);
          return;
        }

        if ("error" in data && (data as { error?: unknown }).error) {
          setOrder(null);
          return;
        }

        const candidate = data as ClientOrder;
        if (typeof candidate.id !== "string" || !candidate.id) {
          setOrder(null);
          return;
        }

        setOrder(candidate);
      } catch (err) {
        if (!active) return;
        console.error("Erreur chargement détail commande:", err);
        setOrder(null);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchOrderDetail();

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600 dark:text-gray-300">
        Chargement…
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600 dark:text-gray-300">
        Commande introuvable.
      </div>
    );
  }

  const deliveryStatus =
    typeof order.deliveryStatus === "string" &&
    DELIVERY_LABELS[order.deliveryStatus]
      ? order.deliveryStatus
      : "pending_delivery";

  const items = Array.isArray(order.items) ? order.items : [];
  const formattedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString("fr-FR")
    : "Date indisponible";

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
            Passée le {formattedDate}
          </p>
        </header>

        {/* STATUT LIVRAISON */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Statut de la livraison
          </h2>

          <span
            className={`inline-block px-4 py-2 rounded-full text-sm font-medium ${
              DELIVERY_COLORS[deliveryStatus] ??
              DELIVERY_COLORS.pending_delivery
            }`}
          >
            {DELIVERY_LABELS[deliveryStatus]}
          </span>

          {/* TIMELINE */}
          <div className="mt-4 space-y-3 text-sm text-gray-700 dark:text-gray-300">
            <p>• Commande confirmée</p>
            <p>• Préparation en cours</p>
            <p
              className={
                deliveryStatus !== "pending_delivery" ? "text-green-500" : ""
              }
            >
              • En livraison
            </p>
            <p
              className={deliveryStatus === "delivered" ? "text-green-500" : ""}
            >
              • Livrée
            </p>
          </div>
        </section>

        {/* LIVRAISON */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-2">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Livraison
          </h2>

          <p className="text-gray-700 dark:text-gray-300">
            Mode : <strong>{order.deliveryMode ?? "Standard"}</strong>
          </p>

          <p className="text-gray-700 dark:text-gray-300">
            Distance : <strong>{order.deliveryDistance ?? 0} km</strong>
          </p>

          <p className="text-gray-700 dark:text-gray-300">
            Prix livraison : <strong>{order.deliveryPrice ?? 0} €</strong>
          </p>
        </section>

        {/* ADRESSE */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-2">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Adresse de livraison
          </h2>

          <p className="text-gray-700 dark:text-gray-300">
            {order.street ?? ""} {order.number ?? ""}
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            {order.postal ?? ""} {order.city ?? ""}
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            {order.country ?? ""}
          </p>
        </section>

        {/* ARTICLES */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Articles
          </h2>

          <div className="space-y-4">
            {items.map((item) => {
              const name = item.product?.name ?? "Article";
              const qty = typeof item.quantity === "number" ? item.quantity : 1;
              const price = typeof item.price === "number" ? item.price : 0;

              return (
                <div
                  key={item.id}
                  className="flex justify-between border-b border-gray-100 dark:border-white/10 pb-4"
                >
                  <span className="text-gray-800 dark:text-gray-200">
                    {name} × {qty}
                  </span>

                  <span className="font-semibold text-gray-900 dark:text-white">
                    {price * qty} €
                  </span>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-gray-200 dark:border-white/10 flex justify-between">
            <span className="text-gray-600 dark:text-gray-400">Total</span>
            <span className="text-xl font-semibold text-gray-900 dark:text-white">
              {order.total ?? 0} €
            </span>
          </div>
        </section>

        {/* RETOUR */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => router.push(`/${locale}/account/orders`)}
            className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-white/10 text-gray-700 dark:text-gray-300 text-sm hover:bg-gray-100 dark:hover:bg-[#1A1A1C] transition"
          >
            Retour
          </button>
        </div>
      </div>
    </div>
  );
}