import { expect, it } from "vitest";
import {
  open,
  lines,
  group,
  swap,
  boost,
  powers,
  terrains,
  health,
  hints,
  shuffle,
  status,
  type Run,
  type Step,
} from "../src/engine";
import {
  campaign,
  fresh,
  begin,
  finish,
  build,
  ally,
  upgrade,
  extend,
  refill,
  abandon,
  claim,
  load,
  save,
  key,
  valid,
  buy,
  sum,
} from "../src/state";
import { generate, solve, modes, clues, week, day } from "../src/content";
import legacyProofs from "../docs/solutions.json";
import { adventureProofs } from "../src/adventure-content";
const proofs = [...adventureProofs, ...legacyProofs.slice(50)];
function flat() {
  const s = open({
    ...campaign[0],
    goals: [[{ k: "score", n: 1000000, c: 0 }]],
  });
  s.b.forEach((g, i) => (g.c = ((i % 6) + Math.floor(i / 6) * 2) % 6));
  return s;
}
it("rejects invalid swaps and keeps all state stable", () => {
  const s = open(campaign[0]),
    v = JSON.stringify(s);
  for (const [a, b] of [
    [0, 7],
    [5, 6],
    [0, 1],
    [-1, 3],
  ])
    expect(swap(s, a, b)).toBe(false);
  expect(JSON.stringify(s)).toBe(v);
  expect(swap(s, 1, 7)).toBe(true);
  expect(s.moves).toBe(9);
});
it.each([
  [[0, 1, 2], ""],
  [[0, 6, 12], ""],
  [[0, 1, 2, 3], "row"],
  [[0, 6, 12, 18], "column"],
  [[0, 1, 2, 3, 4], "prism"],
  [[0, 1, 2, 7, 13], "burst"],
  [[0, 6, 12, 13, 14], "burst"],
] as const)("recognizes runs %s", (ids, sp) => {
  const s = flat();
  ids.forEach((i) => (s.b[i].c = 5));
  expect(
    group(s).some((m) => m.sp === sp && ids.every((i) => m.list.includes(i))),
  ).toBe(true);
});
it("creates a stripe after a real swap", () => {
  const s = flat();
  [0, 1, 3, 8].forEach((i) => (s.b[i].c = 4));
  s.b[4].c = 1;
  s.b[2].c = 2;
  swap(s, 2, 8);
  expect(s.b.some((g) => g.sp === "row")).toBe(true);
});
it("combines two prisms into a full-board clear", () => {
  const s = flat();
  s.b[0].sp = s.b[1].sp = "prism";
  const f: Step[] = [];
  swap(s, 0, 1, f);
  expect(f.find((f) => f.phase === "clear")!.cells).toHaveLength(36);
});
it("detects a deadlock and creates a playable reshuffle", () => {
  const s = flat();
  expect(hints(s)).toEqual([]);
  shuffle(s);
  expect(lines(s)).toEqual([]);
  expect(hints(s).length).toBeGreaterThan(0);
});
it.each(powers)("activates %s", (k) => {
  const s = flat(),
    f: Step[] = [];
  expect(boost(s, k, 14, f)).toBe(true);
  if (k === "moves") expect(s.moves).toBe(s.l.moves + 5);
  else if (k === "shuffle") expect(hints(s).length).toBeGreaterThan(0);
  else
    expect(f[0].cells.length).toBe(
      { hammer: 1, lightning: 11, bomb: 6, blast: 25 }[k],
    );
});
it.each(terrains)("destroys all layers of %s", (k) => {
  const s = flat();
  s.tiles[14] = { k, hp: health[k] };
  for (let n = 0; n < health[k]; n++) boost(s, "hammer", 14);
  expect(s.tiles[14]).toBeNull();
});
it("resolves cascades and every shipped level without boosters", () => {
  let combo = 0;
  expect(campaign).toHaveLength(1000);
  for (const [i, l] of campaign.entries()) {
    const s = open(l);
    expect(lines(s)).toEqual([]);
    for (const [a, b] of proofs[i].moves) expect(swap(s, a, b)).toBe(true);
    expect(status(s)).toBe("won");
    combo = Math.max(combo, s.combo);
  }
  expect(combo).toBeGreaterThan(2);
});
it.each(modes.slice(1))("certifies generated mode %s", (m) => {
  for (const d of [0, 1, 2]) {
    const l = generate(12001, d, m);
    expect(l).toEqual(generate(12001, d, m));
    expect(solve(l)).not.toBeNull();
  }
});
it("completes stages and detects failure", () => {
  const r = flat();
  r.l.goals = [[{ k: "score", n: 1, c: 0 }], [{ k: "score", n: 1, c: 0 }]];
  boost(r, "hammer", 0);
  expect(r.stage).toBe(1);
  boost(r, "hammer", 1);
  expect(status(r)).toBe("won");
  r.stage = 0;
  r.moves = 0;
  expect(status(r)).toBe("lost");
  expect(swap(r, 1, 7)).toBe(false);
});
it("unlocks levels, suppresses duplicate rewards and awards a milestone chest once", () => {
  const s = fresh();
  expect(begin(s, campaign[1])).toBe(false);
  for (let n = 0; n < 2; n++) {
    begin(s, campaign[0]);
    proofs[0].moves.forEach(([a, b]) => swap(s.active!, a, b));
    expect(finish(s)!.coins > 0).toBe(n === 0);
    expect(finish(s)).toBeNull();
  }
  expect(s.unlocked).toBe(2);
  s.unlocked = 50;
  for (let n = 0; n < 2; n++) {
    begin(s, campaign[49]);
    proofs[49].moves.forEach(([a, b]) => swap(s.active!, a, b));
    expect(finish(s)!.chest).toBe(n === 0);
  }
});
it("tracks construction, spendable stars, upgrades and companion cooldowns", () => {
  const s = fresh();
  expect(build(s, 0, 0)).toBe(false);
  s.stars = { 1: 3, 2: 3, 3: 3 };
  s.coins = 500;
  for (let i = 0; i < 3; i++) expect(build(s, 0, 0)).toBe(true);
  expect(build(s, 0, 0)).toBe(false);
  expect(s.spent).toBe(6);
  expect(sum(s)).toBe(9);
  expect(upgrade(s, 0)).toBe(true);
  begin(s, campaign[0]);
  s.ally = 0;
  expect(ally(s, 14)).toBe(true);
  expect(s.active!.cool).toBe(6);
  expect(ally(s, 0)).toBe(false);
  expect(valid(s)).toBe(true);
});
it.each([0, 1, 2, 3, 4])(
  "uses companion %s without spending booster inventory",
  (i) => {
    const s = fresh();
    s.stars = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [i + 1, 3]),
    );
    s.ally = i;
    s.active = flat();
    s.active.tiles[0] = { k: "stone", hp: 2 };
    const stock = { ...s.stock };
    expect(ally(s, 0)).toBe(i !== 4);
    if (i === 4) {
      shuffle(s.active);
      expect(ally(s, 0)).toBe(true);
    }
    expect(s.stock).toEqual(stock);
  },
);
it("awards distinct daily, seasonal and achievement rewards once", () => {
  const s = fresh(),
    now = Date.UTC(2026, 11, 6);
  expect(claim(s, "daily", now)).toBe(true);
  expect(claim(s, "daily", now)).toBe(false);
  expect(claim(s, "daily", now + 86400000)).toBe(true);
  expect(s.streak).toBe(2);
  s.stats.wins = 3;
  s.season = day(now).slice(0, 7);
  s.seasonWins = 3;
  for (const k of ["season", "0"]) {
    expect(claim(s, k, now)).toBe(true);
    expect(claim(s, k, now)).toBe(false);
  }
  expect(week(now)).not.toBe(week(now + 86400000));
  expect(new Set(clues).size).toBe(20);
});
it("recharges lives and allows one extra-moves purchase", () => {
  const s = fresh();
  begin(s, campaign[0]);
  s.active!.moves = 0;
  expect(extend(s)).toBe(true);
  s.active!.moves = 0;
  expect(extend(s)).toBe(false);
  abandon(s);
  abandon(s);
  expect(s.lives).toBe(4);
  refill(s, s.lifeAt + 900000);
  expect(s.lives).toBe(5);
  expect(buy(s, "pouch")).toBe(true);
  expect(buy(s, "Amethyst")).toBe(true);
  expect(buy(s, "Amethyst")).toBe(true);
});
it("round-trips exact active state, recovers corrupt primary and migrates the previous game", () => {
  const m = new Map<string, string>(),
    st = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => {
        m.set(k, v);
      },
      removeItem: (k: string) => {
        m.delete(k);
      },
    };
  const s = fresh();
  save(st, s);
  begin(s, campaign[0]);
  swap(s.active!, 1, 7);
  save(st, s);
  expect(load(st)).toEqual(s);
  st.setItem(key, "corrupt");
  expect(load(st).active).toBeNull();
  m.clear();
  st.setItem(
    "relic-isles-v1",
    JSON.stringify({ unlocked: 12, stars: { 1: 3, 11: 2 }, sound: false }),
  );
  expect(load(st).unlocked).toBe(12);
});
it("moves surviving portals and charges lava on the fourth turn", () => {
  const s = open({ ...campaign[0], goals: [[{ k: "score", n: 99999, c: 0 }]] });
  s.tiles[35] = { k: "lava", hp: 2 };
  s.tiles[22] = { k: "portal", hp: 1 };
  s.tiles[34] = { k: "portal", hp: 1 };
  s.turn = 3;
  expect(swap(s, 1, 7)).toBe(true);
  expect(s.moves).toBe(8);
  expect(s.tiles.filter((x) => x?.k === "portal")).toHaveLength(2);
});
it("blocks swaps on ice and breaks it with a direct hit", () => {
  const s = open(campaign[0]);
  s.tiles[1] = { k: "ice", hp: 1 };
  expect(swap(s, 1, 7)).toBe(false);
  expect(boost(s, "hammer", 1)).toBe(true);
  expect(s.tiles[1]).toBeNull();
});
it("rejects invalid generator parameters and solves a high-numbered custom board", () => {
  expect(() => generate(0, 1, "Timed")).toThrow();
  expect(() => generate(1, 3, "Timed")).toThrow();
  expect(solve(generate(10000000, 2, "Custom expedition"))).not.toBeNull();
});
it("keeps ranked sessions free of companion and paid move benefits", () => {
  const s = fresh();
  begin(s, campaign[0], "Ranked");
  s.active!.ticket = "issued";
  expect(ally(s, 0)).toBe(false);
  s.active!.moves = 0;
  expect(extend(s)).toBe(false);
});
