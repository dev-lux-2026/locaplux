interface InvoiceItem {
  id: string;
  type: string;
  amount: number;
  vat: number;
  total: number;
  periodStart?: string | Date | null;
  periodEnd?: string | Date | null;
  createdAt: string | Date;
  metadata?: unknown;
}

export default function InvoicesTable({
  invoices,
}: {
  invoices: InvoiceItem[];
}) {
  const formatMoney = (val: number) =>
    `${Number(val || 0).toFixed(2)} €`;

  const getMeta = (metadata: unknown): Record<string, unknown> => {
    if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
      return metadata as Record<string, unknown>;
    }
    return {};
  };

  const isCreditNoteRow = (inv: InvoiceItem, meta: Record<string, unknown>) => {
    const normalized = String(inv.type || "").toLowerCase();
    return (
      meta.isCreditNote === true ||
      Number(inv.amount) < 0 ||
      normalized.includes("credit") ||
      normalized.includes("avoir")
    );
  };

  const formatType = (inv: InvoiceItem, meta: Record<string, unknown>) => {
    if (isCreditNoteRow(inv, meta)) {
      return `Avoir (${inv.type})`;
    }
    const labels: Record<string, string> = {
      commission: "Commissions",
      subscription: "Abonnement",
      boost: "Boosts",
    };
    return labels[inv.type] || inv.type;
  };

  const formatPeriod = (inv: InvoiceItem, meta: Record<string, unknown>) => {
    if (typeof meta.period === "string" && meta.period) {
      return meta.period;
    }
    if (inv.periodStart) {
      return new Date(inv.periodStart).toLocaleDateString("fr-LU", {
        month: "2-digit",
        year: "numeric",
      });
    }
    return "—";
  };

  return (
    <div className="rounded-xl bg-white dark:bg-neutral-900 shadow-sm border border-neutral-200 dark:border-neutral-800 p-6">
      <h2 className="text-lg font-semibold mb-4">Factures &amp; Avoirs B2B</h2>

      {invoices.length === 0 ? (
        <p className="text-sm text-neutral-500">Aucune facture disponible.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2 text-left">Réf</th>
                <th className="py-2 text-left">Type</th>
                <th className="py-2 text-left">Période</th>
                <th className="py-2 text-left">Montant HT</th>
                <th className="py-2 text-left">TVA</th>
                <th className="py-2 text-left">Total TTC</th>
                <th className="py-2 text-left">Date</th>
              </tr>
            </thead>

            <tbody>
              {invoices.map((i) => {
                const meta = getMeta(i.metadata);
                const isCredit = isCreditNoteRow(i, meta);
                const refLabel =
                  typeof meta.invoiceNumber === "string" && meta.invoiceNumber
                    ? meta.invoiceNumber
                    : i.id.slice(0, 8);
                const vatNotice =
                  typeof meta.vatLegalNotice === "string"
                    ? meta.vatLegalNotice
                    : undefined;

                return (
                  <tr
                    key={i.id}
                    className="border-b border-neutral-100 dark:border-neutral-800"
                  >
                    <td className="py-3 font-mono text-xs">{refLabel}</td>
                    <td>
                      <span
                        className={
                          isCredit
                            ? "text-amber-600 dark:text-amber-400 font-medium"
                            : ""
                        }
                      >
                        {formatType(i, meta)}
                      </span>
                      {vatNotice && (
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {vatNotice}
                        </div>
                      )}
                    </td>
                    <td>{formatPeriod(i, meta)}</td>
                    <td>{formatMoney(i.amount)}</td>
                    <td>{formatMoney(i.vat)}</td>
                    <td className="font-medium">{formatMoney(i.total)}</td>
                    <td>{new Date(i.createdAt).toLocaleDateString("fr-LU")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}