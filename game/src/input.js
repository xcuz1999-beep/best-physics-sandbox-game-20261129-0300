// Input: the mouse and the keyboard, translated into tool picks and world actions.
// The canvas never learns about keys; the world never learns about pixels.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_NEXT = 8;
export const ACTION_SANDBOX = 16;
export const ACTION_MUTE = 32;
export const ACTION_GRAVITY = 64;
export const ACTION_CLEAR = 128;

export function createInput(canvas, hooks) {
  const input = {
    tool: 'ball',
    pointerDown: false,
    pointer: { x: 0, y: 0 },
    dragStart: null,
    actions: 0,
  };
  let queued = 0;

  function worldPoint(event) {
    return hooks.toWorld(event.clientX, event.clientY);
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const point = worldPoint(event);
    input.pointerDown = true;
    input.pointer = point;
    input.dragStart = point;
    hooks.onDown(point.x, point.y, event.button);
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = worldPoint(event);
    input.pointer = point;
    if (input.pointerDown) hooks.onMove(point.x, point.y);
  });
  canvas.addEventListener('pointerup', (event) => {
    const point = worldPoint(event);
    input.pointerDown = false;
    const start = input.dragStart;
    input.dragStart = null;
    hooks.onUp(point.x, point.y, start);
  });
  canvas.addEventListener('pointercancel', () => {
    input.pointerDown = false;
    input.dragStart = null;
    hooks.onUp(input.pointer.x, input.pointer.y, null);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const toolKeys = { 1: 'ball', 2: 'crate', 3: 'plank', 4: 'wheel', 5: 'rope', 6: 'bomb', 7: 'grab', 8: 'erase' };
    if (toolKeys[event.key]) {
      hooks.onTool(toolKeys[event.key]);
      return;
    }
    if (key === ' ' || key === 'enter') { queued |= ACTION_CONFIRM; event.preventDefault(); }
    else if (key === 'p' || key === 'escape') queued |= ACTION_PAUSE;
    else if (key === 'r') queued |= ACTION_RESET;
    else if (key === 'n') queued |= ACTION_NEXT;
    else if (key === 'c') queued |= ACTION_SANDBOX;
    else if (key === 'm') queued |= ACTION_MUTE;
    else if (key === 'g') queued |= ACTION_GRAVITY;
    else if (key === 'x') queued |= ACTION_CLEAR;
  });

  function takeActions() {
    const taken = queued;
    queued = 0;
    return taken;
  }

  return { ...input, takeActions };
}

// The toolbar is plain DOM above the canvas: this wires its buttons to the same
// tool picks the keyboard sends, and keeps the active button lit.
export function wireToolbar(hooks) {
  const bar = document.getElementById('toolbar');
  if (!bar) return { setTool() {}, setInventory() {}, setLevel() {} };
  const buttons = [...bar.querySelectorAll('[data-tool]')];
  function setTool(tool) {
    for (const button of buttons) button.classList.toggle('active', button.dataset.tool === tool);
    const hint = document.getElementById('tool-hint');
    if (hint) {
      const found = buttons.find((b) => b.dataset.tool === tool);
      hint.textContent = found ? found.dataset.hint || '' : '';
    }
  }
  for (const button of buttons) {
    button.addEventListener('click', () => hooks.onTool(button.dataset.tool));
  }
  const levels = document.getElementById('levels');
  if (levels) {
    levels.addEventListener('click', (event) => {
      const button = event.target.closest('[data-level]');
      if (button) hooks.onLevel(Number(button.dataset.level));
    });
  }
  function setInventory(inventory) {
    for (const button of buttons) {
      const count = button.querySelector('.count');
      if (!count) continue;
      if (inventory === null) { count.textContent = '∞'; continue; }
      const left = inventory[button.dataset.tool];
      count.textContent = left === undefined ? '—' : String(left);
    }
  }
  function setLevel(index) {
    if (!levels) return;
    for (const button of levels.querySelectorAll('[data-level]')) {
      button.classList.toggle('active', Number(button.dataset.level) === index);
    }
  }
  return { setTool, setInventory, setLevel };
}
