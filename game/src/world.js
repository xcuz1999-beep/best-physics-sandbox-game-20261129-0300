// The world: modes, tools, challenges, scoring and effects. It owns the physics
// instance, turns pointer actions into spawned or grabbed parts, and decides when
// a challenge is won and how many stars it earned.
import { FIELD, GROUND_Y, LEVELS, STEP } from './config.js';
import { addLink, addStatic, createPhysics, removeBody, stepPhysics } from './physics.js';
import {
  bodyCenter, bodyVelocity,
  makeBall, makeCrate, makePlank, makeRope, makeTower, makeWheel,
} from './bodies.js';

export const MODE_SANDBOX = 'sandbox';
export const EVENT_WIN = 1;
export const EVENT_BOMB = 2;

const BOMB_RADIUS = 260;
const BOMB_POWER = 2200;
// A blast may throw a part at most this fast. Uncapped, a close-range blast
// gives a crate ~1500 px/s, its links snap, and it leaves the yard for six
// seconds instead of landing anywhere the player aimed it — the launch level
// could not be won at any blast point (sweep 0/49). 700 px/s still scatters
// a tower and still lifts a crate onto the ledge, but the flight stays inside
// the yard and settles in about a second.
const BOMB_MAX_SPEED = 550;

export function createWorld(random) {
  const world = {
    random,
    phys: createPhysics(),
    mode: MODE_SANDBOX,
    levelIndex: -1,
    level: null,
    tool: 'ball',
    score: 0,
    best: 0,
    stars: 0,
    won: false,
    winTime: 0,
    time: 0,
    used: {},
    inventory: null,
    message: '',
    messageUntil: 0,
    fx: [],
    sounds: [],
    shake: 0,
    gravityFlipped: false,
    drag: null,
    tower: null,
    wall: null,
    plankAngle: 0,
    mayhem: 0,
  };
  loadStatics(world, sandboxStatics());
  buildSandboxScene(world);
  return world;
}

function sandboxStatics() {
  return [
    { x1: 0, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, n: [0, -1] },
    { x1: 0, y1: 0, x2: 0, y2: GROUND_Y, n: [1, 0] },
    { x1: 1280, y1: 0, x2: 1280, y2: GROUND_Y, n: [-1, 0] },
  ];
}

function loadStatics(world, statics) {
  world.phys.statics.length = 0;
  for (const s of statics) {
    addStatic(world.phys, s.x1, s.y1, s.x2, s.y2, {
      nx: s.n ? s.n[0] : undefined,
      ny: s.n ? s.n[1] : undefined,
      friction: s.friction,
      bounce: s.bounce,
    });
  }
}

function clearBodies(world) {
  world.phys = createPhysics();
  world.fx.length = 0;
  world.tower = null;
  world.wall = null;
  world.drag = null;
  world.won = false;
  world.stars = 0;
  world.time = 0;
  world.used = {};
  world.mayhem = 0;
  world.gravityFlipped = false;
}

export function buildSandboxScene(world) {
  clearBodies(world);
  world.mode = MODE_SANDBOX;
  world.levelIndex = -1;
  world.level = null;
  world.inventory = null;
  world.score = 0;
  loadStatics(world, sandboxStatics());
  // A tower to smash, a wrecking ball hanging above it, and a few loose parts.
  world.tower = makeTower(world.phys, 980, GROUND_Y);
  const rope = makeRope(world.phys, 420, 40, 220, 10, true);
  const wreck = makeBall(world.phys, 420, 300, 42, 'metal');
  // Tie the wrecking ball to the rope's free end with a short stiff link.
  const tie = addLink(world.phys, rope.parts[rope.parts.length - 1], wreck.parts[0], { stiff: 1 });
  wreck.links.push(tie);
  makeCrate(world.phys, 180, GROUND_Y - 32, 64, 'wood');
  makeCrate(world.phys, 180, GROUND_Y - 96, 64, 'wood');
  makeBall(world.phys, 700, 200, 24, 'rubber');
  makePlank(world.phys, 620, 420, 220, 0.12);
  world.message = 'Sandbox — build anything, then smash it. Keys 1-8 pick a tool.';
  world.messageUntil = world.time + 6;
}

