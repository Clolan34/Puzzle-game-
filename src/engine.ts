export const powers = [
  "hammer",
  "shuffle",
  "bomb",
  "lightning",
  "moves",
  "blast",
] as const;
export const terrains = [
  "crate",
  "stone",
  "ice",
  "chain",
  "relic",
  "vine",
  "statue",
  "lava",
  "portal",
  "crystal",
] as const;
export type Power = (typeof powers)[number];
export type Terrain = (typeof terrains)[number];
export type Special = "" | "row" | "column" | "burst" | "prism";
export type Gem = { id: number; c: number; sp: Special };
export type Cover = { k: Terrain; hp: number } | null;
export const missionKinds = [
  "cage",
  "tower",
  "fire",
  "ward",
  "chain",
  "plate",
  "gate",
  "vault",
  "crystal",
  "bridge",
  "fountain",
] as const;
export type MissionKind = (typeof missionKinds)[number];
export type MissionTarget = {
  i: number;
  kind: MissionKind;
  hp: number;
  color?: number;
  stage?: number;
};
export type Mission = {
  title: string;
  hint?: string;
  targets: MissionTarget[];
  hazard?: {
    kind: "conveyor" | "embers";
    every: number;
    row?: number;
    stage?: number;
  };
  elemental?: boolean;
  noAssists?: boolean;
};
export type MissionMarker = {
  i: number;
  kind: MissionKind;
  hp: number;
  max: number;
  locked: boolean;
  description: string;
};
export type MissionCue = {
  kind: "opened" | "lit" | "rescued" | "completed" | "conveyor" | "embers";
  cells: number[];
};
export type Goal = {
  k:
    | "score"
    | "collect"
    | "break"
    | "relic"
    | "ice"
    | "treasure"
    | "guardian"
    | "mission";
  n: number;
  c: number;
  target?: MissionKind;
};
export type Level = {
  id: number;
  world: number;
  seed: number;
  w: number;
  h: number;
  moves: number;
  goals: Goal[][];
  terrain: [Terrain, number][];
  layout?: number[];
  tileLayout?: (Terrain | null)[];
  rules?: "guardian-v3" | "boss-rush-v3";
  mission?: Mission;
};
export type Run = {
  l: Level;
  b: Gem[];
  tiles: Cover[];
  rng: number;
  serial: number;
  moves: number;
  turn: number;
  score: number;
  stage: number;
  progress: number[];
  combo: number;
  event: string;
  cool: number;
  deadline: number;
  wave: number;
  extra: boolean;
  ticket: string;
  log: number[][];
  mission?: { hp: number[] };
};
export type Step = {
  phase: "swap" | "clear" | "fall" | "shuffle";
  b: Gem[];
  tiles: Cover[];
  cells: number[];
  combo: number;
  effect?: ElementName;
  hazard?: "lava" | "rotation";
  mission?: MissionMarker[];
  missionCue?: MissionCue;
};
export const elements = [
  {
    name: "Fire",
    color: "#ff587d",
    description: "Burns one extra layer from nearby obstacles.",
  },
  {
    name: "Water",
    color: "#55caff",
    description: "Sweeps the row of the gem you moved.",
  },
  {
    name: "Lightning",
    color: "#ffd25e",
    description:
      "Strikes up to three covered tiles, or distant gems if the board is clear.",
  },
  {
    name: "Earth",
    color: "#7be25d",
    description: "Cracks nearby stone, crystal, chain and statue armor.",
  },
  {
    name: "Shadow",
    color: "#bb8cff",
    description: "Dissolves the strongest nearby obstacle.",
  },
  {
    name: "Ice",
    color: "#ff9a55",
    description:
      "Shatters nearby ice and freezes the guardian’s hazard this turn.",
  },
] as const;
export type ElementName = (typeof elements)[number]["name"];
const v3 = (s: Run) =>
  (s.l.rules === "guardian-v3" || s.l.rules === "boss-rush-v3") && !s.ticket;
const missionOn = (s: Run) => !s.ticket && !!s.l.mission && !!s.mission;
const missionActive = (s: Run, m: MissionTarget) =>
  s.stage >= (m.stage ?? (m.kind === "gate" ? 1 : 0));
const gateAt = (s: Run, i: number) =>
  missionOn(s) &&
  s.l.mission!.targets.some(
    (m, j) => m.kind === "gate" && m.i === i && s.mission!.hp[j] > 0,
  );
