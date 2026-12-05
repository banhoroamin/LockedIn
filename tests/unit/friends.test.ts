import { describe, expect, it } from "vitest";
import {
  isReactionEmoji,
  liveFocusSeconds,
  liveStatus,
  otherUserId,
  relationOf,
  splitFriendships,
  summarizeReactions,
  timeAgo,
} from "@/lib/domain/friends";

const ME = "me";
const f = (id: string, requester: string, addressee: string, status: "pending" | "accepted") => ({
  id,
  requester_id: requester,
  addressee_id: addressee,
  status,
});

describe("relations d'amitié", () => {
  it("vue de mon côté", () => {
    expect(relationOf(null, ME)).toBe("none");
    expect(relationOf(f("1", ME, "bob", "accepted"), ME)).toBe("friends");
    expect(relationOf(f("2", "bob", ME, "accepted"), ME)).toBe("friends");
    expect(relationOf(f("3", ME, "bob", "pending"), ME)).toBe("outgoing");
    expect(relationOf(f("4", "bob", ME, "pending"), ME)).toBe("incoming");
  });

  it("l'autre personne d'une ligne", () => {
    expect(otherUserId(f("1", ME, "bob", "pending"), ME)).toBe("bob");
    expect(otherUserId(f("1", "ana", ME, "pending"), ME)).toBe("ana");
  });

  it("range amis / reçues / envoyées", () => {
    const split = splitFriendships(
      [f("1", ME, "a", "accepted"), f("2", "b", ME, "pending"), f("3", ME, "c", "pending"), f("4", "d", ME, "accepted")],
      ME,
    );
    expect(split.friends.map((x) => x.id)).toEqual(["1", "4"]);
    expect(split.incoming.map((x) => x.id)).toEqual(["2"]);
    expect(split.outgoing.map((x) => x.id)).toEqual(["3"]);
  });
});

describe("réactions", () => {
  it("n'accepte que la liste fixe", () => {
    expect(isReactionEmoji("🔥")).toBe(true);
    expect(isReactionEmoji("💩")).toBe(false);
  });

  it("compte par emoji, dans l'ordre de la liste, et repère les miennes", () => {
    const summary = summarizeReactions(
      [
        { emoji: "👏", user_id: "a" },
        { emoji: "🔥", user_id: "b" },
        { emoji: "🔥", user_id: ME },
      ],
      ME,
    );
    expect(summary).toEqual([
      { emoji: "🔥", count: 2, mine: true },
      { emoji: "👏", count: 1, mine: false },
    ]);
  });
});

describe("statut en direct", () => {
  const now = Date.parse("2026-12-05T10:30:00Z");
  it("additionne les segments de focus, y compris celui en cours", () => {
    const segments = [
      { kind: "focus" as const, start: "2026-12-05T10:00:00Z", end: "2026-12-05T10:10:00Z", phase: 0 },
      { kind: "break" as const, start: "2026-12-05T10:10:00Z", end: "2026-12-05T10:15:00Z", phase: 1 },
      { kind: "focus" as const, start: "2026-12-05T10:15:00Z", end: null, phase: 2 },
    ];
    expect(liveFocusSeconds({ segments }, now)).toBe(25 * 60);
  });

  it("focus, pause Pomodoro ou en pause", () => {
    expect(liveStatus({ status: "running", pomodoro_phase: null })).toBe("focus");
    expect(liveStatus({ status: "running", pomodoro_phase: "short_break" })).toBe("break");
    expect(liveStatus({ status: "paused", pomodoro_phase: "focus" })).toBe("paused");
  });

  it("temps relatif", () => {
    expect(timeAgo("2026-12-05T10:29:30Z", now)).toBe("à l'instant");
    expect(timeAgo("2026-12-05T10:05:00Z", now)).toBe("il y a 25 min");
    expect(timeAgo("2026-12-05T07:00:00Z", now)).toBe("il y a 3 h");
    expect(timeAgo("2026-12-04T08:00:00Z", now)).toBe("hier");
    expect(timeAgo("2026-12-01T08:00:00Z", now)).toBe("il y a 4 j");
  });
});
