# EMBERWING — Dusk Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/ranstar04/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/ranstar04/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A complete, original flight game that runs offline in a desktop browser from
static files. You are the dusk courier of Ember Valley: lift off the valley
strip at golden hour, thread eight glowing courier rings strung over the
river, the patchwork fields and the pine ridges, then bring the little
ember-winged monoplane home and land it on the runway before the light goes.

## Play

Serve the folder and open the game (no network, no build step):

```sh
node serve.ts        # then open http://localhost:8080
# or any static server pointed at game/
```

- **Mouse** steers (move to bank and pitch), **W / S** or **Shift / Ctrl**
  work the throttle, **A / D** or **← / →** bank, **↑ / ↓** pitch.
- **Space** is the air brake, **C** toggles chase / cockpit view,
  **P** pauses, **R** restarts, **M** mutes.
- Watch the lit instrument panel: airspeed, artificial horizon, altimeter,
  heading gyro and vertical speed. Too slow with the nose high and she
  stalls; the valley wind pushes you sideways between the ridges.
- Clear all eight rings, then land: gear down over the strip, gentle sink,
  speed under control. Score rewards clean rings, a soft touchdown and
  daylight to spare.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
`buildDossier` from the vendored `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — page shell and HUD frame
- `game/src/world.js` — Ember Valley: terrain, river, fields, runway, rings
- `game/src/flight.js` — flight model: throttle, bank, pitch, stall, wind
- `game/src/render.js` — chase/cockpit renderer, aircraft, instruments
- `game/src/audio.js` — procedural engine, wind and chime sounds
- `game/src/main.js` — game loop, objectives, scoring, input
- `screenshots/` — real renders of the game at 1280×720
