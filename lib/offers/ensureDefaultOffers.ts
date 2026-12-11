import prisma from "@/lib/prisma";

export async function ensureDefaultOffers() {
  const [bronze, argent, gold] = await Promise.all([
    prisma.offer.upsert({
      where: { id: "bronze" },
      update: {
        name: "Offre Bronze",
        commissionRate: 0.12,
        subscriptionPrice: 0,
        boostDiscount: 0,
      },
      create: {
        id: "bronze",
        name: "Offre Bronze",
        commissionRate: 0.12,
        subscriptionPrice: 0,
        boostDiscount: 0,
        freeItemsLimit: 0,
        features: [
          "Produits illimités",
          "Statistiques de base",
          "Support standard",
        ],
      },
    }),
    prisma.offer.upsert({
      where: { id: "argent" },
      update: {
        name: "Offre Argent",
        commissionRate: 0.1,
        subscriptionPrice: 99,
        boostDiscount: 30,
      },
      create: {
        id: "argent",
        name: "Offre Argent",
        commissionRate: 0.1,
        subscriptionPrice: 99,
        boostDiscount: 30,
        freeItemsLimit: 0,
        features: [
          "Produits illimités",
          "Badge Argent",
          "1 Boost 7 jours offert chaque mois",
          "Statistiques avancées",
          "Support prioritaire",
          "30 % de réduction sur les boosts",
        ],
      },
    }),
    prisma.offer.upsert({
      where: { id: "gold" },
      update: {
        name: "Offre Gold",
      },
      create: {
        id: "gold",
        name: "Offre Gold",
        commissionRate: 0.08,
        subscriptionPrice: 0,
        boostDiscount: 50,
        freeItemsLimit: 0,
        features: [
          "Produits illimités",
          "Mises en avant incluses",
          "Support prioritaire niveau 2",
          "Accompagnement dédié",
          "Conditions négociées sur mesure",
        ],
      },
    }),
  ]);

  return { bronze, argent, gold };
}