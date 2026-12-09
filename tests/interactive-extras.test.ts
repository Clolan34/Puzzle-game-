import { describe, expect, it } from "vitest";
import {
  lockCode,
  lockFeedback,
  makeWorkshop,
  memoryBoard,
  parseWorkshop,
  routeBoard,
  validateWorkshop,
} from "../src/interactive-extras";
import { open, status, swap } from "../src/engine";
describe("offline extras", () => {
  it("provides exactly six repeatable rune pairs and changes the board by seed", () => {
    expect(memoryBoard(73)).toEqual(memoryBoard(73));
    expect(memoryBoard(73)).not.toEqual(memoryBoard(14));
    expect(memoryBoard(73).sort()).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
  });
  it("gives duplicate-safe exact and misplaced lock clues", () => {
    const secret = lockCode(483);
    expect(new Set(secret).size).toBe(4);
    expect(lockFeedback(secret, secret)).toEqual({ exact: 4, present: 0 });
    expect(lockFeedback([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({
      exact: 0,
      present: 4,
    });
    expect(lockFeedback([0, 1, 2, 3], [0, 0, 0, 0])).toEqual({
      exact: 1,
      present: 0,
    });
    expect(lockFeedback([0, 1, 2, 3], [0, 2, 3, 3])).toEqual({
      exact: 2,
      present: 1,
    });
  });
  it("certifies a connected route through its rune on 30 deterministic boards", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = routeBoard(seed);
      expect(p.solution[0]).toBe(0);
      expect(p.solution.at(-1)).toBe(35);
      expect(p.solution).toContain(p.rune);
      expect(new Set(p.solution).size).toBe(p.solution.length);
      expect(p.solution.length - 1).toBeLessThanOrEqual(p.budget);
      expect(p.solution.every((x) => !p.walls.includes(x))).toBe(true);
      for (let i = 1; i < p.solution.length; i++) {
        const a = p.solution[i - 1],
          b = p.solution[i];
        expect(
          Math.abs((a % 6) - (b % 6)) +
            Math.abs(Math.floor(a / 6) - Math.floor(b / 6)),
        ).toBe(1);
      }
    }
  });
});
describe("custom level workshop", () => {
  it("round-trips portable JSON and replays solver proof in the real engine", () => {
    const d = makeWorkshop();
    d.covers[12] = "crate";
    d.goals.push([{ k: "score", c: 0, n: 50 }]);
    const decoded = parseWorkshop(JSON.stringify(d));
    expect(decoded).toEqual(d);
    const report = validateWorkshop(decoded);
    expect(report.errors).toEqual([]);
    expect(report.level).not.toBeNull();
    const r = open(report.level!, "Workshop playtest");
    expect(r.tiles[12]?.k).toBe("crate");
    expect(r.b.map((g) => g.c)).toEqual(d.colors);
    expect(report.proof).not.toBeNull();
    report.proof!.forEach(([a, b]) => expect(swap(r, a, b)).toBe(true));
    expect(status(r)).toBe("won");
  });
  it("rejects pre-matched boards and impossible authored obstacle targets", () => {
    const d = makeWorkshop(5, 6, 1234);
    d.colors.fill(0);
    expect(validateWorkshop(d).errors[0]).toMatch(/pre-existing/);
    const e = makeWorkshop();
    e.goals = [[{ k: "ice", c: 0, n: 2 }]];
    expect(validateWorkshop(e).errors[0]).toMatch(/ice/i);
    const f = makeWorkshop(5, 6, 22);
    f.guardian = true;
    f.goals = [[{ k: "guardian", c: 1, n: 5 }]];
    expect(validateWorkshop(f).errors[0]).toMatch(/square/);
  });
  it("rejects corrupted imports without changing settings", () => {
    const d = makeWorkshop();
    expect(() => parseWorkshop("{")).toThrow();
    expect(() => parseWorkshop(JSON.stringify({ ...d, w: 1000 }))).toThrow(
      /dimensions/,
    );
    expect(() =>
      parseWorkshop(
        JSON.stringify({ ...d, covers: [...d.covers.slice(0, -1), "unknown"] }),
      ),
    ).toThrow(/board arrays/);
    expect(() =>
      parseWorkshop(
        JSON.stringify({ ...d, goals: [[{ k: "mission", n: 1, c: 0 }]] }),
      ),
    ).toThrow(/stage goals/);
  });
});
