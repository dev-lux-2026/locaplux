"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

/* -------------------------------------------------------------------------- */
/*                               MINI LINE CHART                               */
/* -------------------------------------------------------------------------- */

function MiniLineChart({ data }: { data: number[] }) {
  if (!data || data.length === 0) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1 || 1)) * 100;
      const y = 100 - ((v - min) / (max - min || 1)) * 100;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 100 100" className="w-full h-24">
      <polyline
        fill="none"
        stroke="black"
        strokeWidth="2"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*                               KPI COMPONENT                                 */
/* -------------------------------------------------------------------------- */

function KpiCard({
  label,
  value,
  trend,
}: {
  label: string;
  value: any;
  trend?: number;
}) {
  return (
    <div className="p-6 bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md transition">
      <p className="text-gray-500 text-sm">{label}</p>
      <p className="text-3xl font-semibold text-gray-900 mt-1">{value}</p>

      {trend !== undefined && (
        <p
          className={`text-sm mt-2 ${
            trend >= 0 ? "text-green-600" : "text-red-600"
          }`}
        >
          {trend >= 0 ? "+" : ""}
          {trend}% sur 30 jours
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                             HELPERS COMPTABLES                              */
/* -------------------------------------------------------------------------- */

function getDefaultPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

function formatEuro(val: unknown): string {
  const num = Number(val ?? 0);
  return `${Number.isFinite(num) ? num.toFixed(2) : "0.00"} €`;
}

/* -------------------------------------------------------------------------- */
/*                               MAIN DASHBOARD                                */
/* -------------------------------------------------------------------------- */

export default function AdminDashboard() {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale ? `/${params.locale}` : "";

  const [stats, setStats] = useState<any>(null);

  // État Facturation B2B mensuelle & Rapports eTVA / DAC7
  const [period, setPeriod] = useState<string>(getDefaultPeriod());
  const [reportData, setReportData] = useState<any>(null);
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [generatingInvoices, setGeneratingInvoices] = useState<boolean>(false);
  const [forceRegenerate, setForceRegenerate] = useState<boolean>(false);
  const [accountingFeedback, setAccountingFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((res) => res.json())
      .then((data) => setStats(data))
      .catch((err) => console.error("Erreur stats admin:", err));
  }, []);

  const loadAccountingReport = useCallback(async (targetPeriod: string) => {
    setLoadingReport(true);
    try {
      const res = await fetch(
        `/api/admin/accounting/report?type=both&format=json&period=${encodeURIComponent(
          targetPeriod
        )}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Impossible de charger le rapport");
      }
      setReportData(json);
    } catch (err: any) {
      setAccountingFeedback({
        type: "error",
        message: err?.message || "Erreur lors du chargement eTVA / DAC7",
      });
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    loadAccountingReport(period);
  }, [period, loadAccountingReport]);

  const handleGenerateMonthlyInvoices = async () => {
    setGeneratingInvoices(true);
    setAccountingFeedback(null);
    try {
      const res = await fetch("/api/admin/invoices/monthly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          forceRegenerate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Échec de la génération mensuelle");
      }
      setAccountingFeedback({
        type: "success",
        message: `Période ${json.period ?? period} : ${
          json.invoicesGenerated ?? 0
        } facture(s) générée(s) sur ${json.partnersProcessed ?? 0} partenaire(s).`,
      });
      await loadAccountingReport(period);
    } catch (err: any) {
      setAccountingFeedback({
        type: "error",
        message: err?.message || "Erreur lors de la génération des factures",
      });
    } finally {
      setGeneratingInvoices(false);
    }
  };

  const handleDownloadCsv = (reportType: "etva" | "dac7") => {
    const url = `/api/admin/accounting/report?type=${reportType}&format=csv&period=${encodeURIComponent(
      period
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (!stats)
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        Chargement du tableau de bord…
      </div>
    );

  const etvaSummary = reportData?.etva?.summary ?? {};
  const dac7Sellers: any[] = Array.isArray(reportData?.dac7?.sellers)
    ? reportData.dac7.sellers
    : [];
  const incompleteSellers = dac7Sellers.filter((s) => !s?.dac7Complete);

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 space-y-12">
      {/* HEADER */}
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-gray-500 uppercase">
            Locaplux • Administration
          </p>

          <h1 className="mt-2 text-4xl font-semibold text-gray-900">
            Dashboard global
          </h1>

          <p className="mt-3 text-sm text-gray-600 max-w-2xl">
            Vue d’ensemble de la marketplace : partenaires, produits, commandes,
            revenus, facturation B2B et conformité fiscale.
          </p>
        </div>

        {/* Raccourcis navigation Admin */}
        <nav className="flex flex-wrap gap-2">
          <Link
            href={`${locale}/admin/partners`}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition"
          >
            Partenaires, Offres &amp; Gratuités
          </Link>
          <Link
            href={`${locale}/admin/accounting`}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition"
          >
            Fin de mois &amp; TVA/DAC7
          </Link>
          <Link
            href={`${locale}/admin/orders`}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition"
          >
            Commandes
          </Link>
          <Link
            href={`${locale}/admin/analytics`}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition"
          >
            Analytics
          </Link>
          <Link
            href={`${locale}/admin/settings`}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition"
          >
            Paramètres
          </Link>
        </nav>
      </header>

      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
        <KpiCard label="Produits" value={stats.products} />
        <KpiCard label="Partenaires" value={stats.partners} />
        <KpiCard label="Utilisateurs" value={stats.users} />
        <KpiCard label="Commandes" value={stats.orders} />
        <KpiCard label="Revenu total" value={`${stats.revenue} €`} />
      </section>

            {/* OFFRES (BRONZE / ARGENT / GOLD) & GRATUITÉS PARTENAIRES */}
      <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
              Offres &amp; Avantages partenaires
            </p>
            <h2 className="text-xl font-semibold text-gray-900 mt-1">
              Pilotage Bronze / Argent / Gold &amp; Gratuités
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Bronze et Argent suivent le cadre de l&apos;offre (ajustable globalement). Gold est entièrement adaptable (commission négociée selon volume &amp; taux de réussite, mises en avant incluses, support niveau 2, accompagnement dédié). La gratuité (produits, durée, boosts) reste modulable sur chaque fiche partenaire.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${locale}/admin/partners`}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-gray-900 text-white hover:bg-gray-800 transition"
            >
              Gérer un partenaire
            </Link>
            <Link
              href={`${locale}/admin/settings`}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 transition"
            >
              Paramètres globaux
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
            <p className="font-semibold text-gray-900">Bronze &amp; Argent (Standard)</p>
            <p className="text-xs text-gray-600">
              Commission calculée d&apos;office selon l&apos;offre (12 % Bronze / 10 % Argent), modifiable globalement si les conditions de l&apos;offre évoluent.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-1">
            <p className="font-semibold text-amber-950">Gold (Négocié &amp; Adaptable)</p>
            <p className="text-xs text-amber-900/80">
              Commission adaptable selon volume &amp; taux de réussite, mises en avant incluses, support prioritaire niveau 2 et accompagnement dédié.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/70 space-y-1">
            <p className="font-semibold text-blue-950">Gratuités (Tous forfaits)</p>
            <p className="text-xs text-blue-900/80">
              Nombre de produits gratuits, période / durée gratuite et crédits boost gratuits attribuables librement sur la fiche du partenaire.
            </p>
          </div>
        </div>
      </section>
      {/* FACTURATION B2B MENSUELLE, eTVA & DAC7 */}
      <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-gray-100 pb-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
              Comptabilité &amp; Conformité
            </p>
            <h2 className="text-xl font-semibold text-gray-900 mt-1">
              Facturation B2B mensuelle, rapports eTVA &amp; DAC7
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Générez les factures B2B de la période, exportez les relevés CSV et
              suivez les dossiers vendeurs incomplets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm text-gray-600 flex items-center gap-2">
              <span>Période :</span>
              <input
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value || getDefaultPeriod())}
                className="px-3 py-2 text-sm border border-gray-300 rounded-xl text-gray-900 bg-white"
              />
            </label>

            <label className="text-xs text-gray-600 flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forceRegenerate}
                onChange={(e) => setForceRegenerate(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span>Forcer régénération</span>
            </label>

            <button
              type="button"
              onClick={handleGenerateMonthlyInvoices}
              disabled={generatingInvoices}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50 transition"
            >
              {generatingInvoices
                ? "Génération…"
                : "Générer factures mensuelles"}
            </button>
          </div>
        </div>

        {accountingFeedback && (
          <div
            className={`p-4 rounded-xl text-sm border ${
              accountingFeedback.type === "success"
                ? "bg-green-50 border-green-200 text-green-800"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            {accountingFeedback.message}
          </div>
        )}

        {/* Synthèse eTVA + DAC7 + Boutons d'export CSV */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
            <p className="text-xs text-gray-500">Total HT (eTVA)</p>
            <p className="text-2xl font-semibold text-gray-900 mt-1">
              {loadingReport
                ? "…"
                : formatEuro(
                    etvaSummary.totalNetHt ??
                      etvaSummary.netHt ??
                      etvaSummary.totalHt
                  )}
            </p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
            <p className="text-xs text-gray-500">Total TVA (eTVA)</p>
            <p className="text-2xl font-semibold text-gray-900 mt-1">
              {loadingReport
                ? "…"
                : formatEuro(
                    etvaSummary.totalVat ?? etvaSummary.vat ?? etvaSummary.totalTva
                  )}
            </p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
            <p className="text-xs text-gray-500">Dossiers DAC7 incomplets</p>
            <p
              className={`text-2xl font-semibold mt-1 ${
                incompleteSellers.length > 0 ? "text-amber-600" : "text-green-700"
              }`}
            >
              {loadingReport ? "…" : incompleteSellers.length}
              <span className="text-xs font-normal text-gray-500 ml-1">
                / {dac7Sellers.length} vendeurs
              </span>
            </p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex flex-col justify-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadCsv("etva")}
              className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-100 transition text-left"
            >
              ⬇ Exporter CSV eTVA ({period})
            </button>
            <button
              type="button"
              onClick={() => handleDownloadCsv("dac7")}
              className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-100 transition text-left"
            >
              ⬇ Exporter CSV DAC7 ({period})
            </button>
          </div>
        </div>

        {/* Liste des partenaires DAC7 incomplets si présents */}
        {incompleteSellers.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-900">
                Partenaires avec informations DAC7 / fiscales incomplètes
              </h3>
              <Link
                href={`${locale}/admin/partners`}
                className="text-xs font-medium text-amber-900 underline"
              >
                Voir tous les partenaires
              </Link>
            </div>
            <div className="divide-y divide-amber-200/70">
              {incompleteSellers.slice(0, 8).map((seller: any, idx: number) => (
                <div
                  key={seller.partnerId || seller.id || idx}
                  className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm"
                >
                  <span className="font-medium text-gray-900">
                    {seller.partnerName ||
                      seller.publicName ||
                      seller.email ||
                      seller.partnerId ||
                      `Partenaire #${idx + 1}`}
                  </span>
                  <span className="text-xs text-amber-800">
                    {Array.isArray(seller.missingFields) &&
                    seller.missingFields.length > 0
                      ? `Champs manquants : ${seller.missingFields.join(", ")}`
                      : "Données DAC7 / TVA à compléter"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* GRAPH — VENTES 30 JOURS */}
      {stats.salesLast30Days && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Ventes globales — 30 derniers jours
          </h2>

          <MiniLineChart data={stats.salesLast30Days} />
        </section>
      )}

      {/* DERNIÈRES COMMANDES */}
      {stats.recentOrders && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Dernières commandes
          </h2>

          <div className="space-y-3">
            {stats.recentOrders.map((order: any) => (
              <div
                key={order.id}
                className="flex justify-between items-center p-4 bg-gray-50 rounded-xl"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    Commande #{order.id}
                  </p>
                  <p className="text-gray-500 text-sm">
                    {order.partnerName} •{" "}
                    {new Date(order.createdAt).toLocaleDateString("fr-FR")}
                  </p>
                </div>

                <p className="font-semibold text-gray-900">{order.total} €</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* NOUVEAUX PARTENAIRES */}
      {stats.newPartners && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Nouveaux partenaires
          </h2>

          <div className="space-y-3">
            {stats.newPartners.map((p: any) => (
              <div
                key={p.id}
                className="flex justify-between items-center p-4 bg-gray-50 rounded-xl"
              >
                <div>
                  <p className="font-medium text-gray-900">{p.publicName}</p>
                  <p className="text-gray-500 text-sm">
                    Inscrit le{" "}
                    {new Date(p.createdAt).toLocaleDateString("fr-FR")}
                  </p>
                </div>

                <span className="px-3 py-1 text-xs rounded-full bg-green-100 text-green-700">
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}