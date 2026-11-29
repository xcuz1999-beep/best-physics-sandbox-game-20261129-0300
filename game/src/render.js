// The renderer: everything the player sees, painted on one canvas in field
// coordinates (1280x720) and scaled to fit the window, plus the title, pause
// and level-complete screens.
import { FIELD, GROUND_Y } from './config.js';
import { bodyCenter } from './bodies.js';
import { MATERIALS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * view.dpr));
    canvas.height = Math.max(1, Math.round(rect.height * view.dpr));
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.scale = scale;
    view.ox = (canvas.width - FIELD.width * scale) / 2;
    view.oy = (canvas.height - FIELD.height * scale) / 2;
  }

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * view.dpr;
    const py = (clientY - rect.top) * view.dpr;
    return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
  }

  function beginFrame(world) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
    const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + shakeX * view.scale, view.oy + shakeY * view.scale);
  }

  function drawSky(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, '#7ec3ee');
    sky.addColorStop(0.62, '#cfe9f7');
    sky.addColorStop(1, '#f6e3b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun.
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath();
    ctx.arc(1150, 86, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 74, 0.25)';
    ctx.beginPath();
    ctx.arc(1150, 86, 62, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + time * 12) % 1500) - 120;
      const cy = 70 + i * 42;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44, cy + 8, 52, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fbf7f';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(320, 520, 640, GROUND_Y);
    ctx.quadraticCurveTo(960, 540, 1280, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawStatics(world) {
    const level = world.level;
    // Dirt below the ground line.
    ctx.fillStyle = '#8a6a44';
    if (level && level.id === 'bridge') {
      ctx.fillRect(0, GROUND_Y, 470, FIELD.height - GROUND_Y);
      ctx.fillRect(810, GROUND_Y, 470, FIELD.height - GROUND_Y);
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(470, GROUND_Y, 12, FIELD.height - GROUND_Y);
      ctx.fillRect(798, GROUND_Y, 12, FIELD.height - GROUND_Y);
    } else {
      ctx.fillRect(0, GROUND_Y, FIELD.width, FIELD.height - GROUND_Y);
    }
    // Grass strip on every horizontal ground top.
    ctx.fillStyle = '#58b368';
    if (level && level.id === 'bridge') {
      ctx.fillRect(0, GROUND_Y, 470, 10);
      ctx.fillRect(810, GROUND_Y, 470, 10);
    } else {
      ctx.fillRect(0, GROUND_Y, FIELD.width, 10);
    }
    // The ledge reads as built stone.
    if (level && level.id === 'launch') {
      ctx.fillStyle = '#6f6a63';
      ctx.fillRect(880, 560, 240, FIELD.height - 560);
      ctx.fillStyle = '#8a8478';
      ctx.fillRect(880, 560, 240, 10);
    }
    // Every static segment gets a drawn edge so ramps and walls are visible.
    ctx.strokeStyle = 'rgba(40,30,20,0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const s of world.phys.statics) {
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  function drawFlagZone(world) {
    const level = world.level;
    if (!level) return;
    if (level.id === 'bridge' && level.flag) {
      const f = level.flag;
      ctx.strokeStyle = 'rgba(242,194,48,0.9)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#3a2c18';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(f.x + 34, GROUND_Y);
      ctx.lineTo(f.x + 34, GROUND_Y - 96);
      ctx.stroke();
      ctx.fillStyle = '#d84a4a';
      ctx.beginPath();
      ctx.moveTo(f.x + 34, GROUND_Y - 96);
      ctx.lineTo(f.x + 78, GROUND_Y - 80);
      ctx.lineTo(f.x + 34, GROUND_Y - 64);
      ctx.closePath();
      ctx.fill();
    }
    if (level.id === 'launch' && level.target) {
      const t = level.target;
      const pulse = 1 + Math.sin(world.time * 3) * 0.06;
      ctx.strokeStyle = '#f2c230';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 40, t.r * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(242,194,48,0.18)';
      ctx.beginPath();
      ctx.arc(t.x, t.y - 40, t.r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7d5426';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TARGET', t.x, t.y - 40 + 7);
    }
  }

  function drawBody(world, body) {
    const p = world.phys.particles;
    const mat = MATERIALS[body.material] || MATERIALS.wood;
    if (body.kind === 'ball') {
      const pt = p[body.parts[0]];
      const grad = ctx.createRadialGradient(pt.x - body.radius * 0.35, pt.y - body.radius * 0.35, 2, pt.x, pt.y, body.radius);
      grad.addColorStop(0, shade(body.color, 70));
      grad.addColorStop(1, shade(body.color, -40));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, body.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(pt.x - body.radius * 0.35, pt.y - body.radius * 0.4, body.radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      if (body.crown) {
        ctx.fillStyle = '#fff3b0';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♛', pt.x, pt.y + 9);
      }
      return;
    }
    if (body.kind === 'crate') {
      // A crate is drawn as the solid box it is — centre and angle from its
      // corners, fixed size — so a crate whose frame has snapped still reads
      // as a crate instead of a giant quad between scattered corners.
      const c = [p[body.parts[0]], p[body.parts[1]], p[body.parts[2]], p[body.parts[3]]];
      const centre = bodyCenter(world.phys, body);
      const angle = Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x);
      const half = body.size / 2;
      ctx.save();
      ctx.translate(centre.x, centre.y);
      ctx.rotate(angle);
      ctx.fillStyle = body.color;
      ctx.fillRect(-half, -half, body.size, body.size);
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 3;
      ctx.strokeRect(-half, -half, body.size, body.size);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-half, -half);
      ctx.lineTo(half, half);
      ctx.moveTo(half, -half);
      ctx.lineTo(-half, half);
      ctx.stroke();
      if (body.crown) {
        ctx.fillStyle = '#fff3b0';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♛', 0, 9);
      }
      ctx.restore();
      return;
    }
    if (body.kind === 'plank') {
      const a = p[body.parts[0]];
      const b = p[body.parts[2]];
      ctx.strokeStyle = body.color;
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      for (const pt of [a, b]) {
        ctx.fillStyle = mat.dark;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (body.kind === 'wheel') {
      const hub = p[body.parts[0]];
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, body.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      for (let i = 1; i < body.parts.length; i += 1) {
        const rim = p[body.parts[i]];
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(rim.x, rim.y);
        ctx.stroke();
      }
      ctx.fillStyle = '#f2c230';
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 6, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (body.kind === 'rope') {
      ctx.strokeStyle = '#a8874f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p[body.parts[0]].x, p[body.parts[0]].y);
      for (let i = 1; i < body.parts.length; i += 1) ctx.lineTo(p[body.parts[i]].x, p[body.parts[i]].y);
      ctx.stroke();
      return;
    }
  }

  function drawFx(world) {
    for (const f of world.fx) {
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.fillStyle = f.color;
      ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(world, screen, best) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(16,20,28,0.72)';
    const title = world.mode === 'challenge' ? world.level.name : 'Sandbox';
    ctx.fillRect(16, 14, 430, 58);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(`TUMBLEWORKS — ${title}`, 28, 40);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    const goal = world.mode === 'challenge' ? world.level.goal : 'Free play — build, break, launch.';
    ctx.fillText(goal.length > 52 ? goal.slice(0, 52) + '…' : goal, 28, 62);
    ctx.fillStyle = 'rgba(16,20,28,0.72)';
    ctx.fillRect(FIELD.width - 246, 14, 230, 58);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${world.score}`, FIELD.width - 28, 40);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    const stars = world.mode === 'challenge' ? `★`.repeat(world.stars) + `☆`.repeat(3 - world.stars) : `Best ${Math.max(best, world.score)}`;
    ctx.fillText(world.mode === 'challenge' ? `Stars ${stars}` : stars, FIELD.width - 28, 62);
    ctx.textAlign = 'left';
    if (world.message && world.time < world.messageUntil) {
      ctx.font = '16px sans-serif';
      const w = ctx.measureText(world.message).width + 28;
      ctx.fillStyle = 'rgba(16,20,28,0.72)';
      ctx.fillRect((FIELD.width - w) / 2, 84, w, 32);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, FIELD.width / 2, 106);
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', 'Space to keep playing · R to restart');
    }
    if (screen === SCREEN_OVER && world.won) {
      overlay(
        `${world.level.name} complete!`,
        `${'★'.repeat(world.stars)}${'☆'.repeat(3 - world.stars)}   Score ${world.score}   —   N next level · C sandbox · R replay`,
      );
    }
  }

  function overlay(title, sub) {
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(sub, FIELD.width / 2, FIELD.height / 2 + 34);
    ctx.textAlign = 'left';
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TUMBLEWORKS', FIELD.width / 2, 250);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('GRAVITY YARD — build it, break it, launch it', FIELD.width / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText('A physics sandbox: stack crates, span gaps, topple towers,', FIELD.width / 2, 380);
    ctx.fillText('launch crates into the gold ring and flatten the wall.', FIELD.width / 2, 410);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffd94a';
    ctx.fillText('Click a level above, or press Space to play the Sandbox', FIELD.width / 2, 480);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#dfe9f5';
    ctx.fillText('Mouse builds and grabs · Keys 1–8 pick a tool · G flips gravity · M mutes', FIELD.width / 2, 520);
    if (best > 0) {
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`Best sandbox score: ${best}`, FIELD.width / 2, 556);
    }
    ctx.textAlign = 'left';
  }

  function draw(world, screen, best) {
    beginFrame(world);
    drawSky(world.time);
    drawStatics(world);
    drawFlagZone(world);
    for (const body of world.phys.bodies) drawBody(world, body);
    drawFx(world);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else drawHud(world, screen, best);
  }

  return { draw, toWorld };
}
