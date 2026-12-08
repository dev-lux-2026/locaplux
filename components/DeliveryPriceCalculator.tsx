"use client";

import { useEffect, useState } from "react";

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
  onAddressChange,
  onQuoteChange,
}: {
  productId: string;
  onAddressChange?: (address: DeliveryAddress | null) => void;
  onQuoteChange?: (quote: DeliveryQuote | null) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DeliveryQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [postal, setPostal] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("Luxembourg");

  async function fetchQuote(customAddress?: DeliveryAddress) {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/delivery/price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          address: customAddress || null,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setResult(null);
        onQuoteChange?.(null);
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
          setStreet(data.address.street || "");
          setNumber(data.address.number || "");
          setPostal(data.address.postal || "");
          setCity(data.address.city || "");
          setCountry(data.address.country || "Luxembourg");
          onAddressChange?.(data.address);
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

  useEffect(() => {
    fetchQuote();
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
    fetchQuote(customAddress);
  }

  return (
    <div className="bg-white dark:bg-[#18181A] border border-gray-200 dark:border-white/10 rounded-xl p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-gray-900 dark:text-white text-sm">
          Estimation de livraison
        </h3>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="text-xs font-medium underline underline-offset-4 text-gray-700 dark:text-gray-300 hover:opacity-80"
        >
          {showForm ? "Fermer" : "Modifier l'adresse de livraison"}
        </button>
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
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      {showForm && (
        <form onSubmit={handleCustomSubmit} className="space-y-3 pt-1">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Indiquez l&apos;adresse exacte où vous souhaitez être livré :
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