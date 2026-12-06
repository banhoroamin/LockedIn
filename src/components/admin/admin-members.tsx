"use client";

// Admin : liste des membres avec recherche (pseudo, nom, e-mail), ajout d'une session
// pour un membre et suppression de compte.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { AdminAddSession } from "@/components/admin/admin-add-session";
import { DeleteUserButton } from "@/components/admin/admin-buttons";

export type AdminMember = {
  id: string;
  handle: string;
  displayName: string;
  email: string;
  role: string;
  isDemo: boolean;
  isActivated: boolean;
  details: string; // inscription, focus total, sessions…
};

function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function AdminMembers({ members, meId, today }: { members: AdminMember[]; meId: string; today: string }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return members;
    return members.filter((m) => normalize(`${m.handle} ${m.displayName} ${m.email}`).includes(q));
  }, [members, query]);

  return (
    <section className="space-y-2">
      <h2 className="label-caps">Membres ({members.length})</h2>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un pseudo, un nom, un e-mail…"
          aria-label="Rechercher un membre"
          className="pl-9"
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun membre trouvé.</p>
      ) : (
        <ul className="divide-y rounded-sm border bg-card" data-testid="admin-users">
          {shown.map((m) => (
            <li key={m.id} className="flex items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  <Link href={`/u/${m.handle}`} className="hover:underline">
                    @{m.handle}
                  </Link>
                  {m.role === "admin" && <Badge>admin</Badge>}
                  {m.isDemo && <Badge variant="secondary">démo</Badge>}
                  {!m.isActivated && <Badge variant="outline">non activé</Badge>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.displayName} · {m.email}
                </p>
                <p className="text-xs text-muted-foreground">{m.details}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {m.isActivated && <AdminAddSession userId={m.id} userName={m.displayName || m.handle} defaultDate={today} size="xs" />}
                {m.id !== meId && <DeleteUserButton userId={m.id} handle={m.handle} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
