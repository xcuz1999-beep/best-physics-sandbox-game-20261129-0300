// The screenshot scenes behind ?shot=tower|bridge|launch|demolition. Each one sets up
// a level the way a player would — spawning parts and spending inventory through
// the world's own calls — then plays the real physics forward for a fixed number
// of steps, so the frame is what a short game really looks like and the same
// seed always gives the same frame.
import { STEP } from './config.js';
import { buildLevel, detonate, spawnAt, stepWorld, throwBall } from './world.js';
import { SCREEN_PLAY } from './render.js';

function giveVelocity(phys, body, vx, vy) {
  for (const index of body.parts) {
    const p = phys.particles[index];
    p.px = p.x - vx / 60;
    p.py = p.y - vy / 60;
  }
}

function runFor(world, seconds, atSecond, action) {
  const total = Math.round(seconds / STEP);
  const mark = atSecond === null ? -1 : Math.round(atSecond / STEP);
  for (let i = 0; i < total; i += 1) {
    if (i === mark && action) action();
    stepWorld(world, STEP);
  }
}

export function stageShot(name, world) {
  if (name === 'bridge') {
    buildLevel(world, 1);
    // A player-built span: one long beam drawn straight across the chasm,
    // resting on both cliffs, and the wheel sent over it.
    spawnAt(world, 'plank', 640, 633, 0, 420);
    const wheel = spawnAt(world, 'wheel', 180, 590);
    if (wheel) giveVelocity(world.phys, wheel, 560, 0);
    runFor(world, 2.2, null, null);
    return { screen: SCREEN_PLAY, best: 0, tool: 'plank', level: 1 };
  }
  if (name === 'launch') {
    buildLevel(world, 2);
    // The tuned blast: a bomb just below-left of the waiting crate throws it
    // up onto the ledge in a ~45-degree arc; by 3.2 s it is resting in the
    // gold ring. (Swept 48 blast points: (750,650) rests the crate at
    // (970,530), dead in the ring; the old (750,670) threw it short, onto
    // the ground left of the ledge.)
    runFor(world, 3.2, 0.5, () => detonate(world, 750, 650));
    return { screen: SCREEN_PLAY, best: 0, tool: 'bomb', level: 2 };
  }
  if (name === 'demolition') {
    buildLevel(world, 3);
    // One bomb at the wall's base, caught 1.3 s later while its crates are
    // still flying apart.
    runFor(world, 1.6, 0.3, () => detonate(world, 950, 620));
    return { screen: SCREEN_PLAY, best: 0, tool: 'bomb', level: 3 };
  }
  // Default: the tower, mid-collapse.
  buildLevel(world, 0);
  const ball = throwBall(world, 150, 480, 720, -120, 22);
  void ball;
  runFor(world, 2.1, 1.9, () => detonate(world, 980, 600));
  return { screen: SCREEN_PLAY, best: 0, tool: 'bomb', level: 0 };
}
