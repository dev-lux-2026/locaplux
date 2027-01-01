"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NotifItem = {
  id: string;
  type: "vat_submitted" | "partner_pending" | "product_pending";
  title: string;
  description: string;
  href: string;
  createdAt: string;
};

export default function AdminNotificationBell() {
  const pathname = usePathname();
  const locale = pathname?.split("/")[1] || "fr";

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const [seenAt, setSeenAt] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("locaplux_admin_notif_seen_at");
    if (saved) setSeenAt(saved);

    let active = true;
    const load = () => {
      fetch("/api/admin/notifications", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data) return;
          setItems(Array.isArray(data.items) ? data.items : []);
        })
        .catch(() => {});
    };

    load();
    const timer = window.setInterval(load, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const unreadItems = seenAt
    ? items.filter((i) => new Date(i.createdAt) > new Date(seenAt))
    : items;

  function markAllRead() {
    const now = new Date().toISOString();
    setSeenAt(now);
    window.localStorage.setItem("locaplux_admin_notif_seen_at", now);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications admin"
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-gray-200 bg-white hover:bg-gray-50"
      >
        <span className="text-lg leading-none">🔔</span>
        {unreadItems.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-semibold flex items-center justify-center">
            {unreadItems.length > 99 ? "99+" : unreadItems.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 max-w-[90vw] rounded-xl border bg-white shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
            <span className="text-sm font-semibold">Alertes admin ({items.length})</span>
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs text-blue-600 hover:underline"
            >
              Tout marquer comme lu
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y">
            {items.length === 0 ? (
              <p className="p-4 text-sm text-gray-500">Aucune alerte en attente.</p>
            ) : (
              items.map((item) => (
                <Link
                  key={item.id}
                  href={`/${locale}${item.href}`}
                  onClick={() => setOpen(false)}
                  className="block p-3.5 hover:bg-gray-50 transition"
                >
                  <p className="text-sm font-medium text-gray-900">{item.title}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{item.description}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}