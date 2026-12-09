import type {
  Goal,
  Level,
  Mission,
  MissionKind,
  MissionTarget,
} from "./engine";

export const expansionModeNames = [
  "Weekly challenge",
  "Legendary difficulty",
  "Secret dungeon",
] as const;
export type ExpansionMode = (typeof expansionModeNames)[number];
export const isExpansionMode = (name: string): name is ExpansionMode =>
  expansionModeNames.includes(name as ExpansionMode);
export const expansionModeDetails: Record<
  ExpansionMode,
  { description: string; icon: string }
> = {
  "Weekly challenge": {
    description:
      "One shared UTC-week board; objectives rotate Monday. First weekly clear: 45 coins and 3 gems.",
    icon: "star",
  },
  "Legendary difficulty": {
    description:
      "Three tactical stages on a tight move budget. Elemental casts and hints work, boosters and companions are disabled.",
    icon: "blast",
  },
  "Secret dungeon": {
    description:
      "Light runes, break sealed wards, and open a hidden vault across three gated chambers.",
    icon: "cave",
  },
};
export function expansionReward(
  event: string,
): { key: string; coins: number; gems: number } | null {
  if (event === "Legendary difficulty")
    return { key: "expedition-legendary-first", coins: 120, gems: 8 };
  if (event === "Secret dungeon")
    return { key: "expedition-dungeon-first", coins: 85, gems: 5 };
  const match = /^Weekly challenge (\d{4}-\d{2}-\d{2})$/.exec(event);
  if (!match) return null;
  const [, period] = match;
  const d = new Date(period + "T00:00:00Z");
  if (
    !Number.isFinite(+d) ||
    d.getUTCDay() !== 1 ||
    d.toISOString().slice(0, 10) !== period
  )
    return null;
  return { key: "expedition-weekly-" + period, coins: 45, gems: 3 };
}
const mission = (target: MissionKind, n = 1, c = 0): Goal => ({
  k: "mission",
  target,
  n,
  c,
});
const color = (c: number, n: number): Goal => ({ k: "collect", n, c });
const tile = (
  i: number,
  kind: MissionKind,
  hp = 1,
  stage?: number,
  color?: number,
): MissionTarget => ({ i, kind, hp, stage, color });
const modeHash = (value: string) => {
  let h = 2166136261;
  for (const c of value) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
function stamped(
  name: ExpansionMode,
  seed: number,
  d: number,
  level: Omit<Level, "id" | "seed" | "world">,
  world?: number,
): Level {
  return {
    id: 1000 + seed,
    world: world ?? seed % 20,
    seed: modeHash(name + "/" + seed + "/" + d),
    ...level,
  };
}

function legendary(seed: number, d: number): Level {
  const weakness = (seed % 3) * 2;
  const flip =
    seed % 2 === 0
      ? (i: number) => Math.floor(i / 8) * 8 + 7 - (i % 8)
      : (i: number) => i;
  const targets = [
    tile(9, "plate"),
    tile(19, "plate"),
    ...[28, 29, 36].map((i) => tile(i, "gate", 1, 1)),
    tile(39, "crystal", 2, 1),
    tile(43, "crystal", 2, 1),
    tile(51, "ward", 2, 2),
    tile(61, "ward", 1, 2),
  ].map((t) => ({ ...t, i: flip(t.i) }));
  const title = [
    "Celestial Trial",
    "Stormglass Crucible",
    "Night Prism Gauntlet",
  ][seed % 3];
  return stamped("Legendary difficulty", seed, d, {
    w: 8,
    h: 8,
    moves: 23 - 2 * d,
    terrain: [
      ["stone", 2],
      ["ice", 2],
    ],
    goals: [
      [mission("plate", 2)],
      [mission("crystal", 2)],
      [mission("ward", 2), { k: "guardian", n: 4 + d, c: weakness }],
    ],
    mission: {
      title,
      hint: "No boosters or companion abilities. Trigger both marked gems directly; a conveyor shifts after the first stage. Hints are available.",
      targets,
      hazard: { kind: "conveyor", row: 4, every: 4, stage: 1 },
      elemental: true,
      noAssists: true,
    },
  });
}

function dungeon(seed: number, d: number): Level {
  const routes = [
    { title: "Sunken Archive", kind: "ward", color: 1 },
    { title: "Moonroot Labyrinth", kind: "crystal", color: 4 },
    { title: "Cinder Crypt", kind: "chain", color: 0 },
  ] as const;
  const route = routes[seed % 3],
    mirror = seed % 2 === 0,
    w = 8;
  const col = (i: number) =>
    mirror ? Math.floor(i / w) * w + w - 1 - (i % w) : i;
  const targets = [
    tile(9, "plate"),
    tile(26, "plate"),
    ...[13, 14, 21, 22, 29, 30, 37, 38, 45, 46].map((i) =>
      tile(i, "gate", 1, 1),
    ),
    tile(23, route.kind, 1 + d, 1),
    tile(28, route.kind, 2, 1),
    ...[52, 53, 54, 60, 61, 62].map((i) => tile(i, "gate", 1, 2)),
    tile(63, "vault", 2, 2),
  ].map((t) => ({ ...t, i: col(t.i) }));
  return stamped("Secret dungeon", seed, d, {
    w,
    h: 8,
    moves: 31 - d,
    terrain: [],
    goals: [
      [mission("plate", 2)],
      [mission(route.kind, 2)],
      [mission("vault"), color(route.color, 4 + d)],
    ],
    mission: {
      title: route.title,
      hint: "The bright floor runes open the first chamber. Unlocked chambers become playable. Finish the inner seals to gain access to the vault.",
      targets,
      hazard: { kind: "conveyor", row: 3, every: 4, stage: 1 },
    },
  });
}

function weekly(seed: number, d: number): Level {
  const recipes: Array<{ mission: Mission; goals: Goal[][] }> = [
    {
      mission: {
        title: "Tideworks",
        hint: "Feed each fountain with adjacent Water matches. Read the conveyor warning before playing the next swap.",
        targets: [
          tile(10, "fountain", 1, 0, 1),
          tile(24, "fountain", 1, 0, 1),
          tile(41, "bridge", 2, 1),
        ],
        hazard: { kind: "conveyor", every: 4, row: 3 },
      },
      goals: [
        [mission("fountain", 2, 1)],
        [mission("bridge"), color(1, 5 + d)],
      ],
    },
    {
      mission: {
        title: "Firebreak",
        hint: "Blue Water matches near the embers cool each fire. Break the ward once the fires have gone out.",
        targets: [
          tile(10, "fire"),
          tile(25, "fire"),
          tile(38, "fire"),
          tile(33, "ward", 3, 1),
        ],
        hazard: { kind: "embers", every: 4 },
      },
      goals: [[mission("fire", 3, 1)], [mission("ward")]],
    },
    {
      mission: {
        title: "Miners' Rescue",
        hint: "Strike alongside the cages. A conveyor nudges the rescue lane every third turn.",
        targets: [
          tile(12, "cage", 2),
          tile(30, "cage", 2),
          tile(44, "chain", 2, 1),
        ],
        hazard: { kind: "conveyor", every: 3, row: 3 },
      },
      goals: [[mission("cage", 2)], [mission("chain"), color(2, 4 + d)]],
    },
  ];
  return stamped("Weekly challenge", seed, d, {
    w: 7,
    h: 7,
    moves: 25 - d,
    terrain: [],
    ...recipes[seed % recipes.length],
  });
}

export function expansionDraft(
  name: ExpansionMode,
  seed: number,
  d: number,
): Level {
  if (name === "Legendary difficulty") return legendary(seed, d);
  if (name === "Secret dungeon") return dungeon(seed, d);
  return weekly(seed, d);
}
