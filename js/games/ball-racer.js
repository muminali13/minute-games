App.register({
  id: 'ball-racer',
  name: 'Ball Racer',
  emoji: '🏁',
  desc: 'Steer a rolling ball down a twisting track.',
  how: 'Keep the ball on the track as it speeds up and narrows. Drag left/right or use <b>← →</b> / <b>A D</b>. Grab ⭐ for +5. Touching the edge ends the run.',
  duration: 60,
  start(ctx) {
    const { rand, clamp } = App.U;
    const { g, W, H, cv, toLocal } = ctx.canvas(360, 600);
    const SEG = 10;                    // px between track samples
    const R = 11;                      // ball radius
    const ballY = H - 130;
    let ball = { x: W / 2, vx: 0 };
    let speed = 170, dist = 0, stars = 0;
    let center = W / 2, dir = 0;
    // track samples from bottom (index 0 at y=H) to top
    const track = [];
    function width(d) { return Math.max(70, 170 - d / 60); }
    function pushSample(d) {
      dir = clamp(dir + rand(-0.35, 0.35), -2.6, 2.6);
      const half = width(d) / 2;
      center = clamp(center + dir * 2.4, half + 8, W - half - 8);
      if (center <= half + 8 || center >= W - half - 8) dir *= -0.5;
      track.push({ c: center, half, star: Math.random() < 0.015 ? { got: false } : null });
    }
    for (let i = 0; i < H / SEG + 4; i++) { pushSample(0); track[i].c = W / 2; track[i].star = null; }
    center = W / 2; dir = 0;
    let offset = 0; // px scrolled within current segment

    let keys = { l: false, r: false }, pointerX = null;
    ctx.on(window, 'keydown', (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.l = true;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.r = true;
    });
    ctx.on(window, 'keyup', (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.l = false;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.r = false;
    });
    let dragFrom = null;
    ctx.on(cv, 'pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch {} dragFrom = { px: toLocal(e).x, bx: ball.x }; });
    ctx.on(cv, 'pointermove', (e) => { if (dragFrom) pointerX = dragFrom.bx + (toLocal(e).x - dragFrom.px) * 1.2; });
    ctx.on(cv, 'pointerup', () => { dragFrom = null; pointerX = null; });

    const sampleAt = (y) => {
      const f = (H - y + offset) / SEG;
      const i = Math.floor(f), t = f - i;
      const a = track[i], b = track[i + 1] || a;
      return { c: a.c + (b.c - a.c) * t, half: a.half + (b.half - a.half) * t, i };
    };

    ctx.loop((dt) => {
      speed = 170 + dist / 25;
      const move = speed * dt;
      dist += move; offset += move;
      while (offset >= SEG) { offset -= SEG; track.shift(); pushSample(dist); }

      if (pointerX !== null) ball.x += (clamp(pointerX, 0, W) - ball.x) * Math.min(1, dt * 18);
      else {
        const ax = (keys.r - keys.l) * 1900;
        ball.vx = (ball.vx + ax * dt) * Math.pow(0.02, dt);
        ball.x += ball.vx * dt;
      }

      const s = sampleAt(ballY);
      // star pickup
      for (let k = s.i - 2; k <= s.i + 2; k++) {
        const seg = track[k];
        if (seg && seg.star && !seg.star.got) {
          const sy = H - k * SEG + offset;
          if (Math.abs(sy - ballY) < 18 && Math.abs(seg.c - ball.x) < 22) { seg.star.got = true; stars++; }
        }
      }
      ctx.set(Math.floor(dist / 50) + stars * 5);
      if (Math.abs(ball.x - s.c) > s.half - R) { draw(true); ctx.end('Off the track!'); return; }
      draw(false);
    });

    function draw(crash) {
      g.fillStyle = App.C.field; g.fillRect(0, 0, W, H);
      // road
      g.beginPath();
      for (let i = 0; i < track.length; i++) { const y = H - i * SEG + offset; g.lineTo(track[i].c - track[i].half, y); }
      for (let i = track.length - 1; i >= 0; i--) { const y = H - i * SEG + offset; g.lineTo(track[i].c + track[i].half, y); }
      g.closePath(); g.fillStyle = '#2b2f5c'; g.fill();
      g.strokeStyle = App.C.accent; g.lineWidth = 4; g.stroke();
      // centre dashes
      g.strokeStyle = '#ffffff22'; g.lineWidth = 2; g.setLineDash([12, 14]);
      g.beginPath();
      for (let i = 0; i < track.length; i++) g.lineTo(track[i].c, H - i * SEG + offset);
      g.stroke(); g.setLineDash([]);
      // stars
      g.font = '20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
      track.forEach((t, i) => { if (t.star && !t.star.got) g.fillText('⭐', t.c, H - i * SEG + offset); });
      // ball
      g.beginPath(); g.arc(ball.x, ballY, R, 0, Math.PI * 2);
      g.fillStyle = crash ? App.C.bad : App.C.good; g.fill();
      g.beginPath(); g.arc(ball.x - 3, ballY - 4, 3.5, 0, Math.PI * 2); g.fillStyle = '#ffffffaa'; g.fill();
      g.fillStyle = App.C.muted; g.font = '700 13px ui-rounded, system-ui';
      g.fillText(`${Math.round(speed)} km/h`, W / 2, H - 24);
    }
  },
});