export function buildLevel(world, index) {
  const level = LEVELS[index];
  clearBodies(world);
  world.mode = 'challenge';
  world.levelIndex = index;
  world.level = level;
  world.inventory = { ...level.inventory };
  world.score = 0;
  loadStatics(world, level.statics);
  if (level.id === 'tower') {
    world.tower = makeTower(world.phys, 980, GROUND_Y);
  } else if (level.id === 'bridge') {
    // A couple of loose planks on the near cliff, to show what a plank is.
    makePlank(world.phys, 240, GROUND_Y - 8, 150, 0.05);
    makePlank(world.phys, 300, GROUND_Y - 8, 150, -0.04);
  } else if (level.id === 'launch') {
    // One crate waiting on the ground, left of the ledge: the player blasts
    // it up onto the ledge with a bomb placed just beside it. (A see-saw
    // stood here first, but its own weight tipped it before the player
    // touched anything — a blast is the honest, repeatable launcher.)
    // The crate starts 120 px from the ledge's edge, so a bomb just
    // below-left of it throws a ~45-degree arc onto the ledge instead of
    // sailing past it.
    makeCrate(world.phys, 760, GROUND_Y - 23, 46, 'wood');
  } else if (level.id === 'demolition') {
    // A wall of crates, six wide and two high: one bomb scatters about 7
    // of the 12 (just short of the 8 needed), two well-placed bombs scatter
    // 9 — so a careless single blast does not win, but the level is not a
    // grind either.
    world.wall = [];
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        world.wall.push(makeCrate(world.phys, 900 + col * 56, GROUND_Y - 27 - row * 54, 54, 'wood'));
      }
    }
  }
  world.message = `${level.name} — ${level.goal}`;
  world.messageUntil = world.time + 8;
}

export function resetWorld(world) {
  if (world.mode === 'challenge') buildLevel(world, world.levelIndex);
  else buildSandboxScene(world);
}

function spend(world, tool) {
  if (world.inventory === null) return true;
  if ((world.inventory[tool] ?? 0) <= 0) {
    world.message = `Out of ${tool}s — press R to restart the level.`;
    world.messageUntil = world.time + 3;
    return false;
  }
  world.inventory[tool] -= 1;
  world.used[tool] = (world.used[tool] ?? 0) + 1;
  return true;
}

export function spawnAt(world, tool, x, y, angle = 0, length = 0) {
  const phys = world.phys;
  let body = null;
  if (tool === 'ball') {
    if (!spend(world, 'ball')) return null;
    // The launch level hands the player a heavy steel ball: a rubber one
    // is too light to smash the tower or dent the wall.
    if (world.level?.id === 'launch') body = makeBall(phys, x, y, 30, 'metal');
    else body = makeBall(phys, x, y, 20, 'rubber');
  } else if (tool === 'crate') {
    if (!spend(world, 'crate')) return null;
    body = makeCrate(phys, x, y, 62, 'wood');
  } else if (tool === 'plank') {
    if (!spend(world, 'plank')) return null;
    const len = length > 0 ? length : (world.level?.plankLength ?? 180);
    // A bridge beam is steel, not pine: heavy enough that a rolling wheel
    // cannot shove it off the cliffs it rests on.
    const mat = world.level?.id === 'bridge' ? 'stone' : 'wood';
    body = makePlank(phys, x, y, len, angle, mat);
  } else if (tool === 'wheel') {
    if (!spend(world, 'wheel')) return null;
    body = makeWheel(phys, x, y, 30, 'metal');
  } else if (tool === 'rope') {
    if (!spend(world, 'rope')) return null;
    body = makeRope(phys, x, Math.max(30, y - 80), 170, 8, true);
  }
  return body;
}

export function throwBall(world, x, y, vx, vy, radius = 20) {
  const body = makeBall(world.phys, x, y, radius, 'metal');
  const p = world.phys.particles[body.parts[0]];
  p.px = p.x - (vx / 60);
  p.py = p.y - (vy / 60);
  return body;
}

