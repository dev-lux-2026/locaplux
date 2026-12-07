"use client";

import { ReactNode, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import MobileMenuButton from "./components/ui/MobileMenuButton";
import MobileDrawer from "./components/ui/MobileDrawer";
import Header from "./components/ui/Header";

type AccountLayoutProps = {
  children: ReactNode;
};

export default function AccountLayout({ children }: AccountLayoutProps) {
  const [open, setOpen] = useState<boolean>(false);
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale || "fr";

  return (
    <div className="min-h-screen flex bg-neutral-50 dark:bg-neutral-950">
      {/* Drawer mobile */}
      <MobileDrawer open={open} onClose={() => setOpen(false)} />

      {/* Sidebar desktop */}
      <aside className="w-64 hidden md:flex flex-col border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <div className="p-6 text-xl font-semibold">Locaplux</div>

        <nav className="flex flex-col gap-1 px-4 text-sm">
          <Link
            href={`/${locale}/account/dashboard`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Tableau de bord
          </Link>
          <Link
            href={`/${locale}/account/profile`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Profil
          </Link>
          <Link
            href={`/${locale}/account/orders`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Mes commandes
          </Link>
          <Link
            href={`/${locale}/account/messages`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Messages
          </Link>
          <Link
            href={`/${locale}/account/questions`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Mes questions &amp; réponses
          </Link>
          <Link
            href={`/${locale}/account/wishlist`}
            className="px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            Liste d&apos;envies
          </Link>
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 p-6 md:p-10">
        {/* Header mobile */}
        <div className="md:hidden mb-6 flex items-center justify-between">
          <MobileMenuButton onClick={() => setOpen(true)} />
          <span className="text-lg font-semibold">Locaplux</span>
        </div>

        {/* Header desktop premium */}
        <div className="hidden md:block">
          <Header />
        </div>

        {children}
      </main>
    </div>
  );
}