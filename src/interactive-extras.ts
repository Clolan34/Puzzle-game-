import {
  hints,
  open,
  terrains,
  type Goal,
  type Level,
  type Terrain,
} from "./engine";
import { solve } from "./content";

const runeSymbols = ["☀", "☾", "✦", "◈", "♧", "≈"];
const runeNames = ["Sun", "Moon", "Star", "Crystal", "Leaf", "Wave"];
const gemColors = [
  "#ff7b9b",
  "#54c9fb",
  "#fbd368",
  "#84dd72",
  "#bb90fa",
  "#ffab6b",
];
const shortTerrain: Record<Terrain, string> = {
  crate: "C",
  stone: "S",
  ice: "❄",
  chain: "∞",
  relic: "♦",
  vine: "V",
  statue: "♜",
  lava: "≋",
  portal: "◎",
  crystal: "◇",
};
const goalNames: Record<Exclude<Goal["k"], "mission">, string> = {
  score: "Reach score",
  collect: "Collect selected gem",
  break: "Clear obstacles",
  relic: "Recover relic covers",
  ice: "Clear ice",
  treasure: "Open crates",
  guardian: "Match guardian weakness",
};
const keyOf = "relic-isles-extra-draft-v1";
const recordsKey = "relic-isles-mini-trails-v1";
const integers = (x: unknown, low: number, high: number): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= low && x <= high;
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function rng(seed: number) {
  let s = seed >>> 0;
  return (n: number) => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}
