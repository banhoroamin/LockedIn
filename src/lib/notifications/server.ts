// Notifications côté serveur : file d'envoi (notification_outbox) + envoi Web Push.
//
// Principe : toute notification est d'abord ÉCRITE dans la file avec une heure d'envoi
// (`send_at`), puis `dispatchDue()` envoie celles dont l'heure est passée.
//   • notifications immédiates (ami, défi…) : `notify()` écrit puis lance l'envoi juste
//     après la réponse au navigateur (after) → aucune attente pour l'utilisateur ;
//   • notifications programmées (fin de Pomodoro, rappels…) : envoyées par le job
//     planifié /api/cron/notifications (chaque minute une fois l'app déployée).
import "server-only";
import webpush from "web-push";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_SETTINGS,
  allowed,
  upcomingTimerAlerts,
  type NotificationKind,
  type NotificationSettings,
} from "@/lib/domain/notifications";
import type { TimerState } from "@/lib/domain/timer";

type Admin = ReturnType<typeof createAdminClient>;

export type NotificationInput = {
  userId: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  url?: string;
  dedupKey?: string;
  sendAt?: Date;
  sessionId?: string;
};

// ─── Configuration Web Push ──────────────────────────────────────────────────
let configured: boolean | null = null;
export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  configured = Boolean(pub && priv);
  if (configured) {
    // Identifiant de l'expéditeur : l'adresse du site (https://…). Apple refuse certaines adresses
    // « mailto: » avec l'erreur 403 BadJwtToken (toutes les notifications iPhone échouaient).
    // (La variable VAPID_SUBJECT, une adresse mailto:, n'est donc plus utilisée.) En local, l'adresse
    // http://localhost serait refusée elle aussi : on prend alors l'adresse de production.
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    webpush.setVapidDetails(site?.startsWith("https://") ? site : "https://lockedin-focus.vercel.app", pub!, priv!);
  }
  return configured;
}

// ─── Réglages ────────────────────────────────────────────────────────────────
export async function getSettingsMap(admin: Admin, userIds: string[]): Promise<Map<string, NotificationSettings>> {
  const map = new Map<string, NotificationSettings>();
  if (userIds.length === 0) return map;
  const { data } = await admin.from("notification_settings").select("*").in("user_id", userIds);
  for (const id of userIds) map.set(id, DEFAULT_SETTINGS);
  for (const row of data ?? []) map.set(row.user_id, row);
  return map;
}

// ─── Mise en file ────────────────────────────────────────────────────────────
/** Écrit des notifications dans la file (en respectant les réglages de chacun). */
export async function enqueue(items: NotificationInput[]): Promise<number> {
  if (items.length === 0) return 0;
  const admin = createAdminClient();
  const settings = await getSettingsMap(admin, [...new Set(items.map((i) => i.userId))]);
  const rows = items
    .filter((i) => allowed(i.kind, settings.get(i.userId)))
    .map((i) => ({
      user_id: i.userId,
      kind: i.kind,
      title: i.title.slice(0, 120),
      body: (i.body ?? "").slice(0, 300),
      url: i.url ?? "/",
      dedup_key: i.dedupKey ?? null,
      send_at: (i.sendAt ?? new Date()).toISOString(),
      session_id: i.sessionId ?? null,
    }));
  if (rows.length === 0) return 0;
  // dedup_key unique : une notification déjà prévue/envoyée n'est pas recréée.
  const { error } = await admin.from("notification_outbox").upsert(rows, { onConflict: "dedup_key", ignoreDuplicates: true });
  if (error) console.error("notification_outbox", error);
  return rows.length;
}

/** Notification immédiate : mise en file puis envoi juste après la réponse. */
export async function notify(items: NotificationInput | NotificationInput[]): Promise<void> {
  const list = Array.isArray(items) ? items : [items];
  try {
    if ((await enqueue(list)) > 0) after(() => dispatchDue().then(() => undefined).catch((e) => console.error(e)));
  } catch (e) {
    // Une notification ratée ne doit jamais faire échouer l'action de l'utilisateur.
    console.error("notify", e);
  }
}

