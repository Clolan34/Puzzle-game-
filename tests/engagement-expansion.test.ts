import { expect, it } from "vitest";
import { day, generate, solve } from "../src/content";
import { open, status, swap } from "../src/engine";
import {
  begin,
  finish,
  fresh,
  key,
  load,
  save,
  valid,
  type Save,
} from "../src/state";
import {
  noteDefeat,
  noteLoginReward,
  progressAction,
  progressView,
  validProgression,
} from "../src/progression";

const start = Date.UTC(2026, 11, 8, 12);
const days = 86400000;
function victory(s: Save, seed: number, now = start) {
  const q = generate(seed, 1, "Treasure hunt"),
    path = solve(q)!;
  expect(begin(s, q, "Treasure hunt")).toBe(true);
  for (const [a, b] of path.moves) expect(swap(s.active!, a, b)).toBe(true);
  expect(status(s.active!)).toBe("won");
  const combo = s.active!.combo,
    result = finish(s, now);
  expect(result).not.toBeNull();
  return { combo, result };
}
function getComboSeed(from: number) {
  for (let i = from; i < from + 50; i++) {
    const q = generate(i, 1, "Treasure hunt");
    if (solve(q)!.combo >= 2) return i;
  }
  throw Error("No training seed");
}

it("grants all seven login steps once, then begins a new cycle and rejects clock rollback", () => {
  const s = fresh();
  expect(progressView(s, start).loginDay).toBe(1);
  expect(noteLoginReward(s, start)).toBeNull();
  let fragments = 0;
  for (let i = 0; i < 7; i++) {
    const t = start + i * days;
    // Existing claim does this before granting its engagement-track increment.
    s.lastDay = day(t);
    const reward = noteLoginReward(s, t);
    expect(reward?.day).toBe(i + 1);
    fragments += reward!.fragments;
    expect(progressView(s, t).loginDay).toBe(i + 1);
    expect(progressView(s, t).loginTrack.filter((d) => d.claimed)).toHaveLength(
      i + 1,
    );
    expect(noteLoginReward(s, t)).toBeNull();
  }
  expect(s.progression?.materials).toBe(fragments);
  expect(s.stock.shuffle).toBe(3);
  expect(s.stock.hammer).toBe(3);
  expect(s.stock.bomb).toBe(2);
  expect(progressView(s, start + 7 * days).loginDay).toBe(1);
  expect(
    progressView(s, start + 7 * days).loginTrack.filter((d) => d.claimed),
  ).toHaveLength(0);
  s.lastDay = day(start + 7 * days);
  expect(noteLoginReward(s, start + 7 * days)?.day).toBe(1);
  s.lastDay = day(start + 5 * days);
  expect(noteLoginReward(s, start + 5 * days)).toBeNull();
  expect(valid(s)).toBe(true);
});

it("missed days restart the login track without losing previous grants", () => {
  const s = fresh();
  s.lastDay = day(start);
  noteLoginReward(s, start);
  s.lastDay = day(start + days);
  expect(noteLoginReward(s, start + days)?.day).toBe(2);
  s.lastDay = day(start + 3 * days);
  expect(noteLoginReward(s, start + 3 * days)?.day).toBe(1);
  expect(progressView(s, start + 3 * days).materials).toBe(3);
});

it("counts first clears, resets a settled loss and never pays a streak tier twice", () => {
  const s = fresh();
  victory(s, 41);
  victory(s, 42);
  victory(s, 42);
  expect(progressView(s, start).winningStreak).toMatchObject({
    current: 2,
    best: 2,
  });
  const coins = s.coins;
  victory(s, 43);
  expect(s.coins - coins).toBe(18 + 15);
  expect(progressView(s, start).winningStreak.milestones[0].claimed).toBe(true);
  const active = open(generate(87, 1, "Treasure hunt"), "Treasure hunt");
  expect(noteDefeat(s, active)).toBe(false);
  active.moves = 0;
  active.ticket = "ranked-ticket";
  expect(noteDefeat(s, active)).toBe(false);
  active.ticket = "";
  active.event = "Workshop playtest";
  expect(noteDefeat(s, active)).toBe(false);
  active.event = "Treasure hunt";
  expect(noteDefeat(s, active)).toBe(true);
  expect(progressView(s, start).winningStreak).toMatchObject({
    current: 0,
    best: 3,
  });
  const before = s.coins;
  for (let seed = 51; seed < 54; seed++) victory(s, seed);
  expect(s.coins - before).toBe(18 * 3);
  expect(progressView(s, start).winningStreak).toMatchObject({
    current: 3,
    best: 3,
  });
  expect(valid(s)).toBe(true);
});

