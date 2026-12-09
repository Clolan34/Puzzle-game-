import { certify, day, hash, level, week } from "./content";
import { status, type Goal, type Run, type Terrain } from "./engine";
import type { Save } from "./state";

type Counter = { date: string; wins: number; hunts: number; cascades: number };
type RelicId = "compass" | "hourglass" | "phoenix";
type RecipeId = "hammer" | "bomb" | "shuffle";
type Action =
  | "craft"
  | "relic"
  | "equipRelic"
  | "evolve"
  | "mission"
  | "pass"
  | "feed"
  | "train"
  | "habitat"
  | "buyAccessory"
  | "equipAccessory";
type AccessoryId = "lantern" | "crest" | "ribbon";
type Care = {
  fed: string[];
  trained: string[];
  training: { id: number; date: string } | null;
  owned: AccessoryId[][];
  outfit: (AccessoryId | null)[];
  habitats: number[];
};
type LoginTrack = { lastDay: string; position: number };
type WinningStreak = { current: number; best: number };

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
  care?: Care;
  login?: LoginTrack;
  winChain?: WinningStreak;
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
const accessories = {
  lantern: { label: "Moon Lantern", cost: 5, symbol: "☾" },
  crest: { label: "Navigator Crest", cost: 8, symbol: "✦" },
  ribbon: { label: "Sunweave Ribbon", cost: 11, symbol: "❁" },
} as const;
const feedCost = 2,
  feedXP = 6,
  trainingXP = 8;
const habitatCosts = [6, 11, 18] as const;
const companionRequirements = [3, 9, 0, 18, 0] as const;
const loginTiers = [
  { fragments: 1, tool: null },
  { fragments: 1, tool: null },
  { fragments: 2, tool: "shuffle" },
  { fragments: 2, tool: null },
  { fragments: 3, tool: "hammer" },
  { fragments: 3, tool: null },
  { fragments: 5, tool: "bomb" },
] as const;
const streakTiers = [
  { target: 3, coins: 15, tool: null },
  { target: 5, coins: 25, tool: "hammer" },
  { target: 8, coins: 40, tool: "shuffle" },
  { target: 12, coins: 65, tool: "bomb" },
] as const;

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
const isAccessory = (id: unknown): id is AccessoryId =>
  typeof id === "string" && own(accessories, id);
const careDefaults = (): Care => ({
  fed: ["", "", "", "", ""],
  trained: ["", "", "", "", ""],
  training: null,
  owned: [[], [], [], [], []],
  outfit: [null, null, null, null, null],
  habitats: [0, 0, 0, 0, 0],
});
function validCare(value: unknown, clock: string): value is Care {
  if (!plain(value)) return false;
  const c = value as Care;
  const fixed = (v: unknown): v is unknown[] =>
    Array.isArray(v) && v.length === 5;
  const stamp = (d: unknown) => d === "" || (date(d) && d <= clock);
  return (
    fixed(c.fed) &&
    c.fed.every(stamp) &&
    fixed(c.trained) &&
    c.trained.every(stamp) &&
    fixed(c.owned) &&
    c.owned.every(
      (v) =>
        Array.isArray(v) &&
        v.every(isAccessory) &&
        new Set(v).size === v.length,
    ) &&
    fixed(c.outfit) &&
    c.outfit.every(
      (v, i) => v === null || (isAccessory(v) && c.owned[i].includes(v)),
    ) &&
    fixed(c.habitats) &&
    c.habitats.every((n) => integer(n, 3)) &&
    (c.training === null ||
      (plain(c.training) &&
        integer(c.training.id, 4) &&
        date(c.training.date) &&
        c.training.date <= clock))
  );
}
function careUnlocked(save: Save, id: number) {
  return (
    Object.values(save.stars).reduce((a, b) => a + b, 0) >=
    companionRequirements[id]
  );
}
function habitatOpen(save: Save) {
  return Object.values(save.towns).some((t) =>
    t.ranks.every((rank) => rank >= 1),
  );
}
const grantXP = (p: Progression, id: number, n: number) => {
  p.companionXP[id] = Math.min(1e10, p.companionXP[id] + n);
};
const addFragments = (p: Progression, n: number) => {
  p.materials = Math.min(1e10, p.materials + n);
};
const streakKey = (target: number) => "voyage-win-streak-" + target;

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
    (x.care !== undefined && !validCare(x.care, x.clock)) ||
    (x.login !== undefined &&
      (!plain(x.login) ||
        !date(x.login.lastDay) ||
        x.login.lastDay > x.clock ||
        !integer(x.login.position, 7) ||
        x.login.position === 0)) ||
    (x.winChain !== undefined &&
      (!plain(x.winChain) ||
        !integer(x.winChain.current) ||
        !integer(x.winChain.best) ||
        x.winChain.current > x.winChain.best)) ||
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

