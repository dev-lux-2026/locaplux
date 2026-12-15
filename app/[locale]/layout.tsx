import { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Toaster } from "react-hot-toast";

export default async function LocaleLayout(
  { children, params }: { children: ReactNode; params: { locale: string } }
) {
  const locale = params.locale;

  try {
    const home = (await import(`./messages/${locale}/${locale}.json`)).default;
    const homeConnected = (await import(`./messages/${locale}/HomeConnected.json`)).default;
    const rightsText =
      typeof home?.rights === "string" ? home.rights : "Tous droits réservés.";

    return (
      <NextIntlClientProvider locale={locale} messages={{ ...home, ...homeConnected }}>
        <div className="min-h-screen flex flex-col">
          <Header />
          <main className="flex-1">{children}</main>
          <Footer rightsText={rightsText} />
        </div>
        <Toaster position="top-right" reverseOrder={false} />
      </NextIntlClientProvider>
    );
  } catch (error) {
    console.error(error);
    notFound();
  }
}