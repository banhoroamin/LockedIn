"use client";

// Graphique en barres (Recharts) : minutes de focus par jour, par mois ou par heure.
// Composant « client » car Recharts mesure la largeur de l'écran dans le navigateur.
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDuration } from "@/lib/domain/time";

export type BarPoint = { key: string; label: string; minutes: number; title?: string };

export function FocusBarChart({
  data,
  goalMinutes,
  height = 180,
  ariaLabel,
}: {
  data: BarPoint[];
  /** Trace une ligne pointillée à la hauteur de l'objectif quotidien. */
  goalMinutes?: number;
  height?: number;
  ariaLabel: string;
}) {
  const max = Math.max(goalMinutes ?? 0, ...data.map((d) => d.minutes));
  // Beaucoup de barres (mois, heures) : on n'affiche qu'une étiquette sur quelques-unes.
  const interval = data.length > 12 ? Math.ceil(data.length / 8) - 1 : 0;

  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <XAxis
            dataKey="label"
            interval={interval}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          />
          <YAxis hide domain={[0, Math.max(10, max)]} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            contentStyle={{
              background: "var(--popover)",
              color: "var(--popover-foreground)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
            }}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.title ?? payload?.[0]?.payload?.label}
            formatter={(value) => [formatDuration(Number(value) * 60), "Focus"]}
          />
          {goalMinutes ? (
            <ReferenceLine y={goalMinutes} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
          ) : null}
          <Bar dataKey="minutes" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={32} animationDuration={400} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
