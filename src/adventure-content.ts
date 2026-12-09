import baked from "../data/adventure-1-50.json";
import bakedProofs from "../data/adventure-proofs.json";
import source from "../data/levels.json";
import { hash } from "./content";
import type { Goal, Level, MissionKind } from "./engine";

export type AdventureMission = {
  id: number;
  title: string;
  description: string;
  stageTitles: string[];
  mechanics: string[];
  region: string;
  tutorial?: string;
};
type ObjectSpec = [
  kind: MissionKind,
  hp: number,
  cells: number[],
  color?: number,
  stage?: number,
];
type Scenario = [
  title: string,
  description: string,
  board: [number, number, number],
  goals: Goal[][],
  stageTitles: string[],
  objects?: ObjectSpec[],
  terrain?: Level["terrain"],
  hazard?: NonNullable<Level["mission"]>["hazard"],
];
const score = (n: number): Goal => ({ k: "score", n, c: 0 });
const color = (c: number, n: number): Goal => ({ k: "collect", n, c });
const guardian = (c: number, n: number): Goal => ({ k: "guardian", n, c });
const target = (kind: MissionKind, n: number, c = 0): Goal => ({
  k: "mission",
  target: kind,
  n,
  c,
});
const crate = (n: number): Goal => ({ k: "treasure", n, c: 0 });
const brk = (n: number): Goal => ({ k: "break", n, c: 0 });
const ice = (n: number): Goal => ({ k: "ice", n, c: 5 });
const relic = (n: number): Goal => ({ k: "relic", n, c: 0 });
const one = (g: Goal, ...others: Goal[]): Goal[][] => [[g, ...others]];
const phase = (...g: Goal[]): Goal[][] => g.map((t) => [t]);
const conveyor = (
  row: number,
  every = 4,
): NonNullable<Level["mission"]>["hazard"] => ({
  kind: "conveyor",
  every,
  row,
});
const embers = (
  every = 5,
  stage?: number,
): NonNullable<Level["mission"]>["hazard"] => ({
  kind: "embers",
  every,
  stage,
});