export function detonate(world, x, y) {
  if (!spend(world, 'bomb')) return false;
  const phys = world.phys;
  // The blast throws each whole part, not each corner separately: a
  // per-particle radial push mostly becomes spin (the solver then eats the
  // translation — a blasted crate's centre slowed from 550 to 120 px/s in
  // five steps while its corners spun, and a spinning rim could fling it
  // off the top of the yard). So every particle of one body gets the same
  // velocity change, from the body's centre to the blast, capped at
  // BOMB_MAX_SPEED; the part flies as a projectile the player can aim.
  const seen = new Set();
  for (const body of phys.bodies) {
    if (body.dead) continue;
    const c = bodyCenter(phys, body);
    const dx = c.x - x;
    const dy = c.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > BOMB_RADIUS || dist === 0) continue;
    let invM = 0;
    let n = 0;
    for (const index of body.parts) {
      const p = phys.particles[index];
      if (p.dead || p.fixed) continue;
      invM += p.invM;
      n += 1;
    }
    if (n === 0) continue;
    invM /= n;
    const force = BOMB_POWER * (1 - dist / BOMB_RADIUS) * invM;
    let vx = (dx / dist) * force;
    let vy = (dy / dist) * force;
    const speed = Math.hypot(vx, vy);
    if (speed > BOMB_MAX_SPEED) {
      vx = (vx / speed) * BOMB_MAX_SPEED;
      vy = (vy / speed) * BOMB_MAX_SPEED;
    }
    for (const index of body.parts) {
      const p = phys.particles[index];
      if (p.dead || p.fixed) continue;
      seen.add(index);
      const ox = (p.x - p.px) * 60;
      const oy = (p.y - p.py) * 60;
      p.px = p.x - (ox + vx) / 60;
      p.py = p.y - (oy + vy) / 60;
    }
  }
  // Any particle in no body (none in this game, kept for safety) still gets
  // the old per-particle push, capped.
  for (let i = 0; i < phys.particles.length; i += 1) {
    const p = phys.particles[i];
    if (p.dead || p.fixed || seen.has(i)) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > BOMB_RADIUS || dist === 0) continue;
    const force = BOMB_POWER * (1 - dist / BOMB_RADIUS) * p.invM;
    const nx = dx / dist;
    const ny = dy / dist;
    let vx = nx * force;
    let vy = ny * force + 60;
    const speed = Math.hypot(vx, vy);
    if (speed > BOMB_MAX_SPEED) {
      vx = (vx / speed) * BOMB_MAX_SPEED;
      vy = (vy / speed) * BOMB_MAX_SPEED;
    }
    p.px = p.x - vx / 60;
    p.py = p.y - vy / 60;
  }
  burst(world, x, y, '#ff9d2e', 26);
  burst(world, x, y, '#5a5a5a', 14);
  world.sounds.push({ type: 'bomb' });
  world.shake = 14;
  world.score += 5;
  return true;
}

export function burst(world, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = world.random.range(0, Math.PI * 2);
    const speed = world.random.range(40, 320);
    world.fx.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 60,
      life: world.random.range(0.3, 0.9),
      max: 0.9,
      size: world.random.range(2, 6),
      color,
    });
  }
}

export function confetti(world, x, y) {
  const colors = ['#f2c230', '#d84a4a', '#4a90d8', '#58b368', '#b07a3e'];
  for (let i = 0; i < 90; i += 1) {
    world.fx.push({
      x: x + world.random.range(-40, 40),
      y: y + world.random.range(-20, 20),
      vx: world.random.range(-160, 160),
      vy: world.random.range(-320, -40),
      life: world.random.range(0.8, 1.6),
      max: 1.6,
      size: world.random.range(3, 7),
      color: colors[i % colors.length],
    });
  }
}

export function findBodyAt(world, x, y) {
  let bestBody = null;
  let bestDist = 48;
  for (const body of world.phys.bodies) {
    const c = bodyCenter(world.phys, body);
    const dist = Math.hypot(c.x - x, c.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      bestBody = body;
    }
  }
  return bestBody;
}

export function grabAt(world, x, y) {
  const body = findBodyAt(world, x, y);
  if (!body) return false;
  let nearest = -1;
  let nearestDist = Infinity;
  for (const index of body.parts) {
    const p = world.phys.particles[index];
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = index;
    }
  }
  world.drag = { particle: nearest, x, y, body };
  return true;
}

export function moveGrab(world, x, y) {
  if (world.drag) {
    world.drag.x = x;
    world.drag.y = y;
  }
}

export function releaseGrab(world) {
  world.drag = null;
}

function applyGrab(phys, drag) {
  if (!drag) return;
  const p = phys.particles[drag.particle];
  if (p.dead) return;
  const dx = drag.x - p.x;
  const dy = drag.y - p.y;
  p.x += dx * 0.35;
  p.y += dy * 0.35;
}

