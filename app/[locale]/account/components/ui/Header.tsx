"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";

export default function Header() {
  const [open, setOpen] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale || "fr";
  const { data: session } = useSession();

  const displayName = session?.user?.name || session?.user?.email || "U";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="w-full flex items-center justify-between mb-8">
      <h1 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
        Mon compte
      </h1>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="Menu du compte"
          className="flex items-center gap-2 p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
        >
          {!imgError ? (
            <img
              src="/default-avatar.png"
              alt={displayName}
              width={36}
              height={36}
              onError={() => setImgError(true)}
              className="w-9 h-9 rounded-full object-cover border border-neutral-300 dark:border-neutral-700"
            />
          ) : (
            <span className="w-9 h-9 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 flex items-center justify-center text-sm font-semibold border border-neutral-300 dark:border-neutral-700">
              {initial}
            </span>
          )}
        </button>

        {open && (
          <div
            className="
              absolute right-0 mt-2 w-48 rounded-xl shadow-lg border
              bg-white dark:bg-neutral-900
              border-neutral-200 dark:border-neutral-800
              animate-fadeInMenu
              z-50
            "
          >
            <Link
              href={`/${locale}/account/profile`}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Profil
            </Link>

            <Link
              href={`/${locale}/account/orders`}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Mes commandes
            </Link>

            <Link
              href={`/${locale}/account/messages`}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Messages
            </Link>

            <Link
              href={`/${locale}/account/questions`}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Mes questions
            </Link>

            <div className="border-t border-neutral-200 dark:border-neutral-800 my-1" />

            <a
              href="/api/auth/logout"
              className="block px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              Déconnexion
            </a>
          </div>
        )}
      </div>
    </header>
  );
}