function shuffle<T>(a: T[], seed: number) {
  const next = rng(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = next(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type WorkshopDraft = {
  version: 1;
  title: string;
  w: number;
  h: number;
  seed: number;
  moves: number;
  worlds: number;
  colors: number[];
  covers: (Terrain | null)[];
  goals: Goal[][];
  guardian: boolean;
};
type Report = {
  level: Level | null;
  errors: string[];
  proof: number[][] | null;
  opening: { a: number; b: number } | null;
};
const basic: Goal = { k: "score", n: 650, c: 0 };
export function makeWorkshop(w = 6, h = 6, seed = 8417): WorkshopDraft {
  if (
    !integers(w, 4, 10) ||
    !integers(h, 4, 12) ||
    !integers(seed, 1, 10000000)
  )
    throw Error("Unsupported dimensions or seed.");
  const base: Level = {
    id: 9000001,
    world: 0,
    seed,
    w,
    h,
    moves: 18,
    goals: [[{ ...basic }]],
    terrain: [],
  };
  return {
    version: 1,
    title: "Untitled expedition",
    w,
    h,
    seed,
    moves: base.moves,
    worlds: 0,
    colors: open(base).b.map((g) => g.c),
    covers: Array(w * h).fill(null),
    goals: base.goals,
    guardian: false,
  };
}
export function parseWorkshop(input: string): WorkshopDraft {
  if (input.length > 32000) throw Error("This level file is too large.");
  const d: unknown = JSON.parse(input);
  if (
    !obj(d) ||
    d.version !== 1 ||
    typeof d.title !== "string" ||
    !d.title.trim() ||
    d.title.length > 60 ||
    !integers(d.w, 4, 10) ||
    !integers(d.h, 4, 12) ||
    !integers(d.seed, 1, 10000000) ||
    !integers(d.moves, 1, 100) ||
    !integers(d.worlds, 0, 19) ||
    typeof d.guardian !== "boolean" ||
    !Array.isArray(d.colors) ||
    d.colors.length !== d.w * d.h ||
    !d.colors.every((x) => integers(x, 0, 5)) ||
    !Array.isArray(d.covers) ||
    d.covers.length !== d.w * d.h ||
    !d.covers.every((x) => x === null || terrains.includes(x)) ||
    !Array.isArray(d.goals) ||
    !integers(d.goals.length, 1, 4) ||
    !d.goals.every(
      (gs) =>
        Array.isArray(gs) &&
        integers(gs.length, 1, 3) &&
        gs.every(
          (g) =>
            obj(g) &&
            typeof g.k === "string" &&
            Object.prototype.hasOwnProperty.call(goalNames, g.k) &&
            integers(g.n, 1, 10000000) &&
            integers(g.c, 0, 5),
        ),
    )
  )
    throw Error(
      "Unsupported workshop JSON. Check version, dimensions, board arrays and stage goals.",
    );
  return {
    version: 1,
    title: d.title.trim(),
    w: d.w,
    h: d.h,
    seed: d.seed,
    moves: d.moves,
    worlds: d.worlds,
    colors: [...d.colors],
    covers: [...d.covers],
    goals: (d.goals as Goal[][]).map((gs) =>
      gs.map((g) => ({ k: g.k, n: g.n, c: g.c })),
    ),
    guardian: d.guardian,
  };
}
function initialMatch(colors: number[], w: number, h: number) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        c = colors[i];
      if (
        (x + 2 < w && colors[i + 1] === c && colors[i + 2] === c) ||
        (y + 2 < h && colors[i + w] === c && colors[i + 2 * w] === c)
      )
        return true;
    }
  return false;
}
export function validateWorkshop(
  input: WorkshopDraft,
  attemptProof = true,
): Report {
  const empty = {
    level: null,
    errors: [] as string[],
    proof: null,
    opening: null,
  };
  let d: WorkshopDraft;
  try {
    d = parseWorkshop(JSON.stringify(input));
  } catch (e) {
    return {
      ...empty,
      errors: [e instanceof Error ? e.message : "Unable to read this level."],
    };
  }
  const errors: string[] = [];
  if (initialMatch(d.colors, d.w, d.h))
    errors.push("Remove pre-existing matches of three or more.");
  if (
    d.guardian &&
    (d.w !== d.h || d.goals.some((gs) => !gs.some((g) => g.k === "guardian")))
  )
    errors.push(
      "Guardian hazards require a square board and a guardian target in each stage.",
    );
  for (const goals of d.goals)
    for (const g of goals) {
      const k = (
        { relic: "relic", ice: "ice", treasure: "crate" } as Partial<
          Record<Goal["k"], Terrain>
        >
      )[g.k];
      if (k && d.covers.filter((v) => v === k).length < g.n)
        errors.push(
          goalNames[g.k as Exclude<Goal["k"], "mission">] +
            ": place enough " +
            k +
            " tiles for its target.",
        );
      if (g.k === "break" && d.covers.filter(Boolean).length < g.n)
        errors.push("Clear obstacles: place enough obstacles for its target.");
    }
  for (const k of ["relic", "ice", "treasure"] as const) {
    const t = ({ relic: "relic", ice: "ice", treasure: "crate" } as const)[k];
    const needed = d.goals.reduce(
      (n, gs) =>
        n + Math.max(0, ...gs.filter((g) => g.k === k).map((g) => g.n)),
      0,
    );
    if (needed > d.covers.filter((c) => c === t).length)
      errors.push("Stages reuse too few " + t + " tiles for the total goals.");
  }
  if (errors.length) return { ...empty, errors: [...new Set(errors)] };
  const level: Level = {
    id: 9000000 + (d.seed % 900000),
    world: d.worlds,
    seed: d.seed,
    w: d.w,
    h: d.h,
    moves: d.moves,
    goals: d.goals,
    terrain: [],
    layout: d.colors,
    tileLayout: d.covers,
    ...(d.guardian ? { rules: "guardian-v3" as const } : {}),
  };
  try {
    const run = open(level, "Workshop playtest"),
      opening = hints(run)[0];
    if (!opening || run.b.some((g, i) => g.c !== d.colors[i]))
      return {
        ...empty,
        errors: [
          "No legal opening swap on the authored board. Change its gems or locked tiles.",
        ],
      };
    if (run.tiles.some((t, i) => (t?.k ?? null) !== d.covers[i]))
      return {
        ...empty,
        errors: [
          "The game engine did not preserve the authored obstacle positions.",
        ],
      };
    return {
      level,
      errors: [],
      opening,
      proof: attemptProof ? (solve(level)?.moves ?? null) : null,
    };
  } catch {
    return {
      ...empty,
      errors: ["This board has no legal opening with the chosen obstacles."],
    };
  }
}

export type MiniGame = "memory" | "lock" | "route";
export type MiniResult = {
  game: MiniGame;
  seed: number;
  score: number;
  moves: number;
  firstClear: boolean;
  reward: number;
};
export function memoryBoard(seed: number) {
  return shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5], seed ^ 0xe21a72);
}
export function lockCode(seed: number) {
  return shuffle([0, 1, 2, 3, 4, 5], seed ^ 0x3bdc44).slice(0, 4);
}
export function lockFeedback(secret: number[], guess: number[]) {
  let exact = 0,
    present = 0;
  const left = new Map<number, number>(),
    right = new Map<number, number>();
  secret.forEach((x, i) => {
    const y = guess[i];
    if (x === y) exact++;
    else {
      left.set(x, (left.get(x) ?? 0) + 1);
      right.set(y, (right.get(y) ?? 0) + 1);
    }
  });
  for (const [x, n] of left) present += Math.min(n, right.get(x) ?? 0);
  return { exact, present };
}
const side = 6,
  endCell = side * side - 1;
