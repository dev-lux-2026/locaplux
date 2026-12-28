"use client";

import { signOut } from "next-auth/react";
import { clearCartOwner, clearLocalCart } from "@/lib/cart";

export default function LogoutButton() {
  const handleClick = () => {
    clearLocalCart();
    clearCartOwner();
    signOut();
  };

  return (
    <button
      onClick={handleClick}
      className="px-4 py-2 bg-red-600 text-white rounded"
    >
      Déconnexion
    </button>
  );
}