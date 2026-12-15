"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

interface Stats {
  products: number;
  partners: number;
  users: number;
  orders: number;
  grossRevenue: number;
  commissionRate: number;
  commissionTotal: number;
  freeProductsLimit: number;
  freeDaysLimit: number;
}

interface Order {
  id: string;
  total: number;
  partner?: { name?: string };
  status: string;
}

interface Partner {
  id: string;
  name: string;
  email: string;
  _count: { products: number };
}

interface Boost {
  id: string;
  type: string;
  price: number;
  product?: { title?: string };
}

export default function AdminDashboard() {
  const params = useParams();
  const locale = String(params?.locale || "fr");
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [recentPartners, setRecentPartners] = useState<Partner[]>([]);
  const [recentBoosts, setRecentBoosts] = useState<Boost[]>([]);

  useEffect(() => {
    fetch("/api/admin/stats").then((r) => r.json()).then(setStats);
    fetch("/api/admin/recent-orders").then((r) => r.json()).then(setRecentOrders);
    fetch("/api/admin/recent-partners").then((r) => r.json()).then(setRecentPartners);
    fetch("/api/admin/recent-boosts").then((r) => r.json()).then(setRecentBoosts);
  }, []);

  if (!stats) return <p>Chargement...</p>;

  return (
    <div className="max-w-7xl mx-auto py-10 space-y-12">
      {/* TITRE */}
      <div>
        <h1 className="text-3xl font-bold">Dashboard Admin</h1>
        <p className="text-gray-600 mt-2">Vue d&apos;ensemble de la marketplace Locaplux</p>
      </div>

      {/* RACCOURCIS ADMIN */}
      <div className="flex flex-wrap gap-3">
        <Link
          href={`/${locale}/admin/accounting`}
          className="px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800"
        >
          Fin de mois (Factures B2B, eTVA, DAC7)
        </Link>
        <Link
          href={`/${locale}/admin/partners`}
          className="px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50"
        >
          Partenaires, Offres &amp; Gratuités
        </Link>
        <Link
          href={`/${locale}/admin/categories`}
          className="px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50"
        >
          Gérer les catégories
        </Link>
        <Link
          href={`/${locale}/admin/logs`}
          className="px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50"
        >
          Journaux &amp; Audit
        </Link>
        <Link
          href={`/${locale}/admin/settings`}
          className="px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50"
        >
          Paramètres
        </Link>
      </div>

      {/* OFFRES (BRONZE / ARGENT / GOLD) & GRATUITÉS */}
      <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Offres Bronze / Argent / Gold &amp; Gratuités partenaires
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Bronze et Argent suivent le cadre de l&apos;offre (ajustable globalement). Gold est entièrement adaptable (commission négociée selon volume &amp; taux de réussite, mises en avant incluses, support niveau 2, accompagnement dédié). La gratuité (produits, durée, boosts) reste modulable sur chaque fiche partenaire.
            </p>
          </div>
          <Link
            href={`/${locale}/admin/partners`}
            className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 shrink-0"
          >
            Ouvrir les fiches partenaires
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
            <p className="font-semibold text-gray-900">Bronze &amp; Argent</p>
            <p className="text-xs text-gray-600 mt-1">
              Conditions standard de l&apos;offre, modifiables globalement si les règles de l&apos;offre évoluent.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80">
            <p className="font-semibold text-amber-950">Gold (Négocié)</p>
            <p className="text-xs text-amber-900/80 mt-1">
              Commission selon volume &amp; taux de réussite, mises en avant incluses, support prioritaire niveau 2, accompagnement dédié.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/70">
            <p className="font-semibold text-blue-950">Gratuités (Tous forfaits)</p>
            <p className="text-xs text-blue-900/80 mt-1">
              Produits gratuits, durée / période gratuite et crédits boost gratuits attribuables librement par partenaire.
            </p>
          </div>
        </div>
      </section>

      {/* KPIs */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Statistiques globales</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <KpiCard label="Produits" value={stats.products} />
          <KpiCard label="Partenaires" value={stats.partners} />
          <KpiCard label="Utilisateurs" value={stats.users} />
          <KpiCard label="Commandes" value={stats.orders} />
        </div>
      </section>

      {/* REVENUS */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Revenus</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <KpiCard label="Revenu brut" value={stats.grossRevenue.toFixed(2) + " €"} />
          <KpiCard
            label={`Revenu Locaplux (${Math.round(stats.commissionRate * 100)}%)`}
            value={stats.commissionTotal.toFixed(2) + " €"}
          />
        </div>
      </section>

      {/* PARAMÈTRES MARKETPLACE */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Paramètres marketplace</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <KpiCard label="Articles gratuits" value={stats.freeProductsLimit} />
          <KpiCard label="Durée gratuite" value={stats.freeDaysLimit + " jours"} />
        </div>
      </section>

      {/* COMMANDES RÉCENTES */}
      <SectionList
        title="Commandes récentes"
        items={recentOrders}
        render={(o) => (
          <li className="border-b py-2">
            <strong>{o.total} €</strong> — {o.partner?.name ?? "Partenaire"} — {o.status}
          </li>
        )}
      />

      {/* PARTENAIRES RÉCENTS */}
      <SectionList
        title="Partenaires récents"
        items={recentPartners}
        render={(p) => (
          <li className="border-b py-2">
            <strong>{p.name}</strong> — {p.email} — {p._count.products} produits
          </li>
        )}
      />

      {/* BOOSTS RÉCENTS */}
      <SectionList
        title="Boosts récents"
        items={recentBoosts}
        render={(b) => (
          <li className="border-b py-2">
            <strong>{b.product?.title}</strong> — {b.type} — {b.price} €
          </li>
        )}
      />
    </div>
  );
}
function KpiCard({ label, value }: { label: string; value: any }) {
  return (
    <div className="p-6 bg-white shadow rounded-lg text-center">
      <p className="text-gray-500">{label}</p>
      <p className="text-3xl font-bold mt-2">{value}</p>
    </div>
  );
}

function SectionList({
  title,
  items,
  render
}: {
  title: string;
  items: any[];
  render: (item: any) => React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold mb-4">{title}</h2>
      <ul className="bg-white shadow rounded-lg p-6 space-y-2">
        {items.length === 0 && (
          <p className="text-gray-500">Aucun élément pour le moment.</p>
        )}

        {items.map((item, index) => (
          <li key={item.id ?? item._id ?? item.email ?? index} className="border-b py-2">
            {render(item)}
          </li>
        ))}
      </ul>
    </section>
  );
}