function routeNeighbors(v: number) {
  const x = v % side,
    y = Math.floor(v / side);
  return [
    x > 0 ? v - 1 : -1,
    x < side - 1 ? v + 1 : -1,
    y > 0 ? v - side : -1,
    y < side - 1 ? v + side : -1,
  ].filter((i) => i >= 0);
}
export type RoutePuzzle = {
  walls: number[];
  rune: number;
  best: number;
  budget: number;
  solution: number[];
};
export function routeBoard(seed: number): RoutePuzzle {
  const next = rng(seed ^ 0x42bc33),
    rune = (1 + next(4)) * side + (1 + next(4));
  const path = [0];
  for (const goal of [rune, endCell])
    while (path.at(-1) !== goal) {
      const v = path.at(-1)!,
        x = v % side,
        y = Math.floor(v / side);
      const right = x < goal % side,
        down = y < Math.floor(goal / side);
      path.push(v + (right && (!down || next(2)) ? 1 : side));
    }
  const walls = shuffle(
    Array.from({ length: 36 }, (_, i) => i).filter((i) => !path.includes(i)),
    seed ^ 0x11fc25,
  ).slice(0, 10);
  // Search the same non-revisiting route that players must follow.
  const queue = [{ steps: [0], seenRune: false }];
  let solution = path;
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i],
      v = q.steps.at(-1)!;
    if (v === endCell && q.seenRune) {
      solution = q.steps;
      break;
    }
    if (q.steps.length >= path.length || v === endCell) continue;
    for (const p of routeNeighbors(v)) {
      if (walls.includes(p) || q.steps.includes(p)) continue;
      queue.push({
        steps: [...q.steps, p],
        seenRune: q.seenRune || p === rune,
      });
    }
  }
  return {
    walls,
    rune,
    best: solution.length - 1,
    budget: solution.length + 4,
    solution,
  };
}

type Records = { marks: number; best: Record<string, number> };
function records(): Records {
  try {
    const t = JSON.parse(localStorage.getItem(recordsKey) ?? "null");
    if (obj(t) && integers(t.marks, 0, 10000) && obj(t.best))
      return { marks: t.marks, best: t.best as Record<string, number> };
  } catch {}
  return { marks: 0, best: {} };
}
function store(data: Records) {
  try {
    localStorage.setItem(recordsKey, JSON.stringify(data));
  } catch {}
}
function node(tag: string, cls = "", label?: string) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (label !== undefined) el.textContent = label;
  return el;
}
function control(label: string, run: () => void, cls = "") {
  const e = document.createElement("button");
  e.type = "button";
  e.className = "ri-x-btn " + cls;
  e.textContent = label;
  e.addEventListener("click", run);
  return e;
}
function live(msg = "") {
  const p = node("p", "ri-x-status", msg);
  p.setAttribute("role", "status");
  p.setAttribute("aria-live", "polite");
  return p;
}
function numberInput(
  name: string,
  value: number,
  low: number,
  high: number,
  change: (v: number) => void,
) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(low);
  input.max = String(high);
  input.step = "1";
  input.value = String(value);
  input.setAttribute("aria-label", name);
  input.addEventListener("change", () => {
    const n = Number(input.value);
    if (integers(n, low, high)) change(n);
    else input.value = String(value);
  });
  return input;
}
function field(label: string, child: HTMLElement) {
  const e = node("label", "ri-x-field", label);
  e.append(child);
  return e;
}
function selectField(
  name: string,
  choices: [string, string][],
  value: string,
  change: (v: string) => void,
) {
  const el = document.createElement("select");
  el.setAttribute("aria-label", name);
  for (const [v, caption] of choices) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = caption;
    el.append(o);
  }
  el.value = value;
  el.addEventListener("change", () => change(el.value));
  return el;
}