/** Called inside the successful base daily-supply claim. Repeated calls never duplicate. */
export function noteLoginReward(save: Save, now = Date.now()) {
  const today = day(now),
    p = effective(save, now);
  if (
    save.lastDay !== today ||
    p.clock !== today ||
    (p.login && p.login.lastDay >= today)
  )
    return null;
  const prior = p.login;
  const index = prior?.lastDay === day(now - 86400000) ? prior.position % 7 : 0;
  p.login = { lastDay: today, position: index + 1 };
  save.progression = p;
  const reward = loginTiers[index];
  addFragments(p, reward.fragments);
  if (reward.tool)
    save.stock[reward.tool] = Math.min(1e10, save.stock[reward.tool] + 1);
  return { day: index + 1, ...reward };
}

/** Abandon sends a run here while active, only settled failures affect the streak. */
export function noteDefeat(save: Save, r = save.active) {
  if (
    !r ||
    r.ticket ||
    r.event === "Workshop playtest" ||
    status(r) !== "lost" ||
    !save.progression?.winChain
  )
    return false;
  save.progression.winChain.current = 0;
  return true;
}
function recordWinStreak(save: Save, p: Progression) {
  const chain = (p.winChain ??= { current: 0, best: 0 });
  chain.current = Math.min(1e10, chain.current + 1);
  chain.best = Math.max(chain.best, chain.current);
  for (const reward of streakTiers) {
    const k = streakKey(reward.target);
    if (chain.current < reward.target || save.claims[k] === true) continue;
    save.claims[k] = true;
    save.coins = Math.min(1e10, save.coins + reward.coins);
    if (reward.tool)
      save.stock[reward.tool] = Math.min(1e10, save.stock[reward.tool] + 1);
  }
}

const hunt = (event: string) =>
  /^(?:Treasure hunt|Weekly hunt)(?: |$)/i.test(event);