export const missionDescriptions: Record<MissionKind, string> = {
  cage: "Cage · match next to it to free the creature",
  tower: "Tower · hit it with nearby matches",
  fire: "Fire · match blue Water gems here or alongside it",
  ward: "Ward · break its shield with nearby matches",
  chain: "Chains · smash them with nearby matches",
  plate: "Rune plate · match directly on the marked cell",
  gate: "Sealed gate · opens when the required stage begins",
  vault: "Hidden vault · strike it with nearby matches",
  crystal: "Cursed crystal · crack it with nearby matches",
  bridge: "Bridge · nearby matches repair its structure",
  fountain: "Fountain · use the marked gem color nearby to refill it",
};
function missionMarkers(s: Run): MissionMarker[] {
  if (!missionOn(s)) return [];
  return s.l.mission!.targets.flatMap((m, j) => {
    const hp = s.mission!.hp[j];
    if (hp <= 0) return [];
    const color =
      m.color === undefined
        ? ""
        : ([
            " · pink",
            " · blue",
            " · yellow",
            " · green",
            " · purple",
            " · orange",
          ][m.color] ?? "");
    return [
      {
        i: m.i,
        kind: m.kind,
        hp,
        max: m.hp,
        locked: m.kind === "gate" || !missionActive(s, m),
        description: missionDescriptions[m.kind] + color,
      },
    ];
  });
}
export function missionView(s: Run) {
  if (!missionOn(s)) return null;
  const m = s.l.mission!,
    current =
      m.hazard &&
      s.stage >= (m.hazard.stage ?? 0) &&
      (m.hazard.kind !== "embers" ||
        s.mission!.hp.some((hp, i) => hp > 0 && m.targets[i].kind === "fire"))
        ? m.hazard
        : null;
  return {
    title: m.title,
    hint: m.hint,
    stage: s.stage + 1,
    total: s.l.goals.length,
    markers: missionMarkers(s),
    hazard: current
      ? {
          kind: current.kind,
          label:
            current.kind === "conveyor" ? "Conveyor shift" : "Dragon embers",
          inTurns: current.every - (s.turn % current.every),
          row: current.row,
        }
      : null,
  };
}
export function validMissionState(l: Level, r: Run) {
  const n = l.w * l.h;
  const int = (x: unknown, min: number, max: number): x is number =>
    typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
  if (
    l.tileLayout !== undefined &&
    (r.ticket ||
      !Array.isArray(l.tileLayout) ||
      l.tileLayout.length !== n ||
      !l.tileLayout.every((k) => k === null || terrains.includes(k)))
  )
    return false;
  if (l.mission === undefined)
    return (
      r.mission === undefined &&
      !l.goals.some((g) => g.some((x) => x.k === "mission"))
    );
  const m = l.mission;
  if (
    !m ||
    typeof m !== "object" ||
    r.ticket ||
    typeof m.title !== "string" ||
    m.title.length < 1 ||
    m.title.length > 90 ||
    (m.hint !== undefined &&
      (typeof m.hint !== "string" || m.hint.length > 300)) ||
    (m.elemental !== undefined && typeof m.elemental !== "boolean") ||
    (m.noAssists !== undefined && typeof m.noAssists !== "boolean") ||
    !Array.isArray(m.targets) ||
    m.targets.length < 1 ||
    m.targets.length > Math.min(44, n) ||
    !r.mission ||
    !Array.isArray(r.mission.hp) ||
    r.mission.hp.length !== m.targets.length
  )
    return false;
  const used = new Set<number>();
  for (const [j, t] of m.targets.entries()) {
    if (
      !t ||
      typeof t !== "object" ||
      !int(t.i, 0, n - 1) ||
      used.has(t.i) ||
      !missionKinds.includes(t.kind) ||
      !int(t.hp, 1, 6) ||
      (t.color !== undefined && !int(t.color, 0, 5)) ||
      (t.stage !== undefined && !int(t.stage, 0, l.goals.length - 1)) ||
      (t.kind === "gate" && !int(t.stage ?? 1, 0, l.goals.length - 1)) ||
      !int(r.mission.hp[j], 0, t.hp)
    )
      return false;
    if (
      t.kind === "gate" &&
      r.mission.hp[j] !== (r.stage >= (t.stage ?? 1) ? 0 : t.hp)
    )
      return false;
    if (
      t.kind !== "gate" &&
      r.stage < (t.stage ?? 0) &&
      r.mission.hp[j] !== t.hp
    )
      return false;
    used.add(t.i);
  }
  if (m.hazard !== undefined) {
    const h = m.hazard;
    if (
      !h ||
      !["conveyor", "embers"].includes(h.kind) ||
      !int(h.every, 2, 12) ||
      (h.row !== undefined && !int(h.row, 0, l.h - 1)) ||
      (h.kind === "conveyor" && !int(h.row, 0, l.h - 1)) ||
      (h.stage !== undefined && !int(h.stage, 0, l.goals.length - 1))
    )
      return false;
  }
  return l.goals.every((goals, stage) =>
    goals.every(
      (g) =>
        g.k !== "mission" ||
        (g.target !== undefined &&
          missionKinds.includes(g.target) &&
          int(
            g.n,
            1,
            m.targets.filter(
              (t) =>
                t.kind === g.target &&
                (t.stage ?? (t.kind === "gate" ? 1 : 0)) <= stage,
            ).length,
          )),
    ),
  );
}
const wardHazard = (phase: number) => phase % 2 === 0;
const rushPhases = ["Stone Guardian", "Crystal Serpent", "Storm Warden"];
export function guardianPhase(s: Run) {
  const goals = s.l.goals[s.stage];
  const at = goals?.findIndex((g) => g.k === "guardian") ?? -1;
  if (!v3(s) || at < 0) return null;
  const g = goals[at];
  return {
    phase: s.stage + 1,
    total: s.l.goals.length,
    title:
      s.l.rules === "boss-rush-v3"
        ? rushPhases[s.stage]
        : s.stage === 0
          ? "Break the ward"
          : "Strike the core",
    element: elements[g.c],
    remaining: g.n - s.progress[at],
    max: g.n,
    nextHazardIn: 4 - (s.turn % 4),
    hazard: wardHazard(s.stage) ? "Lava spread" : "Board rotation",
  };
}
export const health: Record<Terrain, number> = {
  crate: 1,
  stone: 2,
  ice: 1,
  chain: 2,
  relic: 2,
  vine: 1,
  statue: 3,
  lava: 2,
  portal: 1,
  crystal: 3,
};
const rnd = (s: Run, n: number) => {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return Math.floor((s.rng * n) / 4294967296);
};
const gem = (s: Run, c = rnd(s, 6)): Gem => ({ id: ++s.serial, c, sp: "" });
const xy = (s: Run, i: number) => [i % s.l.w, Math.floor(i / s.l.w)];
export function adjacent(s: Run, a: number, b: number) {
  const [x, y] = xy(s, a),
    [u, v] = xy(s, b);
  return (
    Number.isInteger(a) &&
    Number.isInteger(b) &&
    a >= 0 &&
    b >= 0 &&
    a < s.b.length &&
    b < s.b.length &&
    Math.abs(x - u) + Math.abs(y - v) === 1
  );
}
const neighbors = (s: Run, i: number) =>
  [i - 1, i + 1, i - s.l.w, i + s.l.w].filter((j) => adjacent(s, i, j));
