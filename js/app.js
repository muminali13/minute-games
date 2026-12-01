/* Minute Games — app shell.
 * Each game registers itself with App.register({...}) and receives a `ctx`
 * object from the shell that handles timer, score, input cleanup and results.
 */
(function () {
  const games = [];
  const $ = (id) => document.getElementById(id);
  const STORE = 'mp:v1:';

  // ---------- look ----------
  // One candy colour per game (by order), used on its card, intro bubble and score pill.
  const HUES = ['#8f6bff', '#ff5ca8', '#ffb020', '#2ee6a6', '#4da3ff', '#ff7a45', '#c86bff', '#3dd6d0', '#ffd84d', '#ff5c7a', '#7ad957', '#6b8cff'];
  const hueOf = (game) => HUES[games.indexOf(game) % HUES.length];
  // Theme colours for canvas games, read from the CSS variables so canvases match the page.
  const C = {};
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const vars = { field: '--field', ink: '--ink', panel: '--panel', muted: '--muted', text: '--text', accent: '--accent', good: '--accent-2', bad: '--warn', gold: '--gold' };
    for (const [k, v] of Object.entries(vars)) C[k] = cs.getPropertyValue(v).trim();
  }
  const ICONS = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    clock: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M10 3h4"/>',
    star: '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z" fill="currentColor"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5.5v1a3 3 0 0 0 3 3M16 6h2.5v1a3 3 0 0 1-3 3M12 13v3.5M8.5 20h7M9.5 16.5h5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  };
  const icon = (name, size = 20) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  function confetti() {
    const box = document.createElement('div');
    box.className = 'confetti';
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('i');
      p.style.cssText = `left:${Math.random() * 100}%;background:${HUES[i % HUES.length]};animation-duration:${1.4 + Math.random() * 1.4}s;animation-delay:${Math.random() * 0.4}s`;
      box.appendChild(p);
    }
    $('play').appendChild(box);
    setTimeout(() => box.remove(), 3500);
  }

  // ---------- storage ----------
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(STORE + key)) ?? fallback; } catch { return fallback; }
  }
  function save(key, val) { localStorage.setItem(STORE + key, JSON.stringify(val)); }
  function stats(id) { return load('stats:' + id, { best: null, runs: [] }); }
  /** Format a score with the game's unit, e.g. "84%" or "212ms". */
  function fmt(game, v) { return v === null || v === undefined ? '–' : `${v}${game.unit || ''}`; }
  function better(game, a, b) { return game.lowerIsBetter ? a < b : a > b; }
  function record(game, score) {
    const id = game.id;
    const s = stats(id);
    const isBest = s.best === null || better(game, score, s.best);
    if (isBest) s.best = score;
    s.runs.push(score);
    s.runs = s.runs.slice(-20);
    save('stats:' + id, s);
    return { ...s, isBest };
  }

  // ---------- daily ----------
  const DAILY_TRIES = 2;
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function dailyGame() {
    const k = todayKey();
    let h = 0;
    for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return games[h % games.length];
  }
  function dailyState() { return load('daily:' + todayKey(), { scores: [] }); }

  // ---------- menu ----------
  function renderMenu() {
    const g = dailyGame();
    const ds = dailyState();
    const left = DAILY_TRIES - ds.scores.length;
    const best = ds.scores.length ? (g.lowerIsBetter ? Math.min : Math.max)(...ds.scores) : null;
    const dots = Array.from({ length: DAILY_TRIES }, (_, i) => `<i class="${i < ds.scores.length ? 'used' : ''}"></i>`).join('');
    $('daily').innerHTML = `
      <div class="label">${icon('star', 13)} Today's challenge</div>
      <div class="top"><div class="big-emoji">${g.emoji}</div><div><div class="name">${g.name}</div>
        <div class="meta"><span class="tries" aria-label="${left} of ${DAILY_TRIES} official tries left">${dots}</span>${left} of ${DAILY_TRIES} tries left${best !== null ? ` · best <b>${fmt(g, best)}</b>` : ''}</div></div></div>
      <div class="row">
        <button class="btn" id="daily-official" ${left <= 0 ? 'disabled' : ''}>${icon('trophy', 18)} Official try</button>
        <button class="btn secondary" id="daily-practice">Practice</button>
      </div>`;
    $('daily-official').onclick = () => openGame(g, { official: true });
    $('daily-practice').onclick = () => openGame(g);

    $('grid').innerHTML = '';
    for (const game of games) {
      const s = stats(game.id);
      const b = document.createElement('button');
      b.className = 'card';
      b.style.setProperty('--hue', hueOf(game));
      b.innerHTML = `
        <div class="emoji">${game.emoji}</div>
        <div class="title">${game.name}${game.tag ? `<span class="tag">${game.tag}</span>` : ''}</div>
        <div class="desc">${game.desc}</div>
        <div class="best ${s.best !== null ? '' : 'none'}">${s.best !== null ? `${icon('star', 13)} Best ${fmt(game, s.best)}` : 'Not played yet'}</div>`;
      b.onclick = () => openGame(game);
      $('grid').appendChild(b);
    }
  }

  function show(screen) {
    for (const el of document.querySelectorAll('.screen')) el.classList.toggle('active', el.id === screen);
  }

  // ---------- run a game ----------
  let current = null; // active ctx

  function overlay(html) {
    const o = $('overlay');
    o.innerHTML = `<div class="box">${html}</div>`;
    o.classList.add('show');
    return o;
  }
  function hideOverlay() { $('overlay').classList.remove('show'); }

  function openGame(game, opts = {}) {
    stopCurrent();
    show('play');
    document.getElementById('app').style.setProperty('--game', hueOf(game));
    $('hud-title').innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis">${game.name}</span>${opts.official ? '<span class="official">Official</span>' : ''}`;
    $('hud-score').textContent = game.unit ? '–' : '0';
    $('hud-time').textContent = game.duration ? game.duration : '∞';
    $('hud-time-pill').classList.remove('low');
    $('stage').innerHTML = '';
    $('stage').className = 'stage';
    const s = stats(game.id);
    overlay(`
      <div class="bubble">${game.emoji}</div>
      <h2>${game.name}</h2>
      <p class="how">${game.how}</p>
      ${opts.official ? `<div class="note gold">${icon('trophy', 15)} Official try: this one counts today</div>` : ''}
      ${s.best !== null ? `<div><span class="note soft">${icon('star', 14)} Your best: <b>${fmt(game, s.best)}</b></span></div>` : ''}
      <div class="row"><button class="btn" id="go" style="background:var(--game);box-shadow:0 4px 0 color-mix(in srgb, var(--game) 60%, #000)">${icon('play', 18)} Start</button></div>`);
    $('go').onclick = () => countdown(game, opts);
  }

  function countdown(game, opts) {
    let n = 3;
    const tick = () => {
      if (n === 0) { hideOverlay(); run(game, opts); return; }
      overlay(`<div class="count c${n}">${n}</div>`);
      $('overlay').firstChild.classList.add('bare');
      n--;
      cdTimer = setTimeout(tick, 650);
    };
    tick();
  }
  let cdTimer = null;

  function run(game, opts) {
    const stage = $('stage');
    stage.innerHTML = '';
    const cleanups = [];
    const startT = performance.now();
    let bonus = 0;
    const ctx = {
      game, stage, score: 0, alive: true,
      add(n = 1) { if (!ctx.alive) return; ctx.score += n; $('hud-score').textContent = fmt(game, ctx.score); },
      set(n) { if (!ctx.alive) return; ctx.score = n; $('hud-score').textContent = fmt(game, n); },
      addTime(sec) {
        if (!game.duration || !ctx.alive) return;
        bonus += sec;
        const p = document.createElement('div');
        p.className = 'penalty';
        p.style.color = sec < 0 ? 'var(--warn)' : 'var(--accent-2)';
        p.textContent = (sec > 0 ? '+' : '') + sec + 's';
        stage.appendChild(p);
        setTimeout(() => p.remove(), 800);
      },
      remaining() { return game.duration ? Math.max(0, game.duration + bonus - (performance.now() - startT) / 1000) : Infinity; },
      end(reason) { finish(ctx, reason); },
      onEnd(fn) { cleanups.push(fn); },
      on(target, ev, fn, o) { target.addEventListener(ev, fn, o); cleanups.push(() => target.removeEventListener(ev, fn, o)); },
      after(ms, fn) { const t = setTimeout(() => ctx.alive && fn(), ms); cleanups.push(() => clearTimeout(t)); return t; },
      every(ms, fn) { const t = setInterval(() => ctx.alive && fn(), ms); cleanups.push(() => clearInterval(t)); return t; },
      loop(fn) {
        let last = performance.now(), id;
        const step = (t) => {
          if (!ctx.alive) return;
          const dt = Math.min(0.05, (t - last) / 1000); last = t;
          fn(dt, t);
          id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        cleanups.push(() => cancelAnimationFrame(id));
      },
      flash(kind, el = stage) {
        el.classList.remove('flash-good', 'flash-bad'); void el.offsetWidth;
        el.classList.add(kind === 'good' ? 'flash-good' : 'flash-bad');
      },
      /** Fixed logical-size canvas scaled to fit the stage. */
      canvas(W = 360, H = 600) {
        const cv = document.createElement('canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = W * dpr; cv.height = H * dpr;
        const fit = () => {
          const r = stage.getBoundingClientRect();
          const k = Math.min(r.width / W, r.height / H);
          cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px';
        };
        stage.appendChild(cv); fit();
        ctx.on(window, 'resize', fit);
        const g = cv.getContext('2d');
        g.scale(dpr, dpr);
        const toLocal = (e) => {
          const r = cv.getBoundingClientRect();
          return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
        };
        return { cv, g, W, H, toLocal };
      },
      _cleanups: cleanups, _opts: opts,
    };
    current = ctx;

    // timer
    if (game.duration) {
      const iv = setInterval(() => {
        const r = ctx.remaining();
        $('hud-time').textContent = Math.ceil(r);
        $('hud-time-pill').classList.toggle('low', r <= 10);
        if (r <= 0) finish(ctx, "Time's up!");
      }, 100);
      cleanups.push(() => clearInterval(iv));
    }
    // Space / Enter shouldn't re-trigger focused buttons
    ctx.on(window, 'keydown', (e) => { if (e.code === 'Space') e.preventDefault(); });

    game.start(ctx);
  }

  function teardown(ctx) {
    ctx.alive = false;
    for (const fn of ctx._cleanups.splice(0)) { try { fn(); } catch (e) { console.error(e); } }
  }

  function finish(ctx, reason = 'Game over') {
    if (!ctx.alive) return;
    teardown(ctx);
    const { game, score } = ctx;
    const res = record(game, score);
    let officialNote = '';
    if (ctx._opts.official) {
      const ds = dailyState();
      ds.scores.push(score);
      save('daily:' + todayKey(), ds);
      officialNote = `<div class="note gold">${icon('trophy', 15)} Official try ${ds.scores.length}/${DAILY_TRIES} recorded</div>`;
    }
    const runs = res.runs;
    // Keep 2 decimals for fractional scores (e.g. race times), whole numbers otherwise.
    const avg = Math.round((runs.reduce((a, b) => a + b, 0) / runs.length) * 100) / 100;
    const canOfficial = ctx._opts.official && dailyState().scores.length < DAILY_TRIES;
    setTimeout(() => {
      if (current !== ctx) return;
      overlay(`
        <h2>${reason}</h2>
        <div class="big">${fmt(game, score)}</div>
        ${game.lowerIsBetter ? '<p class="how" style="margin:0">Lower is better</p>' : ''}
        ${res.isBest && runs.length > 1 ? `<div class="newbest">${icon('star', 16)} New personal best!</div>` : ''}
        ${officialNote}
        ${ctx.summary ? `<div class="how">${ctx.summary}</div>` : ''}
        <div class="stats">
          <div><b>${fmt(game, res.best)}</b>Best</div>
          <div><b>${fmt(game, avg)}</b>Avg (last ${runs.length})</div>
          <div><b>${runs.length}</b>Runs</div>
        </div>
        <div class="row">
          ${!ctx._opts.official || canOfficial ? `<button class="btn" id="again" style="background:var(--game);box-shadow:0 4px 0 color-mix(in srgb, var(--game) 60%, #000)">${canOfficial ? 'Next official try' : 'Play again'}</button>` : ''}
          <button class="btn secondary" id="tomenu">Menu</button>
        </div>`);
      if (res.isBest && runs.length > 1) confetti();
      const again = $('again');
      if (again) again.onclick = () => countdown(game, ctx._opts);
      $('tomenu').onclick = goMenu;
      (again || $('tomenu')).focus();
    }, 350);
  }

  function stopCurrent() {
    clearTimeout(cdTimer);
    if (current && current.alive) teardown(current);
    current = null;
  }

  function goMenu() {
    // Leaving an official run mid-game still uses up the try (like the real thing).
    if (current && current.alive) {
      if (current._opts.official) { finish(current, 'Abandoned'); }
      else stopCurrent();
    } else stopCurrent();
    hideOverlay();
    show('menu');
    renderMenu();
  }

  // ---------- utils for games ----------
  const U = {
    rand: (a, b) => a + Math.random() * (b - a),
    randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  };

  window.App = {
    U,
    C,
    register(game) { games.push(game); },
    init() {
      readPalette();
      $('back').innerHTML = icon('back', 22);
      $('hud-time-ic').innerHTML = icon('clock', 16);
      $('back').onclick = goMenu;
      $('reset').onclick = () => {
        if (!confirm('Reset all best scores and daily tries on this device?')) return;
        Object.keys(localStorage).filter((k) => k.startsWith(STORE)).forEach((k) => localStorage.removeItem(k));
        renderMenu();
      };
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('play').classList.contains('active')) goMenu(); });
      renderMenu();
    },
  };
})();
