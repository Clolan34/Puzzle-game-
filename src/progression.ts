import { certify, day, hash, level, week } from "./content";
import type { Goal, Run, Terrain } from "./engine";
import type { Save } from "./state";

type Counter = { date: string; wins: number; hunts: number; cascades: number };
type RelicId = "compass" | "hourglass" | "phoenix";
type RecipeId = "hammer" | "bomb" | "shuffle";
type Action = "craft" | "relic" | "equipRelic" | "evolve" | "mission" | "pass";

export type Progression = {
  materials: number;
  relics: Record<RelicId, number>;
  equipped: RelicId | null;
  companionXP: number[];
  evolution: number[];
  treasureClears: number;
  treasureBest: number;
  clock: string;
  daily: Counter;
  weekly: Counter;
  monthly: Counter;
  dailyPlayed: string[];
};

const relics = {
  compass: {
    name: "Root Compass",
    description:
      "Grants additional fragments on the first clear of each treasure hunt.",
    costs: [10, 16, 24],
  },
  hourglass: {
    name: "Amber Sundial",
    description: "Shortens companion cooldown by its rank in unranked puzzles.",
    costs: [12, 18, 26],
  },
  phoenix: {
    name: "Phoenix Heart",
    description: "Grants additional companion XP for first clears.",
    costs: [14, 20, 28],
  },
} as const;
const recipes = {
  hammer: { name: "Hammer", description: "Strike one selected tile.", cost: 3 },
  shuffle: { name: "Shuffle", description: "Rearrange the board.", cost: 4 },
  bomb: {
    name: "Color bomb",
    description: "Clear gems of one color.",
    cost: 7,
  },
} as const;

const companionPhases = [
  ["Fire Dragon", "Ember Drake", "Inferno Sovereign", "Epic"],
  ["Crystal Phoenix", "Prism Phoenix", "Aurora Immortal", "Legendary"],
  ["Emerald Turtle", "Jade Sentinel", "Verdant Colossus", "Rare"],
  ["Thunder Eagle", "Storm Raptor", "Skybreaker", "Epic"],
  ["Mystic Fox", "Rune Fox", "Astral Kitsune", "Rare"],
] as const;
const costs = [15, 30] as const;
const own = (v: object, key: PropertyKey) =>
  Object.prototype.hasOwnProperty.call(v, key);
const isRelic = (id: string): id is RelicId => own(relics, id);
const isRecipe = (id: string): id is RecipeId => own(recipes, id);
const plain = (p: any) =>
  p !== null && typeof p === "object" && !Array.isArray(p);
const integer = (x: unknown, max = 1e10) =>
  Number.isSafeInteger(x) && Number(x) >= 0 && Number(x) <= max;
const date = (x: unknown): x is string => {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const t = Date.parse(x + "T00:00:00Z");
  return Number.isFinite(t) && day(t) === x;
};
const counter = (date: string): Counter => ({
  date,
  wins: 0,
  hunts: 0,
  cascades: 0,
});
const freshProgress = (now: number): Progression => ({
  materials: 0,
  relics: { compass: 0, hourglass: 0, phoenix: 0 },
  equipped: null,
  companionXP: [0, 0, 0, 0, 0],
  evolution: [0, 0, 0, 0, 0],
  treasureClears: 0,
  treasureBest: 0,
  clock: day(now),
  daily: counter(day(now)),
  weekly: counter(week(now)),
  monthly: counter(day(now).slice(0, 7) + "-01"),
  dailyPlayed: [],
});

