"use client";

// Tableau de bord admin : petit graphique en barres par jour (une ou deux séries).
// Composant « client » car Recharts mesure la largeur de l'écran dans le navigateur.
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type AdminPoint = { label: string; title: string } & Record<string, number | string>;
export type AdminSeries = { key: string; name: string; color: string };

export function AdminChart({
  title,
  total,
  data,
  series,
  unit = "",
}: {
  title: string;
  total: string; // chiffre affiché à côté du titre (total de la période)
  data: AdminPoint[];
  series: AdminSeries[];
  unit?: string;
}) {
  const interval = data.length > 12 ? Math.ceil(data.length / 7) - 1 : 0;
  return (
    <figure className="space-y-2 rounded-sm border bg-card p-3">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <span className="figure-serif text-lg tabular-nums">{total}</span>
      </figcaption>
      <div role="img" aria-label={`${title} : ${total} sur la période`} className="h-28">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <XAxis
              dataKey="label"
              interval={interval}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            />
            <YAxis hide allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              contentStyle={{
                background: "var(--popover)",
                color: "var(--popover-foreground)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.title ?? ""}
              formatter={(value, name) => [`${value}${unit}`, name]}
            />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={18} animationDuration={300} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 && (
        <ul className="flex gap-3 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1">
              <span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
