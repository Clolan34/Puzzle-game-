import {
  open,
  status,
  validMissionState,
  boost,
  hints,
  powers,
  terrains,
  type Power,
  type Level,
  type Run,
  type Step,
} from "./engine";
import levels from "../data/levels.json";
import { adventureLevels } from "./adventure-content";
import {
  validTraining,
  tacticalBonus,
  type AdventureTraining,
} from "./adventure-progress";
import { day, hash } from "./content";
import { expansionReward } from "./expansion-modes";
import {
  abilityCooldownBonus,
  noteRestoration,
  noteVictory,
  noteLoginReward,
  noteDefeat,
  validProgression,
  type Progression,
} from "./progression";
export const campaign: Level[] = [
    ...adventureLevels,
    ...(levels as Level[]).slice(50),
  ],
  key = "relic-isles-expedition-3";
export const allies = [
  { n: "Fire Dragon", skill: "Flame burst", cost: 3, cool: 7, p: "flame" },
  { n: "Crystal Phoenix", skill: "Prism flight", cost: 9, cool: 9, p: "bomb" },
  { n: "Emerald Turtle", skill: "Shell strike", cost: 0, cool: 5, p: "shell" },
  {
    n: "Thunder Eagle",
    skill: "Storm cross",
    cost: 18,
    cool: 8,
    p: "lightning",
  },
  { n: "Mystic Fox", skill: "Trail sense", cost: 0, cool: 4, p: "hint" },
] as const;
export const sites = [
  "Sunspan Bridge",
  "Whisper Falls",
  "Tideglass Temple",
  "Echo Cave",
  "Moonflower Garden",
  "Beacon Tower",
];
export const siteIcons = [
  "bridge",
  "falls",
  "temple",
  "cave",
  "garden",
  "tower",
];
export const names: Record<Power, string> = {
  hammer: "Hammer",
  shuffle: "Shuffle",
  bomb: "Color bomb",
  lightning: "Lightning",
  moves: "Extra moves",
  blast: "Treasure blast",
};
export const settings = {
  music: true,
  sound: true,
  vibration: true,
  reduced: false,
  labels: false,
  lang: "en",
};
export type Save = {
  version: 3;
  unlocked: number;
  stars: Record<string, number>;
  coins: number;
  gems: number;
  xp: number;
  lives: number;
  lifeAt: number;
  stock: Record<Power, number>;
  prefs: typeof settings & {
    quality?: "ultra" | "high" | "medium" | "low" | "battery";
    screenShake?: boolean;
    musicVolume?: number;
    effectVolume?: number;
    hapticStrength?: number;
  };
  claims: Record<string, boolean>;
  lastDay: string;
  streak: number;
  stats: { wins: number; turns: number; combo: number; best: number };
  season: string;
  seasonWins: number;
  towns: Record<string, { ranks: number[]; decor: string }>;
  spent: number;
  ally: number;
  up: number[];
  chapters: number[];
  themes: string[];
  theme: string;
  active: Run | null;
  progression?: Progression;
  adventureTraining?: AdventureTraining;
};
export const fresh = (): Save => ({
  version: 3,
  unlocked: 1,
  stars: {},
  coins: 100,
  gems: 3,
  xp: 0,
  lives: 5,
  lifeAt: Date.now(),
  stock: { hammer: 2, shuffle: 2, bomb: 1, lightning: 1, moves: 1, blast: 1 },
  prefs: { ...settings },
  claims: {},
  lastDay: "",
  streak: 0,
  stats: { wins: 0, turns: 0, combo: 0, best: 0 },
  season: day().slice(0, 7),
  seasonWins: 0,
  towns: {},
  spent: 0,
  ally: 4,
  up: [1, 1, 1, 1, 1],
  chapters: [],
  themes: ["Lagoon"],
  theme: "Lagoon",
  active: null,
});
export const sum = (s: Save) =>
  Object.values(s.stars).reduce((a, b) => a + b, 0);
const int = (x: unknown, max = 1e10, min = 0) =>
  Number.isSafeInteger(x) && Number(x) >= min && Number(x) <= max;
const object = (x: any) =>
  x !== null && typeof x === "object" && !Array.isArray(x);
