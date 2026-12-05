"use client";

// Réglages des notifications :
//   1. activer les notifications sur CET appareil (autorisation + abonnement push) ;
//   2. un interrupteur par type, et l'heure du rappel quotidien ;
//   3. un bouton pour envoyer une notification de test.
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { BellOff, BellRing, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  removePushSubscription,
  savePushSubscription,
  sendTestNotification,
  updateNotificationSettings,
} from "@/lib/actions/notifications";
import { SETTING_KEYS, type NotificationSettings, type SettingKey } from "@/lib/domain/notifications";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

type Support = "checking" | "ok" | "unsupported" | "ios-install" | "no-key";

/** La clé publique VAPID est en « base64 url » : le navigateur la veut en octets. */
function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration() {
  // En production le service worker est déjà enregistré ; en développement on l'enregistre ici.
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

export function NotificationsCard({ initial }: { initial: NotificationSettings }) {
  const [support, setSupport] = useState<Support>("checking");
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [settings, setSettings] = useState(initial);
  const [busy, start] = useTransition();

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    let next: Support = "ok";
    if (!key) next = "no-key";
    else if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      // Sur iPhone, les notifications web n'existent que dans l'app installée (iOS 16.4+).
      next = isIos && !standalone ? "ios-install" : "unsupported";
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- détection des capacités du navigateur au montage
    setSupport(next);
    if (next !== "ok") return;
    setPermission(Notification.permission);
    navigator.serviceWorker.getRegistration("/").then(async (reg) => {
      const sub = await reg?.pushManager.getSubscription();
      setEndpoint(sub?.endpoint ?? null);
    });
  }, []);

  function enable() {
    start(async () => {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        toast.error(t("notifications.denied"));
        return;
      }
      try {
        const reg = await registration();
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyToBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
          }));
        const res = await safeAction(() => savePushSubscription(sub.toJSON(), navigator.userAgent));
        if (!res) return; // réseau coupé : message déjà affiché
        if (!res.ok) throw new Error(res.error);
        setEndpoint(sub.endpoint);
        toast.success(t("notifications.enabled"));
      } catch (e) {
        console.error(e);
        toast.error(t("notifications.subscribeError"));
      }
    });
  }

  function disable() {
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setEndpoint(null);
    });
  }

  function save(patch: Partial<NotificationSettings>) {
    const before = settings;
    setSettings((s) => ({ ...s, ...patch }));
    start(async () => {
      const res = await safeAction(() => updateNotificationSettings(patch));
      if (res?.ok) return;
      setSettings(before); // échec : l'interrupteur revient à sa position
      if (res) toast.error(t("common.error"));
    });
  }

  function test() {
    start(async () => {
      const res = await safeAction(() => sendTestNotification());
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(t("common.error"));
      else if (!res.devices) toast.message(t("notifications.noDevice"));
      else toast.success(t("notifications.testSent"));
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2" data-testid="push-status">
        {support === "checking" && <p className="text-sm text-muted-foreground">…</p>}
        {support === "no-key" && <p className="text-sm text-muted-foreground">{t("notifications.notConfigured")}</p>}
        {support === "unsupported" && <p className="text-sm text-muted-foreground">{t("notifications.unsupported")}</p>}
        {support === "ios-install" && <p className="text-sm text-muted-foreground">{t("notifications.iosInstall")}</p>}
        {support === "ok" && permission === "denied" && (
          <p className="text-sm text-muted-foreground">{t("notifications.blocked")}</p>
        )}
        {support === "ok" && permission !== "denied" && (
          endpoint ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex flex-1 items-center gap-2 text-sm">
                <BellRing className="size-4 text-emerald-500" /> {t("notifications.onThisDevice")}
              </p>
              <Button size="sm" variant="outline" disabled={busy} onClick={test}>
                <Send /> {t("notifications.test")}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={disable}>
                <BellOff /> {t("notifications.disable")}
              </Button>
            </div>
          ) : (
            <Button disabled={busy} onClick={enable} className="w-full">
              {busy ? <Loader2 className="animate-spin" /> : <BellRing />} {t("notifications.enable")}
            </Button>
          )
        )}
      </div>

      <ul className="space-y-3">
        {SETTING_KEYS.map((key: SettingKey) => (
          <li key={key} className="flex items-start gap-3">
            <div className="flex-1">
              <Label htmlFor={`notif-${key}`} className="text-sm font-medium">
                {t(`notifications.types.${key}`)}
              </Label>
              <p className="text-xs text-muted-foreground">{t(`notifications.help.${key}`)}</p>
            </div>
            <Switch id={`notif-${key}`} checked={settings[key]} onCheckedChange={(v) => save({ [key]: v })} />
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <Label htmlFor="reminder_time" className="flex-1 text-sm">
          {t("notifications.reminderTime")}
        </Label>
        <Input
          id="reminder_time"
          type="time"
          className="w-28"
          disabled={!settings.reminder}
          defaultValue={settings.reminder_time.slice(0, 5)}
          onBlur={(e) => e.target.value && e.target.value !== settings.reminder_time.slice(0, 5) && save({ reminder_time: e.target.value })}
        />
      </div>
    </div>
  );
}