export function noteVictory(
  save: Save,
  r: Run,
  first: boolean,
  now = Date.now(),
) {
  if (r.ticket || !r.turn || r.event === "Workshop playtest") return;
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
    grantXP(p, save.ally, 3 + extra + (p.care?.habitats[save.ally] ?? 0));
    recordWinStreak(save, p);
    const assignment = p.care?.training;
    if (
      p.care &&
      assignment?.date === p.clock &&
      day(now) === p.clock &&
      assignment.id === save.ally &&
      r.combo >= 2
    ) {
      grantXP(p, assignment.id, trainingXP);
      p.care.trained[assignment.id] = p.clock;
      p.care.training = null;
    }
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
  const today = day(now),
    canUseClock = today === p.clock;
  const priorLogin = p.login;
  const gotToday = priorLogin?.lastDay === today;
  const continuing = gotToday || priorLogin?.lastDay === day(now - 86400000);
  const shownProgress = continuing ? (priorLogin?.position ?? 0) : 0;
  const loginDay = gotToday ? shownProgress : (shownProgress % 7) + 1;
  const care = p.care ?? careDefaults();
  const taskPending = care.training?.date === p.clock ? care.training : null;
  const hasHabitat = habitatOpen(save);
  const anyTrainedToday = care.trained.includes(p.clock);
  return {
    materials: p.materials,
    loginDay,
    loginTrack: loginTiers.map((reward, i) => ({
      day: i + 1,
      reward: `${reward.fragments} ${reward.fragments === 1 ? "fragment" : "fragments"}${reward.tool ? " + " + reward.tool : ""}`,
      claimed: i < shownProgress && (gotToday || shownProgress < 7),
      current: i + 1 === loginDay,
    })),
    winningStreak: {
      current: p.winChain?.current ?? 0,
      best: p.winChain?.best ?? 0,
      milestones: streakTiers.map((item) => ({
        target: item.target,
        reward: `${item.coins} coins${item.tool ? " + " + item.tool : ""}`,
        claimed: save.claims[streakKey(item.target)] === true,
      })),
    },
    care: companionPhases.map((_, id) => {
      const unlocked = careUnlocked(save, id),
        fed = care.fed[id] === p.clock;
      const trained = care.trained[id] === p.clock,
        active = taskPending?.id === id;
      const rank = care.habitats[id],
        cost = habitatCosts[rank] ?? 0;
      return {
        id,
        unlocked,
        foodCost: feedCost,
        feedXP,
        fed,
        canFeed: unlocked && canUseClock && !fed && p.materials >= feedCost,
        canTrain:
          unlocked &&
          canUseClock &&
          save.ally === id &&
          !taskPending &&
          !anyTrainedToday,
        training: !unlocked
          ? ("locked" as const)
          : trained
            ? ("completed" as const)
            : active
              ? ("active" as const)
              : ("available" as const),
        trainingGoal: `Equip this companion and finish a new puzzle with a 2× cascade today to earn ${trainingXP} XP. One trail drill per day.`,
        accessories: (Object.keys(accessories) as AccessoryId[]).map((k) => ({
          id: k,
          ...accessories[k],
          owned: care.owned[id].includes(k),
          equipped: care.outfit[id] === k,
        })),
        outfit: care.outfit[id],
        habitat: {
          rank,
          cost,
          ready: unlocked && hasHabitat && cost > 0 && p.materials >= cost,
          description: hasHabitat
            ? `Earn +${rank} companion XP on first clears.`
            : "Restore all six landmarks on one island to open habitats.",
        },
      };
    }),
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
  } else if (
    ["feed", "train", "habitat", "buyAccessory", "equipAccessory"].includes(
      action,
    )
  ) {
    const c = p.care ?? careDefaults();
    const match = /^([0-4])(?:-([a-z]+))?$/.exec(k);
    if (!match) return false;
    const i = Number(match[1]),
      chosen = match[2];
    if (!careUnlocked(save, i)) return false;
    if (action === "feed" && !chosen) {
      if (
        day(now) !== p.clock ||
        c.fed[i] === p.clock ||
        p.materials < feedCost
      )
        return false;
      p.materials -= feedCost;
      c.fed[i] = p.clock;
      grantXP(p, i, feedXP);
    } else if (action === "train" && !chosen) {
      if (
        day(now) !== p.clock ||
        i !== save.ally ||
        c.training?.date === p.clock ||
        c.trained.includes(p.clock)
      )
        return false;
      c.training = { id: i, date: p.clock };
    } else if (action === "habitat" && !chosen) {
      const cost = habitatCosts[c.habitats[i]];
      if (!cost || !habitatOpen(save) || p.materials < cost) return false;
      p.materials -= cost;
      c.habitats[i]++;
    } else if (action === "buyAccessory" && isAccessory(chosen)) {
      const cost = accessories[chosen].cost;
      if (c.owned[i].includes(chosen) || p.materials < cost) return false;
      p.materials -= cost;
      c.owned[i].push(chosen);
      c.outfit[i] = chosen;
    } else if (
      action === "equipAccessory" &&
      isAccessory(chosen) &&
      c.owned[i].includes(chosen)
    ) {
      c.outfit[i] = c.outfit[i] === chosen ? null : chosen;
    } else return false;
    p.care = c;
  } else return false;
  save.progression = p;
  return true;
}