function stepFx(world, dt) {
  for (const f of world.fx) {
    f.life -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += 500 * dt;
    f.vx *= 0.99;
  }
  world.fx = world.fx.filter((f) => f.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
}

function crownOnGround(world) {
  const crown = world.tower?.crown;
  if (!crown || crown.dead) return false;
  const c = bodyCenter(world.phys, crown);
  return c.y > GROUND_Y - 40;
}

function towerScattered(world) {
  if (!world.tower) return 0;
  let scattered = 0;
  for (const crate of world.tower.crates) {
    if (crate.dead) { scattered += 1; continue; }
    const c = bodyCenter(world.phys, crate);
    if (Math.hypot(c.x - crate.startX, c.y - crate.startY) > 80) scattered += 1;
  }
  return scattered;
}

function starsFor(world, used, par) {
  if (world.levelIndex === 0) {
    const spent = (world.used.ball ?? 0) + (world.used.bomb ?? 0) * 2;
    return spent <= 3 ? 3 : spent <= 5 ? 2 : 1;
  }
  if (world.levelIndex === 1) {
    const planks = world.used.plank ?? 0;
    return planks <= 4 ? 3 : planks <= 5 ? 2 : 1;
  }
  if (world.levelIndex === 2) {
    const bombs = world.used.bomb ?? 0;
    return bombs <= 1 ? 3 : bombs <= 2 ? 2 : 1;
  }
  // Demolition: one bomb to flatten the wall is 3 stars, two is 2.
  const bombs = world.used.bomb ?? 0;
  return bombs <= 1 ? 3 : 2;
}

function checkWin(world) {
  if (world.mode !== 'challenge' || world.won) return 0;
  const level = world.level;
  let won = false;
  if (level.id === 'tower') {
    won = crownOnGround(world) || towerScattered(world) >= 7;
  } else if (level.id === 'bridge') {
    const flag = level.flag;
    for (const body of world.phys.bodies) {
      if (body.kind !== 'wheel') continue;
      const c = bodyCenter(world.phys, body);
      if (Math.hypot(c.x - flag.x, c.y - flag.y) < flag.r) { won = true; break; }
    }
  } else if (level.id === 'launch') {
    // Won when a crate comes to rest on the ledge top, inside the ring's reach.
    for (const body of world.phys.bodies) {
      if (body.kind !== 'crate') continue;
      const c = bodyCenter(world.phys, body);
      const v = bodyVelocity(world.phys, body);
      const speed = Math.hypot(v.x, v.y);
      if (c.x > 870 && c.x < 1130 && c.y > 480 && c.y < 580 && speed < 80) { won = true; break; }
    }
  } else if (level.id === 'demolition') {
    // Won when 8 of the wall's 12 crates are scattered (flown more than
    // 80 px from where they stood, or destroyed).
    let scattered = 0;
    for (const c of world.wall ?? []) {
      const p = bodyCenter(world.phys, c);
      if (c.dead || Math.hypot(p.x - c.startX, p.y - c.startY) > 80) scattered += 1;
    }
    won = scattered >= 8;
  }
  if (!won) return 0;
  world.won = true;
  world.winTime = world.time;
  world.stars = starsFor(world);
  world.score = 500 + world.stars * 250 - Math.floor(world.time) * 2;
  if (world.score < 100) world.score = 100;
  confetti(world, FIELD.width / 2, 240);
  world.sounds.push({ type: 'fanfare' });
  world.message = `${level.name} complete — ${world.stars} star${world.stars === 1 ? '' : 's'}! Score ${world.score}.`;
  world.messageUntil = world.time + 8;
  return EVENT_WIN;
}

export function stepWorld(world, dt = STEP) {
  world.time += dt;
  applyGrab(world.phys, world.drag);
  stepPhysics(world.phys, dt);
  // Impacts become dust, sound and mayhem points.
  for (const hit of world.phys.impacts) {
    if (hit.mag > 260) {
      burst(world, hit.x, hit.y, '#cbb98f', 3);
      world.sounds.push({ type: 'thud', mag: Math.min(1, hit.mag / 600) });
      world.shake = Math.max(world.shake, Math.min(6, hit.mag / 120));
      world.mayhem += 1;
    }
  }
  for (const brk of world.phys.breaks) {
    burst(world, brk.x, brk.y, '#d9a55f', 8);
    world.sounds.push({ type: 'crack', mag: 0.7 });
    world.shake = Math.max(world.shake, 5);
    world.mayhem += 5;
  }
  stepFx(world, dt);
  if (world.mode === MODE_SANDBOX) world.score = world.mayhem * 2;
  return checkWin(world);
}