it("feeds only unlocked companions once per UTC day and exposes worn cosmetics", () => {
  const s = fresh();
  for (const seed of [41, 43, 44]) victory(s, seed);
  const xp = s.progression!.companionXP[4],
    material = s.progression!.materials;
  expect(progressAction(s, "feed", 1, start)).toBe(false);
  expect(progressAction(s, "feed", 4, start)).toBe(true);
  expect(progressAction(s, "feed", 4, start)).toBe(false);
  expect(s.progression!.companionXP[4]).toBe(xp + 6);
  expect(s.progression!.materials).toBe(material - 2);
  expect(progressAction(s, "equipAccessory", "4-lantern", start)).toBe(false);
  expect(progressAction(s, "buyAccessory", "4-lantern", start)).toBe(true);
  expect(progressAction(s, "buyAccessory", "4-lantern", start)).toBe(false);
  const shown = progressView(s, start).care[4];
  expect(shown).toMatchObject({ outfit: "lantern", fed: true, canFeed: false });
  expect(shown.accessories.find((a) => a.id === "lantern")).toMatchObject({
    owned: true,
    equipped: true,
    symbol: "☾",
  });
  expect(progressAction(s, "equipAccessory", "4-lantern", start)).toBe(true);
  expect(progressView(s, start).care[4].outfit).toBe(null);
  expect(progressAction(s, "feed", 4, start + days)).toBe(true);
  expect(progressAction(s, "feed", 4, start)).toBe(false);
  expect(valid(s)).toBe(true);
});

it("completes one equipped-companion training drill only after a first-clear cascade", () => {
  const s = fresh();
  const seed = getComboSeed(100),
    next = getComboSeed(seed + 1);
  expect(progressAction(s, "train", 2, start)).toBe(false);
  expect(progressAction(s, "train", 4, start)).toBe(true);
  expect(progressAction(s, "train", 4, start)).toBe(false);
  expect(progressView(s, start).care[4].training).toBe("active");
  s.ally = 2;
  expect(victory(s, seed).combo).toBeGreaterThanOrEqual(2);
  expect(progressView(s, start).care[4].training).toBe("active");
  s.ally = 4;
  expect(victory(s, seed).combo).toBeGreaterThanOrEqual(2);
  expect(progressView(s, start).care[4].training).toBe("active");
  expect(victory(s, next).combo).toBeGreaterThanOrEqual(2);
  expect(s.progression?.companionXP[4]).toBe(3 + 8);
  expect(progressView(s, start).care[4].training).toBe("completed");
  expect(progressAction(s, "train", 4, start)).toBe(false);
  expect(progressAction(s, "train", 4, start + days)).toBe(true);
  expect(valid(s)).toBe(true);
});

it("opens habitats through restoration, boosts future XP, and preserves old saves", () => {
  const s = fresh();
  for (const seed of [41, 42, 43]) victory(s, seed);
  const st = new Map<string, string>();
  const storage = {
    getItem: (k: string) => st.get(k) ?? null,
    setItem: (k: string, v: string) => st.set(k, v),
    removeItem: (k: string) => st.delete(k),
  };
  st.set(key, JSON.stringify(s));
  expect(load(storage)).toEqual(s);
  expect(s.progression!.care).toBeUndefined();
  expect(progressAction(s, "habitat", 4, start)).toBe(false);
  s.towns[0] = { ranks: [1, 1, 1, 1, 1, 1], decor: "Fern" };
  expect(progressAction(s, "habitat", 4, start)).toBe(true);
  expect(progressView(s, start).care[4].habitat).toMatchObject({
    rank: 1,
    cost: 11,
  });
  const before = s.progression!.companionXP[4];
  victory(s, 48);
  expect(s.progression!.companionXP[4] - before).toBe(4);
  expect(save(storage, s)).toBe(true);
  expect(load(storage)).toEqual(s);
  expect(
    validProgression({
      ...s.progression,
      care: { ...s.progression?.care, habitats: [0, 0, 0, 99, 0] },
    }),
  ).toBe(false);
});
