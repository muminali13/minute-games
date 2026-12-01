App.register({
  id: 'empty-box',
  name: 'Empty Box',
  emoji: '⏳',
  desc: 'Tap the moment the hidden box runs empty.',
  how: 'The box drains at a steady rate. Halfway down it gets covered, so you have to keep the timing in your head. Tap (or press <b>Space</b>) when you think it’s empty. Your score is the <b>average time you were off by</b> over 5 attempts. Lower is better.',
  duration: null,
  unit: 'ms',
  lowerIsBetter: true,
  start(ctx) {
    const ATTEMPTS = 5, LATE_CAP = 3000;
    const { rand } = App.U;
    const stage = ctx.stage;
    stage.classList.add('center');
    stage.innerHTML = `
      <div id="eb-a" style="font-weight:700;margin-bottom:6px"></div>
      <div id="eb-s" style="color:var(--muted);height:20px;margin-bottom:16px"></div>
      <div id="eb-box" style="position:relative;width:180px;height:300px;border:5px solid #fff;border-top:0;border-radius:0 0 22px 22px;overflow:hidden">
        <div id="eb-fill" style="position:absolute;left:0;right:0;bottom:0;height:100%;background:linear-gradient(#4da3ff,var(--accent))"></div>
        <div id="eb-cover" style="position:absolute;inset:0;background:repeating-linear-gradient(45deg,var(--panel-3) 0 14px,var(--panel-2) 14px 28px);display:none;align-items:center;justify-content:center;font-size:56px;font-weight:800;color:#ffffff55">?</div>
        <div id="eb-mark" style="position:absolute;left:-5px;right:-5px;top:50%;border-top:2px dashed #ffffff66"></div>
      </div>
      <div id="eb-r" style="font-size:28px;font-weight:800;height:40px;margin-top:18px"></div>
      <div id="eb-list" class="hint"></div>
      <button class="btn" id="eb-btn" style="margin-top:14px;min-width:200px">Tap when empty</button>`;
    const $ = (id) => stage.querySelector('#' + id);
    const fill = $('eb-fill'), cover = $('eb-cover'), btn = $('eb-btn'), res = $('eb-r');
    const errors = [];
    let phase = 'idle', t0 = 0, dur = 0;

    function begin() {
      phase = 'running';
      dur = rand(3000, 6500);
      t0 = performance.now();
      cover.style.display = 'none';
      fill.style.height = '100%';
      res.textContent = '';
      $('eb-a').textContent = `Attempt ${errors.length + 1} of ${ATTEMPTS}`;
      $('eb-s').textContent = 'Watch it drain…';
      btn.textContent = 'Tap when empty';
    }

    ctx.loop(() => {
      if (phase !== 'running') return;
      const el = performance.now() - t0;
      const level = Math.max(0, 1 - el / dur);
      fill.style.height = level * 100 + '%';
      if (level <= 0.5 && cover.style.display === 'none') { cover.style.display = 'flex'; $('eb-s').textContent = 'Hidden. Tap when it hits empty.'; }
      if (el > dur + LATE_CAP) stop(el);
    });

    function stop(el) {
      phase = 'result';
      const diff = el - dur; // + late, - early
      const err = Math.abs(diff); // late taps are capped by the auto-stop at LATE_CAP
      errors.push(err);
      cover.style.display = 'none';
      fill.style.height = Math.max(0, 1 - el / dur) * 100 + '%';
      res.textContent = Math.abs(diff) < 1 ? 'Perfect!' : `${Math.round(Math.abs(diff))}ms ${diff > 0 ? 'late' : 'early'}`;
      res.style.color = err < 100 ? 'var(--accent-2)' : err < 300 ? 'var(--gold)' : 'var(--warn)';
      const avg = errors.reduce((a, b) => a + b, 0) / errors.length;
      ctx.set(Math.round(avg));
      $('eb-list').textContent = errors.map((e) => Math.round(e) + 'ms').join(' · ');
      if (errors.length >= ATTEMPTS) {
        btn.style.display = 'none';
        ctx.summary = 'Attempts: ' + $('eb-list').textContent;
        ctx.after(1200, () => ctx.end('All 5 attempts done'));
      } else {
        btn.textContent = 'Next attempt';
      }
    }

    function act(e) {
      if (e) e.preventDefault();
      if (!ctx.alive) return;
      if (phase === 'running') stop(performance.now() - t0);
      else if (phase === 'result') begin();
    }
    ctx.on(stage, 'pointerdown', act); // tap anywhere (button is the visual cue)
    ctx.on(window, 'keydown', (e) => { if (e.code === 'Space' || e.key === 'Enter') act(e); });
    begin();
  },
});
