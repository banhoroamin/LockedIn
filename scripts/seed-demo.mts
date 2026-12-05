// ─────────────────────────────────────────────────────────────────────────────
// Données de démo : 5 faux amis, 60 jours de sessions, 3 défis.
//
//   npm run seed        → supprime l'ancienne démo puis recrée tout
//   npm run seed:clean  → supprime seulement la démo
//
// Tout est marqué `is_demo = true` : seul l'admin voit ces comptes (règle RLS
// `can_view_user`), ils n'apparaissent jamais dans le classement global.
// Supprimer un compte de démo supprime en cascade ses sessions, pièces, amitiés,
// réactions et les défis qu'il a créés : le ménage est donc complet.
//
// Lit la clé secrète dans .env.local (jamais affichée).
// ─────────────────────────────────────────────────────────────────────────────
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY manquent dans .env.local");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false } });

const DAYS = 60;
const MIN = 60_000;
const HOUR = 60 * MIN;

// ─── Hasard « reproductible » : la même démo à chaque lancement ──────────────
let seed = 42;
function rand(): number {
  // mulberry32 : petit générateur pseudo-aléatoire
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];

// ─── Les personnages ─────────────────────────────────────────────────────────
type Category = "study" | "work" | "reading" | "sport" | "code" | "creative" | "other";
type DemoActivity = { name: string; emoji: string; color: string; category: Category };
type DemoFriend = {
  handle: string;
  name: string;
  color: string;
  bio: string;
  goal: number; // objectif quotidien (minutes)
  regularity: number; // probabilité de travailler un jour donné
  streaky?: boolean; // atteint toujours son objectif quand elle travaille (longue série)
  minutes: [number, number]; // durée d'une session (min, max)
  activities: DemoActivity[];
  notes: string[];
};

const FRIENDS: DemoFriend[] = [
  {
    handle: "demo_lea",
    name: "Léa",
    color: "#e11d48",
    bio: "Prépa médecine 🩺 · objectif concours",
    goal: 150,
    regularity: 1,
    streaky: true,
    minutes: [35, 110],
    activities: [
      { name: "Anatomie", emoji: "🫀", color: "#e11d48", category: "study" },
      { name: "Biochimie", emoji: "🧪", color: "#7c3aed", category: "study" },
      { name: "Lecture", emoji: "📖", color: "#0891b2", category: "reading" },
    ],
    notes: ["Chapitre 4 terminé", "Fiches de révision", "QCM blanc", "Relecture du cours", ""],
  },
  {
    handle: "demo_hugo",
    name: "Hugo",
    color: "#2563eb",
    bio: "Dev front en reconversion 💻",
    goal: 90,
    regularity: 0.8,
    minutes: [25, 90],
    activities: [
      { name: "Code", emoji: "💻", color: "#2563eb", category: "code" },
      { name: "Anglais", emoji: "🇬🇧", color: "#16a34a", category: "study" },
    ],
    notes: ["Projet portfolio", "Exercices React", "Debug 😅", "Podcast en anglais", ""],
  },
  {
    handle: "demo_ines",
    name: "Inès",
    color: "#16a34a",
    bio: "Master finance · lève-tôt ☀️",
    goal: 120,
    regularity: 0.88,
    minutes: [45, 120],
    activities: [
      { name: "Finance", emoji: "📊", color: "#16a34a", category: "study" },
      { name: "Mémoire", emoji: "✍️", color: "#ca8a04", category: "work" },
      { name: "Sport", emoji: "🏃", color: "#ea580c", category: "sport" },
    ],
    notes: ["Partie 2 du mémoire", "Cas pratique", "Course 8 km", ""],
  },
  {
    handle: "demo_karim",
    name: "Karim",
    color: "#ea580c",
    bio: "Musique et code, dans cet ordre 🎸",
    goal: 45,
    regularity: 0.6,
    minutes: [20, 75],
    activities: [
      { name: "Guitare", emoji: "🎸", color: "#ea580c", category: "creative" },
      { name: "Code", emoji: "💻", color: "#2563eb", category: "code" },
    ],
    notes: ["Gammes", "Nouveau morceau", "Side project", ""],
  },
  {
    handle: "demo_zoe",
    name: "Zoé",
    color: "#7c3aed",
    bio: "Bac cette année 📚",
    goal: 90,
    regularity: 0.75,
    minutes: [25, 80],
    activities: [
      { name: "Maths", emoji: "📐", color: "#7c3aed", category: "study" },
      { name: "Philo", emoji: "🤔", color: "#0891b2", category: "study" },
      { name: "Lecture", emoji: "📖", color: "#ca8a04", category: "reading" },
    ],
    notes: ["Annales 2025", "Dissertation", "Fiches", ""],
  },
];