export function validProgression(p: unknown): p is Progression {
  if (!plain(p)) return false;
  const x = p as Progression;
  if (
    !integer(x.materials) ||
    !integer(x.treasureClears) ||
    !integer(x.treasureBest) ||
    !date(x.clock) ||
    !plain(x.relics) ||
    Object.keys(x.relics).length !== 3 ||
    !Object.keys(relics).every((id) => integer(x.relics[id as RelicId], 3)) ||
    !(
      x.equipped === null ||
      (typeof x.equipped === "string" &&
        isRelic(x.equipped) &&
        x.relics[x.equipped] > 0)
    ) ||
    !Array.isArray(x.companionXP) ||
    x.companionXP.length !== 5 ||
    !x.companionXP.every((n) => integer(n)) ||
    !Array.isArray(x.evolution) ||
    x.evolution.length !== 5 ||
    !x.evolution.every((n) => integer(n, 2)) ||
    !Array.isArray(x.dailyPlayed) ||
    x.dailyPlayed.length > 128 ||
    !x.dailyPlayed.every(
      (k) => typeof k === "string" && /^[a-z0-9 -]{1,103}$/i.test(k),
    ) ||
    new Set(x.dailyPlayed).size !== x.dailyPlayed.length
  )
    return false;
  if (
    ![x.daily, x.weekly, x.monthly].every(
      (c) =>
        plain(c) &&
        date(c.date) &&
        c.date <= x.clock &&
        integer(c.wins) &&
        integer(c.hunts) &&
        c.hunts <= c.wins &&
        integer(c.cascades) &&
        c.cascades <= c.wins,
    )
  )
    return false;
  return (
    x.daily.date === x.clock &&
    x.weekly.date === week(Date.parse(x.clock + "T00:00:00Z")) &&
    x.monthly.date === x.clock.slice(0, 7) + "-01"
  );
}

/** Non-mutating for render paths. A backward local clock keeps the last observed UTC window. */
function effective(save: Save, now: number): Progression {
  const old = save.progression;
  if (!old) return freshProgress(now);
  const today = day(now);
  if (today <= old.clock) return old;
  const w = week(now),
    m = today.slice(0, 7) + "-01";
  return {
    ...old,
    clock: today,
    daily: counter(today),
    dailyPlayed: [],
    weekly: w > old.weekly.date ? counter(w) : old.weekly,
    monthly: m > old.monthly.date ? counter(m) : old.monthly,
  };
}

const hunt = (event: string) =>
  /^(?:Treasure hunt|Weekly hunt)(?: |$)/i.test(event);
export function noteVictory(
  save: Save,
  r: Run,
  first: boolean,
  now = Date.now(),
) {
  if (r.ticket || !r.turn) return;
  const p = (save.progression = effective(save, now));
  if (first) {
    const isHunt = hunt(r.event);
    p.materials = Math.min(
      1e10,
      p.materials +
        (isHunt
          ? 4
          : r.l.id % 50 === 0 || /guardian|boss/i.test(r.event)
            ? 3
            : 1) +
        (isHunt && p.equipped === "compass" ? p.relics.compass : 0),
    );
    const extra = p.equipped === "phoenix" ? p.relics.phoenix : 0;
    p.companionXP[save.ally] = Math.min(
      1e10,
      p.companionXP[save.ally] + 3 + extra,
    );
    if (isHunt) p.treasureClears = Math.min(1e10, p.treasureClears + 1);
  }
  if (hunt(r.event)) p.treasureBest = Math.max(p.treasureBest, r.score);
  const token = `${r.event || "campaign"}-${r.l.id}`;
  if (p.dailyPlayed.includes(token) || p.dailyPlayed.length >= 128) return;
  p.dailyPlayed.push(token);
  for (const c of [p.daily, p.weekly, p.monthly]) {
    c.wins = Math.min(1e10, c.wins + 1);
    if (hunt(r.event)) c.hunts = Math.min(c.wins, c.hunts + 1);
    if (r.combo >= 3) c.cascades = Math.min(c.wins, c.cascades + 1);
  }
}

export function noteRestoration(save: Save, world: number, now = Date.now()) {
  const key = "voyage-island-restored-" + world;
  if (
    save.claims[key] === true ||
    !save.towns[world]?.ranks.every((rank) => rank >= 1)
  )
    return;
  const p = (save.progression = effective(save, now));
  p.materials = Math.min(1e10, p.materials + 5);
  save.claims[key] = true;
}

export const abilityCooldownBonus = (s: Save, index = s.ally) =>
  (s.progression?.evolution[index] ?? 0) +
  (s.progression?.equipped === "hourglass"
    ? s.progression.relics.hourglass
    : 0);

