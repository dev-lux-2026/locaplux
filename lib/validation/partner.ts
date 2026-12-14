import { z } from "zod";

export const EU_VAT_PATTERNS: Record<string, RegExp> = {
  AT: /^U\d{8}$/,
  BE: /^(0\d{9}|\d{10})$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  CZ: /^\d{8,10}$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/,
  FI: /^\d{8}$/,
  FR: /^[A-Z0-9]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(\d{7}[A-Z]{1,2}|\d[A-Z]\d{5}[A-Z])$/,
  IT: /^\d{11}$/,
  LT: /^(\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^[A-Z0-9]{9}B\d{2}$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^\d{2,10}$/,
  SE: /^\d{12}$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
};

export function normalizeVatNumber(rawVat: string): string {
  return rawVat.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function validateEuVatFormat(rawVat: string): {
  valid: boolean;
  normalized: string;
  countryCode: string;
  vatNumber: string;
} {
  const normalized = normalizeVatNumber(rawVat);
  const countryCode = normalized.slice(0, 2);
  const vatNumber = normalized.slice(2);
  const regex = EU_VAT_PATTERNS[countryCode];

  if (!regex || !vatNumber) {
    return { valid: false, normalized, countryCode, vatNumber };
  }

  return {
    valid: regex.test(vatNumber),
    normalized,
    countryCode,
    vatNumber,
  };
}

export const partnerRegisterSchema = z.object({
  firstName: z.string().trim().min(1, "Le prénom est requis").max(100),
  lastName: z.string().trim().min(1, "Le nom est requis").max(100),
  company: z.string().trim().min(1, "Le nom de la société est requis").max(200),
  legalForm: z
    .string()
    .trim()
    .min(1, "La forme juridique est requise")
    .max(50),
  publicName: z
    .string()
    .trim()
    .min(1, "Le nom commercial / enseigne est requis")
    .max(200),
  email: z.string().trim().email("Adresse email invalide").max(255),

  street: z.string().trim().max(200).optional().nullable(),
  number: z.string().trim().max(40).optional().nullable(),
  postal: z.string().trim().min(1, "Le code postal est requis").max(30),
  city: z.string().trim().max(120).optional().nullable(),
  country: z.string().trim().min(1, "Le pays est requis").max(100),

  phonePrefix: z.string().trim().min(1, "L'indicatif téléphonique est requis").max(10),
  phone: z.string().trim().min(4, "Le numéro de téléphone est requis").max(40),

  vat: z.string().trim().min(4, "Le numéro de TVA intracommunautaire est requis").max(30),
  website: z.string().trim().max(255).optional().nullable().or(z.literal("")),

  // DSA Art. 30 : immatriculation registre du commerce (ex. RCS) & certification conformité UE
  registrationNumber: z.string().trim().min(2).max(100).optional().nullable(),
  registrationAuthority: z.string().trim().max(150).optional().nullable(),
  dsaCertifiedCompliant: z.boolean().optional().default(true),

  // Mandat de facturation transparent (intermédiation / autofacturation)
  billingMandateAccepted: z.boolean().optional().default(true),

  // DAC7 : identifiant fiscal / statut déclaratif du vendeur
  taxIdentificationNumber: z.string().trim().max(60).optional().nullable(),
  vatDeclarationStatus: z
    .enum(["standard_eu", "reverse_charge", "margin_scheme", "exempt_small_business"])
    .optional()
    .default("standard_eu"),
});

export type PartnerRegisterInput = z.infer<typeof partnerRegisterSchema>;

export const partnerApplicationUpdateSchema = z.object({
  applicationId: z.string().trim().min(1, "L'identifiant de la demande est requis"),
  action: z.enum(["approve", "reject"]),
});

export type PartnerApplicationUpdateInput = z.infer<
  typeof partnerApplicationUpdateSchema
>;