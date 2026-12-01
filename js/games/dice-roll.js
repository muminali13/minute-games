App.register({
  id: 'dice-roll',
  name: 'Dice Roll',
  emoji: '🎲',
  desc: 'Four dice roll. Enter the total as fast as you can.',
  how: 'Four dice tumble and land. Type their total and submit. Right answers are +1. A wrong answer costs 3 seconds and rolls again.<br>Keys: <b>0–9</b>, <b>Backspace</b>, <b>Enter</b>.',
  duration: 60,
  start(ctx) {
    const { randInt } = App.U;
    ctx.stage.classList.add('center');
    ctx.stage.innerHTML = `
      <div id="dr-dice" style="display:grid;grid-template-columns:repeat(2,96px);gap:16px;margin-bottom:22px"></div>
      <div id="dr-in" style="font-size:40px;font-weight:800;min-width:140px;text-align:center;padding:8px 16px;border-radius:14px;background:var(--panel);margin-bottom:16px;min-height:62px"></div>
      <div id="dr-pad" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:min(300px,85vw)"></div>`;
    const diceEl = ctx.stage.querySelector('#dr-dice');
    const inEl = ctx.stage.querySelector('#dr-in');
    const pad = ctx.stage.querySelector('#dr-pad');

    const PIPS = {
      1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[27, 27], [50, 50], [73, 73]],
      4: [[27, 27], [73, 27], [27, 73], [73, 73]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
      6: [[27, 25], [73, 25], [27, 50], [73, 50], [27, 75], [73, 75]],
    };
    const dice = [];
    for (let i = 0; i < 4; i++) {
      const d = document.createElement('div');
      d.style.cssText = 'width:96px;height:96px;background:#fff;border-radius:18px;position:relative;box-shadow:0 6px 0 #c9cbe0;transition:transform .08s';
      diceEl.appendChild(d); dice.push(d);
    }
    const drawDie = (d, n) => {
      d.innerHTML = PIPS[n].map(([x, y]) =>
        `<span style="position:absolute;left:${x}%;top:${y}%;width:18px;height:18px;margin:-9px;border-radius:50%;background:var(--ink)"></span>`).join('');
    };

    let values = [], typed = '', rolling = false;

    function roll() {
      rolling = true; typed = ''; inEl.textContent = '';
      values = dice.map(() => randInt(1, 6));
      let frames = 0;
      const iv = ctx.every(60, () => {
        frames++;
        dice.forEach((d, i) => {
          const settled = frames > 6 + i * 2;
          drawDie(d, settled ? values[i] : randInt(1, 6));
          d.style.transform = settled ? '' : `rotate(${randInt(-25, 25)}deg) scale(.92)`;
        });
        if (frames > 6 + 3 * 2) { clearInterval(iv); rolling = false; }
      });
    }

    function type(k) {
      if (!ctx.alive) return;
      if (k === '⌫') typed = typed.slice(0, -1);
      else if (k === '✓') return submit();
      else if (typed.length < 2) typed += k;
      inEl.textContent = typed;
    }
    function submit() {
      if (rolling || !typed) return;
      const total = values.reduce((a, b) => a + b, 0);
      if (Number(typed) === total) { ctx.add(1); ctx.flash('good', inEl); roll(); }
      else {
        ctx.addTime(-3); ctx.flash('bad', inEl);
        inEl.textContent = `${typed} ✗ (${total})`;
        rolling = true;
        ctx.after(700, roll);
      }
    }

    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].forEach((k) => {
      const b = document.createElement('button');
      b.className = 'choice';
      b.style.padding = '14px 0';
      b.style.fontSize = '22px';
      if (k === '✓') b.style.background = 'var(--accent)';
      b.textContent = k;
      b.onpointerdown = (e) => { e.preventDefault(); type(k); };
      pad.appendChild(b);
    });
    ctx.on(window, 'keydown', (e) => {
      if (/^[0-9]$/.test(e.key)) type(e.key);
      else if (e.key === 'Backspace') type('⌫');
      else if (e.key === 'Enter') { e.preventDefault(); type('✓'); }
    });
    roll();
  },
});
