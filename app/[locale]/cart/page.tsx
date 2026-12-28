"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Container from "@/components/Container";
import {
  CART_UNRESERVED_WARNING,
  CartItem,
  getCart,
  saveCart,
  getCartSubtotal,
  getCartDeliveryTotal,
  getCartGrandTotal,
} from "@/lib/cart";

function getRowKey(item: CartItem, index: number) {
  return item.cartItemKey || `${item.id || item._id || "item"}-${index}`;
}

function getItemStock(item: CartItem): number | undefined {
  const raw = (item as any).stock;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.floor(raw));
  }
  return undefined;
}

export default function CartPage() {
  const router = useRouter();
  const params = useParams();
  const locale = String(params?.locale || "fr");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutError, setCheckoutError] = useState("");

  useEffect(() => {
    setCart(getCart());
    setLoading(false);
  }, []);

  const persistCart = (updated: CartItem[]) => {
    setCheckoutError("");
    setCart(updated);
    saveCart(updated);
  };

  const updateQuantity = (rowKey: string, delta: number) => {
    const updated = cart.map((item, idx) => {
      if (getRowKey(item, idx) === rowKey) {
        const stock = getItemStock(item);
        if (stock !== undefined && stock <= 0) {
          return item;
        }
        const maxStock = stock !== undefined && stock > 0 ? stock : 99;
        const newQty = Math.min(Math.max(1, item.quantity + delta), maxStock);
        return { ...item, quantity: newQty };
      }
      return item;
    });
    persistCart(updated);
  };

  const removeItem = (rowKey: string) => {
    const updated = cart.filter((item, idx) => getRowKey(item, idx) !== rowKey);
    persistCart(updated);
  };

  if (loading) return <p className="py-10 text-center">Chargement...</p>;

  const hasOutOfStockItem = cart.some((item) => { const syncItem = item as { unavailable?: boolean; unavailableReason?: string }; if (syncItem.unavailable) return true;
    const stock = getItemStock(item);
    return stock !== undefined && stock <= 0;
  });

  const subtotal = getCartSubtotal(cart);
  const deliveryTotal = getCartDeliveryTotal(cart);
  const grandTotal = getCartGrandTotal(cart);

  const goToCheckout = () => {
    if (cart.length === 0) return;
    if (hasOutOfStockItem) {
      setCheckoutError(
        "Un ou plusieurs articles de votre panier ne sont plus disponibles. Retirez-les avant de continuer."
      );
      return;
    }
    router.push(`/${locale}/checkout`);
  };

  const cartHasDelivery = cart.some((i: any) => i.deliveryMode === "delivery");
  const cartHasPickup = cart.some((i: any) => i.deliveryMode !== "delivery");
  const cartFulfillmentLabel =
    cartHasDelivery && cartHasPickup
      ? "Frais de livraison / retrait"
      : cartHasDelivery
        ? "Frais de livraison"
        : "Retrait sur place";

  return (
    <Container>
      <div className="py-10 grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* LISTE PRODUITS */}
        <div className="lg:col-span-2 space-y-6">
          <h1 className="text-3xl font-semibold text-gray-900 dark:text-white mb-4">
            Votre panier
          </h1>

          {cart.length === 0 && (
            <p className="text-gray-600 dark:text-gray-400">
              Votre panier est vide.
            </p>
          )}

          {cart.map((item, index) => {
            const rowKey = getRowKey(item, index);
            const imgSrc =
              (item as any).images?.[0] || item.image || "/placeholder.jpg";
            const isPickup = item.deliveryMode !== "delivery";
            const lineDelivery = isPickup ? 0 : Number(item.deliveryPrice || 0);
            const stock = getItemStock(item);
            const isOutOfStock = stock !== undefined && stock <= 0;
              const syncItem = item as { unavailable?: boolean; unavailableReason?: string };
              const isUnavailable = Boolean(syncItem.unavailable) || isOutOfStock;
              const unavailableLabel =
                syncItem.unavailableReason === "sold_out"
                  ? "Vendu / épuisé"
                  : syncItem.unavailableReason === "inactive"
                  ? "Annonce inactive"
                  : syncItem.unavailableReason === "insufficient_stock"
                  ? "Stock insuffisant"
                  : isOutOfStock
                  ? "Rupture de stock"
                  : null;
            const atMaxStock = stock !== undefined && stock > 0 && item.quantity >= stock;

            return (
              <div
                key={rowKey}
                className="flex gap-5 bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-2xl p-5 shadow-sm"
              >
                {/* IMAGE */}
                <div className="w-32 h-32 rounded-xl overflow-hidden bg-gray-100 dark:bg-[#1F1F22] shrink-0">
                  <img
                    src={imgSrc}
                    className="w-full h-full object-contain"
                    alt={item.name}
                  />
                </div>

                {/* INFO */}
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                      {item.name}
                    </h2>

                    <p className="text-gray-700 dark:text-gray-300 mt-1">
                      {item.price} × {item.quantity} ={" "}
                      <strong>{item.price * item.quantity} €</strong>
                    </p>

                    <div className="mt-2 text-xs">
                      {isPickup ? (
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300 font-medium">
                          Retrait sur place · 0 €
                        </span>
                      ) : (
                        <div className="space-y-0.5 text-gray-600 dark:text-gray-400">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 font-medium">
                            Livraison · {lineDelivery} €
                          </span>
                          {item.deliveryLabel && (
                            <p className="pt-1">Adresse : {item.deliveryLabel}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {(item as any).condition && (
                      <p className="text-sm text-gray-500 mt-2">
                        État : {(item as any).condition}
                      </p>
                    )}

                    {(item as any).reference && (
                      <p className="text-sm text-gray-500">
                        Référence : {(item as any).reference}
                      </p>
                    )}

                    {stock !== undefined && (
                      <p
                        className={`text-xs mt-1 ${
                          isOutOfStock
                            ? "text-red-600 dark:text-red-400 font-medium"
                            : "text-gray-400"
                        }`}
                      >
                        {isOutOfStock
                          ? "Rupture de stock"
                          : `Stock disponible : ${stock}`}
                      </p>
                    )}
                  </div>

                  {/* QUANTITÉ */}
                  <div className="flex items-center gap-3 mt-4">
                    <button
                      type="button"
                      onClick={() => updateQuantity(rowKey, -1)}
                      className="w-8 h-8 flex items-center justify-center border border-gray-300 dark:border-white/20 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 transition"
                    >
                      −
                    </button>

                    <span className="w-10 text-center font-medium text-gray-900 dark:text-white">
                      {item.quantity}
                    </span>

                    <button
                      type="button"
                      disabled={isOutOfStock || atMaxStock}
                      onClick={() => updateQuantity(rowKey, +1)}
                      className="w-8 h-8 flex items-center justify-center border border-gray-300 dark:border-white/20 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* SUPPRIMER */}
                <button
                  type="button"
                  onClick={() => removeItem(rowKey)}
                  className="text-gray-400 hover:text-red-500 transition self-start"
                  aria-label="Supprimer l'article"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14H6L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>

        {/* RÉSUMÉ */}
        <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm h-fit space-y-4">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Résumé de commande
          </h2>

          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
            {CART_UNRESERVED_WARNING}
          </div>

          <div className="space-y-2 text-gray-700 dark:text-gray-300">
            <p className="flex justify-between">
              <span>Sous-total articles</span>
              <span>{subtotal} €</span>
            </p>

            <p className="flex justify-between">
              <span>{cartFulfillmentLabel}</span>
              <span>{deliveryTotal === 0 ? "0 €" : `${deliveryTotal} €`}</span>
            </p>

            <p className="flex justify-between text-xs text-gray-500">
              <span>Délai indicatif</span>
              <span>2–4 jours ouvrés</span>
            </p>

            <hr className="my-3 border-gray-200 dark:border-white/10" />

            <p className="flex justify-between text-lg font-semibold text-gray-900 dark:text-white">
              <span>Total</span>
              <span>{grandTotal} €</span>
            </p>
          </div>

          {checkoutError && (
            <p className="text-red-600 dark:text-red-400 text-xs">
              {checkoutError}
            </p>
          )}

          <button
            type="button"
            onClick={goToCheckout}
            disabled={cart.length === 0 || hasOutOfStockItem}
            className="w-full px-6 py-3 bg-black text-white rounded-xl shadow hover:bg-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Passer au paiement
          </button>
        </div>
      </div>
    </Container>
  );
}
