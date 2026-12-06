import { describe, expect, it } from "vitest";
import { dayWins, leaderOf, shareOf } from "@/lib/domain/compare";

describe("mode comparatif", () => {
  it("désigne celui qui mène, l'égalité, ou rien si une valeur manque", () => {
    expect(leaderOf(3600, 1800)).toBe("me");
    expect(leaderOf(10, 20)).toBe("friend");
    expect(leaderOf(0, 0)).toBe("tie");
    expect(leaderOf(0.33333, 0.3333301)).toBe("tie");
    expect(leaderOf(null, 5)).toBeNull();
  });

  it("partage la barre selon les valeurs", () => {
    expect(shareOf(30, 10)).toBe(0.75);
    expect(shareOf(0, 0)).toBe(0.5);
    expect(shareOf(null, 3)).toBe(0.5);
  });

  it("compte les jours gagnés, sans les jours vides", () => {
    expect(
      dayWins([
        { me: 30, friend: 10 },
        { me: 0, friend: 5 },
        { me: 0, friend: 0 },
        { me: 20, friend: 20 },
        { me: 50, friend: 0 },
      ]),
    ).toEqual({ me: 2, friend: 1, tie: 1 });
  });
});
