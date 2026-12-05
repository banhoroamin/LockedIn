import { describe, expect, it } from "vitest";
import {
  initials,
  isValidHandle,
  isValidTimezone,
  normalizeHandle,
  profileSchema,
} from "@/lib/domain/profile";

describe("pseudo (@handle)", () => {
  it("normalise la saisie", () => {
    expect(normalizeHandle("  @Sarah_92 ")).toBe("sarah_92");
  });

  it.each([
    ["sarah", true],
    ["tom_92", true],
    ["ab", false], // trop court
    ["a".repeat(21), false], // trop long
    ["jean-luc", false], // tiret interdit
    ["Élodie", false], // accent interdit
  ])("%s → %s", (h, ok) => {
    expect(isValidHandle(h)).toBe(ok);
  });
});

describe("initiales", () => {
  it("prend la 1re lettre du prénom et du nom", () => {
    expect(initials("Sarah Martin")).toBe("SM");
    expect(initials("tom")).toBe("TO");
    expect(initials("  ")).toBe("?");
  });
});

describe("fuseau horaire", () => {
  it("reconnaît les fuseaux IANA", () => {
    expect(isValidTimezone("Europe/Paris")).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
  });
});

describe("profileSchema", () => {
  it("valide et nettoie un profil", () => {
    const r = profileSchema.parse({
      handle: "@Amin",
      display_name: " Amin ",
      bio: "",
      timezone: "Europe/Paris",
      daily_goal_minutes: "120",
      visibility: "friends",
      avatar_color: "#7c3aed",
    });
    expect(r.handle).toBe("amin");
    expect(r.display_name).toBe("Amin");
    expect(r.daily_goal_minutes).toBe(120);
  });

  it("refuse un objectif hors limites", () => {
    const r = profileSchema.safeParse({
      handle: "amin",
      display_name: "Amin",
      timezone: "Europe/Paris",
      daily_goal_minutes: 5,
      visibility: "friends",
    });
    expect(r.success).toBe(false);
  });
});
