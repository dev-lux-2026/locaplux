"use client";

import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { PartnerModeProvider } from "@/lib/context/PartnerModeContext";

export default function PartnerLayout(
  { children }: { children: ReactNode }
) {
  const { data: session } = useSession();
  const [mode, setMode] = useState<string | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerData, setPartnerData] = useState<any>(null);
  const [counts, setCounts] = useState({ unreadMessages: 0, unreadQuestions: 0 });

  useEffect(() => {
    async function load() {
      const fullUrl = window.location.href;
      const urlObj = new URL(fullUrl);
      const searchParams = urlObj.searchParams;

      const modeParam = searchParams.get("mode");
      const pid = searchParams.get("partnerId");

      setMode(modeParam);
      setPartnerId(pid);

      if (modeParam === "admin-overwatch" && pid) {
        const res = await fetch(`/api/admin/partners/${pid}`);
        const data = await res.json();
        setPartnerData(data);
      }
    }

    load();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    let active = true;

    const loadCounts = async () => {
      try {
        const res = await fetch("/api/unread-counts");
        if (res.ok && active) {
          const data = await res.json();
          setCounts({
            unreadMessages: data.unreadMessages || 0,
            unreadQuestions: data.unreadQuestions || 0,
          });
        }
      } catch {
        // ignore
      }
    };

    loadCounts();
    const interval = setInterval(loadCounts, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session?.user]);

  const nav = [
    { href: "/partner/dashboard", label: "Dashboard", sub: null, badge: 0 },
    { href: "/partner/products", label: "Mes produits", sub: null, badge: 0 },
    { href: "/product/new", label: "➕ Ajouter un produit", sub: null, badge: 0 },
    { href: "/partner/orders", label: "Commandes", sub: null, badge: 0 },
    {
      href: "/partner/messages",
      label: "Messages commandes",
      sub: "Suivi après achat",
      badge: counts.unreadMessages,
    },
    {
      href: "/partner/dashboard/questions",
      label: "Questions produits",
      sub: "Clients avant achat",
      badge: counts.unreadQuestions,
    },
    { href: "/partner/payouts", label: "Paiements", sub: null, badge: 0 },
    { href: "/partner/account", label: "Mon compte", sub: null, badge: 0 },
    { href: "/partner/settings", label: "Paramètres", sub: null, badge: 0 },
  ];

  const overwatchMenu = [
    { href: "/partner/products", label: "Produits" },
    { href: "/partner/orders", label: "Commandes" },
    { href: "/partner/messages", label: "Messages" },
    { href: "/partner/account", label: "Profil" },
    { href: "/partner/settings", label: "Paramètres" },
  ];

  const readOnly = mode === "admin-overwatch";
  const userRole = (session?.user as any)?.role;
  const showPartnerSidebar = userRole === "partner" || userRole === "admin";

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {mode === "admin-overwatch" && partnerData && (
        <>
          <div className="bg-red-600 text-white py-2 z-50 flex items-center justify-center gap-8 px-4">
            {partnerData.avatar && (
              <Image
                src={partnerData.avatar}
                alt="Logo partenaire"
                width={40}
                height={40}
                className="rounded-full border border-white shadow"
              />
            )}

            <div className="flex flex-col text-center">
              <span className="font-semibold">
                🛡️ Mode Admin Overwatch — Vous observez :
              </span>

              <span className="font-bold underline text-lg">
                {partnerData.publicName ||
                  partnerData.company ||
                  `${partnerData.firstName} ${partnerData.lastName}`}
              </span>
            </div>

            <div className="flex items-center gap-2 bg-white text-red-700 px-3 py-1 rounded shadow">
              <Link href="/admin/partners" className="font-semibold hover:underline">
                Admin
              </Link>

              <span className="text-gray-500">↔</span>

              <Link
                href={`/partner/dashboard?asAdmin=1${partnerId ? `&partnerId=${partnerId}` : ""}`}
                className="font-semibold hover:underline"
              >
                Partenaire
              </Link>
            </div>
          </div>

          <div className="bg-red-100 border-b border-red-300 py-2 flex justify-center gap-6 text-red-700 font-medium">
            {overwatchMenu.map((item) => (
              <Link
                key={item.href}
                href={`${item.href}?asAdmin=1${partnerId ? `&partnerId=${partnerId}` : ""}`}
                className="hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </>
      )}

      <div className="flex flex-1">
        {showPartnerSidebar && (
          <aside className="w-64 bg-white shadow-md p-6 hidden md:block mt-6">
            <h2 className="text-xl font-bold mb-6">Espace partenaire</h2>

            <nav className="space-y-3">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={
                    mode === "admin-overwatch"
                      ? `${item.href}?asAdmin=1${partnerId ? `&partnerId=${partnerId}` : ""}`
                      : item.href
                  }
                  className="flex items-center justify-between px-2 py-1.5 rounded hover:text-blue-600"
                >
                  <div>
                    <div>{item.label}</div>
                    {item.sub && (
                      <div className="text-[11px] text-gray-500">
                        {item.sub}
                      </div>
                    )}
                  </div>
                  {item.badge > 0 && (
                    <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </Link>
              ))}
            </nav>
          </aside>
        )}

        <PartnerModeProvider readOnly={readOnly}>
          <main className="flex-1 p-8 mt-6">{children}</main>
        </PartnerModeProvider>
      </div>
    </div>
  );
}