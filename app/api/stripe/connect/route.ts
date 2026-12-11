export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import Stripe from "stripe";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Missing STRIPE_SECRET_KEY environment variable");
  }
  return new Stripe(key, {
    apiVersion: "2026-02-25.clover",
  });
}

function resolveCountryCode(country?: string | null): string {
  if (!country) return "LU";
  const trimmed = country.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(trimmed)) {
    return trimmed === "EL" ? "GR" : trimmed;
  }

  const map: Record<string, string> = {
    LUXEMBOURG: "LU",
    BELGIQUE: "BE",
    BELGIUM: "BE",
    FRANCE: "FR",
    ALLEMAGNE: "DE",
    GERMANY: "DE",
    "PAYS-BAS": "NL",
    NETHERLANDS: "NL",
    ITALIE: "IT",
    ITALY: "IT",
    ESPAGNE: "ES",
    SPAIN: "ES",
    PORTUGAL: "PT",
    AUTRICHE: "AT",
    AUSTRIA: "AT",
    IRLANDE: "IE",
    IRELAND: "IE",
  };

  return map[trimmed] || "LU";
}

function resolveLocale(preferredLanguage?: string | null): string {
  const lang = (preferredLanguage || "fr").toLowerCase().slice(0, 2);
  return ["fr", "en", "lu", "de"].includes(lang) ? lang : "fr";
}

export async function POST(req: Request) {
  try {
    const stripe = getStripeClient();
    const session = await getServerSession(authOptions);

    if (!session || !session.user || session.user.role !== "partner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let user = session.user.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
        })
      : session.user.email
      ? await prisma.user.findUnique({
          where: { email: session.user.email },
        })
      : null;

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const locale = resolveLocale(user.preferredLanguage);
    const countryCode = resolveCountryCode(user.country);
    const businessName = user.publicName || user.company || user.name || undefined;
    const normalizedUrl =
      user.website && /^https?:\/\//i.test(user.website)
        ? user.website
        : undefined;

    if (!user.stripeAccountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: countryCode,
        email: user.email ?? undefined,
        business_type: "company",
        capabilities: {
          transfers: { requested: true },
        },
        business_profile: {
          ...(businessName ? { name: businessName } : {}),
          ...(normalizedUrl ? { url: normalizedUrl } : {}),
        },
        metadata: {
          userId: user.id,
          role: user.role,
          vat: user.vat || "",
        },
      });

      user = await prisma.user.update({
        where: { id: user.id },
        data: { stripeAccountId: account.id },
      });
    }

    const baseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(req.url).origin;

    const link = await stripe.accountLinks.create({
      account: user.stripeAccountId!,
      refresh_url: `${baseUrl}/${locale}/partner/stripe`,
      return_url: `${baseUrl}/api/stripe/callback`,
      type: "account_onboarding",
    });

    return NextResponse.json({ url: link.url });
  } catch (err: any) {
    console.error("Stripe connect error:", err);
    return NextResponse.json(
      { error: err?.message || "Erreur Stripe" },
      { status: 500 }
    );
  }
}