# Comet Cove Kart Club

![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/gransi981-crypto/make-fun-comet-cove-kart/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/gransi981-crypto/make-fun-comet-cove-kart/reward.svg)

An original kart racer built for the make.fun bounty
[Make the best kart racer game](https://make.fun/c/best-kart-racer-game-20261222-1600).

Race 3 laps of a lantern-lit cove against seven rival karts. Drift through
corners to charge a boost, grab the glowing tide-boxes for spark cells, ink
bubbles, guard lanterns, kelp slicks and the rare comet tail, and decide
whether the sandy Shellcut chord is worth the gamble.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step.

- Drive: W A S D or arrow keys
- Drift: hold Shift in corners, release for boost
- Item: Space (or click)
- Pause: P · Mute: M · Restart: R

## Layout

- `game/` — the playable game (plain HTML/CSS/JS modules, WebAudio synth)
- `screenshots/` — renders of the game itself
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed; see `LICENSE`.
