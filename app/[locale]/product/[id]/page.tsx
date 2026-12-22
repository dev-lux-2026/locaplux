"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Container from "@/components/Container";
import DeliveryPriceCalculator, {
  DeliveryAddress,
  DeliveryQuote,
} from "@/components/DeliveryPriceCalculator";
import { addToCart } from "@/lib/cart";

function formatCondition(rawCondition: string | null | undefined, locale: string) {
  const normalized = rawCondition === "like_new" ? "new" : rawCondition;
  const lang = (locale || "fr").toLowerCase().slice(0, 2);

  if (!normalized) {
    if (lang === "en") return "Not specified";
    if (lang === "lu") return "Net uginn";
    return "Non spécifié";
  }

  const labels: Record<string, { fr: string; en: string; lu: string }> = {
    new: { fr: "Nouveau", en: "new", lu: "nei" },
    good: { fr: "Bon état", en: "good", lu: "gudden Zoustand" },
    fair: { fr: "État correct", en: "fair", lu: "akzeptabelen Zoustand" },
  };

  const entry = labels[normalized];
  if (!entry) return normalized;

  if (lang === "en") return entry.en;
  if (lang === "lu") return entry.lu;
  return entry.fr;
}

export default function ProductPage({
  params,
}: {
  params: { locale: string; id: string };
}) {
  const router = useRouter();
  const { id, locale } = params;

  const [product, setProduct] = useState<any>(null);
  const [similar, setSimilar] = useState<any[]>([]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");

  const [showModal, setShowModal] = useState(false);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const [fulfillmentMode, setFulfillmentMode] = useState<"pickup" | "delivery">(
    "delivery"
  );
  const [deliveryAddress, setDeliveryAddress] =
    useState<DeliveryAddress | null>(null);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(
    null
  );
  const [cartFeedback, setCartFeedback] = useState("");
  const [cartError, setCartError] = useState("");

  const [unlocked, setUnlocked] = useState(false);
  const [partnerInfo, setPartnerInfo] = useState<any>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState<string>("unsafe_product");
  const [reportEmail, setReportEmail] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState("");

  useEffect(() => {
    setActiveIndex(0);
    setCartFeedback("");
    setCartError("");
    setDeliveryQuote(null);
    fetch(`/api/products/${id}`)
      .then((res) => res.json())
      .then((data) => {
        setProduct(data);
        if (data?.pickup_available && !data?.delivery_available) {
          setFulfillmentMode("pickup");
        } else {
          setFulfillmentMode("delivery");
        }
      });
  }, [id]);

  useEffect(() => {
    fetch(`/api/products/similar?id=${id}`)
      .then((res) => res.json())
      .then((data) => setSimilar(Array.isArray(data) ? data : []));
  }, [id]);

  useEffect(() => {
    fetch("/api/questions/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: id }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.unlocked) {
          setUnlocked(true);
          setPartnerInfo(data.partner || null);
        } else {
          setUnlocked(false);
          setPartnerInfo(null);
        }
      })
      .catch(() => {
        setUnlocked(false);
      });
  }, [id]);

  if (!product) {
    return (
      <Container>
        <div className="py-20 text-center opacity-70">Chargement...</div>
      </Container>
    );
  }

  const images: string[] = Array.isArray(product.images) ? product.images : [];
  const mainImage = images[activeIndex] || images[0] || "/placeholder.jpg";

  const canPickup = Boolean(product.pickup_available);
  const canDeliver = Boolean(product.delivery_available);
  const effectiveMode: "pickup" | "delivery" =
    canPickup && canDeliver
      ? fulfillmentMode
      : canPickup
      ? "pickup"
      : "delivery";

  const unitPrice = Number(product.prix_locaplux ?? product.prix_achat ?? 0);
  const stockAvailable = Number(product.stock ?? 0);
  const isOutOfStock = product.active === false || stockAvailable <= 0;

  const sellerSource = {
    ...(product.partner || {}),
    ...(partnerInfo || {}),
  };

  // Priorité stricte à la raison sociale / nom de société (DSA Art. 30).
  // Le nom commercial (publicName) n'est utilisé qu'en dernier recours si aucune société n'est renseignée.
  const legalCompanyName =
    sellerSource?.company?.trim() ||
    sellerSource?.name?.trim() ||
    sellerSource?.publicName?.trim() ||
    "Vendeur professionnel";

  const sellerFullAddress = [
    [sellerSource?.street, sellerSource?.number].filter(Boolean).join(" "),
    [sellerSource?.postal, sellerSource?.city].filter(Boolean).join(" "),
    sellerSource?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const sellerLocation =
    sellerFullAddress ||
    [sellerSource?.city, sellerSource?.country].filter(Boolean).join(", ");

  const hasVerifiedVat =
    Boolean(sellerSource?.vat) && !sellerSource?.vatCheckFailed;

  const sellerSalesTerms: string | null =
    typeof sellerSource?.partnerSalesTerms === "string" &&
    sellerSource.partnerSalesTerms.trim() !== ""
      ? sellerSource.partnerSalesTerms.trim()
      : null;
  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
    );
    const y = Math.max(
      0,
      Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
    );
    setOrigin(`${x}% ${y}%`);
  }

  function handleAddToCart(goToCart = false) {
    setCartError("");
    setCartFeedback("");

    if (isOutOfStock) {
      setCartError("Ce produit n'est plus disponible en stock.");
      return;
    }

    if (effectiveMode === "delivery" && canDeliver) {
      const hasAddress =
        deliveryAddress &&
        (deliveryAddress.street?.trim() ||
          deliveryAddress.postal?.trim() ||
          deliveryAddress.city?.trim());
      if (!hasAddress) {
        setCartError(
          "Veuillez renseigner votre adresse de livraison avant d'ajouter au panier."
        );
        return;
      }

      if (!deliveryQuote) {
        setCartError(
          "Veuillez attendre le calcul des frais de livraison avant d'ajouter au panier."
        );
        return;
      }
    }

    const addressLabel =
      effectiveMode === "pickup"
        ? "Retrait sur place (0 €)"
        : deliveryQuote?.destinationLabel ||
          [
            deliveryAddress?.street,
            deliveryAddress?.number,
            deliveryAddress?.postal,
            deliveryAddress?.city,
            deliveryAddress?.country,
          ]
            .filter(Boolean)
            .join(", ");

    const computedDeliveryPrice =
      effectiveMode === "pickup" ? 0 : Number(deliveryQuote?.price ?? 0);

    addToCart({
      id: product.id,
      _id: product.id,
      name: product.name,
      price: unitPrice,
      quantity: 1,
      stock: stockAvailable,
      images: product.images || [],
      image: mainImage,
      partnerId: product.partnerId || product.partner?.id,
      condition: formatCondition(product.condition, locale),
      reference: product.reference || "",
      deliveryMode: effectiveMode,
      deliveryPrice: computedDeliveryPrice,
      deliveryDistanceKm:
        effectiveMode === "delivery" ? deliveryQuote?.distanceKm ?? null : null,
      deliveryAddress: effectiveMode === "delivery" ? deliveryAddress : null,
      deliveryLabel: addressLabel,
    });

    if (goToCart) {
      router.push("/cart");
      return;
    }

    setCartFeedback(
      effectiveMode === "pickup"
        ? "Ajouté au panier en retrait sur place (0 €)."
        : `Ajouté au panier avec livraison (${computedDeliveryPrice.toFixed(2)} €).`
    );
  }

  const sendQuestion = async () => {
    if (!message.trim()) {
      setError("Veuillez écrire un message.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      let res;

      if (unlocked) {
        const formData = new FormData();
        formData.append("productId", product.id);
        formData.append("message", message);

        if (files) {
          Array.from(files).forEach((file) => {
            formData.append("files", file);
          });
        }

        res = await fetch("/api/questions/send", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/questions/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: product.id,
            message,
          }),
        });
      }

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erreur lors de l’envoi.");
        setLoading(false);
        return;
      }

      setSuccess(true);

      setTimeout(() => {
        setShowModal(false);
        setMessage("");
        setFiles(null);
        setSuccess(false);
      }, 1500);
    } catch {
      setError("Erreur serveur.");
    }

    setLoading(false);
  };

  const submitReport = async () => {
    setReportError("");
    if (reportDescription.trim().length < 10) {
      setReportError(
        "Veuillez préciser le motif du signalement (10 caractères minimum)."
      );
      return;
    }

    setReportLoading(true);
    try {
      const res = await fetch(`/api/products/${product.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reportReason,
          reporterEmail: reportEmail.trim() || undefined,
          description: reportDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReportError(data.error || "Impossible d'envoyer le signalement.");
        setReportLoading(false);
        return;
      }

      setReportSuccess(true);
      setTimeout(() => {
        setShowReportModal(false);
        setReportDescription("");
        setReportSuccess(false);
      }, 1800);
    } catch {
      setReportError("Erreur serveur.");
    }
    setReportLoading(false);
  };

  return (
    <Container>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 py-10">
        {/* GALERIE PREMIUM */}
        <div className="space-y-4">
          <div
            onMouseEnter={() => setZoomed(true)}
            onMouseLeave={() => {
              setZoomed(false);
              setOrigin("50% 50%");
            }}
            onMouseMove={handleMouseMove}
            className="w-full h-96 bg-gray-100 dark:bg-[#1F1F22] rounded-2xl overflow-hidden shadow-sm cursor-zoom-in relative"
          >
            <img
              src={mainImage}
              alt={product.name}
              style={{
                transformOrigin: origin,
                transform: zoomed ? "scale(2.2)" : "scale(1)",
              }}
              className="w-full h-full object-contain transition-transform duration-150 ease-out"
            />
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-4 gap-3">
              {images.map((img: string, i: number) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setActiveIndex(i)}
                  className={`h-20 bg-gray-100 dark:bg-[#1F1F22] rounded-xl overflow-hidden cursor-pointer transition border-2 ${
                    activeIndex === i
                      ? "border-black dark:border-[#D4AF37]"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} ${i + 1}`}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* INFO PRODUIT PREMIUM */}
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900 dark:text-white">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-3 mt-2">
              <p className="text-2xl font-bold text-black dark:text-[#D4AF37]">
                {unitPrice} €
              </p>

              {product.prix_normal && (
                <p className="text-lg line-through text-gray-500 dark:text-gray-400">
                  {product.prix_normal} €
                </p>
              )}

              {isOutOfStock && (
                <span className="px-3 py-1 rounded-full text-xs font-medium border bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-300 dark:border-red-700">
                  Rupture de stock
                </span>
              )}
            </div>

            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {isOutOfStock
                ? "Rupture de stock"
                : `Stock disponible : ${stockAvailable}`}
            </p>
          </div>

          <div className="flex gap-3 mt-2">
            {canPickup && (
              <span className="px-3 py-1 text-xs rounded-lg bg-green-100 text-green-700 border border-green-300 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700">
                Retrait disponible
              </span>
            )}

            {canDeliver && (
              <span className="px-3 py-1 text-xs rounded-lg bg-blue-100 text-blue-700 border border-blue-300 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-700">
                Livraison disponible
              </span>
            )}
          </div>

          {/* SÉLECTEUR RETRAIT SUR PLACE / LIVRAISON */}
          {(canPickup || canDeliver) && (
            <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="font-semibold text-gray-900 dark:text-white text-sm">
                Mode de réception
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {canPickup && (
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentMode("pickup");
                      setCartError("");
                    }}
                    className={`text-left p-3.5 rounded-xl border transition ${
                      effectiveMode === "pickup"
                        ? "border-black dark:border-white bg-gray-50 dark:bg-white/10"
                        : "border-gray-200 dark:border-white/10 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-gray-900 dark:text-white">
                        Retrait sur place
                      </span>
                      <span className="text-xs font-semibold text-green-600 dark:text-green-400">
                        Gratuit (0 €)
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      À retirer directement chez le partenaire
                    </p>
                  </button>
                )}

                {canDeliver && (
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentMode("delivery");
                      setCartError("");
                    }}
                    className={`text-left p-3.5 rounded-xl border transition ${
                      effectiveMode === "delivery"
                        ? "border-black dark:border-white bg-gray-50 dark:bg-white/10"
                        : "border-gray-200 dark:border-white/10 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-gray-900 dark:text-white">
                        Livraison à domicile
                      </span>
                      <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                        {deliveryQuote
                          ? `${deliveryQuote.price.toFixed(2)} €`
                          : "Selon distance"}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Calculé selon votre adresse de livraison
                    </p>
                  </button>
                )}
              </div>
            </div>
          )}

          {effectiveMode === "delivery" && canDeliver && (
            <DeliveryPriceCalculator
              productId={product.id}
              pickupAvailable={canPickup}
              onAddressChange={setDeliveryAddress}
              onQuoteChange={setDeliveryQuote}
              onSelectPickupFallback={() => {
                setFulfillmentMode("pickup");
                setCartError("");
              }}
            />
          )}

          {/* CTA : AJOUT AU PANIER */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isOutOfStock}
                className="w-full min-h-[48px] px-4 py-3 text-sm font-medium bg-black text-white rounded-xl shadow hover:bg-gray-900 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-center"
                onClick={() => handleAddToCart(false)}
              >
                {isOutOfStock
                  ? "Indisponible"
                  : effectiveMode === "pickup"
                  ? "Ajouter au panier (retrait 0 €)"
                  : "Ajouter au panier"}
              </button>

              <button
                type="button"
                disabled={isOutOfStock}
                className="w-full min-h-[48px] px-4 py-3 text-sm font-medium border border-black dark:border-white text-gray-900 dark:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-white/10 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-center"
                onClick={() => handleAddToCart(true)}
              >
                Ajouter et voir le panier
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="w-full py-2 px-4 text-xs font-medium text-gray-500 dark:text-gray-400 border border-gray-200/80 dark:border-white/10 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 hover:text-gray-800 dark:hover:text-gray-200 transition"
            >
              {unlocked ? "Échanger après achat" : "Contacter le partenaire"}
            </button>

            {(product.partner || partnerInfo) && (
              <details className="w-full rounded-xl border border-gray-200/80 dark:border-white/10 px-4 py-2.5 text-xs text-gray-600 dark:text-gray-400">
                <summary className="block w-full text-center cursor-pointer select-none font-medium text-gray-500 dark:text-gray-400 list-none [&::-webkit-details-marker]:hidden">
                Mentions légales du vendeur professionnel
                </summary>
                <div className="mt-2.5 space-y-1 border-t border-gray-200/70 dark:border-white/10 pt-2">
                  <div>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      Raison sociale :
                    </span>{" "}
                    {legalCompanyName}
                  </div>
                  {sellerLocation && (
                    <div>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        Localisation :
                      </span>{" "}
                      {sellerLocation}
                    </div>
                  )}
                  {sellerSource?.registrationNumber && (
                    <div>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        N° d&apos;immatriculation :
                      </span>{" "}
                      {sellerSource.registrationNumber}
                    </div>
                  )}
                  {hasVerifiedVat && (
                    <div>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        N° TVA :
                      </span>{" "}
                      {sellerSource.vat}
                    </div>
                  )}
                  {sellerSalesTerms && (
                    <div className="pt-2 border-t border-gray-200/70 dark:border-white/10 space-y-1">
                      <p className="font-medium text-gray-800 dark:text-gray-200">
                        Conditions de vente &amp; retours du vendeur :
                      </p>
                      <p className="whitespace-pre-line leading-relaxed text-gray-600 dark:text-gray-300">
                        {sellerSalesTerms}
                      </p>
                    </div>
                  )}
                  <p className="pt-1 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                    Vente réalisée en intermédiation transparente. La TVA
                    applicable dépend de la situation fiscale et de la destination
                    de la commande.
                  </p>
                </div>
                <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setReportError("");
                  setReportSuccess(false);
                  setShowReportModal(true);
                }}
                className="text-[11px] text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 underline underline-offset-2 transition"
              >
                Signaler ce produit ou un contenu illicite
              </button>
            </div>
              </details>
            )}

            {cartError && <p className="text-red-600 text-sm">{cartError}</p>}

            {cartFeedback && (
              <div className="flex items-center justify-between bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 text-sm rounded-xl px-4 py-2.5">
                <span>{cartFeedback}</span>
                <button
                  type="button"
                  onClick={() => router.push("/cart")}
                  className="font-semibold underline ml-4"
                >
                  Voir le panier →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

          {/* DESCRIPTION */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 shadow-sm min-w-0">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
              Description
            </h3>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed break-words">
              {product.description}
            </p>
          </div>

          {/* ÉTAT */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
              État du produit
            </h3>
            <p className="text-gray-700 dark:text-gray-300">
              {formatCondition(product.condition, locale)}
            </p>
          </div>

          {/* POURQUOI CE PRIX */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
              Pourquoi ce prix ?
            </h3>
            <p className="text-gray-700 dark:text-gray-300">
              {product.reason ||
                "Produit issu d’un showroom, d’un fond de stock ou d’une fin de série."}
            </p>
          </div>

          {/* LIVRAISON (statique) */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
              Livraison
            </h3>
            <ul className="text-gray-700 dark:text-gray-300 text-sm space-y-1">
              <li>Livraison estimée : 2–4 jours ouvrés</li>
              <li>Emballage sécurisé</li>
              <li>Suivi fourni</li>
            </ul>
          </div>

          {/* CARACTÉRISTIQUES */}
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 shadow-sm">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">
              Caractéristiques
            </h3>

            <ul className="text-gray-700 dark:text-gray-300 text-sm space-y-2">
              <li>
                <strong>Marque :</strong> {product.brand || "Non spécifiée"}
              </li>
              <li>
                <strong>Référence :</strong>{" "}
                {product.reference || "Non spécifiée"}
              </li>
              <li>
                <strong>Catégorie :</strong> {product.category?.name}
              </li>
              <li>
                <strong>Dimensions :</strong>{" "}
                {product.dimensions || "Non spécifiées"}
              </li>
              <li>
                <strong>Matériaux :</strong>{" "}
                {product.materials || "Non spécifiés"}
              </li>
              {product.ean && (
                <li>
                  <strong>Code EAN / GTIN :</strong> {product.ean}
                </li>
              )}
            </ul>
          </div>

{/* SÉCURITÉ PRODUIT & TRAÇABILITÉ (GPSR) */}
          {(product.manufacturerName ||
            product.euResponsibleName ||
            product.safetyWarnings ||
            product.ean) && (
            <details className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#18181A] px-5 py-3.5 text-xs text-gray-600 dark:text-gray-400 shadow-sm">
              <summary className="cursor-pointer select-none font-semibold text-sm text-gray-900 dark:text-white list-none [&::-webkit-details-marker]:hidden flex items-center justify-between">
                <span>Sécurité produit &amp; conformité UE (GPSR)</span>
                <span className="text-xs text-gray-400">Détails</span>
              </summary>
              <div className="mt-3 space-y-2 border-t border-gray-200/70 dark:border-white/10 pt-3 leading-relaxed">
                {product.ean && (
                  <div>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      Identifiant produit (EAN / GTIN) :
                    </span>{" "}
                    {product.ean}
                  </div>
                )}
                {product.manufacturerName && (
                  <div>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      Fabricant :
                    </span>{" "}
                    {[
                      product.manufacturerName,
                      product.manufacturerAddress,
                      product.manufacturerEmail,
                    ]
                      .filter(Boolean)
                      .join(" — ")}
                  </div>
                )}
                {product.euResponsibleName && (
                  <div>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      Personne responsable dans l&apos;UE :
                    </span>{" "}
                    {[
                      product.euResponsibleName,
                      product.euResponsibleAddress,
                      product.euResponsibleEmail,
                    ]
                      .filter(Boolean)
                      .join(" — ")}
                  </div>
                )}
                {product.safetyWarnings && (
                  <div className="pt-1">
                    <span className="font-medium text-gray-800 dark:text-gray-200 block">
                      Consignes et avertissements de sécurité :
                    </span>
                    <p className="whitespace-pre-line text-gray-600 dark:text-gray-300 mt-0.5">
                      {product.safetyWarnings}
                    </p>
                  </div>
                )}
              </div>
            </details>
          )}
          
<div className="pt-4 mt-4 mb-5 px-4 border-t border-gray-200 dark:border-white/10 space-y-3 text-xs text-gray-600 dark:text-gray-400 min-w-0 max-w-full overflow-hidden break-words [overflow-wrap:anywhere]">
  <p>
    <strong>Garantie légale de conformité :</strong> Chaque consommateur
    dans l&apos;UE bénéficie d&apos;une garantie légale de conformité d&apos;au
    moins 2 ans pour tout bien neuf acheté auprès d&apos;un vendeur
    professionnel (1 an minimum possible pour les biens d&apos;occasion selon
    la législation nationale applicable).
  </p>
  <p>
    <strong>Éco-participation (REP) :</strong> Le montant affiché inclut, le
    cas échéant, les coûts associés à la réglementation sur la responsabilité
    élargie des producteurs (REP).
  </p>
</div>

          {/* BLOC DE CONFIANCE */}
          <div className="mt-4 bg-gray-50 dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-4 text-sm text-gray-700 dark:text-gray-300 space-y-1.5 min-w-0">
            <p>✔ Produits showroom authentiques</p>
            <p>✔ Prix exceptionnels</p>
            <p>✔ Partenaires professionnels</p>
            <p>✔ Paiement sécurisé</p>
            <p>✔ Stock limité</p>
          </div>



      {/* MODAL QUESTION / ÉCHANGE */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 animate-fadeIn">
          <div className="bg-white dark:bg-[#18181A] rounded-xl p-6 w-full max-w-md shadow-xl animate-scaleIn">
            {!success ? (
              <>
                <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">
                  {unlocked ? "Message après commande" : "Poser une question"}
                </h2>

                <div className="relative">
                  <textarea
                    className="w-full h-32 border rounded-lg p-3 text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-[#1F1F22] focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
                    placeholder={
                      unlocked
                        ? "Votre message au vendeur (organisation retrait, livraison, suivi)..."
                        : "Votre question sur ce produit..."
                    }
                    value={message}
                    maxLength={500}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (error) setError("");
                    }}
                  />

                  <div
                    className={`absolute bottom-2 right-3 text-xs ${
                      message.length > 450 ? "text-red-600" : "text-gray-500"
                    }`}
                  >
                    {message.length}/500
                  </div>
                </div>

                {!unlocked ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                    🔒 Avant commande, les échanges sont filtrés et anonymisés
                    pour protéger la transaction.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-2">
                    ✓ Commande payée détectée : échanges directs plus libres
                    activés.
                  </p>
                )}

                {unlocked && (
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setFiles(e.target.files)}
                    className="mt-3 text-sm"
                  />
                )}

                {error && <p className="text-red-600 text-sm mt-2">{error}</p>}

                <div className="flex justify-end gap-3 mt-4">
                  <button
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-lg border dark:border-white/10"
                  >
                    Annuler
                  </button>

                  <button
                    onClick={sendQuestion}
                    disabled={loading}
                    className="px-4 py-2 rounded-lg bg-black text-white hover:bg-gray-900 transition disabled:opacity-50"
                  >
                    {loading ? "Envoi..." : "Envoyer"}
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-6">
                <p className="text-green-600 font-medium">
                  Votre message a été envoyé !
                </p>
              </div>
            )}
          </div>
        </div>
      )}

{/* MODAL SIGNALEMENT DSA */}
      {showReportModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-6 w-full max-w-md shadow-xl">
            {!reportSuccess ? (
              <>
                <h2 className="text-lg font-semibold mb-1 text-gray-900 dark:text-white">
                  Signaler ce produit (DSA)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                  Signalez un produit dangereux, contrefait ou non conforme à la
                  législation européenne.
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Motif du signalement
                    </label>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-[#1F1F22] px-3 py-2 text-sm text-gray-900 dark:text-white"
                    >
                      <option value="unsafe_product">
                        Produit dangereux ou non conforme (GPSR)
                      </option>
                      <option value="counterfeit">
                        Contrefaçon / atteinte aux droits
                      </option>
                      <option value="illegal_content">
                        Contenu ou produit illicite
                      </option>
                      <option value="misleading_info">
                        Informations trompeuses
                      </option>
                      <option value="other">Autre motif légal</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Votre adresse e-mail (pour l&apos;accusé de réception)
                    </label>
                    <input
                      type="email"
                      value={reportEmail}
                      onChange={(e) => setReportEmail(e.target.value)}
                      placeholder="nom@exemple.lu"
                      className="w-full rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-[#1F1F22] px-3 py-2 text-sm text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Exposé précis des motifs
                    </label>
                    <textarea
                      rows={4}
                      maxLength={2000}
                      value={reportDescription}
                      onChange={(e) => {
                        setReportDescription(e.target.value);
                        if (reportError) setReportError("");
                      }}
                      placeholder="Expliquez pourquoi ce produit ou cette annonce enfreint la loi ou présente un risque..."
                      className="w-full rounded-lg border border-gray-300 dark:border-white/10 bg-gray-50 dark:bg-[#1F1F22] p-3 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {reportError && (
                  <p className="text-red-600 text-xs mt-2">{reportError}</p>
                )}

                <div className="flex justify-end gap-3 mt-5">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="px-4 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={submitReport}
                    disabled={reportLoading}
                    className="px-4 py-2 text-sm rounded-lg bg-black text-white hover:bg-gray-900 transition disabled:opacity-50"
                  >
                    {reportLoading ? "Envoi..." : "Envoyer le signalement"}
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-6 space-y-1">
                <p className="text-green-600 dark:text-green-400 font-medium">
                  Signalement enregistré
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Notre équipe de modération va examiner cette annonce.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRODUITS SIMILAIRES */}
      <div className="mt-20">
        <h2 className="text-2xl font-semibold mb-6">Produits similaires</h2>

        {similar.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Aucun produit similaire.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {similar.map((p: any) => (
              <a
                key={p.id}
                href={`/${locale}/product/${p.id}`}
                className="border border-gray-200 dark:border-white/10 rounded-xl p-4 shadow-sm bg-white dark:bg-[#18181A] hover:shadow-xl hover:-translate-y-1 dark:hover:bg-white/5 transition cursor-pointer"
              >
                <img
                  src={p.images?.[0] || "/placeholder.jpg"}
                  alt={p.name}
                  className="w-full h-40 object-contain rounded-lg mb-3"
                />

                <p className="font-semibold text-black dark:text-white text-sm">
                  {p.name}
                </p>

                <p className="text-[#1A3A5F] dark:text-[#D4AF37] font-semibold mt-3 text-sm">
                  {p.prix_locaplux} €
                </p>
              </a>
            ))}
          </div>
        )}
      </div>
    </Container>
  );
}