function seasonTitle(clock: string) {
  const m = Number(clock.slice(5, 7));
  return (
    (
      {
        1: "New Year's Expedition",
        3: "Ghana Independence Voyage",
        4: "Spring Treasure Hunt",
        7: "Summer Island Festival",
        10: "Lantern Isles",
        12: "Festival of First Light",
      } as Record<number, string>
    )[m] ?? "Island Expedition"
  );
}

const seasonalMaps: Record<
  number,
  {
    world: number;
    terrain: Terrain;
    objective: Goal["k"];
    description: string;
  }
> = {
  1: {
    world: 0,
    terrain: "crate",
    objective: "treasure",
    description: "Open three buried supply crates on the Emerald Isle.",
  },
  3: {
    world: 4,
    terrain: "relic",
    objective: "relic",
    description: "Recover two heritage relics from the Golden Desert.",
  },
  4: {
    world: 6,
    terrain: "vine",
    objective: "break",
    description: "Clear three living barriers in the Mystic Forest.",
  },
  7: {
    world: 2,
    terrain: "crate",
    objective: "treasure",
    description: "Open three sunken festival crates on Sapphire Coast.",
  },
  10: {
    world: 12,
    terrain: "relic",
    objective: "relic",
    description: "Free two fallen lanterns from the Phantom Jungle.",
  },
  12: {
    world: 5,
    terrain: "ice",
    objective: "ice",
    description: "Thaw three frozen lights in the Frozen Kingdom.",
  },
};
const seasonalConfig = (clock: string) => {
  const key = clock.slice(0, 7),
    map = seasonalMaps[Number(clock.slice(5, 7))] ?? {
      world: 8,
      terrain: "stone" as const,
      objective: "break" as const,
      description: "Break three storm barriers in Thunder Mountains.",
    };
  const id = 1001 + (hash(key + "/season") % 90000),
    event = "Season expedition " + key;
  return {
    ...map,
    id,
    event,
    key,
    description: map.description + " Then score 1,200 more points.",
  };
};

export function seasonalExpedition(save: Save, now = Date.now()) {
  const clock = effective(save, now).clock;
  const map = seasonalConfig(clock);
  const base = level(map.id, 1, "Season expedition");
  const l = certify({
    ...base,
    id: map.id,
    world: map.world,
    seed: hash(map.key + "/islands"),
    moves: 24,
    terrain: [[map.terrain, 6]],
    goals: [
      [{ k: map.objective, c: 0, n: map.objective === "relic" ? 2 : 3 }],
      [{ k: "score", c: 0, n: 1200 }],
    ],
  }).l;
  return {
    level: l,
    event: map.event,
    title: seasonTitle(clock),
    description: map.description,
  };
}

const tasks = [
  {
    id: "daily-wins",
    window: "daily",
    field: "wins",
    name: "Daily voyage: win two different puzzles",
    target: 2,
    materials: 2,
    coins: 20,
  },
  {
    id: "daily-hunt",
    window: "daily",
    field: "hunts",
    name: "Daily discovery: win a treasure hunt",
    target: 1,
    materials: 2,
    coins: 15,
  },
  {
    id: "daily-cascade",
    window: "daily",
    field: "cascades",
    name: "Daily cascade: win with a three-chain combo",
    target: 1,
    materials: 1,
    coins: 15,
  },
  {
    id: "weekly-wins",
    window: "weekly",
    field: "wins",
    name: "Weekly voyage: win ten puzzles",
    target: 10,
    materials: 5,
    coins: 60,
  },
  {
    id: "weekly-hunts",
    window: "weekly",
    field: "hunts",
    name: "Weekly explorer: win three treasure hunts",
    target: 3,
    materials: 4,
    coins: 40,
  },
  {
    id: "pass-4",
    window: "monthly",
    field: "wins",
    name: "Free pass: Scout",
    target: 4,
    materials: 3,
    coins: 35,
  },
  {
    id: "pass-10",
    window: "monthly",
    field: "wins",
    name: "Free pass: Navigator",
    target: 10,
    materials: 6,
    coins: 75,
  },
  {
    id: "pass-18",
    window: "monthly",
    field: "wins",
    name: "Free pass: Pathfinder",
    target: 18,
    materials: 10,
    coins: 125,
  },
] as const;
const claimKey = (id: string, c: Counter) => `voyage-${id}-${c.date}`;

