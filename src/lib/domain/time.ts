/** Heure actuelle (fonction à part : les pages serveur ne doivent pas appeler Date.now() directement). */
export function currentDate(offsetMs = 0): Date {
  return new Date(Date.now() + offsetMs);
}

// Dates et fuseaux horaires, sans bibliothèque externe (API Intl du navigateur / de Node).
// Règle de l'app : tout est stocké en UTC ; on convertit dans le fuseau de l'utilisateur
// uniquement pour afficher ou pour savoir « quel jour » c'est chez lui.

/** Décalage (en minutes) du fuseau `tz` par rapport à UTC à l'instant `date`. Paris l'été → +120. */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/**
 * Convertit une date + heure « murale » dans le fuseau `tz` en instant UTC.
 * Ex. ("2026-03-29", "14:30", "Europe/Paris") → 2026-03-29T12:30:00Z (heure d'été).
 */
export function zonedToUtc(dateKey: string, time: string, tz: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // Deux passes pour gérer les changements d'heure.
  const off1 = tzOffsetMinutes(new Date(guess), tz);
  let result = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(result), tz);
  if (off2 !== off1) result = guess - off2 * 60000;
  return new Date(result);
}

/** Jour local au format AAAA-MM-JJ (« clé » d'une journée). */
export function localDateKey(date: Date, tz: string): string {
  // en-CA formate naturellement en AAAA-MM-JJ
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Heure locale « 14:05 ». */
export function localTime(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Ajoute `n` jours à une clé AAAA-MM-JJ. */
export function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** « Aujourd'hui », « Hier » ou « lundi 3 décembre ». */
export function dayLabel(dateKey: string, tz: string, now = new Date()): string {
  const today = localDateKey(now, tz);
  if (dateKey === today) return "Aujourd'hui";
  if (dateKey === addDays(today, -1)) return "Hier";
  const [y, m, d] = dateKey.split("-").map(Number);
  const label = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(y !== Number(today.slice(0, 4)) ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Durée lisible : « 2 h 15 », « 45 min », « 30 s ». */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return m > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

/** Affichage de chrono : « 1:02:03 » ou « 02:03 ». */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
