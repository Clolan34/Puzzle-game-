import { expect, it } from "vitest";
import {
  bossRush,
  generate,
  guardianTrial,
  solve,
  zenLevel,
} from "../src/content";
import {
  elements,
  guardianPhase,
  hints,
  lines,
  open,
  smartHints,
  status,
  swap,
  weight,
  type Cover,
  type Level,
  type Step,
} from "../src/engine";
import { campaign, finish, fresh, key, load, save, valid } from "../src/state";

const seeds = [
  1, 2, 3, 4, 9, 12, 37, 50, 101, 212, 585, 913, 1000, 1414, 4902, 65001,
  980009, 999999, 3391478, 10000000,
];

function board(color: number, rules = true) {
  const l: Level = {
    id: 501,
    world: 0,
    w: 6,
    h: 6,
    seed: 20126,
    moves: 22,
    terrain: [],
    goals: [
      [{ k: "guardian", n: 100, c: 4 }],
      [{ k: "guardian", n: 100, c: 0 }],
    ],
    ...(rules ? { rules: "guardian-v3" } : {}),
  };
  const run = open(l, "Guardian trial");
  run.b.forEach(
    (g, i) => (g.c = ((i % 6) + Math.floor(i / 6) * 2 + color) % 6),
  );
  [0, 1, 8].forEach((i) => (run.b[i].c = color));
  expect(lines(run)).toEqual([]);
  expect(weight(run, 2, 8)).toBeGreaterThan(0);
  return run;
}

it.each(elements.map((e, i) => [i, e.name] as const))(
  "casts color %s as %s once on a direct match",
  (i, name) => {
    const run = board(i);
    const cases: [number, Cover][] = [
      [3, { k: "stone", hp: 2 }],
      [5, { k: "ice", hp: 1 }],
      [35, { k: "crate", hp: 1 }],
      [9, { k: "crystal", hp: 3 }],
      [10, { k: "crystal", hp: 3 }],
      [9, { k: "ice", hp: 1 }],
    ];
    const [position, cover] = cases[i];
    run.tiles[position] = cover;
    const frames: Step[] = [];
    expect(swap(run, 2, 8, frames)).toBe(true);
    const cast = frames.filter((f) => f.effect);
    expect(cast.map((f) => f.effect)).toEqual([name]);
    expect(cast[0].tiles[position]?.hp ?? 0).toBe(i === 3 ? 1 : 0);
    if (i === 1)
      expect(cast[0].cells).toEqual(expect.arrayContaining([0, 1, 2, 3, 4, 5]));
  },
);

it("keeps elemental effects out of old boards and ranked sessions", () => {
  for (const config of [
    { rules: false, ticket: "" },
    { rules: true, ticket: "official-ticket" },
  ]) {
    const run = board(0, config.rules);
    run.ticket = config.ticket;
    const frames: Step[] = [];
    expect(swap(run, 2, 8, frames)).toBe(true);
    expect(frames.some((f) => f.effect || f.hazard)).toBe(false);
    expect(guardianPhase(run)).toBeNull();
  }
});

it("grows lava only on ward hazard turns and freezes it with Ice", () => {
  const wave = (color: number) => {
    const run = board(color);
    const frames: Step[] = [];
    run.turn = 3;
    run.tiles[35] = { k: "lava", hp: 2 };
    expect(guardianPhase(run)?.nextHazardIn).toBe(1);
    expect(swap(run, 2, 8, frames)).toBe(true);
    return frames;
  };
  const lava = wave(1).find((f) => f.hazard === "lava");
  expect(lava?.cells).toHaveLength(1);
  expect([29, 34]).toContain(lava?.cells[0]);
  expect(wave(5).some((f) => f.hazard)).toBe(false);
});

it("rotates gems, terrain, and stripes clockwise in the core phase", () => {
  const run = board(3);
  run.turn = 3;
  run.stage = 1;
  run.progress = [0];
  run.b[35].sp = "row";
  run.tiles[35] = { k: "ice", hp: 1 };
  const frames: Step[] = [];
  expect(guardianPhase(run)?.hazard).toBe("Board rotation");
  expect(swap(run, 2, 8, frames)).toBe(true);
  const i = frames.findIndex((f) => f.hazard === "rotation");
  expect(i).toBeGreaterThan(0);
  const [before, rotated] = frames.slice(i - 1, i + 1);
  expect(rotated.b[30].id).toBe(before.b[35].id);
  expect(rotated.tiles[30]).toEqual(before.tiles[35]);
  const stripe = before.b.findIndex((g) => g.sp === "row");
  expect(stripe).toBeGreaterThanOrEqual(0);
  const stripeTarget = (stripe % 6) * 6 + 5 - Math.floor(stripe / 6);
  expect(rotated.b[stripeTarget].sp).toBe("column");
  expect(new Set(rotated.b.map((g) => g.id)).size).toBe(36);
});

