# 🔥 EMBERFALL — Five Nights to Rescue

[![Bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/rlnathya/best-survival-game-20261130-2200-entry/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/rlnathya/best-survival-game-20261130-2200-entry/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

**5 nights, 2 alphas, 12 recipes, 6 builds, 20 feats — Mara the cartographer survives the wolf nights until the rescue ship comes at dawn of day 6.**

Mara's ship went down off Emberfall Isle. The rescue ship comes at dawn of day 6 — if she lives that long. Gather wood, stone, berries and honey by day, craft an axe, a torch, a spear and a hot meal, build walls, spikes and a signal fire by dusk, and hold the firelight against the wolf packs by night. **ASH, THE GREY ALPHA** hunts on night 3. **THE PACK LEADER** comes on night 5.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` → http://localhost:8080). No network, no libraries, 2D canvas.

| Key | Action |
|---|---|
| WASD / arrows | Move (Shift to sprint) |
| Mouse click / E | Swing the axe — chop, mine, pick, fight |
| Q | Crafting panel (12 recipes) |
| B | Build mode (6 buildings, click to place) |
| Space | Ember Dash (brief invulnerability) |
| F | Eat a berry (+15 hunger) |
| P | Pause · M mute |

## The game

- **Day/night rhythm** — ~100 s days: gather at noon, fortify at dusk, survive the wolves at night, dawn brings regrown nodes and one night closer to rescue.
- **Needs** — health (5 hearts) and hunger (100). Hunger drains faster when sprinting or fighting; health regens above 50% hunger; starvation hurts.
- **8 resources** — wood, stone, berry, fiber, meat, herb, flint, honey. Honey stings: the bees take a little blood for it.
- **12 recipes** — stone axe, torch, flint torch, cooked meal, honey meal, herbal remedy, bandage, spear, wall, spike trap, workbench, signal fire.
- **6 buildings** — campfire, wooden wall, torch, spike trap, workbench, signal fire. Walls block wolves, spikes wound them, firelight makes them hesitate.
- **2 named alphas** — ASH on night 3, THE PACK LEADER on night 5, each with an HP bar and telegraphed lunges (red lane + "!" + growl, never a bite without warning).
- **20 feats** — from FIRST AXE to RESCUED, with toasts and a counter in the HUD.
- **3 weathers** — clear, rain (shrinks the firelight), morning fog — plus fireflies, birds, waves and a wreck on the beach.
- **Mara's journal** — a line of story at every turning point, told in her own words.

## Screenshots

Four real renders of the game's own code (`?shot=day|night|craft|dawn`):

1. `1-day.jpg` — bright midday: Mara chopping by the campfire, walls and torches up, wolves watching from the treeline.
2. `2-night.jpg` — night 3 in the rain: ASH and his pack at the edge of the firelight.
3. `3-craft.jpg` — the crafting panel at the campfire, workbench built, FIRST AXE unlocked.
4. `4-dawn.jpg` — dawn of day 5: the signal fire smoking, the rescue ship on the horizon.

## Develop

```sh
node serve.ts            # play at http://localhost:8080
node tests/harness.mjs   # headless rule tests (hunger, crafting, wolves, win/lose, determinism)
node tests/bot.mjs       # skilled-bot playthroughs
MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in bundle (dossier.json)
```

## License

SPDX-License-Identifier: MIT — see [LICENSE](LICENSE).

Entry for the make.fun bounty [best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200) by [@hiraeth](https://make.fun/u/hiraeth).
