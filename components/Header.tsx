"use client";

import Link from "next/link";
import CartBadge from "@/components/CartBadge";
import {
  clearCartOwner,
  clearLocalCart,
  flushCartToServer,
  syncCartForUser,
} from "@/lib/cart";
import { useSession, signOut } from "next-auth/react";
import { useState, useEffect, useRef } from "react";
import { usePathname, useSearchParams, useRouter, useParams } from "next/navigation";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { usePartnerQuickAction } from "@/lib/partnerQuickAction";
import { useAdminQuickAction, useAdminViewMode } from "@/lib/adminQuickAction";
import ThemeIcon from "@/components/theme/ThemeIcon";
import { useTranslations } from "next-intl";

export default function Header() {
  const t = useTranslations("Header");
  const { data: session } = useSession();
  const [openMenu, setOpenMenu] = useState(false);
  const [openNotif, setOpenNotif] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const [bellSilencedForCount, setBellSilencedForCount] = useState<number | null>(null);
  const [counts, setCounts] = useState({
    unreadMessages: 0,
    unreadQuestions: 0,
    newOrders: 0,
  });
  const [adminAlerts, setAdminAlerts] = useState<{
    count: number;
    items: Array<{
      id: string;
      type: "vat_submitted" | "partner_pending" | "product_pending" | "support_ticket" | "category_pending" | "product_report" | "fraud_attempt";
      title: string;
      description: string;
      href: string;
      createdAt: string;
    }>;
  }>({ count: 0, items: [] });

  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const params = useParams();
  const locale = String(params?.locale || "fr");
  const role = (session?.user as { role?: string } | undefined)?.role;
  const quickAction = usePartnerQuickAction(locale);
  const adminQuickAction = useAdminQuickAction(locale);
  const [adminViewMode, setAdminViewMode] = useAdminViewMode();

  const userName = session?.user?.name || session?.user?.email || "";
  const initial = userName ? userName.charAt(0).toUpperCase() : "?";

  const isIntroPage = pathname === "/" || pathname === `/${locale}`;

  const hideBecomePartner =
    pathname === "/register/partner" ||
    pathname === `/${locale}/register/partner` ||
    pathname.startsWith("/register/partner/") ||
    pathname.startsWith(`/${locale}/register/partner/`);

  const showLogoutMessage = searchParams.get("logout") === "1";
  const showUnauthorizedMessage = searchParams.get("error") === "unauthorized";

  const [visibleLogoutMessage, setVisibleLogoutMessage] = useState(showLogoutMessage);
  const [visibleUnauthorizedMessage, setVisibleUnauthorizedMessage] = useState(showUnauthorizedMessage);

  useEffect(() => {
    if (showLogoutMessage || showUnauthorizedMessage) {
      const timer = setTimeout(() => {
        setVisibleLogoutMessage(false);
        setVisibleUnauthorizedMessage(false);
        router.replace(pathname);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [showLogoutMessage, showUnauthorizedMessage, pathname, router]);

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
            newOrders: data.newOrders || 0,
          });
        }
      } catch {
        // ignore network errors
      }
    };

    loadCounts();
    const interval = setInterval(loadCounts, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session?.user, pathname]);
  useEffect(() => {
    if (role !== "admin") {
      setAdminAlerts({ count: 0, items: [] });
      return;
    }
    let active = true;
    const loadAdminAlerts = async () => {
      try {
        const res = await fetch("/api/admin/notifications", { cache: "no-store" });
        if (res.ok && active) {
          const data = await res.json();
          setAdminAlerts({
            count: Number(data?.count || 0),
            items: Array.isArray(data?.items) ? data.items : [],
          });
        }
      } catch {}
    };
    void loadAdminAlerts();
    const interval = setInterval(loadAdminAlerts, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [role, pathname, openNotif]);


  const sessionUserId = (session?.user as { id?: string } | undefined)?.id ?? null;

  useEffect(() => {
    if (!sessionUserId) return;
    void syncCartForUser(sessionUserId);
  }, [sessionUserId]);
  const totalNotifs =
    counts.unreadMessages + counts.unreadQuestions + counts.newOrders;
  const effectiveTotalNotifs = totalNotifs + (role === "admin" ? adminAlerts.count : 0);

  useEffect(() => {
    if (effectiveTotalNotifs === 0) {
      setBellSilencedForCount(null);
    } else if (bellSilencedForCount !== null && effectiveTotalNotifs > bellSilencedForCount) {
      setBellSilencedForCount(null);
    }
  }, [effectiveTotalNotifs, bellSilencedForCount]);

  useEffect(() => {
    if (!openNotif) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setOpenNotif(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenNotif(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openNotif]);

  const shouldRingBell =
    effectiveTotalNotifs > 0 && !openNotif && bellSilencedForCount !== effectiveTotalNotifs;

  const messagesHref =
    role === "partner" ? `/${locale}/partner/messages` : `/${locale}/account/messages`;

  const questionsHref =
    role === "partner"
      ? `/${locale}/partner/dashboard/questions`
      : `/${locale}/account/questions`;

  const handleLogout = async () => {
    setOpenMenu(false);
    await flushCartToServer(false);
    clearLocalCart();
    clearCartOwner();
    await signOut({ callbackUrl: `/${locale}/home?logout=1` });
  };
  return (
    <header
      id="main-header"
      className={
        "w-full bg-black text-white relative border-b border-white/10 " +
        (isIntroPage
          ? "opacity-0 transition-opacity duration-[2400ms] ease-out"
          : "opacity-100")
      }
    >
      {visibleLogoutMessage && (
        <div className="w-full bg-green-600 text-white text-center py-2 text-sm">
          {t("logoutMessage")}
        </div>
      )}

      {visibleUnauthorizedMessage && (
        <div className="w-full bg-red-600 text-white text-center py-2 text-sm">
          {t("unauthorizedMessage")}
        </div>
      )}

      <div className="max-w-7xl mx-auto flex items-center justify-between py-3 px-4 gap-3">
        <div className="flex items-center gap-4">
          <Link href={`/${locale}/home`} className="text-xl font-semibold tracking-tight">
            Locaplux
          </Link>

          <p className="text-xs text-gray-400 hidden lg:block leading-none">
            {t("slogan")}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <LanguageSwitcher />

          {role === "partner" ? (
            <Link
              href={quickAction.path}
              className="hidden md:inline-block text-[12px] px-3.5 py-1.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-300/30 hover:bg-amber-400/25 transition font-medium"
            >
              + {quickAction.label}
            </Link>
          ) : role === "admin" ? (
            <Link
              href={adminQuickAction.path}
              className="hidden md:inline-block text-[12px] px-3.5 py-1.5 rounded-full bg-red-500/15 text-red-200 border border-red-400/30 hover:bg-red-500/25 transition font-medium"
            >
              {adminQuickAction.label}
            </Link>
          ) : (
            !hideBecomePartner && (
              <Link
                href={`/${locale}/partner`}
                className="hidden md:inline-block text-[12px] px-3 py-1.5 text-gray-300 hover:text-white transition"
              >
                Devenir partenaire
              </Link>
)
          )}
          <CartBadge />

          {!session && (
            <>
              <Link
                href={`/${locale}/login`}
                className="text-[12px] px-3.5 py-1.5 border border-white/30 rounded-full hover:bg-white/10 transition"
              >
                Se connecter
              </Link>
              <Link
                href={`/${locale}/register`}
                className="text-[12px] px-3.5 py-1.5 bg-white text-black font-medium rounded-full hover:bg-gray-200 transition"
              >
                S’inscrire
              </Link>
            </>
          )}

          {session && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label={t("notifications")}
                onClick={() => {
                  setOpenNotif((v) => {
                    const next = !v;
                    if (next && effectiveTotalNotifs > 0) {
                      setBellSilencedForCount(effectiveTotalNotifs);
                    }
                    return next;
                  });
                  setOpenMenu(false);
                }}
                className="relative px-2 py-1 rounded hover:bg-white/10 transition"
              >
                <span className={`text-xl ${shouldRingBell ? "animate-bell-ring" : ""}`}>
                  🔔
                </span>

                {effectiveTotalNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-full">{effectiveTotalNotifs > 99 ? "99+" : effectiveTotalNotifs}</span>
                )}
              </button>

              {openNotif && (
                <div
                  className="absolute right-0 mt-2 w-72
                             bg-white dark:bg-[#18181A]
                             text-black dark:text-white
                             border border-gray-200 dark:border-white/10
                             rounded-md shadow-lg text-[13px] overflow-hidden z-20"
                >
                  <div className="px-3 py-2 font-semibold bg-gray-100 dark:bg-white/5 flex items-center justify-between">
                    <span>{t("notifications")}</span>
                    {effectiveTotalNotifs > 0 && (
                      <span className="text-[11px] font-normal text-gray-500 dark:text-gray-400">
                        {effectiveTotalNotifs} en attente
                      </span>
                    )}
                  </div>

                  {effectiveTotalNotifs === 0 && (
                    <div className="px-3 py-3 text-gray-600 dark:text-gray-400">
                      {t("noNotifications")}
                    </div>
                  )}
{role === "admin" && adminAlerts.items.length > 0 && (
              <div className="border-t border-gray-200 dark:border-white/10 mt-1 pt-1">
                <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Alertes admin ({adminAlerts.count})
                </div>
                {adminAlerts.items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/${locale}${item.href}`}
                    onClick={() => setOpenNotif(false)}
                    className="block px-3 py-2 text-[12px] hover:bg-gray-100 dark:hover:bg-white/5"
                  >
                    <div className="font-medium">{item.title}</div>
                    <div className="text-[11px] text-gray-500 dark:text-gray-400">{item.description}</div>
                  </Link>
                ))}
                    </div>
                  )}

                  {role === "partner" && counts.newOrders > 0 && (
                    <Link
                      href={`/${locale}/partner/dashboard`}
                      onClick={() => setOpenNotif(false)}
                      className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      <div>
                        <p className="font-medium text-gray-900 dark:text-white">
                          {t("newOrder")}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {counts.newOrders} commande{counts.newOrders > 1 ? "s" : ""} à traiter
                        </p>
                      </div>
                      <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                        {counts.newOrders}
                      </span>
                    </Link>
                  )}

                  {role !== "admin" && counts.unreadMessages > 0 && (
                    <Link
                      href={messagesHref}
                      onClick={() => setOpenNotif(false)}
                      className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      <div>
                        <p className="font-medium">Messages commandes</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Nouveaux messages à consulter
                        </p>
                      </div>
                      <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                        {counts.unreadMessages}
                      </span>
                    </Link>
                  )}

                  {role !== "admin" && counts.unreadQuestions > 0 && (
                    <Link
                      href={questionsHref}
                      onClick={() => setOpenNotif(false)}
                      className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      <div>
                        <p className="font-medium">Questions produits</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {role === "partner"
                            ? "Questions clients en attente"
                            : "Nouvelles réponses reçues"}
                        </p>
                      </div>
                      <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                        {counts.unreadQuestions}
                      </span>
                    </Link>
                  )}

                  {role === "partner" && (
                    <Link
                      href={`/${locale}/partner/notifications`}
                      onClick={() => setOpenNotif(false)}
                      className="block px-3 py-2 text-blue-600 dark:text-blue-400
                                 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      {t("seeAllNotifications")}
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          <ThemeIcon />

          {session && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu((v) => !v);
                  setOpenNotif(false);
                }}
                className="relative flex items-center gap-2 px-2 py-1 rounded-full hover:bg-white/10 transition"
              >
                <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center text-[13px] font-semibold">
                  {initial}
                </div>
                <span className="hidden sm:inline text-[13px] max-w-[120px] truncate">
                  {userName}
                </span>
              </button>

              {openMenu && (
                <div
                  className="absolute right-0 mt-2 w-64
                             bg-white dark:bg-[#18181A]
                             text-black dark:text-white
                             border border-gray-200 dark:border-white/10
                             rounded-md shadow-lg text-[13px] overflow-hidden z-20"
                >
                  {role === "admin" && adminViewMode === "admin" ? (
                    <>
                      <div className="px-3 py-2 bg-red-500/10 text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                        Mode Administrateur
                      </div>

                      <Link
                        href={`/${locale}/admin`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 font-semibold"
                      >
                        {t("adminDashboard")}
                      </Link>

                      <Link
                        href={`/${locale}/admin/products/pending`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                      >
                        Produits à valider
                      </Link>

                      <Link
                        href={`/${locale}/admin/accounting`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                      >
                        Fin de mois & TVA/DAC7
                      </Link>

                      <Link
                        href={`/${locale}/admin/categories`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                      >
                        Catégories
                      </Link>

                      <Link
                        href={`/${locale}/admin/support`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                      >
                        Support Admin
                      </Link>

                      <Link
                        href={`/${locale}/admin/settings`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 border-b border-gray-100 dark:border-white/5"
                      >
                        Paramètres Admin
                      </Link>

                      <button
                        type="button"
                        onClick={() => {
                          setAdminViewMode("buyer");
                          setOpenMenu(false);
                          router.push(`/${locale}/home`);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 text-blue-600 dark:text-blue-400 font-medium"
                      >
                        Basculer en mode Acheteur
                      </button>
                    </>
                  ) : (
                    <>
                      {role === "admin" && adminViewMode === "buyer" && (
                        <div className="px-3 py-2 bg-blue-500/10 flex items-center justify-between gap-2 border-b border-gray-200 dark:border-white/10">
                          <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            Mode Acheteur actif
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAdminViewMode("admin");
                              setOpenMenu(false);
                              router.push(`/${locale}/admin`);
                            }}
                            className="text-[11px] font-semibold underline text-red-600 dark:text-red-400"
                          >
                            Retour Admin
                          </button>
                        </div>
                      )}

                      {role !== "partner" && (
                        <Link
                          href={`/${locale}/account/profile`}
                          onClick={() => setOpenMenu(false)}
                          className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                        >
                          {t("profile")}
                        </Link>
                      )}

                      {role === "partner" && (
                        <Link
                          href={`/${locale}/partner/account`}
                          onClick={() => setOpenMenu(false)}
                          className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 font-semibold text-blue-600"
                        >
                          {t("partnerAccount")}
                        </Link>
                      )}

                      <Link
                        href={`/${locale}/account/orders`}
                        onClick={() => setOpenMenu(false)}
                        className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5"
                      >
                        {t("orders")}
                      </Link>

                      <Link
                        href={messagesHref}
                        onClick={() => setOpenMenu(false)}
                        className="flex items-center justify-between px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 border-t border-gray-100 dark:border-white/5"
                      >
                        <div>
                          <div className="font-medium">Messages commandes</div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400">
                            Suivi après achat
                          </div>
                        </div>
                        {role !== "admin" && counts.unreadMessages > 0 && (
                          <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            {counts.unreadMessages}
                          </span>
                        )}
                      </Link>

                      <Link
                        href={questionsHref}
                        onClick={() => setOpenMenu(false)}
                        className="flex items-center justify-between px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 border-b border-gray-100 dark:border-white/5"
                      >
                        <div>
                          <div className="font-medium">Questions produits</div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400">
                            {role === "partner"
                              ? "Questions clients avant achat"
                              : "Réponses avant achat"}
                          </div>
                        </div>
                        {role !== "admin" && counts.unreadQuestions > 0 && (
                          <span className="bg-red-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            {counts.unreadQuestions}
                          </span>
                        )}
                      </Link>

                      {role === "partner" && (
                        <Link
                          href={`/${locale}/partner/dashboard`}
                          onClick={() => setOpenMenu(false)}
                          className="block px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 font-semibold text-blue-600"
                        >
                          {t("partnerDashboard")}
                        </Link>
                      )}
                    </>
                  )}

                  <button
                    className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/5 border-t border-gray-200 dark:border-white/10 text-red-600"
                    onClick={handleLogout}
                  >
                    {t("logout")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}