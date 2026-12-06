"use client";

// Admin : choisir les sessions qui comptent pour un défi (y compris les sessions ajoutées
// à la main, normalement exclues), et ajouter une session pour un participant.
// Les sessions sont regroupées par participant, avec une recherche (nom, activité, date).
// Visible seulement par l'admin, sur la page du défi.
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { AdminAddSession } from "@/components/admin/admin-add-session";
import { adminSetChallengeSession } from "@/lib/actions/admin";
import { formatDuration } from "@/lib/domain/time";
import { safeAction } from "@/lib/safe-action";

export type AdminSessionItem = {
  id: string;
  label: string; // emoji + activité + date
  seconds: number;
  manual: boolean;
  counted: boolean;
};

export type AdminParticipant = {
  userId: string;
  name: string;
  items: AdminSessionItem[];
};

/** Minuscules sans accents, pour une recherche tolérante (« zoe » trouve « Zoé »). */
function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function AdminChallengeSessions({
  challenge,
  participants,
  defaultDate,
}: {
  challenge: { id: string; name: string; editable: boolean };
  participants: AdminParticipant[];
  defaultDate: string;
}) {
  const [, start] = useTransition();
  const [query, setQuery] = useState("");
  // Groupes ouverts à la main (ils restent ouverts quand on efface la recherche).
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const searching = query.trim() !== "";
  const [shown, setShown] = useOptimistic(participants, (list, change: { id: string; counted: boolean }) =>
    list.map((p) => ({ ...p, items: p.items.map((i) => (i.id === change.id ? { ...i, counted: change.counted } : i)) })),
  );

  // Recherche : un participant dont le nom correspond garde toutes ses sessions ;
  // sinon on ne garde que ses sessions dont l'activité ou la date correspondent.
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return shown;
    return shown.flatMap((p) => {
      if (normalize(p.name).includes(q)) return [p];
      const items = p.items.filter((i) => normalize(i.label).includes(q));
      return items.length > 0 ? [{ ...p, items }] : [];
    });
  }, [shown, query]);

  function toggle(item: AdminSessionItem, counted: boolean) {
    start(async () => {
      setShown({ id: item.id, counted });
      const res = await safeAction(() => adminSetChallengeSession(challenge.id, item.id, counted));
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(res.error);
      else toast.success(counted ? "Session ajoutée au défi" : "Session retirée du défi");
    });
  }

  return (
    <section className="space-y-3 rounded-sm border border-dashed p-3" data-testid="admin-challenge-sessions">
      <h2 className="label-caps">Admin · sessions comptées</h2>
      <p className="text-xs text-muted-foreground">
        {challenge.editable
          ? "Coche une session pour la faire compter (même ajoutée à la main), décoche pour la retirer. « + Session » en ajoute une pour ce participant. Le classement se met à jour tout de suite."
          : "Défi clôturé : les résultats sont définitifs."}
      </p>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un participant, une activité, une date…"
          aria-label="Rechercher dans les sessions du défi"
          className="pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun résultat.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((p) => {
            const counted = p.items.filter((i) => i.counted);
            const countedSeconds = counted.reduce((acc, i) => acc + i.seconds, 0);
            return (
              <li key={p.userId} data-testid="admin-participant">
                {/* Ouvert automatiquement pendant une recherche */}
                <details
                  className="group rounded-sm border bg-card"
                  open={searching || opened.has(p.userId)}
                  onToggle={(e) => {
                    const isOpen = e.currentTarget.open;
                    if (searching) return; // pendant une recherche, tout reste ouvert
                    setOpened((prev) => {
                      const next = new Set(prev);
                      if (isOpen) next.add(p.userId);
                      else next.delete(p.userId);
                      return next;
                    });
                  }}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 p-2 text-sm">
                    <span className="text-muted-foreground transition-transform group-open:rotate-90" aria-hidden>
                      ›
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {counted.length} / {p.items.length} comptée(s) · {formatDuration(countedSeconds)}
                      </span>
                    </span>
                  </summary>
                  <div className="space-y-1 border-t p-2">
                    {challenge.editable && (
                      <div className="flex justify-end">
                        <AdminAddSession userId={p.userId} userName={p.name} challenge={challenge} defaultDate={defaultDate} size="xs" />
                      </div>
                    )}
                    {p.items.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Aucune session pendant la période du défi.</p>
                    ) : (
                      <ul className="space-y-1">
                        {p.items.map((item) => (
                          <li key={item.id}>
                            <label className="flex items-center gap-3 rounded-sm p-1.5 text-sm hover:bg-muted">
                              <input
                                type="checkbox"
                                className="size-5 shrink-0 accent-primary"
                                checked={item.counted}
                                disabled={!challenge.editable}
                                onChange={(e) => toggle(item, e.target.checked)}
                                aria-label={`${p.name} · ${item.label} · ${formatDuration(item.seconds)}`}
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {item.label}
                                {item.manual && <span className="text-muted-foreground"> · ✍️ manuelle</span>}
                              </span>
                              <span className="tabular-nums text-muted-foreground">{formatDuration(item.seconds)}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
