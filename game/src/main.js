// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// four screens: title, play, paused and level complete.
//
// ?seed=N fixes the random stream. ?shot=tower|bridge|launch|demolition (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, LEVELS, STEP, STARS_KEY } from './config.js';
import { createRandom } from './random.js';
import { buildLevel, buildSandboxScene, createWorld, detonate, findBodyAt, grabAt, moveGrab, releaseGrab, resetWorld, spawnAt, stepWorld } from './world.js';
import { removeBody } from './physics.js';
import {
  ACTION_CLEAR, ACTION_CONFIRM, ACTION_GRAVITY, ACTION_MUTE, ACTION_NEXT,
  ACTION_PAUSE, ACTION_RESET, ACTION_SANDBOX, createInput, wireToolbar,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const toolbar = wireToolbar({ onTool() {}, onLevel() {} });
  toolbar.setTool(scene.tool);
  toolbar.setLevel(scene.level);
  toolbar.setInventory(world.inventory);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  const toolbar = wireToolbar({
    onTool(tool) {
      world.tool = tool;
      toolbar.setTool(tool);
      audio.unlock();
      audio.play({ type: 'click' });
    },
    onLevel(index) {
      audio.unlock();
      if (index === -1) {
        buildSandboxScene(world);
        screen = SCREEN_PLAY;
        announce('Sandbox. Build anything, then smash it.');
      } else {
        buildLevel(world, index);
        screen = SCREEN_PLAY;
        announce(`${LEVELS[index].name}. ${LEVELS[index].goal}`);
      }
      toolbar.setLevel(index);
      toolbar.setInventory(world.inventory);
    },
  });
  toolbar.setTool(world.tool);
  toolbar.setLevel(-1);
  toolbar.setInventory(null);

  const input = createInput(canvas, {
    toWorld: renderer.toWorld,
    onTool(tool) {
      world.tool = tool;
      toolbar.setTool(tool);
      audio.play({ type: 'click' });
    },
    onDown(x, y) {
      audio.unlock();
      if (screen !== SCREEN_PLAY) return;
      if (world.tool === 'bomb') {
        detonate(world, x, y);
        toolbar.setInventory(world.inventory);
        return;
      }
      if (world.tool === 'grab') {
        grabAt(world, x, y);
        return;
      }
      if (world.tool === 'erase') {
        const body = findBodyAt(world, x, y);
        if (body) removeBody(world.phys, body);
        return;
      }
      if (world.tool === 'plank') {
        // The beam is drawn by dragging: down marks one end, up the other.
        world.plankStart = { x, y };
        return;
      }
      if (world.tool === 'rope') {
        spawnAt(world, 'rope', x, y);
        toolbar.setInventory(world.inventory);
        return;
      }
      spawnAt(world, world.tool, x, y);
      toolbar.setInventory(world.inventory);
    },
    onMove(x, y) {
      moveGrab(world, x, y);
    },
    onUp(x, y, start) {
      releaseGrab(world);
      if (screen === SCREEN_PLAY && world.tool === 'plank' && world.plankStart) {
        const from = world.plankStart;
        world.plankStart = null;
        const dx = x - from.x;
        const dy = y - from.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 30) {
          const len = Math.max(60, Math.min(380, dist));
          spawnAt(world, 'plank', (from.x + x) / 2, (from.y + y) / 2, Math.atan2(dy, dx), len);
        } else {
          spawnAt(world, 'plank', from.x, from.y, world.plankAngle);
          world.plankAngle += 0.12;
        }
        toolbar.setInventory(world.inventory);
      }
    },
  });

  function announce(message) {
    status.textContent = message;
  }

  function startSandbox() {
    buildSandboxScene(world);
    toolbar.setLevel(-1);
    toolbar.setInventory(null);
    screen = SCREEN_PLAY;
    announce('Sandbox. Build anything, then smash it.');
  }

  function endLevel() {
    screen = SCREEN_OVER;
    if (world.mode === 'sandbox' && world.score > best) {
      best = world.score;
      saveBest(best);
    }
    if (world.mode === 'challenge') {
      try {
        const saved = JSON.parse(window.localStorage.getItem(STARS_KEY) ?? '{}');
        const key = world.level.id;
        saved[key] = Math.max(saved[key] ?? 0, world.stars);
        window.localStorage.setItem(STARS_KEY, JSON.stringify(saved));
      } catch {
        // Storage off: stars last this visit only.
      }
    }
    announce(`Level complete. Score ${world.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      if (screen === SCREEN_OVER && world.mode === 'challenge') {
        const next = (world.levelIndex + 1) % LEVELS.length;
        buildLevel(world, next);
        toolbar.setLevel(next);
        toolbar.setInventory(world.inventory);
        screen = SCREEN_PLAY;
      } else startSandbox();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_RESET && screen !== SCREEN_TITLE) {
      resetWorld(world);
      toolbar.setInventory(world.inventory);
      screen = SCREEN_PLAY;
      announce('Level restarted.');
    }
    if (actions & ACTION_NEXT && screen === SCREEN_OVER && world.mode === 'challenge') {
      const next = (world.levelIndex + 1) % LEVELS.length;
      buildLevel(world, next);
      toolbar.setLevel(next);
      toolbar.setInventory(world.inventory);
      screen = SCREEN_PLAY;
    }
    if (actions & ACTION_SANDBOX) startSandbox();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_GRAVITY && screen === SCREEN_PLAY) {
      world.gravityFlipped = !world.gravityFlipped;
      world.phys.gravity = world.gravityFlipped ? -900 : 1500;
      announce(world.gravityFlipped ? 'Gravity flipped — everything floats up!' : 'Gravity back to normal.');
    }
    if (actions & ACTION_CLEAR && world.mode === 'sandbox') {
      buildSandboxScene(world);
      announce('Yard cleared.');
    }
  }

  function step() {
    const events = stepWorld(world, STEP);
    if (events === 1) endLevel();
    for (const sound of world.sounds.splice(0)) audio.play(sound);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tumbleworks. Press Space or click a level to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
