// Tumbleworks — Gravity Yard: tuning, tools, materials and the four challenge levels.
// One file, one job: every number the physics, the world and the renderer agree on.
export const STEP = 1 / 60;
export const FIELD = { width: 1280, height: 720 };
export const GRAVITY = 1500;
export const BEST_KEY = 'tumbleworks-best';
export const STARS_KEY = 'tumbleworks-stars';

export const TOOLS = [
  { id: 'ball', key: '1', name: 'Ball', glyph: '●', hint: 'Drop a bouncy ball' },
  { id: 'crate', key: '2', name: 'Crate', glyph: '■', hint: 'Stack a wooden crate' },
  { id: 'plank', key: '3', name: 'Plank', glyph: '▬', hint: 'Drag to lay a beam between two points' },
  { id: 'wheel', key: '4', name: 'Wheel', glyph: '◉', hint: 'Roll a wheel' },
  { id: 'rope', key: '5', name: 'Rope', glyph: '∿', hint: 'Hang a rope from the sky' },
  { id: 'bomb', key: '6', name: 'Bomb', glyph: '✸', hint: 'Blast everything nearby' },
  { id: 'grab', key: '7', name: 'Grab', glyph: '✋', hint: 'Drag parts around' },
  { id: 'erase', key: '8', name: 'Erase', glyph: '⌫', hint: 'Remove a part' },
];

export const MATERIALS = {
  wood: { density: 1.0, bounce: 0.15, color: '#b07a3e', dark: '#7d5426', light: '#d9a55f' },
  metal: { density: 2.4, bounce: 0.2, color: '#8d99a8', dark: '#5b6673', light: '#c3cedb' },
  rubber: { density: 0.9, bounce: 0.62, color: '#d84a4a', dark: '#9c2f2f', light: '#f27d7d' },
  stone: { density: 3.0, bounce: 0.05, color: '#6f6a63', dark: '#4a4640', light: '#9a948a' },
  gold: { density: 2.0, bounce: 0.3, color: '#f2c230', dark: '#a97f10', light: '#ffe27a' },
};

export const GROUND_Y = 640;

// The four challenges. Each names its statics (ground, walls, cliffs, ledges),
// the parts it starts with, what the player may spend, and how winning is judged.
export const LEVELS = [
  {
    id: 'tower',
    name: 'Topple the Tower',
    short: 'Tower',
    goal: 'Knock the golden crown to the ground, or scatter 7 tower crates.',
    inventory: { ball: 5, bomb: 2 },
    statics: [
      { x1: 0, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, n: [0, -1] },
      { x1: 0, y1: 0, x2: 0, y2: GROUND_Y, n: [1, 0] },
      { x1: 1280, y1: 0, x2: 1280, y2: GROUND_Y, n: [-1, 0] },
    ],
    par: { balls: 3, bombs: 1 },
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    short: 'Bridge',
    goal: 'Span the chasm with planks, then roll the wheel into the flag zone.',
    inventory: { plank: 6, wheel: 2 },
    // Bridge planks are long beams: one laid straight across rests on both
    // cliffs, so a span the player draws is a bridge that holds.
    plankLength: 380,
    statics: [
      { x1: 0, y1: GROUND_Y, x2: 470, y2: GROUND_Y, n: [0, -1] },
      { x1: 810, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, n: [0, -1] },
      { x1: 0, y1: 0, x2: 0, y2: GROUND_Y, n: [1, 0] },
      { x1: 1280, y1: 0, x2: 1280, y2: GROUND_Y, n: [-1, 0] },
      { x1: 470, y1: GROUND_Y, x2: 470, y2: 720, n: [1, 0] },
      { x1: 810, y1: GROUND_Y, x2: 810, y2: 720, n: [-1, 0] },
    ],
    flag: { x: 1120, y: GROUND_Y - 46, r: 52 },
    par: { planks: 4, wheels: 1 },
  },
  {
    id: 'launch',
    name: 'Launch the Crate',
    short: 'Launch',
    goal: 'Blast a crate onto the ledge and hold it in the gold ring.',
    inventory: { crate: 3, bomb: 2, ball: 2 },
    statics: [
      { x1: 0, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, n: [0, -1] },
      { x1: 0, y1: 0, x2: 0, y2: GROUND_Y, n: [1, 0] },
      { x1: 1280, y1: 0, x2: 1280, y2: GROUND_Y, n: [-1, 0] },
      // The near ledge that holds the target ring. Its top is rough wood
      // (friction 3): a crate blasted onto it stops instead of sliding
      // off the far edge after the win.
      { x1: 880, y1: 560, x2: 1120, y2: 560, n: [0, -1], friction: 3 },
      { x1: 1120, y1: 560, x2: 1120, y2: GROUND_Y, n: [1, 0] },
      // The ledge's left face: without it the block is open on this side,
      // so a crate landing straddled over the corner sinks its lower
      // particle into the block where no face resolves it; the rigid
      // frame's links store the strain and then catapult the crate off
      // the yard (vy -1227 px/s in the step trace). A face here pushes
      // that particle back out to the left instead.
      { x1: 880, y1: 560, x2: 880, y2: GROUND_Y, n: [-1, 0] },
    ],
    target: { x: 1000, y: 560, r: 58 },
    par: { crates: 1, bombs: 1 },
  },
  {
    id: 'demolition',
    name: 'Demolition Wall',
    short: 'Demolition',
    goal: 'Flatten the wall — scatter 8 of its 12 crates with 2 bombs.',
    inventory: { bomb: 2, ball: 2 },
    statics: [
      { x1: 0, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, n: [0, -1] },
      { x1: 0, y1: 0, x2: 0, y2: GROUND_Y, n: [1, 0] },
      { x1: 1280, y1: 0, x2: 1280, y2: GROUND_Y, n: [-1, 0] },
    ],
    par: { bombs: 1 },
  },
];
