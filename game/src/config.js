// Every number that tunes Ember Orbit, in one place: the arena, the Warden's
// movement, the Shades, the scoring and the waves. Nothing here is read from
// the network or the environment; the game is the same on every machine.
export const STEP = 1 / 60;
export const BEST_KEY = 'ember-orbit-best';

/** The canvas's logical size, and the size screenshots are taken at. */
export const VIEW = { width: 1280, height: 720 };

/** The playfield, below the HUD strip at the top. */
export const ARENA = { x: 36, y: 88, width: 1208, height: 600 };
/** The Ember burns at the arena's centre. */
export const EMBER = { x: 640, y: 388, radius: 26 };

export const LIVES = 3;
export const COMBO_WINDOW = 2.5;
export const COMBO_MAX = 8;

/** The Warden: the little comet the player flies. */
export const PLAYER = {
  radius: 12,
  speed: 370,
  dashSpeed: 990,
  dashTime: 0.16,
  dashCooldown: 0.9,
  stunTime: 0.6,
  trail: 14,
};

/** What each kind of Shade is worth, and how it behaves. */
export const SHADE_KINDS = {
  drifter: { radius: 14, speed: 70, hp: 1, points: 100, color: '#a78bfa', eye: '#ede9fe' },
  splitter: { radius: 18, speed: 58, hp: 1, points: 150, color: '#f472b6', eye: '#fdf2f8' },
  weaver: { radius: 13, speed: 104, hp: 1, points: 150, color: '#67e8f9', eye: '#ecfeff' },
  bulwark: { radius: 23, speed: 42, hp: 2, points: 300, color: '#fb923c', eye: '#fff7ed' },
};

/** The first wave each kind of Shade appears in. */
export const SHADE_DEBUT = { drifter: 1, splitter: 3, weaver: 5, bulwark: 7 };

export const POINTS = {
  emberPickup: 50,
  graze: 25,
  waveClear: 500,
};

/** A wave's roster: how many Shades it sends, and how fast they arrive. */
export function waveRoster(wave) {
  const kinds = Object.keys(SHADE_DEBUT).filter((kind) => wave >= SHADE_DEBUT[kind]);
  const count = Math.min(9 + wave * 3, 42);
  const interval = Math.max(0.85 - wave * 0.05, 0.35);
  const speedScale = 1 + (wave - 1) * 0.06;
  return { kinds, count, interval, speedScale };
}

export const COLORS = {
  backgroundTop: '#0b0d24',
  backgroundBottom: '#1a1033',
  arenaEdge: 'rgba(167, 139, 250, 0.35)',
  emberCore: '#ffd166',
  emberGlow: '#ff8c42',
  player: '#7df9ff',
  playerCore: '#ffffff',
  text: '#f4f1ff',
  dimText: 'rgba(244, 241, 255, 0.62)',
  gold: '#ffd166',
  danger: '#ff5d73',
};
