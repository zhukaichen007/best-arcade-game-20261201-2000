// The world: the Warden, the Ember, the Shades and the embers they drop, the
// waves that send them, and the score. One fixed step at a time, driven only
// by the seeded random, so the same seed and the same inputs always play out
// the same way. It reports what happened as event bits; the caller turns
// those into sound and announcements.
import { ARENA, COMBO_MAX, COMBO_WINDOW, EMBER, LIVES, PLAYER, POINTS, SHADE_KINDS, STEP, waveRoster } from './config.js';
import { createParticles } from './particles.js';

export const EVENT_SHATTER = 1;
export const EVENT_PICKUP = 2;
export const EVENT_GRAZE = 4;
export const EVENT_STUN = 8;
export const EVENT_EMBER_HIT = 16;
export const EVENT_WAVE_CLEAR = 32;
export const EVENT_OVER = 64;
export const EVENT_DASH = 128;

const KIND_SPLITTER = 'splitter';
const EMBER_LIFE = 6;
const SHADE_ARRIVE = 0.98;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** A point on the arena's edge, where a Shade walks in. */
function edgePoint(random) {
  const side = random.int(0, 3);
  if (side === 0) return { x: random.range(ARENA.x, ARENA.x + ARENA.width), y: ARENA.y };
  if (side === 1) return { x: random.range(ARENA.x, ARENA.x + ARENA.width), y: ARENA.y + ARENA.height };
  if (side === 2) return { x: ARENA.x, y: random.range(ARENA.y, ARENA.y + ARENA.height) };
  return { x: ARENA.x + ARENA.width, y: random.range(ARENA.y, ARENA.y + ARENA.height) };
}

