// Alarme de fin de bloc : bip sonore généré (aucun fichier audio), vibration, notification.
// ⚠️ Sur iPhone, le son ne peut être joué qu'après une interaction de l'utilisateur :
// on « déverrouille » l'audio au clic sur Démarrer / Reprendre (unlockAudio).

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** À appeler dans un gestionnaire de clic pour autoriser le son plus tard. */
export function unlockAudio() {
  const c = getContext();
  if (c && c.state === "suspended") void c.resume();
}

/** Sonnerie : `rings` séries de trois bips (1 = fin de bloc, 5 ≈ 8 s = fin de session). */
export function playAlarm(rings = 1) {
  const c = getContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const start = c.currentTime + 0.05;
  for (let i = 0; i < rings * 3; i++) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    const t0 = start + i * 0.35 + Math.floor(i / 3) * 0.6; // un silence entre deux séries
    // petite enveloppe pour éviter les « clics »
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.3);
  }
}

export function vibrate() {
  // Fonctionne sur Android ; ignoré sur iPhone (non supporté par Safari).
  navigator.vibrate?.([200, 100, 200, 100, 300]);
}

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

/** Affiche une notification locale (si l'utilisateur l'a autorisée). */
export async function notify(title: string, body: string, url = "/") {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: "/pwa-icon/192",
        tag: "lockedin-timer",
        data: { url },
      });
      return;
    }
    new Notification(title, { body, icon: "/pwa-icon/192" });
  } catch {
    // certains navigateurs refusent `new Notification` : sans gravité
  }
}

/**
 * Notification « session en cours » (heure de fin du bloc), affichée en quittant l'app.
 * Même étiquette que les alertes de fin de bloc : celle-ci la remplace au bon moment.
 * `ongoing: true` permet de la retirer au retour sans toucher à une vraie alerte.
 */
export async function showOngoing(title: string, body: string) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.showNotification(title, {
      body,
      icon: "/pwa-icon/192",
      badge: "/pwa-icon/192",
      tag: "lockedin-timer",
      silent: true, // pas de son ni de vibration : c'est un simple rappel
      data: { url: "/", ongoing: true },
    });
  } catch {
    // sans gravité
  }
}

/** Retire la notification « session en cours » (retour dans l'app). */
export async function clearOngoing() {
  if (!notificationsSupported()) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const list = (await reg?.getNotifications({ tag: "lockedin-timer" })) ?? [];
    for (const n of list) if (n.data?.ongoing) n.close();
  } catch {
    // sans gravité
  }
}

export function alarm(title: string, body: string, opts: { rings?: number; url?: string } = {}) {
  playAlarm(opts.rings);
  vibrate();
  // Notification seulement si l'app n'est pas au premier plan (sinon le son suffit).
  if (document.visibilityState !== "visible") void notify(title, body, opts.url);
}