export function mountMiniGames(
  host: HTMLElement,
  options: {
    reduced?: boolean;
    seed?: number;
    onComplete?: (result: MiniResult) => void;
  } = {},
) {
  host.classList.add("ri-x");
  const catalog: Record<MiniGame, [string, string]> = {
    memory: [
      "Rune memory",
      "Turn over two tiles at a time to uncover all six pairs.",
    ],
    lock: [
      "Temple lock",
      "Decode four distinct runes in eight guesses. Exact means right rune and position; elsewhere means right rune in another position.",
    ],
    route: [
      "Light the bridge",
      "Connect the lantern to the gate through the glowing rune. Adjacent tiles only. An earlier lit tile lets you backtrack.",
    ],
  };
  const data = records();
  let seed = integers(options.seed, 1, 10000000)
    ? options.seed
    : (Math.floor(Date.now() / 86400000) % 9999999) + 1;
  let game: MiniGame = "memory";
  let timer: number | undefined;
  let done = false;
  let status: HTMLElement;
  let marks: HTMLElement;
  let arena: HTMLElement;
  function clearTimer() {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  }
  function result(moves: number, score: number) {
    if (done) return;
    done = true;
    const key = game + ":" + seed;
    const firstClear = !Object.hasOwn(data.best, key);
    if (firstClear) data.marks = Math.min(10000, data.marks + 1);
    data.best[key] = Math.max(data.best[key] ?? 0, score);
    store(data);
    marks.textContent = data.marks + " Trail Marks · personal collection";
    status.textContent =
      "Complete · " +
      score +
      " points" +
      (firstClear ? " · Trail Mark earned" : " · best " + data.best[key]);
    options.onComplete?.({
      game,
      seed,
      score,
      moves,
      firstClear,
      reward: firstClear ? 1 : 0,
    });
  }
  function render() {
    clearTimer();
    done = false;
    const card = node("div", "ri-x-card");
    const tabs = node("div", "ri-x-tabs");
    tabs.setAttribute("aria-label", "Choose mini-game");
    for (const g of ["memory", "lock", "route"] as const) {
      const b = control(catalog[g][0], () => {
        game = g;
        render();
      });
      b.setAttribute("aria-pressed", String(g === game));
      tabs.append(b);
    }
    const title = node("h3", "ri-x-heading", catalog[game][0]);
    marks = node(
      "p",
      "ri-x-marks",
      data.marks + " Trail Marks · personal collection",
    );
    const description = node("p", "ri-x-copy", catalog[game][1]);
    status = live();
    arena = node("div", "ri-x-arena");
    const footer = node("div", "ri-x-bar");
    footer.append(
      control("Retry", render),
      control("New seed", () => {
        seed = (seed % 10000000) + 1;
        render();
      }),
    );
    const detail = node("small", "ri-x-copy", "Challenge seed " + seed);
    card.append(tabs, title, description, marks, arena, status, footer, detail);
    host.replaceChildren(card);
    const osReduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    host.classList.toggle("ri-x-still", !!options.reduced || osReduce);
    if (game === "memory") memory(!!options.reduced || osReduce);
    if (game === "lock") lock();
    if (game === "route") route();
  }
  function memory(reduced: boolean) {
    const cards = memoryBoard(seed),
      board = node("div", "ri-x-grid ri-x-memory");
    let pending: number[] = [];
    const matched = new Set<number>();
    let guesses = 0;
    const pieces = cards.map((v, i) => {
      const b = control(
        "?",
        () => {
          if (
            done ||
            pending.length >= 2 ||
            pending.includes(i) ||
            matched.has(i)
          )
            return;
          pending.push(i);
          draw();
          if (pending.length === 2) {
            guesses++;
            const [a, z] = pending;
            if (cards[a] === cards[z]) {
              matched.add(a);
              matched.add(z);
              pending = [];
              if (matched.size === cards.length)
                result(guesses, Math.max(25, 420 - guesses * 12));
              else status.textContent = matched.size / 2 + " pairs found.";
              draw();
            } else {
              status.textContent = "Those runes are different.";
              timer = window.setTimeout(
                () => {
                  pending = [];
                  timer = undefined;
                  draw();
                },
                reduced ? 280 : 690,
              );
            }
          }
        },
        "ri-x-tile",
      );
      board.append(b);
      return b;
    });
    function draw() {
      pieces.forEach((b, i) => {
        const face = matched.has(i) || pending.includes(i),
          v = cards[i];
        b.textContent = face ? runeSymbols[v] : "?";
        b.classList.toggle("ri-x-open", face);
        b.classList.toggle("ri-x-found", matched.has(i));
        b.disabled = done || matched.has(i) || (pending.length >= 2 && !face);
        b.setAttribute(
          "aria-label",
          face
            ? runeNames[v] + (matched.has(i) ? " matched" : " rune")
            : "Hidden tile " + (i + 1),
        );
      });
    }
    draw();
    arena.append(board);
  }
  function lock() {
    const secret = lockCode(seed),
      tries = node("ol", "ri-x-guesses");
    const slots = node("div", "ri-x-lock-slots");
    const keys = node("div", "ri-x-grid ri-x-lock-keys");
    const bar = node("div", "ri-x-bar");
    let guess: number[] = [],
      count = 0;
    const submit = control(
      "Try code",
      () => {
        if (guess.length !== 4 || done) return;
        const { exact, present } = lockFeedback(secret, guess);
        count++;
        tries.append(
          node(
            "li",
            "",
            guess.map((x) => runeSymbols[x]).join("  ") +
              " · " +
              exact +
              " exact, " +
              present +
              " elsewhere",
          ),
        );
        if (exact === 4) result(count, Math.max(40, 590 - count * 45));
        else if (count === 8) {
          done = true;
          status.textContent =
            "No guesses left. Code: " +
            secret.map((i) => runeNames[i]).join(", ") +
            ". Retry or choose a new seed.";
        } else
          status.textContent =
            8 -
            count +
            " guesses left. " +
            exact +
            " exact, " +
            present +
            " elsewhere.";
        guess = [];
        draw();
      },
      "ri-x-primary",
    );
    const erase = control("Undo rune", () => {
      guess.pop();
      draw();
    });
    for (let i = 0; i < runeSymbols.length; i++) {
      const b = control(
        runeSymbols[i],
        () => {
          if (!done && guess.length < 4) {
            guess.push(i);
            draw();
          }
        },
        "ri-x-tile",
      );
      b.setAttribute("aria-label", "Add " + runeNames[i] + " rune");
      keys.append(b);
    }
    function draw() {
      slots.replaceChildren(
        ...Array.from({ length: 4 }, (_, i) =>
          node(
            "span",
            "",
            guess[i] === undefined ? "·" : runeSymbols[guess[i]],
          ),
        ),
      );
      slots.setAttribute(
        "aria-label",
        "Guess: " + guess.map((i) => runeNames[i]).join(", "),
      );
      submit.disabled = done || guess.length !== 4;
      erase.disabled = done || !guess.length;
      keys
        .querySelectorAll("button")
        .forEach((b) => (b.disabled = done || guess.length >= 4));
    }
    draw();
    status.textContent = "8 guesses left.";
    bar.append(erase, submit);
    arena.append(slots, keys, bar, tries);
  }
  function route() {
    const puzzle = routeBoard(seed),
      grid = node("div", "ri-x-grid ri-x-route");
    let path = [0],
      actions = 0;
    const pieces = Array.from({ length: 36 }, (_, i) => {
      const b = control(
        "",
        () => {
          if (done) return;
          const previous = path.indexOf(i);
          if (previous >= 0) {
            if (previous < path.length - 1) {
              path = path.slice(0, previous + 1);
              actions++;
              draw();
            }
            return;
          }
          const last = path.at(-1)!;
          if (!routeNeighbors(last).includes(i) || puzzle.walls.includes(i))
            return;
          if (i === endCell && !path.includes(puzzle.rune)) {
            status.textContent =
              "Pass through the glowing rune before entering the gate.";
            return;
          }
          if (path.length - 1 >= puzzle.budget) {
            status.textContent =
              "Bridge budget used. Select an earlier lit tile to undo.";
            return;
          }
          path.push(i);
          actions++;
          if (i === endCell)
            result(
              actions,
              Math.max(
                40,
                560 -
                  (path.length - 1 - puzzle.best) * 38 -
                  (actions - path.length + 1) * 4,
              ),
            );
          draw();
        },
        "ri-x-tile",
      );
      grid.append(b);
      return b;
    });
    function draw() {
      pieces.forEach((b, i) => {
        const blocked = puzzle.walls.includes(i),
          lit = path.includes(i),
          current = path.at(-1) === i;
        b.textContent =
          i === 0
            ? "◉"
            : i === puzzle.rune
              ? "✦"
              : i === endCell
                ? "▣"
                : blocked
                  ? "◆"
                  : lit
                    ? "•"
                    : "·";
        b.classList.toggle("ri-x-open", lit);
        b.classList.toggle("ri-x-found", current);
        b.classList.toggle("ri-x-rune", i === puzzle.rune);
        b.disabled = done || blocked;
        b.setAttribute(
          "aria-label",
          (i === 0
            ? "Lantern"
            : i === endCell
              ? "Gate"
              : i === puzzle.rune
                ? "Glow rune"
                : blocked
                  ? "Rock"
                  : "Ground") +
            ", row " +
            (Math.floor(i / side) + 1) +
            ", column " +
            ((i % side) + 1) +
            (lit ? ", lit" : "") +
            (current ? ", end of bridge" : ""),
        );
      });
      if (!done)
        status.textContent =
          path.length -
          1 +
          " / " +
          puzzle.budget +
          " bridge segments" +
          (path.includes(puzzle.rune) ? " · Rune lit" : " · Find the rune");
    }
    draw();
    arena.append(grid);
  }
  render();
  // Returns a disposer for callers that tear down a screen before replacing its DOM.
  return () => {
    clearTimer();
    host.replaceChildren();
  };
}

