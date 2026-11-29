// Body factories: every part the player can build is assembled here from particles
// and links, so the world never touches the solver's arrays directly.
import { MATERIALS } from './config.js';
import { addLink, addParticle, registerBody } from './physics.js';

function makeBody(phys, kind, parts, links, extra = {}) {
  return registerBody(phys, { kind, parts, links, dead: false, ...extra });
}

export function bodyCenter(phys, body) {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const index of body.parts) {
    const p = phys.particles[index];
    if (p.dead) continue;
    x += p.x;
    y += p.y;
    n += 1;
  }
  return n === 0 ? { x: 0, y: 0 } : { x: x / n, y: y / n };
}

export function bodyVelocity(phys, body) {
  let vx = 0;
  let vy = 0;
  let n = 0;
  for (const index of body.parts) {
    const p = phys.particles[index];
    if (p.dead) continue;
    vx += p.x - p.px;
    vy += p.y - p.py;
    n += 1;
  }
  return n === 0 ? { x: 0, y: 0 } : { x: (vx / n) * 60, y: (vy / n) * 60 };
}

export function makeBall(phys, x, y, radius = 20, material = 'rubber') {
  const mat = MATERIALS[material];
  const invM = 1 / (mat.density * radius * radius / 400);
  // A ball rolls: its ground friction is a tenth of a sliding part's, or
  // it cannot cross the yard — it lost two thirds of its speed every
  // second on flat ground and stopped 50 px short of the bowling pins.
  // (Grip squares in the friction code, so 0.15 here is ~2% of a grip-1
  // part's friction.)
  const part = addParticle(phys, x, y, radius, invM, false, { grip: 0.15 });
  return makeBody(phys, 'ball', [part], [], { radius, material, color: mat.color });
}

export function makeCrate(phys, x, y, size = 64, material = 'wood') {
  const mat = MATERIALS[material];
  const half = size / 2;
  const invM = 1 / (mat.density * size * size / 1600);
  const corners = [
    addParticle(phys, x - half, y - half, 7, invM),
    addParticle(phys, x + half, y - half, 7, invM),
    addParticle(phys, x + half, y + half, 7, invM),
    addParticle(phys, x - half, y + half, 7, invM),
  ];
  const links = [
    addLink(phys, corners[0], corners[1], { breakAt: 0.9 }),
    addLink(phys, corners[1], corners[2], { breakAt: 0.9 }),
    addLink(phys, corners[2], corners[3], { breakAt: 0.9 }),
    addLink(phys, corners[3], corners[0], { breakAt: 0.9 }),
    addLink(phys, corners[0], corners[2], { breakAt: 0.9 }),
    addLink(phys, corners[1], corners[3], { breakAt: 0.9 }),
  ];
  return makeBody(phys, 'crate', corners, links, {
    size, material, color: mat.color, startX: x, startY: y,
  });
}

export function makePlank(phys, x, y, length = 180, angle = 0, material = 'wood') {
  const mat = MATERIALS[material];
  const invM = 1 / (mat.density * length / 90);
  const dx = Math.cos(angle) * length / 2;
  const dy = Math.sin(angle) * length / 2;
  const mid = { x, y };
  const a = addParticle(phys, x - dx, y - dy, 7, invM);
  const b = addParticle(phys, mid.x, mid.y, 7, invM);
  const c = addParticle(phys, x + dx, y + dy, 7, invM);
  const links = [
    addLink(phys, a, b, { breakAt: 0.9 }),
    addLink(phys, b, c, { breakAt: 0.9 }),
    addLink(phys, a, c, { breakAt: 0.9 }),
  ];
  return makeBody(phys, 'plank', [a, b, c], links, {
    length, angle, material, color: mat.color, startX: x, startY: y,
  });
}

export function makeWheel(phys, x, y, radius = 30, material = 'metal') {
  const mat = MATERIALS[material];
  const hub = addParticle(phys, x, y, 8, 1 / (mat.density * 2));
  const rim = [];
  const links = [];
  const spokes = 6;
  for (let i = 0; i < spokes; i += 1) {
    const a = (i / spokes) * Math.PI * 2;
    rim.push(addParticle(phys, x + Math.cos(a) * radius, y + Math.sin(a) * radius, 7, 1 / (mat.density * 0.8)));
  }
  for (let i = 0; i < spokes; i += 1) {
    links.push(addLink(phys, hub, rim[i], { stiff: 1 }));
    links.push(addLink(phys, rim[i], rim[(i + 1) % spokes], { stiff: 1 }));
  }
  return makeBody(phys, 'wheel', [hub, ...rim], links, {
    radius, material, color: mat.color, startX: x, startY: y,
  });
}

export function makeRope(phys, x, y, length = 160, segments = 8, anchor = true) {
  const step = length / segments;
  const parts = [];
  for (let i = 0; i <= segments; i += 1) {
    parts.push(addParticle(phys, x, y + i * step, 4, 1 / 12, anchor && i === 0));
  }
  const links = [];
  for (let i = 0; i < segments; i += 1) {
    links.push(addLink(phys, parts[i], parts[i + 1], { rope: true, stiff: 1 }));
  }
  return makeBody(phys, 'rope', parts, links, { length, material: 'wood', color: '#c9a86a' });
}

export function makeTower(phys, baseX, groundY) {
  const crates = [];
  const size = 62;
  const rows = [4, 3, 2, 1];
  rows.forEach((count, row) => {
    const y = groundY - size / 2 - row * size;
    for (let i = 0; i < count; i += 1) {
      const x = baseX + (i - (count - 1) / 2) * (size + 2);
      crates.push(makeCrate(phys, x, y, size, 'wood'));
    }
  });
  const crown = makeCrate(phys, baseX, groundY - size / 2 - rows.length * size - 26, 46, 'gold');
  crown.crown = true;
  return { crates, crown };
}
