"use client";

import { useEffect, useState } from "react";
import {
  clearTemporaryDeliveryAddress,
  getTemporaryDeliveryAddress,
  getVisitorLocation,
  setTemporaryDeliveryAddress,
  setVisitorLocation,
  VISITOR_LOCATION_EVENT,
  VISITOR_TEMPORARY_ADDRESS_EVENT,
} from "@/lib/visitorLocation";

export interface DeliveryAddress {
  street: string;
  number: string;
  postal: string;
  city: string;
  country: string;
}

export interface DeliveryQuote {
  distanceKm: number;
  price: number;
  destinationLabel: string;
  address: DeliveryAddress;
}

export default function DeliveryPriceCalculator({
  productId,
  pickupAvailable = true,
  onAddressChange,
  onQuoteChange,
  onSelectPickupFallback,
}: {
  productId: string;
  pickupAvailable?: boolean;
  onAddressChange?: (address: DeliveryAddress | null) => void;
  onQuoteChange?: (quote: DeliveryQuote | null) => void;
  onSelectPickupFallback?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DeliveryQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [hasTemporaryAddress, setHasTemporaryAddress] = useState(false);

  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [postal, setPostal] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("Luxembourg");

  function toDeliveryAddress(input: {
    street?: string;
    number?: string;
    postal?: string;
    city?: string;
    country?: string;
  }): DeliveryAddress {
    return {
      street: input.street || "",
      number: input.number || "",
      postal: input.postal || "",
      city: input.city || "",
      country: input.country || "Luxembourg",
    };
  }

  function hasMeaningfulAddress(addr: DeliveryAddress | null): boolean {
    if (!addr) return false;
    return Boolean(addr.postal || addr.city || addr.street);
  }

  async function fetchQuote(
    customAddress?: DeliveryAddress,
    persistZone = false,
    persistTemporary = false
  ) {
    setLoading(true);
    setError(null);
    setErrorCode(null);

    const tempSaved = getTemporaryDeliveryAddress();
    const zoneSaved = getVisitorLocation();

    const tempAddr =
      tempSaved && hasMeaningfulAddress(toDeliveryAddress(tempSaved))
        ? toDeliveryAddress(tempSaved)
        : null;
    const zoneAddr =
      zoneSaved && hasMeaningfulAddress(toDeliveryAddress(zoneSaved))
        ? toDeliveryAddress(zoneSaved)
        : null;

    const effectiveAddress: DeliveryAddress | null = customAddress
      ? customAddress
      : tempAddr ?? zoneAddr;

    setHasTemporaryAddress(Boolean(!customAddress && tempAddr));

    try {
      const res = await fetch("/api/delivery/price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          address: effectiveAddress,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setResult(null);
        onQuoteChange?.(null);
        setErrorCode(typeof data.code === "string" ? data.code : null);

        if (data.code === "ADDRESS_REQUIRED") {
          setShowForm(true);
          setError(null);
        } else {
          setError(data.error || "Impossible de calculer la livraison.");
        }
      } else {
        const normalizedQuote: DeliveryQuote = {
          distanceKm: Number(data.distanceKm ?? 0),
          price: Number(data.price ?? 0),
          destinationLabel: String(data.destinationLabel ?? ""),
          address: data.address,
        };
        setResult(normalizedQuote);
        setShowForm(false);
        onQuoteChange?.(normalizedQuote);

        if (data.address) {
          const normalizedAddr = toDeliveryAddress(data.address);
          setStreet(normalizedAddr.street);
          setNumber(normalizedAddr.number);
          setPostal(normalizedAddr.postal);
          setCity(normalizedAddr.city);
          setCountry(normalizedAddr.country);
          onAddressChange?.(normalizedAddr);

          if (persistTemporary && hasMeaningfulAddress(normalizedAddr)) {
            setTemporaryDeliveryAddress(normalizedAddr);
            setHasTemporaryAddress(true);
          } else if (persistZone && hasMeaningfulAddress(normalizedAddr)) {
            setVisitorLocation(normalizedAddr);
          }
        }
      }
    } catch {
      setResult(null);
      onQuoteChange?.(null);
      setError("Erreur réseau lors du calcul de la livraison.");
    } finally {
      setLoading(false);
    }
  }

  function handleResetTemporaryAddress() {
    clearTemporaryDeliveryAddress();
    setHasTemporaryAddress(false);
    onAddressChange?.(null);
    void fetchQuote(undefined, false, false);
  }

  useEffect(() => {
    let active = true;

    const syncFromStorage = () => {
      const tempUpdated = getTemporaryDeliveryAddress();
      const zoneUpdated = getVisitorLocation();
      const activeSource = tempUpdated ?? zoneUpdated;

      if (active) {
        queueMicrotask(() => {
          if (!active) return;
          setHasTemporaryAddress(
            Boolean(
              tempUpdated &&
                (tempUpdated.postal || tempUpdated.city || tempUpdated.street)
            )
          );
          if (activeSource) {
            setStreet(activeSource.street || "");
            setNumber(activeSource.number || "");
            setPostal(activeSource.postal || "");
            setCity(activeSource.city || "");
            setCountry(activeSource.country || "Luxembourg");
          }
        });
      }
      void fetchQuote(undefined, false, false);
    };

    syncFromStorage();
    window.addEventListener(VISITOR_LOCATION_EVENT, syncFromStorage);
    window.addEventListener(VISITOR_TEMPORARY_ADDRESS_EVENT, syncFromStorage);
    return () => {
      active = false;
      window.removeEventListener(VISITOR_LOCATION_EVENT, syncFromStorage);
      window.removeEventListener(
        VISITOR_TEMPORARY_ADDRESS_EVENT,
        syncFromStorage
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    const customAddress: DeliveryAddress = {
      street: street.trim(),
      number: number.trim(),
      postal: postal.trim(),
      city: city.trim(),
      country: country.trim() || "Luxembourg",
    };
    void fetchQuote(customAddress, false, true);
  }

  const canOfferPickupFallback =
    pickupAvailable &&
    typeof onSelectPickupFallback === "function" &&
    (errorCode === "OUT_OF_RANGE" ||
      errorCode === "COUNTRY_NOT_ALLOWED" ||
      errorCode === "NO_DELIVERY");

  return (
    <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-gray-900 dark:text-white text-sm">
            Estimation de livraison
          </h3>
          {hasTemporaryAddress && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
              Adresse ponctuelle
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {hasTemporaryAddress && (
            <button
              type="button"
              onClick={handleResetTemporaryAddress}
              className="text-xs font-medium text-amber-800 dark:text-amber-300 underline underline-offset-4 hover:opacity-80"
            >
              Réinitialiser
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="text-xs font-medium underline underline-offset-4 text-gray-700 dark:text-gray-300 hover:opacity-80"
          >
            {showForm ? "Fermer" : "Modifier l'adresse de livraison"}
          </button>
        </div>
      </div>

      {loading && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Calcul des frais de livraison...
        </p>
      )}

      {!loading && result && (
        <div className="rounded-lg bg-gray-50 dark:bg-[#1F1F22] p-3.5 text-sm space-y-1">
          <p className="text-gray-700 dark:text-gray-300">
            Livraison à :{" "}
            <strong className="text-gray-900 dark:text-white">
              {result.destinationLabel}
            </strong>
          </p>
          <p className="text-gray-700 dark:text-gray-300">
            Distance estimée : <strong>{result.distanceKm} km</strong> — Tarif :{" "}
            <strong className="text-black dark:text-[#D4AF37]">
              {result.price.toFixed(2)} €
            </strong>
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-lg border border-amber-200/70 dark:border-amber-400/20 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 space-y-2.5">
          <p className="text-sm text-amber-900 dark:text-amber-200">{error}</p>
          {canOfferPickupFallback && (
            <button
              type="button"
              onClick={onSelectPickupFallback}
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-black text-white dark:bg-white dark:text-black text-xs font-medium hover:opacity-90 transition"
            >
              Passer en retrait sur place (0 €)
            </button>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCustomSubmit} className="space-y-3 pt-1">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Indiquez une adresse ponctuelle pour ce calcul (sans modifier votre
            zone principale) :
          </p>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Rue"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              className="col-span-2 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-[#1F1F22] text-gray-900 dark:text-white"
            />
            <input
              type="text"
              placeholder="N°"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-[#1F1F22] text-gray-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="Code postal *"
              value={postal}
              onChange={(e) => setPostal(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-[#1F1F22] text-gray-900 dark:text-white"
            />
            <input
              type="text"
              required
              placeholder="Ville *"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="col-span-2 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-[#1F1F22] text-gray-900 dark:text-white"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-white/15 bg-white dark:bg-[#1F1F22] text-gray-900 dark:text-white"
            >
              <option value="Luxembourg">Luxembourg</option>
              <option value="Belgique">Belgique</option>
              <option value="France">France</option>
              <option value="Allemagne">Allemagne</option>
            </select>

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-black text-white dark:bg-white dark:text-black text-sm font-medium hover:opacity-90 transition disabled:opacity-50"
            >
              Calculer
            </button>
          </div>
        </form>
      )}
    </div>
  );
}