// ─── Ménage ──────────────────────────────────────────────────────────────────
async function clean(): Promise<number> {
  const { data, error } = await db.from("profiles").select("id").eq("is_demo", true);
  if (error) throw error;
  for (const p of data ?? []) {
    const { error: delErr } = await db.auth.admin.deleteUser(p.id);
    if (delErr) throw delErr;
  }
  return data?.length ?? 0;
}

// ─── Sessions ────────────────────────────────────────────────────────────────
type SessionRow = {
  user_id: string;
  activity_id: string;
  category: Category;
  status: "finished";
  started_at: string;
  ended_at: string;
  segments: { kind: "focus"; start: string; end: string; phase: number }[];
  focus_seconds: number;
  coins_earned: number;
  streak_days: number;
  note: string;
};

/** Pièces comme dans src/lib/domain/points.ts (sans pause) : 24 / 45 min + bonus de série. */
function coinsFor(focusSeconds: number, streakDays: number): number {
  const bonus = Math.min(0.2, Math.floor(streakDays / 7) * 0.05);
  return Math.round((focusSeconds / (45 * 60)) * 24 * (1 + bonus));
}

function buildSessions(f: DemoFriend, userId: string, activityIds: string[], now: number): SessionRow[] {
  const rows: SessionRow[] = [];
  let streak = 0; // jours consécutifs avec l'objectif atteint
  for (let d = DAYS - 1; d >= 0; d--) {
    const day = new Date(now - d * 24 * HOUR);
    day.setUTCHours(0, 0, 0, 0);
    // certains jours, pas de travail (la série repart de zéro)
    if (rand() > f.regularity) {
      streak = 0;
      continue;
    }
    let cursor = day.getTime() + between(6, 9) * HOUR + between(0, 59) * MIN; // ~7 h–11 h à Paris
    let total = 0;
    const count = between(2, 4);
    // les « régulier·es » enchaînent les sessions jusqu'à l'objectif (8 au plus)
    for (let i = 0; i < 8 && (i < count || (f.streaky && total < f.goal)); i++) {
      const minutes = between(f.minutes[0], f.minutes[1]);
      const start = cursor;
      const end = start + minutes * MIN;
      if (end > now - 5 * MIN) break; // pas de session dans le futur
      const a = between(0, activityIds.length - 1);
      const focus = minutes * 60;
      rows.push({
        user_id: userId,
        activity_id: activityIds[a],
        category: f.activities[a].category,
        status: "finished",
        started_at: new Date(start).toISOString(),
        ended_at: new Date(end).toISOString(),
        segments: [{ kind: "focus", start: new Date(start).toISOString(), end: new Date(end).toISOString(), phase: 0 }],
        focus_seconds: focus,
        coins_earned: coinsFor(focus, streak),
        streak_days: streak,
        note: pick(f.notes),
      });
      total += minutes;
      cursor = end + between(15, 180) * MIN;
    }
    streak = total >= f.goal ? streak + 1 : d === 0 ? streak : 0;
  }
  return rows;
}

// ─── Création ────────────────────────────────────────────────────────────────
async function must<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw error;
  return data as NonNullable<T>;
}

