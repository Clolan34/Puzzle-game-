import {
  open,
  hints,
  swap,
  status,
  type Level,
  type Terrain,
  type Goal,
} from "./engine";
import {
  expansionDraft,
  expansionModeNames,
  isExpansionMode,
} from "./expansion-modes";
export const worlds =
  "Emerald Isle|Ember Isle|Sapphire Coast|Crystal Caverns|Golden Desert|Frozen Kingdom|Mystic Forest|Lost Temple|Thunder Mountains|Moonlight Lagoon|Dragon Valley|Ancient Atlantis|Phantom Jungle|Celestial Gardens|Ruby Fortress|Pirate Paradise|Shadow Realm|Floating Kingdom|Eternal Volcano|Legendary Relic Island".split(
    "|",
  );
export const guardians =
  "Stone Guardian|Fire Dragon|Tide Keeper|Amethyst Warden|Dune Sphinx|Ice Queen|Elder Treant|Ancient Serpent|Storm Roc|Moon Manta|Ember Drake|Coral Leviathan|Phantom Lynx|Astral Stag|Ruby Golem|Corsair Kraken|Shadow King|Cloud Griffin|Magma Titan|Relic Sovereign".split(
    "|",
  );
export const relics =
  "Tideglass Key|Cinder Bell|Pearl Sextant|Singing Geode|Amber Sundial|Winter Seed|Root Compass|Bronze Feather|Storm Needle|Moon Mirror|Scale of Dawn|Coral Crown|Lantern Seed|Star Loom|Ruby Seal|Silver Oar|Night Prism|Cloud Anchor|Ember Heart|First Light".split(
    "|",
  );
export const clues =
  "The waterfall runs upwards. Behind it someone has carved the spiral on your compass.|A bell rings beneath the ash. Its missing clapper is warm in your pocket.|The tide leaves a pearl on each step, counting down to low water.|The cave echoes every footstep except the last. Listen for the missing note.|The sundial casts two shadows. One points back toward the sea.|A green shoot is trapped inside a glacier. The ice is keeping it alive.|Roots spread across the map overnight, spelling the name of a forgotten bridge.|A feather of solid bronze lifts when the temple door exhales.|Lightning never strikes the broken tower. Something inside is afraid of the light.|The moon in the lagoon rises a heartbeat before the moon in the sky.|A dragon lines its nest with pieces of a chart. One piece is still blank.|Coral has grown around a throne built for two. Someone left in a hurry.|A lantern burns under a tree with no shadow. Its flame smells of rain.|The stars form a loom. One bright thread runs down into the garden.|The fortress gates are locked from the coastward side. They were sheltering something.|An oar taps against an empty boat. The rhythm is a message from the last navigator.|The shadow on the palace wall belongs to the island itself.|An anchor hangs from a cloud. Below it the sea has forgotten how to move.|Beneath the lava a second heart beats. Both stop when you lift the relic.|All twenty relics fit the same compass. The islands were one home, and can be again.".split(
    "|",
  );
