import { expect, it } from "vitest";
import { generate, solve } from "../src/content";
import { swap } from "../src/engine";
import {
  fresh,
  key,
  begin,
  finish,
  load,
  save,
  valid,
  build,
  type Save,
} from "../src/state";
import {
  abilityCooldownBonus,
  progressAction,
  progressView,
  seasonalExpedition,
} from "../src/progression";
const monday = Date.UTC(2026, 11, 7);
const next = monday + 86400000;

function play(s: Save, seed: number, now = monday) {
  const l = generate(seed, 1, "Treasure hunt");
  const proof = solve(l)!;
  expect(begin(s, l, "Treasure hunt")).toBe(true);
  proof.moves.forEach(([a, b]) => expect(swap(s.active!, a, b)).toBe(true));
  expect(finish(s, now)).not.toBeNull();
}
it("preserves earlier saves and validates a round-trip with progression", () => {
  const s = fresh(),
    m = new Map<string, string>();
  const store = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  };
  m.set(key, JSON.stringify(s));
  expect(valid(load(store))).toBe(true);
  expect(progressView(s, monday).materials).toBe(0);
  expect(s.progression).toBeUndefined();
  play(s, 13);
  expect(save(store, s)).toBe(true);
  expect(load(store)).toEqual(s);
  expect(
    valid({ ...s, progression: { ...s.progression, materials: -2 } }),
  ).toBe(false);
});
it("tracks real unique treasure clear rewards and does not allow replay farming", () => {
  const s = fresh();
  play(s, 29);
  expect(progressView(s, monday)).toMatchObject({
    materials: 4,
    treasureClears: 1,
  });
  play(s, 29);
  expect(progressView(s, monday)).toMatchObject({
    materials: 4,
    treasureClears: 1,
  });
  expect(
    progressView(s, monday).missions.find((m) => m.id === "daily-wins")
      ?.progress,
  ).toBe(1);
  play(s, 30);
  expect(progressView(s, monday)).toMatchObject({
    materials: 8,
    treasureClears: 2,
    treasureRank: "Trail Seeker",
  });
  expect(progressAction(s, "mission", "daily-wins", monday)).toBe(true);
  expect(progressAction(s, "mission", "daily-wins", monday)).toBe(false);
  expect(progressAction(s, "pass", "daily-wins", monday)).toBe(false);
  expect(progressView(s, monday).materials).toBe(10);
  expect(
    progressView(s, next).missions.find((m) => m.id === "daily-wins")?.progress,
  ).toBe(0);
  play(s, 31, next);
  expect(progressAction(s, "mission", "daily-hunt", next)).toBe(true);
  expect(progressAction(s, "mission", "daily-hunt", monday)).toBe(false);
  expect(valid(s)).toBe(true);
});
it("crafts actual booster inventory, upgrades and equips relics, and locks mid-level purchases", () => {
  const s = fresh();
  for (let i = 41; i < 45; i++) play(s, i);
  const before = s.stock.hammer;
  expect(progressAction(s, "craft", "hammer", monday)).toBe(true);
  expect(s.stock.hammer).toBe(before + 1);
  expect(progressAction(s, "relic", "hourglass", monday)).toBe(true);
  expect(progressAction(s, "equipRelic", "hourglass", monday)).toBe(true);
  expect(abilityCooldownBonus(s)).toBe(1);
  expect(progressAction(s, "relic", "hourglass", monday)).toBe(false);
  expect(progressAction(s, "equipRelic", "constructor", monday)).toBe(false);
  const level = generate(13, 1, "Treasure hunt");
  expect(begin(s, level, "Treasure hunt")).toBe(true);
  expect(progressAction(s, "equipRelic", "hourglass", monday)).toBe(false);
  expect(abilityCooldownBonus(s)).toBe(1);
  expect(valid(s)).toBe(true);
});
it("unlocks a companion evolution only after actual first clears and max basic upgrades", () => {
  const s = fresh(),
    i = s.ally;
  for (let j = 51; j < 56; j++) play(s, j);
  expect(progressView(s, monday).companions[i].xp).toBe(15);
  expect(progressAction(s, "evolve", i, monday)).toBe(false);
  s.up[i] = 3;
  expect(progressAction(s, "evolve", i, monday)).toBe(true);
  expect(progressView(s, monday).companions[i]).toMatchObject({
    xp: 0,
    level: 1,
    title: "Rune Fox",
  });
  expect(abilityCooldownBonus(s)).toBe(1);
  expect(valid(s)).toBe(true);
});
it("awards free-pass tiers once and resets progress on a UTC month boundary", () => {
  const s = fresh();
  for (let i = 71; i < 75; i++) play(s, i);
  expect(progressView(s, monday).season).toBe("Festival of First Light");
  expect(progressView(s, monday).pass[0]).toMatchObject({
    ready: true,
    progress: 4,
  });
  expect(progressAction(s, "pass", "pass-4", monday)).toBe(true);
  expect(progressAction(s, "pass", "pass-4", monday)).toBe(false);
  expect(progressView(s, Date.UTC(2027, 0, 1)).pass[0]).toMatchObject({
    progress: 0,
    claimed: false,
  });
});
it("awards fragments once after restoring all six landmarks", () => {
  const s = fresh();
  s.stars = { 1: 3, 2: 3, 3: 3 };
  s.coins = 500;
  for (let i = 0; i < 6; i++) expect(build(s, 0, i)).toBe(true);
  expect(progressView(s)).toMatchObject({ restored: 1, materials: 5 });
  expect(build(s, 0, 0)).toBe(true);
  expect(progressView(s).materials).toBe(5);
  expect(valid(s)).toBe(true);
});

it("certifies monthly expeditions and grants the first-clear prize once", () => {
  const s = fresh();
  for (const month of [0, 2, 3, 6, 9, 11]) {
    const t = Date.UTC(2026, month, 15);
    const e = seasonalExpedition(s, t);
    expect(seasonalExpedition(s, t)).toEqual(e);
    expect(solve(e.level)).not.toBeNull();
  }
  const e = seasonalExpedition(s, monday);
  expect(e.level.goals[0][0].k).toBe("ice");
  for (let i = 0; i < 2; i++) {
    expect(begin(s, e.level, e.event)).toBe(true);
    solve(e.level)!.moves.forEach(([a, b]) => swap(s.active!, a, b));
    expect(finish(s, monday)!.coins).toBe(i === 0 ? 18 : 0);
    expect(progressView(s, monday).seasonChallengeCleared).toBe(true);
  }
  expect(progressView(s, Date.UTC(2027, 0, 1)).seasonChallengeCleared).toBe(
    false,
  );
  expect(valid(s)).toBe(true);
});