export function mountWorkshop(
  host: HTMLElement,
  options: { onPlay: (level: Level) => void; reduced?: boolean },
) {
  host.classList.add("ri-x");
  host.classList.toggle("ri-x-still", !!options.reduced);
  let d = makeWorkshop(),
    stage = 0;
  try {
    const saved = localStorage.getItem(keyOf);
    if (saved) d = parseWorkshop(saved);
  } catch {}
  type Brush =
    { kind: "gem"; value: number } | { kind: "cover"; value: Terrain | null };
  let brush: Brush = { kind: "gem", value: 0 };
  let status: HTMLElement,
    board: HTMLElement,
    play: HTMLButtonElement,
    exportBtn: HTMLButtonElement;
  let report: Report | null = null;
  let jsonText = "";
  const persist = () => {
    try {
      localStorage.setItem(keyOf, JSON.stringify(d));
    } catch {}
  };
  function invalidate(
    message = "Draft changed. Preview and validate before playtesting.",
  ) {
    report = null;
    play.disabled = true;
    status.textContent = message;
    board
      .querySelectorAll(".ri-x-preview")
      .forEach((el) => el.classList.remove("ri-x-preview"));
    persist();
  }
  function assign(at: number, b: Brush) {
    if (!integers(at, 0, d.colors.length - 1)) return;
    if (b.kind === "gem") d.colors[at] = b.value;
    else d.covers[at] = b.value;
    drawBoard();
    invalidate();
  }
  function swapCells(first: number, last: number) {
    if (
      first === last ||
      !integers(first, 0, d.colors.length - 1) ||
      !integers(last, 0, d.colors.length - 1)
    )
      return;
    [d.colors[first], d.colors[last]] = [d.colors[last], d.colors[first]];
    [d.covers[first], d.covers[last]] = [d.covers[last], d.covers[first]];
    drawBoard();
    invalidate();
  }
  const format = "application/x-relic-workshop";
  function transfer(ev: DragEvent, data: Record<string, unknown>) {
    if (ev.dataTransfer) {
      ev.dataTransfer.setData(format, JSON.stringify(data));
      ev.dataTransfer.effectAllowed = "copyMove";
    }
  }
  function applyDrop(ev: DragEvent, target: number) {
    ev.preventDefault();
    try {
      const item = JSON.parse(ev.dataTransfer?.getData(format) ?? "null");
      if (!obj(item)) return;
      if (item.kind === "cell" && integers(item.value, 0, d.colors.length - 1))
        swapCells(item.value, target);
      else if (item.kind === "gem" && integers(item.value, 0, 5))
        assign(target, { kind: "gem", value: item.value });
      else if (
        item.kind === "cover" &&
        (item.value === null || terrains.includes(item.value as Terrain))
      )
        assign(target, { kind: "cover", value: item.value as Terrain | null });
    } catch {}
  }
  function setTile(b: HTMLButtonElement, i: number) {
    const c = d.colors[i],
      t = d.covers[i];
    b.style.setProperty("--ri-x-gem", gemColors[c]);
    b.replaceChildren(
      node("span", "ri-x-gem", runeSymbols[c]),
      ...(t ? [node("small", "ri-x-cover", shortTerrain[t])] : []),
    );
    b.setAttribute(
      "aria-label",
      "Row " +
        (Math.floor(i / d.w) + 1) +
        ", column " +
        ((i % d.w) + 1) +
        ": " +
        runeNames[c] +
        (t ? ", obstacle " + t : ""),
    );
  }
  function drawBoard() {
    if (board.children.length !== d.colors.length) {
      board.replaceChildren();
      board.style.setProperty("--ri-x-columns", String(d.w));
      for (let i = 0; i < d.colors.length; i++) {
        const i0 = i,
          b = control("", () => assign(i0, brush), "ri-x-tile");
        b.classList.add("ri-x-board-cell");
        b.dataset.riCell = String(i0);
        b.draggable = true;
        b.addEventListener("dragstart", (ev) =>
          transfer(ev, { kind: "cell", value: i0 }),
        );
        b.addEventListener("dragover", (ev) => {
          ev.preventDefault();
          if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        });
        b.addEventListener("drop", (ev) => applyDrop(ev, i0));
        board.append(b);
      }
    }
    [...board.children].forEach((el, i) => setTile(el as HTMLButtonElement, i));
  }
  function resize(w: number, h: number, seed = d.seed, keep = true) {
    const replacement = makeWorkshop(w, h, seed);
    if (keep) {
      for (let y = 0; y < Math.min(d.h, h); y++)
        for (let x = 0; x < Math.min(d.w, w); x++) {
          replacement.colors[y * w + x] = d.colors[y * d.w + x];
          replacement.covers[y * w + x] = d.covers[y * d.w + x];
        }
    } else replacement.covers = [...d.covers];
    d = {
      ...replacement,
      title: d.title,
      moves: d.moves,
      worlds: d.worlds,
      goals: d.goals,
      guardian: d.guardian,
    };
    render();
    invalidate(
      keep
        ? "Board resized; validate carried cells."
        : "New loose gems dealt from the seed; obstacle positions retained.",
    );
  }
  function render() {
    report = null;
    const card = node("div", "ri-x-card");
    const form = node("div", "ri-x-config");
    const title = document.createElement("input");
    title.type = "text";
    title.maxLength = 60;
    title.value = d.title;
    title.setAttribute("aria-label", "Level title");
    title.addEventListener("change", () => {
      d.title = title.value.trim() || "Untitled expedition";
      title.value = d.title;
      invalidate();
    });
    form.append(
      field("Title", title),
      field(
        "Columns",
        numberInput("Columns", d.w, 4, 10, (v) => resize(v, d.h)),
      ),
      field(
        "Rows",
        numberInput("Rows", d.h, 4, 12, (v) => resize(d.w, v)),
      ),
      field(
        "Move limit",
        numberInput("Move limit", d.moves, 1, 100, (v) => {
          d.moves = v;
          invalidate();
        }),
      ),
      field(
        "Seed",
        numberInput("Seed", d.seed, 1, 10000000, (v) => {
          d.seed = v;
          invalidate();
        }),
      ),
      field(
        "Island",
        numberInput("Island number", d.worlds + 1, 1, 20, (v) => {
          d.worlds = v - 1;
          invalidate();
        }),
      ),
    );
    const mechanic = selectField(
      "Enemy mechanics",
      [
        ["standard", "None"],
        ["guardian", "Guardian hazards"],
      ],
      d.guardian ? "guardian" : "standard",
      (v) => {
        d.guardian = v === "guardian";
        invalidate();
      },
    );
    form.append(field("Enemy mechanics", mechanic));
    const palette = node("div", "ri-x-config"),
      colors = node("div", "ri-x-gem-palette");
    colors.setAttribute("role", "group");
    colors.setAttribute("aria-label", "Gem paints");
    const coating = selectField(
      "Obstacle brush",
      [["", "Erase cover"], ...terrains.map((k) => [k, k] as [string, string])],
      brush.kind === "cover" ? (brush.value ?? "") : "",
      (v) => {
        brush = { kind: "cover", value: (v || null) as Terrain | null };
        reflectBrush();
      },
    );
    const coverBrush = control("Paint selected obstacle", () => {
      brush = {
        kind: "cover",
        value: (coating.value || null) as Terrain | null,
      };
      reflectBrush();
    });
    coverBrush.draggable = true;
    coverBrush.addEventListener("dragstart", (e) =>
      transfer(e, { kind: "cover", value: coating.value || null }),
    );
    const gemBrushes = runeSymbols.map((symbol, i) => {
      const b = control(
        symbol,
        () => {
          brush = { kind: "gem", value: i };
          reflectBrush();
        },
        "ri-x-color",
      );
      b.setAttribute("aria-label", "Paint " + runeNames[i] + " gem");
      b.style.setProperty("--ri-x-gem", gemColors[i]);
      b.draggable = true;
      b.addEventListener("dragstart", (e) =>
        transfer(e, { kind: "gem", value: i }),
      );
      colors.append(b);
      return b;
    });
    function reflectBrush() {
      gemBrushes.forEach((b, i) =>
        b.setAttribute(
          "aria-pressed",
          String(brush.kind === "gem" && brush.value === i),
        ),
      );
      coverBrush.setAttribute("aria-pressed", String(brush.kind === "cover"));
    }
    reflectBrush();
    palette.append(colors, field("Obstacle brush", coating), coverBrush);
    board = node("div", "ri-x-grid ri-x-workshop-board");
    board.setAttribute("aria-label", "Editable level board");
    drawBoard();
    const stages = node("div", "ri-x-stages");
    const stageButtons = node("div", "ri-x-tabs");
    d.goals.forEach((_, i) => {
      const b = control("Stage " + (i + 1), () => {
        stage = i;
        render();
      });
      b.setAttribute("aria-pressed", String(stage === i));
      stageButtons.append(b);
    });
    const add = control("Add stage", () => {
      if (d.goals.length < 4) {
        d.goals.push([{ ...basic }]);
        stage = d.goals.length - 1;
        render();
        invalidate();
      }
    });
    add.disabled = d.goals.length >= 4;
    const remove = control("Remove stage", () => {
      if (d.goals.length > 1) {
        d.goals.splice(stage, 1);
        stage = Math.max(0, stage - 1);
        render();
        invalidate();
      }
    });
    remove.disabled = d.goals.length <= 1;
    stages.append(stageButtons);
    d.goals[stage].forEach((g, i) => {
      const row = node("div", "ri-x-config ri-x-goal");
      const goal = selectField(
        "Goal " + (i + 1) + " type",
        Object.entries(goalNames),
        g.k,
        (v) => {
          g.k = v as Goal["k"];
          if (g.k !== "score" && g.n > 100) g.n = g.k === "guardian" ? 12 : 4;
          render();
          invalidate();
        },
      );
      const target = numberInput(
        "Goal " + (i + 1) + " target",
        g.n,
        1,
        10000000,
        (v) => {
          g.n = v;
          invalidate();
        },
      );
      const color = selectField(
        "Goal " + (i + 1) + " gem",
        runeNames.map((n, j) => [String(j), n]),
        String(g.c),
        (v) => {
          g.c = Number(v);
          invalidate();
        },
      );
      const del = control("Remove goal " + (i + 1), () => {
        d.goals[stage].splice(i, 1);
        render();
        invalidate();
      });
      del.disabled = d.goals[stage].length <= 1;
      row.append(field("Objective " + (i + 1), goal), field("Target", target));
      if (g.k === "collect" || g.k === "guardian")
        row.append(field("Gem", color));
      row.append(del);
      stages.append(row);
    });
    const addGoal = control("Add objective", () => {
      if (d.goals[stage].length < 3) {
        d.goals[stage].push({ k: "collect", n: 4, c: 0 });
        render();
        invalidate();
      }
    });
    addGoal.disabled = d.goals[stage].length >= 3;
    const stageControls = node("div", "ri-x-bar");
    stageControls.append(addGoal, add, remove);
    stages.append(stageControls);
    status = live("Tap a tile to paint it, or drag tiles to swap positions.");
    play = control(
      "Playtest this level",
      () => {
        if (report?.level) {
          persist();
          options.onPlay(report.level);
        }
      },
      "ri-x-primary",
    );
    play.disabled = true;
    const validate = control(
      "Preview and validate",
      () => {
        report = validateWorkshop(d);
        board
          .querySelectorAll(".ri-x-preview")
          .forEach((el) => el.classList.remove("ri-x-preview"));
        if (!report.level) {
          play.disabled = true;
          status.textContent = report.errors.join(" ");
          return;
        }
        play.disabled = false;
        const opening = report.opening;
        if (opening) {
          board.children[opening.a]?.classList.add("ri-x-preview");
          board.children[opening.b]?.classList.add("ri-x-preview");
        }
        status.textContent = report.proof
          ? "Valid board. Automated solver won in " +
            report.proof.length +
            " moves. Suggested first swap highlighted."
          : "Valid opening and suggested swap highlighted. Solver did not verify a win; playtest the difficulty.";
      },
      "ri-x-primary",
    );
    const redeal = control("Redeal gems", () =>
      resize(d.w, d.h, d.seed, false),
    );
    const io = node("details", "ri-x-json");
    io.append(node("summary", "", "Import / export level JSON"));
    const text = document.createElement("textarea");
    text.setAttribute("aria-label", "Level JSON");
    text.rows = 6;
    text.maxLength = 32000;
    text.spellcheck = false;
    text.value = jsonText;
    text.addEventListener("input", () => {
      jsonText = text.value;
    });
    const ioBar = node("div", "ri-x-bar");
    const importBtn = control("Import JSON", () => {
      try {
        const imported = parseWorkshop(text.value);
        d = imported;
        stage = 0;
        render();
        invalidate("Draft imported. Validate to check its opening.");
      } catch (e) {
        status.textContent =
          e instanceof Error ? e.message : "Unable to import this file.";
      }
    });
    exportBtn = control("Export JSON", () => {
      jsonText = JSON.stringify(d, null, 2);
      text.value = jsonText;
      text.focus();
      text.select();
      status.textContent = "Level JSON is ready to copy or save.";
    });
    const download = control("Download JSON", () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "relic-isles-workshop-" + d.seed + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });
    ioBar.append(importBtn, exportBtn, download);
    io.append(text, ioBar);
    const controls = node("div", "ri-x-bar");
    controls.append(validate, play, redeal);
    card.append(
      node(
        "p",
        "ri-x-copy",
        "Tap a brush then a tile. On a desktop you can also drag a brush onto the board or drag one board tile to swap it with another.",
      ),
      form,
      palette,
      board,
      stages,
      controls,
      status,
      io,
    );
    host.replaceChildren(card);
  }
  render();
  return () => host.replaceChildren();
}