export function valid(s: any): s is Save {
  try {
    if (
      !object(s) ||
      s.version !== 3 ||
      (s.progression !== undefined && !validProgression(s.progression)) ||
      (s.adventureTraining !== undefined &&
        !validTraining(s.adventureTraining)) ||
      !int(s.unlocked, 1000, 1) ||
      !int(s.lives, 5) ||
      !int(s.lifeAt, 1e14) ||
      ![s.coins, s.gems, s.xp, s.spent, s.seasonWins, s.streak].every((v) =>
        int(v),
      ) ||
      !object(s.stars) ||
      !Object.entries(s.stars).every(
        ([k, n]) => int(+k, 1000, 1) && int(n, 3, 1),
      ) ||
      s.spent > sum(s) ||
      !powers.every((k) => int(s.stock[k])) ||
      !["music", "sound", "vibration", "reduced", "labels"].every(
        (k) => typeof s.prefs[k] === "boolean",
      ) ||
      !["en", "fr"].includes(s.prefs.lang) ||
      !["musicVolume", "effectVolume", "hapticStrength"].every(
        (k) => s.prefs[k] === undefined || int(s.prefs[k], 100),
      ) ||
      (s.prefs.quality !== undefined &&
        !["ultra", "high", "medium", "low", "battery"].includes(
          s.prefs.quality,
        )) ||
      (s.prefs.screenShake !== undefined &&
        typeof s.prefs.screenShake !== "boolean") ||
      !object(s.claims) ||
      !Object.entries(s.claims).every(
        ([k, v]) => /^[\w -]{1,110}$/.test(k) && v === true,
      ) ||
      !["wins", "turns", "best", "combo"].every((k) => int(s.stats[k]))
    )
      return false;
    if (
      !int(s.ally, 4) ||
      !Array.isArray(s.up) ||
      s.up.length !== 5 ||
      !s.up.every((n: any) => int(n, 3, 1)) ||
      !Array.isArray(s.chapters) ||
      !s.chapters.every((n: any) => int(n, 19)) ||
      !object(s.towns) ||
      !Object.entries(s.towns).every(
        ([k, v]: [string, any]) =>
          int(+k, 19) &&
          Array.isArray(v.ranks) &&
          v.ranks.length === 6 &&
          v.ranks.every((n: any) => int(n, 3)) &&
          ["Fern", "Coral", "Moonstone"].includes(v.decor),
      ) ||
      !Array.isArray(s.themes) ||
      !s.themes.every((k: any) =>
        ["Lagoon", "Amethyst", "Sunset"].includes(k),
      ) ||
      !s.themes.includes(s.theme) ||
      !/^\d{4}-\d{2}$/.test(s.season) ||
      !/^$|^\d{4}-\d{2}-\d{2}$/.test(s.lastDay)
    )
      return false;
    const r = s.active;
    if (r === null) return true;
    const l = r.l,
      n = l.w * l.h;
    return (
      int(l.id, 10001000, 1) &&
      int(l.world, 19) &&
      int(l.w, 10, 4) &&
      int(l.h, 12, 4) &&
      int(l.moves, 100, 1) &&
      int(l.seed, 4294967295) &&
      (l.rules === undefined ||
        (!r.ticket &&
          l.w === l.h &&
          ["guardian-v3", "boss-rush-v3"].includes(l.rules))) &&
      Array.isArray(l.terrain) &&
      l.terrain.every(
        (v: any) => Array.isArray(v) && terrains.includes(v[0]) && int(v[1], n),
      ) &&
      Array.isArray(l.goals) &&
      l.goals.length >= 1 &&
      l.goals.length <= 6 &&
      l.goals.every(
        (g: any) =>
          Array.isArray(g) &&
          g.length >= 1 &&
          g.every(
            (x) =>
              x &&
              [
                "score",
                "collect",
                "break",
                "ice",
                "relic",
                "treasure",
                "guardian",
                "mission",
              ].includes(x.k) &&
              int(x.n, 1e7, 1) &&
              int(x.c, 5),
          ),
      ) &&
      int(r.stage, l.goals.length) &&
      Array.isArray(r.progress) &&
      r.progress.length === (l.goals[r.stage]?.length ?? 0) &&
      r.progress.every((v: any, i: number) => int(v, l.goals[r.stage][i].n)) &&
      validMissionState(l, r) &&
      r.b.length === n &&
      new Set(r.b.map((g: any) => g.id)).size === n &&
      r.b.every(
        (g: any) =>
          int(g.id) &&
          int(g.c, 5) &&
          ["", "prism", "burst", "row", "column"].includes(g.sp),
      ) &&
      r.tiles.length === n &&
      r.tiles.every(
        (c: any) => c === null || (terrains.includes(c.k) && int(c.hp, 3, 1)),
      ) &&
      [
        r.score,
        r.turn,
        r.moves,
        r.combo,
        r.cool,
        r.wave,
        r.serial,
        r.rng,
      ].every((v) => int(v)) &&
      int(r.deadline, 1e14) &&
      typeof r.extra === "boolean" &&
      typeof r.event === "string" &&
      /^[a-zA-Z0-9 -]{0,90}$/.test(r.event) &&
      typeof r.ticket === "string" &&
      r.ticket.length < 100 &&
      Array.isArray(r.log) &&
      r.log.length <= 5000 &&
      r.log.every(
        (m: any) =>
          Array.isArray(m) && m.length === 2 && m.every((i) => int(i, n - 1)),
      )
    );
  } catch {
    return false;
  }
}
export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function load(st: Store) {
  for (const k of [
    key,
    key + ".backup",
    "relic-isles-v3",
    "relic-isles-v2",
    "relic-isles-v1",
  ])
    try {
      const v = JSON.parse(st.getItem(k) || "null");
      if (valid(v)) return v;
      if (v && k !== key && k !== key + ".backup" && int(v.unlocked, 1000, 1)) {
        const s = fresh();
        s.unlocked = v.unlocked;
        for (const [id, n] of Object.entries(v.stars || {}))
          if (int(+id, 1000, 1) && int(n, 3, 1)) s.stars[id] = Number(n);
        for (const field of ["coins", "gems", "xp"] as const)
          if (int(v[field])) s[field] = v[field];
        for (const p of powers) if (int(v.stock?.[p])) s.stock[p] = v.stock[p];
        s.prefs.sound = v.settings?.sound ?? v.sound ?? true;
        return s;
      }
    } catch {}
  return fresh();
}
export function save(st: Store, s: Save) {
  try {
    const v = st.getItem(key);
    if (v)
      try {
        if (valid(JSON.parse(v))) st.setItem(key + ".backup", v);
      } catch {}
    st.setItem(key, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
export function refill(s: Save, now = Date.now()) {
  if (s.lives === 5) {
    s.lifeAt = now;
    return;
  }
  const n = Math.max(0, Math.floor((now - s.lifeAt) / 900000));
  s.lives = Math.min(5, s.lives + n);
  s.lifeAt += n * 900000;
}
export function begin(s: Save, l: Level, ev = "") {
  refill(s);
  if (s.active || (!ev && (l.id > s.unlocked || !s.lives))) return false;
  s.active = open(l, ev);
  return true;
}
export function abandon(s: Save) {
  if (s.active && status(s.active) === "lost") noteDefeat(s);
  if (s.active && !s.active.event) {
    refill(s);
    s.lives = Math.max(0, s.lives - 1);
  }
  s.active = null;
}
export function extend(s: Save) {
  const r = s.active;
  if (!r || r.extra || r.event || s.coins < 40 || status(r) !== "lost")
    return false;
  s.coins -= 40;
  r.moves = 5;
  r.extra = true;
  return true;
}
export function once(s: Save, id: string, fn: () => void) {
  if (s.claims[id]) return false;
  fn();
  s.claims[id] = true;
  return true;
}
export function finish(s: Save, now = Date.now()) {
  const r = s.active;
  if (!r || status(r) !== "won" || r.ticket) return null;
  const id = r.l.id,
    stars =
      1 +
      Number(r.moves >= r.l.moves * 0.18) +
      Number(r.moves >= r.l.moves * 0.38);
  if (r.event === "Workshop playtest") {
    s.active = null;
    return {
      coins: 0,
      gems: 0,
      chest: false,
      stars,
      score: r.score,
      id,
      event: r.event,
      wave: r.wave,
      remaining: r.moves,
      tactic: false,
      phoenix: false,
    };
  }
  let tactic = false,
    phoenix = false;
  let coins = 0,
    gems = 0,
    chest = false,
    first = false;
  if (!r.event) {
    const old = s.stars[id] ?? 0;
    first = old === 0;
    s.stars[id] = Math.max(stars, old);
    coins = (old ? 0 : 25) + 10 * Math.max(0, stars - old);
    s.unlocked = Math.max(s.unlocked, Math.min(1000, id + 1));
    if (tacticalBonus(r, s.adventureTraining))
      once(s, "trail-tactic-" + id, () => {
        tactic = true;
        coins += 5;
      });
    if (id === 45 && r.l.mission)
      once(s, "phoenix-rescue-45", () => {
        phoenix = true;
        coins += 20;
      });
    if (s.adventureTraining) {
      delete s.adventureTraining.losses[id];
      delete s.adventureTraining.active;
    }
    if (id % 10 === 0)
      once(s, "chest-" + id, () => {
        chest = true;
        gems = id % 50 === 0 ? 15 : 3;
        coins += id % 50 === 0 ? 150 : 35;
        s.stock[powers[hash(String(id)) % 6]]++;
      });
  } else {
    const prize = expansionReward(r.event);
    first = once(s, prize?.key ?? "event-" + r.event + "-" + id, () => {
      coins = prize?.coins ?? 18;
      gems = prize?.gems ?? 1;
    });
  }
  s.coins += coins;
  s.gems += gems;
  s.xp += coins;
  s.stats.wins++;
  s.stats.combo = Math.max(s.stats.combo, r.combo);
  s.stats.best = Math.max(s.stats.best, r.score);
  if (s.season !== day(now).slice(0, 7)) {
    s.season = day(now).slice(0, 7);
    s.seasonWins = 0;
  }
  s.seasonWins++;
  const beforeEngagement = s.coins;
  noteVictory(s, r, first, now);
  coins += s.coins - beforeEngagement;
  s.active = null;
  return {
    coins,
    gems,
    chest,
    stars,
    score: r.score,
    id,
    event: r.event,
    wave: r.wave,
    remaining: r.moves,
    tactic,
    phoenix,
  };
}
export function town(s: Save, w: number) {
  return s.towns[w] ?? { ranks: [0, 0, 0, 0, 0, 0], decor: "Fern" };
}
export function build(s: Save, w: number, i: number) {
  if (!int(w, 19) || !int(i, 5) || s.unlocked <= w * 50) return false;
  const t = town(s, w),
    n = t.ranks[i],
    coins = 10 + 3 * i + 15 * n;
  if (n >= 3 || sum(s) - s.spent < n + 1 || s.coins < coins) return false;
  s.spent += 1 + n;
  s.coins -= coins;
  t.ranks[i]++;
  s.towns[w] = t;
  noteRestoration(s, w);
  return true;
}
export function ally(s: Save, i: number, f?: Step[]) {
  const r = s.active,
    a = allies[s.ally];
  if (
    !r ||
    r.ticket ||
    r.l.mission?.noAssists ||
    r.cool ||
    sum(s) < a.cost ||
    status(r) !== "playing"
  )
    return false;
  const ok = a.p === "hint" ? hints(r).length > 0 : boost(r, a.p, i, f);
  if (ok)
    r.cool = Math.max(1, a.cool - s.up[s.ally] + 1 - abilityCooldownBonus(s));
  return ok;
}
export function upgrade(s: Save, i: number) {
  const n = s.up[i];
  if (!allies[i] || sum(s) < allies[i].cost || n >= 3 || s.coins < n * 40)
    return false;
  s.coins -= n * 40;
  s.up[i]++;
  return true;
}
export function buy(s: Save, k: string) {
  if (["Lagoon", "Amethyst", "Sunset"].includes(k)) {
    if (!s.themes.includes(k)) {
      if (s.gems < 6) return false;
      s.gems -= 6;
      s.themes.push(k);
    }
    s.theme = k;
    return true;
  }
  if (![...powers, "life", "pouch"].includes(k)) return false;
  const cost =
    k === "life"
      ? 25
      : k === "pouch"
        ? 60
        : ["hammer", "shuffle"].includes(k)
          ? 20
          : 35;
  if (s.coins < cost || (k === "life" && s.lives === 5)) return false;
  s.coins -= cost;
  if (k === "life") s.lives++;
  else if (k === "pouch") s.gems += 3;
  else s.stock[k as Power]++;
  return true;
}
export const medals = [
  "First landing",
  "Cascade keeper",
  "Bridge builder",
  "Island voyager",
  "Star cartographer",
];
export function eligible(s: Save, i: number) {
  return [
    s.stats.wins > 0,
    s.stats.combo >= 3,
    s.spent > 0,
    !!s.stars[50],
    sum(s) >= 100,
  ][i];
}
export function claim(s: Save, k: string, t = Date.now()) {
  if (k === "daily") {
    if (s.lastDay >= day(t)) return false;
    return once(s, "login-" + day(t), () => {
      s.streak = s.lastDay === day(t - 86400000) ? s.streak + 1 : 1;
      s.lastDay = day(t);
      s.coins += 25 + 5 * Math.min(s.streak, 7);
      s.stock.hammer++;
      noteLoginReward(s, t);
    });
  }
  if (k === "season")
    return (
      s.season === day(t).slice(0, 7) &&
      s.seasonWins >= 3 &&
      once(s, "season-" + s.season, () => {
        s.coins += 70;
        s.gems += 5;
      })
    );
  return (
    int(+k, 4) &&
    eligible(s, +k) &&
    once(s, "medal-" + k, () => {
      s.coins += 20;
      s.gems++;
    })
  );
}
