import { describe, expect, it } from "vitest";
import {
  boardBudget,
  comboName,
  elementMotion,
  gemMotion,
  matchPattern,
  motionFor,
} from "../src/board-motion";

describe("board motion policy", () => {
  it("classifies stripes, prisms, and perpendicular shapes without crossing board edges", () => {
    expect(matchPattern([0, 1, 2], 6)).toBe("triple");
    expect(matchPattern([0, 1, 2, 3], 6)).toBe("stripe");
    expect(matchPattern([0, 6, 12, 18], 6)).toBe("stripe");
    expect(matchPattern([0, 1, 2, 3, 4], 6)).toBe("prism");
    expect(matchPattern([0, 1, 2, 7, 13], 6)).toBe("tee");
    expect(matchPattern([0, 6, 12, 13, 14], 6)).toBe("ell");
    expect(matchPattern([4, 5, 6, 7], 6)).toBe("triple");
  });
  it("sets a bounded particle budget and quiet effects profile", () => {
    expect(boardBudget("ultra", false).particles).toBeLessThanOrEqual(80);
    expect(boardBudget("battery", false).fps).toBe(30);
    expect(boardBudget("battery", false).particles).toBeLessThan(
      boardBudget("high", false).particles,
    );
    expect(boardBudget("high", true).particles).toBe(0);
    expect(boardBudget("reduced", false).particles).toBe(0);
    expect(motionFor("fall", 1, "high", true)).toBe(0);
    expect(motionFor("fall", 5, "high", false)).toBeLessThan(
      motionFor("fall", 1, "high", false),
    );
  });
  it("assigns distinct gem treatments, elemental shapes and combo titles", () => {
    expect(new Set(gemMotion.map((g) => g.tint)).size).toBe(6);
    expect(new Set(Object.values(elementMotion).map((e) => e.shape)).size).toBe(
      7,
    );
    expect(comboName(1)).toBe("");
    expect(comboName(1, true)).toBe("Guardian Power!");
    expect(new Set([2, 3, 4, 5, 7].map((n) => comboName(n))).size).toBe(5);
  });
});