it("certifies deterministic variants across all difficulties and hints legally", () => {
  let hintsChecked = 0,
    changed = 0;
  for (const seed of seeds)
    for (const difficulty of [0, 1, 2]) {
      const level = guardianTrial(seed, difficulty);
      expect(level).toEqual(generate(seed, difficulty, "Guardian trial"));
      expect(level.goals[0][0].c).not.toBe(level.goals[1][0].c);
      const run = open(level, "Guardian trial");
      expect(guardianPhase(run)?.phase).toBe(1);
      expect(lines(run)).toEqual([]);
      const proof = solve(level);
      expect(proof).not.toBeNull();
      for (const [a, b] of proof!.moves) {
        const old = hints(run)[0];
        const snapshot = JSON.stringify(run);
        const hint = smartHints(run)[0];
        expect(JSON.stringify(run)).toBe(snapshot);
        expect(weight(run, hint.a, hint.b)).toBeGreaterThan(0);
        hintsChecked++;
        changed += Number(old.a !== hint.a || old.b !== hint.b);
        expect(swap(run, a, b)).toBe(true);
      }
      expect(status(run)).toBe("won");
    }
  expect(hintsChecked).toBeGreaterThan(100);
  expect(changed).toBeGreaterThan(0);
  const ranked = open(campaign[0]);
  ranked.ticket = "ranked";
  expect(smartHints(ranked)).toEqual([]);
});

it("round-trips an active trial and awards a clear only once", () => {
  const l = guardianTrial(9, 1);
  const s = fresh();
  s.unlocked = 5;
  s.stars[2] = 3;
  s.active = open(l, "Guardian trial");
  const proof = solve(l)!;
  let i = 0;
  while (s.active.stage === 0 && i < proof.moves.length) {
    const [a, b] = proof.moves[i++];
    swap(s.active, a, b);
  }
  expect(guardianPhase(s.active)?.phase).toBe(2);
  const values = new Map<string, string>();
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => {
      values.delete(k);
    },
  };
  expect(valid(s)).toBe(true);
  expect(save(storage, s)).toBe(true);
  const next = load(storage);
  expect(values.has(key)).toBe(true);
  expect(next.active).toEqual(s.active);
  expect(next.unlocked).toBe(5);
  expect(next.stars[2]).toBe(3);
  for (const [a, b] of proof.moves.slice(i)) swap(next.active!, a, b);
  const won = structuredClone(next.active);
  const first = finish(next);
  expect(first?.coins).toBe(18);
  next.active = won;
  expect(finish(next)?.coins).toBe(0);
});

it("certifies three uninterrupted Boss Rush phases and relaxing Zen boards", () => {
  for (const seed of [1, 37, 12001, 980009, 10000000]) {
    for (const difficulty of [0, 1, 2]) {
      const rush = bossRush(seed, difficulty);
      expect(rush).toEqual(generate(seed, difficulty, "Boss rush"));
      expect(rush.goals).toHaveLength(3);
      expect(new Set(rush.goals.map((goals) => goals[0].c)).size).toBe(3);
      expect(solve(rush)).not.toBeNull();
      const zen = zenLevel(seed, difficulty);
      expect(zen.terrain).toEqual([]);
      expect(zen.moves).toBeGreaterThanOrEqual(65);
      expect(open(zen, "Zen mode").deadline).toBe(0);
      expect(solve(zen)).not.toBeNull();
    }
  }
});

it("falls back to a clean, solvable procedural board for invalid authored layouts", () => {
  const original = campaign[0];
  for (const layout of [[0], Array(36).fill(0), Array(36).fill(6)]) {
    const safe = open({ ...original, layout });
    expect(lines(safe)).toEqual([]);
    expect(safe.b).toHaveLength(36);
    expect(hints(safe).length).toBeGreaterThan(0);
    expect(safe.b.every((g) => g.c >= 0 && g.c < elements.length)).toBe(true);
  }
});
