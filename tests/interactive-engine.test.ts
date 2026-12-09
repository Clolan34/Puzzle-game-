import { expect, it } from "vitest";
import {
  boost,
  hints,
  lines,
  missionView,
  open,
  smartHints,
  status,
  swap,
  validMissionState,
  weight,
  type Goal,
  type Level,
  type Mission,
  type MissionKind,
  type Step,
} from "../src/engine";

const objective = (target: MissionKind, n = 1): Goal => ({
  k: "mission",
  target,
  n,
  c: 0,
});
const base = (
  targets: Mission["targets"],
  goals: Goal[][],
  hazard?: Mission["hazard"],
): Level => ({
  id: 45,
  world: 0,
  seed: 20126,
  w: 6,
  h: 6,
  moves: 22,
  terrain: [],
  goals,
  mission: { title: "Phoenix Rescue", targets, hazard, hint: "Plan ahead." },
});
function grid(l: Level, c = 0) {
  const r = open(l);
  r.b.forEach((g, i) => (g.c = ((i % 6) + Math.floor(i / 6) * 2 + c) % 6));
  [0, 1, 8].forEach((i) => (r.b[i].c = c));
  expect(lines(r)).toEqual([]);
  return r;
}

it("only a nearby Water gem extinguishes mission fire", () => {
  const l = base([{ i: 7, kind: "fire", hp: 1 }], [[objective("fire")]]);
  const dry = grid(l);
  expect(swap(dry, 2, 8)).toBe(true);
  expect(dry.mission?.hp).toEqual([1]);
  expect(dry.progress).toEqual([0]);
  const wet = grid(l, 1),
    f: Step[] = [];
  expect(swap(wet, 2, 8, f)).toBe(true);
  expect(wet.mission?.hp).toEqual([0]);
  expect(status(wet)).toBe("won");
  expect(f.find((s) => s.missionCue)?.missionCue?.cells).toContain(7);
});

it("activates a plate only with a direct clear and opens a blocked section", () => {
  const l = base(
    [
      { i: 0, kind: "plate", hp: 1 },
      { i: 14, kind: "gate", hp: 1, stage: 1 },
      { i: 35, kind: "tower", hp: 2 },
    ],
    [[objective("plate")], [objective("tower")]],
  );
  const r = grid(l),
    f: Step[] = [];
  expect(missionView(r)?.markers.find((m) => m.i === 14)?.locked).toBe(true);
  expect(weight(r, 14, 15)).toBe(0);
  expect(boost(r, "hammer", 14)).toBe(false);
  expect(boost(r, "hammer", 6)).toBe(true);
  expect(r.mission?.hp).toEqual([1, 1, 2]);
  const fresh = grid(l);
  expect(swap(fresh, 2, 8, f)).toBe(true);
  expect(fresh.stage).toBe(1);
  expect(fresh.mission?.hp).toEqual([0, 0, 2]);
  expect(
    f.find((f) => f.missionCue?.kind === "opened")?.missionCue?.cells,
  ).toContain(14);
  expect(missionView(fresh)?.markers.some((m) => m.i === 14)).toBe(false);
  expect(validMissionState(l, fresh)).toBe(true);
});

it("banks early rescue/cage hits and immediately advances when earlier requirements finish", () => {
  const l = base(
    [
      { i: 35, kind: "chain", hp: 1 },
      { i: 0, kind: "cage", hp: 1 },
    ],
    [[objective("chain")], [objective("cage")]],
  );
  const r = grid(l);
  expect(boost(r, "hammer", 0)).toBe(true);
  expect(r.stage).toBe(0);
  expect(r.mission?.hp).toEqual([1, 0]);
  expect(boost(r, "hammer", 35)).toBe(true);
  expect(status(r)).toBe("won");
  expect(validMissionState(l, r)).toBe(true);
});

it("telegraphs and rotates a conveyor lane, with state and hints remaining deterministic", () => {
  const l = base([{ i: 25, kind: "tower", hp: 6 }], [[objective("tower")]], {
    kind: "conveyor",
    row: 5,
    every: 2,
  });
  const a = grid(l),
    b = grid(l);
  a.turn = b.turn = 1;
  expect(missionView(a)?.hazard).toEqual({
    kind: "conveyor",
    label: "Conveyor shift",
    row: 5,
    inTurns: 1,
  });
  const expected = JSON.stringify(a);
  expect(hints(a).length).toBeGreaterThan(0);
  const hint = smartHints(a)[0];
  expect(weight(a, hint.a, hint.b)).toBeGreaterThan(0);
  expect(JSON.stringify(a)).toBe(expected);
  const f: Step[] = [];
  expect(swap(a, 2, 8, f)).toBe(true);
  expect(swap(b, 2, 8)).toBe(true);
  expect(a).toEqual(b);
  const i = f.findIndex((s) => s.missionCue?.kind === "conveyor");
  expect(i).toBeGreaterThan(0);
  expect(f[i].missionCue?.cells).toEqual([30, 31, 32, 33, 34, 35]);
  expect(f[i].b[30].id).toBe(f[i - 1].b[35].id);
  expect(f[i].b[31].id).toBe(f[i - 1].b[30].id);
});

it("casts an announced ember on a free neighboring tile without inventing extra mission fire", () => {
  const l = base([{ i: 35, kind: "fire", hp: 1 }], [[objective("fire")]], {
    kind: "embers",
    every: 2,
  });
  const r = grid(l);
  r.turn = 1;
  const f: Step[] = [];
  expect(missionView(r)?.hazard?.inTurns).toBe(1);
  expect(swap(r, 2, 8, f)).toBe(true);
  const e = f.find((s) => s.missionCue?.kind === "embers");
  expect(e?.missionCue?.cells[0]).toBeOneOf([29, 34]);
  expect(e?.tiles[e.missionCue!.cells[0]]?.k).toBe("lava");
  expect(missionView(r)?.markers.filter((m) => m.kind === "fire")).toHaveLength(
    1,
  );
});

it("places exact workshop tiles and rejects invalid persisted or ranked mission data", () => {
  const l = base([{ i: 33, kind: "vault", hp: 2 }], [[objective("vault")]]);
  l.tileLayout = Array.from({ length: 36 }, (_, i) =>
    i === 7 ? "crate" : null,
  );
  l.terrain = [["lava", 6]];
  const r = open(l);
  expect(r.tiles.filter(Boolean)).toHaveLength(1);
  expect(r.tiles[7]).toEqual({ k: "crate", hp: 1 });
  expect(validMissionState(l, r)).toBe(true);
  expect(validMissionState(l, { ...r, ticket: "ranked" })).toBe(false);
  expect(validMissionState(l, { ...r, mission: { hp: [9] } })).toBe(false);
  expect(validMissionState({ ...l, goals: [[objective("fire")]] }, r)).toBe(
    false,
  );
  expect(validMissionState({ ...l, tileLayout: [null] }, r)).toBe(false);
  expect(
    validMissionState(
      {
        ...l,
        mission: {
          ...l.mission!,
          targets: [...l.mission!.targets, ...l.mission!.targets],
        },
      },
      r,
    ),
  ).toBe(false);
});
