import { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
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
        <Toaster position="top-right" reverseOrder={false} />
      </NextIntlClientProvider>
    );
  } catch (error) {
    console.error(error);
    notFound();
  }
}