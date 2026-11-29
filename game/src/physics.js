// The verlet physics core: particles, links, static segments and the solver that
// moves them. Nothing here knows about tools, levels or drawing — it only integrates,
// constrains, collides and reports the impacts it felt.
import { FIELD, GRAVITY, STEP } from './config.js';

const SOLVE_ROUNDS = 8;
// collideStatic runs once per solver round in each of two half-steps, so one
// step applies its friction up to 16 times: unscaled, a ball rolling down
// a ramp lost 25% of its speed every step and stopped dead mid-slope.
// Friction is a per-step effect, so each application takes a sixteenth of
// it. Grip squares: a ball's low grip (0.15) keeps its rolling friction
// light, while ordinary parts (grip 1) get the full per-step effect.
const FRICTION_APPLICATIONS = SOLVE_ROUNDS * 2;

export function createPhysics() {
  return {
    particles: [],
    links: [],
    statics: [],
    bodies: [],
    impacts: [],
    breaks: [],
    nextBodyId: 1,
    gravity: GRAVITY,
    time: 0,
  };
}

export function addParticle(phys, x, y, radius, invMass, fixed = false, options = {}) {
  const index = phys.particles.length;
  phys.particles.push({
    x, y, px: x, py: y, r: radius, invM: fixed ? 0 : invMass, fixed, dead: false,
    // Grip multiplies how strongly a ground surface damps this particle's
    // sideways slide. Balls carry a low grip (0.15) so they roll instead of
    // sliding to a stop; a part that must plant would carry a high one.
    grip: options.grip ?? 1,
  });
  return index;
}

export function addLink(phys, a, b, options = {}) {
  const pa = phys.particles[a];
  const pb = phys.particles[b];
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const index = phys.links.length;
  phys.links.push({
    a, b, rest,
    stiff: options.stiff ?? 1,
    breakAt: options.breakAt ?? Infinity,
    rope: options.rope ?? false,
    dead: false,
  });
  return index;
}

export function addStatic(phys, x1, y1, x2, y2, options = {}) {
  phys.statics.push({
    x1, y1, x2, y2,
    friction: options.friction ?? 0.6,
    bounce: options.bounce ?? 0.15,
    // The solid side's unit normal: a part is kept on this side of the line.
    // Without it the segment is a thin rod and a part that slips a hair past
    // it is pushed further away instead of back — which is how a crate
    // standing exactly on the ground sank straight through it.
    nx: options.nx,
    ny: options.ny,
  });
}

export function registerBody(phys, body) {
  body.id = phys.nextBodyId;
  phys.nextBodyId += 1;
  for (const index of body.parts) phys.particles[index].body = body.id;
  for (const index of body.links) phys.links[index].body = body.id;
  phys.bodies.push(body);
  return body;
}

export function removeBody(phys, body) {
  for (const index of body.parts) phys.particles[index].dead = true;
  for (const index of body.links) phys.links[index].dead = true;
  body.dead = true;
  phys.bodies = phys.bodies.filter((other) => other !== body);
}

function integrate(phys, dt) {
  const g = phys.gravity * dt * dt;
  for (const p of phys.particles) {
    if (p.fixed || p.dead) continue;
    const vx = (p.x - p.px) * 0.998;
    const vy = (p.y - p.py) * 0.998;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + g;
  }
}

function solveLinks(phys) {
  for (const link of phys.links) {
    if (link.dead) continue;
    const a = phys.particles[link.a];
    const b = phys.particles[link.b];
    if (a.dead || b.dead) continue;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    // A rope only pulls when it is stretched; slack is free.
    if (link.rope && dist <= link.rest) continue;
    const strain = Math.abs(dist - link.rest) / link.rest;
    if (strain > link.breakAt) {
      link.dead = true;
      phys.breaks.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, mag: strain });
      continue;
    }
    const diff = ((dist - link.rest) / dist) * link.stiff;
    const total = a.invM + b.invM;
    if (total === 0) continue;
    dx *= diff;
    dy *= diff;
    const wa = a.invM / total;
    const wb = b.invM / total;
    a.x += dx * wa;
    a.y += dy * wa;
    b.x -= dx * wb;
    b.y -= dy * wb;
  }
}

