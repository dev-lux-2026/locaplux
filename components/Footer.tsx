"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import Container from "@/components/Container";

interface FooterProps {
  rightsText?: string;
}

export default function Footer({ rightsText = "Tous droits réservés." }: FooterProps) {
  const params = useParams();
  const locale = (params?.locale as string) || "fr";

  return (
    <footer className="py-10 bg-gray-50 dark:bg-[#0E0E10] border-t border-gray-200 dark:border-white/10 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
      <Container>
        <div className="flex flex-col md:flex-row items-center justify-between gap-5">
          <div className="text-center md:text-left space-y-1">
            <p>
              © {new Date().getFullYear()} Locaplux — {rightsText}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Locaplux • Marketplace UE
            </p>
          </div>

          <nav
            aria-label="Informations légales acheteurs"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
          >
            <Link href={`/${locale}/legal/mentions`} className="hover:underline">
              Mentions légales
            </Link>
            <Link href={`/${locale}/legal/terms`} className="hover:underline">
              Conditions d’utilisation
            </Link>
            <Link href={`/${locale}/legal/privacy`} className="hover:underline">
              Confidentialité (RGPD)
            </Link>
            <Link href={`/${locale}/legal/cookies`} className="hover:underline">
              Cookies
            </Link>
            <Link href={`/${locale}/retractation`} className="hover:underline">
              Rétractation en ligne
            </Link>
          </nav>
        </div>
      </Container>
    </footer>
  );
}