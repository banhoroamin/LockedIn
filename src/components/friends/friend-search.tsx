"use client";

// Recherche de membres par @pseudo ou nom, avec le bouton adapté à chaque résultat.
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/profile/user-avatar";
import { FriendActions } from "./friend-actions";
import { searchUsers, type UserCard } from "@/lib/actions/friends";
import type { Relation } from "@/lib/domain/friends";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

type Result = UserCard & { relation: Relation };

export function FriendSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [pending, startTransition] = useTransition();

  // On attend 300 ms après la dernière frappe avant d'interroger le serveur.
  useEffect(() => {
    const q = query.trim();
    if (q.replace(/^@+/, "").length < 2) return;
    const id = setTimeout(() => {
      startTransition(async () => {
        const res = await safeAction(() => searchUsers(q));
        if (!res) return; // réseau coupé : message déjà affiché
        setResults(res.ok ? res.users : []);
      });
    }, 300);
    return () => clearTimeout(id);
  }, [query]);

  const tooShort = query.trim().replace(/^@+/, "").length < 2;

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          inputMode="search"
          autoCapitalize="none"
          autoCorrect="off"
          aria-label={t("friends.search")}
          placeholder={t("friends.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {tooShort ? (
        query && <p className="text-xs text-muted-foreground">{t("friends.searchHint")}</p>
      ) : results && results.length === 0 && !pending ? (
        <p className="text-sm text-muted-foreground">{t("friends.searchNone")}</p>
      ) : (
        <ul className="space-y-2" aria-busy={pending}>
          {(results ?? []).map((u) => (
            <li key={u.id} className="flex items-center gap-3 rounded-sm border bg-card p-3">
              <Link href={`/u/${u.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar name={u.display_name || u.handle} url={u.avatar_url} color={u.avatar_color} frame={u.avatar_frame} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{u.display_name}</p>
                  <p className="truncate text-xs text-muted-foreground">@{u.handle}</p>
                </div>
              </Link>
              <FriendActions
                userId={u.id}
                name={u.display_name || u.handle}
                relation={u.relation}
                onChange={(relation) =>
                  setResults((list) => list?.map((x) => (x.id === u.id ? { ...x, relation } : x)) ?? null)
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
