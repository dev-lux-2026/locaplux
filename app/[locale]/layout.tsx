import { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import { Toaster } from "react-hot-toast";

export default async function LocaleLayout(
  { children, params }: { children: ReactNode; params: { locale: string } }
) {
  const locale = params.locale;

  try {
    const home = (await import(`./messages/${locale}/${locale}.json`)).default;
    const homeConnected = (await import(`./messages/${locale}/HomeConnected.json`)).default;

    return (
      <NextIntlClientProvider locale={locale} messages={{ ...home, ...homeConnected }}>
        <Header />
        <main>{children}</main>
        <footer className="border-t border-gray-200 dark:border-white/10 bg-white dark:bg-[#0F0F10]">
          <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-gray-600 dark:text-gray-400">
            <span>Locaplux • Marketplace UE</span>
            <Link
              href={`/${locale}/retractation`}
              className="inline-flex items-center px-3 py-1.5 rounded-lg border border-gray-300 dark:border-white/15 font-medium text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition"
            >
              Rétractation en ligne
            </Link>
          </div>
        </footer>
        <Toaster position="top-right" reverseOrder={false} />
      </NextIntlClientProvider>
    );
  } catch (error) {
    console.error(error);
    notFound();
  }
}