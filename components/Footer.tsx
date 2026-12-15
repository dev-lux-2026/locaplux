"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import Container from "@/components/Container";

interface FooterProps {
  rightsText?: string;
}

const PARTNER_BACKOFFICE_SEGMENTS = new Set([
  "dashboard",
  "products",
  "orders",
  "messages",
  "payouts",
  "account",
  "settings",
]);

export default function Footer({ rightsText = "Tous droits réservés." }: FooterProps) {
  const params = useParams();
  const pathname = usePathname();
  const locale = (params?.locale as string) || "fr";

  const isHomePage =
    pathname === `/${locale}` ||
    pathname === `/${locale}/` ||
    pathname === `/${locale}/home`;

  const partnerPrefix = `/${locale}/partner/`;
  const partnerSubSegment = pathname?.startsWith(partnerPrefix)
    ? pathname.slice(partnerPrefix.length).split("/")[0]
    : null;

  const isPartnerBackoffice =
    partnerSubSegment !== null && PARTNER_BACKOFFICE_SEGMENTS.has(partnerSubSegment);

  const buyerLinks = (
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
  );

  const partnerBackofficeLinks = (
    <nav
      aria-label="Informations légales partenaires"
      className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
    >
      <Link href={`/${locale}/legal/mentions`} className="hover:underline">
        Mentions légales
      </Link>
      <Link href={`/${locale}/legal/cgv`} className="hover:underline">
        Conditions Partenaires (CGV)
      </Link>
      <Link href={`/${locale}/legal/pricing`} className="hover:underline">
        Tarifs &amp; commissions
      </Link>
      <Link href={`/${locale}/legal/privacy`} className="hover:underline">
        Confidentialité (RGPD)
      </Link>
      <Link href={`/${locale}/legal/cookies`} className="hover:underline">
        Cookies
      </Link>
    </nav>
  );

  if (isHomePage) {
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
            {buyerLinks}
          </div>
        </Container>
      </footer>
    );
  }

  return (
    <footer className="py-4 border-t border-gray-200/60 dark:border-white/10 text-xs text-gray-500 dark:text-gray-400">
      <Container>
        <div className="flex items-center justify-center">
          {isPartnerBackoffice ? partnerBackofficeLinks : buyerLinks}
        </div>
      </Container>
    </footer>
  );
}