export function createWorld(random) {
  const particles = createParticles(random);
  const state = {
    score: 0,
    lives: LIVES,
    wave: 1,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    shattered: 0,
    embersCollected: 0,
    grazed: 0,
    pickupStreak: 0,
    time: 0,
    waveState: 'spawning',
    waveClearTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    spawnInterval: 1,
    speedScale: 1,
    shake: 0,
    emberFlash: 0,
    emberShield: 0,
    wispTimer: 0,
    player: {
      x: EMBER.x,
      y: EMBER.y + 150,
      vx: 0,
      vy: 0,
      faceX: 0,
      faceY: -1,
      dashTimer: 0,
      dashCooldown: 0,
      stunTimer: 0,
      trail: [],
    },
    shades: [],
    embers: [],
    /** The last thing worth announcing: {kind, points}. */
    lastGain: null,
  };

  function buildWave(wave) {
    const roster = waveRoster(wave);
    const queue = [];
    for (let i = 0; i < roster.count; i += 1) {
      // Early waves are mostly Drifters; the nastier kinds join as the wave
      // number passes their debut, and the last few of a wave are its hardest.
      const late = i >= roster.count - 3;
      const pool = roster.kinds.filter((kind) => late || kind === 'drifter' || random.next() < 0.6);
      queue.push(random.pick(pool));
    }
    state.spawnQueue = queue;
    state.spawnInterval = roster.interval;
    state.speedScale = roster.speedScale;
    state.spawnTimer = 0.6;
    state.waveState = 'spawning';
  }

  function spawnShade(kind) {
    const def = SHADE_KINDS[kind];
    const at = edgePoint(random);
    const dx = EMBER.x - at.x;
    const dy = EMBER.y - at.y;
    const length = Math.hypot(dx, dy) || 1;
    const speed = def.speed * state.speedScale * random.range(0.9, 1.1);
    state.shades.push({
      kind,
      x: at.x,
      y: at.y,
      vx: (dx / length) * speed,
      vy: (dy / length) * speed,
      radius: def.radius,
      hp: def.hp,
      maxHp: def.hp,
      speed,
      wobble: random.range(0, Math.PI * 2),
      wobbleSpeed: random.range(1.4, 2.4),
      grazed: false,
      age: 0,
    });
  }

  function dropEmber(x, y) {
    const angle = random.range(0, Math.PI * 2);
    state.embers.push({
      x,
      y,
      vx: Math.cos(angle) * 26,
      vy: Math.sin(angle) * 26,
      life: EMBER_LIFE,
      maxLife: EMBER_LIFE,
    });
  }

  function breakCombo() {
    state.combo = 0;
    state.comboTimer = 0;
  }

  function shatterShade(index, byDash) {
    const shade = state.shades[index];
    const def = SHADE_KINDS[shade.kind];
    state.shades.splice(index, 1);
    state.shattered += 1;
    state.combo += 1;
    state.comboTimer = COMBO_WINDOW;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const multiplier = Math.min(state.combo, COMBO_MAX);
    const points = def.points * multiplier;
    state.score += points;
    state.lastGain = { kind: 'shatter', points, x: shade.x, y: shade.y };
    particles.burst(shade.x, shade.y, def.color, shade.kind === 'bulwark' ? 22 : 14);
    particles.popup(shade.x, shade.y - shade.radius - 6, `+${points}`, multiplier > 1 ? '#ffd166' : '#f4f1ff');
    if (shade.kind === KIND_SPLITTER) {
      // A Splitter bursts into two Drifters that peel away from the Ember.
      for (const sign of [-1, 1]) {
        const at = { x: shade.x + sign * 10, y: shade.y };
        const away = Math.atan2(at.y - EMBER.y, at.x - EMBER.x) + sign * 0.9;
        const speed = SHADE_KINDS.drifter.speed * state.speedScale;
        state.shades.push({
          kind: 'drifter',
          x: at.x,
          y: at.y,
          vx: Math.cos(away) * speed,
          vy: Math.sin(away) * speed,
          radius: SHADE_KINDS.drifter.radius,
          hp: 1,
          maxHp: 1,
          speed,
          wobble: random.range(0, Math.PI * 2),
          wobbleSpeed: random.range(1.4, 2.4),
          grazed: false,
          age: 0,
        });
      }
    } else if (byDash) {
      dropEmber(shade.x, shade.y);
    }
    state.shake = Math.min(state.shake + 5, 12);
    return EVENT_SHATTER;
  }

  function reset() {
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.bestCombo = 0;
    state.shattered = 0;
    state.embersCollected = 0;
    state.grazed = 0;
    state.pickupStreak = 0;
    state.time = 0;
    state.waveClearTimer = 0;
    state.spawnTimer = 0;
    state.shake = 0;
    state.emberFlash = 0;
    state.emberShield = 0;
    state.wispTimer = 0;
    state.player.x = EMBER.x;
    state.player.y = EMBER.y + 150;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.faceX = 0;
    state.player.faceY = -1;
    state.player.dashTimer = 0;
    state.player.dashCooldown = 0;
    state.player.stunTimer = 0;
    state.player.trail = [];
    state.shades = [];
    state.embers = [];
    state.lastGain = null;
    particles.clear();
    buildWave(1);
  }

  /**
   * One fixed step. `move` is the player's movement vector {x, y, fromMouse}
   * and `dash` whether a dash was asked for this step; `pointer` is the
   * cursor in canvas pixels, for aiming a mouse dash. Returns event bits.
   */
  function step(dt, move, dash, pointer) {
    let events = 0;
    state.time += dt;
    state.lastGain = null;
    const player = state.player;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) breakCombo();
    }
    if (state.emberFlash > 0) state.emberFlash -= dt;
    if (state.emberShield > 0) state.emberShield -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    state.wispTimer -= dt;
    if (state.wispTimer <= 0) {
      particles.wisp(EMBER.x, EMBER.y - EMBER.radius, '#ffb347');
      state.wispTimer = 0.24;
    }

    // --- the Warden ---
    if (player.stunTimer > 0) player.stunTimer -= dt;
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    const stunned = player.stunTimer > 0;
    if (dash && !stunned && player.dashCooldown <= 0 && player.dashTimer <= 0) {
      let dx = move.x;
      let dy = move.y;
      if ((dx === 0 && dy === 0) || move.fromMouse) {
        const px = pointer && pointer.inside ? pointer.x : EMBER.x;
        const py = pointer && pointer.inside ? pointer.y : EMBER.y;
        dx = px - player.x;
        dy = py - player.y;
        const length = Math.hypot(dx, dy);
        if (length > 4) {
          dx /= length;
          dy /= length;
        } else {
          dx = player.faceX;
          dy = player.faceY;
        }
      }
      const length = Math.hypot(dx, dy) || 1;
      player.faceX = dx / length;
      player.faceY = dy / length;
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      for (const shade of state.shades) shade.grazed = false;
      events |= EVENT_DASH;
    }
    const dashing = player.dashTimer > 0;
    if (dashing) player.dashTimer -= dt;
    if (!stunned) {
      if (dashing) {
        player.vx = player.faceX * PLAYER.dashSpeed;
        player.vy = player.faceY * PLAYER.dashSpeed;
      } else {
        player.vx = move.x * PLAYER.speed;
        player.vy = move.y * PLAYER.speed;
        if (move.x !== 0 || move.y !== 0) {
          const length = Math.hypot(move.x, move.y);
          player.faceX = move.x / length;
          player.faceY = move.y / length;
        }
      }
    } else {
      player.vx *= 1 - 6 * dt;
      player.vy *= 1 - 6 * dt;
    }
    player.x = clamp(player.x + player.vx * dt, ARENA.x + PLAYER.radius, ARENA.x + ARENA.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, ARENA.y + PLAYER.radius, ARENA.y + ARENA.height - PLAYER.radius);
    player.trail.unshift({ x: player.x, y: player.y, dashing });
    if (player.trail.length > PLAYER.trail) player.trail.pop();

    // --- spawning and waves ---
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnShade(state.spawnQueue.shift());
        state.spawnTimer = state.spawnInterval * random.range(0.8, 1.2);
      }
    }
    if (state.spawnQueue.length === 0 && state.shades.length === 0 && state.waveState !== 'clear') {
      state.waveState = 'clear';
      state.waveClearTimer = 1.4;
      state.score += POINTS.waveClear;
      state.lastGain = { kind: 'wave', points: POINTS.waveClear, x: EMBER.x, y: EMBER.y - 70 };
      particles.popup(EMBER.x, EMBER.y - 70, `WAVE CLEAR +${POINTS.waveClear}`, '#ffd166');
      events |= EVENT_WAVE_CLEAR;
    }
    if (state.waveState === 'clear') {
      state.waveClearTimer -= dt;
      if (state.waveClearTimer <= 0) {
        state.wave += 1;
        buildWave(state.wave);
      }
    }

    // --- the Shades drift toward the Ember ---
    for (let i = state.shades.length - 1; i >= 0; i -= 1) {
      const shade = state.shades[i];
      shade.age += dt;
      const dx = EMBER.x - shade.x;
      const dy = EMBER.y - shade.y;
      const length = Math.hypot(dx, dy) || 1;
      let vx = (dx / length) * shade.speed;
      let vy = (dy / length) * shade.speed;
      if (shade.kind === 'weaver') {
        // Weavers sway sideways as they close in, so their path is a wave.
        const sway = Math.sin(shade.age * shade.wobbleSpeed * 2 + shade.wobble) * 70;
        vx += (-dy / length) * sway * 0.02;
        vy += (dx / length) * sway * 0.02;
      } else {
        const wobble = Math.sin(shade.age * shade.wobbleSpeed + shade.wobble) * 8;
        vx += (-dy / length) * wobble;
        vy += (dx / length) * wobble;
      }
      shade.vx = vx;
      shade.vy = vy;
      shade.x += vx * dt;
      shade.y += vy * dt;

      const emberDist = Math.hypot(shade.x - EMBER.x, shade.y - EMBER.y);
      if (emberDist < EMBER.radius * SHADE_ARRIVE + shade.radius) {
        state.shades.splice(i, 1);
        particles.burst(shade.x, shade.y, '#ff5d73', 18, 320);
        state.shake = Math.min(state.shake + 9, 16);
        if (state.emberShield <= 0) {
          state.lives -= 1;
          state.emberFlash = 0.7;
          state.emberShield = 1.5;
          breakCombo();
          events |= EVENT_EMBER_HIT;
          if (state.lives <= 0) {
            events |= EVENT_OVER;
            return events;
          }
        }
        continue;
      }

      // The dash shatters; a graze pays for a close pass; a bump stuns.
      const playerDist = Math.hypot(shade.x - player.x, shade.y - player.y);
      if (dashing && playerDist < shade.radius + PLAYER.radius + 6) {
        shade.hp -= 1;
        if (shade.hp <= 0) {
          events |= shatterShade(i, true);
        } else {
          particles.burst(shade.x, shade.y, SHADE_KINDS[shade.kind].color, 8, 200);
          particles.popup(shade.x, shade.y - shade.radius - 6, 'CRACKED', '#fb923c');
        }
        continue;
      }
      if (dashing && !shade.grazed && playerDist < shade.radius + PLAYER.radius + 30) {
        shade.grazed = true;
        state.grazed += 1;
        state.score += POINTS.graze;
        state.lastGain = { kind: 'graze', points: POINTS.graze, x: shade.x, y: shade.y };
        particles.popup(shade.x, shade.y - shade.radius - 6, `GRAZE +${POINTS.graze}`, '#67e8f9');
        events |= EVENT_GRAZE;
      }
      if (!dashing && !stunned && playerDist < shade.radius + PLAYER.radius) {
        // A bump with no dash behind it: the Shade is knocked away, the
        // Warden is stunned, and the combo breaks. A clear reason to dash.
        const away = Math.atan2(shade.y - player.y, shade.x - player.x);
        shade.x = player.x + Math.cos(away) * (shade.radius + PLAYER.radius + 2);
        shade.y = player.y + Math.sin(away) * (shade.radius + PLAYER.radius + 2);
        shade.vx = Math.cos(away) * shade.speed * 1.4;
        shade.vy = Math.sin(away) * shade.speed * 1.4;
        player.stunTimer = PLAYER.stunTime;
        breakCombo();
        particles.burst(player.x, player.y, '#7df9ff', 10, 200);
        events |= EVENT_STUN;
      }
    }

    // --- dropped embers drift, fade, and are collected on touch ---
    for (let i = state.embers.length - 1; i >= 0; i -= 1) {
      const ember = state.embers[i];
      ember.life -= dt;
      ember.x += ember.vx * dt;
      ember.y += ember.vy * dt;
      ember.vx *= 1 - 0.6 * dt;
      ember.vy *= 1 - 0.6 * dt;
      ember.x = clamp(ember.x, ARENA.x + 8, ARENA.x + ARENA.width - 8);
      ember.y = clamp(ember.y, ARENA.y + 8, ARENA.y + ARENA.height - 8);
      if (ember.life <= 0) {
        state.embers.splice(i, 1);
        continue;
      }
      const dist = Math.hypot(ember.x - player.x, ember.y - player.y);
      if (dist < PLAYER.radius + 16) {
        state.embers.splice(i, 1);
        state.embersCollected += 1;
        state.pickupStreak += 1;
        state.score += POINTS.emberPickup;
        state.lastGain = { kind: 'pickup', points: POINTS.emberPickup, x: ember.x, y: ember.y };
        particles.popup(ember.x, ember.y - 14, `+${POINTS.emberPickup}`, '#ffd166');
        events |= EVENT_PICKUP;
      }
    }

    particles.update(dt);
    return events;
  }

  /**
   * The title screen's ambient scene: Shades drift toward the Ember and are
   * quietly dissolved before they arrive, so the title stays alive behind
   * the menu without ever ending the game.
   */
  function demoStep(dt) {
    state.time += dt;
    state.wispTimer -= dt;
    if (state.wispTimer <= 0) {
      particles.wisp(EMBER.x, EMBER.y - EMBER.radius, '#ffb347');
      state.wispTimer = 0.24;
    }
    if (state.shades.length < 7 && random.next() < dt * 0.9) {
      spawnShade(random.pick(['drifter', 'drifter', 'weaver']));
    }
    for (let i = state.shades.length - 1; i >= 0; i -= 1) {
      const shade = state.shades[i];
      shade.age += dt;
      shade.x += shade.vx * dt;
      shade.y += shade.vy * dt;
      if (Math.hypot(shade.x - EMBER.x, shade.y - EMBER.y) < EMBER.radius + 60) {
        particles.burst(shade.x, shade.y, SHADE_KINDS[shade.kind].color, 8, 160);
        state.shades.splice(i, 1);
      }
    }
    particles.update(dt);
  }

  reset();
  // The renderer paints particles from the state, so they ride along with it.
  state.particles = particles;
  return { state, particles, reset, step, demoStep, buildWave };
}

export { STEP };
