"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface OrderItem {
  id: string;
  quantity: number;
  price: number;
  product?: {
    id?: string;
    name?: string;
    images?: string[];
  } | null;
}

interface PartnerInfo {
  publicName?: string | null;
  email?: string | null;
}

interface Order {
  id: string;
  createdAt: string;
  status: string;
  total: number;
  street?: string | null;
  number?: string | null;
  postal?: string | null;
  city?: string | null;
  country?: string | null;
  partnerId?: string | null;
  partner?: PartnerInfo | null;
  items?: OrderItem[] | null;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  shipped: "Expédiée",
  delivered: "Livrée",
  cancelled: "Annulée",
};

const STATUS_STYLES: Record<string, string> = {
  confirmed: "bg-green-100 text-green-700",
  shipped: "bg-blue-100 text-blue-700",
  delivered: "bg-purple-100 text-purple-700",
  cancelled: "bg-red-100 text-red-700",
  pending: "bg-yellow-100 text-yellow-700",
};

function extractOrdersList(payload: unknown): Order[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Order => Boolean(item && typeof item === "object" && "id" in item));
  }
  if (payload && typeof payload === "object" && "orders" in payload) {
    const nested = (payload as { orders?: unknown }).orders;
    if (Array.isArray(nested)) {
      return nested.filter((item): item is Order => Boolean(item && typeof item === "object" && "id" in item));
    }
  }
  return [];
}

export default function AccountOrdersPage() {
  const params = useParams<{ locale?: string }>();
  const locale = typeof params?.locale === "string" && params.locale.length > 0 ? params.locale : "fr";

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      setErrorMessage(null);

      try {
        const res = await fetch("/api/orders", { cache: "no-store" });
        const data: unknown = await res.json().catch(() => null);

        if (!active) return;

        if (!res.ok) {
          const apiError =
            data && typeof data === "object" && "error" in data && typeof (data as { error?: unknown }).error === "string"
              ? (data as { error: string }).error
              : "Impossible de charger vos commandes.";
          setErrorMessage(apiError);
          setOrders([]);
          return;
        }

        setOrders(extractOrdersList(data));
      } catch (err) {
        if (!active) return;
        console.error("Erreur chargement commandes:", err);
        setErrorMessage("Une erreur réseau est survenue lors du chargement des commandes.");
        setOrders([]);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadOrders();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="py-20 text-center text-gray-600">
        Chargement de vos commandes...
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">
          Impossible d&apos;afficher vos commandes
        </h1>
        <p className="text-gray-600 mb-6">{errorMessage}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 bg-black text-white rounded-lg hover:bg-gray-900 transition"
        >
          Réessayer
        </button>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">
          Aucune commande pour le moment
        </h1>
        <p className="text-gray-600 mb-6">
          Vos commandes passées sur Locaplux apparaîtront ici.
        </p>
        <Link
          href={`/${locale}`}
          className="inline-block px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-900 transition"
        >
          Découvrir le catalogue
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-10 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#1A3A5F]">Mes commandes</h1>
        <span className="text-sm text-gray-500">
          {orders.length} {orders.length > 1 ? "commandes" : "commande"}
        </span>
      </div>

      <div className="space-y-6">
        {orders.map((order) => {
          const items = Array.isArray(order.items) ? order.items : [];
          const statusKey = order.status && STATUS_LABELS[order.status] ? order.status : "pending";
          const formattedDate = order.createdAt
            ? new Date(order.createdAt).toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })
            : "Date indisponible";
          const singleProductId =
            items.length === 1 && items[0]?.product?.id ? items[0].product.id : "";
          const retractationHref = singleProductId
            ? `/${locale}/retractation?orderId=${encodeURIComponent(order.id)}&productId=${encodeURIComponent(singleProductId)}`
            : `/${locale}/retractation?orderId=${encodeURIComponent(order.id)}`;

          return (
            <div
              key={order.id}
              className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Commande #{order.id}
                  </h2>
                  <p className="text-sm text-gray-500">Passée le {formattedDate}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`px-3.5 py-1 rounded-full text-xs font-medium ${
                      STATUS_STYLES[statusKey] ?? STATUS_STYLES.pending
                    }`}
                  >
                    {STATUS_LABELS[statusKey]}
                  </span>

                  <Link
                    href={retractationHref}
                    className="px-3.5 py-2 text-xs font-medium border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-100 transition"
                  >
                    Se rétracter en ligne
                  </Link>

                  {order.partnerId && (
                    <Link
                      href={`/${locale}/messages/start?partner=${encodeURIComponent(order.partnerId)}`}
                      className="px-3.5 py-2 text-xs font-medium border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-100 transition"
                    >
                      Contacter le vendeur
                    </Link>
                  )}

                  <Link
                    href={`/${locale}/account/orders/${order.id}`}
                    className="px-4 py-2 text-sm font-medium bg-[#1A3A5F] text-white rounded-lg hover:opacity-95 transition"
                  >
                    Voir le détail
                  </Link>
                </div>
              </div>

              {items.length > 0 && (
                <div className="space-y-3">
                  {items.map((item) => {
                    const imageUrl =
                      Array.isArray(item.product?.images) && typeof item.product.images[0] === "string"
                        ? item.product.images[0]
                        : "";
                    const productName = item.product?.name ?? "Produit indisponible";
                    const unitPrice = typeof item.price === "number" ? item.price : 0;
                    const qty = typeof item.quantity === "number" ? item.quantity : 1;

                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-4 text-sm"
                      >
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={productName}
                            className="w-14 h-14 rounded-lg object-contain bg-gray-100 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-gray-100 flex items-center justify-center text-xs text-gray-400 shrink-0">
                            Image
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 truncate">
                            {productName}
                          </p>
                          <p className="text-gray-500">Quantité : {qty}</p>
                        </div>

                        <p className="font-semibold text-gray-900 shrink-0">
                          {unitPrice * qty} €
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-gray-100 text-sm">
                <div className="text-gray-600">
                  {order.partner?.publicName ? (
                    <span>Vendeur : {order.partner.publicName}</span>
                  ) : (
                    <span>Vendeur Locaplux</span>
                  )}
                </div>

                <div className="text-base font-semibold text-gray-900">
                  Total : {typeof order.total === "number" ? order.total : 0} €
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
