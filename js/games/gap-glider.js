App.register({
  id: 'gap-glider',
  name: 'Gap Glider',
  emoji: '🪽',
  desc: 'Flap through the gaps. One touch and you’re out.',
  how: 'Tap, click or press <b>Space</b> to flap. Fly through gaps in the walls. Each wall cleared is +1.',
  duration: 60,
  start(ctx) {
    const { rand } = App.U;
    const { g, W, H, cv } = ctx.canvas(360, 600);
    const GRAV = 1500, FLAP = -430, GAP = 155, WALL_W = 58, SPEED = 150;
    const bird = { x: 90, y: H / 2, vy: 0, r: 14 };
    const walls = [];
    let nextWall = 0.6, started = false, t = 0;

    function flap(e) { if (e) e.preventDefault(); started = true; bird.vy = FLAP; }
    ctx.on(cv, 'pointerdown', flap);
    ctx.on(window, 'keydown', (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') flap(e); });

    ctx.loop((dt) => {
      t += dt;
      if (started) {
        bird.vy += GRAV * dt; bird.y += bird.vy * dt;
        nextWall -= dt;
        if (nextWall <= 0) {
          const gap = Math.max(120, GAP - ctx.score * 1.5);
          walls.push({ x: W + 10, top: rand(70, H - 70 - gap - 40), gap, passed: false });
          nextWall = 1.45;
        }
        for (const w of walls) {
          w.x -= (SPEED + ctx.score * 2) * dt;
          if (!w.passed && w.x + WALL_W < bird.x - bird.r) { w.passed = true; ctx.add(1); }
        }
        while (walls.length && walls[0].x < -WALL_W) walls.shift();
      } else {
        bird.y = H / 2 + Math.sin(t * 4) * 8;
      }

      // collisions
      let dead = bird.y + bird.r > H - 40 || bird.y - bird.r < 0;
      for (const w of walls) {
        if (bird.x + bird.r > w.x && bird.x - bird.r < w.x + WALL_W &&
            (bird.y - bird.r < w.top || bird.y + bird.r > w.top + w.gap)) dead = true;
      }
      draw();
      if (dead) ctx.end('Crashed!');
    });

    function draw() {
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#1b2a5c'); grad.addColorStop(1, '#3a2a6a');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.fillStyle = '#2ee6a6';
      for (const w of walls) {
        g.fillRect(w.x, 0, WALL_W, w.top);
        g.fillRect(w.x, w.top + w.gap, WALL_W, H - w.top - w.gap);
        g.fillStyle = '#25b886';
        g.fillRect(w.x - 4, w.top - 14, WALL_W + 8, 14);
        g.fillRect(w.x - 4, w.top + w.gap, WALL_W + 8, 14);
        g.fillStyle = '#2ee6a6';
      }
      g.fillStyle = App.C.field; g.fillRect(0, H - 40, W, 40);
      // glider: a rounded square that tilts with velocity
      g.save(); g.translate(bird.x, bird.y); g.rotate(Math.max(-0.5, Math.min(1.2, bird.vy / 600)));
      g.fillStyle = App.C.gold; g.beginPath(); g.roundRect(-bird.r, -bird.r, bird.r * 2, bird.r * 2, 6); g.fill();
      g.fillStyle = App.C.ink; g.beginPath(); g.arc(5, -4, 3, 0, Math.PI * 2); g.fill();
      g.restore();
      if (!started) {
        g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.textAlign = 'center';
        g.fillText('Tap to start flapping', W / 2, H / 2 + 60);
      }
    }
  },
});