export const modes = [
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
  ...expansionModeNames,
];
export function hash(s: string) {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
export function level(id: number, d = 1, mode = "Adventure"): Level {
  const n = ((id - 1) % 50) + 1,
    world = Math.floor((id - 1) / 50) % 20,
    seed = hash(mode + "/" + id + "/" + d),
    c = seed % 6,
    g = (k: Goal["k"], n: number, color = c): Goal => ({ k, n, c: color }),
    t =
      "crate lava ice crystal stone ice vine relic statue portal lava portal vine crystal chain crate chain statue lava relic".split(
        " ",
      )[world] as Terrain;
  let goals: Goal[][] = [[g("score", 900 + world * 50 + n * 10)]],
    moves = 18 + Math.floor(world / 3) + (1 - d) * 3;
  const covers: Partial<Record<Terrain, number>> = {};
  if (id >= 5) covers[t] = 2 + (n % 3);
  if (id === 1) {
    goals = [[g("score", 450)]];
    moves = 10;
  } else if (id === 2) goals = [[g("collect", 5, 1)]];
  else if (n === 50 || mode === "Boss battle") {
    goals = [[g("guardian", 12 + Math.floor(world / 2), world % 6)]];
    moves = 27;
  } else if ([10, 25, 40].includes(n))
    goals = [[g("score", 650)], [g("collect", 6)]];
  else if (n % 9 === 0 || mode === "Treasure hunt") {
    goals = [[g("treasure", 2)]];
    covers.crate = 4;
  } else if (n % 9 === 1) {
    goals = [[g("relic", 2)]];
    covers.relic = 4;
  } else if (n % 9 === 2) {
    goals = [[g("ice", 2)]];
    covers.ice = 4;
  } else if (n % 9 === 3) {
    goals = [[g("break", 2)]];
    covers[t] = 4;
  } else if (n % 9 === 4)
    goals = [[g("collect", 7), g("collect", 5, (c + 2) % 6)]];
  if (mode === "Treasure hunt") {
    goals = [[g("treasure", 2 + d)]];
    covers.crate = 5;
  }
  if (mode === "Boss battle") goals = [[g("guardian", 10 + 3 * d)]];
  if (
    ["Endless", "Survival", "Timed", "Limited moves", "Ranked"].includes(mode)
  ) {
    goals = [
      [g("score", mode === "Ranked" ? 2200 : 750 + d * 400 + (id % 300))],
    ];
    moves =
      mode === "Limited moves" ? 9 - d : mode === "Survival" ? 11 - d : 18;
  }
  const w = id <= 3 ? 6 : 7 + Number(id % 4 === 0);
  return {
    id,
    world,
    seed,
    w,
    h: w + Number(n % 7 === 0),
    moves,
    goals,
    terrain: Object.entries(covers) as [Terrain, number][],
    ...(id === 1
      ? {
          layout: [
            0, 1, 0, 3, 4, 5, 2, 0, 3, 5, 1, 2, 4, 2, 1, 0, 3, 4, 1, 3, 4, 2, 5,
            0, 5, 4, 2, 3, 0, 1, 3, 0, 5, 1, 2, 3,
          ],
        }
      : {}),
  };
}
export function solve(l: Level) {
  const s = open(l);
  while (status(s) === "playing") {
    const m = hints(s)[0];
    if (!m) return null;
    swap(s, m.a, m.b);
  }
  return status(s) === "won"
    ? { moves: s.log, remaining: s.moves, combo: s.combo }
    : null;
}
export function certify(l: Level) {
  for (let i = 0; i < 80; i++) {
    const proof = solve(l);
    if (proof) return { l, proof };
    l = { ...l, seed: (l.seed + 2654435761) >>> 0 };
  }
  throw Error("No verified route");
}
function validateOptions(seed: number, d: number) {
  if (
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 1e7 ||
    ![0, 1, 2].includes(d)
  )
    throw Error("Choose a seed from 1 to 10,000,000.");
}
export function guardianTrial(seed: number, d: number): Level {
  validateOptions(seed, d);
  const base = level(seed + 1000, d, "Boss battle");
  const first = base.goals[0][0].c;
  const second =
    (first + 1 + (hash("Guardian trial/weakness/" + seed) % 5)) % 6;
  const terrain: Level["terrain"] = [...base.terrain];
  if (!terrain.some(([kind]) => kind === "lava")) terrain.push(["lava", 3]);
  return certify({
    ...base,
    h: base.w,
    seed: hash("Guardian trial/" + seed + "/" + d),
    rules: "guardian-v3",
    moves: 30 - d * 3,
    goals: [
      [{ k: "guardian", n: 4 + d, c: first }],
      [
        { k: "guardian", n: 5 + d, c: second },
        { k: "score", n: 500 + d * 150, c: second },
      ],
    ],
    terrain,
  }).l;
}
export function bossRush(seed: number, d: number): Level {
  validateOptions(seed, d);
  const base = level(seed + 1000, d, "Boss battle");
  const start = hash("Boss rush/weakness/" + seed) % 6;
  return certify({
    ...base,
    h: base.w,
    rules: "boss-rush-v3",
    seed: hash("Boss rush/" + seed + "/" + d),
    moves: 36 - 3 * d,
    goals: Array.from({ length: 3 }, (_, i) => [
      { k: "guardian", n: 5 + d + i, c: (start + 2 * i) % 6 },
      ...(i === 2 ? [{ k: "score", n: 800 + d * 150, c: 0 } as Goal] : []),
    ]),
    terrain: [
      ["lava", 3],
      ["stone", 2],
      ["portal", 2],
    ],
  }).l;
}
export function zenLevel(seed: number, d: number): Level {
  validateOptions(seed, d);
  const base = level(seed + 1000, d, "Zen mode");
  return certify({
    ...base,
    seed: hash("Zen mode/" + seed + "/" + d),
    moves: 75 - 5 * d,
    w: 6,
    h: 6,
    goals: [[{ k: "score", n: 750 + 150 * d, c: 0 }]],
    terrain: [],
  }).l;
}
export function generate(seed: number, d: number, mode: string) {
  if (mode === "Guardian trial") return guardianTrial(seed, d);
  if (mode === "Boss rush") return bossRush(seed, d);
  if (mode === "Zen mode") return zenLevel(seed, d);
  validateOptions(seed, d);
  if (isExpansionMode(mode)) return certify(expansionDraft(mode, seed, d)).l;
  return certify(level(seed + 1000, d, mode)).l;
}
export const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export function week(t = Date.now()) {
  const a = new Date(t);
  a.setUTCDate(a.getUTCDate() - ((a.getUTCDay() + 6) % 7));
  return day(+a);
}
export function weeklyChallenge(now = Date.now()) {
  const period = week(now);
  const ordinal = Math.floor(
    Date.parse(period + "T00:00:00Z") / (7 * 86400000),
  );
  const seed = 1 + (((ordinal % 9999990) + 9999990) % 9999990);
  return {
    event: "Weekly challenge " + period,
    level: generate(seed, 1, "Weekly challenge"),
  };
}
