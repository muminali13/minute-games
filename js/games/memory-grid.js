App.register({
  id: 'memory-grid',
  name: 'Memory Grid',
  emoji: '🧠',
  desc: 'Memorise the lit squares, then tap them all.',
  how: 'Some squares light up for a couple of seconds, then go dark. Tap every square that was lit, in any order. Each level adds a square, and the grid grows from 5×5 as you go. A wrong tap costs a life (3 total) and replays the level with a new pattern. Score = levels cleared.',
  duration: null,
  start(ctx) {
    const { shuffle } = App.U;
    ctx.stage.classList.add('center');
    ctx.stage.innerHTML = `
      <div style="display:flex;gap:18px;margin-bottom:14px;font-weight:700">
        <span id="mg-lvl"></span><span id="mg-lives"></span>
      </div>
      <div id="mg-s" style="color:var(--muted);margin-bottom:14px;height:20px"></div>
      <div id="mg-g" style="display:grid;gap:6px;width:min(340px,88vw);aspect-ratio:1"></div>`;
    const grid = ctx.stage.querySelector('#mg-g');
    const status = ctx.stage.querySelector('#mg-s');
    const lvlEl = ctx.stage.querySelector('#mg-lvl');
    const livesEl = ctx.stage.querySelector('#mg-lives');

    let level = 1, lives = 3, lit = new Set(), found = new Set(), accepting = false, tiles = [];

    const countFor = (lvl) => lvl + 2;                       // 3, 4, 5, …
    const sizeFor = (n) => (n <= 9 ? 5 : n <= 14 ? 6 : 7);   // grid side

    function build(size) {
      grid.style.gridTemplateColumns = `repeat(${size},1fr)`;
      grid.innerHTML = '';
      tiles = [];
      for (let i = 0; i < size * size; i++) {
        const t = document.createElement('button');
        t.style.cssText = 'background:var(--panel);border-radius:8px;transition:background .15s';
        t.onpointerdown = (e) => { e.preventDefault(); press(i); };
        grid.appendChild(t); tiles.push(t);
      }
    }

    function round() {
      const n = countFor(level);
      const size = sizeFor(n);
      build(size);
      lvlEl.textContent = `Level ${level}`;
      livesEl.textContent = '❤️'.repeat(lives) + '🖤'.repeat(3 - lives);
      lit = new Set(shuffle([...tiles.keys()]).slice(0, n));
      found = new Set(); accepting = false;
      status.textContent = 'Memorise…';
      ctx.after(400, () => lit.forEach((i) => (tiles[i].style.background = 'var(--accent)')));
      const showMs = 1400 + n * 80;
      ctx.after(400 + showMs, () => {
        tiles.forEach((t) => (t.style.background = 'var(--panel)'));
        accepting = true;
        status.textContent = `Tap the ${n} squares`;
      });
    }

    function press(i) {
      if (!accepting || !ctx.alive || found.has(i)) return;
      if (lit.has(i)) {
        found.add(i);
        tiles[i].style.background = 'var(--accent-2)';
        if (found.size === lit.size) {
          accepting = false; ctx.add(1); level++;
          status.textContent = '✓ Level cleared';
          ctx.after(700, round);
        }
      } else {
        accepting = false; lives--;
        tiles[i].style.background = 'var(--warn)';
        lit.forEach((k) => { if (!found.has(k)) tiles[k].style.background = 'var(--gold)'; });
        ctx.flash('bad', grid);
        status.textContent = lives > 0 ? 'Missed — new pattern' : 'Out of lives';
        ctx.after(1200, () => (lives > 0 ? round() : ctx.end('Out of lives!')));
      }
    }
    round();
  },
});
