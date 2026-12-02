// The screenshot scenes behind ?shot=title|play|frenzy|over, and the autopilot
// behind ?pilot=good|weak. Each scene plays the real rules forward from a fresh
// world for a fixed number of steps, steered by the autopilot, so the frame is
// what a short game really looks like — and the same seed always gives the
// same frame. Nothing here is shown to the player; it only stages the shot.
import { ARENA, EMBER, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const PLAY_SECONDS = 30;
const FRENZY_SECONDS = 70;
/** The 'over' scene plays well first, then falls apart: a real game's ending. */
const OVER_GOOD_SECONDS = 30;
const OVER_LIMIT_SECONDS = 300;
/** How far ahead, in seconds, the good pilot checks a move before trusting it. */
const HORIZON_GOOD = 0.8;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the Warden and a Shade. */
const MARGIN = 12;

function nearestShade(state) {
  let best = null;
  let bestDist = Infinity;
  for (const shade of state.shades) {
    const dist = Math.hypot(shade.x - state.player.x, shade.y - state.player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = shade;
    }
  }
  return { shade: best, dist: bestDist };
}

function nearestEmber(state) {
  let best = null;
  let bestDist = Infinity;
  for (const ember of state.embers) {
    const dist = Math.hypot(ember.x - state.player.x, ember.y - state.player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = ember;
    }
  }
  return { ember: best, dist: bestDist };
}

/** The Shade nearest the Ember: the one that threatens a life right now. */
function mostDangerousShade(state) {
  let best = null;
  let bestDist = Infinity;
  for (const shade of state.shades) {
    const dist = Math.hypot(shade.x - EMBER.x, shade.y - EMBER.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = shade;
    }
  }
  return { shade: best, dist: bestDist };
}

/** Seconds until the Warden, moving `direction` (-1, 0, 1) along an axis, is hit. */
function timeToHit(state, dx, dy, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(ARENA.x + ARENA.width - PLAYER.radius, Math.max(ARENA.x + PLAYER.radius, player.x + dx * PLAYER.speed * t));
    const y = Math.min(ARENA.y + ARENA.height - PLAYER.radius, Math.max(ARENA.y + PLAYER.radius, player.y + dy * PLAYER.speed * t));
    for (const shade of state.shades) {
      const sy = shade.y + shade.vy * t;
      const sx = shade.x + shade.vx * t;
      if (Math.hypot(sx - x, sy - y) < shade.radius + PLAYER.radius + MARGIN) return t;
    }
  }
  return Infinity;
}

/** Of 8 compass directions, the safest way to move that still heads toward (tx, ty). */
function safestDirection(state, tx, ty) {
  const player = state.player;
  const wantX = tx - player.x;
  const wantY = ty - player.y;
  const wantLength = Math.hypot(wantX, wantY) || 1;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const safe = timeToHit(state, dx, dy, 0.35);
    const toward = (dx * wantX + dy * wantY) / wantLength;
    const score = Math.min(safe, 0.35) * 2 + toward;
    if (score > bestScore) {
      bestScore = score;
      best = { x: dx, y: dy };
    }
  }
  return best ?? { x: 0, y: 0 };
}

/**
 * Steer the Warden for one step. `mode` is 'good' — chase Shades, dash through
 * them, grab embers, keep clear when the dash is cooling down — or 'weak',
 * which drifts toward the Ember and never dashes, the way a hurried player
 * loses. Returns {x, y, dash, pointer}: a movement vector, whether to dash,
 * and the cursor position a mouse dash would aim at.
 */
export function autopilot(state, mode) {
  const player = state.player;
  if (mode !== 'good') {
    const dx = EMBER.x - player.x;
    const dy = EMBER.y - player.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: (dx / length) * 0.4, y: (dy / length) * 0.4, dash: false, pointer: null };
  }
  const { shade, dist } = nearestShade(state);
  const { shade: danger } = mostDangerousShade(state);
  const { ember, dist: emberDist } = nearestEmber(state);
  const dashReady = player.dashCooldown <= 0 && player.dashTimer <= 0 && player.stunTimer <= 0;

  // Pick a target: the Shade nearest the Ember while the dash is ready (defend
  // the flame first), else the nearest ember, else drift toward the danger
  // to be in place when the dash comes back.
  let tx = EMBER.x;
  let ty = EMBER.y - 120;
  if (danger !== null && dashReady) {
    tx = danger.x;
    ty = danger.y;
  } else if (ember !== null && emberDist < 320) {
    tx = ember.x;
    ty = ember.y;
  } else if (danger !== null) {
    tx = danger.x;
    ty = danger.y;
  }
  let move = safestDirection(state, tx, ty);

  // Dash when the most dangerous Shade is close enough to reach in one dash.
  let dash = false;
  let aim = danger;
  if (danger !== null && dashReady) {
    const dDist = Math.hypot(danger.x - player.x, danger.y - player.y);
    if (dDist < 280) {
      dash = true;
      aim = danger;
      const length = dDist || 1;
      move = { x: (danger.x - player.x) / length, y: (danger.y - player.y) / length };
    }
  }
  // A Shade about to bump the Warden while the dash cools down: step aside.
  if (!dash && shade !== null && dist < 90 && !dashReady) {
    const awayX = player.x - shade.x;
    const awayY = player.y - shade.y;
    const away = Math.hypot(awayX, awayY) || 1;
    move = { x: awayX / away, y: awayY / away };
  }
  return { x: move.x, y: move.y, dash, pointer: aim !== null ? { x: aim.x, y: aim.y, inside: true } : null };
}

/**
 * Set `world` to the named scene (title, play, frenzy or over; any other name
 * is title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'frenzy' && name !== 'over') {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) world.demoStep(STEP);
    return { screen: SCREEN_TITLE, best: 0, time: TITLE_SECONDS };
  }
  const limit = name === 'over' ? OVER_LIMIT_SECONDS : name === 'frenzy' ? FRENZY_SECONDS : PLAY_SECONDS;
  let over = false;
  let seconds = 0;
  if (name === 'over') {
    // Play well first, then fall apart: a real game's ending, not a stillborn one.
    for (let index = 0; index < OVER_GOOD_SECONDS / STEP; index += 1) {
      const pilot = autopilot(state, 'good');
      const events = world.step(STEP, { x: pilot.x, y: pilot.y, fromMouse: false }, pilot.dash, pilot.pointer);
      seconds += STEP;
      if (events & EVENT_OVER) {
        over = true;
        break;
      }
    }
  }
  const mode = name === 'over' ? 'weak' : 'good';
  for (let index = 0; index < limit / STEP && !over; index += 1) {
    const pilot = autopilot(state, mode);
    const events = world.step(STEP, { x: pilot.x, y: pilot.y, fromMouse: false }, pilot.dash, pilot.pointer);
    seconds += STEP;
    if (events & EVENT_OVER) {
      over = true;
      break;
    }
  }
  if (name === 'over' && !over) {
    // The weak pilot should always lose within the limit; if it somehow did
    // not, keep the last lives as the scene rather than faking a game over.
    return { screen: SCREEN_PLAY, best: state.score, time: seconds };
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score, time: seconds };
}
