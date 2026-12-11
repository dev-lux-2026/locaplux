import * as React from "react";
import { sendTemplatedEmail } from "../sendTemplatedEmail";

export interface MonthlyReminderChecklistItem {
  id: string;
  label: string;
  done: boolean;
  detail: string;
}

export interface IncompleteDac7SellerItem {
  partnerId: string;
  companyName: string;
  email: string;
  missingFields: string[];
}

export async function sendMonthlyAdminReminder({
  period,
  year,
  checklist,
  etvaSummary,
  incompleteSellers,
}: {
  period: string;
  year: string;
  checklist: MonthlyReminderChecklistItem[];
  etvaSummary: {
    luStandardHt: number;
    luStandardVat: number;
    euReverseChargeHt: number;
    creditNotesHt: number;
    totalNetHt: number;
    totalVatCollected: number;
  };
  incompleteSellers: IncompleteDac7SellerItem[];
}) {
  const adminTo = process.env.ADMIN_EMAIL || "admin@locaplux.com";
  const subject = `Rappel mensuel compta & B2B — Période ${period}`;
  const title = `Rappel mensuel admin (${period})`;

  const content = (
    <div>
      <p>Bonjour,</p>

      <p>
        Voici le point de contrôle automatique pour la période <strong>{period}</strong>{" "}
        (suivi DAC7 année <strong>{year}</strong>) :
      </p>

      <h3>Checklist mensuelle</h3>
      <ul>
        {checklist.map((item) => (
          <li key={item.id}>
            <strong>{item.done ? "[OK]" : "[À FAIRE]"} {item.label}</strong> —{" "}
            {item.detail}
          </li>
        ))}
      </ul>

      <h3>Synthèse eTVA ({period})</h3>
      <ul>
        <li>
          Base standard LU (17%) : <strong>{etvaSummary.luStandardHt.toFixed(2)} €</strong>{" "}
          (TVA : {etvaSummary.luStandardVat.toFixed(2)} €)
        </li>
        <li>
          Autoliquidation UE (0%) :{" "}
          <strong>{etvaSummary.euReverseChargeHt.toFixed(2)} €</strong>
        </li>
        <li>
          Avoirs (ajustements commission) :{" "}
          <strong>{etvaSummary.creditNotesHt.toFixed(2)} €</strong>
        </li>
        <li>
          Total net HT : <strong>{etvaSummary.totalNetHt.toFixed(2)} €</strong> | TVA
          collectée : <strong>{etvaSummary.totalVatCollected.toFixed(2)} €</strong>
        </li>
      </ul>

      <h3>Dossiers partenaires DAC7 / TVA à vérifier ({incompleteSellers.length})</h3>
      {incompleteSellers.length === 0 ? (
        <p>Tous les dossiers partenaires suivis sont complets.</p>
      ) : (
        <ul>
          {incompleteSellers.map((s) => (
            <li key={s.partnerId}>
              <strong>{s.companyName || s.partnerId}</strong> ({s.email || "sans email"}) —
              Champs à vérifier : {s.missingFields.join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return sendTemplatedEmail({
    to: adminTo,
    subject,
    title,
    content,
  });
}