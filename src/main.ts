import "@fontsource/baloo-2/latin-800.css";
import "@fontsource/poppins/latin-400.css";
import "./style.css";
import {
  open,
  swap,
  boost,
  hints,
  smartHints,
  guardianPhase,
  missionView,
  elements,
  adjacent,
  status,
  powers,
  type Level,
  type Power,
  type Step,
  type Goal,
} from "./engine";
import {
  worlds,
  guardians,
  relics,
  clues,
  modes,
  day,
  week,
  weeklyChallenge,
  hash,
  generate,
} from "./content";
import {
  fresh,
  campaign,
  key,
  sum,
  load,
  save,
  begin,
  finish,
  abandon,
  extend,
  refill,
  town,
  sum as totalStars,
  build,
  sites,
  siteIcons,
  allies,
  ally,
  upgrade,
  buy,
  claim,
  eligible,
  medals,
  names,
  valid,
  type Store,
  type Save,
} from "./state";
import { asset, mount } from "./board";
import {
  esc,
  icon,
  pic,
  btn,
  green,
  row,
  panel,
  tag,
  stars,
  meter,
  AudioBus,
  french,
} from "./ui";
import { Network, NetworkFault } from "./network";
import { expansionModeDetails, isExpansionMode } from "./expansion-modes";
import { mountLivingIsles, stopLivingIsles } from "./living-isles";
import { adventureMission } from "./adventure-content";
import { canAssist } from "./adventure-progress";
import { mountWorkshop, mountMiniGames } from "./interactive-extras";
import "./interactive-extras.css";
import {
  announce,
  animateAmount,
  feedback,
  graphics,
  guardianCue,
  qualityFor,
  selectedQuality,
  transition,
} from "./motion";
import {
  mountPresentation,
  showPresentation,
  companionCooldown,
} from "./presentation-motion";
import {
  mountSceneMotion,
  stopSceneMotion,
  revealOnlineResult,
} from "./scene-motion";
import "./scene-motion.css";
import {
  progressView,
  progressAction,
  seasonalExpedition,
} from "./progression";
const $ = (q: string) => document.querySelector<HTMLElement>(q)!,
  app = $("#app"),
  net = new Network(),
  memory = new Map<string, string>();
let storage: Store;
try {
  storage = localStorage;
} catch {
  storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
      memory.set(k, v);
    },
    removeItem: (k) => {
      memory.delete(k);
    },
  };
}
let s = load(storage),
  page = "splash",
  world = 0,
  beat = 0,
  previous = "main",
  l = campaign[0],
  ev = "",
  pick: Power | null = null,
  arm: Power | "ally" | null = null,
  busy = false,
  board: ReturnType<typeof mount> | null = null,
  sel = -1,
  focus = 0,
  clock = 0,
  ht = 0,
  nt = 0,
  seed = 1,
  diff = 1,
  wave = 1,
  carry = 0,
  result: ReturnType<typeof finish> = null,
  cloud: { revision: number; save: Save | null } | null = null,
  assistedStart = false,
  careIndex = 4,
  lastWallet: Record<string, number> = {},
  verified = 0,
  verifiedKind: "tournament" | "friend" | "crew" = "tournament",
  crew: {
    name: string;
    code: string;
    members: number;
    damage: number;
    contributors: number;
    target: number;
    cleared: boolean;
    ownDamage: number;
  } | null = null;
const sound = new AudioBus(() => s.prefs),
  crest =
    '<img class="crest" src="' +
    asset("crest.svg") +
    '" alt="Relic Isles: Gem Quest">';
function tell(t: string) {
  const n = $("#toast");
  n.textContent = t;
  n.classList.add("show");
  clearTimeout(nt);
  nt = window.setTimeout(() => n.classList.remove("show"), 2800);
}
function write() {
  if (!save(storage, s))
    tell("Storage unavailable. Progress lasts for this session.");
}
function localize() {
  if (s.prefs.lang !== "fr") return;
  const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    n.nodeValue = french[n.nodeValue ?? ""] ?? n.nodeValue;
  }
}
const wallet = () =>
  '<div class="wallet">' +
  [
    ["heart", s.lives],
    ["coin", s.coins],
    ["gem0", s.gems],
  ]
    .map(
      ([i, v]) =>
        "<span>" +
        icon(String(i)) +
        '<b data-amount="' +
        i +
        '" aria-label="' +
        v +
        '">' +
        v +
        "</b></span>",
    )
    .join("") +
  "</div>";
const head = (t: string, back = "home", sub = "Relic Isles") =>
  '<header class="bar">' +
  btn(back, "‹", "round") +
  "<div>" +
  tag(sub) +
  "<h1>" +
  t +
  "</h1></div>" +
  wallet() +
  "</header>";
const seededAdventure = (q: Level, e: string) =>
  !e && q.id >= 1 && q.id <= 50 && campaign[q.id - 1]?.seed === q.seed;
const missionNames = {
  cage: "Rescue the creature",
  tower: "Topple the tower",
  fire: "Extinguish fire with Water",
  ward: "Break the ward",
  chain: "Break the chains",
  plate: "Activate switches",
  gate: "Open the gate",
  vault: "Open treasure vaults",
  crystal: "Break cursed crystals",
  bridge: "Rebuild the bridge",
  fountain: "Restore the fountain",
};
const missionMarks = {
  cage: "♧",
  tower: "♜",
  fire: "♨",
  ward: "⬡",
  chain: "∞",
  plate: "◉",
  gate: "▥",
  vault: "▣",
  crystal: "◇",
  bridge: "═",
  fountain: "≈",
};
const goalName = (g: Goal) =>
  g.k === "mission"
    ? missionNames[g.target ?? "cage"]
    : g.k === "score"
      ? "Score"
      : g.k === "guardian"
        ? guardians[world]
        : g.k === "collect"
          ? [
              "Pink diamonds",
              "Blue sapphires",
              "Golden amber",
              "Emerald leaves",
              "Purple amethysts",
              "Orange sunstones",
            ][g.c]
          : {
              break: "Break obstacles",
              relic: "Rescue relics",
              ice: "Clear frozen tiles",
              treasure: "Open treasure crates",
            }[g.k];
const goalIcon = (g: Goal) =>
  g.k === "mission"
    ? g.target === "fire"
      ? "gem1"
      : g.target === "tower"
        ? "tower"
        : g.target === "bridge"
          ? "bridge"
          : g.target === "fountain"
            ? "falls"
            : "chest"
    : ["guardian", "collect"].includes(g.k)
      ? "gem" + g.c
      : g.k === "score"
        ? "star"
        : g.k === "ice"
          ? "gem1"
          : "chest";
const btnTool = (p: Power, a: string) =>
  '<button class="tool ' +
  (pick === p || arm === p ? "chosen" : "") +
  '" data-a="' +
  a +
  ":" +
  p +
  '" aria-label="' +
  names[p] +
  '" title="' +
  names[p] +
  '" ' +
  (!s.stock[p] ? "disabled" : "") +
  ">" +
  icon(p) +
  "<sup>" +
  s.stock[p] +
  "</sup></button>";
