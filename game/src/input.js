// Keyboard and mouse, read fresh every frame. WASD or the arrow keys fly the
// Warden; holding the mouse steers toward the cursor instead. Space or a click
// dashes (and confirms on the title and game-over screens); P or Escape pauses;
// M mutes. Actions are queued and taken once, so a press is never read twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DASH = 4;
export const ACTION_MUTE = 8;

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let pointer = { x: 0, y: 0, inside: false };
  let mouseHeld = false;
  let mouseDownAt = 0;

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      inside: true,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      queued |= ACTION_CONFIRM | ACTION_DASH;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      queued |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      queued |= ACTION_MUTE;
    } else if (MOVE_KEYS[event.code] !== undefined) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    mouseHeld = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    pointer = canvasPoint(event);
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = canvasPoint(event);
    mouseHeld = true;
    mouseDownAt = performance.now();
    queued |= ACTION_CONFIRM | ACTION_DASH;
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouseHeld = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The movement vector this frame, from keys, or toward the mouse while held. */
    direction(playerX, playerY) {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const move = MOVE_KEYS[code];
        if (move !== undefined) {
          x += move[0];
          y += move[1];
        }
      }
      if (x !== 0 || y !== 0) {
        const length = Math.hypot(x, y);
        return { x: x / length, y: y / length, fromMouse: false };
      }
      if (mouseHeld && pointer.inside) {
        const dx = pointer.x - playerX;
        const dy = pointer.y - playerY;
        const length = Math.hypot(dx, dy);
        if (length > 14) return { x: dx / length, y: dy / length, fromMouse: true };
      }
      return { x: 0, y: 0, fromMouse: false };
    },
    /** Where the cursor is, in canvas pixels, and whether it is over the game. */
    get pointer() {
      return pointer;
    },
    /** Whether the mouse button is down right now (steering). */
    get mouseHeld() {
      return mouseHeld;
    },
    /** How long the current mouse press has been held, in milliseconds. */
    get mouseHoldMs() {
      return mouseHeld ? performance.now() - mouseDownAt : 0;
    },
    /** Take this frame's queued actions, clearing them. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