// Authored layout, objective and placement choices. Only fill and cascade seeds are tuned automatically.
const scenarios: Scenario[] = [
  [
    "First Light",
    "Restore the compass with your first chain of three.",
    [6, 6, 10],
    one(score(450)),
    ["Wake the compass"],
  ],
  [
    "Sapphire Signals",
    "Match Water gems to signal the ferry.",
    [6, 6, 15],
    one(color(1, 7)),
    ["Light the blue beacons"],
  ],
  [
    "Harbor Lockboxes",
    "Match beside the dock crates to recover the ferry keys.",
    [6, 6, 14],
    one(crate(2)),
    ["Recover two keys"],
    [],
    [["crate", 4]],
  ],
  [
    "Greenhouse Oath",
    "Gather emerald leaves and amber seeds for the keeper.",
    [6, 7, 19],
    one(color(3, 7), color(5, 5)),
    ["Gather both ingredients"],
  ],
  [
    "The Caged Sprout",
    "Match beside the golden cages until both forest sprouts are free.",
    [6, 6, 15],
    one(target("cage", 2)),
    ["Free the sprouts"],
    [["cage", 1, [14, 21]]],
  ],
  [
    "A Rope and a Rocket",
    "Find a four-match to clear the driftwood from both docks.",
    [7, 6, 13],
    one(brk(3)),
    ["Clear driftwood"],
    [],
    [
      ["crate", 6],
      ["vine", 2],
    ],
  ],
  [
    "The Garden Gate",
    "Light the pressure plates by matching on them. Arriving matches must touch the plate itself.",
    [6, 6, 18],
    one(target("plate", 2)),
    ["Light both plates"],
    [["plate", 1, [13, 22]]],
  ],
  [
    "River Glass",
    "Free the frozen river stones with direct matches above their frost.",
    [7, 7, 16],
    one(ice(3)),
    ["Thaw the channel"],
    [],
    [["ice", 5]],
  ],
  [
    "The Abandoned Well",
    "Restore the old fountain from matching beside its stone base.",
    [6, 7, 17],
    one(target("fountain", 1), color(1, 5)),
    ["Restore the well and bring Water"],
    [["fountain", 2, [20]]],
  ],
  [
    "A Bridge for the Turtle",
    "Repair the crossing in two stages so the turtle can reach the other side.",
    [7, 6, 21],
    phase(target("bridge", 2), color(3, 7)),
    ["Repair both bridge anchors", "Light the safe path"],
    [["bridge", 2, [16, 25]]],
    [["crate", 2]],
  ],
  [
    "Moonpetal Afternoon",
    "Gather only purple petals. There are no locks or moving tiles here.",
    [6, 6, 12],
    one(color(4, 8)),
    ["Gather moonpetals"],
  ],
  [
    "Cracked Crystal Pier",
    "Crack the display crystals, then bring amber to power the repair.",
    [7, 7, 22],
    phase(target("crystal", 2), color(5, 6)),
    ["Break the two crystals", "Gather amber"],
    [["crystal", 2, [17, 31]]],
  ],
  [
    "Watershed Watch",
    "Bring Water matches beside all three fires before they spread.",
    [7, 6, 22],
    one(target("fire", 3, 1)),
    ["Extinguish all three fires"],
    [["fire", 1, [15, 24, 31]]],
  ],
  [
    "Whispering Reliquary",
    "Uncover buried relics without smashing through brittle ice for no reason.",
    [7, 7, 21],
    one(relic(2)),
    ["Uncover the relics"],
    [],
    [
      ["relic", 4],
      ["ice", 2],
    ],
  ],
  [
    "Temple of Two Bells",
    "Light the matching plates, then enter the temple vestibule when the seal opens.",
    [7, 7, 23],
    phase(target("plate", 2), target("vault", 1)),
    ["Sound the two bells", "Open the inner vault"],
    [
      ["plate", 1, [15, 17]],
      ["gate", 1, [24, 25], undefined, 1],
      ["vault", 2, [31], undefined, 1],
    ],
  ],
  [
    "Kelp Kitchen",
    "Gather ingredients for the village soup. Water and leaves both go in the pot.",
    [6, 7, 16],
    one(color(1, 6), color(3, 8)),
    ["Collect Water and Earth ingredients"],
  ],
  [
    "The Broken Crane",
    "Break the crane's chain joints. Steel can take more than one nearby match.",
    [7, 6, 21],
    one(target("chain", 2)),
    ["Break the crane chains"],
    [["chain", 2, [15, 31]]],
    [["crate", 3]],
  ],
  [
    "The Turning Market",
    "Follow the conveyor through the market before lining up the next move.",
    [8, 6, 23],
    one(target("vault", 1), crate(2)),
    ["Retrieve the market supply"],
    [["vault", 2, [28]]],
    [["crate", 5]],
    conveyor(2, 4),
  ],
  [
    "Tower at the Narrows",
    "Match around the watchtower's foundations to open the path to the coast.",
    [7, 7, 23],
    one(target("tower", 3)),
    ["Dismantle three tower anchors"],
    [["tower", 2, [15, 25, 33]]],
  ],
  [
    "The Lost Hatchlings",
    "Open cages on both banks, then reboot the water fountain that marks the safe route.",
    [7, 8, 26],
    phase(target("cage", 3), target("fountain", 1)),
    ["Free the hatchlings", "Restore the guiding fountain"],
    [
      ["cage", 2, [10, 24, 38]],
      ["fountain", 2, [47], undefined, 1],
    ],
  ],
  [
    "Fireflies on the Bank",
    "Gather warm light without the pressure of hazards.",
    [6, 7, 13],
    one(color(0, 7), color(5, 5)),
    ["Collect firefly colors"],
  ],
  [
    "Mirrored Warehouse",
    "Match around the crystal mirrors and open the one working vault.",
    [8, 7, 25],
    one(target("crystal", 3), target("vault", 1)),
    ["Break mirrors and unlock the store"],
    [
      ["crystal", 2, [17, 28, 37]],
      ["vault", 2, [44]],
    ],
  ],
  [
    "Shipwright's Lantern",
    "Repair the yellow-lit quayside before the incoming current shifts the cargo.",
    [7, 7, 24],
    one(target("bridge", 2), color(2, 7)),
    ["Repair two braces and gather Lightning"],
    [["bridge", 2, [22, 26]]],
    [],
    conveyor(4, 4),
  ],
  [
    "The River Without Rain",
    "Shatter the ice upstream before starting the old purification fountain.",
    [7, 8, 24],
    phase(ice(3), target("fountain", 2)),
    ["Break the ice jam", "Restart both filters"],
    [["fountain", 2, [38, 44], undefined, 1]],
    [["ice", 7]],
  ],
  [
    "The Iron Root Guardian",
    "Light the plates and strip the guardian's ward before matching Earth at its core.",
    [8, 8, 31],
    phase(target("plate", 2), target("ward", 3), guardian(3, 8)),
    [
      "Activate floor switches",
      "Break the iron wards",
      "Strike the Earth weakness",
    ],
    [
      ["plate", 1, [11, 14]],
      ["ward", 2, [26, 29, 38], undefined, 1],
    ],
    [["vine", 4]],
  ],
  [
    "Charms for the Ferry",
    "Gather Fire and Water to restore both navigation charms.",
    [6, 7, 16],
    one(color(0, 5), color(1, 8)),
    ["Gather two charms"],
  ],
  [
    "Rescue at Dusk",
    "Free the caged scouts, then break the watchtower that trapped them.",
    [7, 7, 27],
    phase(target("cage", 2), target("tower", 2)),
    ["Release the scouts", "Bring down the watchtower"],
    [
      ["cage", 2, [17, 31]],
      ["tower", 2, [37, 40], undefined, 1],
    ],
    [["relic", 2]],
  ],
  [
    "Vault Under the Waterline",
    "The current turns a row before you can reach both sunken vaults.",
    [8, 6, 26],
    one(target("vault", 2), color(1, 6)),
    ["Reach and open both vaults"],
    [["vault", 2, [18, 36]]],
    [["portal", 2]],
    conveyor(2, 4),
  ],
  [
    "Ash in the Orchard",
    "Quench the flame before repairing the three ruined orchard fountains.",
    [7, 8, 30],
    phase(target("fire", 2, 1), target("fountain", 3)),
    ["Quench the orchard fire", "Restore the orchard fountains"],
    [
      ["fire", 1, [16, 25]],
      ["fountain", 2, [36, 44, 47], undefined, 1],
    ],
    [],
    embers(5, 0),
  ],
  [
    "The Saltworks Siege",
    "Bring down the towers, enter the saltworks, and open the guarded stores.",
    [8, 8, 35],
    phase(target("tower", 3), target("plate", 2), target("vault", 1)),
    ["Break the towers", "Activate saltwork plates", "Open the guarded store"],
    [
      ["tower", 2, [10, 19, 21]],
      ["gate", 1, [26, 29], undefined, 1],
      ["plate", 1, [34, 37], undefined, 1],
      ["vault", 3, [51], undefined, 2],
    ],
    [["crate", 2]],
  ],
  [
    "The Quiet Reef",
    "Use the still tide to recover two easy relics.",
    [6, 7, 16],
    one(relic(2)),
    ["Recover the reef relics"],
    [],
    [["relic", 5]],
  ],
  [
    "Clockwork Landing",
    "Light the floor switches before the clockwork belt cycles again.",
    [8, 7, 27],
    one(target("plate", 3)),
    ["Boot the three switches"],
    [["plate", 1, [17, 30, 43]]],
    [],
    conveyor(2, 3),
  ],
  [
    "Cage Below the Pier",
    "Cut the two chains before opening the cage trapped below them.",
    [7, 8, 28],
    phase(target("chain", 2), target("cage", 1)),
    ["Sever the winch chains", "Rescue the pier creature"],
    [
      ["chain", 2, [24, 31]],
      ["cage", 3, [44], undefined, 1],
    ],
    [["crate", 3]],
  ],
  [
    "The Crystal Truce",
    "Shatter cursed crystals and keep the purple peace sigils intact.",
    [8, 7, 23],
    one(target("crystal", 3), color(4, 9)),
    ["Break the crystals and gather Shadow"],
    [["crystal", 2, [19, 28, 43]]],
    [["ice", 4]],
  ],
  [
    "The Drowned Library",
    "Drain the flooded stacks, activate the switches, and recover the archives.",
    [8, 8, 34],
    phase(target("fountain", 2), target("plate", 2), target("vault", 1)),
    ["Restore both pumps", "Activate the stacks", "Open the archive vault"],
    [
      ["fountain", 2, [18, 21]],
      ["plate", 1, [34, 38], undefined, 1],
      ["vault", 2, [51], undefined, 2],
    ],
    [["portal", 2]],
    conveyor(3, 5),
  ],
  [
    "Sunlight Tea",
    "Gather ingredients for a calmer, single-stage expedition.",
    [7, 6, 15],
    one(color(5, 8), color(3, 6)),
    ["Collect amber and leaves"],
  ],
  [
    "The Iron Tern",
    "Drop the bridge supports and free the seabird stranded between them.",
    [7, 8, 24],
    one(target("bridge", 2), target("cage", 1)),
    ["Secure the bridge and free the tern"],
    [
      ["bridge", 2, [17, 38]],
      ["cage", 2, [30]],
    ],
    [["chain", 2]],
  ],
  [
    "The Furnace Entrance",
    "Extinguish the fires around the fire wards before trying to enter.",
    [8, 8, 30],
    phase(target("fire", 3, 1), target("ward", 2)),
    ["Suppress the furnace fire", "Break the protective wards"],
    [
      ["fire", 1, [11, 26, 37]],
      ["ward", 2, [46, 50], undefined, 1],
    ],
    [],
    embers(5, 0),
  ],
  [
    "The Owl's Hidden Keys",
    "Shifting cargo conceals relics. Recover them while lighting the guardian plate.",
    [8, 7, 29],
    one(relic(2), target("plate", 1)),
    ["Find relics and light the plate"],
    [["plate", 1, [35]]],
    [["relic", 5]],
    conveyor(4, 3),
  ],
  [
    "The Moonstone Fleet",
    "Repair ship braces and recover navigation gems from the drifting relic crates.",
    [8, 8, 30],
    phase(target("bridge", 3), crate(2)),
    ["Repair three braces", "Recover the charts"],
    [["bridge", 2, [19, 27, 44]]],
    [["crate", 8]],
    conveyor(5, 4),
  ],
  [
    "Pocket of Still Air",
    "Build a lightweight score chain in this narrow recovery board before the volcanic climb.",
    [5, 6, 14],
    one(score(1100)),
    ["Build a chain score"],
  ],
  [
    "Watchtower at Ember Pass",
    "Clear the tower and relay power to the safety switches",
    [7, 8, 29],
    phase(target("tower", 2), target("plate", 2)),
    ["Bring down the towers", "Trigger the safety switches"],
    [
      ["tower", 3, [18, 29]],
      ["plate", 1, [37, 47], undefined, 1],
    ],
    [["lava", 2]],
  ],
  [
    "The Furnace Barge",
    "The barge keeps moving. Extinguish its fires while the conveyor cycles.",
    [8, 7, 32],
    one(target("fire", 3, 1), target("chain", 1)),
    ["Put out fires and sever the tow chain"],
    [
      ["fire", 1, [10, 28, 42]],
      ["chain", 2, [34]],
    ],
    [],
    conveyor(3, 4),
  ],
  [
    "Before the Eruption",
    "Wake the cooling fountains and break the crystals blocking the upper chamber.",
    [8, 8, 29],
    phase(target("fountain", 2), target("crystal", 2)),
    ["Wake the cooling fountains", "Break the ash crystals"],
    [
      ["fountain", 2, [19, 28]],
      ["crystal", 2, [43, 47], undefined, 1],
    ],
    [["crate", 4]],
  ],
  [
    "Rescue the Phoenix",
    "Cross the erupting vent, cool the lava, unlock ancient switches, defeat the fire guardian, and break the final chains.",
    [8, 8, 45],
    [
      [target("tower", 6)],
      [target("fire", 3, 1)],
      [target("plate", 3)],
      [guardian(1, 7)],
      [target("chain", 2), target("cage", 1)],
    ],
    [
      "Break six volcanic barriers",
      "Extinguish the volcanic fires with Water",
      "Activate three ancient switches",
      "Defeat the fire guardian with Water",
      "Break the chains and release the Phoenix",
    ],
    [
      ["tower", 1, [9, 12, 17, 20, 25, 28]],
      ["fire", 1, [31, 34, 40], undefined, 1],
      ["plate", 1, [43, 45, 53], undefined, 2],
      ["gate", 1, [51, 52], undefined, 4],
      ["chain", 2, [55, 59], undefined, 4],
      ["cage", 2, [62], undefined, 4],
    ],
    [["relic", 2]],
    embers(5, 1),
  ],
  [
    "The Morning After",
    "The flames are gone. Gather sunstones and leaves to help the grove return.",
    [6, 7, 16],
    one(color(0, 7), color(3, 7)),
    ["Collect supplies for the grove"],
  ],
  [
    "Escape the Ash Vault",
    "Recover the hidden treasure, then break through the final stone tower.",
    [8, 8, 32],
    phase(target("vault", 2), target("tower", 2)),
    ["Unlock two ash vaults", "Break through the exit towers"],
    [
      ["vault", 2, [19, 27]],
      ["tower", 3, [43, 52], undefined, 1],
    ],
    [],
    conveyor(4, 5),
  ],
  [
    "The River Lights",
    "Restore the river fountains and activate the anchor plates before the fleet departs.",
    [7, 8, 29],
    one(target("fountain", 2), target("plate", 3)),
    ["Restart fountains and light anchor plates"],
    [
      ["fountain", 2, [19, 30]],
      ["plate", 1, [23, 39, 46]],
    ],
    [["ice", 4]],
  ],
  [
    "Keeping the Sky Gate",
    "Break its crystal guards and then light the hidden route to open the gate.",
    [8, 7, 30],
    phase(target("crystal", 3), target("plate", 2)),
    ["Crack the crystal guardians", "Open the sky gate"],
    [
      ["crystal", 2, [11, 19, 26]],
      ["plate", 1, [35, 39], undefined, 1],
      ["gate", 1, [36, 37], undefined, 1],
    ],
    [],
    conveyor(2, 5),
  ],
  [
    "The Heart of Emerald Isle",
    "Cool the rising steam, break the ancient wards, and withstand the Emerald Guardian's two weaknesses.",
    [8, 8, 39],
    phase(
      target("fire", 3, 1),
      target("ward", 3),
      guardian(3, 8),
      guardian(2, 7),
    ),
    [
      "Cool the guardian chamber",
      "Break three sacred wards",
      "Strike the Earth weakness",
      "Strike the Lightning weakness",
    ],
    [
      ["fire", 1, [10, 20, 33]],
      ["ward", 2, [36, 44, 51], undefined, 1],
    ],
    [["relic", 2]],
    embers(5, 0),
  ],
];