function collideStatic(phys) {
  for (const p of phys.particles) {
    if (p.fixed || p.dead) continue;
    for (const s of phys.statics) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t;
      const cy = s.y1 + dy * t;
      if (s.nx !== undefined && s.ny !== undefined && t > 0 && t < 1) {
        // Interior of the segment: one-sided, the part stays on the
        // normal's side, a radius out.
        const d = (p.x - cx) * s.nx + (p.y - cy) * s.ny;
        if (d >= p.r) continue;
        // Only resolve a real penetration: a part far on the wrong side of
        // the line (d very negative) has not reached the segment at all —
        // pushing it the whole way to the normal's side teleports it. (A
        // crate left of the launch ledge's wall was teleported +427 px
        // through the wall, and a crate under the ledge was popped onto
        // it.) The slack covers one fast half-step so a part cannot tunnel
        // through in a single step and then be ignored.
        if (d < -p.r - 16) continue;
        const push = p.r - d;
        p.x += s.nx * push;
        p.y += s.ny * push;
        // Move the previous position by the same push: a positional
        // correction is not a velocity. Without this, the push itself adds
        // (push per half-step) to the implied velocity — a fast part
        // clipping a corner gains ~800 px/s out of nothing and is flung
        // across the yard (the launch level's crate reversed from +600 to
        // -1240 px/s in a quarter of a second off the ledge corner).
        p.px += s.nx * push;
        p.py += s.ny * push;
        let vx = p.x - p.px;
        let vy = p.y - p.py;
        const vn = vx * s.nx + vy * s.ny;
        if (vn < 0) {
          const e = s.bounce;
          vx -= (1 + e) * vn * s.nx;
          vy -= (1 + e) * vn * s.ny;
          const tx = -s.ny;
          const ty = s.nx;
          const vt = vx * tx + vy * ty;
          const grip = p.grip ?? 1;
          const damp = Math.max(0, 1 - (s.friction * 0.03 * grip * grip) / FRICTION_APPLICATIONS);
          vx = vx - vt * tx * (1 - damp);
          vy = vy - vt * ty * (1 - damp);
          p.px = p.x - vx;
          p.py = p.y - vy;
          if (-vn > 90) phys.impacts.push({ x: p.x, y: p.y, mag: -vn });
        }
        continue;
      }
      // At a segment's end the normal has no meaning: the corner is a round
      // post, and a part is pushed radially away from it. (Pushing along the
      // normal here would teleport a part that slips past the edge.)
      let nx = p.x - cx;
      let ny = p.y - cy;
      const dist = Math.hypot(nx, ny);
      if (dist >= p.r || dist === 0) continue;
      nx /= dist;
      ny /= dist;
      const push = p.r - dist;
      p.x += nx * push;
      p.y += ny * push;
      // Same as above: the corner push is positional, not a velocity.
      p.px += nx * push;
      p.py += ny * push;
      // Bounce and friction through the velocity the particle carries.
      let vx = p.x - p.px;
      let vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        const e = s.bounce;
        vx -= (1 + e) * vn * nx;
        vy -= (1 + e) * vn * ny;
        const tx = -ny;
        const ty = nx;
        const vt = vx * tx + vy * ty;
        const grip = p.grip ?? 1;
        const damp = Math.max(0, 1 - (s.friction * 0.03 * grip * grip) / FRICTION_APPLICATIONS);
        vx = vx - vt * tx * (1 - damp);
        vy = vy - vt * ty * (1 - damp);
        p.px = p.x - vx;
        p.py = p.y - vy;
        if (-vn > 90) phys.impacts.push({ x: p.x, y: p.y, mag: -vn });
      }
    }
  }
}

