"use client";

// Écoute Supabase Realtime : dès qu'une session, une amitié ou une réaction visible
// par moi change, on recharge les données de la page (router.refresh).
// La RLS s'applique aussi au temps réel : je ne reçois que ce que j'ai le droit de lire.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TABLES = ["sessions", "friendships", "reactions"] as const;

export function RealtimeRefresh() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Plusieurs changements d'affilée → un seul rechargement (après 400 ms de calme).
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    const channel = supabase.channel("friends-live");
    for (const table of TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    // Une fois l'abonnement actif, on le signale sur la page (utile aux tests automatiques,
    // qui attendent ce signal avant de provoquer un changement).
    channel.subscribe((status) => {
      document.documentElement.dataset.realtime = status === "SUBSCRIBED" ? "ready" : "off";
    });

    // Au retour sur l'app (téléphone sorti de veille), on rafraîchit aussi.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      delete document.documentElement.dataset.realtime;
      supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
