"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

interface PendingProduct {
  id: string;
  name: string;
  images?: string[];
  partnerCompany?: string | null;
  prix_locaplux?: number | null;
  prix_normal?: number | null;
  prix_achat?: number | null;
  category?: {
    id: string;
    name?: string | null;
    name_fr?: string | null;
  } | null;
  partner?: {
    id?: string;
    name?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    publicName?: string | null;
    company?: string | null;
    email?: string | null;
  } | null;
}

function getPartnerDisplayName(p: PendingProduct): string {
  const partner = p.partner;
  if (!partner) return p.partnerCompany || "Inconnu";

  const fullName = [partner.firstName, partner.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return (
    partner.publicName ||
    partner.company ||
    p.partnerCompany ||
    partner.name ||
    fullName ||
    partner.email ||
    "Inconnu"
  );
}

export default function PendingProductsPage() {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale || "fr";

  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<PendingProduct[]>([]);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/admin/products/pending", { cache: "no-store" });
    const data = await res.json();

    setProducts(Array.isArray(data) ? data : []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function validate(productId: string) {
    const res = await fetch("/api/admin/products/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, action: "approve" }),
    });

    const data = await res.json();

    if (!res.ok) {
      toast.error(data.error || "Erreur");
      return;
    }

    toast.success("Produit validé !");
    load();
  }

  async function reject(productId: string) {
    const reason = prompt("Raison du refus :");

    if (!reason) {
      toast.error("Veuillez indiquer une raison");
      return;
    }

    const res = await fetch("/api/admin/products/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, action: "reject", reason }),
    });

    const data = await res.json();

    if (!res.ok) {
      toast.error(data.error || "Erreur");
      return;
    }

    toast.success("Produit refusé");
    load();
  }

  if (loading) return <p className="p-6">Chargement...</p>;

  if (products.length === 0)
    return <p className="p-6">Aucun produit à valider.</p>;

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">Produits à valider</h1>

      <div className="space-y-4">
        {products.map((p) => {
          const price = p.prix_locaplux ?? p.prix_normal ?? p.prix_achat;
          const categoryLabel = p.category?.name_fr || p.category?.name || "—";
          const imageUrl = p.images?.[0];
          const partnerLabel = getPartnerDisplayName(p);

          return (
            <div
              key={p.id}
              className="border p-4 rounded-lg shadow-sm bg-white flex justify-between items-center gap-4"
            >
              <div className="flex items-center gap-4">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={p.name}
                    className="w-16 h-16 object-contain rounded border shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded border bg-gray-100 flex items-center justify-center text-xs text-gray-400 shrink-0">
                    No img
                  </div>
                )}

                <div>
                  <h2 className="font-semibold">{p.name}</h2>
                  <p className="text-sm text-gray-600">
                    Partenaire : {partnerLabel}
                  </p>
                  <p className="text-sm text-gray-600">
                    Prix : {price !== null && price !== undefined ? `${price} €` : "—"}
                  </p>
                  <p className="text-sm text-gray-600">
                    Catégorie : {categoryLabel}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 items-center shrink-0">
                <Link
                  href={`/${locale}/admin/products/${p.id}`}
                  className="px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"
                >
                  Voir
                </Link>

                <button
                  onClick={() => validate(p.id)}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg"
                >
                  Valider
                </button>

                <button
                  onClick={() => reject(p.id)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg"
                >
                  Refuser
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