// A particle resting against a link's edge: links are solid surfaces, so a
// plank can hold a wheel, a crate can sit on a plank, and a falling crate
// can shove the next one over. Ropes are lines, not surfaces, and a body
// never collides with its own links.
// NOTE: the separations here are positional only (previous positions move
// with them, as in collideStatic) — the reflection below is the only
// velocity change. A positional push that also moved the previous position
// would invent velocity and fling parts across the yard.
function collideLinks(phys) {
  const list = phys.particles;
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    if (p.fixed || p.dead) continue;
    for (const link of phys.links) {
      if (link.dead || link.rope) continue;
      if (link.a === i || link.b === i) continue;
      if (p.body !== undefined && link.body !== undefined && p.body === link.body) continue;
      const a = list[link.a];
      const b = list[link.b];
      if (a.dead || b.dead) continue;
      const minDist = p.r + 2;
      if (p.x < Math.min(a.x, b.x) - minDist || p.x > Math.max(a.x, b.x) + minDist) continue;
      if (p.y < Math.min(a.y, b.y) - minDist || p.y > Math.max(a.y, b.y) + minDist) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      let nx = p.x - cx;
      let ny = p.y - cy;
      const dist = Math.hypot(nx, ny);
      if (dist >= minDist || dist === 0) continue;
      nx /= dist;
      ny /= dist;
      // Two-way: the particle is pushed out and the link's ends take the
      // opposite push, weighted by inverse mass and by how close the contact
      // is to each end — so a heavy ball really does press a plank down,
      // instead of the plank ignoring the ball.
      const push = minDist - dist;
      const wP = p.invM;
      const wA = a.invM * (1 - t);
      const wB = b.invM * t;
      const total = wP + wA + wB;
      if (total === 0) continue;
      // Positional only (see collideStatic): move previous positions by the
      // same deltas, so the separation does not invent velocity. The
      // reflection below is the only velocity change, and it is the
      // bounce the player sees.
      const dpx = nx * push * (wP / total);
      const dpy = ny * push * (wP / total);
      const dax = -nx * push * (wA / total);
      const day = -ny * push * (wA / total);
      const dbx = -nx * push * (wB / total);
      const dby = -ny * push * (wB / total);
      p.x += dpx;
      p.y += dpy;
      p.px += dpx;
      p.py += dpy;
      a.x += dax;
      a.y += day;
      a.px += dax;
      a.py += day;
      b.x += dbx;
      b.y += dby;
      b.px += dbx;
      b.py += dby;
      let vx = p.x - p.px;
      let vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        // A soft landing, not a trampoline: the old 1.15 factor bounced a
        // ball straight back off a crate's face at 30 px/s, so it could
        // never lean on a wall long enough to dent it. The ball's bounce
        // off the ground still comes from its material bounce in
        // collideStatic.
        vx -= 0.3 * vn * nx;
        vy -= 0.3 * vn * ny;
        p.px = p.x - vx;
        p.py = p.y - vy;
      }
    }
  }
}

function collideParticles(phys) {
  const list = phys.particles;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (a.dead) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (min - dist) / 2;
      const total = a.invM + b.invM;
      if (total === 0) continue;
      const wa = a.invM / total;
      const wb = b.invM / total;
      // Positional only (see collideStatic): move previous positions too.
      const dax = -nx * overlap * 2 * wa;
      const day = -ny * overlap * 2 * wa;
      const dbx = nx * overlap * 2 * wb;
      const dby = ny * overlap * 2 * wb;
      a.x += dax;
      a.y += day;
      a.px += dax;
      a.py += day;
      b.x += dbx;
      b.y += dby;
      b.px += dbx;
      b.py += dby;
    }
  }
}

function dropLost(phys) {
  for (const body of [...phys.bodies]) {
    let lost = true;
    for (const index of body.parts) {
      const p = phys.particles[index];
      if (!p.dead && p.y < FIELD.height + 260) { lost = false; break; }
    }
    if (lost) removeBody(phys, body);
  }
}

export function stepPhysics(phys, dt = STEP) {
  phys.impacts.length = 0;
  phys.breaks.length = 0;
  // Two half-steps: a fast part moves half as far per step, so it cannot jump
  // clean through a ground segment between two collision checks.
  for (let half = 0; half < 2; half += 1) {
    integrate(phys, dt / 2);
    for (let round = 0; round < SOLVE_ROUNDS; round += 1) {
      solveLinks(phys);
      collideStatic(phys);
      collideLinks(phys);
      collideParticles(phys);
    }
  }
  // Dead links stay in the array: bodies hold link indices, so filtering here
  // would shift every index that comes after a broken link.
  dropLost(phys);
  phys.time += dt;
}
