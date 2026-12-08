export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import Stripe from "stripe";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

if (!STRIPE_KEY) {
  throw new Error("Missing STRIPE_SECRET_KEY environment variable");
}

const stripe = new Stripe(STRIPE_KEY);

export async function GET(req: Request) {
  try {
    const baseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(req.url).origin;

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

    if (!user?.stripeAccountId) {
      return NextResponse.redirect(new URL("/fr/partner/stripe", baseUrl));
    }

    const account = await stripe.accounts.retrieve(user.stripeAccountId);

    if (account.details_submitted) {
      return NextResponse.redirect(new URL("/fr/partner/dashboard", baseUrl));
    }

    return NextResponse.redirect(new URL("/fr/partner/stripe", baseUrl));
  } catch (err) {
    console.error("Stripe callback error:", err);
    const baseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(req.url).origin;
    return NextResponse.redirect(
      new URL("/fr/partner/stripe?error=callback", baseUrl)
    );
  }
}