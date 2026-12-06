"use client";

// Graphique du mode comparatif : deux barres par jour (ou par mois), moi et mon ami.
// Composant « client » car Recharts mesure la largeur de l'écran dans le navigateur.
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDuration } from "@/lib/domain/time";

export type ComparePoint = { key: string; label: string; me: number; friend: number };

export function CompareBarChart({
  data,
  meLabel,
  friendLabel,
  ariaLabel,
}: {
  data: ComparePoint[];
  meLabel: string;
  friendLabel: string;
  ariaLabel: string;
}) {
  const max = Math.max(10, ...data.flatMap((d) => [d.me, d.friend]));
  // Beaucoup de barres (mois) : on n'affiche qu'une étiquette sur quelques-unes.
  const interval = data.length > 12 ? Math.ceil(data.length / 8) - 1 : 0;

  return (
    <div className="space-y-2">
      <div role="img" aria-label={ariaLabel} className="h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barGap={1}>
            <XAxis
              dataKey="label"
              interval={interval}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <YAxis hide domain={[0, max]} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              contentStyle={{
                background: "var(--popover)",
                color: "var(--popover-foreground)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={(value, name) => [formatDuration(Number(value) * 60), name === "me" ? meLabel : friendLabel]}
            />
            <Bar dataKey="me" fill="var(--primary)" radius={[3, 3, 0, 0]} maxBarSize={16} animationDuration={400} />
            <Bar dataKey="friend" fill="var(--muted-foreground)" radius={[3, 3, 0, 0]} maxBarSize={16} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Légende */}
      <p className="flex justify-center gap-4 text-xs text-muted-foreground" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-primary" /> {meLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-muted-foreground" /> {friendLabel}
        </span>
      </p>
    </div>
  );
}
