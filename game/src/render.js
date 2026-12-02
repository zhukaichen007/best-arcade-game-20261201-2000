// Everything the player sees, drawn on one canvas: the arena and its starfield,
// the Ember, the Shades, the Warden and its trail, the particles, and the HUD
// — score at the top, lives in a corner, the wave number — plus the title,
// pause and game-over screens. All drawing is immediate-mode canvas 2D;
// nothing is loaded from the network.
import { ARENA, COLORS, COMBO_MAX, COMBO_WINDOW, EMBER, LIVES, PLAYER, SHADE_KINDS, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TITLE_FONT = '"Trebuchet MS", Verdana, sans-serif';
const HUD_FONT = '"Trebuchet MS", Verdana, sans-serif';

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/** A little flame, for the lives in the corner. */
function drawFlame(ctx, x, y, size, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.bezierCurveTo(x + size * 0.62, y - size * 0.28, x + size * 0.55, y + size * 0.5, x, y + size * 0.62);
  ctx.bezierCurveTo(x - size * 0.55, y + size * 0.5, x - size * 0.62, y - size * 0.28, x, y - size);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.3, y + size * 0.05, x + size * 0.26, y + size * 0.42, x, y + size * 0.45);
  ctx.bezierCurveTo(x - size * 0.26, y + size * 0.42, x - size * 0.3, y + size * 0.05, x, y - size * 0.35);
  ctx.fill();
  ctx.restore();
}

