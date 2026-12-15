"use client";

import { useEffect, useState } from "react";

export type AdminQuickActionId =
  | "dashboard"
  | "pending_products"
  | "accounting"
  | "categories"
  | "support";

export interface AdminQuickActionOption {
  id: AdminQuickActionId;
  label: string;
  path: string;
}

const ACTION_STORAGE_KEY = "locaplux_admin_quick_action";
const VIEW_MODE_STORAGE_KEY = "locaplux_admin_view_mode";

export type AdminViewMode = "admin" | "buyer";

export const ADMIN_QUICK_ACTION_OPTIONS: Record<
  AdminQuickActionId,
  { label: string; path: string }
> = {
  dashboard: {
    label: "Dashboard Admin",
    path: "/admin",
  },
  pending_products: {
    label: "Produits en attente",
    path: "/admin/products/pending",
  },
  accounting: {
    label: "Fin de mois & TVA/DAC7",
    path: "/admin/accounting",
  },
  categories: {
    label: "Catégories",
    path: "/admin/categories",
  },
  support: {
    label: "Support Admin",
    path: "/admin/support",
  },
};

export function getAdminQuickActionId(): AdminQuickActionId {
  if (typeof window === "undefined") return "dashboard";
  const saved = window.localStorage.getItem(ACTION_STORAGE_KEY) as AdminQuickActionId | null;
  if (saved && saved in ADMIN_QUICK_ACTION_OPTIONS) {
    return saved;
  }
  return "dashboard";
}

export function setAdminQuickActionId(actionId: AdminQuickActionId): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACTION_STORAGE_KEY, actionId);
  window.dispatchEvent(new Event("locaplux:admin-quick-action-change"));
}

export function useAdminQuickAction(locale: string): AdminQuickActionOption {
  const [actionId, setActionId] = useState<AdminQuickActionId>("dashboard");

  useEffect(() => {
    setActionId(getAdminQuickActionId());
    const syncAction = () => setActionId(getAdminQuickActionId());
    window.addEventListener("storage", syncAction);
    window.addEventListener("locaplux:admin-quick-action-change", syncAction);
    return () => {
      window.removeEventListener("storage", syncAction);
      window.removeEventListener("locaplux:admin-quick-action-change", syncAction);
    };
  }, []);

  const current = ADMIN_QUICK_ACTION_OPTIONS[actionId] || ADMIN_QUICK_ACTION_OPTIONS.dashboard;
  return {
    id: actionId,
    label: current.label,
    path: `/${locale}${current.path}`,
  };
}

export function getAdminViewMode(): AdminViewMode {
  if (typeof window === "undefined") return "admin";
  const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) as AdminViewMode | null;
  return saved === "buyer" ? "buyer" : "admin";
}

export function setAdminViewMode(mode: AdminViewMode): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  window.dispatchEvent(new Event("locaplux:admin-view-mode-change"));
}

export function useAdminViewMode(): [AdminViewMode, (mode: AdminViewMode) => void] {
  const [mode, setModeState] = useState<AdminViewMode>("admin");

  useEffect(() => {
    setModeState(getAdminViewMode());
    const syncMode = () => setModeState(getAdminViewMode());
    window.addEventListener("storage", syncMode);
    window.addEventListener("locaplux:admin-view-mode-change", syncMode);
    return () => {
      window.removeEventListener("storage", syncMode);
      window.removeEventListener("locaplux:admin-view-mode-change", syncMode);
    };
  }, []);

  const updateMode = (nextMode: AdminViewMode) => {
    setModeState(nextMode);
    setAdminViewMode(nextMode);
  };

  return [mode, updateMode];
}