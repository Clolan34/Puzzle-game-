import { readFileSync, writeFileSync } from "node:fs";
import {
  adventureDrafts,
  adventureLevels,
  adventureProofs,
  levelSignature,
  primaryAdventureObjective,
  type AdventureProof,
} from "../src/adventure-content";
import {
  hints,
  lines,
  open,
  smartHints,
  status,
  swap,
  validMissionState,
  type Level,
} from "../src/engine";

export function auditAdventure(levels: Level[], proofs: AdventureProof[]) {
  if (levels.length !== 50 || proofs.length !== 50)
    throw Error("Expected 50 levels and proofs");
  const signatures = new Set<string>();
  const goals = new Set<string>();
  let prior = "",
    streak = 0;
  for (const [i, l] of levels.entries()) {
    if (l.id !== i + 1 || l.world !== 0)
      throw Error("Invalid campaign identity: " + l.id);
    const signature = levelSignature(l),
      primary = primaryAdventureObjective(l);
    if (signatures.has(signature))
      throw Error("Duplicated puzzle structure: " + l.id);
    signatures.add(signature);
    goals.add(primary);
    streak = prior === primary ? streak + 1 : 1;
    prior = primary;
    if (streak > 3) throw Error("Repeated primary objective: " + l.id);
    if (
      (l.mission?.targets.length ?? 0) !==
      new Set(l.mission?.targets.map((t) => t.i) ?? []).size
    )
      throw Error("Overlapping mission cells: " + l.id);
    for (const t of l.mission?.targets ?? []) {
      if (!(t.i >= 0 && t.i < l.w * l.h) || (t.stage ?? 0) >= l.goals.length)
        throw Error("Invalid target cell or stage: " + l.id);
    }
    const r = open(l),
      proof = proofs[i],
      transitions = [0];
    if (lines(r).length || !hints(r).length || !validMissionState(l, r))
      throw Error("Invalid opening: " + l.id);
    for (const [a, b] of proof.moves) {
      if (status(r) !== "playing" || !swap(r, a, b))
        throw Error("Invalid proof swap: " + l.id + "/" + r.turn);
      if (r.stage !== transitions.at(-1)) transitions.push(r.stage);
      if (!validMissionState(l, r))
        throw Error("Invalid mission save shape: " + l.id + "/" + r.turn);
      if (status(r) === "playing" && !hints(r).length)
        throw Error("Deadlocked proof: " + l.id + "/" + r.turn);
    }
    if (
      status(r) !== "won" ||
      r.moves !== proof.remaining ||
      r.combo !== proof.combo ||
      JSON.stringify(transitions) !== JSON.stringify(proof.stages)
    )
      throw Error("Proof failed: " + l.id);
  }
  const paths = proofs.map((p) => p.moves.length);
  return {
    verified: levels.length,
    distinctSignatures: signatures.size,
    distinctPrimaryObjectives: goals.size,
    multiStage: levels.filter((l) => l.goals.length > 1).length,
    movingHazards: levels.filter((l) => l.mission?.hazard).length,
    averageWinningSwaps:
      Math.round((paths.reduce((a, b) => a + b, 0) / paths.length) * 100) / 100,
    shortestWinningPath: Math.min(...paths),
    longestWinningPath: Math.max(...paths),
    phoenixWinningSwaps: proofs[44].moves.length,
    phoenixStageTransitions: proofs[44].stages,
    minimumRemaining: Math.min(...proofs.map((p) => p.remaining)),
  };
}

function prove(l: Level, smart = false): AdventureProof | null {
  const r = open(l),
    stages = [0];
  if (lines(r).length || !hints(r).length) return null;
  while (status(r) === "playing") {
    const m = (smart ? smartHints(r) : hints(r))[0];
    if (!m || !swap(r, m.a, m.b)) return null;
    if (r.stage !== stages.at(-1)) stages.push(r.stage);
  }
  return status(r) === "won"
    ? {
        moves: r.log as [number, number][],
        remaining: r.moves,
        combo: r.combo,
        stages,
      }
    : null;
}

function certify(l: Level) {
  const favorable = (p: AdventureProof) =>
    (l.id === 1 ||
      p.moves.length >=
        (l.id === 45
          ? 15
          : l.goals.length >= 3
            ? 5
            : l.goals.length >= 2
              ? 3
              : 2)) &&
    p.remaining >= 2 &&
    p.stages.length === l.goals.length + 1;
  let preferred: { level: Level; proof: AdventureProof } | null = null;
  for (const smart of [false, true]) {
    for (let retry = 0; retry < (smart ? 42 : 120); retry++) {
      const level = {
        ...l,
        seed: (l.seed + Math.imul(retry, 2654435761)) >>> 0,
      };
      let proof: AdventureProof | null;
      try {
        proof = prove(level, smart);
      } catch {
        continue;
      }
      if (!proof) continue;
      if (favorable(proof)) return { level, proof };
      if (
        !preferred &&
        proof.remaining >= 1 &&
        (l.id !== 45 || proof.stages.length === 6)
      )
        preferred = { level, proof };
    }
  }
  if (preferred) return preferred;
  throw Error("No complete no-booster certificate for mission " + l.id);
}
if (process.argv.includes("--write")) {
  const levels: Level[] = [],
    paths: AdventureProof[] = [];
  for (const l of adventureDrafts) {
    const { level, proof } = certify(l);
    levels.push(level);
    paths.push(proof);
    console.error(
      l.id,
      level.mission?.title ?? "",
      proof.moves.length + " swaps",
      proof.remaining + " remaining",
      proof.stages.join("→"),
    );
  }
  console.log(JSON.stringify(auditAdventure(levels, paths), null, 2));
  writeFileSync(
    "data/adventure-1-50.json",
    JSON.stringify(levels, null, 2) + "\n",
  );
  writeFileSync("data/adventure-proofs.json", JSON.stringify(paths) + "\n");
} else if (process.argv[1]?.endsWith("certify-adventure.ts")) {
  if (!readFileSync("data/adventure-1-50.json", "utf8").length)
    throw Error("Missing baked campaign");
  console.log(
    JSON.stringify(auditAdventure(adventureLevels, adventureProofs), null, 2),
  );
}
