"use client";

import { useEffect, useState, FormEvent } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface FraudAttemptItem {
  id: string;
  type?: string;
  reason?: string;
  detail?: string;
  createdAt: string;
  user?: {
    id: string;
    role?: string | null;
    isPartner?: boolean;
    partnerId?: string | null;
    partnerStatus?: string | null;
    name?: string | null;
    publicName?: string | null;
    company?: string | null;
    email?: string | null;
  } | null;
}

interface InvoiceRunResult {
  partnerId?: string;
  createdInvoiceIds?: string[];
  error?: string;
  [key: string]: any;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function AdminAccountingAndCompliancePage() {
  const params = useParams();
  const locale = String(params?.locale || "fr");

  const [period, setPeriod] = useState<string>(getCurrentMonthKey());
  const [partnerId, setPartnerId] = useState<string>("");
  const [forceRegenerate, setForceRegenerate] = useState<boolean>(false);

  const [generatingInvoices, setGeneratingInvoices] = useState<boolean>(false);
  const [invoiceSummary, setInvoiceSummary] = useState<{
    period: string;
    partnersProcessed: number;
    invoicesGenerated: number;
    results: InvoiceRunResult[];
  } | null>(null);

  const [reportType, setReportType] = useState<"both" | "etva" | "dac7">("both");
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [reportData, setReportData] = useState<any>(null);

  const [fraudAttempts, setFraudAttempts] = useState<FraudAttemptItem[]>([]);
  const [loadingFraud, setLoadingFraud] = useState<boolean>(true);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadFraudAttempts() {
    setLoadingFraud(true);
    try {
      const res = await fetch("/api/admin/fraud-attempts", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.attempts)) {
        setFraudAttempts(data.attempts);
      }
    } catch {
      // ignorer l'erreur réseau ponctuelle
    } finally {
      setLoadingFraud(false);
    }
  }

  useEffect(() => {
    loadFraudAttempts();
  }, []);

  async function handleGenerateInvoices(e: FormEvent) {
    e.preventDefault();
    setGeneratingInvoices(true);
    setError(null);
    setStatusMsg(null);

    try {
      const res = await fetch("/api/admin/invoices/monthly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period: period.trim() || undefined,
          partnerId: partnerId.trim() || undefined,
          forceRegenerate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Échec de la génération des factures mensuelles");
      }

      setInvoiceSummary({
        period: data.period || period,
        partnersProcessed: Number(data.partnersProcessed ?? 0),
        invoicesGenerated: Number(data.invoicesGenerated ?? 0),
        results: Array.isArray(data.results) ? data.results : [],
      });
      setStatusMsg(
        `Clôture ${data.period || period} exécutée : ${data.invoicesGenerated ?? 0} facture(s) générée(s) sur ${data.partnersProcessed ?? 0} partenaire(s).`
      );
    } catch (err: any) {
      setError(err?.message || "Erreur lors de la génération des factures");
    } finally {
      setGeneratingInvoices(false);
    }
  }

