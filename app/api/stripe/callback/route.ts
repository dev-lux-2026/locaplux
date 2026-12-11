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

function resolveLocale(preferredLanguage?: string | null): string {
  const lang = (preferredLanguage || "fr").toLowerCase().slice(0, 2);
  return ["fr", "en", "lu", "de"].includes(lang) ? lang : "fr";
}

export async function GET(req: Request) {
  const baseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    new URL(req.url).origin;

  try {
    const stripe = getStripeClient();
    const session = await getServerSession(authOptions);

    if (!session?.user?.role || session.user.role !== "partner") {
      return NextResponse.redirect(new URL("/fr/login", baseUrl));
    }

    const user = session.user.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
        })
      : session.user.email
      ? await prisma.user.findUnique({
          where: { email: session.user.email },
        })
      : null;

    if (!user) {
      return NextResponse.redirect(new URL("/fr/login", baseUrl));
    }

    const locale = resolveLocale(user.preferredLanguage);

    if (!user.stripeAccountId) {
      return NextResponse.redirect(new URL(`/${locale}/partner/stripe`, baseUrl));
    }

    const account = await stripe.accounts.retrieve(user.stripeAccountId);

    const detailsSubmitted = Boolean(account.details_submitted);
    const chargesEnabled = Boolean(account.charges_enabled);
    const payoutsEnabled = Boolean(account.payouts_enabled);
    const currentlyDue = account.requirements?.currently_due ?? [];

    const existingPrefs =
      user.preferences && typeof user.preferences === "object" && !Array.isArray(user.preferences)
        ? (user.preferences as Record<string, unknown>)
        : {};

    await prisma.user.update({
      where: { id: user.id },
      data: {
        preferences: {
          ...existingPrefs,
          stripeConnect: {
            accountId: account.id,
            detailsSubmitted,
            chargesEnabled,
            payoutsEnabled,
            currentlyDue,
            syncedAt: new Date().toISOString(),
          },
        },
      },
    });

    if (detailsSubmitted) {
      return NextResponse.redirect(
        new URL(`/${locale}/partner/dashboard`, baseUrl)
      );
    }

    return NextResponse.redirect(new URL(`/${locale}/partner/stripe`, baseUrl));
  } catch (err) {
    console.error("Stripe callback error:", err);
    return NextResponse.redirect(
      new URL("/fr/partner/stripe?error=callback", baseUrl)
    );
  }
}