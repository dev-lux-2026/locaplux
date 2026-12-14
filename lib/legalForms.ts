export const LEGAL_FORM_GROUPS = [
  {
    label: "Luxembourg",
    options: [
      { value: "SARL", label: "SARL (Société à responsabilité limitée)" },
      { value: "SARL-S", label: "SARL-S (Société à responsabilité limitée simplifiée)" },
      { value: "SA", label: "SA (Société anonyme)" },
      { value: "SAS", label: "SAS (Société par actions simplifiée)" },
      { value: "SNC", label: "SNC (Société en nom collectif)" },
      { value: "SCS", label: "SCS (Société en commandite simple)" },
      { value: "SCA", label: "SCA (Société en commandite par actions)" },
      { value: "SC", label: "SC (Société coopérative)" },
    ],
  },
  {
    label: "Belgique",
    options: [
      { value: "SRL", label: "SRL / BV (Société à responsabilité limitée)" },
      { value: "SA (BE)", label: "SA / NV (Société anonyme)" },
      { value: "SC (BE)", label: "SC / CV (Société coopérative)" },
      { value: "SNC (BE)", label: "SNC / VOF (Société en nom collectif)" },
      { value: "SComm", label: "SComm / CommV (Société en commandite)" },
    ],
  },
  {
    label: "France",
    options: [
      { value: "SARL (FR)", label: "SARL (Société à responsabilité limitée)" },
      { value: "EURL", label: "EURL (Entreprise unipersonnelle à responsabilité limitée)" },
      { value: "SAS (FR)", label: "SAS (Société par actions simplifiée)" },
      { value: "SASU", label: "SASU (SAS unipersonnelle)" },
      { value: "SA (FR)", label: "SA (Société anonyme)" },
      { value: "EI / Micro-entreprise", label: "EI / Micro-entreprise" },
    ],
  },
  {
    label: "Allemagne",
    options: [
      { value: "GmbH", label: "GmbH (Gesellschaft mit beschränkter Haftung)" },
      { value: "UG", label: "UG (haftungsbeschränkt)" },
      { value: "AG", label: "AG (Aktiengesellschaft)" },
      { value: "OHG", label: "OHG (Offene Handelsgesellschaft)" },
      { value: "KG", label: "KG (Kommanditgesellschaft)" },
      { value: "GmbH & Co. KG", label: "GmbH & Co. KG" },
      { value: "Einzelunternehmen", label: "Einzelunternehmen (Entreprise individuelle)" },
    ],
  },
  {
    label: "Pays-Bas",
    options: [
      { value: "BV", label: "BV (Besloten vennootschap)" },
      { value: "NV", label: "NV (Naamloze vennootschap)" },
      { value: "VOF", label: "VOF (Vennootschap onder firma)" },
      { value: "CV", label: "CV (Commanditaire vennootschap)" },
      { value: "Eenmanszaak", label: "Eenmanszaak (Entreprise individuelle)" },
    ],
  },
  {
    label: "Général",
    options: [
      { value: "Indépendant", label: "Indépendant / Entreprise individuelle" },
    ],
  },
];

export const KNOWN_LEGAL_FORMS: string[] = LEGAL_FORM_GROUPS.flatMap((g) =>
  g.options.map((o) => o.value)
);