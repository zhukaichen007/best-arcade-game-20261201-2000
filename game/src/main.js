// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over.
//
// ?seed=N fixes the falling pattern. ?shot=title|play|frenzy|over (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot. ?pilot=good|weak steers the
// Warden with the screenshot autopilot, for play-testing without a player.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSound } from './audio.js';
import { createWorld, EVENT_DASH, EVENT_EMBER_HIT, EVENT_GRAZE, EVENT_OVER, EVENT_PICKUP, EVENT_SHATTER, EVENT_STUN, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const pilotMode = params.get('pilot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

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
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shot = {
        screen: scene.screen,
        score: world.state.score,
        lives: world.state.lives,
        wave: world.state.wave,
        combo: world.state.combo,
        shattered: world.state.shattered,
        time: scene.time,
      };
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let demoTime = 0;
  /** A dash asked for since the last world step; one press dashes once. */
  let dashQueued = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    sound.start();
    world.reset();
    accumulator = 0;
    dashQueued = false;
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.lives} lives. Wave 1.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    sound.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) sound.unlock();
    if (actions & ACTION_DASH) dashQueued = true;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playEvents(events) {
    if (events & EVENT_DASH) sound.dash();
    if (events & EVENT_SHATTER) sound.shatter(world.state.combo);
    if (events & EVENT_PICKUP) sound.pickup(world.state.pickupStreak);
    if (events & EVENT_GRAZE) sound.graze();
    if (events & EVENT_STUN) {
      sound.stun();
      announce('Stunned! A Shade caught you off guard.');
    }
    if (events & EVENT_WAVE_CLEAR) {
      sound.waveClear();
      announce(`Wave ${world.state.wave} cleared. Bonus ${500}.`);
    }
    if (events & EVENT_EMBER_HIT) {
      sound.emberHit();
      announce(world.state.lives === 1 ? 'The Ember is hit. 1 life left.' : `The Ember is hit. ${world.state.lives} lives left.`);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      demoTime += STEP;
      world.demoStep(STEP);
      return;
    }
    const player = world.state.player;
    let move;
    let dash;
    let pointer = input.pointer;
    if (pilotMode === 'good' || pilotMode === 'weak') {
      const pilot = autopilot(world.state, pilotMode);
      move = { x: pilot.x, y: pilot.y, fromMouse: false };
      dash = pilot.dash;
      pointer = pilot.pointer ?? pointer;
    } else {
      move = input.direction(player.x, player.y);
      dash = dashQueued;
      dashQueued = false;
    }
    const events = world.step(STEP, move, dash, pointer);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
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
    const seconds = screen === SCREEN_TITLE ? demoTime : world.state.time;
    renderer.draw(world.state, screen, best, seconds);
  }

  // Leaving the tab pauses a running game rather than letting Shades drift in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A read-only snapshot for play-testing: the screen, the score, the lives,
  // the wave and the Warden's place in the arena.
  window.__emberState = () => ({
    screen,
    score: world.state.score,
    lives: world.state.lives,
    wave: world.state.wave,
    combo: world.state.combo,
    shades: world.state.shades.length,
    embers: world.state.embers.length,
    best,
    playerX: Math.round(world.state.player.x),
    playerY: Math.round(world.state.player.y),
    dashReady: world.state.player.dashCooldown <= 0,
    stunned: world.state.player.stunTimer > 0,
  });

  announce('Ember Orbit. Press Space or click to start.');
  window.__gameReady = true;
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
