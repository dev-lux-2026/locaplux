"use client";

import { useEffect, useState } from "react";
import Toast from "@/app/components/Toast";
import { LEGAL_FORM_GROUPS, KNOWN_LEGAL_FORMS } from "@/lib/legalForms";

type UploadField = "avatar" | "bannerUrl" | "folderUrl";

export default function PartnerAccountPage() {
  const [partner, setPartner] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<UploadField | null>(
    null
  );
  const [toast, setToast] = useState<any>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/partner/account")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.status === 401) {
          const locale = window.location.pathname.split("/")[1] || "fr";
          window.location.href = `/${locale}/auth/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`;
          return;
        }
        if (!res.ok) {
          setPartner({ __blocked: true, status: data?.status || "pending", error: data?.error || "Accès refusé" });
          setLoading(false);
          return;
        }
        setPartner(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPartner({ __blocked: true, error: "Erreur de vérification d\x27accès" });
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function uploadToCloudinary(file: File, field: UploadField) {
    setUploadingField(field);

    try {
      const signRes = await fetch("/api/cloudinary/sign");
      if (!signRes.ok) {
        throw new Error("Signature Cloudinary impossible");
      }

      const { timestamp, signature, cloudName, apiKey } = await signRes.json();

      if (!cloudName || !apiKey || !signature || !timestamp) {
        throw new Error("Configuration Cloudinary incomplète");
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", apiKey);
      formData.append("timestamp", String(timestamp));
      formData.append("signature", signature);
      formData.append("folder", "locaplux");

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const uploadData = await uploadRes.json();

      if (!uploadRes.ok || !uploadData.secure_url) {
        throw new Error(uploadData?.error?.message || "Échec de l'envoi");
      }

      setPartner((prev: any) => ({
        ...prev,
        [field]: uploadData.secure_url,
      }));

      setToast({
        message:
          field === "avatar"
            ? "Logo téléchargé. Pensez à enregistrer vos modifications."
            : field === "bannerUrl"
            ? "Bannière téléchargée. Pensez à enregistrer vos modifications."
            : "Folder téléchargé. Pensez à enregistrer vos modifications.",
        type: "success",
      });
    } catch (error) {
      console.error("Erreur upload Cloudinary :", error);
      setToast({
        message: "Erreur lors du téléchargement du fichier",
        type: "error",
      });
    } finally {
      setUploadingField(null);
    }
  }

  async function save() {
    setSaving(true);

    const payload = {
      ...partner,
      delivery_price_per_km:
        partner.delivery_price_per_km !== undefined &&
        partner.delivery_price_per_km !== null &&
        partner.delivery_price_per_km !== ""
          ? Number(partner.delivery_price_per_km)
          : null,
      delivery_min_price:
        partner.delivery_min_price !== undefined &&
        partner.delivery_min_price !== null &&
        partner.delivery_min_price !== ""
          ? Number(partner.delivery_min_price)
          : null,
      delivery_max_price:
        partner.delivery_max_price !== undefined &&
        partner.delivery_max_price !== null &&
        partner.delivery_max_price !== ""
          ? Number(partner.delivery_max_price)
          : null,
      delivery_max_km:
        partner.delivery_max_km !== undefined &&
        partner.delivery_max_km !== null &&
        partner.delivery_max_km !== ""
          ? Number(partner.delivery_max_km)
          : null,
      delivery_allowed_countries:
        typeof partner.delivery_allowed_countries === "string"
          ? partner.delivery_allowed_countries
              .split(",")
              .map((c: string) => c.trim())
              .filter((c: string) => c.length > 0)
          : partner.delivery_allowed_countries ?? [],
      default_pickup_available:
        partner.default_pickup_available === undefined
          ? true
          : Boolean(partner.default_pickup_available),
      default_delivery_available:
        partner.default_delivery_available === undefined
          ? true
          : Boolean(partner.default_delivery_available),
    };

    const res = await fetch("/api/partner/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const updated = await res.json();
      setPartner(updated);
      setToast({ message: "Informations mises à jour", type: "success" });
    } else {
      setToast({ message: "Erreur lors de la sauvegarde", type: "error" });
    }

    setSaving(false);
  }

  if (partner?.__blocked) {
    return (
      <div className="max-w-xl mx-auto my-16 p-6 rounded-xl border bg-white text-center space-y-3">
        <h1 className="text-xl font-semibold">Espace partenaire indisponible</h1>
        <p className="text-sm text-gray-600">Votre dossier partenaire n\x27est pas encore approuvé ou vous n\x27avez pas les droits requis.</p>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        Chargement du compte…
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        Erreur : partenaire introuvable.
      </div>
    );
  }

  const deliveryCountriesText =
    typeof partner.delivery_allowed_countries === "string"
      ? partner.delivery_allowed_countries
      : Array.isArray(partner.delivery_allowed_countries)
      ? partner.delivery_allowed_countries.join(", ")
      : "";

  return (
    <div className="min-h-screen bg-gray-50">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="max-w-3xl mx-auto py-12 px-4 lg:px-0 space-y-10">
        {/* HEADER */}
        <header>
          <p className="text-xs font-medium tracking-[0.2em] text-gray-500 uppercase">
            Locaplux • Compte
          </p>

          <h1 className="mt-2 text-3xl lg:text-4xl font-semibold text-gray-900">
            Mon compte partenaire
          </h1>

          <p className="mt-3 text-sm text-gray-600 max-w-2xl">
            Gérez les informations de votre compte professionnel. Ces données
            apparaissent sur vos produits, vos messages et vos factures.
          </p>
        </header>

        {/* SECTION — Mon offre & abonnement */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Mon offre partenaire
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Votre choix détermine votre taux de commission sur les articles
                vendus et votre éventuel abonnement mensuel facturé en fin de
                mois (HTVA).
              </p>
            </div>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-100 text-gray-800">
              Offre actuelle :{" "}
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

          {partner.offerId === "gold" ? (
            <div className="border border-amber-300 bg-amber-50 rounded-xl p-4 text-sm text-amber-900">
              Vous bénéficiez de l&apos;<strong>Offre Gold</strong> (accord
              personnalisé Locaplux — commission{" "}
              {Math.round(Number(partner.commissionRate ?? 0.08) * 100)} % HTVA).
              Pour toute modification, contactez le support Locaplux.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Carte Bronze */}
              <button
                type="button"
                onClick={() =>
                  setPartner({
                    ...partner,
                    offerId: "bronze",
                    commissionRate: 0.12,
                  })
                }
                className={`text-left border rounded-xl p-4 transition ${
                  (partner.offerId || "bronze") === "bronze"
                    ? "border-black ring-2 ring-black bg-gray-50"
                    : "border-gray-200 hover:border-gray-400"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900">
                    Offre Bronze
                  </span>
                  <span className="text-xs font-medium text-gray-600">
                    0 € / mois
                  </span>
                </div>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  12 % <span className="text-xs font-normal">HTVA / vente</span>
                </p>
                <p className="mt-2 text-xs text-gray-600">
                  Sans abonnement fixe. Idéal pour démarrer.
                </p>
              </button>

              {/* Carte Argent */}
              <button
                type="button"
                onClick={() =>
                  setPartner({
                    ...partner,
                    offerId: "argent",
                    commissionRate: 0.1,
                  })
                }
                className={`text-left border rounded-xl p-4 transition ${
                  partner.offerId === "argent"
                    ? "border-black ring-2 ring-black bg-gray-50"
                    : "border-gray-200 hover:border-gray-400"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900">
                    Offre Argent
                  </span>
                  <span className="text-xs font-semibold text-black">
                    99 € HTVA / mois
                  </span>
                </div>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  10 % <span className="text-xs font-normal">HTVA / vente</span>
                </p>
                <p className="mt-2 text-xs text-gray-600">
                  Badge Argent, -30 % sur les boosts et 1 Boost 7 jours offert
                  chaque mois. Rentable dès 4 950 € de ventes/mois.
                </p>
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-gray-500">
            <span>
              L&apos;Offre Gold est attribuée uniquement sur demande et après
              accord de Locaplux.
            </span>
            <a
              href="/messages/start?to=support"
              className="underline font-medium text-gray-800 hover:text-black"
            >
              Demander l&apos;offre Gold
            </a>
          </div>
        </section>

        {/* SECTION — Identité */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Identité</h2>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Adresse e-mail (Identifiant)
            </label>
            <input
              type="email"
              disabled
              className="w-full border border-gray-300 p-2.5 rounded-lg text-sm bg-gray-100 text-gray-500 cursor-not-allowed"
              value={partner.email || ""}
            />
            <p className="text-[11px] text-gray-400 mt-1">
              L&apos;adresse e-mail ne peut pas être modifiée.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-black"
              placeholder="Prénom"
              value={partner.firstName || ""}
              onChange={(e) =>
                setPartner({ ...partner, firstName: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-black"
              placeholder="Nom"
              value={partner.lastName || ""}
              onChange={(e) =>
                setPartner({ ...partner, lastName: e.target.value })
              }
            />
          </div>
        </section>

       {/* SECTION — Entreprise */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Entreprise</h2>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Nom public (enseigne / boutique)"
            value={partner.publicName || ""}
            onChange={(e) =>
              setPartner({ ...partner, publicName: e.target.value })
            }
          />

          {(() => {
            const currentForm = partner.legalForm || "";
            const isCustomLegalForm =
              currentForm === "AUTRE" ||
              currentForm === "Autre" ||
              (currentForm !== "" && !KNOWN_LEGAL_FORMS.includes(currentForm));
            const selectValue = isCustomLegalForm ? "AUTRE" : currentForm;
            const customInputValue =
              currentForm === "AUTRE" || currentForm === "Autre"
                ? ""
                : currentForm;

            return (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                    placeholder="Nom de la société (ex: Dupond)"
                    value={partner.company || ""}
                    onChange={(e) =>
                      setPartner({ ...partner, company: e.target.value })
                    }
                  />

                  <select
                    className="border border-gray-300 p-2.5 rounded-lg w-full text-sm bg-white"
                    value={selectValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "AUTRE") {
                        setPartner({
                          ...partner,
                          legalForm: isCustomLegalForm && currentForm !== "Autre"
                            ? currentForm
                            : "AUTRE",
                        });
                      } else {
                        setPartner({ ...partner, legalForm: val });
                      }
                    }}
                  >
                    <option value="">Forme juridique</option>
                    {LEGAL_FORM_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="AUTRE">Autre (préciser...)</option>
                  </select>
                </div>

                {selectValue === "AUTRE" && (
                  <input
                    type="text"
                    className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                    placeholder="Précisez la forme juridique (ex: ASBL, GIE, Fondation...)"
                    value={customInputValue}
                    onChange={(e) =>
                      setPartner({
                        ...partner,
                        legalForm: e.target.value || "AUTRE",
                      })
                    }
                  />
                )}
              </div>
            );
          })()}

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="N° TVA (ex: LU16895129)"
            value={partner.vat || ""}
            onChange={(e) => setPartner({ ...partner, vat: e.target.value })}
          />
        </section>

        {/* SECTION — Contact */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Contact</h2>

          <div className="grid grid-cols-3 gap-4">
            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="+352"
              value={partner.phonePrefix || ""}
              onChange={(e) =>
                setPartner({ ...partner, phonePrefix: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg col-span-2 text-sm"
              placeholder="Numéro de téléphone"
              value={partner.phone || ""}
              onChange={(e) =>
                setPartner({ ...partner, phone: e.target.value })
              }
            />
          </div>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Site web"
            value={partner.website || ""}
            onChange={(e) =>
              setPartner({ ...partner, website: e.target.value })
            }
          />
        </section>

        {/* SECTION — Adresse */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Adresse</h2>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Rue"
            value={partner.street || ""}
            onChange={(e) =>
              setPartner({ ...partner, street: e.target.value })
            }
          />

          <div className="grid grid-cols-3 gap-4">
            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Numéro"
              value={partner.number || ""}
              onChange={(e) =>
                setPartner({ ...partner, number: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Code postal"
              value={partner.postal || ""}
              onChange={(e) =>
                setPartner({ ...partner, postal: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Ville"
              value={partner.city || ""}
              onChange={(e) =>
                setPartner({ ...partner, city: e.target.value })
              }
            />
          </div>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Pays"
            value={partner.country || ""}
            onChange={(e) =>
              setPartner({ ...partner, country: e.target.value })
            }
          />
        </section>

        {/* SECTION — Adresse d'enlèvement / d'expédition */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-900">
              Adresse d&apos;enlèvement et d&apos;expédition (optionnel)
            </h2>
            <p className="text-xs text-gray-500">
              À remplir uniquement si votre dépôt ou point de retrait est
              différent de votre adresse principale ci-dessus. Cette adresse
              reste strictement confidentielle et n&apos;est jamais affichée aux
              acheteurs avant la commande.
            </p>
          </div>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Rue du dépôt / point d'enlèvement"
            value={partner.pickup_street || ""}
            onChange={(e) =>
              setPartner({ ...partner, pickup_street: e.target.value })
            }
          />

          <div className="grid grid-cols-3 gap-4">
            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Numéro"
              value={partner.pickup_number || ""}
              onChange={(e) =>
                setPartner({ ...partner, pickup_number: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Code postal"
              value={partner.pickup_postal || ""}
              onChange={(e) =>
                setPartner({ ...partner, pickup_postal: e.target.value })
              }
            />

            <input
              className="border border-gray-300 p-2.5 rounded-lg text-sm"
              placeholder="Ville"
              value={partner.pickup_city || ""}
              onChange={(e) =>
                setPartner({ ...partner, pickup_city: e.target.value })
              }
            />
          </div>

          <input
            className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
            placeholder="Pays"
            value={partner.pickup_country || ""}
            onChange={(e) =>
              setPartner({ ...partner, pickup_country: e.target.value })
            }
          />
        </section>

        {/* SECTION — Paramètres de livraison */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Paramètres de livraison
            </h2>
            <p className="text-xs text-gray-500 max-w-xs text-right">
              Ces paramètres s&apos;appliquent à tous vos produits pour lesquels
              vous activez la livraison. Vous pouvez ensuite activer/désactiver
              la livraison produit par produit.
            </p>
          </div>

          {/* Tarifs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Prix par km (€)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                placeholder="Ex : 0.50"
                value={partner.delivery_price_per_km ?? ""}
                onChange={(e) =>
                  setPartner({
                    ...partner,
                    delivery_price_per_km: e.target.value,
                  })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Prix minimum (€)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                placeholder="Ex : 5"
                value={partner.delivery_min_price ?? ""}
                onChange={(e) =>
                  setPartner({
                    ...partner,
                    delivery_min_price: e.target.value,
                  })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Prix maximum (€) (optionnel)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                placeholder="Ex : 40"
                value={partner.delivery_max_price ?? ""}
                onChange={(e) =>
                  setPartner({
                    ...partner,
                    delivery_max_price: e.target.value,
                  })
                }
              />
            </div>
          </div>

          {/* Distance & pays */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Distance maximale (km)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                placeholder="Ex : 30"
                value={partner.delivery_max_km ?? ""}
                onChange={(e) =>
                  setPartner({
                    ...partner,
                    delivery_max_km: e.target.value,
                  })
                }
              />
              <p className="mt-1 text-[11px] text-gray-500">
                Au-delà de cette distance, le client pourra vous envoyer une
                demande de livraison spéciale.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Pays autorisés pour la livraison
              </label>
              <input
                className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
                placeholder="Ex : LU, BE, FR"
                value={deliveryCountriesText}
                onChange={(e) =>
                  setPartner({
                    ...partner,
                    delivery_allowed_countries: e.target.value,
                  })
                }
              />
              <p className="mt-1 text-[11px] text-gray-500">
                Indiquez les codes pays (ISO 2 lettres), séparés par des
                virgules. Exemple : LU, BE, FR.
              </p>
            </div>
          </div>

          {/* Options par défaut */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  Retrait sur place activé par défaut
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  S&apos;applique à chaque nouveau produit. Vous pourrez
                  modifier cela produit par produit.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPartner({
                    ...partner,
                    default_pickup_available: !partner.default_pickup_available,
                  })
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  partner.default_pickup_available ? "bg-black" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    partner.default_pickup_available
                      ? "translate-x-6"
                      : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  Livraison activée par défaut
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  S&apos;applique à chaque nouveau produit. Vous pourrez
                  désactiver la livraison pour certains produits.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPartner({
                    ...partner,
                    default_delivery_available:
                      !partner.default_delivery_available,
                  })
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  partner.default_delivery_available ? "bg-black" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    partner.default_delivery_available
                      ? "translate-x-6"
                      : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

{/* SECTION — Conformité REP (France, Allemagne, Luxembourg) */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Conformité REP (éco-participation)
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Renseignez vos identifiants d&apos;enregistrement selon vos pays de vente. Affichage sobre en texte brut, sans lien externe.
            </p>
          </div>

          <label className="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(partner.eprDeclarationAccepted)}
              onChange={(e) =>
                setPartner({
                  ...partner,
                  eprDeclarationAccepted: e.target.checked,
                })
              }
              className="mt-1 rounded border-gray-300 dark:border-white/20"
            />
            <span>
              Je certifie être en règle avec mes obligations REP dans les pays et filières où je vends (enregistrement et reversement des éco-contributions).
            </span>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-gray-700 dark:text-gray-300 mb-1.5 block">
                France — Identifiant Unique (IDU)
              </label>
              <input
                type="text"
                name="eprFranceId"
                placeholder="Ex. : FR123456_01ABCD"
                value={partner.eprFranceId || ""}
                onChange={(e) =>
                  setPartner({ ...partner, eprFranceId: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-sm text-gray-700 dark:text-gray-300 mb-1.5 block">
                Allemagne — LUCID (emballages)
              </label>
              <input
                type="text"
                name="eprGermanyLucid"
                placeholder="Ex. : DE1234567890123"
                value={partner.eprGermanyLucid || ""}
                onChange={(e) =>
                  setPartner({ ...partner, eprGermanyLucid: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-sm text-gray-700 dark:text-gray-300 mb-1.5 block">
                Allemagne — WEEE-Reg.-Nr.
              </label>
              <input
                type="text"
                name="eprGermanyWeee"
                placeholder="Ex. : DE 12345678"
                value={partner.eprGermanyWeee || ""}
                onChange={(e) =>
                  setPartner({ ...partner, eprGermanyWeee: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-sm text-gray-700 dark:text-gray-300 mb-1.5 block">
                Luxembourg — Éco-organismes
              </label>
              <input
                type="text"
                name="eprLuxembourgId"
                placeholder="Valorlux / Ecotrel / Ecobatterien"
                value={partner.eprLuxembourgId || ""}
                onChange={(e) =>
                  setPartner({ ...partner, eprLuxembourgId: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-sm text-gray-700 dark:text-gray-300 mb-1.5 block">
              Précisions / autres pays UE
            </label>
            <textarea
              name="eprNotes"
              rows={2}
              placeholder="Filières concernées ou numéros complémentaires"
              value={partner.eprNotes || ""}
              onChange={(e) =>
                setPartner({ ...partner, eprNotes: e.target.value })
              }
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#1A1A1C] border border-gray-300 dark:border-white/10 text-gray-900 dark:text-white"
            />
          </div>
        </section>

        {/* SECTION — Présentation, CGV boutique, visuels & folder */}
        <section className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">
            Présentation, conditions de vente, visuels &amp; folder
          </h2>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Présentation publique
            </label>
            <textarea
              rows={4}
              className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
              placeholder="Présentez votre entreprise, votre activité et vos services..."
              value={partner.description || ""}
              onChange={(e) =>
                setPartner({ ...partner, description: e.target.value })
              }
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Conditions générales de vente &amp; modalités de retour (optionnel)
            </label>
            <textarea
              rows={6}
              className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
              placeholder="Précisez vos modalités de livraison, de retrait en magasin, d'adresse de retour ou de garantie commerciale. Ces conditions complètent le droit légal luxembourgeois et européen (droit de rétractation de 14 jours et garantie légale de conformité) sans pouvoir y déroger au détriment de l'acheteur."
              value={partner.partnerSalesTerms || ""}
              onChange={(e) =>
                setPartner({ ...partner, partnerSalesTerms: e.target.value })
              }
            />
            <p className="mt-1 text-[11px] text-gray-500">
              Affiché publiquement sur votre vitrine boutique. Ne peut jamais
              restreindre les droits légaux impératifs des consommateurs en UE.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* LOGO */}
            <div className="space-y-3 border border-gray-200 rounded-xl p-4">
              <label className="block text-xs font-medium text-gray-700">
                Logo (image ou URL)
              </label>

              {partner.avatar && (
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
                  <img
                    src={partner.avatar}
                    alt="Aperçu logo"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}

              <input
                type="file"
                accept="image/*"
                disabled={uploadingField === "avatar"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadToCloudinary(file, "avatar");
                  e.target.value = "";
                }}
                className="block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-800 hover:file:bg-gray-200"
              />

              {uploadingField === "avatar" && (
                <p className="text-xs text-gray-500">Téléchargement du logo…</p>
              )}

              <input
                className="border border-gray-300 p-2 rounded-lg w-full text-xs"
                placeholder="Ou collez une URL d'image (https://...)"
                value={partner.avatar || ""}
                onChange={(e) =>
                  setPartner({ ...partner, avatar: e.target.value })
                }
              />
            </div>

            {/* BANNIÈRE */}
            <div className="space-y-3 border border-gray-200 rounded-xl p-4">
              <label className="block text-xs font-medium text-gray-700">
                Bannière de couverture (image ou URL)
              </label>

              {partner.bannerUrl && (
                <div className="w-full h-20 rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
                  <img
                    src={partner.bannerUrl}
                    alt="Aperçu bannière"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}

              <input
                type="file"
                accept="image/*"
                disabled={uploadingField === "bannerUrl"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadToCloudinary(file, "bannerUrl");
                  e.target.value = "";
                }}
                className="block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-800 hover:file:bg-gray-200"
              />

              {uploadingField === "bannerUrl" && (
                <p className="text-xs text-gray-500">
                  Téléchargement de la bannière…
                </p>
              )}

              <input
                className="border border-gray-300 p-2 rounded-lg w-full text-xs"
                placeholder="Ou collez une URL d'image (https://...)"
                value={partner.bannerUrl || ""}
                onChange={(e) =>
                  setPartner({ ...partner, bannerUrl: e.target.value })
                }
              />
            </div>
          </div>

          {/* FOLDER */}
          <div className="space-y-3 border border-gray-200 rounded-xl p-4">
            <label className="block text-xs font-medium text-gray-700">
              Folder partenaire (PDF / document ou lien)
            </label>

            <input
              type="file"
              accept=".pdf,image/*,.doc,.docx"
              disabled={uploadingField === "folderUrl"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadToCloudinary(file, "folderUrl");
                e.target.value = "";
              }}
              className="block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-800 hover:file:bg-gray-200"
            />

            {uploadingField === "folderUrl" && (
              <p className="text-xs text-gray-500">
                Téléchargement du folder…
              </p>
            )}

            <input
              className="border border-gray-300 p-2.5 rounded-lg w-full text-sm"
              placeholder="Ou collez le lien du folder (https://...)"
              value={partner.folderUrl || ""}
              onChange={(e) =>
                setPartner({ ...partner, folderUrl: e.target.value })
              }
            />
          </div>
        </section>

        {/* ACTIONS */}
        <div className="flex justify-end">
          <button
            onClick={save}
            disabled={saving || uploadingField !== null}
            className="px-6 py-2.5 bg-black text-white rounded-full text-sm font-medium hover:bg-gray-900 transition disabled:opacity-50"
          >
            {saving ? "Enregistrement…" : "Enregistrer les modifications"}
          </button>
        </div>
      </div>
    </div>
  );
}
