App.register({
  id: 'wall-bounce',
  name: 'Wall Bounce',
  emoji: '🏓',
  desc: 'Flap and bounce between walls, dodging new spikes.',
  how: 'You fly sideways and bounce off the left and right walls. Tap, click or press <b>Space</b> to flap. Each bounce is +1, and new random spikes appear on the wall you’re heading for. Spikes, the floor and the ceiling are deadly.',
  duration: 60,
  start(ctx) {
    const { shuffle } = App.U;
    const { g, W, H, cv } = ctx.canvas(360, 600);
    const GRAV = 1350, FLAP = -420, R = 14, DEPTH = 24;
    const TOP = 46, BOT = H - 46;           // inner play area between top/bottom spike strips
    const SLOTS = 10, SLOT_H = (BOT - TOP) / SLOTS;
    const p = { x: W / 2, y: H / 2, vx: 175, vy: 0 };
    let started = false, t = 0;
    const spikes = { left: new Set(), right: new Set() };
    const grow = { left: 1, right: 1 };     // spike slide-in animation 0..1

    function regen(side) {
      const n = Math.min(SLOTS - 3, 2 + Math.floor(ctx.score / 2));
      spikes[side] = new Set(shuffle([...Array(SLOTS).keys()]).slice(0, n));
      grow[side] = 0;
    }
    regen('right');

    function flap(e) { if (e) e.preventDefault(); started = true; p.vy = FLAP; }
    ctx.on(cv, 'pointerdown', flap);
    ctx.on(window, 'keydown', (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') flap(e); });

    function hitsSpikes(side) {
      for (const s of spikes[side]) {
        const y0 = TOP + s * SLOT_H, y1 = y0 + SLOT_H;
        if (p.y + R * 0.7 > y0 + 4 && p.y - R * 0.7 < y1 - 4) return true;
      }
      return false;
    }

    ctx.loop((dt) => {
      t += dt;
      for (const k of ['left', 'right']) grow[k] = Math.min(1, grow[k] + dt * 4);
      if (!started) { p.y = H / 2 + Math.sin(t * 4) * 8; draw(); return; }

      p.vy += GRAV * dt; p.y += p.vy * dt;
      p.x += p.vx * dt;
      let dead = p.y - R < TOP || p.y + R > BOT;

      if (p.x + R >= W - DEPTH * 0.6 && p.vx > 0 && hitsSpikes('right')) dead = true;
      if (p.x - R <= DEPTH * 0.6 && p.vx < 0 && hitsSpikes('left')) dead = true;

      if (!dead && p.x + R >= W) {
        p.x = W - R; p.vx = -Math.abs(p.vx) - 3; ctx.add(1);
        spikes.right.clear(); regen('left');
      } else if (!dead && p.x - R <= 0) {
        p.x = R; p.vx = Math.abs(p.vx) + 3; ctx.add(1);
        spikes.left.clear(); regen('right');
      }
      draw(dead);
      if (dead) ctx.end('Spiked!');
    });

    function spike(x, y, dir, depth, h) { // dir: +1 points right, -1 points left
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dir * depth, y + h / 2); g.lineTo(x, y + h); g.closePath(); g.fill();
    }

    function draw(dead) {
      g.fillStyle = '#1b1d3a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff10'; g.font = 'bold 120px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ctx.score, W / 2, H / 2);
      // top/bottom spike strips
      g.fillStyle = App.C.muted;
      const n = 12, w = W / n;
      for (let i = 0; i < n; i++) {
        g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w + w / 2, TOP); g.lineTo((i + 1) * w, 0); g.fill();
        g.beginPath(); g.moveTo(i * w, H); g.lineTo(i * w + w / 2, BOT); g.lineTo((i + 1) * w, H); g.fill();
      }
      // side spikes
      g.fillStyle = App.C.bad;
      for (const s of spikes.left) spike(0, TOP + s * SLOT_H + 2, 1, DEPTH * grow.left, SLOT_H - 4);
      for (const s of spikes.right) spike(W, TOP + s * SLOT_H + 2, -1, DEPTH * grow.right, SLOT_H - 4);
      // player
      g.save(); g.translate(p.x, p.y);
      g.fillStyle = dead ? App.C.bad : App.C.gold;
      g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = App.C.ink; g.beginPath(); g.arc(p.vx > 0 ? 5 : -5, -4, 3, 0, Math.PI * 2); g.fill();
      g.restore();
      if (!started) { g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.fillText('Tap to start', W / 2, H / 2 + 70); }
    }
  },
});
