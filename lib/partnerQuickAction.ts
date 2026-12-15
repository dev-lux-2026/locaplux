"use client";

import { useEffect, useState } from "react";

export type PartnerQuickActionId =
  | "add_product"
  | "dashboard"
  | "products"
  | "orders";

export interface PartnerQuickActionOption {
  id: PartnerQuickActionId;
  label: string;
  path: string;
}

const STORAGE_KEY = "locaplux_partner_quick_action";

export const PARTNER_QUICK_ACTION_OPTIONS: Record<
  PartnerQuickActionId,
  { label: string; path: string }
> = {
  add_product: {
    label: "Ajouter un produit",
    path: "/product/new",
  },
  dashboard: {
    label: "Dashboard partenaire",
    path: "/partner/dashboard",
  },
  products: {
    label: "Mes produits",
    path: "/partner/products",
  },
  orders: {
    label: "Commandes",
    path: "/partner/orders",
  },
};

export function getPartnerQuickActionId(): PartnerQuickActionId {
  if (typeof window === "undefined") return "add_product";
  const saved = window.localStorage.getItem(STORAGE_KEY) as PartnerQuickActionId | null;
  if (saved && saved in PARTNER_QUICK_ACTION_OPTIONS) {
    return saved;
  }
  return "add_product";
}

export function setPartnerQuickActionId(actionId: PartnerQuickActionId): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, actionId);
  window.dispatchEvent(new Event("locaplux:partner-quick-action-change"));
}

export function usePartnerQuickAction(locale: string): PartnerQuickActionOption {
  const [actionId, setActionId] = useState<PartnerQuickActionId>("add_product");

  useEffect(() => {
    setActionId(getPartnerQuickActionId());
    const syncAction = () => setActionId(getPartnerQuickActionId());
    window.addEventListener("storage", syncAction);
    window.addEventListener("locaplux:partner-quick-action-change", syncAction);
    return () => {
      window.removeEventListener("storage", syncAction);
      window.removeEventListener("locaplux:partner-quick-action-change", syncAction);
    };
  }, []);

  const current = PARTNER_QUICK_ACTION_OPTIONS[actionId] || PARTNER_QUICK_ACTION_OPTIONS.add_product;
  return {
    id: actionId,
    label: current.label,
    path: `/${locale}${current.path}`,
  };
}