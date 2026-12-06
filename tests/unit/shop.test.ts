import { describe, expect, it } from "vitest";
import { computeStreak } from "@/lib/domain/progression";
import { ACCENTS, SHOP_ITEMS, jokersToUse } from "@/lib/domain/shop";

const GOAL = 3600;
const days = (...d: string[]) => new Map(d.map((x) => [x, GOAL]));
const done = (daily: Map<string, number>) => (d: string) => (daily.get(d) ?? 0) >= GOAL;

describe("série avec jokers", () => {
  it("un jour protégé ne casse pas la série mais ne l'allonge pas", () => {
    const daily = days("2026-12-01", "2026-12-02", "2026-12-04");
    expect(computeStreak(daily, "2026-12-04", GOAL).current).toBe(1);
    expect(computeStreak(daily, "2026-12-04", GOAL, new Set(["2026-12-03"]))).toEqual({
      current: 3,
      best: 3,
      todayDone: true,
    });
  });

  it("la meilleure série traverse les jours protégés", () => {
    const daily = days("2026-11-01", "2026-11-02", "2026-11-04", "2026-11-05", "2026-12-04");
    expect(computeStreak(daily, "2026-12-04", GOAL, new Set(["2026-11-03"])).best).toBe(4);
  });
});

describe("jokersToUse", () => {
  const today = "2026-12-05";

  it("hier raté, avant-hier validé : un joker protège hier", () => {
    const daily = days("2026-12-03");
    expect(jokersToUse(done(daily), new Set(), today, [{ id: "j1", since: "2026-12-01" }])).toEqual([
      { id: "j1", day: "2026-12-04" },
    ]);
  });

  it("rien à faire si hier est validé ou s'il n'y a pas de joker", () => {
    expect(jokersToUse(done(days("2026-12-04")), new Set(), today, [{ id: "j1", since: "2026-12-01" }])).toEqual([]);
    expect(jokersToUse(done(days("2026-12-03")), new Set(), today, [])).toEqual([]);
  });

  it("deux jours ratés : deux jokers, les plus anciens d'abord", () => {
    const daily = days("2026-12-02");
    const jokers = [
      { id: "new", since: "2026-12-02" },
      { id: "old", since: "2026-12-01" },
    ];
    expect(jokersToUse(done(daily), new Set(), today, jokers)).toEqual([
      { id: "old", day: "2026-12-03" },
      { id: "new", day: "2026-12-04" },
    ]);
  });

  it("trop de jours ratés : on garde les jokers (la série est perdue)", () => {
    const daily = days("2026-12-01");
    const jokers = [
      { id: "a", since: "2026-11-01" },
      { id: "b", since: "2026-11-01" },
    ];
    expect(jokersToUse(done(daily), new Set(), today, jokers)).toEqual([]);
  });

  it("pas de série du tout : on garde les jokers", () => {
    expect(jokersToUse(done(new Map()), new Set(), today, [{ id: "a", since: "2026-11-01" }])).toEqual([]);
  });

  it("un joker acheté APRÈS le jour raté ne le répare pas", () => {
    const daily = days("2026-12-03");
    expect(jokersToUse(done(daily), new Set(), today, [{ id: "j1", since: "2026-12-05" }])).toEqual([]);
  });

  it("un jour déjà protégé sert de point d'appui", () => {
    // 01 validé, 02 protégé, 03 et 04 ratés avec un seul joker → impossible ; avec 2 → ok
    const daily = days("2026-12-01");
    const frozen = new Set(["2026-12-02"]);
    expect(jokersToUse(done(daily), frozen, today, [{ id: "a", since: "2026-11-01" }])).toEqual([]);
    expect(
      jokersToUse(done(daily), frozen, today, [
        { id: "a", since: "2026-11-01" },
        { id: "b", since: "2026-11-01" },
      ]),
    ).toHaveLength(2);
  });
});

// Contraste WCAG (https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio)
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe("couleurs d'accent", () => {
  const LIGHT = { background: "#f3ede2", card: "#fbf8f2", foreground: "#1b1a17" };
  const DARK = { background: "#15130f", card: "#1e1b16", foreground: "#f1ebdf" };

  for (const a of ACCENTS) {
    it(`${a.name} : lisible (AA) en clair et en sombre`, () => {
      for (const [c, bg] of [
        [a.light, LIGHT],
        [a.dark, DARK],
      ] as const) {
        expect(contrast(c.primary, bg.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.primary, bg.card)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.primaryForeground, c.primary)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(bg.foreground, c.soft)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it("chaque couleur payante est en vente, une seule fois", () => {
    const ids = SHOP_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ACCENTS.filter((x) => x.id !== "orange")) expect(ids).toContain(`accent_${a.id}`);
  });
});

describe("boutique, phase 2", () => {
  it("les objets demandant un badge visent un badge qui existe", async () => {
    const { badgeById } = await import("@/lib/domain/progression");
    for (const item of SHOP_ITEMS.filter((i) => i.requiresBadge)) {
      expect(badgeById(item.requiresBadge!), item.id).toBeDefined();
    }
  });

  it("titres, cadres, effets et thèmes sont tous en vente, ids valides pour la base", async () => {
    const { TITLES, FRAMES, EFFECTS, SHARE_THEMES } = await import("@/lib/domain/shop");
    const ids = SHOP_ITEMS.map((i) => i.id);
    for (const x of [...TITLES, ...FRAMES, ...EFFECTS, ...SHARE_THEMES.filter((t) => t.price > 0)]) {
      expect(ids).toContain(x.id);
    }
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]{2,40}$/);
  });

  it("thème de partage inconnu → Encre (gratuit)", async () => {
    const { shareTheme, titleName, frameRing } = await import("@/lib/domain/shop");
    expect(shareTheme(null).id).toBe("encre");
    expect(shareTheme("nimporte").id).toBe("encre");
    expect(shareTheme("share_paper").id).toBe("share_paper");
    expect(titleName("title_zen")).toBe("Esprit zen");
    expect(titleName(null)).toBeNull();
    expect(frameRing("frame_gold")).toContain("gradient");
    expect(frameRing("x")).toBeNull();
  });
});
