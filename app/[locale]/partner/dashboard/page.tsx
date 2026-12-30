"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import InvoicesTable from "@/components/dashboard/InvoicesTable";
import PartnerOfferCard from "@/components/partner/PartnerOfferCard";

export default function PartnerDashboardPage() {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale ? `/${params.locale}` : "";

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [invoices, setInvoices] = useState<any[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/partner/dashboard");
        if (!res.ok) throw new Error("Erreur API");
        const json = await res.json();
        setData(json);
      } catch (err) {
        console.error("Erreur dashboard partenaire:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const loadInvoices = useCallback(async () => {
    setLoadingInvoices(true);
    try {
      const res = await fetch("/api/partner/dashboard/invoices");
      if (!res.ok) throw new Error("Erreur chargement factures");
      const json = await res.json();
      setInvoices(Array.isArray(json) ? json : json?.invoices ?? []);
    } catch (err) {
      console.error("Erreur factures partenaire:", err);
    } finally {
      setLoadingInvoices(false);
    }
  }, []);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  if (loading) {
    return (
      <div className="p-10 text-white">
        <p>Chargement du tableau de bord...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-10 text-red-500">
        Impossible de charger les données.
      </div>
    );
  }

  const { stats, recentOrders, recentProducts, analytics } = data;
  const compliance = data?.compliance ?? data?.dac7 ?? null;
  const isComplianceIncomplete =
    compliance && compliance.dac7Complete === false;

  return (
    <div className="p-10 text-white space-y-10">
      {/* STATS */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <h1 className="text-3xl font-bold">Tableau de bord partenaire</h1>

          <nav className="flex flex-wrap gap-2">
            <Link
              href={`${locale}/partner/settings`}
              className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 transition"
            >
              Paramètres &amp; Infos fiscales (DAC7)
            </Link>
            <Link
              href={`${locale}/partner/payouts`}
              className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 transition"
            >
              Versements
            </Link>
          </nav>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gray-800 p-6 rounded-xl">
            <h2 className="text-lg font-semibold">Commandes totales</h2>
            <p className="text-3xl font-bold">{stats.totalOrders}</p>
          </div>

          <div className="bg-gray-800 p-6 rounded-xl">
            <h2 className="text-lg font-semibold">Revenus totaux</h2>
            <p className="text-3xl font-bold">{stats.totalRevenue} €</p>
          </div>

          <div className="bg-gray-800 p-6 rounded-xl">
            <h2 className="text-lg font-semibold">Produits actifs</h2>
            <p className="text-3xl font-bold">{stats.activeProducts}</p>
          </div>
        </div>
      </section>

      {/* SUIVI CONFORMITÉ FISCALE / DAC7 */}
      <section className="bg-gray-900 border border-gray-800 p-6 rounded-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">
            Conformité fiscale &amp; DAC7
          </h2>
          {isComplianceIncomplete ? (
            <p className="text-sm text-amber-300">
              Certaines informations fiscales ou DAC7 sont incomplètes
              {Array.isArray(compliance?.missingFields) &&
              compliance.missingFields.length > 0
                ? ` (${compliance.missingFields.join(", ")})`
                : ""}
              . Merci de mettre à jour votre dossier pour éviter tout blocage
              ou rappel mensuel.
            </p>
          ) : (
            <p className="text-sm text-gray-300">
              Vérifiez et maintenez à jour vos informations légales, TVA et
              données DAC7 dans vos paramètres partenaire.
            </p>
          )}
        </div>

        <Link
          href={`${locale}/partner/settings`}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-white text-gray-900 hover:bg-gray-200 transition shrink-0"
        >
          Compléter mes infos fiscales
        </Link>
      </section>

      {/* FACTURES & AVOIRS B2B MENSUELS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Factures &amp; Avoirs B2B</h2>
          <button
            type="button"
            onClick={loadInvoices}
            disabled={loadingInvoices}
            className="px-3 py-1.5 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 disabled:opacity-50 transition"
          >
            {loadingInvoices ? "Actualisation…" : "Actualiser"}
          </button>
        </div>

        {loadingInvoices ? (
          <div className="bg-gray-900 p-6 rounded-xl text-gray-400">
            Chargement des factures…
          </div>
        ) : (
          <InvoicesTable invoices={invoices} />
        )}
      </section>

      {/* COMMANDES RÉCENTES */}
      <section>
        <h2 className="text-2xl font-bold mb-4">Commandes récentes</h2>
        <div className="bg-gray-900 p-6 rounded-xl space-y-4">
          {recentOrders.length === 0 && (
            <p className="text-gray-400">Aucune commande récente.</p>
          )}

          {recentOrders.map((order: any) => (
            <div key={order.id} className="border-b border-gray-700 pb-3">
              <p className="font-semibold">Commande #{order.id}</p>
              <p>Total : {order.total} €</p>
              <p>Date : {new Date(order.createdAt).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PRODUITS RÉCENTS */}
      <section>
        <h2 className="text-2xl font-bold mb-4">Produits ajoutés récemment</h2>
        <div className="bg-gray-900 p-6 rounded-xl space-y-4">
          {recentProducts.length === 0 && (
            <p className="text-gray-400">Aucun produit récent.</p>
          )}

          {recentProducts.map((product: any) => (
            <div key={product.id} className="border-b border-gray-700 pb-3">
              <p className="font-semibold">{product.name}</p>
              <p>Prix : {product.price} €</p>
              <p>Stock : {product.stock}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ANALYTICS */}
      <section>
        <h2 className="text-2xl font-bold mb-4">Statistiques</h2>
        <div className="bg-gray-900 p-6 rounded-xl">
          <p>Visites du mois : {analytics.monthlyVisits}</p>
          <p>Conversions : {analytics.conversionRate}%</p>
        </div>
      </section>
      <section className="mt-6">
        <PartnerOfferCard />
      </section>
    </div>
  );
}
