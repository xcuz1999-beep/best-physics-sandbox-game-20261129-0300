[![Make.fun — Make the best physics sandbox game](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xcuz1999-beep/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xcuz1999-beep/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

# Tumbleworks — Gravity Yard

A complete 2D physics sandbox game that runs offline in a desktop browser from
its own static files. Build with balls, crates, planks, wheels and ropes, then
smash it all with bombs, a wrecking ball, or by flipping gravity upside down.

## Play

- **Sandbox** — unlimited parts. Stack a tower, hang a wrecking ball, light a
  bomb and watch the yard come down. Your mayhem score counts every hard impact
  and every broken beam.
- **1 · Topple the Tower** — knock the golden crown to the ground, or scatter
  7 tower crates, with 5 balls and 2 bombs.
- **2 · Bridge the Gap** — span the chasm with 6 planks, then roll the wheel
  into the flag zone.
- **3 · Launch the Crate** — blast the waiting crate onto the high ledge and
  hold it inside the gold ring.
- **4 · Demolition Wall** — flatten the crate wall: scatter 8 of its 12 crates
  with 2 bombs.

Each challenge awards 1–3 stars for how little you spend, and remembers your
best in the browser.

## Controls

- Mouse: click the toolbar (or press 1–8) to pick a tool, then click the yard
  to build. Grab drags parts around; Erase removes one.
- Planks: click to lay a beam; each click turns the next one a little further.
- `Space` pause · `R` restart level · `N` next level · `C` sandbox ·
  `G` flip gravity · `M` mute · `X` clear the yard (sandbox only).

## How it works

A verlet physics core (`game/src/physics.js`): particles, distance links that
snap under strain, static segments, restitution and friction. Bodies
(`game/src/bodies.js`) are built from those parts — crates are rigid frames, planks are rods, wheels are spoked rings, ropes are chains.
The world (`game/src/world.js`) owns tools, inventory, objectives and scoring;
the renderer (`game/src/render.js`) paints the yard, the HUD and the screens;
sound is synthesised live with Web Audio (`game/src/audio.js`). No library,
no network request, no build step.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged scenes of the real game (`game/src/shots.js`):
`?shot=tower`, `?shot=bridge`, `?shot=launch`, `?shot=demolition` (with `&seed=N`).

## License

MIT — see [LICENSE](LICENSE).
