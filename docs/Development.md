# Development guide

| Location | Responsibility |
|---|---|
| src/engine.ts | Seeded board, legal moves, match groups, special combinations, cascades, terrain and boosters |
| src/content.ts | World names, relics, authored story dialogue, tutorial layout, generator and solver |
| data/levels.json | Explicit shipped campaign records |
| docs/solutions.json | Recorded successful swap sequences and difficulty measurements |
| src/state.ts | Versioned saves, rewards, inventory, restoration costs, companions and progression |
| src/board.ts | Phaser scene, sprite atlas, movement, destruction and board highlights |
| src/main.ts, src/style.css | Screens, responsive navigation, touch controls, timer, chapter sequences and modes |
| src/ui.ts | UI elements, language catalogue and original synthesized audio |
| src/network.ts, server/ | Optional accounts, friend challenges, tournaments and cloud storage |
| src/monetization.ts | Disabled commercial integration interfaces |
| art/, public/art/ | Master illustrations and optimized runtime assets |
| legacy/Relic-Isles/ | Preserved earlier 100-level browser game and its original test |

## Levels

Each level defines a seed, world index, width, height, move budget, terrain counts and ordered objective stages. Only a stage's active goals consume matches. The goal panel determines victory. The score bar shows a reference target. Objectives cover score, gem colors, terrain, relics, frozen gems, crates and guardian health. Guardians take damage from their designated gem color.

Edit the opening board and milestone rules in content.ts. The tutorial has a known first move. Levels 10, 25 and 40 of each island have staged objectives, and each 50th level is a guardian trial. Regenerate the campaign and the matching witnesses with `npm run validate -- 1000 --write`. This command replaces both JSON files. Standard validation leaves the shipped data untouched. A direct edit to a shipped level also requires an updated witness for that level.

Additional expeditions support seeds from 1 through 10,000,000 and three difficulty settings. Generation tests legal opening moves and tries a complete deterministic solution. The generator can try alternative seeds before accepting a puzzle. Longer simulations record move count, remaining moves and highest combo. A passing solver provides one route through a level. It does not measure how quickly a new player will discover that route.

## Terrain and abilities

Ice only breaks on a direct hit. Other terrain also takes damage from adjacent clears. Crates yield treasure. Stone, chains, ice, statues and crystal barriers block swaps on their tiles. Sealed relics need two hits. Vines can spread every third turn. Surviving lava costs an extra move every fourth turn. A surviving portal pair exchanges its gems and changes position. Health pips indicate damage layers. Terrain rules and layer counts are in engine.ts.

The hammer clears one tile. Shuffle rearranges the board. Color bomb clears a color. Lightning clears a row and column. Extra moves adds five. Treasure blast clears a 5 × 5 area. Input remains locked while animations resolve. Prism pairs clear the board. Intersecting stripes clear both axes. Prism plus stripe or burst spreads the second special to the target color.

The turtle and fox are available at the beginning. The dragon, phoenix and eagle unlock at 3, 9 and 18 lifetime stars. Equipping and upgrading a companion happens in the grove. Abilities use successful swaps as their cooldown clock. The dragon blasts a 3 × 3 area, the phoenix clears a color, the turtle damages obstacles, the eagle clears both axes, and the fox reveals up to three legal swaps. An upgrade reduces a companion's cooldown. Ranked play uses standard swaps only.

## Progression

Construction spends available stars and coins. The original ratings remain visible, and lifetime stars continue to count toward companion eligibility. Each of the six structures has three ranks. Restored structures appear in the island panorama. Decorations change its palette and foreground ornament. Read an island’s chapter after clearing its guardian to see the conclusion. The guardian also recognizes a restored temple.

Ten-level and island milestones award a chest once. Improving a rating awards only the incremental stars. Daily rewards use UTC dates, and seasonal rewards require three wins during the current calendar month. A campaign loss or abandonment costs a life. One life regenerates every 15 minutes. Recovery uses a previously valid save when the primary copy is corrupt. Previous compatible local saves retain best star ratings and unlocks.

Endless play advances through new boards. Survival carries remaining moves into the next wave with a three-move allowance. Timed mode uses a 75-second wall-clock deadline including time away. Local events follow the device clock. Competitive schedules use server time.

## Art and sound

The three original raster masters contain the temple landscape, twenty island paintings and six character portraits. The six gem silhouettes differ in shape. Gem, UI and building vectors are reproducible with `python scripts/art.py` using Pillow, CairoSVG, FontTools and DejaVu Serif Bold. Replace the corresponding WebP or SVG in public/art to customize artwork. Gem frames in gems.png are 80 × 80 pixels. Island textures are decoded as their screens need them. The offline cache fetches the full campaign at installation.

Regenerate launch images and icons with `python scripts/native-art.py`. To make a standalone file after building, run `python scripts/standalone.py ../Relic-Isles.html`. Audio starts after a user gesture. Change the per-island tempo, transposition, melody and effect envelopes in ui.ts. Engine and font notices are in docs/licenses.
