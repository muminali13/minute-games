App.register({
  id: 'color-match',
  name: 'Color Match',
  emoji: '🎨',
  desc: 'See a colour, then recreate it from memory.',
  how: 'A colour fills the screen for a few seconds. Then rebuild it with the <b>hue</b>, <b>saturation</b> and <b>brightness</b> sliders and submit. Each round is scored by how close you got (100% = perfect). Your score is the average over 3 rounds.',
  duration: null,
  unit: '%',
  start(ctx) {
    const ROUNDS = 3, SHOW_MS = 3000;
    const { rand } = App.U;
    const stage = ctx.stage;
    stage.style.touchAction = 'auto';
    ctx.onEnd(() => (stage.style.touchAction = ''));
    const results = [];

    // ---- colour maths ----
    function hsvToRgb(h, s, v) {
      s /= 100; v /= 100;
      const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
      return [f(5), f(3), f(1)].map((x) => Math.round(x * 255));
    }
    const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
    function rgbToLab([r, g, b]) {
      const lin = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
      const [R, G, B] = [lin(r), lin(g), lin(b)];
      const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
      const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
      const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
      const t = (x) => (x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116);
      return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
    }
    function similarity(a, b) {
      const [l1, a1, b1] = rgbToLab(a), [l2, a2, b2] = rgbToLab(b);
      const dE = Math.hypot(l1 - l2, a1 - a2, b1 - b2);
      return Math.max(0, 100 - dE);
    }

    function show(round) {
      const target = { h: rand(0, 360), s: rand(25, 100), v: rand(30, 100) };
      const rgb = hsvToRgb(target.h, target.s, target.v);
      stage.className = 'stage';
      stage.innerHTML = `
        <div style="position:absolute;inset:0;background:${css(rgb)};display:flex;align-items:flex-end;justify-content:center;padding-bottom:30px">
          <div style="background:#0008;padding:8px 14px;border-radius:99px;font-weight:700">Round ${round}/${ROUNDS} · memorise <span id="cm-t">3</span></div>
        </div>`;
      const tEl = stage.querySelector('#cm-t');
      const start = performance.now();
      const iv = ctx.every(100, () => { tEl.textContent = Math.max(0, Math.ceil((SHOW_MS - (performance.now() - start)) / 1000)); });
      ctx.after(SHOW_MS, () => { clearInterval(iv); guess(round, rgb); });
    }

    function guess(round, targetRgb) {
      stage.className = 'stage center';
      stage.innerHTML = `
        <div style="font-weight:700;margin-bottom:12px">Round ${round}/${ROUNDS} · recreate the colour</div>
        <div id="cm-sw" style="width:min(300px,80vw);height:150px;border-radius:18px;margin-bottom:18px;border:2px solid #ffffff22"></div>
        <div style="width:min(320px,85vw);display:flex;flex-direction:column;gap:14px">
          ${['Hue', 'Saturation', 'Brightness'].map((n, i) => `
            <label style="font-size:13px;color:var(--muted)">${n}
              <input id="cm-${i}" type="range" min="0" max="${i === 0 ? 360 : 100}" value="${i === 0 ? 180 : 50}"
                style="width:100%;height:28px;border-radius:99px;appearance:none;-webkit-appearance:none;margin-top:6px">
            </label>`).join('')}
        </div>
        <button class="btn" id="cm-go" style="margin-top:20px;width:min(320px,85vw)">Submit</button>
        <style>
          #cm-0::-webkit-slider-thumb,#cm-1::-webkit-slider-thumb,#cm-2::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid var(--ink);box-shadow:0 1px 4px #0008}
          #cm-0::-moz-range-thumb,#cm-1::-moz-range-thumb,#cm-2::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid var(--ink)}
        </style>`;
      const [hEl, sEl, vEl] = [0, 1, 2].map((i) => stage.querySelector('#cm-' + i));
      const sw = stage.querySelector('#cm-sw');
      const cur = () => hsvToRgb(+hEl.value, +sEl.value, +vEl.value);
      function paint() {
        const h = +hEl.value, s = +sEl.value, v = +vEl.value;
        sw.style.background = css(cur());
        hEl.style.background = `linear-gradient(90deg,${[0, 60, 120, 180, 240, 300, 360].map((x) => css(hsvToRgb(x, 100, 100))).join(',')})`;
        sEl.style.background = `linear-gradient(90deg,${css(hsvToRgb(h, 0, v))},${css(hsvToRgb(h, 100, v))})`;
        vEl.style.background = `linear-gradient(90deg,#000,${css(hsvToRgb(h, s, 100))})`;
      }
      [hEl, sEl, vEl].forEach((el) => el.addEventListener('input', paint));
      paint();
      stage.querySelector('#cm-go').onclick = () => reveal(round, targetRgb, cur());
    }

    function reveal(round, targetRgb, guessRgb) {
      const pct = similarity(targetRgb, guessRgb);
      results.push(pct);
      const avg = results.reduce((a, b) => a + b, 0) / results.length;
      ctx.set(Number(avg.toFixed(1)));
      stage.innerHTML = `
        <div style="font-size:52px;font-weight:800">${pct.toFixed(1)}%</div>
        <div style="display:flex;gap:10px;margin:16px 0 22px">
          <div style="text-align:center"><div style="width:130px;height:130px;border-radius:16px;background:${css(targetRgb)}"></div><div class="hint" style="margin-top:6px">Target</div></div>
          <div style="text-align:center"><div style="width:130px;height:130px;border-radius:16px;background:${css(guessRgb)}"></div><div class="hint" style="margin-top:6px">Yours</div></div>
        </div>
        <button class="btn" id="cm-next">${round < ROUNDS ? 'Next colour' : 'See result'}</button>`;
      stage.querySelector('#cm-next').onclick = () => {
        if (round < ROUNDS) show(round + 1);
        else { ctx.summary = 'Rounds: ' + results.map((r) => r.toFixed(1) + '%').join(' · '); ctx.end('Colour matched'); }
      };
    }

    show(1);
  },
});