const tutorials: Partial<Record<number, string>> = {
  1: "Swap the top sapphire with the pink diamond below to form your first match.",
  2: "Match three sapphire drops in a row or column. Other colours are useful for making space.",
  3: "A match beside a crate breaks it. Try a special gem for several crates at once.",
  4: "Both ingredients must reach their targets. Watch the separate counters above the board.",
  5: "Match beside the cages to free the sprouts. The creatures are not gem colours.",
  6: "Match four to make a rocket. Match it again to sweep its row or column.",
  7: "Make a match directly on a pressure plate, not beside it.",
  8: "Frost breaks only when you clear its own gem, so line up a match on the frozen tile.",
  9: "Work near the fountain and collect Water. Both goals can advance on the same turn.",
  10: "The objective card changes when a stage is complete. Your remaining moves carry over.",
};

export const adventureMissions: AdventureMission[] = scenarios.map((s, i) => {
  const [
    title,
    description,
    ,
    ,
    stageTitles,
    objects = [],
    terrain = [],
    hazard,
  ] = s;
  return {
    id: i + 1,
    title,
    description,
    stageTitles,
    region:
      i === 44
        ? "Ashwing Caldera"
        : i < 10
          ? "Emerald Harbor"
          : i < 20
            ? "Whisperwood Coast"
            : i < 30
              ? "Tideglass Ruins"
              : i < 40
                ? "Skywater Reach"
                : i < 49
                  ? "Ember Pass"
                  : "Emerald Sanctuary",
    mechanics: [
      ...new Set([
        ...objects.map((o) => o[0]),
        ...terrain.map((t) => t[0]),
        ...(hazard ? [hazard.kind] : []),
        ...(stageTitles.length > 1 ? ["stages"] : []),
      ]),
    ],
    tutorial: tutorials[i + 1],
  };
});
export const adventureMission = (id: number) => adventureMissions[id - 1];