export function progressView(save: Save, now = Date.now()) {
  const p = effective(save, now);
  const seasonMap = seasonalConfig(p.clock);
  const withProgress = (t: (typeof tasks)[number]) => {
    const c = p[t.window],
      progress = Math.min(c[t.field], t.target);
    const claimed = save.claims[claimKey(t.id, c)] === true;
    return {
      id: t.id,
      name: t.name,
      progress,
      target: t.target,
      claimed,
      ready: !claimed && progress >= t.target,
      reward: `${t.materials} fragments + ${t.coins} coins`,
    };
  };
  return {
    materials: p.materials,
    relics: (Object.keys(relics) as RelicId[]).map((id) => ({
      id,
      name: relics[id].name,
      description: relics[id].description,
      level: p.relics[id],
      cost: relics[id].costs[p.relics[id]] ?? 0,
      equipped: p.equipped === id,
    })),
    companions: companionPhases.map((a, id) => {
      const level = p.evolution[id],
        xp = p.companionXP[id],
        cost = costs[level] ?? 0;
      return {
        id,
        level,
        xp,
        cost,
        title: a[level],
        rarity: a[3],
        ready: !!cost && save.up[id] === 3 && xp >= cost,
      };
    }),
    recipes: (Object.keys(recipes) as RecipeId[]).map((id) => ({
      id,
      ...recipes[id],
    })),
    missions: tasks.filter((t) => t.window !== "monthly").map(withProgress),
    pass: tasks.filter((t) => t.window === "monthly").map(withProgress),
    season: seasonTitle(p.clock),
    seasonChallenge: seasonMap.description,
    seasonChallengeCleared:
      save.claims["event-" + seasonMap.event + "-" + seasonMap.id] === true,
    treasureRank:
      p.treasureClears >= 12
        ? "Relic Keeper"
        : p.treasureClears >= 5
          ? "Pathfinder"
          : p.treasureClears >= 2
            ? "Trail Seeker"
            : "Scout",
    treasureClears: p.treasureClears,
    treasureBest: p.treasureBest,
    restored: Object.values(save.towns).filter((t) =>
      t.ranks.every((rank) => rank >= 1),
    ).length,
    chaptersRead: new Set(save.chapters).size,
  };
}

export function progressAction(
  save: Save,
  action: Action,
  id: string | number,
  now = Date.now(),
): boolean {
  // Changing powers or equipment during an expedition would change deterministic replay.
  if (save.active) return false;
  const p = effective(save, now),
    k = String(id);
  if (action === "craft" && isRecipe(k)) {
    const cost = recipes[k].cost;
    if (p.materials < cost) return false;
    p.materials -= cost;
    save.stock[k]++;
  } else if (action === "relic" && isRelic(k)) {
    const cost = relics[k].costs[p.relics[k]];
    if (!cost || p.materials < cost) return false;
    p.materials -= cost;
    p.relics[k]++;
  } else if (action === "equipRelic" && isRelic(k) && p.relics[k] > 0) {
    p.equipped = p.equipped === k ? null : k;
  } else if (action === "evolve" && /^[0-4]$/.test(k)) {
    const i = Number(k),
      cost = costs[p.evolution[i]];
    if (!cost || save.up[i] !== 3 || p.companionXP[i] < cost) return false;
    p.companionXP[i] -= cost;
    p.evolution[i]++;
  } else if (action === "mission" || action === "pass") {
    const task = tasks.find(
      (t) => t.id === k && (action === "pass") === (t.window === "monthly"),
    );
    if (!task) return false;
    const c = p[task.window],
      key = claimKey(k, c);
    if (c[task.field] < task.target || save.claims[key] === true) return false;
    save.claims[key] = true;
    p.materials = Math.min(1e10, p.materials + task.materials);
    save.coins = Math.min(1e10, save.coins + task.coins);
  } else return false;
  save.progression = p;
  return true;
}
