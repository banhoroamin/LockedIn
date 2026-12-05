import { describe, expect, it } from "vitest";
import { gapToNext, leaderboardRange, medal, ordinalSuffix, rankRows, type LeaderboardRow } from "@/lib/domain/leaderboard";

const row = (handle: string, minutes: number): LeaderboardRow => ({
  user_id: handle,
  handle,
  display_name: handle,
  avatar_url: null,
  avatar_color: "#7c3aed",
  focus_seconds: minutes * 60,
  sessions: minutes > 0 ? 1 : 0,
});

describe("périodes du classement", () => {
  const TZ = "Europe/Paris";
  it("aujourd'hui, en heure locale", () => {
    const r = leaderboardRange("day", "2026-12-05", TZ);
    expect(r.from.toISOString()).toBe("2026-12-04T23:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-05T23:00:00.000Z");
  });
  it("semaine du lundi au dimanche inclus", () => {
    const r = leaderboardRange("week", "2026-12-05", TZ);
    expect(r.from.toISOString()).toBe("2026-11-29T23:00:00.000Z"); // lundi 30 nov. 00:00 Paris
    expect(r.to.toISOString()).toBe("2026-12-06T23:00:00.000Z"); // lundi 7 déc. 00:00 Paris
  });
  it("mois (passage à l'heure d'été au milieu)", () => {
    const r = leaderboardRange("month", "2026-03-15", TZ);
    expect(r.from.toISOString()).toBe("2026-02-28T23:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-03-31T22:00:00.000Z");
  });
  it("depuis toujours : jusqu'à la fin d'aujourd'hui", () => {
    const r = leaderboardRange("all", "2026-12-05", TZ);
    expect(r.from.getUTCFullYear()).toBe(2020);
    expect(r.to.toISOString()).toBe("2026-12-05T23:00:00.000Z");
  });
});

describe("rangs", () => {
  it("rangs sportifs avec égalités (1, 2, 2, 4)", () => {
    const ranked = rankRows([row("dan", 10), row("ana", 60), row("cat", 30), row("bob", 30)]);
    expect(ranked.map((r) => [r.handle, r.rank])).toEqual([
      ["ana", 1],
      ["bob", 2],
      ["cat", 2],
      ["dan", 4],
    ]);
  });

  it("ceux à zéro partagent le dernier rang", () => {
    const ranked = rankRows([row("ana", 5), row("bob", 0), row("cat", 0)]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 2]);
  });

  it("écart pour dépasser la personne juste devant", () => {
    const ranked = rankRows([row("ana", 60), row("bob", 45), row("me", 30)]);
    const gap = gapToNext(ranked, "me")!;
    expect(gap.who.handle).toBe("bob");
    expect(gap.seconds).toBe(15 * 60 + 1);
    expect(gapToNext(ranked, "ana")).toBeNull();
    expect(gapToNext(ranked, "inconnu")).toBeNull();
  });

  it("à égalité avec quelqu'un, on vise celui de devant", () => {
    const ranked = rankRows([row("ana", 60), row("bob", 30), row("me", 30)]);
    expect(gapToNext(ranked, "me")!.who.handle).toBe("ana");
  });

  it("médailles et ordinaux", () => {
    expect([1, 2, 3, 4].map(medal)).toEqual(["🥇", "🥈", "🥉", null]);
    expect([1, 2, 11].map((n) => `${n}${ordinalSuffix(n)}`)).toEqual(["1er", "2e", "11e"]);
  });
});
