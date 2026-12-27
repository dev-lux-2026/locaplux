"use client";
import { useSession } from "next-auth/react";
import Link from "next/link";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams, useParams } from "next/navigation";
import Container from "@/components/Container";
import { CART_UNRESERVED_WARNING, getCart, CartItem } from "@/lib/cart";

export default function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  function isValidPhone(raw: string): boolean {
  const cleaned = raw.trim();
  if (!/^[+\d\s().-]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 15;
}

const [cart, setCart] = useState<CartItem[]>([]);
  const params = useParams();
  const locale = String(params?.locale || "fr");
  const { status: sessionStatus } = useSession();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [previewDeliveryTotal, setPreviewDeliveryTotal] = useState<number | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const [delivery, setDelivery] = useState<number>(0);
  const [distance, setDistance] = useState<number | null>(null);
  const [calculatingDelivery, setCalculatingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [outOfRangeItems, setOutOfRangeItems] = useState<any[]>([]);

  const [buyerId, setBuyerId] = useState<string | null>(null);
  const [buyerCoords, setBuyerCoords] = useState<{
    lat?: number | null;
    lng?: number | null;
  }>({});

  const [customer, setCustomer] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    street: "",
    number: "",
    postal: "",
    city: "",
    country: "Luxembourg",
  });

  /* ------------------------------------------------------ */
  /* LOAD CART + CONNECTED USER PROFILE                     */
  /* ------------------------------------------------------ */
  useEffect(() => {
    const parsed = getCart();
    setCart(parsed);

    if (!parsed || parsed.length === 0) {
      router.push(`/${locale}/cart`);
      return;
    }

    // Pré-remplissage depuis l'utilisateur connecté si disponible
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((session) => {
        const user = session?.user;
        if (!user) return;

        if (user.id) setBuyerId(user.id);
        setBuyerCoords({
          lat: typeof user.lat === "number" ? user.lat : null,
          lng: typeof user.lng === "number" ? user.lng : null,
        });

        const fullName = (user.name || "").trim();
        const parts = fullName ? fullName.split(/\s+/) : [];
        const firstName = user.firstName || parts[0] || "";
        const lastName = user.lastName || parts.slice(1).join(" ") || "";

        setCustomer((prev) => ({
          ...prev,
          firstName: prev.firstName || firstName,
          lastName: prev.lastName || lastName,
          email: prev.email || user.email || "",
          phone: prev.phone || user.phone || "",
          street: prev.street || user.street || "",
          number: prev.number || user.number || "",
          postal: prev.postal || user.postal || "",
          city: prev.city || user.city || "",
          country: prev.country || user.country || "Luxembourg",
        }));
      })
      .catch(() => {
        // Ignore si l'endpoint session n'est pas à cette URL
      });
  }, [router]);

  /* ------------------------------------------------------ */
  /* CALCULATE DELIVERY PRICE (NO BLOCKING GEOLOCATION)     */
  /* ------------------------------------------------------ */
  const refreshDelivery = useCallback(
    async (currentCart: CartItem[], addr: typeof customer) => {
      if (currentCart.length === 0) {
        setDelivery(0);
        setDistance(null);
        return;
      }

      const hasDeliveryItem = currentCart.some(
        (item) => item.deliveryMode === "delivery"
      );

      // Si tout le panier est en retrait sur place, la livraison est à 0 €
      if (!hasDeliveryItem) {
        setDelivery(0);
        setDistance(null);
        return;
      }

      // Si aucune adresse n'est encore saisie, on garde le tarif déjà stocké sur les articles si présent
      const hasAnyAddress =
        addr.street.trim() || addr.postal.trim() || addr.city.trim();
      const storedDelivery = currentCart.reduce((sum, item) => {
        if (item.deliveryMode === "delivery") {
          return sum + Number(item.deliveryPrice || 0);
        }
        return sum;
      }, 0);

      if (!hasAnyAddress) {
        setDelivery(storedDelivery);
        return;
      }

      setCalculatingDelivery(true);
      try {
        const res = await fetch("/api/checkout/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: currentCart,
            cart: currentCart,
            address: addr,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.delivery && typeof data.delivery.price === "number") {
          setPreviewDeliveryTotal(Number(data.delivery.price));
        }
        if (res.ok && data?.delivery) {
          setDelivery(Number(data.delivery.price ?? storedDelivery));
          const blockedItem = Array.isArray(data?.items)
            ? data.items.find((i: any) => i.mode === "delivery" && i.delivery && !i.delivery.eligible)
            : null;
          const blocked = Array.isArray(data?.items)
            ? data.items.filter((i: any) => i.mode === "delivery" && i.delivery && !i.delivery.eligible)
            : [];
          setOutOfRangeItems(blocked);
          setDeliveryError(blocked[0]?.delivery?.reason || null);
          setDistance(
            typeof data.delivery.distanceKm === "number"
              ? data.delivery.distanceKm
              : null
          );
        } else {
          setDelivery(storedDelivery);
        }
      } catch {
        setDelivery(storedDelivery);
      } finally {
        setCalculatingDelivery(false);
      }
    },
    []
  );

  useEffect(() => {
    if (cart.length === 0) return;
    const timer = setTimeout(() => {
      refreshDelivery(cart, customer);
    }, 300);
    return () => clearTimeout(timer);
  }, [
    cart,
    customer.street,
    customer.number,
    customer.postal,
    customer.city,
    customer.country,
    refreshDelivery,
  ]);

  /* ------------------------------------------------------ */
  /* FORM VALIDATION                                        */
  /* ------------------------------------------------------ */
  const hasDeliveryItem = cart.some((item) => item.deliveryMode === "delivery");
  const hasOutOfStockItem = cart.some((item) => {
    const syncItem = item as CartItem & { unavailable?: boolean; unavailableReason?: string };
    if (syncItem.unavailable) return true;
    return typeof item.stock === "number" && item.stock <= 0;
  });

  const isFormValid =
    !hasOutOfStockItem &&
    Boolean(customer.firstName.trim()) &&
    Boolean(customer.lastName.trim()) &&
    Boolean(customer.email.trim()) &&
    Boolean(customer.phone.trim()) &&
    (!hasDeliveryItem ||
      (Boolean(customer.street.trim()) &&
        Boolean(customer.postal.trim()) &&
        Boolean(customer.city.trim()))) && !deliveryError;

  const update = (field: string, value: string) => {
    setCustomer((prev) => ({ ...prev, [field]: value }));
  };

  const subtotal = cart.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );

  const effectiveDelivery = Number(previewDeliveryTotal ?? delivery ?? 0);
  const total = subtotal + effectiveDelivery;

  /* ------------------------------------------------------ */
  /* PAY (STRIPE CHECKOUT)                                  */
  /* ------------------------------------------------------ */
  const pay = async () => {
    if (!isFormValid || cart.length === 0) return;

    setLoading(true);
    setError("");
    setNeedsAuth(false);

    try {
      const normalizedItems = cart.map((item) => {
        const isDelivery = item.deliveryMode === "delivery";
        const itemDistance = isDelivery
          ? distance ?? item.deliveryDistanceKm ?? null
          : 0;

        return {
          productId: item.id || item._id,
          quantity: Number(item.quantity || 1),
          deliveryMode: item.deliveryMode || "pickup",
          deliveryPrice: isDelivery ? Number(item.deliveryPrice || 0) : 0,
          deliveryDistanceKm: itemDistance,
          deliveryAddress: isDelivery ? customer : null,
        };
      });

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerId,
          items: normalizedItems,
          deliveryFee: Number(previewDeliveryTotal ?? delivery ?? 0),
          deliveryDistanceKm: hasDeliveryItem ? distance ?? null : 0,
          customer: {
            ...customer,
            lat: buyerCoords.lat ?? null,
            lng: buyerCoords.lng ?? null,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          setNeedsAuth(true);
        }
        setError(data.error || "Erreur lors du paiement");
        setLoading(false);
        return;
      }

      if (!data.url) {
        setError("URL de paiement manquante.");
        setLoading(false);
        return;
      }

      window.location.href = data.url;
    } catch {
      setError("Erreur réseau, veuillez réessayer.");
      setLoading(false);
    }
  };

  const cancelled = searchParams.get("cancelled") === "true";

  /* ------------------------------------------------------ */
  /* UI                                                     */
  /* ------------------------------------------------------ */
  if (sessionStatus === "loading") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-gray-500">
        Chargement...
      </div>
    );
  }

  if (sessionStatus === "unauthenticated") {
    const callback = encodeURIComponent(`/${locale}/checkout`);
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            Connectez-vous pour finaliser votre commande
          </h1>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
            Votre panier est conservé. Connectez-vous ou créez un compte en quelques secondes pour procéder au paiement.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/${locale}/login?callbackUrl=${callback}`}
              className="inline-flex items-center justify-center rounded-lg bg-black px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 dark:bg-white dark:text-black"
            >
              Se connecter
            </Link>
            <Link
              href={`/${locale}/register?callbackUrl=${callback}`}
              className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-900 hover:bg-gray-50 dark:border-white/20 dark:bg-transparent dark:text-white"
            >
              Créer un compte
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const switchOutOfRangeToPickup = () => {
    const blockedIds = new Set(outOfRangeItems.map((i: any) => String(i.productId || i.id || "")));
    const nextCart = cart.map((item: any) => {
      const id = String(item.productId || item.id || item.product_id || "");
      if (item.deliveryMode === "delivery" && (blockedIds.size === 0 || blockedIds.has(id))) {
        return { ...item, deliveryMode: "pickup", deliveryPrice: 0 };
      }
      return item;
    });
    setCart(nextCart);
    try {
      localStorage.setItem("cart", JSON.stringify(nextCart));
    } catch {}
    setDeliveryError(null);
    setOutOfRangeItems([]);
    refreshDelivery(nextCart, customer);
  };

  const hasPickupItem = cart.some((i: any) => i.deliveryMode !== "delivery");
    const summaryFulfillmentLabel: string =
    hasDeliveryItem && hasPickupItem
      ? "Livraison / retrait"
      : hasDeliveryItem
        ? "Livraison"
        : "Retrait sur place";

  return (
    <Container>
      <div className="py-10 grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* FORMULAIRE */}
        <div className="lg:col-span-2 space-y-6">
          <h1 className="text-3xl font-semibold text-gray-900 dark:text-white">
            Finaliser la commande
          </h1>

          {cancelled && (
            <p className="text-sm text-orange-600">
              Le paiement a été annulé. Vous pouvez réessayer ci-dessous.
            </p>
          )}

          {hasOutOfStockItem && (
            <p className="text-sm text-red-600">
              Un ou plusieurs articles du panier ne sont plus disponibles (vendus, inactifs ou en rupture). Retournez au panier pour les retirer.
            </p>
          )}

          {/* Infos client */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              Informations client
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <input
                placeholder="Prénom"
                className="input"
                value={customer.firstName}
                onChange={(e) => update("firstName", e.target.value)}
              />
              <input
                placeholder="Nom"
                className="input"
                value={customer.lastName}
                onChange={(e) => update("lastName", e.target.value)}
              />
            </div>

            <input
              placeholder="Email"
              className="input"
              type="email"
              value={customer.email}
              onChange={(e) => update("email", e.target.value)}
            />

            <input
              placeholder="Téléphone (obligatoire)"
              className="input"
              value={customer.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
          </div>

          {/* Adresse */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              {hasDeliveryItem
                ? "Adresse de livraison"
                : "Adresse / coordonnées (retrait sur place)"}
            </h2>

            <input
              placeholder="Rue"
              className="input"
              value={customer.street}
              onChange={(e) => update("street", e.target.value)}
            />

            <div className="grid grid-cols-3 gap-4">
              <input
                placeholder="Numéro"
                className="input"
                value={customer.number}
                onChange={(e) => update("number", e.target.value)}
              />
              <input
                placeholder="Code postal"
                className="input"
                value={customer.postal}
                onChange={(e) => update("postal", e.target.value)}
              />
              <input
                placeholder="Ville"
                className="input"
                value={customer.city}
                onChange={(e) => update("city", e.target.value)}
              />
            </div>

            <input
              placeholder="Pays"
              className="input"
              value={customer.country}
              onChange={(e) => update("country", e.target.value)}
            />
          </div>

          {/* MENTION D'INTERMÉDIATION ET RESPONSABILITÉ DU PARTENAIRE */}
          <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#18181A] border border-gray-200 dark:border-white/10 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
            Chaque produit est vendu directement par le partenaire professionnel
            concerné, qui est seul responsable de l&apos;exécution de la
            commande, de la livraison, du droit de rétractation légal de 14
            jours et des garanties légales. La plateforme agit uniquement en
            qualité d&apos;intermédiaire transparent.
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900/50 p-4">
              <p className="text-red-700 dark:text-red-300 text-sm font-medium">{error}</p>
              {needsAuth && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <Link
                    href={`/${locale}/login?callbackUrl=${encodeURIComponent(`/${locale}/checkout`)}`}
                    className="inline-flex items-center justify-center rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:bg-white dark:text-black"
                  >
                    Se connecter
                  </Link>
                  <Link
                    href={`/${locale}/register?callbackUrl=${encodeURIComponent(`/${locale}/checkout`)}`}
                    className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 dark:border-white/20 dark:bg-transparent dark:text-white"
                  >
                    Créer un compte
                  </Link>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={pay}
            disabled={loading || !isFormValid || cart.length === 0}
            className="w-full px-6 py-3 bg-black text-white rounded-xl shadow hover:bg-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            {loading ? "Redirection vers Stripe..." : "Payer maintenant"}
          </button>
        </div>

        {/* RÉSUMÉ */}
        <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm h-fit space-y-4">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Résumé de commande
          </h2>

          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
            {CART_UNRESERVED_WARNING}
          </div>

          {cart.map((item, idx) => (
            <div
              key={item.cartItemKey || `${item.id}-${idx}`}
              className="flex justify-between text-gray-700 dark:text-gray-300 mb-2 text-sm"
            >
              <span>
                {item.name} × {item.quantity}{" "}
                <span className="text-xs text-gray-400">
                  (
                  {item.deliveryMode === "delivery"
                    ? "Livraison"
                    : "Retrait 0 €"}
                  )
                </span>
              </span>
              <span>{Number(item.price || 0) * Number(item.quantity || 1)} €</span>
            </div>
          ))}

          <hr className="my-3 border-gray-200 dark:border-white/10" />

          <p className="flex justify-between text-gray-700 dark:text-gray-300 mb-2 text-sm">
            <span>
              {calculatingDelivery
                ? "Calcul de la livraison..."
                : distance !== null && hasDeliveryItem
                ? `Livraison (${distance} km)`
                : summaryFulfillmentLabel}
            </span>
            <span>{delivery === 0 ? "0 €" : `${delivery} €`}</span>
          </p>

          
          {(deliveryError || (hasDeliveryItem && delivery === 0 && !calculatingDelivery && customer.postal.trim())) && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-medium">
                {deliveryError || "Livraison indisponible pour cette adresse (hors zone ou non ?ligible)."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("delivery-address-section");
                    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  className="rounded border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Choisir une autre adresse
                </button>
                <button
                  type="button"
                  onClick={switchOutOfRangeToPickup}
                  className="rounded bg-amber-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-800"
                >
                  Passer en retrait sur place
                </button>
              </div>
            </div>
          )}

          <p className="flex justify-between text-lg font-semibold text-gray-900 dark:text-white mt-4">
            <span>Total</span>
            <span>{total} €</span>
          </p>
        </div>
      </div>
    </Container>
  );
}