function drawShade(ctx, shade, now) {
  const def = SHADE_KINDS[shade.kind];
  const bob = Math.sin(now * 2 + shade.wobble) * 2;
  const x = shade.x;
  const y = shade.y + bob;
  const radius = shade.radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.color;
  ctx.globalAlpha = 0.92;
  if (shade.kind === 'drifter') {
    // A spiky blob, slowly turning.
    ctx.rotate(Math.sin(shade.age * 0.8 + shade.wobble) * 0.4);
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? radius * 1.25 : radius * 0.8;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (shade.kind === 'splitter') {
    ctx.rotate(shade.age * 0.5);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
  } else if (shade.kind === 'weaver') {
    // A crescent that darts sideways.
    ctx.rotate(Math.atan2(shade.vy, shade.vx));
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.arc(radius * 0.55, 0, radius * 0.72, Math.PI * 0.62, -Math.PI * 0.62, true);
    ctx.closePath();
    ctx.fill();
  } else {
    // A Bulwark: a heavy rock, cracked when its first hit lands.
    ctx.rotate(Math.sin(shade.age * 0.4) * 0.12);
    roundRect(ctx, -radius, -radius * 0.9, radius * 2, radius * 1.8, 7);
    ctx.fill();
    if (shade.hp < shade.maxHp) {
      ctx.strokeStyle = '#fff7ed';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.5, -radius * 0.7);
      ctx.lineTo(0, 0);
      ctx.lineTo(radius * 0.55, radius * 0.6);
      ctx.stroke();
    }
  }
  // Two eyes, looking toward the Ember.
  const look = Math.atan2(EMBER.y - shade.y, EMBER.x - shade.x);
  const eyeOff = radius * 0.38;
  const eyeForward = radius * 0.22;
  for (const side of [-1, 1]) {
    const ex = Math.cos(look) * eyeForward + Math.cos(look + Math.PI / 2) * eyeOff * side;
    const ey = Math.sin(look) * eyeForward + Math.sin(look + Math.PI / 2) * eyeOff * side;
    ctx.fillStyle = def.eye;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(radius * 0.16, 2.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // The starfield never moves: fixed stars keep every frame cheap to paint.
  const stars = [];
  let starSeed = 1234567;
  const starNext = () => {
    starSeed = (starSeed + 0x6d2b79f5) >>> 0;
    let t = starSeed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 130; i += 1) {
    stars.push({
      x: starNext() * VIEW.width,
      y: starNext() * VIEW.height,
      size: starNext() * 1.8 + 0.6,
      twinkle: starNext() * Math.PI * 2,
    });
  }

  function drawBackground(now) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, COLORS.backgroundTop);
    gradient.addColorStop(1, COLORS.backgroundBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const star of stars) {
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(now * 0.7 + star.twinkle));
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    // Faint orbit rings around the Ember, to read the arena at a glance.
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.12)';
    ctx.lineWidth = 1;
    for (const r of [90, 170, 250]) {
      ctx.beginPath();
      ctx.arc(EMBER.x, EMBER.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = COLORS.arenaEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, ARENA.x, ARENA.y, ARENA.width, ARENA.height, 18);
    ctx.stroke();
  }

  function drawEmber(state, now) {
    const pulse = 1 + Math.sin(now * 2.4) * 0.06;
    const radius = EMBER.radius * pulse;
    const flash = state.emberFlash > 0;
    const glow = ctx.createRadialGradient(EMBER.x, EMBER.y, 4, EMBER.x, EMBER.y, radius * 4.4);
    glow.addColorStop(0, flash ? 'rgba(255, 93, 115, 0.55)' : 'rgba(255, 180, 66, 0.5)');
    glow.addColorStop(0.5, flash ? 'rgba(255, 93, 115, 0.16)' : 'rgba(255, 140, 66, 0.14)');
    glow.addColorStop(1, 'rgba(255, 140, 66, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(EMBER.x, EMBER.y, radius * 4.4, 0, Math.PI * 2);
    ctx.fill();
    if (state.emberShield > 0) {
      ctx.strokeStyle = `rgba(125, 249, 255, ${0.35 + 0.3 * Math.sin(now * 10)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(EMBER.x, EMBER.y, radius + 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawFlame(ctx, EMBER.x, EMBER.y + 2, radius * 0.95, flash ? '#ff5d73' : COLORS.emberGlow, 1);
    ctx.fillStyle = COLORS.emberCore;
    ctx.beginPath();
    ctx.arc(EMBER.x, EMBER.y + radius * 0.28, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDroppedEmbers(state, now) {
    for (const ember of state.embers) {
      const blink = ember.life < 1.5 ? 0.35 + 0.65 * Math.abs(Math.sin(now * 9)) : 1;
      const size = 9 + Math.sin(now * 5 + ember.x) * 1.5;
      ctx.save();
      ctx.globalAlpha = blink;
      const glow = ctx.createRadialGradient(ember.x, ember.y, 1, ember.x, ember.y, 26);
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.7)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(ember.x, ember.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-size / 4, -size / 4, size / 2, size / 2);
      ctx.restore();
    }
  }

  function drawPlayer(state, now) {
    const player = state.player;
    const stunned = player.stunTimer > 0;
    const dashing = player.dashTimer > 0;
    // The trail: fading ghosts of where the Warden just flew.
    for (let i = player.trail.length - 1; i >= 1; i -= 1) {
      const point = player.trail[i];
      const fade = (1 - i / player.trail.length) * (point.dashing ? 0.5 : 0.28);
      ctx.globalAlpha = fade;
      ctx.fillStyle = COLORS.player;
      ctx.beginPath();
      ctx.arc(point.x, point.y, PLAYER.radius * (0.9 - (i / player.trail.length) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const glow = ctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, 44);
    glow.addColorStop(0, dashing ? 'rgba(125, 249, 255, 0.85)' : 'rgba(125, 249, 255, 0.45)');
    glow.addColorStop(1, 'rgba(125, 249, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 44, 0, Math.PI * 2);
    ctx.fill();
    // The comet itself, stretched along its flight when dashing.
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(Math.atan2(player.faceY, player.faceX));
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.ellipse(0, 0, dashing ? PLAYER.radius * 1.7 : PLAYER.radius * 1.25, PLAYER.radius * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.playerCore;
    ctx.beginPath();
    ctx.arc(PLAYER.radius * 0.25, 0, PLAYER.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (stunned) {
      // Circling stars say why the Warden cannot move.
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 22px ' + TITLE_FONT;
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        const angle = now * 6 + (i / 3) * Math.PI * 2;
        ctx.fillText('✦', player.x + Math.cos(angle) * 26, player.y - 18 + Math.sin(angle) * 8);
      }
    }
    // The dash cooldown, as a ring around the Warden: full means ready.
    if (player.dashCooldown > 0) {
      ctx.strokeStyle = 'rgba(125, 249, 255, 0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - player.dashCooldown / 0.9));
      ctx.stroke();
    }
  }

  function drawHud(state, screen, best, now) {
    // Lives, top-left, as little flames: lit for lives left, dim for lost.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < LIVES; i += 1) {
      const lit = i < state.lives;
      drawFlame(ctx, 62 + i * 34, 40, 13, lit ? COLORS.emberGlow : '#3a3f5c', lit ? 1 : 0.55);
      if (!lit) {
        ctx.strokeStyle = 'rgba(244, 241, 255, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(62 + i * 34 - 8, 40 - 8);
        ctx.lineTo(62 + i * 34 + 8, 40 + 8);
        ctx.moveTo(62 + i * 34 + 8, 40 - 8);
        ctx.lineTo(62 + i * 34 - 8, 40 + 8);
        ctx.stroke();
      }
    }
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '600 15px ' + HUD_FONT;
    ctx.fillText('LIVES', 62, 66);

    // Score, top-centre, big and always readable.
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 44px ' + HUD_FONT;
    ctx.fillText(String(state.score).padStart(6, '0'), VIEW.width / 2, 52);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '600 14px ' + HUD_FONT;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, VIEW.width / 2, 74);

    // The combo, under the score while it lives.
    if (state.combo >= 2 && state.comboTimer > 0) {
      const heat = Math.min(state.combo / COMBO_MAX, 1);
      ctx.fillStyle = COLORS.gold;
      ctx.font = '800 22px ' + HUD_FONT;
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now * 8);
      ctx.fillText(`COMBO ×${Math.min(state.combo, COMBO_MAX)}`, VIEW.width / 2, 104);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.fillRect(VIEW.width / 2 - 50, 110, 100, 4);
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(VIEW.width / 2 - 50, 110, 100 * (state.comboTimer / COMBO_WINDOW), 4);
    }

    // The wave number, top-right, with how many Shades are still out there.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 30px ' + HUD_FONT;
    ctx.fillText(`WAVE ${state.wave}`, VIEW.width - 56, 48);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '600 15px ' + HUD_FONT;
    const remaining = state.shades.length + state.spawnQueue.length;
    ctx.fillText(screen === SCREEN_PLAY ? `SHADES ${remaining}` : 'SHADES —', VIEW.width - 56, 70);

    // The wave-clear breather, centred over the Ember.
    if (screen === SCREEN_PLAY && state.waveState === 'clear') {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.gold;
      ctx.font = '800 34px ' + HUD_FONT;
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 6);
      ctx.fillText(`WAVE ${state.wave + 1} INCOMING`, VIEW.width / 2, 150);
      ctx.globalAlpha = 1;
    }
  }

  function dimOverlay() {
    ctx.fillStyle = 'rgba(5, 6, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawTitle(state, best, now) {
    dimOverlay();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = '800 84px ' + TITLE_FONT;
    ctx.fillText('EMBER ORBIT', VIEW.width / 2, 250);
    ctx.fillStyle = COLORS.text;
    ctx.font = '600 26px ' + TITLE_FONT;
    ctx.fillText('Guard the last ember. Dash through the Shades.', VIEW.width / 2, 300);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '20px ' + TITLE_FONT;
    ctx.fillText('WASD / arrows or mouse to fly  ·  SPACE or click to dash  ·  P to pause', VIEW.width / 2, 350);
    ctx.fillText('A Shade that touches the Ember costs a life. Three lives — then the light goes out.', VIEW.width / 2, 382);
    ctx.fillStyle = best > 0 ? COLORS.gold : COLORS.dimText;
    ctx.font = '600 20px ' + TITLE_FONT;
    ctx.fillText(best > 0 ? `BEST ${best}` : 'No best yet — light the first ember.', VIEW.width / 2, 420);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px ' + TITLE_FONT;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now * 3.5);
    ctx.fillText('PRESS SPACE OR CLICK TO BEGIN', VIEW.width / 2, 500);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    dimOverlay();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 56px ' + TITLE_FONT;
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '22px ' + TITLE_FONT;
    ctx.fillText('Press P or Space to keep guarding the Ember.', VIEW.width / 2, 380);
  }

  function drawOver(state, best, now) {
    dimOverlay();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.danger;
    ctx.font = '800 64px ' + TITLE_FONT;
    ctx.fillText('THE EMBER FADES', VIEW.width / 2, 240);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = '22px ' + TITLE_FONT;
    ctx.fillText('The Shades close in, and the light goes out.', VIEW.width / 2, 282);
    ctx.fillStyle = COLORS.text;
    ctx.font = '600 24px ' + TITLE_FONT;
    ctx.fillText('FINAL SCORE', VIEW.width / 2, 360);
    ctx.fillStyle = COLORS.gold;
    ctx.font = '800 72px ' + TITLE_FONT;
    ctx.fillText(String(state.score), VIEW.width / 2, 440);
    ctx.fillStyle = COLORS.text;
    ctx.font = '600 22px ' + TITLE_FONT;
    ctx.fillText(
      `BEST ${Math.max(best, state.score)}   ·   WAVE ${state.wave}   ·   ${state.shattered} SHADES SHATTERED   ·   BEST COMBO ×${Math.min(state.bestCombo, COMBO_MAX)}`,
      VIEW.width / 2,
      492,
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px ' + TITLE_FONT;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(now * 3.5);
    ctx.fillText('PRESS SPACE TO PLAY AGAIN', VIEW.width / 2, 570);
    ctx.globalAlpha = 1;
  }

  /** Paint one frame. `now` is seconds, for pulsing and twinkling. */
  function draw(state, screen, best, now) {
    ctx.save();
    if (state.shake > 0.5) {
      // A deterministic shake, so a seeded render is the same every time.
      ctx.translate(Math.sin(now * 47.3) * state.shake * 0.5, Math.cos(now * 39.7) * state.shake * 0.5);
    }
    drawBackground(now);
    drawEmber(state, now);
    drawDroppedEmbers(state, now);
    for (const shade of state.shades) drawShade(ctx, shade, now);
    if (screen !== SCREEN_TITLE) drawPlayer(state, now);
    state.particles.draw(ctx);
    drawHud(state, screen, best, now);
    if (screen === SCREEN_TITLE) drawTitle(state, best, now);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best, now);
    else if (screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(244, 241, 255, 0.4)';
      ctx.font = '15px ' + HUD_FONT;
      ctx.fillText('WASD / mouse to fly · SPACE or click to dash · P pause · M mute', VIEW.width / 2, VIEW.height - 12);
    }
    ctx.restore();
  }

  return { draw };
}