function targetHit(s: Run, m: MissionTarget, hit: Set<number>) {
  if (m.kind === "gate") return false;
  const color = m.kind === "fire" ? 1 : m.color;
  const ok = (i: number) =>
    hit.has(i) && (color === undefined || s.b[i].c === color);
  return ok(m.i) || (m.kind !== "plate" && neighbors(s, m.i).some(ok));
}
function openedGates(s: Run) {
  const open: number[] = [];
  if (missionOn(s))
    s.l.mission!.targets.forEach((m, i) => {
      if (m.kind === "gate" && s.mission!.hp[i] > 0 && missionActive(s, m)) {
        s.mission!.hp[i] = 0;
        open.push(m.i);
      }
    });
  return open;
}
function missionAmount(s: Run, kind: MissionKind | undefined) {
  if (!missionOn(s)) return 0;
  return s.l.mission!.targets.reduce(
    (n, m, i) => n + Number(m.kind === kind && s.mission!.hp[i] === 0),
    0,
  );
}
function updateMissionStage(s: Run) {
  const opened: number[] = [];
  if (!missionOn(s)) return opened;
  while (s.stage < s.l.goals.length) {
    const gs = s.l.goals[s.stage];
    s.progress = gs.map((g, i) =>
      g.k === "mission"
        ? Math.min(g.n, missionAmount(s, g.target))
        : s.progress[i],
    );
    if (!gs.every((g, i) => s.progress[i] >= g.n)) break;
    s.stage++;
    s.progress = s.l.goals[s.stage]?.map(() => 0) ?? [];
    opened.push(...openedGates(s));
  }
  return opened;
}
const flip = (s: Run, a: number, b: number) => {
  [s.b[a], s.b[b]] = [s.b[b], s.b[a]];
};
export function lines(s: Run) {
  const out: { cells: number[]; axis: "row" | "column" }[] = [];
  const scan = (i: number, d: number, n: number, axis: "row" | "column") => {
    let first = 0;
    for (let j = 1; j <= n; j++) {
      if (
        j < n &&
        !gateAt(s, i + j * d) &&
        !gateAt(s, i + first * d) &&
        s.b[i + j * d].c === s.b[i + first * d].c
      )
        continue;
      if (j - first >= 3 && !gateAt(s, i + first * d))
        out.push({
          cells: Array.from(
            { length: j - first },
            (_, k) => i + (first + k) * d,
          ),
          axis,
        });
      first = j;
    }
  };
  for (let y = 0; y < s.l.h; y++) scan(y * s.l.w, 1, s.l.w, "row");
  for (let x = 0; x < s.l.w; x++) scan(x, s.l.w, s.l.h, "column");
  return out;
}
export function group(s: Run, prefer: number[] = []) {
  const sets: { cells: Set<number>; axes: Set<string>; long: number }[] = [];
  for (const l of lines(s)) {
    const cells = new Set(l.cells),
      axes = new Set<string>([l.axis]);
    let long = cells.size;
    for (let j = sets.length - 1; j >= 0; j--) {
      const g = sets[j];
      if (l.cells.some((i) => g.cells.has(i))) {
        g.cells.forEach((i) => cells.add(i));
        g.axes.forEach((a) => axes.add(a));
        long = Math.max(long, g.long);
        sets.splice(j, 1);
      }
    }
    sets.push({ cells, axes, long });
  }
  return sets.map((g) => {
    const list = [...g.cells];
    return {
      list,
      place:
        prefer.find((i) => g.cells.has(i)) ?? list[Math.floor(list.length / 2)],
      sp: (g.long >= 5
        ? "prism"
        : g.axes.size > 1
          ? "burst"
          : g.long === 4
            ? [...g.axes][0]
            : "") as Special,
    };
  });
}
function lineLen(s: Run, i: number, dx: number, dy: number) {
  let n = 1;
  for (const sign of [-1, 1]) {
    let [x, y] = xy(s, i);
    while (true) {
      x += dx * sign;
      y += dy * sign;
      if (
        x < 0 ||
        x >= s.l.w ||
        y < 0 ||
        y >= s.l.h ||
        gateAt(s, y * s.l.w + x) ||
        s.b[y * s.l.w + x].c !== s.b[i].c
      )
        break;
      n++;
    }
  }
  return n;
}
export function weight(s: Run, a: number, b: number) {
  if (
    !adjacent(s, a, b) ||
    gateAt(s, a) ||
    gateAt(s, b) ||
    [a, b].some((i) =>
      ["chain", "ice", "stone", "statue", "crystal"].includes(
        s.tiles[i]?.k ?? "",
      ),
    )
  )
    return 0;
  const x = s.b[a],
    y = s.b[b];
  if (x.sp === "prism" || y.sp === "prism" || (x.sp && y.sp)) return 50;
  flip(s, a, b);
  let v = 0;
  const missionMatched = missionOn(s) ? new Set<number>() : null;
  for (const i of [a, b]) {
    const n = Math.max(lineLen(s, i, 1, 0), lineLen(s, i, 0, 1));
    if (n >= 3)
      v +=
        n * n +
        (s.l.goals[s.stage]?.some(
          (g) => ["collect", "guardian"].includes(g.k) && g.c === s.b[i].c,
        )
          ? 6
          : 0) +
        (s.tiles[i] ? 4 : 0);
    if (n >= 3 && missionMatched) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ])
        if (lineLen(s, i, dx, dy) >= 3) {
          missionMatched.add(i);
          for (const d of [-1, 1]) {
            let [x, y] = xy(s, i);
            while (true) {
              x += dx * d;
              y += dy * d;
              const j = y * s.l.w + x;
              if (
                x < 0 ||
                x >= s.l.w ||
                y < 0 ||
                y >= s.l.h ||
                gateAt(s, j) ||
                s.b[j].c !== s.b[i].c
              )
                break;
              missionMatched.add(j);
            }
          }
        }
    }
  }
  if (missionMatched?.size) {
    const targets =
      s.l.goals[s.stage]
        ?.filter((g) => g.k === "mission")
        .map((g) => g.target) ?? [];
    s.l.mission!.targets.forEach((m, j) => {
      if (
        s.mission!.hp[j] > 0 &&
        missionActive(s, m) &&
        targetHit(s, m, missionMatched)
      )
        v += targets.includes(m.kind) ? 25 : 5;
    });
  }
  flip(s, a, b);
  return v;
}
export function hints(s: Run) {
  const choices: { a: number; b: number; v: number }[] = [];
  for (let a = 0; a < s.b.length; a++)
    for (const b of [a + 1, a + s.l.w]) {
      const v = weight(s, a, b);
      if (v) choices.push({ a, b, v });
    }
  return choices.sort((a, b) => b.v - a.v);
}
export function smartHints(s: Run, limit = 1) {
  if (s.ticket || status(s) !== "playing" || limit <= 0) return [];
  const scores = hints(s)
    .slice(0, 10)
    .map((move) => {
      const trial = structuredClone(s);
      swap(trial, move.a, move.b);
      let benefit =
        status(trial) === "won" ? 10000 : status(trial) === "lost" ? -1000 : 0;
      if (trial.stage > s.stage) benefit += 100 * (trial.stage - s.stage);
      else
        s.l.goals[s.stage].forEach((goal, i) => {
          benefit +=
            (24 * (trial.progress[i] - s.progress[i])) /
            Math.max(1, goal.n - s.progress[i]);
        });
      benefit +=
        Math.min(8, (trial.score - s.score) / 500) +
        Math.min(0, trial.moves - s.moves + 1) * 5 +
        move.v / 100;
      return { move, benefit };
    });
  return scores
    .sort((a, b) => b.benefit - a.benefit)
    .slice(0, limit)
    .map((m) => m.move);
}
function fill(s: Run) {
  const w = s.l.w;
  for (let retry = 0; retry < 100; retry++) {
    s.b = [];
    for (let i = 0; i < w * s.l.h; i++) {
      let c;
      do {
        c = rnd(s, 6);
      } while (
        (i % w >= 2 && s.b[i - 1].c === c && s.b[i - 2].c === c) ||
        (i >= 2 * w && s.b[i - w].c === c && s.b[i - 2 * w].c === c)
      );
      s.b.push(gem(s, c));
    }
    if (hints(s).length) return;
  }
  throw Error("No opening move");
}
export function open(l: Level, event = ""): Run {
  const s: Run = {
    l,
    b: [],
    tiles: Array(l.w * l.h).fill(null),
    rng: l.seed,
    serial: 0,
    moves: l.moves,
    turn: 0,
    score: 0,
    stage: 0,
    progress: l.goals[0].map(() => 0),
    combo: 0,
    event,
    cool: 0,
    deadline: 0,
    wave: 1,
    extra: false,
    ticket: "",
    log: [],
  };
  if (l.mission)
    s.mission = {
      hp: l.mission.targets.map((m) =>
        m.kind === "gate" && (m.stage ?? 1) <= 0 ? 0 : m.hp,
      ),
    };
  const pos = s.tiles.map((_, i) => i);
  if (
    l.tileLayout?.length === s.tiles.length &&
    l.tileLayout.every((k) => k === null || terrains.includes(k))
  ) {
    s.tiles = l.tileLayout.map((k) =>
      k !== null ? { k, hp: health[k] } : null,
    );
  } else
    for (const [k, n] of l.terrain)
      for (let j = 0; j < n && pos.length; j++) {
        const [i] = pos.splice(rnd(s, pos.length), 1);
        s.tiles[i] = { k, hp: health[k] };
      }
  updateMissionStage(s);
  fill(s);
  if (
    l.layout?.length === s.b.length &&
    l.layout.every((c) => Number.isInteger(c) && c >= 0 && c < elements.length)
  ) {
    const opening = s.b;
    const serial = s.serial;
    s.b = l.layout.map((c) => gem(s, c));
    if (lines(s).length || !hints(s).length) {
      s.b = opening;
      s.serial = serial;
    }
  }
  return s;
}
export const status = (s: Run) =>
  s.stage >= s.l.goals.length ? "won" : s.moves <= 0 ? "lost" : "playing";
