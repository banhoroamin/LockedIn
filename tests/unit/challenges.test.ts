import { describe, expect, it } from "vitest";
import {
  challengeDays,
  challengePhase,
  participantProgress,
  sessionEligible,
  settleChallenge,
  splitPot,
  type ChallengeDef,
  type Contribution,
} from "@/lib/domain/challenges";

// Défi du lundi 30 novembre au dimanche 6 décembre 2026 (Paris = UTC+1 en hiver).
const base: ChallengeDef = {
  type: "solo_goal",
  target_seconds: 10 * 3600,
  starts_at: "2026-11-29T23:00:00Z",
  ends_at: "2026-12-06T23:00:00Z",
  timezone: "Europe/Paris",
  categories: null,
};
const H = 3600;
const at = (iso: string, hours: number, userId: string): Contribution => ({
  userId,
  startedAt: iso,
  endedAt: new Date(Date.parse(iso) + hours * H * 1000).toISOString(),
  focusSeconds: hours * H,
});
const END = Date.parse(base.ends_at);
const stakes = (entries: [string, number][]) => new Map(entries);

describe("défis : bases", () => {
  it("phases", () => {
    expect(challengePhase(base, Date.parse("2026-11-29T22:00:00Z"))).toBe("upcoming");
    expect(challengePhase(base, Date.parse("2026-12-02T10:00:00Z"))).toBe("active");
    expect(challengePhase(base, END)).toBe("ended");
  });

  it("jours du défi dans le fuseau du défi", () => {
    expect(challengeDays(base)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
  });

  it("sessions qui comptent : chronométrées, dans la période, bonne catégorie", () => {
    const c = { ...base, categories: ["study"] };
    const s = { is_manual: false, status: "finished", started_at: "2026-12-01T08:00:00Z", category: "study" };
    expect(sessionEligible(c, s)).toBe(true);
    expect(sessionEligible(c, { ...s, is_manual: true })).toBe(false);
    expect(sessionEligible(c, { ...s, category: "sport" })).toBe(false);
    expect(sessionEligible(c, { ...s, started_at: "2026-11-29T22:59:00Z" })).toBe(false);
    expect(sessionEligible(base, { ...s, category: "sport" })).toBe(true); // toutes catégories
  });

  it("partage du pot : le reste va aux premiers", () => {
    expect(splitPot(100, 3)).toEqual([34, 33, 33]);
    expect(splitPot(0, 2)).toEqual([0, 0]);
    expect(splitPot(50, 0)).toEqual([]);
  });
});

describe("défis : résolution", () => {
  it("objectif solo : ceux qui atteignent la cible se partagent le pot", () => {
    const contribs = [at("2026-12-01T08:00:00Z", 6, "a"), at("2026-12-02T08:00:00Z", 5, "a"), at("2026-12-01T08:00:00Z", 4, "b")];
    const r = settleChallenge(base, stakes([["a", 20], ["b", 20]]), contribs, END);
    expect(r.decided).toBe(true);
    expect(r.results).toEqual([
      { user_id: "a", rank: 1, payout: 40, is_winner: true },
      { user_id: "b", rank: 2, payout: 0, is_winner: false },
    ]);
  });

  it("objectif solo pas encore fini : non décidé", () => {
    const r = settleChallenge(base, stakes([["a", 0]]), [at("2026-12-01T08:00:00Z", 11, "a")], Date.parse("2026-12-02T00:00:00Z"));
    expect(r.decided).toBe(false);
  });

  it("course : le premier à la cible gagne tout, clôture immédiate", () => {
    const race = { ...base, type: "race" as const };
    const contribs = [
      at("2026-12-01T08:00:00Z", 10, "b"), // atteint à 18:00
      at("2026-12-01T06:00:00Z", 6, "a"),
      at("2026-12-02T06:00:00Z", 6, "a"), // atteint le 2
    ];
    const r = settleChallenge(race, stakes([["a", 10], ["b", 10], ["c", 10]]), contribs, Date.parse("2026-12-03T00:00:00Z"));
    expect(r.decided).toBe(true);
    expect(r.results.map((x) => [x.user_id, x.rank, x.payout])).toEqual([["b", 1, 30], ["a", 2, 0], ["c", 3, 0]]);
  });

  it("course sans gagnant à la fin : chacun récupère sa mise", () => {
    const race = { ...base, type: "race" as const };
    const r = settleChallenge(race, stakes([["a", 10], ["b", 5]]), [at("2026-12-01T08:00:00Z", 2, "a")], END);
    expect(r).toMatchObject({ decided: true, refunded: true });
    expect(r.results.map((x) => x.payout)).toEqual([10, 5]);
    expect(r.results.every((x) => !x.is_winner)).toBe(true);
  });

  it("équipe : total commun atteint → tous gagnants ; sinon mises perdues", () => {
    const team = { ...base, type: "team_goal" as const };
    const ok = settleChallenge(team, stakes([["a", 10], ["b", 10]]), [at("2026-12-01T08:00:00Z", 6, "a"), at("2026-12-01T08:00:00Z", 4, "b")], END);
    expect(ok.results.map((x) => [x.user_id, x.payout, x.is_winner])).toEqual([["a", 10, true], ["b", 10, true]]);
    const ko = settleChallenge(team, stakes([["a", 10], ["b", 10]]), [at("2026-12-01T08:00:00Z", 3, "a")], END);
    expect(ko.results.map((x) => x.payout)).toEqual([0, 0]);
  });

  it("série : un jour raté = éliminé ; aujourd'hui n'élimine pas avant minuit", () => {
    const streak = { ...base, type: "streak" as const, target_seconds: 30 * 60 };
    const daily = (user: string, days: string[]) => days.map((d) => at(`${d}T08:00:00Z`, 1, user));
    const all = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
    const contribs = [...daily("a", all), ...daily("b", all.filter((d) => d !== "2026-12-03"))];

    // Le 3 au soir (Paris) : b n'a pas encore raté (journée en cours)
    const mid = participantProgress(streak, ["a", "b"], contribs.filter((c) => c.startedAt < "2026-12-03"), Date.parse("2026-12-03T20:00:00Z"));
    expect(mid.map((p) => [p.daysOk, p.eliminated])).toEqual([[3, false], [3, false]]);

    const r = settleChallenge(streak, stakes([["a", 15], ["b", 15]]), contribs, END);
    expect(r.results.map((x) => [x.user_id, x.rank, x.payout, x.is_winner])).toEqual([
      ["a", 1, 30, true],
      ["b", 2, 0, false],
    ]);
  });

  it("ex æquo : même rang", () => {
    const r = settleChallenge(base, stakes([["a", 0], ["b", 0], ["c", 0]]), [
      at("2026-12-01T08:00:00Z", 3, "a"), at("2026-12-01T08:00:00Z", 3, "b"), at("2026-12-01T08:00:00Z", 1, "c"),
    ], END);
    expect(r.results.map((x) => x.rank)).toEqual([1, 1, 3]);
  });
});