function prep(n: Level, e = "") {
  assistedStart = false;
  l = n;
  ev = e;
  world = n.world;
  pick = null;
  screen("pre");
}
function onlineView() {
  if (!net.connected)
    return (
      '<p>Play offline at any time. Connect a game server for friend challenges, tournaments and cloud progress.</p><label>Server address<input id="endpoint" placeholder="https://your-game.example" value="' +
      esc(
        net.base ||
          (location.protocol.startsWith("http") ? location.origin : ""),
      ) +
      '"></label>' +
      green("connect", "Connect")
    );
  const fields =
      '<label>Explorer name<input id="nick" maxlength="26" value="' +
      esc(net.me?.name ?? "Explorer") +
      '"></label><label>Region<select id="region"><option value="GH">Ghana</option><option value="OTHER" ' +
      (net.me?.region === "OTHER" ? "selected" : "") +
      ">Other region</option></select></label>",
    auth =
      '<label>Account handle<input id="handle" autocomplete="username"></label><label>Password<input type="password" autocomplete="current-password" id="pass"></label>';
  if (!net.me)
    return (
      fields +
      auth +
      green("guest", "Continue as online guest") +
      btn("register", "Register", "soft wide") +
      btn("login", "Sign in", "soft wide")
    );
  return (
    "<p>" +
    esc(net.me.name) +
    " · " +
    esc(net.me.region) +
    " · " +
    Number(net.me.medals) +
    " tournament medals</p>" +
    green("rank", "Weekly tournament") +
    btn("leader", "Leaderboards", "purple wide") +
    btn("friends", "Friend challenges", "purple wide") +
    btn("crewView", "Crew expedition", "purple wide") +
    btn("cloud", "Cross-device save", "soft wide") +
    "<details><summary>Account & profile</summary>" +
    fields +
    btn("profileSave", "Update profile", "soft wide") +
    (!net.me.handle
      ? auth + btn("register", "Register this guest", "soft wide")
      : "") +
    btn("logout", "Sign out", "soft wide") +
    btn("deleteonline", "Delete online account", "text") +
    "</details>"
  );
}
function missionRows(
  items: ReturnType<typeof progressView>["missions"],
  action: "mission" | "pass",
) {
  return items
    .map((m) =>
      row(
        esc(m.name),
        m.progress + " / " + m.target + " · " + m.reward,
        btn(
          "progress:" + action + ":" + m.id,
          m.claimed ? "Claimed" : "Claim",
          "mini",
          !m.ready || m.claimed,
        ),
        "star",
      ),
    )
    .join("");
}
function screen(name: string) {
  const lastScreen = page;
  stopSceneMotion(app);
  stopLivingIsles(app);
  clearInterval(clock);
  clearTimeout(ht);
  board?.destroy();
  board = null;
  busy = false;
  sel = -1;
  focus = 0;
  page = name;
  app.dataset.page = name;
  app.dataset.theme = s.theme;
  app.classList.toggle("reduced", qualityFor(s.prefs) === "reduced");
  document.documentElement.lang = s.prefs.lang;
  const volcano =
    ["pre", "game", "win", "fail"].includes(name) &&
    !ev &&
    l.id === 45 &&
    !!l.mission;
  const artWorld = volcano ? 18 : world;
  app.style.setProperty(
    "--scene",
    'url("' +
      asset(
        (artWorld &&
        ["pre", "game", "win", "fail", "levels", "restore", "story"].includes(
          name,
        )
          ? "island" + artWorld
          : "lagoon") + ".webp",
      ) +
      '")',
  );
  const w = worlds[world],
    r = s.active;
  let h = "";
  switch (name) {
    case "splash":
      h =
        '<div class="splash">' +
        crest +
        '<div class="load"><i></i></div></div>';
      break;
    case "home": {
      refill(s);
      const v = r?.l ?? campaign[s.unlocked - 1];
      h =
        '<header class="homebar">' +
        btn(
          "profile",
          icon("compass") +
            "<span>" +
            tag("Explorer") +
            "<b>Rank " +
            (1 + Math.floor(s.xp / 150)) +
            "</b></span>",
          "profile",
        ) +
        "<div>" +
        wallet() +
        btn("settings", "⚙", "round") +
        '</div></header><div class="homebody"><div class="menu">' +
        crest +
        '<div class="actions">' +
        green(
          "play",
          '<span class="triangle"></span>' + (r ? "Resume" : "Play"),
        ) +
        '<div class="nav">' +
        [
          ["atlas", "compass", "Islands"],
          ["events", "star", "Events"],
          ["shop", "chest", "Shop"],
        ]
          .map(([a, i, t]) => btn(a, icon(i) + t, "purple"))
          .join("") +
        "</div>" +
        btn("camp", icon("temple") + "Explorer camp", "campbtn") +
        '</div></div><div class="voyage">' +
        pic("island" + v.world) +
        "<div>" +
        tag("Current voyage") +
        "<b>" +
        worlds[v.world] +
        "</b><small>Level " +
        v.id +
        " · " +
        sum(s) +
        " stars</small></div></div></div>";
      break;
    }
    case "atlas":
      h =
        head("Islands", "home", "Adventure atlas") +
        '<div class="atlas">' +
        worlds
          .map((n, i) =>
            btn(
              "island:" + i,
              '<img loading="lazy" src="' +
                asset("island" + i + ".webp") +
                '" alt=""><div>' +
                tag("Island " + String(i + 1).padStart(2, "0")) +
                "<h2>" +
                n +
                "</h2><small>" +
                icon(i * 50 < s.unlocked ? "star" : "lock") +
                (i * 50 < s.unlocked
                  ? Array.from(
                      { length: 50 },
                      (_, k) => s.stars[i * 50 + k + 1] ?? 0,
                    ).reduce((a, b) => a + b, 0) + " / 150"
                  : "Level " + (i * 50 + 1)) +
                "</small></div>",
              "isle",
              i * 50 >= s.unlocked,
            ),
          )
          .join("") +
        "</div>";
      break;
    case "levels": {
      const n = Array.from(
        { length: 50 },
        (_, i) => s.stars[world * 50 + 1 + i] ?? 0,
      ).reduce((a, b) => a + b, 0);
      h =
        head(w, "atlas", "Island " + (world + 1)) +
        '<div class="levelpanel"><div class="banner" style="background-image:linear-gradient(90deg,#132d43ed,transparent),url(' +
        asset("island" + world + ".webp") +
        ')"><div>' +
        tag("Island progress") +
        "<h2>" +
        n +
        " / 150 " +
        icon("star") +
        "</h2>" +
        meter(n, 150) +
        "</div>" +
        btn("restore", icon("temple"), "round") +
        '</div><div class="nodes">' +
        Array.from({ length: 50 }, (_, i) => {
          const id = world * 50 + i + 1;
          return btn(
            "level:" + id,
            (id > s.unlocked ? icon("lock") : "<b>" + id + "</b>") +
              stars(s.stars[id] ?? 0) +
              (id % 10 === 0 ? "<i>" + icon("chest") + "</i>" : ""),
            "node " + (id === s.unlocked ? "current" : ""),
            id > s.unlocked,
          );
        }).join("") +
        "</div></div>";
      break;
    }
    case "pre": {
      const story = seededAdventure(l, ev) ? adventureMission(l.id) : undefined;
      const workshop = ev === "Workshop playtest";
      const lockedGear = workshop || !!l.mission?.noAssists;
      const track = seededAdventure(l, ev);
      const scoreTarget = l.goals.flat().find((g) => g.k === "score");
      h =
        head(
          ev || "Level " + l.id,
          workshop ? "workshop" : ev ? "modes" : "levels",
          w,
        ) +
        panel(
          story ? esc(story.title) : "Expedition goals",
          (story
            ? '<p class="mission-teach">' + esc(story.description) + "</p>"
            : "") +
            (workshop
              ? '<p class="mission-teach">Practice only. No lives, boosters, coins or campaign progress are spent or earned.</p>'
              : "") +
            (workshop ? "" : stars(s.stars[l.id] ?? 0)) +
            '<div class="numbers"><span><b>' +
            l.moves +
            "</b>Moves</span><span><b>" +
            (scoreTarget?.n ?? l.goals.length) +
            (scoreTarget
              ? "</b>Score target"
              : "</b>" + (l.goals.length === 1 ? "Stage" : "Stages")) +
            "</span></div>" +
            l.goals
              .map(
                (gs, i) =>
                  (l.goals.length > 1
                    ? tag(
                        "Stage " +
                          (i + 1) +
                          (story?.stageTitles?.[i]
                            ? " · " + esc(story.stageTitles[i])
                            : ""),
                      )
                    : "") +
                  gs
                    .map((g) => row(goalName(g), "", String(g.n), goalIcon(g)))
                    .join(""),
              )
              .join("") +
            "<p>" +
            (l.id === 1
              ? "Swap the top sapphire with the pink diamond below."
              : ev === "Guardian trial" || ev === "Boss rush"
                ? "Match the displayed weakness to advance. Direct matches cast elemental powers. Ice can stop a hazard."
                : ev === "Timed"
                  ? "75 seconds. The clock continues while away."
                  : l.terrain.length
                    ? "Terrain · " + l.terrain.map((t) => t[0]).join(", ")
                    : "Match three gems of the same shape.") +
            "</p>" +
            (lockedGear
              ? ""
              : '<div class="adventure-onboard"><label>Bring a companion<select id="take-companion">' +
                allies
                  .map(
                    (a, i) =>
                      '<option value="' +
                      i +
                      '" ' +
                      (s.ally === i ? "selected " : "") +
                      (totalStars(s) < a.cost ? "disabled" : "") +
                      ">" +
                      esc(a.n) +
                      "</option>",
                  )
                  .join("") +
                "</select></label>" +
                (track && canAssist(l.id, s.adventureTraining)
                  ? btn(
                      "assisttoggle",
                      assistedStart
                        ? "Extra 3 moves selected"
                        : "Try 3 free extra moves",
                      "soft " + (assistedStart ? "chosen" : ""),
                    )
                  : "") +
                '</div><h3>Select a booster</h3><div class="tools">' +
                powers.map((k) => btnTool(k, "pick")).join("") +
                "</div><small>" +
                (pick ? names[pick] : "Optional") +
                "</small>") +
            (track
              ? '<p class="mission-teach">Optional: finish with 3 moves left, without boosts or coaching, to earn a Trail Tactic bonus.</p>'
              : "") +
            green("start", "Play"),
        );
      break;
    }
    case "game":
      h =
        '<header class="gamebar">' +
        btn("pause", "Ⅱ", "round") +
        "<div>" +
        tag(w) +
        "<h2>" +
        esc(
          ev ||
            (l.mission
              ? "Level " + l.id + " · " + l.mission.title
              : "Level " + l.id),
        ) +
        "</h2></div>" +
        btn("gsettings", "⚙", "round") +
        '</header><div class="gamewrap"><div id="hud"></div><div id="board" role="application" tabindex="0" aria-label="Use arrow keys and Enter to select gems"><div id="combo"></div><div id="mission-layer" class="mission-layer" aria-hidden="true"></div></div><div id="inventory"></div><div id="info" aria-live="polite"></div></div>';
      break;
    case "pause":
      h =
        head("Paused", "resume") +
        panel(
          "Expedition paused",
          icon("compass") +
            green("resume", "Resume") +
            btn("home", "Save & exit", "purple wide") +
            btn("leave", "Abandon puzzle", "soft wide"),
        );
      break;
    case "leave":
      h =
        head("Leave this puzzle?", "pause") +
        panel(
          "End attempt",
          "<p>Leaving clears this attempt." +
            (r?.event ? "" : " It costs one life.") +
            "</p>" +
            green("resume", "Keep playing") +
            btn("quit", "Leave puzzle", "soft wide"),
        );
      break;
    case "win":
      if (result)
        h =
          head(
            "Expedition complete",
            ev === "Workshop playtest" ? "workshop" : ev ? "modes" : "levels",
          ) +
          panel(
            "Level complete!",
            '<div class="bigstars">' +
              stars(result.stars) +
              "</div>" +
              icon("chest") +
              "<h2>" +
              result.score.toLocaleString() +
              "</h2><small>Final score</small><p>" +
              icon("coin") +
              " +" +
              result.coins +
              " " +
              icon("gem0") +
              " +" +
              result.gems +
              "</p>" +
              (result.chest
                ? "<p>Milestone chest · mystery booster earned</p>"
                : "") +
              (result.tactic
                ? "<p>Trail Tactic completed · 5 bonus coins</p>"
                : "") +
              (result.phoenix
                ? "<p>Phoenix rescued · 20 bonus coins</p>"
                : "") +
              green(
                "next",
                ["Endless", "Survival"].includes(ev)
                  ? "Next wave"
                  : ev
                    ? "Back to modes"
                    : l.id === 1000
                      ? "Island atlas"
                      : "Next level",
              ) +
              btn("replay", "Replay", "soft wide"),
          );
      break;
    case "fail":
      if (r)
        h =
          head("Out of moves", "quit") +
          panel(
            "Expedition report",
            "<h2>" +
              r.score +
              " points</h2>" +
              r.l.goals[r.stage]
                .map((g, i) =>
                  row(
                    goalName(g),
                    "",
                    r.progress[i] + " / " + g.n,
                    goalIcon(g),
                  ),
                )
                .join("") +
              (!ev
                ? green(
                    "extra",
                    "5 extra moves · 40 coins",
                    r.extra || s.coins < 40,
                  )
                : "") +
              btn("retry", "Retry", "purple wide") +
              btn("quit", "Return to map", "soft wide"),
          );
      break;
    case "minigames":
      h =
        head("Trail challenges", "camp") +
        panel("Off the beaten path", '<div id="mini-host"></div>');
      break;
    case "workshop":
      h =
        head("Level workshop", "camp") +
        panel(
          "Offline designer",
          "<p>Build a puzzle, validate it, then play it without spending lives or earning campaign rewards.</p>" +
            '<div id="workshop-host"></div>',
        );
      break;
    case "camp":
      h =
        head("Explorer camp") +
        panel(
          "The expedition",
          [
            [
              "journal",
              "Story journal",
              s.chapters.length + " chapters read",
              "compass",
            ],
            [
              "restore",
              "Island restoration",
              sum(s) - s.spent + " stars available",
              "temple",
            ],
            ["allies", "Companions", allies[s.ally].n, "garden"],
            [
              "minigames",
              "Trail mini-games",
              "Memory, locks and light puzzles",
              "compass",
            ],
            [
              "workshop",
              "Level workshop",
              "Create, validate and playtest a custom puzzle",
              "temple",
            ],
            [
              "relicvault",
              "Relic vault & workshop",
              "Collect, equip and craft from expedition fragments",
              "chest",
            ],
            [
              "modes",
              "Puzzle modes",
              "Guardian trials, treasure hunts and replayable puzzles",
              "gem1",
            ],
            [
              "rewards",
              "Reward collection",
              "Achievements and seasonal supplies",
              "chest",
            ],
            [
              "online",
              "Online expeditions",
              "Friends, tournaments and cloud saves",
              "lightning",
            ],
          ]
            .map(([a, n, d, i]) => row(n, d, btn(a, "Open"), i))
            .join(""),
        );
      break;
    case "journal":
      h =
        head("Story journal", "camp") +
        panel(
          "The broken compass",
          worlds
            .map((n, i) =>
              row(
                "Chapter " + (i + 1) + " · " + n,
                relics[i],
                btn(
                  "chapter:" + i,
                  i * 50 >= s.unlocked
                    ? "Locked"
                    : s.chapters.includes(i)
                      ? "Reread"
                      : "Read",
                  "soft",
                  i * 50 >= s.unlocked,
                ),
                i * 50 < s.unlocked ? "compass" : "lock",
              ),
            )
            .join(""),
        );
      break;
    case "story": {
      const text =
        beat === 0
          ? clues[world]
          : beat === 1
            ? "The compass points to the " +
              relics[world] +
              ". If we restore this island, will its guardian remember us?"
            : s.stars[(world + 1) * 50]
              ? "You won my trial. The " +
                relics[world] +
                " is yours. " +
                (town(s, world).ranks[2]
                  ? "Its temple keeps these shores safe."
                  : "Give it a home in the temple.")
              : "Win my trial. Return the " +
                relics[world] +
                " to its shrine, and I will let this island wake.";
      h =
        head("Chapter " + (world + 1), "journal", w) +
        panel(
          relics[world],
          '<div class="storyshot">' +
            pic("island" + world) +
            pic(
              beat === 0 ? "ally5" : beat === 1 ? "ally4" : "island" + world,
              "speaker",
            ) +
            '</div><div class="dialog">' +
            tag(
              ["Ama · Navigator", "You · Relic keeper", guardians[world]][beat],
            ) +
            "<p>" +
            text +
            "</p></div>" +
            green("storynext", beat === 2 ? "Record discovery" : "Continue"),
        );
      break;
    }
    case "restore": {
      const t = town(s, world),
        coords = [
          [23, 74],
          [61, 66],
          [45, 43],
          [78, 47],
          [19, 43],
          [62, 26],
        ];
      h =
        head("Island restoration", "camp", w) +
        panel(
          "Restore the island",
          '<label>Island<select id="which">' +
            worlds
              .map((n, i) =>
                i * 50 < s.unlocked
                  ? '<option value="' +
                    i +
                    '" ' +
                    (i === world ? "selected" : "") +
                    ">" +
                    n +
                    "</option>"
                  : "",
              )
              .join("") +
            '</select></label><div class="vista" data-decor="' +
            t.decor +
            '" style="--image:url(' +
            asset("island" + world + ".webp") +
            ");--sat:" +
            (0.63 + Math.min(1, t.ranks.reduce((a, b) => a + b, 0) / 6) * 0.5) +
            '"><div></div>' +
            t.ranks
              .map((n, i) =>
                n
                  ? '<i style="left:' +
                    coords[i][0] +
                    "%;top:" +
                    coords[i][1] +
                    "%;scale:" +
                    (1 + n * 0.13) +
                    '">' +
                    icon(siteIcons[i]) +
                    "<sup>" +
                    n +
                    "</sup></i>"
                  : "",
              )
              .join("") +
            (t.ranks.some(Boolean)
              ? '<i style="left:12%;top:62%">' +
                icon(
                  t.decor === "Fern"
                    ? "garden"
                    : t.decor === "Coral"
                      ? "gem5"
                      : "gem4",
                ) +
                "</i>"
              : "") +
            "</div><p>" +
            icon("star") +
            " " +
            (sum(s) - s.spent) +
            " spendable stars</p>" +
            sites
              .map((n, i) => {
                const rank = t.ranks[i],
                  coins = 10 + 3 * i + 15 * rank;
                return row(
                  n,
                  "Rank " + rank + " / 3",
                  btn(
                    "build:" + i,
                    rank === 3
                      ? "Restored"
                      : rank + 1 + " ★ · " + coins + " coins",
                    "mini",
                    rank === 3 ||
                      sum(s) - s.spent < rank + 1 ||
                      s.coins < coins,
                  ),
                  siteIcons[i],
                );
              })
              .join("") +
            '<h3>Decorations</h3><div class="choices">' +
            ["Fern", "Coral", "Moonstone"]
              .map((k) =>
                btn(
                  "decor:" + k,
                  k,
                  "soft " + (t.decor === k ? "chosen" : ""),
                  !t.ranks.some(Boolean),
                ),
              )
              .join("") +
            "</div>",
        );
      break;
    }
    case "allies": {
      const progression = progressView(s);
      h =
        head("Companion grove", "camp") +
        panel(
          "Magical companions",
          btn("care:" + s.ally, "Companion caretaker", "purple wide") +
            allies
              .map(
                (a, i) =>
                  "<article>" +
                  pic("ally" + i, "portrait") +
                  "<div><h3>" +
                  a.n +
                  "</h3><small>" +
                  [
                    "Blast a 3 × 3 area.",
                    "Clear the selected jewel color.",
                    "Strike up to four obstacle tiles.",
                    "Clear a row and column.",
                    "Reveal three possible swaps.",
                  ][i] +
                  " Cooldown " +
                  companionCooldown(s, i) +
                  " moves.</small>" +
                  '<p class="feature-caption">' +
                  esc(
                    progression.companions[i].rarity +
                      " · " +
                      progression.companions[i].title,
                  ) +
                  " · " +
                  progression.companions[i].xp +
                  " XP</p><div>" +
                  btn(
                    "equip:" + i,
                    s.ally === i
                      ? "Equipped"
                      : sum(s) < a.cost
                        ? a.cost + " stars"
                        : "Equip",
                    "soft",
                    s.ally === i || sum(s) < a.cost,
                  ) +
                  btn(
                    "up:" + i,
                    s.up[i] === 3
                      ? "Max rank"
                      : "Rank " + s.up[i] + " · " + s.up[i] * 40 + " coins",
                    "mini",
                    sum(s) < a.cost || s.up[i] === 3 || s.coins < s.up[i] * 40,
                  ) +
                  btn(
                    "progress:evolve:" + i,
                    progression.companions[i].cost > 0
                      ? "Evolve · " + progression.companions[i].cost + " XP"
                      : "Fully evolved",
                    "mini",
                    !progression.companions[i].ready,
                  ) +
                  btn(
                    "care:" + i,
                    "Care & accessories",
                    "mini",
                    !progression.care[i].unlocked,
                  ) +
                  "</div></div></article>",
              )
              .join(""),
        );
      break;
    }
    case "companioncare": {
      const p = progressView(s),
        c = p.care[careIndex],
        a = allies[careIndex],
        wear = c.accessories.find((x) => x.equipped);
      h =
        head(esc(a.n), "allies", "Companion care") +
        panel(
          "Caretaker's camp",
          '<div class="living-care-portrait">' +
            pic("ally" + careIndex, "portrait") +
            (wear
              ? '<i aria-label="' +
                esc(wear.label) +
                '">' +
                esc(wear.symbol) +
                "</i>"
              : "") +
            "</div>" +
            "<p>Training " +
            esc(c.training) +
            " · " +
            p.materials +
            " fragments</p>" +
            row(
              "Feed companion",
              c.fed
                ? "Fed today"
                : c.feedXP + " XP for " + c.foodCost + " fragments",
              btn(
                "progress:feed:" + careIndex,
                c.fed ? "Fed" : "Feed",
                "mini",
                !c.canFeed,
              ),
              "gem3",
            ) +
            row(
              "Trail drill",
              esc(c.trainingGoal),
              btn(
                "progress:train:" + careIndex,
                c.training === "active"
                  ? "Active"
                  : c.training === "completed"
                    ? "Complete"
                    : "Start",
                "mini",
                !c.canTrain,
              ),
              "compass",
            ) +
            row(
              "Habitat · Rank " + c.habitat.rank,
              esc(c.habitat.description),
              btn(
                "progress:habitat:" + careIndex,
                c.habitat.cost ? "Upgrade · " + c.habitat.cost : "Max",
                "mini",
                !c.habitat.ready,
              ),
              "garden",
            ),
        ) +
        panel(
          "Accessories",
          c.accessories
            .map((x) =>
              row(
                esc(x.symbol + " " + x.label),
                "Cosmetic · no competitive effect",
                btn(
                  "progress:" +
                    (x.owned ? "equipAccessory:" : "buyAccessory:") +
                    careIndex +
                    "-" +
                    x.id,
                  x.equipped
                    ? "Unequip"
                    : x.owned
                      ? "Equip"
                      : "Unlock · " + x.cost,
                  "mini",
                  !c.unlocked || (!x.owned && p.materials < x.cost),
                ),
                "gem4",
              ),
            )
            .join(""),
        );
      break;
    }
    case "relicvault": {
      const p = progressView(s);
      h =
        head("Relic vault", "camp") +
        panel(
          "Expedition discoveries",
          '<p class="feature-caption">' +
            p.materials +
            " crafting fragments · Treasure rank " +
            p.treasureRank +
            " · " +
            p.treasureClears +
            " treasure hunts cleared</p>" +
            p.relics
              .map((r) =>
                row(
                  esc(r.name),
                  esc(r.description) + " · Rank " + r.level,
                  '<div class="feature-actions">' +
                    btn(
                      "progress:relic:" + r.id,
                      r.cost > 0
                        ? (r.level ? "Upgrade" : "Discover") + " · " + r.cost
                        : "Max rank",
                      "mini",
                      !(r.cost > 0 && p.materials >= r.cost),
                    ) +
                    btn(
                      "progress:equipRelic:" + r.id,
                      r.equipped ? "Equipped" : "Equip",
                      "mini",
                      !r.level || r.equipped,
                    ) +
                    "</div>",
                  "chest",
                ),
              )
              .join(""),
        ) +
        panel(
          "Booster workshop",
          p.recipes
            .map((r) =>
              row(
                esc(r.name),
                esc(r.description),
                btn(
                  "progress:craft:" + r.id,
                  "Craft · " + r.cost,
                  "mini",
                  p.materials < r.cost,
                ),
                "blast",
              ),
            )
            .join(""),
        );
      break;
    }
    case "modes":
      h =
        head("Puzzle modes", "camp") +
        panel(
          "Choose an expedition",
          '<label>Difficulty<select id="difficulty">' +
            ["Relaxed", "Explorer", "Expert"]
              .map(
                (n, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  (i === diff ? "selected" : "") +
                  ">" +
                  n +
                  "</option>",
              )
              .join("") +
            '</select></label><label>Expedition seed<input id="seed" type="number" min="1" max="10000000" value="' +
            seed +
            '"></label>' +
            modes
              .map((m, i) =>
                row(
                  m,
                  isExpansionMode(m)
                    ? expansionModeDetails[m].description
                    : [
                        "1,000 campaign levels",
                        "Continue through new boards",
                        "Finish in 75 seconds",
                        "Open buried crates",
                        "Carry moves into the next wave",
                        "Match the guardian’s gem color",
                        "One puzzle each UTC day",
                        "Complete a short move budget",
                        "Choose a seed and difficulty",
                        "Break the ward, then strike the core. Elemental spells and hazards activate automatically.",
                        "Face three guardian phases in one run.",
                        "No timer, plus a forgiving move budget.",
                      ][i],
                  btn("mode:" + i, "Play", "mini"),
                  isExpansionMode(m)
                    ? expansionModeDetails[m].icon
                    : [
                        "compass",
                        "gem4",
                        "lightning",
                        "chest",
                        "heart",
                        "blast",
                        "star",
                        "moves",
                        "shuffle",
                        "temple",
                        "blast",
                        "garden",
                      ][i],
                ),
              )
              .join(""),
        );
      break;
    case "events": {
      const p = progressView(s);
      h =
        head("Events") +
        panel(
          "Island events",
          [
            ["Daily puzzle", "Daily challenge"],
            ["Weekly hunt", "Weekly treasure hunt"],
            ["Weekly challenge", "Weekly rotating challenge"],
            ["Island challenge", "Island guardian trial"],
            ["Limited moves", "Crystal rush"],
          ]
            .map(([k, t]) =>
              row(
                t,
                k === "Weekly hunt" ||
                  k === "Island challenge" ||
                  k === "Weekly challenge"
                  ? "Changes each Monday"
                  : "Changes daily",
                btn("event:" + k, "Play", "mini"),
                "chest",
              ),
            )
            .join("") +
            row(
              "Daily supplies",
              s.streak + " day streak",
              btn("award:daily", "Claim", "mini", s.lastDay >= day()),
              "coin",
            ),
        );
      h +=
        panel(
          "Seven-day login track",
          '<p class="feature-caption">Today: day ' +
            p.loginDay +
            ' · claim Daily supplies above.</p><div class="living-login">' +
            p.loginTrack
              .map(
                (x) =>
                  '<span class="' +
                  (x.current ? "today" : "") +
                  " " +
                  (x.claimed ? "claimed" : "") +
                  '"><b>' +
                  x.day +
                  "</b><small>" +
                  esc(x.reward) +
                  "</small></span>",
              )
              .join("") +
            "</div>",
        ) +
        panel(
          "Winning streak",
          "<p>Current " +
            p.winningStreak.current +
            " · Best " +
            p.winningStreak.best +
            "</p>" +
            p.winningStreak.milestones
              .map((x) =>
                row(
                  x.target + " new clears",
                  esc(x.reward),
                  x.claimed ? "Earned" : "One-time",
                  "star",
                ),
              )
              .join(""),
        ) +
        panel(
          "Seasonal expedition",
          row(
            esc(p.seasonChallenge),
            p.seasonChallengeCleared
              ? "First-clear reward earned"
              : "A new challenge each UTC month",
            btn(
              "seasonexpedition",
              p.seasonChallengeCleared ? "Replay" : "Explore",
              "mini",
            ),
            "compass",
          ),
        ) +
        panel("Expedition missions", missionRows(p.missions, "mission")) +
        panel(
          "Free adventure track",
          '<p class="feature-caption">Season: ' +
            esc(p.season) +
            "</p>" +
            missionRows(p.pass, "pass"),
        );
      break;
    }
    case "shop":
      h =
        head("Shop") +
        panel(
          "Island provisions",
          row(
            "Daily supply chest",
            "Coins and a hammer",
            btn(
              "award:daily",
              s.lastDay >= day() ? "Claimed" : "Claim",
              "mini",
              s.lastDay >= day(),
            ),
            "chest",
          ) +
            [...powers, "life", "pouch", "Lagoon", "Amethyst", "Sunset"]
              .map((k) => {
                const theme = ["Lagoon", "Amethyst", "Sunset"].includes(k);
                return row(
                  theme
                    ? k + " theme"
                    : k === "life"
                      ? "One life"
                      : k === "pouch"
                        ? "Three gems"
                        : names[k as Power],
                  theme
                    ? "Cosmetic palette"
                    : k === "pouch"
                      ? "Earned currency"
                      : k === "life"
                        ? "Restore a life"
                        : "Inventory · " + s.stock[k as Power],
                  btn(
                    "buy:" + k,
                    theme
                      ? s.theme === k
                        ? "Equipped"
                        : s.themes.includes(k)
                          ? "Equip"
                          : "6 gems"
                      : (k === "life"
                          ? 25
                          : k === "pouch"
                            ? 60
                            : ["hammer", "shuffle"].includes(k)
                              ? 20
                              : 35) + " coins",
                    "mini",
                    (theme && s.theme === k) || (k === "life" && s.lives === 5),
                  ),
                  theme
                    ? "gem4"
                    : k === "life"
                      ? "heart"
                      : k === "pouch"
                        ? "gem0"
                        : k,
                );
              })
              .join(""),
        );
      break;
    case "rewards":
      h =
        head("Reward collection", "camp") +
        panel(
          "Expedition rewards",
          row(
            "Daily supply chest",
            s.streak + " day streak",
            btn(
              "award:daily",
              s.lastDay >= day() ? "Claimed" : "Claim",
              "mini",
              s.lastDay >= day(),
            ),
            "chest",
          ) +
            row(
              "Seasonal voyage",
              "Win three levels this month",
              btn(
                "award:season",
                s.claims["season-" + s.season] ? "Claimed" : "Claim",
                "mini",
                s.season !== day().slice(0, 7) ||
                  s.seasonWins < 3 ||
                  s.claims["season-" + s.season],
              ),
              "gem0",
            ) +
            medals
              .map((n, i) =>
                row(
                  n,
                  [
                    "Win a puzzle",
                    "Reach a three-wave cascade",
                    "Restore a structure",
                    "Complete an island",
                    "Collect 100 stars",
                  ][i],
                  btn(
                    "award:" + i,
                    s.claims["medal-" + i] ? "Claimed" : "Claim",
                    "mini",
                    !eligible(s, i) || s.claims["medal-" + i],
                  ),
                  eligible(s, i) ? "star" : "lock",
                ),
              )
              .join(""),
        );
      break;
    case "profile":
      h =
        head("Player profile") +
        panel(
          "Explorer rank " + (1 + Math.floor(s.xp / 150)),
          meter(s.xp % 150, 150) +
            "<p>" +
            s.xp +
            " XP · " +
            sum(s) +
            " stars</p>" +
            row("Puzzles won", "", String(s.stats.wins), "star") +
            row("Best score", "", String(s.stats.best), "gem1") +
            row("Best cascade", "", String(s.stats.combo), "blast") +
            "<p>" +
            s.themes.join(" · ") +
            "</p>" +
            btn("rewards", "Achievements", "purple wide"),
        );
      break;
    case "settings":
      h =
        head("Settings", previous) +
        panel(
          "Preferences",
          Object.entries({
            music: "Music",
            sound: "Sound effects",
            vibration: "Vibration",
            reduced: "Reduced effects",
            labels: "Shape labels",
            screenShake: "Screen shake",
          })
            .map(([k, t]) =>
              row(
                t,
                "",
                '<button aria-label="' +
                  t +
                  '" role="switch" aria-checked="' +
                  (k === "screenShake"
                    ? s.prefs.screenShake !== false
                    : !!s.prefs[k as keyof typeof s.prefs]) +
                  '" class="switch" data-a="toggle:' +
                  k +
                  '"><i></i></button>',
              ),
            )
            .join("") +
            row(
              "Language",
              "",
              btn("lang", s.prefs.lang === "en" ? "English" : "Français"),
            ) +
            '<label for="graphics">Graphics quality<select id="graphics">' +
            graphics
              .map(
                (v) =>
                  '<option value="' +
                  v +
                  '" ' +
                  (v === selectedQuality(s.prefs) ? "selected" : "") +
                  ">" +
                  {
                    ultra: "Ultra",
                    high: "High",
                    medium: "Balanced",
                    low: "Low",
                    battery: "Battery saver",
                  }[v] +
                  "</option>",
              )
              .join("") +
            '</select></label><p class="feature-caption">Reduced effects also honors your device’s reduced-motion setting.</p>' +
            (
              [
                ["musicVolume", "Music volume"],
                ["effectVolume", "Sound effect volume"],
                ["hapticStrength", "Vibration strength"],
              ] as const
            )
              .map(
                ([k, title]) =>
                  '<label for="' +
                  k +
                  '">' +
                  title +
                  ' <output id="' +
                  k +
                  '-out">' +
                  (s.prefs[k] ?? 100) +
                  '%</output><input id="' +
                  k +
                  '" type="range" min="0" max="100" step="5" value="' +
                  (s.prefs[k] ?? 100) +
                  '"></label>',
              )
              .join("") +
            btn("help", "How to play & support", "soft wide") +
            btn("privacy", "Privacy", "soft wide") +
            btn("bugreport", "Export bug report", "soft wide") +
            btn("reset", "Reset progress", "text"),
        );
      break;
    case "bugreport":
      h =
        head("Export bug report", "settings") +
        panel(
          "Private diagnostic file",
          '<p>Nothing is sent automatically. The file includes your notes, game version, screen size, graphics settings, current level and coarse gameplay counters. It does not contain account details, currency, or the save file.</p><label>What happened?<textarea id="diagnostic-note" maxlength="500" rows="4" placeholder="Steps to reproduce"></textarea></label>' +
            green("save-diagnostic", "Download JSON"),
        );
      break;
    case "help":
    case "privacy":
    case "reset":
      h =
        head(
          name === "reset"
            ? "Reset progress?"
            : name === "help"
              ? "How to play"
              : "Privacy",
          "settings",
        ) +
        panel(
          name === "reset"
            ? "Erase device progress?"
            : name === "help"
              ? "Field guide"
              : "Privacy",
          name === "reset"
            ? "<p>Erase the local campaign, inventory and active attempt?</p>" +
                green("settings", "Keep my progress") +
                btn("erase", "Erase my progress", "soft wide")
            : name === "privacy"
              ? "<p>Your guest progress stays on this device. Connecting to a server shares your online profile and submitted moves. Cloud saves upload when you choose Upload. No ad SDK or real-money checkout runs in this edition.</p>"
              : '<p>Swipe or tap neighbors. Match four for a stripe, five for a prism, and an L or T for a blast. Swap two specials for a stronger effect. Keyboard: arrows, Enter, H for hints and Escape to pause.</p><p>Ice needs a direct hit. Crates, relics, stone, chains, statues and crystals also take adjacent hits. Vines spread every third move. Lava drains a move every fourth turn. Portals exchange gems and travel.</p><p>Lives recover every 15 minutes. Spend stars and coins at camp. Lifetime stars unlock companions even after construction.</p><h3>Guardian Trial elements</h3><ul class="element-guide">' +
                elements
                  .map(
                    (e, i) =>
                      "<li>" +
                      icon("gem" + i) +
                      "<b>" +
                      esc(e.name) +
                      "</b> " +
                      esc(e.description) +
                      "</li>",
                  )
                  .join("") +
                "</ul>",
        );
      break;
    case "online":
      h =
        head("Online expeditions", "camp") +
        panel("Navigator network", onlineView());
      break;
    case "deleteonline":
      h =
        head("Delete online account?", "online") +
        panel(
          "Permanently remove online data",
          net.me
            ? "<p>This deletes your profile, cloud save and online scores. Your offline campaign is kept.</p>" +
                (net.me.handle
                  ? '<label>Current password<input type="password" id="pass" autocomplete="current-password"></label>'
                  : "") +
                btn("deleteaccount", "Delete online account", "soft wide") +
                green("online", "Keep account")
            : "<p>No online account is signed in.</p>" +
                green("online", "Go back"),
        );
      break;
    case "friends":
      h =
        head("Friend challenge", "online") +
        panel(
          "Challenge a friend",
          '<p>Share a code to play the same puzzle.</p><label>Challenge code<input id="code" maxlength="10" value="' +
            esc(net.code) +
            '"></label>' +
            green("newcode", "Create challenge") +
            btn("friendplay", "Play this code", "purple wide") +
            btn("friendboard", "Challenge scores", "soft wide"),
        );
      break;
    case "crew":
      h =
        head("Crew expedition", "online") +
        panel(
          "Weekly co-op Guardian",
          crew
            ? "<h3>" +
                esc(crew.name) +
                "</h3><p>Invite code <strong>" +
                esc(crew.code) +
                "</strong> · " +
                crew.members +
                " members</p><p>" +
                crew.damage.toLocaleString() +
                " / " +
                crew.target.toLocaleString() +
                " damage · " +
                crew.contributors +
                " contributors</p>" +
                meter(crew.damage, crew.target) +
                "<p>Your contribution: " +
                crew.ownDamage.toLocaleString() +
                (crew.cleared
                  ? " · Guardian defeated this week"
                  : " · Requires at least two contributors") +
                "</p>" +
                green("crewplay", "Play verified co-op puzzle") +
                btn("crewLeavePrompt", "Leave crew", "text")
            : "<p>Create a crew, or join with a friend’s invite code. Finished verified puzzles deal damage to a shared Guardian.</p>" +
                '<label>Crew name<input id="crewname" maxlength="32"></label>' +
                green("crewCreate", "Create crew") +
                '<label>Invite code<input id="crewcode" maxlength="10"></label>' +
                btn("crewJoin", "Join crew", "soft wide"),
        );
      break;
    case "crewLeavePrompt":
      h =
        head("Leave this crew?", "crew") +
        panel(
          "Crew membership",
          "<p>You will need an invite code to rejoin.</p>" +
            btn("crewLeave", "Leave crew", "soft wide") +
            green("crew", "Stay in crew"),
        );
      break;
    case "leader":
      h =
        head("Leaderboards", "online") +
        panel(
          net.code ? "Friend challenge" : "Weekly tournament",
          '<div class="choices">' +
            btn(
              "region:all",
              "Global",
              "soft " + (!net.region ? "chosen" : ""),
            ) +
            btn(
              "region:GH",
              "Ghana",
              "soft " + (net.region === "GH" ? "chosen" : ""),
            ) +
            btn(
              "region:OTHER",
              "Other regions",
              "soft " + (net.region === "OTHER" ? "chosen" : ""),
            ) +
            "</div><p>" +
            esc(net.code || "Week of " + week()) +
            "</p>" +
            (net.selfRank
              ? "<p>Your rank: #" +
                net.selfRank.rank +
                " · " +
                net.selfRank.score.toLocaleString() +
                " points</p>"
              : "") +
            (net.rows.length
              ? net.rows
                  .map((v, i) =>
                    row(
                      i + 1 + ". " + esc(v.name),
                      esc(v.region),
                      String(Number(v.score)),
                      "star",
                    ),
                  )
                  .join("")
              : "<p>No scores submitted yet.</p>"),
        );
      break;
    case "cloud":
      h =
        head("Cross-device save", "online") +
        panel(
          "Cloud progress",
          "<p>Device · level " +
            s.unlocked +
            " · " +
            sum(s) +
            " stars</p><p>Cloud · " +
            (cloud?.save ? "level " + cloud.save.unlocked : "Empty") +
            " · revision " +
            Number(cloud?.revision ?? 0) +
            "</p>" +
            green("upload", "Upload this device") +
            btn(
              "restorecloud",
              "Restore cloud save",
              "purple wide",
              !cloud?.save,
            ),
        );
      break;
    case "restorecloud":
      h =
        head("Restore cloud save?", "cloud") +
        panel(
          "Replace device progress",
          "<p>This replaces your current local progress with the cloud snapshot.</p>" +
            green("download", "Restore cloud save") +
            btn("cloud", "Cancel", "soft wide"),
        );
      break;
    case "submit":
      h =
        head("Ranked result", "pause") +
        panel(
          "Verify your score",
          "<p>Send your move replay to the tournament server.</p>" +
            green("send", "Submit replay") +
            btn("quit", "Discard attempt", "soft wide"),
        );
      break;
    case "verified":
      h =
        head("Verified result", "online") +
        panel(
          "Score recorded",
          icon("star") +
            "<h2>" +
            verified.toLocaleString() +
            "</h2>" +
            (verifiedKind === "crew"
              ? green("crewView", "Back to Crew")
              : green("scores", "View leaderboard")),
        );
      break;
  }
  app.innerHTML =
    '<div class="ambient"></div><div class="stage">' + h + "</div>";
  if (name === "restore")
    $("#which").onchange = (e) => {
      world = +(e.target as HTMLSelectElement).value;
      screen("restore");
    };
  if (name === "minigames")
    mountMiniGames($("#mini-host"), {
      seed: (hash(day()) % 90000) + 1,
      reduced: qualityFor(s.prefs) === "reduced",
    });
  if (name === "workshop")
    mountWorkshop($("#workshop-host"), {
      reduced: qualityFor(s.prefs) === "reduced",
      onPlay(level) {
        if (s.active) {
          tell("Finish or abandon the current attempt first.");
          return;
        }
        wave = 1;
        prep(level, "Workshop playtest");
      },
    });
  if (name === "pre") {
    const companion = $("#take-companion") as HTMLSelectElement | null;
    if (companion)
      companion.onchange = () => {
        const id = Number(companion.value);
        if (allies[id] && totalStars(s) >= allies[id].cost) {
          s.ally = id;
          write();
        }
      };
  }
  for (const [k, v] of Object.entries({
    heart: s.lives,
    coin: s.coins,
    gem0: s.gems,
  })) {
    const el = app.querySelector<HTMLElement>('[data-amount="' + k + '"]');
    if (el) animateAmount(el, lastWallet[k] ?? v, v, s.prefs);
    lastWallet[k] = v;
  }
  if (name !== lastScreen && ["atlas", "pre", "story"].includes(name))
    sound.play("portal");
  if (name !== lastScreen && name === "home" && lastScreen !== "splash")
    sound.music(0);
  if (name === "game") launch();
  transition(app, name, lastScreen, s.prefs);
  const motion = {
    reduced: qualityFor(s.prefs) === "reduced",
    quality: selectedQuality(s.prefs),
  };
  mountSceneMotion(app, name, {
    ...motion,
    world,
    unlocked: s.unlocked,
    storyBeat: beat,
    companionSrc: asset("ally" + s.ally + ".webp"),
    skipStory: true,
  });
  mountLivingIsles(app, { world: artWorld, page: name, prefs: s.prefs });
  mountPresentation(app, name, motion, {
    score: name === "win" ? result?.score : undefined,
    portrait: asset("ally" + s.ally + ".webp"),
  });
  if (
    name === "game" &&
    r &&
    guardianPhase(r) &&
    r.turn === 0 &&
    lastScreen !== "pause"
  )
    guardianCue(app, "entrance", guardianPhase(r)!.title, s.prefs);
  if (name === "verified")
    revealOnlineResult(app, {
      kind: verifiedKind,
      score: verified,
      reduced: motion.reduced,
    });
  if (name === "settings") {
    for (const k of [
      "musicVolume",
      "effectVolume",
      "hapticStrength",
    ] as const) {
      const input = $("#" + k) as HTMLInputElement;
      if (!input) continue;
      input.oninput = () => {
        const n = Number(input.value);
        s.prefs[k] = n;
        $("#" + k + "-out").textContent = n + "%";
      };
      input.onchange = () => {
        write();
        if (k === "hapticStrength") feedback(s.prefs, "light");
        else if (k === "effectVolume") sound.play("tap");
      };
    }
    const select = $("#graphics") as HTMLSelectElement;
    select.onchange = () => {
      const quality = graphics.find((value) => value === select.value);
      if (!quality) return;
      s.prefs.quality = quality;
      write();
      transition(app, "settings", "settings", s.prefs);
      mountLivingIsles(app, { world, page: "settings", prefs: s.prefs });
    };
  }
  localize();
}
function cinema(options: Parameters<typeof showPresentation>[2]) {
  showPresentation(
    app,
    {
      reduced: qualityFor(s.prefs) === "reduced",
      quality: selectedQuality(s.prefs),
    },
    options,
  );
}
function end() {
  const r = s.active;
  if (!r) return;
  if (r.ticket) {
    screen("submit");
    return;
  }
  if (status(r) === "lost") {
    sound.play("lose");
    write();
    screen("fail");
    return;
  }
  const defeated = !!r.l.goals.flat().find((g) => g.k === "guardian");
  result = finish(s);
  write();
  sound.play(result?.chest ? "chest" : "win");
  feedback(s.prefs, "victory");
  screen("win");
  if (result?.chest)
    cinema({
      kind: "chest",
      title: "Milestone chest unlocked",
      icon: asset("chest.svg"),
      rarity:
        result.id % 100 === 0
          ? "mythical"
          : result.id % 50 === 0
            ? "legendary"
            : "epic",
    });
  else if (defeated && qualityFor(s.prefs) !== "reduced") {
    const win = app.querySelector<HTMLElement>(".paper h2");
    if (win) win.dataset.guardianVictory = "true";
  }
}
function resume() {
  const r = s.active;
  if (!r) {
    screen("home");
    return;
  }
  l = r.l;
  world = l.world;
  ev = r.event;
  wave = r.wave;
  sound.music(world, !!l.goals.flat().find((g) => g.k === "guardian"));
  if (r.deadline && r.deadline <= Date.now() && status(r) === "playing")
    r.moves = 0;
  if (status(r) !== "playing") end();
  else screen("game");
}
function chargeFor(r: NonNullable<Save["active"]>) {
  const active = s.adventureTraining?.active;
  return !r.event &&
    !r.ticket &&
    r.l.mission &&
    active?.id === r.l.id &&
    typeof active.charge === "number"
    ? active.charge
    : null;
}
function missionOverlay(r: NonNullable<Save["active"]>) {
  const host = $("#mission-layer");
  if (!host) return;
  const run = missionView(r);
  if (!run) {
    host.replaceChildren();
    return;
  }
  for (const mark of run.markers) {
    let tile = host.querySelector<HTMLElement>('[data-cell="' + mark.i + '"]');
    if (!tile) {
      tile = document.createElement("span");
      tile.className = "mission-cell";
      tile.dataset.cell = String(mark.i);
      tile.style.left = ((mark.i % r.l.w) * 100) / r.l.w + "%";
      tile.style.top = (Math.floor(mark.i / r.l.w) * 100) / r.l.h + "%";
      tile.style.width = 100 / r.l.w + "%";
      tile.style.height = 100 / r.l.h + "%";
      const badge = document.createElement("span");
      badge.className = "mission-badge";
      tile.append(badge);
      host.append(tile);
    }
    tile.dataset.kind = mark.kind;
    tile.dataset.locked = String(mark.locked);
    tile.dataset.cleared = String(mark.hp === 0 && !mark.locked);
    tile.title = mark.description;
    tile.firstElementChild!.textContent =
      (mark.locked ? "⊘" : missionMarks[mark.kind]) +
      (mark.hp > 1 ? " " + mark.hp : "");
  }
}
function hud() {
  const r = s.active;
  if (!r || !$("#hud")) return;
  const phase = guardianPhase(r),
    mission = missionView(r);
  const missionMeta =
    !r.event && r.l.mission ? adventureMission(r.l.id) : undefined;
  missionOverlay(r);
  const a = allies[s.ally],
    goals = l.goals[r.stage] ?? [];
  $("#hud").innerHTML =
    '<div class="meters"><div><small>Moves</small><b>' +
    r.moves +
    '</b></div><div class="goalhud"><small>Goals' +
    (l.goals.length > 1
      ? " · " + Math.min(l.goals.length, r.stage + 1) + "/" + l.goals.length
      : "") +
    "</small><section>" +
    goals
      .map(
        (g, i) =>
          '<span title="' +
          goalName(g) +
          '">' +
          icon(goalIcon(g)) +
          (g.n - r.progress[i]) +
          "</span>",
      )
      .join("") +
    "</section></div><div><small>Score</small><b>" +
    r.score.toLocaleString() +
    "</b></div></div>" +
    (mission
      ? '<div class="mission-stage" aria-label="Mission stage">' +
        esc(
          (mission.total > 1
            ? "Stage " + mission.stage + " / " + mission.total + " · "
            : "") +
            (missionMeta?.stageTitles?.[mission.stage - 1] ?? mission.title),
        ) +
        "</div>"
      : meter(
          r.score,
          l.goals.flat().find((g) => g.k === "score")?.n ?? 1200,
        )) +
    (phase
      ? '<section class="guardian-panel" aria-label="Guardian phase"><div><small>GUARDIAN ' +
        phase.phase +
        " / " +
        phase.total +
        "</small><strong>" +
        esc(phase.title) +
        "</strong></div><div><strong>" +
        esc(phase.element.name) +
        ' weakness</strong><meter min="0" max="' +
        phase.max +
        '" value="' +
        phase.remaining +
        '" aria-label="Guardian health"></meter></div></section>'
      : "");
  const inventory = $("#inventory");
  const priorFocus = inventory.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.a
    : null;
  const charge = chargeFor(r);
  const controls =
    r.ticket || r.event === "Workshop playtest" || r.l.mission?.noAssists
      ? r.ticket
        ? "<small>Ranked puzzle · standard swaps only</small>"
        : "<small>Workshop playtest · no rewards or boosters</small>" +
          btn("hint", "Hint", "soft")
      : '<div class="tools">' +
        powers.map((k) => btnTool(k, "use")).join("") +
        '</div><div class="assist">' +
        btn(
          "ally",
          pic("ally" + s.ally) +
            " " +
            a.skill +
            (r.cool ? " · " + r.cool : "") +
            (charge !== null && charge < 3 ? " · " + charge + "/3" : ""),

          "allybutton " + (arm === "ally" ? "chosen" : ""),
          r.cool > 0 || (charge !== null && charge < 3),
        ) +
        btn("hint", "Hint", "soft") +
        "</div>";
  if (inventory.dataset.rendered !== controls) {
    inventory.innerHTML = controls;
    inventory.dataset.rendered = controls;
    if (priorFocus)
      Array.from(inventory.querySelectorAll<HTMLButtonElement>("button"))
        .find((b) => b.dataset.a === priorFocus && !b.disabled)
        ?.focus({ preventScroll: true });
  }
  const info = $("#info");
  info.setAttribute("aria-live", r.deadline && !arm ? "off" : "polite");
  info.textContent = arm
    ? (arm === "ally" ? a.skill : names[arm]) + " · Select a tile"
    : r.deadline
      ? "Time left · " +
        Math.max(0, Math.ceil((r.deadline - Date.now()) / 1000)) +
        "s"
      : ["Endless", "Survival"].includes(ev)
        ? "Wave " + wave
        : mission?.hazard
          ? mission.hazard.label +
            " in " +
            mission.hazard.inTurns +
            (mission.hazard.inTurns === 1 ? " turn" : " turns")
          : mission?.hint && !r.turn
            ? mission.hint
            : l.id === 1 && !r.turn
              ? "Swap the top sapphire with the diamond below."
              : phase
                ? phase.hazard +
                  " in " +
                  phase.nextHazardIn +
                  (phase.nextHazardIn === 1 ? " turn" : " turns") +
                  ". Match Ice to suppress."
                : "Match three gems of the same shape.";
  localize();
}
function hint(n = 1) {
  if (!s.active || busy || s.active.ticket) return;
  board?.scene.mark(
    smartHints(s.active, n).flatMap((m) => [m.a, m.b]),
    sel,
  );
}
function autoHint() {
  clearTimeout(ht);
  if (!s.prefs.reduced && !s.active?.ticket) ht = window.setTimeout(hint, 7000);
}
function timedOut() {
  const r = s.active;
  if (r?.deadline && Date.now() >= r.deadline && status(r) === "playing") {
    r.moves = 0;
    write();
    end();
    return true;
  }
  return false;
}
function launch() {
  const r = s.active!,
    host = $("#board");
  host.style.setProperty("--aspect", l.w + "/" + l.h);
  host.style.setProperty("--ratio", String(l.w / l.h));
  busy = true;
  hud();
  board = mount(
    host,
    r,
    () => qualityFor(s.prefs) === "reduced",
    () => s.prefs.labels,
    () => {
      busy = false;
      autoHint();
    },
    () => qualityFor(s.prefs),
  );
  if (r.deadline)
    clock = window.setInterval(() => {
      if (!busy && !timedOut() && !arm) {
        const info = $("#info");
        const next =
          "Time left · " +
          Math.max(0, Math.ceil((r.deadline - Date.now()) / 1000)) +
          "s";
        if (info && info.textContent !== next) info.textContent = next;
      }
    }, 500);
  const cell = (x: number, y: number) => {
    const q = host.getBoundingClientRect();
    return (
      Math.max(
        0,
        Math.min(l.h - 1, Math.floor(((y - q.top) * l.h) / q.height)),
      ) *
        l.w +
      Math.max(0, Math.min(l.w - 1, Math.floor(((x - q.left) * l.w) / q.width)))
    );
  };
  let start: { x: number; y: number; i: number; p: number } | null = null;
  host.onpointerdown = (e) => {
    if (busy || start) return;
    e.preventDefault();
    host.focus();
    host.setPointerCapture(e.pointerId);
    start = {
      x: e.clientX,
      y: e.clientY,
      i: cell(e.clientX, e.clientY),
      p: e.pointerId,
    };
  };
  host.onpointercancel = () => {
    start = null;
  };
  host.onpointerup = (e) => {
    if (!start || start.p !== e.pointerId) return;
    const { x, y, i } = start;
    start = null;
    if (busy) return;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    if (
      arm ||
      Math.max(Math.abs(dx), Math.abs(dy)) < (host.clientWidth / l.w) * 0.33
    ) {
      tap(i);
      return;
    }
    const b =
      i + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * l.w);
    if (adjacent(r, i, b)) void act(i, b);
  };
  host.onkeydown = (e) => {
    if (busy) return;
    const d: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -l.w,
      ArrowDown: l.w,
    };
    if (e.key in d) {
      e.preventDefault();
      const j = focus + d[e.key];
      if (adjacent(r, focus, j)) focus = j;
      board?.scene.mark([focus], sel);
    } else if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      tap(focus);
    } else if (e.key.toLowerCase() === "h") hint();
  };
}
function tap(i: number) {
  if (!s.active || busy) return;
  focus = i;
  if (arm) {
    void act(i, i, arm);
    return;
  }
  if (sel >= 0 && adjacent(s.active, sel, i)) {
    void act(sel, i);
    return;
  }
  sel = sel === i ? -1 : i;
  board?.scene.mark([], sel);
  autoHint();
}
async function act(a: number, b: number, k?: Power | "ally") {
  const r = s.active,
    scene = board?.scene;
  if (
    !r ||
    !scene ||
    busy ||
    timedOut() ||
    (k === "ally" && (chargeFor(r) ?? 3) < 3) ||
    (k &&
      (r.l.mission?.noAssists ||
        r.ticket ||
        r.event === "Workshop playtest" ||
        (k !== "ally" && !s.stock[k])))
  )
    return;
  busy = true;
  sel = -1;
  scene.mark([]);
  clearTimeout(ht);
  const phaseBefore = r.stage;
  const frames: Step[] = [];
  const ok =
    k === "ally"
      ? ally(s, a, frames)
      : k
        ? boost(r, k, a, frames)
        : swap(r, a, b, frames);
  arm = null;
  if (ok) {
    if (k && k !== "ally") s.stock[k]--;
    else if (!k && r.event !== "Workshop playtest") s.stats.turns++;
    if (!r.event && s.adventureTraining?.active?.id === r.l.id) {
      const active = s.adventureTraining.active;
      if (k) active.used = true;
      if (chargeFor(r) !== null) {
        if (k === "ally") active.charge = 0;
        else if (!k) active.charge = Math.min(3, (active.charge ?? 0) + 1);
      }
    }
    write();
    sound.play(k ?? "swap");
    feedback(
      s.prefs,
      frames.some((f) => f.effect || f.combo > 2) ? "power" : "light",
    );
    hud();
    const burst = (t: string) => {
      const host = $("#combo");
      if (host) announce(host, t, s.prefs);
    };
    if (k) burst(k === "ally" ? allies[s.ally].skill : names[k]);
    const effect = frames.find((f) => f.effect)?.effect;
    if (effect) {
      burst(effect + " spell");
      sound.play(effect);
    }
    const hazard = frames.find((f) => f.hazard)?.hazard;
    if (hazard)
      guardianCue(
        app,
        "strike",
        hazard === "lava" ? "Lava surge" : "Guardian rotation",
        s.prefs,
      );
    else if (phaseBefore !== r.stage && guardianPhase(r))
      guardianCue(app, "ward", guardianPhase(r)!.title, s.prefs);
    if (
      hazard &&
      qualityFor(s.prefs) !== "reduced" &&
      s.prefs.screenShake !== false &&
      qualityFor(s.prefs) !== "battery"
    )
      app
        .querySelector(".gamewrap")
        ?.animate(
          [
            { transform: "translateX(0)" },
            { transform: "translateX(-3px)" },
            { transform: "translateX(3px)" },
            { transform: "translateX(0)" },
          ],
          { duration: 210 },
        );
    await scene.animate(
      frames,
      (n, title) => {
        if (board?.scene !== scene) return;
        if (n > 1) {
          sound.play("combo");
          burst((title ? title + " · " : "Cascade ×") + n);
        } else if (title) burst(title);
      },
      k === "ally" ? allies[s.ally].p : k,
    );
    if (board?.scene !== scene) return;
    if (r.l.mission) {
      const event = frames.find((f) => f.missionCue)?.missionCue;
      if (event?.kind === "rescued")
        guardianCue(app, "ward", "Creature freed!", s.prefs);
      else if (event?.kind === "opened")
        guardianCue(app, "ward", "Passage opened", s.prefs);
      else if (event?.kind === "embers" || event?.kind === "conveyor")
        guardianCue(
          app,
          "strike",
          event.kind === "embers" ? "Ember surge" : "Conveyor advanced",
          s.prefs,
        );
      else if (r.stage !== phaseBefore && status(r) === "playing") {
        const title = adventureMission(r.l.id)?.stageTitles?.[r.stage];
        if (title) guardianCue(app, "ward", title, s.prefs);
      }
    }
    if (k === "ally" && allies[s.ally].p === "hint")
      scene.mark(
        hints(r)
          .slice(0, 3)
          .flatMap((m) => [m.a, m.b]),
      );
  } else if (!k) {
    sound.play("invalid");
    await scene.invalid(a, b);
  } else tell("No applicable tiles.");
  if (board?.scene !== scene) return;
  busy = false;
  if (status(r) !== "playing") end();
  else if (!timedOut()) {
    hud();
    autoHint();
  }
}
const val = (id: string) =>
  $(id) ? ($(id) as HTMLInputElement).value.trim() : "";
