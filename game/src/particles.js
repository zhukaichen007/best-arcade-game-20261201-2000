// The sparks, shards and floating score text: short-lived, purely visual, and
// driven by the world's seeded random so a seeded game renders the same way.
export function createParticles(random) {
  const sparks = [];
  const texts = [];

  return {
    /** A burst of `count` sparks flying out from (x, y). */
    burst(x, y, color, count, speed = 260) {
      for (let i = 0; i < count; i += 1) {
        const angle = random.range(0, Math.PI * 2);
        const velocity = random.range(speed * 0.3, speed);
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          life: random.range(0.35, 0.7),
          maxLife: 0.7,
          size: random.range(2, 5),
          color,
        });
      }
    },
    /** A wisp that drifts upward, for the Ember's glow. */
    wisp(x, y, color) {
      sparks.push({
        x: x + random.range(-14, 14),
        y: y + random.range(-8, 8),
        vx: random.range(-8, 8),
        vy: random.range(-34, -16),
        life: random.range(0.8, 1.4),
        maxLife: 1.4,
        size: random.range(1.5, 3),
        color,
      });
    },
    /** A score popup that rises and fades, nudged sideways so a burst of them never stacks. */
    popup(x, y, text, color) {
      texts.push({ x: x + random.range(-16, 16), y, text, color, life: 1.1, maxLife: 1.1 });
    },
    /** Empty both lists, for a fresh game. */
    clear() {
      sparks.length = 0;
      texts.length = 0;
    },
    update(dt) {
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const spark = sparks[i];
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.vx *= 1 - 2.4 * dt;
        spark.vy *= 1 - 2.4 * dt;
        spark.life -= dt;
        if (spark.life <= 0) sparks.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const item = texts[i];
        item.y -= 42 * dt;
        item.life -= dt;
        if (item.life <= 0) texts.splice(i, 1);
      }
    },
    draw(ctx) {
      for (const spark of sparks) {
        ctx.globalAlpha = Math.max(spark.life / spark.maxLife, 0);
        ctx.fillStyle = spark.color;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
      for (const item of texts) {
        ctx.globalAlpha = Math.max(item.life / item.maxLife, 0);
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, item.x, item.y);
      }
      ctx.globalAlpha = 1;
    },
    get count() {
      return sparks.length;
    },
  };
}
