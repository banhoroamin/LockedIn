// Image partageable : /share-image?format=story (1080×1920) ou ?format=square (1080×1080).
// Contenu : temps du jour et de la semaine, série, activité principale, mini-graphique
// des 7 jours de la semaine. Dessinée en JSX et transformée en PNG par next/og.
// Pas d'emoji dans l'image : ils seraient téléchargés depuis un service externe.
// Couleurs : thème choisi dans la boutique (profiles.share_theme), « Encre » par défaut.
// Aperçu d'un autre thème (boutique) : ?theme=<id>.
import { ImageResponse } from "next/og";
import { getCurrentProfile } from "@/lib/auth";
import { getFinishedSessions } from "@/lib/sessions/stats-queries";
import { getStreak } from "@/lib/progression/server";
import { createClient } from "@/lib/supabase/server";
import { activityTotals, dailyTotals, periodRange } from "@/lib/domain/stats";
import { addDays, formatDuration, localDateKey, zonedToUtc } from "@/lib/domain/time";
import { shareTheme, type ShareTheme } from "@/lib/domain/shop";
import { L_PATH } from "@/lib/brand-icon";

const SIZES = { story: { width: 1080, height: 1920 }, square: { width: 1080, height: 1080 } } as const;
const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) return new Response("Unauthorized", { status: 401 });
  const params = new URL(request.url).searchParams;
  const format = params.get("format") === "square" ? "square" : "story";
  // Aperçu depuis la boutique (n'importe quel thème) ; sinon le thème équipé.
  const th = shareTheme(params.get("theme") ?? profile.share_theme);
  const { width, height } = SIZES[format];
  const story = format === "story";

  const now = new Date();
  const tz = profile.timezone;
  const today = localDateKey(now, tz);
  const week = periodRange("week", today);
  const [sessions, streak] = await Promise.all([
    getFinishedSessions(profile.id, zonedToUtc(week.start, "00:00", tz), zonedToUtc(addDays(week.end, 1), "00:00", tz)),
    getStreak(await createClient(), profile, now),
  ]);
  const daily = dailyTotals(sessions, tz);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week.start, i));
  const values = days.map((d) => daily.get(d) ?? 0);
  const max = Math.max(...values, profile.daily_goal_minutes * 60, 1);
  const weekTotal = values.reduce((a, b) => a + b, 0);
  const top = activityTotals(sessions)[0];

  const s = story ? 1 : 0.8; // échelle des textes
  const chartHeight = story ? 420 : 260;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: story ? "140px 90px" : "70px 80px",
          background: th.background,
          color: th.text,
          fontFamily: "sans-serif",
        }}
      >
        {/* En-tête */}
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* Logo « L. » */}
          <div
            style={{
              width: 84 * s,
              height: 84 * s,
              borderRadius: 20 * s,
              background: th.logoBg,
              display: "flex",
            }}
          >
            <svg width={84 * s} height={84 * s} viewBox="0 0 100 100">
              <path d={L_PATH} fill={th.logoText} transform="translate(24.3 73) scale(0.037 -0.037)" />
              <circle cx="70" cy="69" r="6" fill={th.accent} />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 44 * s, fontWeight: 700 }}>LockedIn</span>
            <span style={{ fontSize: 30 * s, color: th.muted }}>@{profile.handle}</span>
          </div>
        </div>

        {/* Chiffres */}
        <div style={{ display: "flex", flexDirection: "column", gap: story ? 56 : 30 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 34 * s, color: th.muted }}>Aujourd&apos;hui</span>
            <span style={{ fontSize: 150 * s, fontWeight: 800, lineHeight: 1.05 }}>{formatDuration(daily.get(today) ?? 0)}</span>
          </div>
          <div style={{ display: "flex", gap: 28 }}>
            <Stat label="Cette semaine" value={formatDuration(weekTotal)} scale={s} theme={th} />
            <Stat label="Série" value={`${streak.current} j`} scale={s} theme={th} accent />
          </div>
          {top && (
            <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34 * s }}>
              <div style={{ width: 22, height: 22, borderRadius: 11, background: top.color }} />
              <span style={{ color: th.muted }}>Activité principale :</span>
              <span style={{ fontWeight: 700 }}>{top.name}</span>
            </div>
          )}
        </div>

        {/* Mini-graphique de la semaine */}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 22, height: chartHeight + 60 }}>
          {values.map((v, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  width: "100%",
                  height: Math.max(8, Math.round((v / max) * chartHeight)),
                  borderRadius: 14,
                  background: days[i] === today ? th.accent : v >= profile.daily_goal_minutes * 60 ? th.bar : th.barOff,
                }}
              />
              <span style={{ fontSize: 28 * s, color: days[i] === today ? th.text : th.muted }}>{WEEKDAYS[i]}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      width,
      height,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

function Stat({ label, value, scale, theme, accent = false }: { label: string; value: string; scale: number; theme: ShareTheme; accent?: boolean }) {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        padding: `${28 * scale}px ${32 * scale}px`,
        borderRadius: 32,
        background: theme.card,
      }}
    >
      <span style={{ fontSize: 30 * scale, color: theme.muted }}>{label}</span>
      <span style={{ fontSize: 64 * scale, fontWeight: 700, color: accent ? theme.accent : theme.text }}>{value}</span>
    </div>
  );
}