export const adventureDrafts: Level[] = scenarios.map((s, i) => {
  const id = i + 1;
  if (id === 1) return { ...source[0] } as Level;
  const [
    title,
    description,
    [w, h, moves],
    goals,
    ,
    objects = [],
    terrain = [],
    hazard,
  ] = s;
  const targets = objects.flatMap(([kind, hp, cells, color, stage]) =>
    cells.map((i) => ({ i, kind, hp, color, stage })),
  );
  return {
    id,
    world: 0,
    w,
    h,
    moves,
    seed: hash("Emerald-shores/" + id + "/" + title),
    goals,
    terrain,
    ...(targets.length || hazard
      ? { mission: { title, hint: description, targets, hazard } }
      : {}),
  };
});
export const adventureLevels = baked as Level[];
export type AdventureProof = {
  moves: [number, number][];
  remaining: number;
  combo: number;
  stages: number[];
};
export const adventureProofs = bakedProofs as AdventureProof[];

/** Structural signature ignores display names, seeds, time limits and target quantities. */
export function levelSignature(l: Level): string {
  const goals = l.goals.map((stage) =>
    [
      ...new Set(
        stage.map((g) =>
          g.k === "mission"
            ? "mission:" + g.target
            : g.k === "collect" || g.k === "guardian"
              ? g.k + ":" + g.c
              : g.k,
        ),
      ),
    ].sort(),
  );
  const obstacles = [...new Set(l.terrain.map(([k]) => k))].sort();
  const objects =
    l.mission?.targets
      .map((t) => [t.i, t.kind, t.hp, t.color ?? "-", t.stage ?? 0].join(":"))
      .sort() ?? [];
  return JSON.stringify([
    l.w,
    l.h,
    goals,
    obstacles,
    objects,
    l.mission?.hazard?.kind ?? "-",
    l.mission?.hazard?.row ?? "-",
  ]);
}
export const primaryAdventureObjective = (l: Level) =>
  l.goals[0][0].k === "mission"
    ? "mission:" + l.goals[0][0].target
    : l.goals[0][0].k;
