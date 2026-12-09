import { expect, it } from "vitest";
import { generate, modes, solve, weeklyChallenge } from "../src/content";
import { expansionModeNames, expansionReward } from "../src/expansion-modes";
import {
  boost,
  lines,
  missionView,
  open,
  status,
  swap,
  validMissionState,
  type Step,
} from "../src/engine";
import { finish, fresh, once, valid } from "../src/state";

it("keeps existing launcher indices and gives every new mode a replayable route", () => {
  expect(modes.slice(0, 12)).toEqual([
    "Adventure",
    "Endless",
    "Timed",
    "Treasure hunt",
    "Survival",
    "Boss battle",
    "Daily puzzle",
    "Limited moves",
    "Custom expedition",
    "Guardian trial",
    "Boss rush",
    "Zen mode",
  ]);
  expect(modes.slice(12)).toEqual(expansionModeNames);
  for (const mode of expansionModeNames) {
    for (const seed of [1, 2, 3, 4, 17, 37, 121, 9999999, 10000000]) {
      for (const difficulty of [0, 1, 2]) {
        const level = generate(seed, difficulty, mode);
        expect(generate(seed, difficulty, mode)).toEqual(level);
        const proof = solve(level)!;
        const r = open(level, mode);
        expect(lines(r)).toEqual([]);
        expect(validMissionState(level, r)).toBe(true);
        for (const [a, b] of proof.moves) {
          expect(swap(r, a, b)).toBe(true);
          expect(validMissionState(level, r)).toBe(true);
        }
        expect(status(r)).toBe("won");
      }
    }
  }
}, 10000);

it("rolls the exact same weekly board for the entire UTC week and rotates recipes on Monday", () => {
  const a = weeklyChallenge(Date.parse("2026-12-07T00:00:00.000Z"));
  const b = weeklyChallenge(Date.parse("2026-12-13T23:59:59.999Z"));
  const c = weeklyChallenge(Date.parse("2026-12-14T00:00:00.000Z"));
  const d = weeklyChallenge(Date.parse("2026-12-21T00:00:00.000Z"));
  expect(a).toEqual(b);
  expect(a.event).toBe("Weekly challenge 2026-12-07");
  expect(c.event).toBe("Weekly challenge 2026-12-14");
  expect(new Set([a, c, d].map((w) => w.level.mission?.title)).size).toBe(3);
  expect(expansionReward(a.event)).toEqual({
    key: "expedition-weekly-2026-12-07",
    coins: 45,
    gems: 3,
  });
  expect(expansionReward(c.event)?.key).not.toBe(expansionReward(a.event)?.key);
  expect(expansionReward("Weekly challenge 2026-12-08")).toBeNull();
  expect(expansionReward("Weekly challenge 2026-02-30")).toBeNull();
});

it("has an actual standard-swaps-only Legendary gauntlet with escalating mission gates", () => {
  const level = generate(37, 2, "Legendary difficulty");
  const r = open(level, "Legendary difficulty");
  const before = structuredClone(r);
  const frames: Step[] = [];
  expect(level.mission?.noAssists).toBe(true);
  expect(boost(r, "hammer", 9)).toBe(false);
  expect(boost(r, "moves", 0)).toBe(false);
  expect(boost(r, "shuffle", 0)).toBe(false);
  expect(r).toEqual(before);
  expect(level.goals).toHaveLength(3);
  expect(level.moves).toBeLessThan(
    generate(37, 0, "Legendary difficulty").moves,
  );
  expect(missionView(r)?.hazard).toBeNull();
  for (const [a, b] of solve(level)!.moves)
    expect(swap(r, a, b, frames)).toBe(true);
  expect(frames.some((f) => f.missionCue?.kind === "opened")).toBe(true);
  expect(frames.some((f) => f.effect)).toBe(true);
  expect(status(r)).toBe("won");
});

it("opens two actual dungeon chambers before the final vault reward", () => {
  const level = generate(37, 1, "Secret dungeon");
  const r = open(level, "Secret dungeon");
  const f: Step[] = [];
  const gateCount = missionView(r)!.markers.filter(
    (m) => m.kind === "gate",
  ).length;
  expect(gateCount).toBe(16);
  let previous = gateCount;
  const changes: number[] = [];
  for (const [a, b] of solve(level)!.moves) {
    expect(swap(r, a, b, f)).toBe(true);
    const locked = missionView(r)!.markers.filter(
      (m) => m.kind === "gate",
    ).length;
    if (locked !== previous) changes.push(locked);
    previous = locked;
  }
  expect(changes).toEqual([6, 0]);
  expect(f.filter((s) => s.missionCue?.kind === "opened")).toHaveLength(2);
  expect(status(r)).toBe("won");
  expect(
    new Set(
      [1, 2, 3].map(
        (seed) => generate(seed, 1, "Secret dungeon").mission?.title,
      ),
    ).size,
  ).toBe(3);
});

it("deduplicates the one-time mode rewards across retries and persisted reloads", () => {
  let s = fresh();
  for (const name of ["Legendary difficulty", "Secret dungeon"]) {
    const reward = expansionReward(name)!;
    const c = s.coins;
    expect(
      once(s, reward.key, () => {
        s.coins += reward.coins;
      }),
    ).toBe(true);
    s = JSON.parse(JSON.stringify(s));
    expect(
      once(s, reward.key, () => {
        s.coins += reward.coins;
      }),
    ).toBe(false);
    expect(s.coins).toBe(c + reward.coins);
  }
  expect(expansionReward("Workshop playtest")).toBeNull();
});

it("pays the actual offline finish() reward only on first clear and once each Monday", () => {
  let save = fresh();
  const start = Date.parse("2026-12-07T17:30:00Z");
  const finishTrip = (
    level: ReturnType<typeof generate>,
    event: string,
    expected: number,
    gems: number,
    now: number,
  ) => {
    const r = open(level, event);
    for (const [a, b] of solve(level)!.moves) expect(swap(r, a, b)).toBe(true);
    save.active = r;
    const prior = [save.coins, save.gems, save.lives];
    expect(finish(save, now)).toMatchObject({ coins: expected, gems });
    expect(save.coins).toBe(prior[0] + expected);
    expect(save.gems).toBe(prior[1] + gems);
    expect(save.lives).toBe(prior[2]);
    save = JSON.parse(JSON.stringify(save));
    expect(valid(save)).toBe(true);
  };
  for (const name of ["Legendary difficulty", "Secret dungeon"]) {
    save = fresh(); // Isolate the mode prize from the separate cross-mode win streak.
    const prize = expansionReward(name)!;
    finishTrip(generate(37, 1, name), name, prize.coins, prize.gems, start);
    finishTrip(generate(51, 1, name), name, 0, 0, start);
  }
  save = fresh();
  const first = weeklyChallenge(start),
    next = weeklyChallenge(start + 7 * 86400000);
  finishTrip(first.level, first.event, 45, 3, start);
  finishTrip(first.level, first.event, 0, 0, start);
  finishTrip(next.level, next.event, 45, 3, start + 7 * 86400000);
});
