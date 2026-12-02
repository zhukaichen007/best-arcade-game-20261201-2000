[![best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000) [![rank](https://make.fun/badge/best-arcade-game-20261201-2000/zhukaichen007/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000) [![reward](https://make.fun/badge/best-arcade-game-20261201-2000/zhukaichen007/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

# Ember Orbit

An original arcade game. You are the Warden of the last Ember, a small
golden flame burning at the heart of a dark arena. Shades drift in from the
edges, hungry for its light. Dash through them to shatter them, gather the
embers they drop, and do not let a single Shade touch the flame — the Ember
holds only three lives.

- **One rule:** dash through Shades to shatter them; a Shade that reaches
  the Ember costs a life. Three lives, then the light goes out.
- **Dash is the weapon:** Space or click dashes in your direction of travel
  (or toward the mouse). A dash shatters every Shade it passes through, and
  one dash through several Shades multiplies the points.
- **Risk pays:** shatter Shades quickly in a row to build a combo up to ×8,
  dash close past a Shade without touching it for a GRAZE bonus, and chase
  the embers Shades drop — they drift away from safety and fade fast.
- **Touching a Shade without dashing stuns you** for a moment and breaks
  your combo, so a mistimed charge is punished, not just wasted.
- **Waves escalate:** each wave sends more Shades, faster, and new kinds —
  Splitters that break into two Drifters, Weavers that sway across the
  arena, and Bulwarks that take two dashes to crack.
- **Feel:** instant restart, same-frame controls, particles and screen
  shake on every shatter, a synth soundtrack of bleeps made in code —
  no audio files, no network, no build step.

## How to run it

Serve `game/` with any static HTTP server and open `game/index.html`
in desktop Chrome.

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Fly |
| Hold mouse | Steer toward the cursor |
| Space / click | Dash (toward movement, or toward the cursor) |
| P / Esc | Pause |
| M | Mute |
| Space / click | Start, and play again after game over |
