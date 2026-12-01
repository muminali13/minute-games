App.register({
  id: 'stacker',
  name: 'Stacker',
  emoji: '🧱',
  desc: 'Drop sliding blocks to build the tallest tower.',
  how: 'Tap or press <b>Space</b> to drop the sliding block. Any overhang gets sliced off. Perfect drops (within a few px) keep your width. Miss the tower and it’s over.',
  duration: null,
  start(ctx) {
    const { g, W, H, cv } = ctx.canvas(360, 600);
    const BH = 26;
    const stack = [{ x: 90, w: 180 }];
    let cur = null, camY = 0, falling = [], perfectFlash = 0;

    function newBlock() {
      const top = stack[stack.length - 1];
      const fromLeft = stack.length % 2 === 0;
      cur = { x: fromLeft ? -top.w : W, w: top.w, dir: fromLeft ? 1 : -1, speed: 150 + stack.length * 6 };
    }
    newBlock();

    function drop(e) {
      if (e) e.preventDefault();
      if (!cur || !ctx.alive) return;
      const top = stack[stack.length - 1];
      let diff = cur.x - top.x;
      if (Math.abs(diff) <= 4) { diff = 0; cur.x = top.x; perfectFlash = 0.4; }
      const overlap = cur.w - Math.abs(diff);
      if (overlap <= 0) {
        falling.push({ x: cur.x, w: cur.w, y: stack.length, vy: 0 });
        cur = null;
        ctx.after(600, () => ctx.end('Missed!'));
        return;
      }
      const nx = diff > 0 ? cur.x : top.x;
      // sliced piece
      if (diff !== 0) falling.push({ x: diff > 0 ? top.x + top.w : cur.x, w: Math.abs(diff), y: stack.length, vy: 0 });
      stack.push({ x: nx, w: overlap });
      ctx.add(1);
      newBlock();
    }
    ctx.on(cv, 'pointerdown', drop);
    ctx.on(window, 'keydown', (e) => { if (e.code === 'Space' || e.key === 'Enter') drop(e); });

    const hue = (i) => `hsl(${(250 + i * 9) % 360} 75% 62%)`;

    ctx.loop((dt) => {
      if (cur) {
        cur.x += cur.dir * cur.speed * dt;
        if (cur.x + cur.w > W + 40 && cur.dir > 0) cur.dir = -1;
        if (cur.x < -40 && cur.dir < 0) cur.dir = 1;
      }
      const targetCam = Math.max(0, (stack.length - 12) * BH);
      camY += (targetCam - camY) * Math.min(1, dt * 6);
      falling.forEach((f) => { f.vy += 900 * dt; f.fall = (f.fall || 0) + f.vy * dt; });
      falling = falling.filter((f) => (f.fall || 0) < H);
      perfectFlash = Math.max(0, perfectFlash - dt);

      g.fillStyle = App.C.field; g.fillRect(0, 0, W, H);
      const yOf = (i) => H - 40 - (i + 1) * BH + camY;
      stack.forEach((b, i) => { g.fillStyle = hue(i); g.fillRect(b.x, yOf(i), b.w, BH - 2); });
      falling.forEach((f) => { g.fillStyle = '#ffffff55'; g.fillRect(f.x, yOf(f.y) + f.fall, f.w, BH - 2); });
      if (cur) { g.fillStyle = hue(stack.length); g.fillRect(cur.x, yOf(stack.length), cur.w, BH - 2); }
      if (perfectFlash > 0) {
        g.fillStyle = `rgba(255,204,77,${perfectFlash / 0.4})`; g.font = 'bold 22px system-ui'; g.textAlign = 'center';
        g.fillText('PERFECT', W / 2, 60);
      }
    });
  },
});
