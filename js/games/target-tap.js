App.register({
  id: 'target-tap',
  name: 'Target Tap',
  emoji: '🎯',
  desc: 'Hit each target before its timer ring runs out.',
  how: 'Tap each target before the ring around it runs out. The ring goes green → yellow → red as time runs low. Hitting the centre is worth 2, the edge 1. Letting one expire or missing costs 2 seconds.',
  duration: 60,
  start(ctx) {
    const { rand } = App.U;
    const { g, W, H, cv, toLocal } = ctx.canvas(360, 600);
    const R = 34, RING = 7;
    let targets = [], spawnIn = 0, hits = [];

    function spawn() {
      const life = Math.max(1.0, 2.2 - ctx.score * 0.02);
      const m = R + RING + 8;
      let x, y, tries = 0;
      do { x = rand(m, W - m); y = rand(m, H - m); tries++; }
      while (tries < 20 && targets.some((t) => Math.hypot(t.x - x, t.y - y) < 2 * m));
      targets.push({ x, y, age: 0, life });
    }

    // green → yellow → red as time runs out
    function ringColor(frac) { // frac = fraction remaining
      const hue = Math.max(0, Math.min(120, frac * 120));
      return `hsl(${hue} 85% 55%)`;
    }

    ctx.on(cv, 'pointerdown', (e) => {
      e.preventDefault();
      const p = toLocal(e);
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        const d = Math.hypot(p.x - t.x, p.y - t.y);
        if (d <= R + RING) {
          const pts = d < R * 0.4 ? 2 : 1;
          ctx.add(pts); hits.push({ x: t.x, y: t.y, a: 0, txt: '+' + pts });
          targets.splice(i, 1);
          return;
        }
      }
      ctx.addTime(-2);
    });

    ctx.loop((dt) => {
      spawnIn -= dt;
      const maxTargets = ctx.score < 15 ? 1 : ctx.score < 40 ? 2 : 3;
      if (targets.length < maxTargets && spawnIn <= 0) { spawn(); spawnIn = 0.25; }
      for (let i = targets.length - 1; i >= 0; i--) {
        targets[i].age += dt;
        if (targets[i].age >= targets[i].life) { targets.splice(i, 1); ctx.addTime(-2); }
      }
      hits.forEach((h) => (h.a += dt)); hits = hits.filter((h) => h.a < 0.6);

      g.fillStyle = App.C.field; g.fillRect(0, 0, W, H);
      for (const t of targets) {
        const frac = 1 - t.age / t.life;
        // target face (constant size)
        [[1, App.C.bad], [0.68, '#ffffff'], [0.4, App.C.bad]].forEach(([k, c]) => {
          g.beginPath(); g.arc(t.x, t.y, R * k, 0, Math.PI * 2); g.fillStyle = c; g.fill();
        });
        // timer ring track + remaining arc
        g.lineWidth = RING; g.lineCap = 'round';
        g.beginPath(); g.arc(t.x, t.y, R + RING / 2 + 2, 0, Math.PI * 2); g.strokeStyle = '#ffffff1a'; g.stroke();
        g.beginPath();
        g.arc(t.x, t.y, R + RING / 2 + 2, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        g.strokeStyle = ringColor(frac); g.stroke();
      }
      g.textAlign = 'center'; g.font = 'bold 20px system-ui';
      for (const h of hits) { g.fillStyle = `rgba(46,230,166,${1 - h.a / 0.6})`; g.fillText(h.txt, h.x, h.y - h.a * 50); }
    });
  },
});