function modePrep(m: string, id: number, d: number) {
  wave = 1;
  carry = 0;
  if (m === "Adventure") {
    prep(campaign[s.unlocked - 1]);
    return;
  }
  if (m === "Weekly challenge") {
    const w = weeklyChallenge();
    prep(w.level, w.event);
    return;
  }
  if (m === "Daily puzzle") {
    id = (hash(day()) % 90000) + 1;
    d = 1;
  }
  prep(generate(id, d, m), m === "Daily puzzle" ? m + " " + day() : m);
}
async function onlineAction(a: string, v: string) {
  busy = true;
  try {
    const form = {
      name: val("#nick"),
      region: val("#region"),
      handle: val("#handle").toLowerCase(),
      password: ($("#pass") as HTMLInputElement | null)?.value ?? "",
    };
    if (a === "connect") {
      await net.connect(val("#endpoint"));
      screen("online");
    }
    if (["guest", "register", "login"].includes(a)) {
      await net.auth(a, form);
      screen("online");
    }
    if (a === "profileSave") {
      await net.api("profile", form, "PUT");
      net.me = await net.api("me");
      screen("online");
    }
    if (a === "logout") {
      await net.signOut();
      cloud = null;
      crew = null;
      screen("online");
    }
    if (a === "deleteaccount") {
      await net.deleteAccount(form.password);
      cloud = null;
      crew = null;
      screen("online");
      tell("Online account deleted. Offline campaign progress was kept.");
    }
    if (
      a === "leader" ||
      a === "scores" ||
      a === "friendboard" ||
      a === "region"
    ) {
      if (a === "leader") net.code = "";
      if (a === "friendboard") net.code = val("#code").toUpperCase();
      if (a === "region") net.region = v === "GH" || v === "OTHER" ? v : "";
      await net.board();
      screen("leader");
    }
    if (a === "newcode") {
      net.code = (await net.api("friends", {})).code;
      screen("friends");
    }
    if (["crewView", "crewCreate", "crewJoin", "crewLeave"].includes(a)) {
      const d =
        a === "crewView"
          ? await net.api("crew")
          : a === "crewLeave"
            ? await net.api("crew", {}, "DELETE")
            : await net.api(
                "crew",
                a === "crewCreate"
                  ? { name: val("#crewname") }
                  : { code: val("#crewcode").toUpperCase() },
              );
      crew = d.crew;
      screen("crew");
    }
    if (a === "rank" || a === "friendplay" || a === "crewplay") {
      if (s.active) throw Error("Finish or abandon the current puzzle first.");
      net.code = a === "friendplay" ? val("#code").toUpperCase() : "";
      if (a === "friendplay" && !/^[A-F0-9]{10}$/.test(net.code))
        throw Error("Enter a ten-character friend code.");
      const d = await net.api(
          "attempts",
          a === "crewplay" ? { crew: true } : { code: net.code },
        ),
        stage = generate(d.index, 1, "Ranked");
      if (d.seed !== stage.seed || typeof d.ticket !== "string")
        throw Error("Incompatible server version.");
      begin(s, stage, a === "crewplay" ? "Crew expedition" : "Ranked");
      s.active!.ticket = d.ticket;
      arm = null;
      write();
      resume();
    }
    if (a === "send") {
      const r = s.active!;
      const d = await net.api("submit", { ticket: r.ticket, actions: r.log });
      if (!Number.isSafeInteger(d.score) || d.score < 0)
        throw Error("Invalid server response.");
      verifiedKind =
        r.event === "Crew expedition"
          ? "crew"
          : net.code
            ? "friend"
            : "tournament";
      verified = d.score;
      s.active = null;
      write();
      screen("verified");
    }
    if (a === "cloud") {
      const d = await net.api("save");
      if (!Number.isInteger(d.revision) || (d.save !== null && !valid(d.save)))
        throw Error("Unsupported cloud snapshot.");
      cloud = d;
      screen("cloud");
    }
    if (a === "upload") {
      if (!cloud) throw Error("Read the cloud revision first.");
      const d = await net.api(
        "save",
        { revision: cloud.revision, save: s },
        "PUT",
      );
      cloud = { revision: d.revision, save: structuredClone(s) };
      screen("cloud");
      tell("Cloud save updated.");
    }
  } catch (e) {
    if (a === "upload" && e instanceof NetworkFault && e.status === 409) {
      try {
        const d = await net.api("save");
        if (
          !Number.isInteger(d.revision) ||
          (d.save !== null && !valid(d.save))
        )
          throw Error("Unsupported cloud snapshot.");
        cloud = d;
        screen("cloud");
        tell(
          "Cloud progress changed. Compare the latest snapshot before uploading again.",
        );
      } catch {
        tell(
          "Cloud progress changed. Reopen Cloud progress to refresh before uploading.",
        );
      }
    } else tell(e instanceof Error ? e.message : "Server unavailable.");
  } finally {
    busy = false;
  }
}
app.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-a]");
  if (!el || el.disabled || busy) return;
  const [a, v, detail] = el.dataset.a!.split(":");
  sound.unlock();
  sound.play("tap");
  if (
    [
      "connect",
      "guest",
      "register",
      "login",
      "logout",
      "deleteaccount",
      "profileSave",
      "newcode",
      "leader",
      "scores",
      "friendboard",
      "region",
      "rank",
      "friendplay",
      "crewView",
      "crewCreate",
      "crewJoin",
      "crewLeave",
      "crewplay",
      "send",
      "cloud",
      "upload",
    ].includes(a)
  ) {
    void onlineAction(a, v);
    return;
  }
  switch (a) {
    case "play":
      if (s.active) resume();
      else {
        wave = 1;
        prep(campaign[s.unlocked - 1]);
      }
      break;
    case "island":
      world = +v;
      screen("levels");
      break;
    case "level":
      wave = 1;
      prep(campaign[+v - 1]);
      break;
    case "pick":
      if (l.mission?.noAssists) break;
      pick = pick === v ? null : (v as Power);
      screen("pre");
      break;
    case "assisttoggle":
      if (seededAdventure(l, ev) && canAssist(l.id, s.adventureTraining)) {
        assistedStart = !assistedStart;
        screen("pre");
      }
      break;
    case "start":
      if (s.active) {
        tell("Resume or abandon your current puzzle first.");
        resume();
        break;
      }
      if (!begin(s, l, ev)) {
        tell("A life refills every 15 minutes.");
        screen("shop");
        break;
      }
      {
        const r = s.active!;
        if (seededAdventure(l, ev)) {
          s.adventureTraining ??= { losses: {} };
          const assisted =
            assistedStart && canAssist(l.id, s.adventureTraining);
          if (assisted) r.moves += 3;
          s.adventureTraining.active = {
            id: l.id,
            used: false,
            assisted,
            ...(l.mission ? { charge: 0 } : {}),
          };
        }
        r.wave = wave;
        if (ev === "Timed") r.deadline = Date.now() + 75000;
        if (ev === "Survival" && wave > 1)
          r.moves = Math.max(1, Math.min(l.moves, carry + 3));
        arm = null;
        if (
          ev !== "Workshop playtest" &&
          !l.mission?.noAssists &&
          pick &&
          s.stock[pick]
        ) {
          if (pick === "moves" || pick === "shuffle") {
            boost(r, pick, 0);
            s.stock[pick]--;
            if (s.adventureTraining?.active?.id === l.id && !ev)
              s.adventureTraining.active.used = true;
          } else arm = pick;
        }
        pick = null;
        write();
        resume();
      }
      break;
    case "resume":
      resume();
      break;
    case "pause":
      arm = null;
      screen("pause");
      break;
    case "use":
      if (v === "moves" || v === "shuffle") void act(0, 0, v);
      else {
        arm = arm === v ? null : (v as Power);
        hud();
      }
      break;
    case "ally":
      if ([2, 4].includes(s.ally)) void act(0, 0, "ally");
      else {
        arm = arm === "ally" ? null : "ally";
        hud();
      }
      break;
    case "hint":
      hint();
      break;
    case "quit":
    case "retry":
      {
        const ranked = !!s.active?.ticket;
        if (
          s.active &&
          seededAdventure(s.active.l, s.active.event) &&
          status(s.active) === "lost"
        ) {
          s.adventureTraining ??= { losses: {} };
          const id = s.active.l.id;
          s.adventureTraining.losses[id] = Math.min(
            99,
            (s.adventureTraining.losses[id] ?? 0) + 1,
          );
        }
        abandon(s);
        if (s.adventureTraining) delete s.adventureTraining.active;
        write();
        if (a === "retry") {
          wave = 1;
          prep(l, ev);
        } else
          screen(
            ranked
              ? "online"
              : ev === "Workshop playtest"
                ? "workshop"
                : ev
                  ? "modes"
                  : "levels",
          );
      }
      break;
    case "extra":
      if (extend(s)) {
        if (s.adventureTraining?.active)
          s.adventureTraining.active.assisted = true;
        write();
        resume();
      }
      break;
    case "next":
      if (result && ["Endless", "Survival"].includes(ev)) {
        wave = result.wave + 1;
        carry = result.remaining;
        prep(
          generate(
            1 + ((l.id - 1000) % 1e7),
            Math.min(2, Math.floor(wave / 4)),
            ev,
          ),
          ev,
        );
      } else if (ev === "Workshop playtest") screen("workshop");
      else if (ev) screen("modes");
      else if (l.id === 1000) screen("atlas");
      else prep(campaign[l.id]);
      break;
    case "replay":
      wave = 1;
      prep(l, ev);
      break;
    case "gsettings":
      previous = "pause";
      screen("settings");
      break;
    case "save-diagnostic": {
      const note =
        ($("#diagnostic-note") as HTMLTextAreaElement | null)?.value
          .trim()
          .slice(0, 500) ?? "";
      const report = {
        version: "3.3",
        created: new Date().toISOString(),
        note,
        viewport: [innerWidth, innerHeight],
        graphics: qualityFor(s.prefs),
        level: s.active?.l.id ?? s.unlocked,
        stage: s.active?.stage ?? null,
        localCounters: {
          wins: s.stats.wins,
          turns: s.stats.turns,
          bestCombo: s.stats.combo,
        },
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "Relic-Isles-bug-report.json";
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      tell("Bug report downloaded. No information was sent.");
      break;
    }
    case "settings":
      if (!["settings", "help", "privacy", "reset", "bugreport"].includes(page))
        previous = page;
      screen("settings");
      break;
    case "toggle":
      {
        if (v === "screenShake")
          s.prefs.screenShake = s.prefs.screenShake === false;
        else if (
          ["music", "sound", "vibration", "reduced", "labels"].includes(v)
        ) {
          const k = v as "music" | "sound" | "vibration" | "reduced" | "labels";
          s.prefs[k] = !s.prefs[k];
        } else break;
        write();
        screen("settings");
      }
      break;
    case "lang":
      s.prefs.lang = s.prefs.lang === "en" ? "fr" : "en";
      write();
      screen("settings");
      break;
    case "erase":
      for (const k of [
        key,
        key + ".backup",
        "relic-isles-v3",
        "relic-isles-v2",
        "relic-isles-v1",
      ])
        storage.removeItem(k);
      s = fresh();
      world = 0;
      arm = null;
      write();
      screen("home");
      break;
    case "mode":
      try {
        seed = Number(val("#seed"));
        diff = Number(val("#difficulty"));
        modePrep(modes[+v], seed, diff);
      } catch (e) {
        tell((e as Error).message);
      }
      break;
    case "seasonexpedition":
      try {
        const expedition = seasonalExpedition(s);
        wave = 1;
        carry = 0;
        prep(expedition.level, expedition.event);
      } catch (e) {
        tell(e instanceof Error ? e.message : "Seasonal board unavailable.");
      }
      break;
    case "event":
      if (v === "Daily puzzle" || v === "Weekly challenge") modePrep(v, 1, 1);
      else {
        wave = 1;
        const weekly = v !== "Limited moves",
          period = weekly ? week() : day(),
          m =
            v === "Weekly hunt"
              ? "Treasure hunt"
              : v === "Island challenge"
                ? "Boss battle"
                : v;
        prep(generate(1 + (hash(v + period) % 90000), 1, m), v + " " + period);
      }
      break;
    case "chapter":
      world = +v;
      beat = 0;
      screen("story");
      break;
    case "storyskip":
      if (page === "story" && beat < 2) {
        beat = 2;
        screen("story");
      }
      break;
    case "storynext":
      if (beat < 2) {
        beat++;
        screen("story");
      } else {
        if (!s.chapters.includes(world)) s.chapters.push(world);
        write();
        screen("restore");
      }
      break;
    case "restore":
      if (world * 50 >= s.unlocked) world = Math.floor((s.unlocked - 1) / 50);
      screen("restore");
      break;
    case "build": {
      const wasRestored = town(s, world).ranks.every(Boolean);
      if (build(s, world, +v)) {
        write();
        sound.play("chest");
        screen("restore");
        cinema({
          kind: "restoration",
          title: sites[+v] + " restored",
          icon: asset(siteIcons[+v] + ".svg"),
          target: app.querySelector<HTMLElement>(".vista"),
          site: +v,
          major: !wasRestored && town(s, world).ranks.every(Boolean),
        });
      }
      break;
    }
    case "decor":
      if (s.towns[world] && ["Fern", "Coral", "Moonstone"].includes(v)) {
        s.towns[world].decor = v;
        write();
        screen("restore");
      }
      break;
    case "care":
      if (allies[+v]) {
        careIndex = +v;
        screen("companioncare");
      }
      break;
    case "equip":
      if (allies[+v] && sum(s) >= allies[+v].cost) {
        s.ally = +v;
        write();
        screen("allies");
      }
      break;
    case "up":
      if (upgrade(s, +v)) {
        write();
        screen("allies");
        cinema({
          kind: "level-up",
          title: allies[+v].n + " reached rank " + s.up[+v],
          icon: asset("ally" + v + ".webp"),
          rarity: "rare",
        });
      }
      break;
    case "progress":
      if (
        progressAction(s, v as Parameters<typeof progressAction>[1], detail)
      ) {
        write();
        sound.play("chest");
        screen(page);
        if (v === "evolve") {
          const companion = progressView(s).companions[Number(detail)];
          cinema({
            kind: "evolution",
            title: companion.title,
            detail: "Companion evolution unlocked",
            icon: asset("ally" + detail + ".webp"),
            rarity: "legendary",
          });
        } else if (["pass", "mission", "craft", "relic"].includes(v)) {
          cinema({
            kind: "chest",
            title:
              v === "craft"
                ? "Booster crafted"
                : v === "relic"
                  ? "Relic discovered or upgraded"
                  : "Reward collected",
            icon: asset("chest.svg"),
            rarity: v === "pass" ? "epic" : v === "relic" ? "rare" : "common",
          });
        } else tell("Expedition progress updated.");
      } else tell("This action is not available yet.");
      break;
    case "buy":
      if (buy(s, v)) {
        write();
        sound.play("chest");
        screen("shop");
      } else tell("More earned currency is needed.");
      break;
    case "award":
      if (claim(s, v)) {
        write();
        sound.play("chest");
        screen(page);
        cinema({
          kind: "chest",
          title: "Reward collected",
          icon: asset("chest.svg"),
          rarity: v === "daily" ? "common" : "rare",
        });
      }
      break;
    case "download":
      if (cloud?.save && valid(cloud.save)) {
        s = structuredClone(cloud.save);
        world = 0;
        write();
        screen("home");
        tell("Cloud save restored.");
      }
      break;
    default:
      if (
        [
          "home",
          "camp",
          "profile",
          "atlas",
          "levels",
          "events",
          "shop",
          "journal",
          "allies",
          "rewards",
          "modes",
          "online",
          "friends",
          "leave",
          "reset",
          "help",
          "privacy",
          "restorecloud",
          "relicvault",
          "deleteonline",
          "crew",
          "crewLeavePrompt",
          "workshop",
          "minigames",
          "bugreport",
        ].includes(a)
      )
        screen(a);
  }
});
window.addEventListener("pagehide", write);
document.addEventListener("keydown", (e) => {
  if (!busy && e.key === "Escape") {
    if (page === "game") screen("pause");
    else if (page === "pause") resume();
  }
});
screen("splash");
setTimeout(() => screen("home"), 950);
if (
  import.meta.env.PROD &&
  !window.RELIC_ART &&
  "serviceWorker" in navigator &&
  /^https?:$/.test(location.protocol)
)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js").catch(() => {}),
  );
