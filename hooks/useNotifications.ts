"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

export function useNotifications() {
  const { data: session } = useSession();
  const [notification, setNotification] = useState<any>(null);

  useEffect(() => {
    if (!session?.user) return;

    const es = new EventSource("/api/sse/notifications");

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setNotification(data);
      } catch (err) {
        console.error("Erreur SSE :", err);
      }
    };

    es.onerror = () => {
      es.close();
    };

    return () => es.close();
  }, [session?.user]);

  return notification;
}