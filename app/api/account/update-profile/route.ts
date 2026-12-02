import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Non autorisé. Veuillez vous connecter." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      phone,
      address,
      street,
      number,
      postal,
      city,
      country,
    } = body;

    const cleanStreet =
      typeof street === "string" && street.trim()
        ? street.trim()
        : typeof address === "string" && address.trim()
        ? address.trim()
        : null;

    const cleanNumber =
      typeof number === "string" && number.trim() ? number.trim() : null;

    const updatedUser = await prisma.user.update({
      where: { email: session.user.email },
      data: {
        phone: phone || null,
        address: cleanStreet,
        street: cleanStreet,
        number: cleanNumber,
        postal: postal ? String(postal).trim() : null,
        city: city ? String(city).trim() : null,
        country: country ? String(country).trim() : "Luxembourg",
        // Réinitialisation des coordonnées pour forcer le recalcul GPS à la prochaine estimation
        lat: null,
        lng: null,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Profil mis à jour avec succès.",
      user: {
        phone: updatedUser.phone,
        address: updatedUser.address,
        street: updatedUser.street,
        number: updatedUser.number,
        postal: updatedUser.postal,
        city: updatedUser.city,
        country: updatedUser.country,
      },
    });
  } catch (error: any) {
    console.error("🔴 CRASH ROUTE API UPDATE-PROFILE :", error);
    return NextResponse.json(
      { error: "Une erreur interne est survenue lors de la mise à jour." },
      { status: 500 }
    );
  }
}