async function seedAll() {
  const now = Date.now();
  const admins = await must(
    db.from("profiles").select("id, handle").eq("role", "admin").eq("is_demo", false),
  );
  if (admins.length === 0) console.warn("⚠️  Aucun admin trouvé : les faux amis ne seront liés à personne.");

  // 1. Comptes + profils + activités + sessions
  const users: { f: DemoFriend; id: string; sessionIds: { id: string; started_at: string; category: Category }[] }[] = [];
  for (const f of FRIENDS) {
    const { data: created, error } = await db.auth.admin.createUser({
      email: `${f.handle}@demo.lockedin.invalid`,
      email_confirm: true,
    });
    if (error) throw error;
    const id = created.user.id;
    await must(
      db
        .from("profiles")
        .update({
          handle: f.handle,
          display_name: f.name,
          avatar_color: f.color,
          bio: f.bio,
          daily_goal_minutes: f.goal,
          timezone: "Europe/Paris",
          is_activated: true,
          is_demo: true,
          onboarded_at: new Date(now - DAYS * 24 * HOUR).toISOString(),
        })
        .eq("id", id),
    );
    // l'inscription crée des activités par défaut : on les remplace par celles du personnage
    await must(db.from("activities").delete().eq("user_id", id));
    const acts = await must(
      db
        .from("activities")
        .insert(f.activities.map((a, i) => ({ user_id: id, ...a, sort_order: i })))
        .select("id, name"),
    );
    // l'ordre renvoyé n'est pas garanti : on retrouve chaque activité par son nom
    const activityIds = f.activities.map((a) => acts.find((x) => x.name === a.name)!.id);
    const rows = buildSessions(f, id, activityIds, now);
    const inserted: { id: string; started_at: string }[] = [];
    // par paquets de 100 (toutes les lignes ont la même forme)
    for (let i = 0; i < rows.length; i += 100) {
      // `category` sert seulement au script (défis) : ce n'est pas une colonne de `sessions`
      const chunk = rows.slice(i, i + 100).map((r) => {
        const { category, ...row } = r;
        void category;
        return row;
      });
      inserted.push(...(await must(db.from("sessions").insert(chunk).select("id, started_at"))));
    }
    const byStart = new Map(rows.map((r) => [r.started_at, r.category]));
    users.push({
      f,
      id,
      sessionIds: inserted.map((s) => ({ ...s, category: byStart.get(new Date(s.started_at).toISOString()) ?? "other" })),
    });
    console.log(`  ✓ ${f.name} (@${f.handle}) : ${rows.length} sessions`);
  }
  const [lea, hugo, ines, karim, zoe] = users;

  // 2. Léa est en pleine session (statut « en direct » sur l'accueil)
  {
    const start = new Date(now - 27 * MIN).toISOString();
    const acts = await must(db.from("activities").select("id").eq("user_id", lea.id).eq("name", "Anatomie"));
    await must(
      db.from("sessions").insert({
        user_id: lea.id,
        activity_id: acts[0].id,
        status: "running",
        started_at: start,
        segments: [{ kind: "focus", start, end: null, phase: 0 }],
        last_interaction_at: start,
        note: "Révisions du soir",
      }),
    );
  }

  // 3. Amitiés : 4 amis acceptés + 1 demande en attente (Zoé) pour chaque admin.
  //    Les faux amis sont aussi amis entre eux (le classement entre amis est plus vivant).
  const acceptedAt = new Date(now - 50 * 24 * HOUR).toISOString();
  const friendships: { requester_id: string; addressee_id: string; status: "accepted"; accepted_at: string }[] = [];
  for (const a of admins) {
    for (const u of [lea, hugo, ines, karim]) {
      friendships.push({ requester_id: u.id, addressee_id: a.id, status: "accepted", accepted_at: acceptedAt });
    }
  }
  for (let i = 0; i < users.length; i++) {
    for (let j = i + 1; j < users.length; j++) {
      friendships.push({ requester_id: users[i].id, addressee_id: users[j].id, status: "accepted", accepted_at: acceptedAt });
    }
  }
  await must(db.from("friendships").insert(friendships));
  // ligne de forme différente (pas d'accepted_at) → insertion séparée
  if (admins.length > 0) {
    await must(db.from("friendships").insert(admins.map((a) => ({ requester_id: zoe.id, addressee_id: a.id }))));
  }

  // 4. Réactions sur les sessions récentes (des faux amis, et des admins)
  const reactions: { session_id: string; user_id: string; emoji: string }[] = [];
  const emojis = ["🔥", "💪", "👏", "🎉", "🧠"];
  for (const u of users) {
    for (const s of u.sessionIds.slice(-4)) {
      for (const other of users) {
        if (other.id !== u.id && rand() < 0.4) reactions.push({ session_id: s.id, user_id: other.id, emoji: pick(emojis) });
      }
    }
  }
  for (const a of admins) {
    const recent = await must(
      db.from("sessions").select("id").eq("user_id", a.id).eq("status", "finished").order("ended_at", { ascending: false }).limit(3),
    );
    for (const s of recent) {
      for (const u of [lea, hugo, ines]) reactions.push({ session_id: s.id, user_id: u.id, emoji: pick(emojis) });
    }
  }
  if (reactions.length > 0) await must(db.from("reactions").upsert(reactions, { ignoreDuplicates: true }));

  // 5. Défis (créés par des faux amis : supprimés avec eux)
  const day = 24 * HOUR;
  const challengeDefs = [
    {
      creator: hugo,
      row: {
        name: "Course aux 30 heures",
        description: "Le premier à 30 h de focus gagne. Pas de pitié 🏁",
        type: "race" as const,
        target_seconds: 30 * 3600,
        starts_at: new Date(now - 6 * day).toISOString(),
        ends_at: new Date(now + 8 * day).toISOString(),
        stake: 0,
      },
      members: [hugo, lea, karim],
      adminJoins: true,
      messages: [
        [hugo, "Allez, on se motive cette semaine 💪"],
        [lea, "J'ai déjà pris de l'avance 😇"],
        [karim, "Je reviens dans la course ce week-end"],
      ] as const,
    },
    {
      creator: ines,
      row: {
        name: "Objectif commun : 150 h",
        description: "Tous ensemble pour 150 heures ce mois-ci.",
        type: "team_goal" as const,
        target_seconds: 150 * 3600,
        starts_at: new Date(now - 12 * day).toISOString(),
        ends_at: new Date(now + 18 * day).toISOString(),
        stake: 0,
      },
      members: [ines, lea, hugo, karim, zoe],
      adminJoins: true,
      messages: [[ines, "On est sur la bonne voie 👏"]] as const,
    },
    {
      creator: lea,
      row: {
        name: "Une heure d'étude par jour",
        description: "Au moins 1 h d'étude chaque jour pendant deux semaines. Mise : 20 pièces.",
        type: "streak" as const,
        target_seconds: 3600,
        starts_at: new Date(now - 3 * day).toISOString(),
        ends_at: new Date(now + 11 * day).toISOString(),
        categories: ["study"] as Category[],
        stake: 20,
      },
      members: [lea, ines, zoe],
      adminJoins: false, // l'admin est seulement invité : il peut accepter ou refuser
      messages: [] as const,
    },
  ];

  for (const c of challengeDefs) {
    const created = await must(
      db
        .from("challenges")
        .insert({ ...c.row, creator_id: c.creator.id, timezone: "Europe/Paris" })
        .select("id")
        .single(),
    );
    const challengeId = created.id;
    for (const m of c.members) {
      const res = await db.rpc("challenge_join", {
        p_challenge: challengeId,
        p_user: m.id,
        p_invited_by: m.id === c.creator.id ? null : c.creator.id,
      });
      if (res.error || res.data !== "ok") throw new Error(`challenge_join ${c.row.name} : ${res.error?.message ?? res.data}`);
    }
    for (const a of admins) {
      if (c.adminJoins) {
        const res = await db.rpc("challenge_join", { p_challenge: challengeId, p_user: a.id, p_invited_by: c.creator.id });
        if (res.error) throw res.error;
      } else {
        await must(
          db.from("challenge_participants").insert({ challenge_id: challengeId, user_id: a.id, status: "invited", invited_by: c.creator.id }),
        );
      }
    }

    // Sessions qui comptent : terminées, non manuelles, commencées pendant le défi, bonne catégorie.
    const from = Date.parse(c.row.starts_at);
    const cats = "categories" in c.row ? c.row.categories : null;
    const links: { challenge_id: string; session_id: string; user_id: string }[] = [];
    for (const m of c.members) {
      for (const s of m.sessionIds) {
        if (Date.parse(s.started_at) >= from && (!cats || cats.includes(s.category))) {
          links.push({ challenge_id: challengeId, session_id: s.id, user_id: m.id });
        }
      }
    }
    if (c.adminJoins) {
      for (const a of admins) {
        const own = await must(
          db
            .from("sessions")
            .select("id")
            .eq("user_id", a.id)
            .eq("status", "finished")
            .eq("is_manual", false)
            .gte("started_at", c.row.starts_at),
        );
        for (const s of own) links.push({ challenge_id: challengeId, session_id: s.id, user_id: a.id });
      }
    }
    if (links.length > 0) await must(db.from("challenge_sessions").insert(links));

    if (c.messages.length > 0) {
      await must(
        db.from("challenge_messages").insert(
          c.messages.map(([u, body], i) => ({
            challenge_id: challengeId,
            user_id: u.id,
            body,
            created_at: new Date(now - (c.messages.length - i) * 3 * HOUR).toISOString(),
          })),
        ),
      );
    }
    console.log(`  ✓ défi « ${c.row.name} »`);
  }

  console.log(
    admins.length > 0
      ? `Démo prête, visible par : ${admins.map((a) => "@" + a.handle).join(", ")}`
      : "Démo prête (aucun admin pour la voir).",
  );
}

// ─── Point d'entrée ──────────────────────────────────────────────────────────
const onlyClean = process.argv.includes("--clean");
const removed = await clean();
console.log(`🧹 ${removed} compte(s) de démo supprimé(s)`);
if (!onlyClean) {
  console.log("🌱 Création de la démo…");
  await seedAll();
}
