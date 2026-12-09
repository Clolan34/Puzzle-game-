import { expect, it } from "vitest";
import {
  adventureLevels,
  adventureMission,
  adventureProofs,
  levelSignature,
} from "../src/adventure-content";
import { auditAdventure } from "../scripts/certify-adventure";
import baseline from "../data/levels.json";
import { open, missionView, swap, status, type Step } from "../src/engine";

it("replays 50 authored opening puzzles with unique structures and no booster use", () => {
  const audit = auditAdventure(adventureLevels, adventureProofs);
  expect(audit).toMatchObject({
    verified: 50,
    distinctSignatures: 50,
    distinctPrimaryObjectives: 15,
    multiStage: 19,
  });
  expect(audit.movingHazards).toBeGreaterThanOrEqual(12);
  expect(audit.minimumRemaining).toBeGreaterThan(0);
  expect(adventureLevels[0]).toEqual(baseline[0]);
  expect(levelSignature({ ...adventureLevels[0], seed: 7, moves: 40 })).toBe(
    levelSignature(adventureLevels[0]),
  );
});

it("Rescue the Phoenix plays all five phases and saves its cage for the final act", () => {
  const l = adventureLevels[44],
    r = open(l);
  const mission = adventureMission(45);
  expect(mission?.title).toBe("Rescue the Phoenix");
  expect(mission?.region).toBe("Ashwing Caldera");
  expect(mission?.stageTitles).toHaveLength(5);
  const milestones = new Set([r.stage]);
  let rescueCount = 0;
  for (const [a, b] of adventureProofs[44].moves) {
    expect(status(r)).toBe("playing");
    const before = r.stage,
      steps: Step[] = [];
    expect(swap(r, a, b, steps)).toBe(true);
    const cage = missionView(r)?.markers.find((t) => t.kind === "cage");
    if (r.stage < 4) expect(cage).toMatchObject({ locked: true, hp: 2 });
    if (before < 3) expect(r.stage).toBeLessThanOrEqual(before + 1);
    rescueCount += steps.filter(
      (step) =>
        step.missionCue?.kind === "rescued" &&
        step.missionCue.cells.includes(62),
    ).length;
    milestones.add(r.stage);
  }
  expect(status(r)).toBe("won");
  expect([...milestones]).toEqual([0, 1, 2, 3, 4, 5]);
  expect(rescueCount).toBe(1);
});