// ─── Alertes du chrono ───────────────────────────────────────────────────────
/** Reprogramme les alertes d'une session (à chaque démarrage / pause / reprise / fin). */
export async function scheduleTimerAlerts(userId: string, sessionId: string, state: TimerState | null, nowMs = Date.now()) {
  const admin = createAdminClient();
  // Session terminée ou abandonnée : plus aucune alerte à envoyer.
  if (!state) {
    await admin.from("notification_outbox").delete().eq("session_id", sessionId).is("sent_at", null);
    return;
  }
  // On efface seulement les alertes À VENIR, puis on recrée les bonnes.
  // ⚠️ Une alerte dont l'heure est déjà passée (fin de bloc il y a quelques secondes, pas encore
  // envoyée par le job de la minute) est GARDÉE et envoyée tout de suite : avant, l'app qui se
  // synchronisait pile à la fin du bloc l'effaçait, et la notification n'arrivait jamais.
  const nowIso = new Date(nowMs).toISOString();
  const deleteFuture = () =>
    admin.from("notification_outbox").delete().eq("session_id", sessionId).is("sent_at", null).gt("send_at", nowIso);
  await deleteFuture();
  const alerts = upcomingTimerAlerts(state, nowMs);
  if (alerts.length > 0) {
    await enqueue(
      alerts.map((a) => ({
        userId,
        kind: "timer" as const,
        title: a.title,
        body: a.body,
        url: a.opensRecap ? `/sessions/${sessionId}/recap` : "/",
        sessionId,
        sendAt: new Date(a.at),
        // la clé contient l'heure prévue : reprendre après une pause recrée bien une alerte
        dedupKey: `timer:${sessionId}:${a.key}:${a.at}`,
      })),
    );
    // Garde-fou : une action plus récente (pause, fin) a pu passer PENDANT cette programmation
    // et effacer les alertes avant qu'on les écrive. Si la session ne tourne plus, on nettoie.
    const { data: row } = await admin.from("sessions").select("status").eq("id", sessionId).maybeSingle();
    if (row?.status !== "running") await deleteFuture();
  }
  // Alerte échue pas encore envoyée → envoi immédiat.
  const { data: due } = await admin
    .from("notification_outbox")
    .select("id")
    .eq("session_id", sessionId)
    .is("sent_at", null)
    .lte("send_at", nowIso)
    .limit(1);
  if ((due ?? []).length > 0) await dispatchDue();
}

// ─── Envoi ───────────────────────────────────────────────────────────────────
type OutboxRow = { id: string; user_id: string; kind: string; title: string; body: string; url: string };

/** Envoie les notifications dont l'heure est passée. Renvoie le nombre envoyé. */
export async function dispatchDue(limit = 100): Promise<number> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const { data: due } = await admin
    .from("notification_outbox")
    .select("id")
    .is("sent_at", null)
    .lte("send_at", nowIso)
    .lt("attempts", 3)
    .order("send_at")
    .limit(limit);
  if (!due || due.length === 0) return 0;

  // « Réservation » : on marque les lignes comme envoyées AVANT d'envoyer. Si deux envois
  // tournent en même temps, chacun ne récupère que les lignes qu'il a réussi à marquer.
  const { data: claimed } = await admin
    .from("notification_outbox")
    .update({ sent_at: nowIso })
    .in("id", due.map((d) => d.id))
    .is("sent_at", null)
    .select("id, user_id, kind, title, body, url");
  const rows = (claimed ?? []) as OutboxRow[];
  if (rows.length === 0 || !pushConfigured()) return 0;

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", [...new Set(rows.map((r) => r.user_id))]);
  const byUser = new Map<string, NonNullable<typeof subs>>();
  for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  const dead: string[] = [];
  const failed: string[] = [];
  let sent = 0;
  await Promise.all(
    rows.map(async (row) => {
      const payload = JSON.stringify({
        title: row.title,
        body: row.body,
        url: row.url,
        // même étiquette que l'alarme locale (src/lib/alarm.ts) : pas de doublon si l'app est ouverte
        tag: row.kind === "timer" ? "lockedin-timer" : row.id,
      });
      let ok = false;
      for (const s of byUser.get(row.user_id) ?? []) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
            TTL: 3600,
            urgency: row.kind === "timer" ? "high" : "normal",
          });
          ok = true;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          // 404 / 410 : l'appareil s'est désabonné → on l'oublie.
          if (status === 404 || status === 410) dead.push(s.id);
          // On garde la raison donnée par le service (ex. Apple : {"reason":"BadJwtToken"}).
          else console.error("web-push", status, (e as { body?: string }).body ?? (e as Error).message);
        }
      }
      if (ok) sent++;
      else if ((byUser.get(row.user_id) ?? []).length > 0) failed.push(row.id);
    }),
  );

  if (dead.length > 0) await admin.from("push_subscriptions").delete().in("id", dead);
  if (failed.length > 0) {
    // Échec temporaire : on remet en file (3 essais au maximum).
    for (const id of failed) {
      const { data } = await admin.from("notification_outbox").select("attempts").eq("id", id).single();
      await admin.from("notification_outbox").update({ sent_at: null, attempts: (data?.attempts ?? 0) + 1 }).eq("id", id);
    }
  }
  return sent;
}

/** Envoi direct (utilisé par « Envoyer une notification de test »). */
export async function sendTest(userId: string): Promise<{ devices: number }> {
  const admin = createAdminClient();
  const { data } = await admin.from("push_subscriptions").select("id").eq("user_id", userId);
  await enqueue([{ userId, kind: "test", title: "LockedIn 🔔", body: "Les notifications fonctionnent !", url: "/settings" }]);
  await dispatchDue();
  return { devices: data?.length ?? 0 };
}
