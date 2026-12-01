App.register({
  id: 'quick-maths',
  name: 'Quick Maths',
  emoji: '🧮',
  desc: 'Solve as many sums as you can in 60 seconds.',
  how: 'Pick the right answer. Problems get harder as your score climbs. A wrong answer costs 3 seconds.<br>Keys: <b>1–4</b>.',
  duration: 60,
  start(ctx) {
    const { randInt, shuffle, pick } = App.U;
    ctx.stage.classList.add('center');
    ctx.stage.innerHTML = `<div class="problem" id="qm-p"></div><div class="choices" id="qm-c"></div><div class="hint">Press 1–4 or tap</div>`;
    const pEl = ctx.stage.querySelector('#qm-p');
    const cEl = ctx.stage.querySelector('#qm-c');
    let answer = 0;

    function make() {
      const lvl = ctx.score;
      const ops = lvl < 4 ? ['+', '-'] : lvl < 10 ? ['+', '-', '×'] : ['+', '-', '×', '÷'];
      const op = pick(ops);
      const max = 10 + lvl * 3;
      let a, b;
      if (op === '+') { a = randInt(2, max); b = randInt(2, max); answer = a + b; }
      else if (op === '-') { a = randInt(5, max + 5); b = randInt(1, a); answer = a - b; }
      else if (op === '×') { a = randInt(2, 6 + Math.floor(lvl / 3)); b = randInt(2, 12); answer = a * b; }
      else { b = randInt(2, 12); answer = randInt(2, 6 + Math.floor(lvl / 4)); a = answer * b; }
      pEl.textContent = `${a} ${op} ${b}`;

      const opts = new Set([answer]);
      while (opts.size < 4) {
        const off = randInt(1, Math.max(3, Math.round(Math.abs(answer) * 0.2)));
        const v = answer + (Math.random() < 0.5 ? -off : off);
        if (v >= 0) opts.add(v);
      }
      cEl.innerHTML = '';
      shuffle([...opts]).forEach((v, i) => {
        const b = document.createElement('button');
        b.className = 'choice';
        b.textContent = v;
        b.dataset.v = v;
        b.dataset.k = i + 1;
        b.onpointerdown = (e) => { e.preventDefault(); choose(v, b); };
        cEl.appendChild(b);
      });
    }

    function choose(v, btn) {
      if (!ctx.alive) return;
      if (v === answer) { ctx.add(1); ctx.flash('good', btn); make(); }
      else { ctx.addTime(-3); ctx.flash('bad', pEl); }
    }

    ctx.on(window, 'keydown', (e) => {
      const btn = cEl.querySelector(`[data-k="${e.key}"]`);
      if (btn) choose(Number(btn.dataset.v), btn);
    });
    make();
  },
});
