App.register({
  id: 'sequence',
  name: 'Sequence',
  emoji: '🔢',
  desc: 'Repeat a brand-new, longer sequence each round.',
  how: 'Watch the tiles flash in order, then tap them in the same order. Each round is a <b>completely new</b> sequence, one step longer than the last. One mistake ends the run. Score = rounds cleared.<br>Keys: numpad layout <b>7 8 9 / 4 5 6 / 1 2 3</b>.',
  duration: null,
  start(ctx) {
    const { randInt } = App.U;
    ctx.stage.classList.add('center');
    ctx.stage.innerHTML = `
      <div id="sq-s" style="font-size:18px;font-weight:700;margin-bottom:16px;height:24px"></div>
      <div id="sq-g" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:min(320px,85vw);aspect-ratio:1"></div>`;
    const grid = ctx.stage.querySelector('#sq-g');
    const status = ctx.stage.querySelector('#sq-s');
    const tiles = [];
    for (let i = 0; i < 9; i++) {
      const t = document.createElement('button');
      t.style.cssText = 'background:var(--panel);border-radius:14px;transition:background .12s,transform .1s';
      t.onpointerdown = (e) => { e.preventDefault(); press(i); };
      grid.appendChild(t); tiles.push(t);
    }
    const KEYMAP = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
    ctx.on(window, 'keydown', (e) => { if (e.key in KEYMAP) press(KEYMAP[e.key]); });

    let seq = [], input = 0, accepting = false, round = 0;

    function light(i, color, ms) {
      tiles[i].style.background = color; tiles[i].style.transform = 'scale(.95)';
      ctx.after(ms, () => { tiles[i].style.background = 'var(--panel)'; tiles[i].style.transform = ''; });
    }

    function nextRound() {
      round++;
      const len = round + 2;
      // fresh random sequence each round; avoid the same tile twice in a row
      seq = [];
      while (seq.length < len) { const v = randInt(0, 8); if (v !== seq[seq.length - 1]) seq.push(v); }
      input = 0; accepting = false;
      status.textContent = `Round ${round} · watch ${len}`;
      const gap = Math.max(320, 560 - len * 15);
      seq.forEach((v, k) => ctx.after(600 + k * gap, () => light(v, 'var(--accent)', gap * 0.65)));
      ctx.after(600 + len * gap, () => { accepting = true; status.textContent = 'Your turn'; });
    }

    function press(i) {
      if (!accepting || !ctx.alive) return;
      if (seq[input] === i) {
        light(i, 'var(--accent-2)', 180);
        input++;
        if (input === seq.length) { accepting = false; ctx.add(1); status.textContent = '✓ Nice!'; ctx.after(600, nextRound); }
      } else {
        accepting = false;
        light(i, 'var(--warn)', 600); light(seq[input], 'var(--gold)', 600);
        ctx.flash('bad', grid);
        ctx.after(800, () => ctx.end('Wrong tile!'));
      }
    }
    nextRound();
  },
});