  async function handlePreviewReport() {
    setLoadingReport(true);
    setError(null);

    try {
      const query = new URLSearchParams({
        period: period.trim() || getCurrentMonthKey(),
        type: reportType,
        format: "json",
      });
      const res = await fetch(`/api/admin/accounting/report?${query.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible de charger le rapport comptable");
      }
      setReportData(data);
    } catch (err: any) {
      setError(err?.message || "Erreur lors du chargement du rapport");
    } finally {
      setLoadingReport(false);
    }
  }

  function getCsvUrl(kind: "etva" | "dac7"): string {
    const query = new URLSearchParams({
      period: period.trim() || getCurrentMonthKey(),
      type: kind,
      format: "csv",
    });
    return `/api/admin/accounting/report?${query.toString()}`;
  }

  return (
    <div className="max-w-6xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Fin de mois & Obligations</h1>
          <p className="text-sm text-gray-600 mt-1">
            Facturation mensuelle B2B, rapports eTVA / DAC7 et suivi des alertes de conformité.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-sm">
          <Link
            href={`/${locale}/admin/partners`}
            className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
          >
            KYC / TVA Partenaires
          </Link>
          <Link
            href={`/${locale}/admin/logs`}
            className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
          >
            Journaux (Logs)
          </Link>
          <Link
            href={`/${locale}/admin/settings`}
            className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
          >
            Paramètres
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}

      {statusMsg && (
        <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 text-sm">
          {statusMsg}
        </div>
      )}

      {/* PÉRIODE & FACTURATION MENSUELLE B2B */}
      <section className="p-6 rounded-2xl border border-gray-200 bg-white shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            1. Clôture mensuelle & Factures B2B
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Génère les factures mensuelles partenaires pour la période sélectionnée (YYYY-MM).
          </p>
        </div>

        <form onSubmit={handleGenerateInvoices} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Période (YYYY-MM)
            </label>
            <input
              type="text"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="2026-12"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              ID Partenaire (optionnel)
            </label>
            <input
              type="text"
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              placeholder="Tous les partenaires éligibles"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-gray-700 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={forceRegenerate}
              onChange={(e) => setForceRegenerate(e.target.checked)}
              className="rounded border-gray-300"
            />
            Forcer la régénération
          </label>

          <button
            type="submit"
            disabled={generatingInvoices}
            className="px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
          >
            {generatingInvoices ? "Génération..." : "Générer factures B2B"}
          </button>
        </form>

        {invoiceSummary && (
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm space-y-2">
            <div className="flex flex-wrap gap-6 font-medium text-gray-800">
              <span>Période : {invoiceSummary.period}</span>
              <span>Partenaires traités : {invoiceSummary.partnersProcessed}</span>
              <span>Factures générées : {invoiceSummary.invoicesGenerated}</span>
            </div>
          </div>
        )}
      </section>

      {/* RAPPORTS COMPTABLES eTVA & DAC7 */}
      <section className="p-6 rounded-2xl border border-gray-200 bg-white shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              2. Obligations fiscales & déclaratives (eTVA / DAC7)
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Prévisualisez le rapport JSON ou téléchargez l&apos;export CSV pour la période {period}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as "both" | "etva" | "dac7")}
              className="rounded-xl border border-gray-300 px-3 py-2 text-sm bg-white"
            >
              <option value="both">eTVA + DAC7</option>
              <option value="etva">eTVA uniquement</option>
              <option value="dac7">DAC7 uniquement</option>
            </select>

            <button
              type="button"
              onClick={handlePreviewReport}
              disabled={loadingReport}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loadingReport ? "Chargement..." : "Prévisualiser JSON"}
            </button>

            <a
              href={getCsvUrl("etva")}
              className="px-3.5 py-2 rounded-xl border border-gray-300 text-gray-800 text-sm hover:bg-gray-50"
            >
              Export CSV eTVA
            </a>

            <a
              href={getCsvUrl("dac7")}
              className="px-3.5 py-2 rounded-xl border border-gray-300 text-gray-800 text-sm hover:bg-gray-50"
            >
              Export CSV DAC7
            </a>
          </div>
        </div>

        {reportData && (
          <pre className="p-4 rounded-xl bg-gray-950 text-gray-100 text-xs overflow-x-auto max-h-96">
            {JSON.stringify(reportData, null, 2)}
          </pre>
        )}
      </section>

      {/* ALERTES FRAUDE / CONTOURNEMENT */}
      <section className="p-6 rounded-2xl border border-gray-200 bg-white shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              3. Tentatives de fraude & conformité récentes
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Derniers signalements enregistrés (contournement, anomalies, règles).
            </p>
          </div>
          <button
            type="button"
            onClick={loadFraudAttempts}
            className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
          >
            Actualiser
          </button>
        </div>

        {loadingFraud ? (
          <p className="text-sm text-gray-500">Chargement des alertes...</p>
        ) : fraudAttempts.length === 0 ? (
          <p className="text-sm text-gray-500">Aucune tentative enregistrée.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Utilisateur / Partenaire</th>
                  <th className="py-2 pr-4">Type / Motif</th>
                  <th className="py-2">Détail</th>
                </tr>
              </thead>
              <tbody>
                {fraudAttempts.slice(0, 25).map((item) => {
                  const actor =
                    item.user?.company ||
                    item.user?.publicName ||
                    item.user?.name ||
                    item.user?.email ||
                    item.user?.id ||
                    "Anonyme";
                  return (
                    <tr key={item.id} className="border-b last:border-b-0">
                      <td className="py-2.5 pr-4 whitespace-nowrap text-gray-600">
                        {new Date(item.createdAt).toLocaleString("fr-FR")}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-gray-900">
                        {(() => {
                          const u = item.user;
                          const isPartner = Boolean(
                            u?.isPartner ||
                              u?.partnerId ||
                              (u?.role && /partner/i.test(u.role))
                          );
                          const targetId = u?.partnerId || u?.id;
                          if (isPartner && targetId) {
                            return (
                              <Link
                                href={`/${locale}/admin/partners/${targetId}`}
                                className="text-blue-600 hover:underline"
                              >
                                {actor}
                              </Link>
                            );
                          }
                          return (
                            <span className="inline-flex items-center gap-2 text-gray-800">
                              <span>{actor}</span>
                              {u && (
                                <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">
                                  Utilisateur
                                </span>
                              )}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 pr-4 text-gray-700">
                        {item.type || item.reason || "—"}
                      </td>
                      <td className="py-2.5 text-gray-600">
                        {item.detail || item.reason || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}