function snap(
  s: Run,
  f: Step[] | undefined,
  phase: Step["phase"],
  cells: number[] = [],
  combo = 0,
  feedback: Pick<Step, "effect" | "hazard" | "missionCue"> = {},
) {
  if (f)
    f.push({
      phase,
      b: s.b.map((x) => ({ ...x })),
      tiles: s.tiles.map((x) => x && { ...x }),
      cells,
      combo,
      ...(missionOn(s) ? { mission: missionMarkers(s) } : {}),
      ...feedback,
    });
}
export function shuffle(s: Run) {
  const cells = s.b.flatMap((_, i) => (gateAt(s, i) ? [] : [i]));
  const sp = cells.flatMap((i) => (s.b[i].sp ? [s.b[i].sp] : []));
  for (let k = 0; k < 60; k++) {
    for (let i = cells.length - 1; i > 0; i--)
      flip(s, cells[i], cells[rnd(s, i + 1)]);
    if (!lines(s).length && hints(s).length) return;
  }
  const locked = s.b.flatMap((g, i) => (gateAt(s, i) ? [{ g, i }] : []));
  fill(s);
  locked.forEach(({ g, i }) => {
    s.b[i] = g;
  });
  sp.forEach((v, i) => (s.b[cells[i]].sp = v));
}
function area(s: Run, i: number, mode: string, c = s.b[i].c) {
  const [x, y] = xy(s, i);
  return s.b.flatMap((g, j) => {
    const [u, v] = xy(s, j),
      dx = Math.abs(x - u),
      dy = Math.abs(y - v);
    return (
      mode === "prism"
        ? g.c === c
        : mode === "row"
          ? dy === 0
          : mode === "column"
            ? dx === 0
            : mode === "lightning"
              ? dx * dy === 0
              : Math.max(dx, dy) <= (mode === "blast" ? 2 : 1)
    )
      ? [j]
      : [];
  });
}
function clear(
  s: Run,
  ids: number[],
  creates: Map<number, Special>,
  combo: number,
  f?: Step[],
  color?: number,
  element?: { i: number; name: ElementName },
) {
  const hit = new Set(ids.filter((i) => !gateAt(s, i)));
  const addedDamage = new Map<number, number>();
  if (element) {
    const { i, name } = element;
    const [x, y] = xy(s, i);
    const dist = (j: number) => {
      const [u, v] = xy(s, j);
      return Math.abs(x - u) + Math.abs(y - v);
    };
    const covers = s.tiles.flatMap((t, j) =>
      t ? [{ t, j, distance: dist(j) }] : [],
    );
    if (name === "Water")
      area(s, i, "row").forEach((j) => {
        if (!gateAt(s, j)) hit.add(j);
      });
    else if (name === "Lightning") {
      const strikes = covers.length
        ? covers
            .sort((a, b) => a.distance - b.distance || a.j - b.j)
            .map((t) => t.j)
        : s.b
            .map((_, j) => j)
            .filter((j) => !hit.has(j))
            .sort((a, b) => dist(b) - dist(a) || a - b);
      strikes
        .filter((j) => !gateAt(s, j))
        .slice(0, 3)
        .forEach((j) => hit.add(j));
    } else if (name === "Fire") {
      for (const j of hit) {
        for (const k of [j, ...neighbors(s, j)]) {
          if (s.tiles[k] && s.tiles[k]?.k !== "ice") addedDamage.set(k, 1);
        }
      }
    } else if (name === "Earth") {
      for (const { t, j, distance } of covers)
        if (
          distance <= 2 &&
          ["stone", "chain", "statue", "crystal"].includes(t.k)
        )
          addedDamage.set(j, 2);
    } else if (name === "Shadow") {
      const target = covers
        .filter((t) => t.distance <= 3)
        .sort(
          (a, b) => b.t.hp - a.t.hp || a.distance - b.distance || a.j - b.j,
        )[0];
      if (target) addedDamage.set(target.j, target.t.hp);
    } else if (name === "Ice") {
      for (const { t, j, distance } of covers)
        if (distance <= 2 && t.k === "ice") addedDamage.set(j, t.hp);
    }
  }
  for (const i of hit) {
    const g = s.b[i];
    if (g.sp)
      area(s, i, g.sp, color ?? g.c).forEach((j) => {
        if (!gateAt(s, j)) hit.add(j);
      });
  }
  const damaged = new Set(hit);
  hit.forEach((i) =>
    neighbors(s, i).forEach((j) => {
      if (s.tiles[j]?.k !== "ice" && !gateAt(s, j)) damaged.add(j);
    }),
  );
  const broken: Terrain[] = [];
  for (const i of new Set([...damaged, ...addedDamage.keys()])) {
    const t = s.tiles[i];
    if (t && !gateAt(s, i)) {
      t.hp -= Number(damaged.has(i)) + (addedDamage.get(i) ?? 0);
      if (t.hp <= 0) {
        broken.push(t.k);
        s.tiles[i] = null;
      }
    }
  }
  const colors = [0, 0, 0, 0, 0, 0];
  const cleared: { i: number; kind: MissionKind }[] = [];
  if (missionOn(s))
    s.l.mission!.targets.forEach((m, i) => {
      if (s.mission!.hp[i] > 0 && missionActive(s, m) && targetHit(s, m, hit)) {
        s.mission!.hp[i]--;
        if (s.mission!.hp[i] === 0) cleared.push(m);
      }
    });
  hit.forEach((i) => colors[s.b[i].c]++);
  const points = hit.size * 50 * Math.min(12, combo);
  s.score += points;
  s.combo = Math.max(s.combo, combo);
  const goals = s.l.goals[s.stage];
  if (goals) {
    s.progress = goals.map((g, i) =>
      Math.min(
        g.n,
        s.progress[i] +
          (g.k === "score"
            ? points
            : ["collect", "guardian"].includes(g.k)
              ? colors[g.c]
              : g.k === "break"
                ? broken.length
                : broken.filter(
                    (k) => k === (g.k === "treasure" ? "crate" : g.k),
                  ).length),
      ),
    );
    if (!missionOn(s) && goals.every((g, i) => s.progress[i] >= g.n)) {
      s.stage++;
      s.progress = s.l.goals[s.stage]?.map(() => 0) ?? [];
    }
  }
  const opened = updateMissionStage(s);
  const cue: MissionCue["kind"] | undefined = opened.length
    ? "opened"
    : cleared.some((m) => m.kind === "cage")
      ? "rescued"
      : cleared.some((m) => m.kind === "plate")
        ? "lit"
        : cleared.length
          ? "completed"
          : undefined;
  snap(s, f, "clear", [...hit], combo, {
    ...(element ? { effect: element.name } : {}),
    ...(cue
      ? {
          missionCue: {
            kind: cue,
            cells: [...opened, ...cleared.map((m) => m.i)],
          },
        }
      : {}),
  });
  for (const [i, sp] of creates) {
    hit.delete(i);
    s.b[i] = { ...s.b[i], sp };
  }
  const { w, h } = s.l;
  for (let x = 0; x < w; x++) {
    let end = h - 1;
    while (end >= 0) {
      if (gateAt(s, end * w + x)) {
        end--;
        continue;
      }
      let start = end;
      const col = [];
      while (start >= 0 && !gateAt(s, start * w + x)) {
        if (!hit.has(start * w + x)) col.push(s.b[start * w + x]);
        start--;
      }
      for (let y = end; y > start; y--) s.b[y * w + x] = col[end - y] ?? gem(s);
      end = start - 1;
    }
  }
  snap(s, f, "fall", [], combo);
}
function resolve(
  s: Run,
  pref: number[],
  f?: Step[],
  start = 1,
  elemental = false,
) {
  let effect: ElementName | undefined;
  for (let d = start; d < 90; d++) {
    const gs = group(s, pref);
    if (!gs.length) return effect;
    const created = new Map<number, Special>();
    gs.forEach((g) => {
      if (g.sp) created.set(g.place, g.sp);
    });
    const source =
      elemental && d === start
        ? pref.find((i) => gs.some((g) => g.list.includes(i)))
        : undefined;
    const element =
      source === undefined
        ? undefined
        : { i: source, name: elements[s.b[source].c].name };
    effect ??= element?.name;
    clear(
      s,
      gs.flatMap((g) => g.list),
      created,
      d,
      f,
      undefined,
      element,
    );
    pref = [];
  }
  shuffle(s);
  snap(s, f, "shuffle");
  return effect;
}
function playable(s: Run, f?: Step[]) {
  if (status(s) === "playing" && !hints(s).length) {
    shuffle(s);
    snap(s, f, "shuffle");
  }
}
export function swap(s: Run, a: number, b: number, f?: Step[]) {
  if (status(s) !== "playing" || !weight(s, a, b)) return false;
  flip(s, a, b);
  s.moves--;
  s.turn++;
  s.cool = Math.max(0, s.cool - 1);
  s.log.push([a, b]);
  snap(s, f, "swap", [a, b]);
  const x = s.b[a],
    y = s.b[b];
  const phaseAtStart = s.stage;
  let effect: ElementName | undefined;
  if (x.sp === "prism" || y.sp === "prism" || (x.sp && y.sp)) {
    let cells = [a, b];
    const c = x.sp === "prism" ? y.c : x.c;
    if (x.sp && y.sp) {
      if (x.sp === "prism" && y.sp === "prism") cells = s.b.map((_, i) => i);
      else if (x.sp === "prism" || y.sp === "prism") {
        s.b.forEach((g, i) => {
          if (g.c === c) {
            s.b[i] = { ...g, sp: x.sp === "prism" ? y.sp : x.sp };
            cells.push(i);
          }
        });
      } else if (x.sp === "burst" && y.sp === "burst")
        cells.push(...area(s, b, "blast"));
      else
        for (const i of x.sp === "burst" || y.sp === "burst"
          ? area(s, b, "burst")
          : [b])
          cells.push(...area(s, i, "lightning"));
    }
    clear(s, cells, new Map(), 1, f, c);
    resolve(s, [], f, 2);
  } else
    effect = resolve(
      s,
      [b, a],
      f,
      1,
      v3(s) || (missionOn(s) && !!s.l.mission!.elemental),
    );
  if (status(s) === "playing") {
    const portals = s.tiles.flatMap((c, i) =>
      c?.k === "portal" && !gateAt(s, i) ? [i] : [],
    );
    if (portals.length > 1) {
      flip(s, portals[0], portals[1]);
      for (const i of portals.slice(0, 2)) {
        const free = neighbors(s, i).filter(
          (j) => !s.tiles[j] && !gateAt(s, j),
        );
        if (free.length) {
          s.tiles[free[rnd(s, free.length)]] = s.tiles[i];
          s.tiles[i] = null;
        }
      }
      snap(s, f, "swap", portals);
      resolve(s, [], f);
    }
    if (s.turn % 3 === 0) {
      const i = s.tiles.findIndex((t) => t?.k === "vine");
      if (i >= 0 && s.tiles.filter((t) => t?.k === "vine").length < 8) {
        const free = neighbors(s, i).filter(
          (j) => !s.tiles[j] && !gateAt(s, j),
        );
        if (free.length)
          s.tiles[free[rnd(s, free.length)]] = { k: "vine", hp: 1 };
      }
    }
    if (
      !v3(s) &&
      !missionOn(s) &&
      s.turn % 4 === 0 &&
      s.tiles.some((t) => t?.k === "lava")
    )
      s.moves = Math.max(0, s.moves - 1);
    if (
      v3(s) &&
      effect !== "Ice" &&
      s.turn % 4 === 0 &&
      status(s) === "playing"
    ) {
      if (wardHazard(phaseAtStart)) {
        const lava = s.tiles.flatMap((t, i) => (t?.k === "lava" ? [i] : []));
        const free = [...new Set(lava.flatMap((i) => neighbors(s, i)))].filter(
          (i) => !s.tiles[i],
        );
        if (lava.length < 7 && free.length) {
          const target = free[rnd(s, free.length)];
          s.tiles[target] = { k: "lava", hp: 1 };
          snap(s, f, "swap", [target], 0, { hazard: "lava" });
        }
      } else if (s.l.w === s.l.h) {
        const n = s.l.w;
        const rotate = <T>(items: T[]) =>
          items.map((_, i) => items[(n - 1 - (i % n)) * n + Math.floor(i / n)]);
        s.b = rotate(s.b).map((g) =>
          g.sp === "row" || g.sp === "column"
            ? { ...g, sp: g.sp === "row" ? "column" : "row" }
            : g,
        );
        s.tiles = rotate(s.tiles);
        snap(s, f, "swap", [], 0, { hazard: "rotation" });
      }
    }
    const hazard = missionOn(s) ? s.l.mission!.hazard : undefined;
    if (
      hazard &&
      phaseAtStart >= (hazard.stage ?? 0) &&
      s.turn % hazard.every === 0 &&
      effect !== "Ice" &&
      status(s) === "playing"
    ) {
      if (hazard.kind === "conveyor") {
        const row = hazard.row ?? 0;
        const affected: number[] = [];
        let segment: number[] = [];
        const shift = () => {
          if (segment.length > 1) {
            const gems = segment.map((i) => s.b[i]);
            segment.forEach((i, j) => {
              s.b[i] = gems[(j + gems.length - 1) % gems.length];
              affected.push(i);
            });
          }
          segment = [];
        };
        for (let x = 0; x < s.l.w; x++) {
          const i = row * s.l.w + x;
          if (gateAt(s, i)) shift();
          else segment.push(i);
        }
        shift();
        if (affected.length) {
          snap(s, f, "swap", affected, 0, {
            missionCue: { kind: "conveyor", cells: affected },
          });
          resolve(s, [], f);
        }
      } else {
        const embers = s.l.mission!.targets.flatMap((m, i) =>
          m.kind === "fire" && s.mission!.hp[i] > 0 ? [m.i] : [],
        );
        const marked = new Set(s.l.mission!.targets.map((t) => t.i));
        const free = [
          ...new Set(embers.flatMap((i) => neighbors(s, i))),
        ].filter((i) => !s.tiles[i] && !marked.has(i));
        if (free.length && s.tiles.filter((t) => t?.k === "lava").length < 5) {
          const i = free[rnd(s, free.length)];
          s.tiles[i] = { k: "lava", hp: 1 };
          snap(s, f, "swap", [i], 0, {
            missionCue: { kind: "embers", cells: [i] },
          });
        }
      }
    }
  }
  playable(s, f);
  return true;
}
export function boost(
  s: Run,
  k: Power | "shell" | "flame",
  i: number,
  f?: Step[],
) {
  if (
    status(s) !== "playing" ||
    s.l.mission?.noAssists === true ||
    !Number.isInteger(i) ||
    i < 0 ||
    i >= s.b.length
  )
    return false;
  if (k === "moves") {
    s.moves += 5;
    return true;
  }
  if (k === "shuffle") {
    shuffle(s);
    snap(s, f, "shuffle");
    return true;
  }
  if (gateAt(s, i)) return false;
  const ids =
    k === "shell"
      ? s.tiles.flatMap((c, j) => (c ? [j] : [])).slice(0, 4)
      : k === "hammer"
        ? [i]
        : area(s, i, k === "bomb" ? "prism" : k);
  if (!ids.length) return false;
  clear(s, ids, new Map(), 1, f);
  resolve(s, [], f, 2);
  playable(s, f);
  return true;
}
