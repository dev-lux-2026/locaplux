"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import MessageSkeleton from "@/components/ui/MessageSkeleton";

type Message = {
  id: string;
  text: string | null;
  image: string | null;
  createdAt: string;
  read: boolean;
  sender: {
    id: string;
    publicName: string | null;
    name: string | null;
  };
};

type Conversation = {
  id: string;
  order: {
    id: string;
    status: string;
    items?: {
      id: string;
      product?: { id: string; name: string } | null;
    }[];
  };
  messages: Message[];
};

export default function AccountConversationPage() {
  const params = useParams();
  const conversationId = params?.conversationId as string;

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ url: string; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clearPendingImage = () => {
    setPendingImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };
  const [deleting, setDeleting] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const res = await fetch(`/api/messages/${conversationId}`);
    if (res.ok) {
      const data = await res.json();
      setConversation(data);

      // Marquer les messages reçus comme lus
      await fetch("/api/messages/read", {
        method: "POST",
        body: JSON.stringify({ conversationId }),
        headers: { "Content-Type": "application/json" },
      });

      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    }
  };

  useEffect(() => {
    if (conversationId) load();
  }, [conversationId]);

  const onSend = async () => {
    if (!message.trim()) return;
    setSending(true);

    const res = await fetch("/api/messages/create", {
      method: "POST",
      body: JSON.stringify({ conversationId, text: message }),
      headers: { "Content-Type": "application/json" },
    });

    setSending(false);

    if (res.ok) {
      setMessage("");
      await load();
    }
  };

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);

    const formData = new FormData();
    formData.append("file", file);
    if (conversationId) {
      formData.append("conversationId", conversationId);
    }

    const uploadRes = await fetch("/api/messages/upload", {
      method: "POST",
      body: formData,
    });

    setUploading(false);

    if (!uploadRes.ok) return;

    const { url } = await uploadRes.json();

    const res = await fetch("/api/messages/create", {
      method: "POST",
      body: JSON.stringify({ conversationId, image: url }),
      headers: { "Content-Type": "application/json" },
    });

    if (res.ok) {
      await load();
    }

    e.target.value = "";
  };

  const onDeleteConversation = async () => {
    if (!conversation || deleting) return;
    const confirmed = window.confirm(
      "Supprimer définitivement cette conversation et tous ses messages ?"
    );
    if (!confirmed) return;

    setDeleting(true);
    const res = await fetch(`/api/messages/${conversation.id}`, {
      method: "DELETE",
    });
    setDeleting(false);

    if (res.ok) {
      window.location.href = "/account/messages";
    }
  };

  /* -----------------------------------
     🔥 SKELETON PREMIUM
  ----------------------------------- */
  if (!conversation) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C]">
        <div className="max-w-3xl mx-auto py-10 px-4 space-y-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <MessageSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  const isClosed =
    conversation.order.status === "delivered" ||
    conversation.order.status === "cancelled";

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] bg-gray-50 dark:bg-[#0B0B0C]">

      {/* HEADER */}
      <div className="p-4 border-b bg-white dark:bg-[#0F0F10] border-gray-200 dark:border-white/10 shadow-sm flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium tracking-[0.2em] text-gray-500 dark:text-gray-400 uppercase">
            Locaplux • Messages
          </div>

          <div className="text-2xl font-semibold text-gray-900 dark:text-white mt-1">
            Conversation partenaire
          </div>

          {(() => {
            const items = conversation.order.items ?? [];
            const firstProductName = items[0]?.product?.name;
            const extraCount = items.length > 1 ? items.length - 1 : 0;
            const productLabel = firstProductName
              ? extraCount > 0
                ? `${firstProductName} + ${extraCount} autre(s) article(s)`
                : firstProductName
              : null;

            return (
              <div className="mt-1 space-y-0.5">
                {productLabel && (
                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {productLabel}
                  </div>
                )}
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Commande #{conversation.order.id}
                </div>
              </div>
            );
          })()}
        </div>

        {isClosed && (
          <button
            type="button"
            onClick={onDeleteConversation}
            disabled={deleting}
            className="px-3 py-1.5 text-xs font-medium rounded-xl border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-950/40 transition disabled:opacity-50"
          >
            {deleting ? "Suppression..." : "Supprimer définitivement"}
          </button>
        )}
      </div>

      {/* MESSAGES */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50 dark:bg-[#0B0B0C]">
        {conversation.messages.map((m) => {
          const isMe = m.sender.id === "buyer";

          return (
            <div
              key={m.id}
              className={`flex flex-col ${
                isMe ? "items-end text-right" : "items-start text-left"
              }`}
            >
              {/* Auteur + date */}
              <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                {m.sender.publicName || m.sender.name || "Utilisateur"} •{" "}
                {new Date(m.createdAt).toLocaleString("fr-FR")}
              </div>

              {/* Message texte */}
              {m.text && (
                <div
                  className={`px-4 py-2 rounded-2xl shadow-sm max-w-xs text-sm leading-relaxed ${
                    isMe
                      ? "bg-black text-white rounded-br-none"
                      : "bg-white dark:bg-[#1A1A1C] text-gray-800 dark:text-gray-200 rounded-bl-none border border-gray-200 dark:border-white/10"
                  }`}
                >
                  {m.text}
                </div>
              )}

              {/* Image */}
              {m.image && (
                <img
                  src={m.image}
                  alt="Pièce jointe"
                  className="mt-2 max-w-xs rounded-xl border border-gray-200 dark:border-white/10 shadow-sm"
                />
              )}
            </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      {/* INPUT */}
      <div className="border-t p-3 bg-white dark:bg-[#0F0F10] border-gray-200 dark:border-white/10 flex gap-2 items-center shadow-sm">

        {/* Upload */}
        <label className="cursor-pointer px-3 py-2 text-sm bg-gray-100 dark:bg-[#1A1A1C] text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-200 dark:hover:bg-[#2A2A2C] transition">
          📎
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onUpload}
          />
        </label>

        {/* Champ texte */}
        <input
          className="flex-1 border border-gray-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm bg-white dark:bg-[#1A1A1C] text-gray-900 dark:text-white focus:ring-2 focus:ring-black dark:focus:ring-white"
          placeholder="Écrire un message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        {/* Bouton envoyer */}
        <button
          onClick={onSend}
          disabled={sending || !message.trim()}
          className="px-4 py-2 text-sm bg-black dark:bg-white text-white dark:text-black rounded-xl hover:bg-gray-900 dark:hover:bg-gray-200 transition disabled:opacity-50"
        >
          Envoyer
        </button>

        {uploading && (
          <span className="text-xs text-gray-400 dark:text-gray-500">
            Upload…
          </span>
        )}
        {pendingImage && (
          <div className="flex items-center gap-2 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#141417] px-2.5 py-1.5">
            <img
              src={pendingImage.url}
              alt={pendingImage.name}
              className="h-9 w-9 rounded-lg object-cover"
            />
            <span className="max-w-[140px] truncate text-xs text-gray-700 dark:text-gray-300">
              {pendingImage.name}
            </span>
            <button
              type="button"
              onClick={clearPendingImage}
              aria-label="Retirer la photo"
              className="rounded-md px-1.5 py-0.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              Retirer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}