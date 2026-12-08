export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import Stripe from "stripe";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    // Vérification stricte TS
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

    // Vérification stricte TS
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Créer un compte Stripe si pas encore créé
    if (!user.stripeAccountId) {
      const account = await stripe.accounts.create({
        type: "express",
        email: user.email ?? "", // TS safe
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

    // Créer un lien d’onboarding
    const link = await stripe.accountLinks.create({
      account: user.stripeAccountId!, // TS safe car vérifié plus haut
      refresh_url: `${baseUrl}/fr/partner/stripe`,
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