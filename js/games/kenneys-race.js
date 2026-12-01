App.register({
  id: 'kenneys-race',
  name: "Grid Racer",
  emoji: '🏎️',
  desc: 'Two-lap 3D time trial. Drift the corners, avoid the walls.',
  how: 'Your car accelerates on its own. Hold the <b>left</b> or <b>right</b> half of the screen (or <b>← →</b> / <b>A D</b>) to steer. Holding a turn starts a drift, and short taps make small corrections. Hitting a wall kills your speed. Finish 2 laps as fast as you can, lower is better. The minimap shows the whole track, and your best run drives as a ghost car.',
  duration: null,
  unit: 's',
  lowerIsBetter: true,
  start(ctx) {
    const { clamp } = App.U;
    const LAPS = 2, DNF_AT = 60;
    // Bump the suffix whenever the track layout changes, so old ghosts aren't replayed on it.
    const GHOST_KEY = 'mp:v1:ghost:kenneys-race:3d-24tile';

    // =====================================================================
    // Track: a closed loop of grid tiles (straights and 90° corners).
    // World units: x = east, z = south, y = up. One tile is S × S.
    // =====================================================================
    const S = 40;                 // tile size
    const ROAD_HW = 15.5;         // half road width
    const KERB = 2.4;             // kerb strip width
    const CAR_R = 3.2;            // car collision radius
    // 24 tiles: long straights, four big corners and an S-bend chicane on the right
    const MOVES = 'RRRRRDDLDDRDDLLLLLUUUUUU';
    const START_CELL = 2;         // first tile of the lap (a straight)
    const DIR = { R: [1, 0], L: [-1, 0], D: [0, 1], U: [0, -1] };

    const cells = [[0, 0]];
    for (const m of MOVES) { const [x, y] = cells[cells.length - 1]; cells.push([x + DIR[m][0], y + DIR[m][1]]); }
    cells.pop(); // last move returns to the start cell
    const C = cells.length;
    const onPath = new Set(cells.map(([x, y]) => x + ',' + y));

    // centre line: one sample every ~2 units
    const pts = [];
    for (let k = 0; k < C; k++) {
      const i = (START_CELL + k) % C;
      const [cx, cy] = cells[i];
      const din = DIR[MOVES[(i - 1 + C) % C]], dout = DIR[MOVES[i]];
      const X = cx * S, Z = cy * S;
      const ex = X - din[0] * S / 2, ez = Z - din[1] * S / 2;      // entry edge midpoint
      const ox = X + dout[0] * S / 2, oz = Z + dout[1] * S / 2;    // exit edge midpoint
      if (din[0] === dout[0] && din[1] === dout[1]) {
        const n = 20;
        for (let s = 0; s < n; s++) pts.push({ x: ex + (ox - ex) * s / n, y: ez + (oz - ez) * s / n });
      } else {
        // quarter circle around the tile corner shared by the entry and exit edges
        const ax = X - din[0] * S / 2 + dout[0] * S / 2, az = Z - din[1] * S / 2 + dout[1] * S / 2;
        const a0 = Math.atan2(ez - az, ex - ax);
        let a1 = Math.atan2(oz - az, ox - ax);
        let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        const n = 16;
        for (let s = 0; s < n; s++) { const a = a0 + da * s / n; pts.push({ x: ax + Math.cos(a) * S / 2, y: az + Math.sin(a) * S / 2 }); }
      }
    }
    const N = pts.length;
    for (let i = 0; i < N; i++) {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      pts[i].tx = (b.x - a.x) / len; pts[i].ty = (b.y - a.y) / len;
    }
    let trackLen = 0;
    for (let i = 0; i < N; i++) { const b = pts[(i + 1) % N]; trackLen += Math.hypot(b.x - pts[i].x, b.y - pts[i].y); }

    // Handling: slow, wide-turning and slidey
    const MAX_SPEED = 84;                    // units/s (a tile is 40 units)
    const TURN_RATE = 2.3;                   // rad/s the car's nose rotates
    const GRIP = 3.2;                        // how fast sideways sliding is cancelled (per s)
    const DRIFT_GRIP = 1.3;                  // grip while holding a turn (a drift)
    const SLIDE_SCRUB = 2.2;                 // speed lost to sliding sideways

    // =====================================================================
    // Physics state (flat x/z plane; `y` in the state means world z)
    // =====================================================================
    const startIdx = N - 10;
    const car = { x: pts[startIdx].x, y: pts[startIdx].y, a: Math.atan2(pts[startIdx].ty, pts[startIdx].tx), vx: 0, vy: 0 };
    let idx = startIdx, progress = -10;      // progress in samples; a lap is N
    let time = 0, lap1 = null, steerHeld = 0, lastSteer = 0, hitFlash = 0, hudTick = 0, finished = false;
    const skids = [];
    let skidsDirty = false;
    const ghostRec = [];
    let ghost = null;
    try { ghost = JSON.parse(localStorage.getItem(GHOST_KEY)); } catch { ghost = null; }

    // ---------- input ----------
    const keys = { l: false, r: false };
    const pointers = new Map();
    ctx.on(window, 'keydown', (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.l = true;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.r = true;
    });
    ctx.on(window, 'keyup', (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.l = false;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.r = false;
    });
    const sideOf = (e) => { const r = ctx.stage.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? 'l' : 'r'; };
    ctx.on(ctx.stage, 'pointerdown', (e) => { e.preventDefault(); pointers.set(e.pointerId, sideOf(e)); });
    ctx.on(ctx.stage, 'pointermove', (e) => { if (pointers.has(e.pointerId)) pointers.set(e.pointerId, sideOf(e)); });
    const lift = (e) => pointers.delete(e.pointerId);
    ctx.on(window, 'pointerup', lift);
    ctx.on(window, 'pointercancel', lift);
    function steerInput() {
      let l = keys.l, r = keys.r;
      for (const s of pointers.values()) { if (s === 'l') l = true; else r = true; }
      return l === r ? 0 : l ? -1 : 1;
    }

    function nearest() {
      let best = idx, bd = Infinity;
      for (let k = -30; k <= 30; k++) {
        const i = (idx + k + N) % N, p = pts[i];
        const d = (p.x - car.x) ** 2 + (p.y - car.y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }

    function step(dt) {
      const steer = steerInput();
      steerHeld = steer !== 0 && steer === lastSteer ? steerHeld + dt : steer !== 0 ? dt : 0;
      lastSteer = steer;
      const drifting = steer !== 0 && steerHeld > 0.22;

      const fx = Math.cos(car.a), fy = Math.sin(car.a);
      let along = car.vx * fx + car.vy * fy;
      const speed = Math.hypot(car.vx, car.vy);

      // steering: sharper while drifting; still works at low speed so you can
      // always turn away from a wall after a crash
      const grip = 0.55 + 0.45 * clamp(speed / (MAX_SPEED / 3), 0, 1);
      car.a += steer * TURN_RATE * (drifting ? 1.25 : 1) * grip * dt;

      // throttle (always on)
      if (along < MAX_SPEED) { car.vx += fx * MAX_SPEED * 1.3 * dt; car.vy += fy * MAX_SPEED * 1.3 * dt; }

      // grip: kill sideways velocity; drifting lets the car slide
      const nfx = Math.cos(car.a), nfy = Math.sin(car.a);
      along = car.vx * nfx + car.vy * nfy;
      const latX = car.vx - nfx * along, latY = car.vy - nfy * along;
      const lat = Math.hypot(latX, latY);
      const k = Math.min(1, (drifting ? DRIFT_GRIP : GRIP) * dt);
      car.vx -= latX * k; car.vy -= latY * k;
      // sliding sideways scrubs speed: big drifts are slow
      const scrub = 1 - Math.min(0.5, (lat / MAX_SPEED) * SLIDE_SCRUB * dt);
      car.vx *= scrub; car.vy *= scrub;
      const sp = Math.hypot(car.vx, car.vy);
      if (sp > MAX_SPEED) { car.vx *= MAX_SPEED / sp; car.vy *= MAX_SPEED / sp; }

      car.x += car.vx * dt; car.y += car.vy * dt;

      // walls
      const ni = nearest();
      const p = pts[ni];
      const dx = car.x - p.x, dy = car.y - p.y;
      const off = dx * -p.ty + dy * p.tx;       // signed distance from the centre line
      const lim = ROAD_HW + KERB - CAR_R;
      if (Math.abs(off) > lim) {
        const nx = -p.ty * Math.sign(off), ny = p.tx * Math.sign(off);
        const t = dx * p.tx + dy * p.ty;
        car.x = p.x + p.tx * t + nx * lim; car.y = p.y + p.ty * t + ny * lim;
        // Only the part of the velocity going into the wall is punished:
        // a head-on hit loses most of your speed, a graze only a little, and
        // the car can always slide along the wall and steer away.
        const out = car.vx * nx + car.vy * ny;
        if (out > 0) {
          const sp0 = Math.hypot(car.vx, car.vy) || 1;
          const impact = out / sp0;              // 0 = grazing, 1 = head-on
          car.vx -= nx * out * 1.3; car.vy -= ny * out * 1.3;
          const keep = 1 - 0.55 * impact;
          car.vx *= keep; car.vy *= keep;
          if (impact > 0.2 && out > 15) {
            if (hitFlash <= 0) navigator.vibrate?.(30);
            hitFlash = 0.25;
          }
        }
      }
      hitFlash -= dt;

      // progress / laps
      let d = ni - idx;
      if (d > N / 2) d -= N; else if (d < -N / 2) d += N;
      progress += d; idx = ni;
      if (lap1 === null && progress >= N) lap1 = time;

      // skid marks from the rear wheels
      if (lat > MAX_SPEED * (drifting ? 0.15 : 0.3)) {
        const rx = car.x - nfx * 3, ry = car.y - nfy * 3;
        skids.push([rx - nfy * 2.4, ry + nfx * 2.4, car.a], [rx + nfy * 2.4, ry - nfx * 2.4, car.a]);
        if (skids.length > 900) skids.splice(0, skids.length - 900);
        skidsDirty = true;
      }
    }

    // =====================================================================
    // WebGL renderer
    // =====================================================================
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    ctx.stage.appendChild(cv);
    const hud = document.createElement('div');
    hud.style.cssText = 'position:absolute;top:8px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.72);border-radius:12px;padding:6px 16px;text-align:center;pointer-events:none;min-width:130px';
    ctx.stage.appendChild(hud);
    const mini = document.createElement('canvas');
    mini.style.cssText = 'position:absolute;top:8px;right:8px;width:84px;height:96px;background:rgba(0,0,0,.55);border-radius:10px;pointer-events:none';
    ctx.stage.appendChild(mini);

    const gl = cv.getContext('webgl', { antialias: true }) || cv.getContext('experimental-webgl');
    if (!gl) {
      hud.innerHTML = 'WebGL is not available in this browser.';
      ctx.after(1500, () => ctx.end('Needs WebGL'));
      return;
    }

    const VS = `
      attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol;
      uniform mat4 uProj, uView, uModel;
      varying vec3 vCol; varying vec3 vNor; varying vec3 vWorld;
      void main() {
        vec4 w = uModel * vec4(aPos, 1.0);
        vWorld = w.xyz; vNor = (uModel * vec4(aNor, 0.0)).xyz; vCol = aCol;
        gl_Position = uProj * uView * w;
      }`;
    const FS = `
      precision mediump float;
      varying vec3 vCol; varying vec3 vNor; varying vec3 vWorld;
      uniform vec3 uLight, uCam, uFogCol; uniform vec2 uFog; uniform vec4 uTint; uniform float uAlpha;
      void main() {
        vec3 n = normalize(vNor);
        float d = max(dot(n, uLight), 0.0);
        vec3 c = vCol * (0.55 + 0.55 * d);
        c = mix(c, uTint.rgb, uTint.a);
        float f = smoothstep(uFog.x, uFog.y, distance(vWorld, uCam));
        gl_FragColor = vec4(mix(c, uFogCol, f), uAlpha);
      }`;
    function shader(type, src) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (gl.getShaderParameter && gl.getShaderParameter(s, gl.COMPILE_STATUS) === false) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const A = { pos: gl.getAttribLocation(prog, 'aPos'), nor: gl.getAttribLocation(prog, 'aNor'), col: gl.getAttribLocation(prog, 'aCol') };
    const U = {};
    for (const n of ['uProj', 'uView', 'uModel', 'uLight', 'uCam', 'uFogCol', 'uFog', 'uTint', 'uAlpha']) U[n] = gl.getUniformLocation(prog, n);

    // ---------- mesh building ----------
    const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
    function Builder() {
      const v = [];
      const b = {
        v,
        // flat quad on the ground, normal straight up
        flat(p0, p1, p2, p3, col) {
          for (const p of [p0, p1, p2, p0, p2, p3]) v.push(p[0], p[1], p[2], 0, 1, 0, col[0], col[1], col[2]);
        },
        box(cx, cy, cz, sx, sy, sz, col) {
          const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
          const face = (pts4, n) => { for (const p of [pts4[0], pts4[1], pts4[2], pts4[0], pts4[2], pts4[3]]) v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]); };
          face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
          face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
          face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
          face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
          face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
        },
        cone(cx, cy, cz, r, h, seg, col) {
          for (let i = 0; i < seg; i++) {
            const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
            const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
            // outward normal for a flat-shaded facet
            const am = (a0 + a1) / 2, slope = r / h;
            const n = [Math.cos(am), slope, Math.sin(am)], l = Math.hypot(...n);
            const shade = 0.88 + 0.12 * Math.cos(am - 0.8);
            const c = [col[0] * shade, col[1] * shade, col[2] * shade];
            for (const p of [p0, [cx, cy + h, cz], p1]) v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, c[0], c[1], c[2]);
          }
        },
      };
      return b;
    }
    function upload(data, dynamic) {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      return { buf, count: data.length / 9 };
    }

    // ---------- static scene ----------
    const sc = Builder();
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const gx0 = Math.min(...xs) - 6, gx1 = Math.max(...xs) + 6, gy0 = Math.min(...ys) - 7, gy1 = Math.max(...ys) + 6;
    // ground: one tile per grid cell, checkered so the grid is visible
    const G1 = hex('#62b16c'), G2 = hex('#5aa764'), SAND = hex('#7fbf6f');
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const x0 = gx * S - S / 2, z0 = gy * S - S / 2;
      const col = onPath.has(gx + ',' + gy) ? SAND : (gx + gy) % 2 === 0 ? G1 : G2;
      sc.flat([x0, 0, z0], [x0, 0, z0 + S], [x0 + S, 0, z0 + S], [x0 + S, 0, z0], col);
    }
    // road ribbon, kerbs, centre dashes, walls
    const ASPH = hex('#5c606e'), ASPH2 = hex('#575b68'), WHITE = hex('#f2f3ff'), RED = hex('#e5484d');
    const WALL_W = hex('#eef0f6'), WALL_R = hex('#e04a50'), WALL_SIDE = hex('#c9ccd8');
    const off = (p, d, y) => [p.x - p.ty * d, y, p.y + p.tx * d];
    for (let i = 0; i < N; i++) {
      const p = pts[i], q = pts[(i + 1) % N];
      const band = Math.floor(i / 6) % 2;
      sc.flat(off(p, -ROAD_HW, 0.05), off(p, ROAD_HW, 0.05), off(q, ROAD_HW, 0.05), off(q, -ROAD_HW, 0.05), band ? ASPH : ASPH2);
      for (const side of [-1, 1]) {
        const a = ROAD_HW * side, bb = (ROAD_HW + KERB) * side;
        sc.flat(off(p, a, 0.07), off(p, bb, 0.07), off(q, bb, 0.07), off(q, a, 0.07), Math.floor(i / 3) % 2 ? RED : WHITE);
        // barrier: inner face, top, outer face
        const w0 = (ROAD_HW + KERB) * side, w1 = (ROAD_HW + KERB + 1.8) * side, h = 3.4;
        const col = Math.floor(i / 5) % 2 ? WALL_R : WALL_W;
        const P = (pp, d, y) => off(pp, d, y);
        const inner = [P(p, w0, 0), P(q, w0, 0), P(q, w0, h), P(p, w0, h)];
        const outer = [P(q, w1, 0), P(p, w1, 0), P(p, w1, h), P(q, w1, h)];
        const nIn = [p.ty * side, 0, -p.tx * side], nOut = [-p.ty * side, 0, p.tx * side];
        const pushFace = (f, n, c) => { for (const pt of [f[0], f[1], f[2], f[0], f[2], f[3]]) sc.v.push(pt[0], pt[1], pt[2], n[0], n[1], n[2], c[0], c[1], c[2]); };
        pushFace(inner, nIn, col);
        pushFace(outer, nOut, WALL_SIDE);
        sc.flat(P(p, w0, h), P(p, w1, h), P(q, w1, h), P(q, w0, h), col);
      }
      if (i % 10 < 5) sc.flat(off(p, -0.5, 0.06), off(p, 0.5, 0.06), off(q, 0.5, 0.06), off(q, -0.5, 0.06), hex('#d7d9e3'));
    }
    // start / finish chequer
    {
      const p = pts[0], sq = 2.8, cols = Math.ceil((ROAD_HW * 2) / sq);
      for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
        const d0 = -ROAD_HW + c * sq, d1 = Math.min(ROAD_HW, d0 + sq);
        const t0 = r * sq - sq, t1 = t0 + sq;
        const at = (t, d) => [p.x + p.tx * t - p.ty * d, 0.08, p.y + p.ty * t + p.tx * d];
        sc.flat(at(t0, d0), at(t0, d1), at(t1, d1), at(t1, d0), (r + c) % 2 ? WHITE : hex('#1a1a1a'));
      }
      // gantry posts + banner over the line
      const post = (d) => { const q = [p.x - p.ty * d, p.y + p.tx * d]; sc.box(q[0], 5, q[1], 1.2, 10, 1.2, hex('#2b2e3d')); };
      post(-(ROAD_HW + KERB + 3)); post(ROAD_HW + KERB + 3);
      // banner: two faces of a thin panel spanning the road between the posts
      const half = ROAD_HW + KERB + 3.6, dxn = -p.ty, dzn = p.tx;
      const corners = (y0, y1, t) => [[p.x - dxn * half + p.tx * t, y0, p.y - dzn * half + p.ty * t], [p.x + dxn * half + p.tx * t, y0, p.y + dzn * half + p.ty * t], [p.x + dxn * half + p.tx * t, y1, p.y + dzn * half + p.ty * t], [p.x - dxn * half + p.tx * t, y1, p.y - dzn * half + p.ty * t]];
      const f1 = corners(8, 10.5, -0.4), f2 = corners(8, 10.5, 0.4);
      const banner = hex('#7c5cff');
      for (const [f, n] of [[f1, [-p.tx, 0, -p.ty]], [f2, [p.tx, 0, p.ty]]]) for (const pt of [f[0], f[1], f[2], f[0], f[2], f[3]]) sc.v.push(pt[0], pt[1], pt[2], n[0], n[1], n[2], banner[0], banner[1], banner[2]);
    }
    // scenery: low-poly trees on empty tiles, kept clear of the road
    const distToTrack = (x, z) => { let m = Infinity; for (let i = 0; i < N; i += 3) m = Math.min(m, Math.hypot(pts[i].x - x, pts[i].y - z)); return m; };
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const LEAF = [hex('#2f7a3a'), hex('#37894a'), hex('#3f9752')], TRUNK = hex('#7a4e2d'), ROCK = hex('#9aa0b5');
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      if (onPath.has(gx + ',' + gy)) continue;
      const count = rnd() < 0.75 ? 1 + Math.floor(rnd() * 3) : 0;
      for (let t = 0; t < count; t++) {
        const x = gx * S + (rnd() - 0.5) * S * 0.8, z = gy * S + (rnd() - 0.5) * S * 0.8;
        if (distToTrack(x, z) < ROAD_HW + KERB + 7) continue;
        if (rnd() < 0.12) { sc.cone(x, 0, z, 2.6, 2.2, 5, ROCK); continue; }
        const s = 0.8 + rnd() * 0.6;
        sc.box(x, 1.6 * s, z, 1.3 * s, 3.2 * s, 1.3 * s, TRUNK);
        sc.cone(x, 2.6 * s, z, 5.2 * s, 6 * s, 7, LEAF[0]);
        sc.cone(x, 5.4 * s, z, 4.0 * s, 5 * s, 7, LEAF[1]);
        sc.cone(x, 7.8 * s, z, 2.8 * s, 4 * s, 7, LEAF[2]);
      }
    }
    const sceneMesh = upload(sc.v);

    // ---------- car (local space: +x forward, +y up, +z right) ----------
    function carMesh(bodyHex, darkHex) {
      const m = Builder(), body = hex(bodyHex), dark = hex(darkHex);
      m.box(0, 0.95, 0, 9.4, 0.7, 5.2, dark);                 // chassis
      m.box(0.2, 1.75, 0, 9, 1.0, 5, body);                   // body
      m.box(0.2, 2.27, 0, 9.02, 0.06, 1.1, hex('#ffffff'));   // stripe
      m.box(-0.9, 2.85, 0, 4.4, 1.2, 4.2, hex('#9fd3ff'));    // glass cabin
      m.box(-0.9, 3.5, 0, 4.0, 0.15, 3.9, body);              // roof
      m.box(-4.4, 2.7, 0, 0.7, 0.25, 5.4, dark);              // spoiler
      m.box(-4.2, 2.3, 1.8, 0.4, 0.7, 0.3, dark); m.box(-4.2, 2.3, -1.8, 0.4, 0.7, 0.3, dark);
      m.box(4.75, 1.8, 1.6, 0.15, 0.5, 1.0, hex('#fff6c2')); m.box(4.75, 1.8, -1.6, 0.15, 0.5, 1.0, hex('#fff6c2'));
      const W = hex('#1b1b22');
      for (const [x, z] of [[3, 2.6], [3, -2.6], [-2.9, 2.6], [-2.9, -2.6]]) m.box(x, 0.95, z, 2.1, 1.9, 1.0, W);
      return upload(m.v);
    }
    const carRed = carMesh('#e5484d', '#9e2a31');
    const carHit = carMesh('#ffcc4d', '#b88a14');
    const shadowMesh = (() => { const m = Builder(), c = [0, 0, 0]; m.flat([-5.8, 0.1, -3.4], [-5.8, 0.1, 3.4], [5.8, 0.1, 3.4], [5.8, 0.1, -3.4], c); return upload(m.v); })();
    let skidMesh = null;
    function buildSkids() {
      const m = Builder(), c = hex('#22232b');
      for (const [x, z, a] of skids) {
        const fx = Math.cos(a) * 0.7, fz = Math.sin(a) * 0.7, rx = -Math.sin(a) * 0.55, rz = Math.cos(a) * 0.55;
        m.flat([x - fx - rx, 0.09, z - fz - rz], [x - fx + rx, 0.09, z - fz + rz], [x + fx + rx, 0.09, z + fz + rz], [x + fx - rx, 0.09, z + fz - rz], c);
      }
      if (skidMesh) gl.deleteBuffer(skidMesh.buf);
      skidMesh = m.v.length ? upload(m.v, true) : null;
    }

    // ---------- matrices ----------
    const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    function perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
    }
    function lookAt(e, c) {
      let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;   // up × z with up = +y
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
        -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
    }
    const model = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, 0, z, 1]); };

    function drawMesh(mesh, M, alpha = 1, tint = [0, 0, 0, 0]) {
      if (!mesh) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 36, 0);
      gl.vertexAttribPointer(A.nor, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(A.col, 3, gl.FLOAT, false, 36, 24);
      gl.uniformMatrix4fv(U.uModel, false, M);
      gl.uniform1f(U.uAlpha, alpha);
      gl.uniform4fv(U.uTint, tint);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    gl.enableVertexAttribArray(A.pos); gl.enableVertexAttribArray(A.nor); gl.enableVertexAttribArray(A.col);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const L = [-0.45, 1, 0.35], ll = Math.hypot(...L);
    gl.uniform3fv(U.uLight, L.map((v) => v / ll));
    const FOG = hex('#8fc7a0');
    gl.uniform3fv(U.uFogCol, FOG);
    gl.clearColor(FOG[0], FOG[1], FOG[2], 1);

    // ---------- camera: follows the car at a fixed isometric-style angle ----------
    const YAW = Math.PI / 4, PITCH = (52 * Math.PI) / 180, FOVY = (45 * Math.PI) / 180;
    const cam = { x: car.x, z: car.y };
    let vw = 1, vh = 1;
    function resize() {
      const r = ctx.stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = Math.max(1, Math.round(r.width * dpr)); vh = Math.max(1, Math.round(r.height * dpr));
      cv.width = vw; cv.height = vh;
      mini.width = 84 * dpr; mini.height = 96 * dpr;
    }
    resize();
    ctx.on(window, 'resize', resize);

    // minimap projection
    const mxs = pts.map((p) => p.x), mzs = pts.map((p) => p.y);
    const mx0 = Math.min(...mxs) - ROAD_HW, mx1 = Math.max(...mxs) + ROAD_HW, mz0 = Math.min(...mzs) - ROAD_HW, mz1 = Math.max(...mzs) + ROAD_HW;
    function drawMini() {
      const m = mini.getContext('2d'); if (!m) return;
      const w = mini.width, h = mini.height, pad = 8 * (w / 84);
      const k = Math.min((w - pad * 2) / (mx1 - mx0), (h - pad * 2) / (mz1 - mz0));
      const ox = (w - (mx1 - mx0) * k) / 2, oz = (h - (mz1 - mz0) * k) / 2;
      const P = (x, z) => [ox + (x - mx0) * k, oz + (z - mz0) * k];
      m.clearRect(0, 0, w, h);
      m.lineJoin = 'round'; m.lineWidth = ROAD_HW * 2 * k; m.strokeStyle = '#5c606e';
      m.beginPath(); pts.forEach((p, i) => { const [a, b] = P(p.x, p.y); i ? m.lineTo(a, b) : m.moveTo(a, b); }); m.closePath(); m.stroke();
      const s0 = P(pts[0].x, pts[0].y); m.fillStyle = '#fff'; m.fillRect(s0[0] - 1.5 * (w / 84), s0[1] - 4 * (w / 84), 3 * (w / 84), 8 * (w / 84));
      const dot = (x, z, col, r) => { const [a, b] = P(x, z); m.fillStyle = col; m.beginPath(); m.arc(a, b, r * (w / 84), 0, Math.PI * 2); m.fill(); };
      if (gf) dot(gf[0], gf[1], '#ffffffaa', 3);
      dot(car.x, car.y, '#e5484d', 3.5);
    }

    let gf = null; // current ghost frame
    function render(dt) {
      // camera follow with a little look-ahead, smoothed
      const tx = car.x + car.vx * 0.22, tz = car.y + car.vy * 0.22;
      const kf = Math.min(1, dt * 5);
      cam.x += (tx - cam.x) * kf; cam.z += (tz - cam.z) * kf;
      const aspect = vw / vh;
      // keep roughly 115 units (~3 tiles) visible across, whatever the screen shape
      const hfov = 2 * Math.atan(Math.tan(FOVY / 2) * aspect);
      const D = clamp(115 / (2 * Math.tan(hfov / 2)), 90, 260);
      const eye = [cam.x + D * Math.cos(PITCH) * Math.sin(YAW), D * Math.sin(PITCH), cam.z + D * Math.cos(PITCH) * Math.cos(YAW)];

      gl.viewport(0, 0, vw, vh);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uProj, false, perspective(FOVY, aspect, 4, D * 4));
      gl.uniformMatrix4fv(U.uView, false, lookAt(eye, [cam.x, 0, cam.z]));
      gl.uniform3fv(U.uCam, eye);
      gl.uniform2fv(U.uFog, [D * 1.3, D * 2.6]);

      // opaque
      gl.depthMask(true);
      drawMesh(sceneMesh, IDENT);
      drawMesh(hitFlash > 0 ? carHit : carRed, model(car.x, car.y, car.a));
      // transparent
      gl.depthMask(false);
      if (skidsDirty) { buildSkids(); skidsDirty = false; }
      drawMesh(skidMesh, IDENT, 0.4);
      drawMesh(shadowMesh, model(car.x + 0.8, car.y + 0.6, car.a), 0.3);
      gf = null;
      if (ghost && ghost.frames) {
        gf = ghost.frames[Math.min(ghost.frames.length - 1, Math.floor(time * 30))] || null;
        if (gf) {
          drawMesh(shadowMesh, model(gf[0] + 0.8, gf[1] + 0.6, gf[2]), 0.15);
          drawMesh(carRed, model(gf[0], gf[1], gf[2]), 0.4, [1, 1, 1, 0.65]);
        }
      }
      gl.depthMask(true);

      // HUD
      const lap = Math.min(LAPS, Math.max(1, Math.floor(progress / N) + 1));
      hud.innerHTML = `<div style="font-size:20px;font-weight:800">${time.toFixed(2)}s</div>
        <div style="font-size:12px;color:var(--muted)">Lap ${lap}/${LAPS}${lap1 !== null ? ` · L1 ${lap1.toFixed(2)}` : ''}${ghost ? ` · PB ${ghost.time.toFixed(2)}` : ''}</div>`;
      drawMini();
    }

    function finish(dnf) {
      finished = true;
      const final = dnf ? DNF_AT : Number(time.toFixed(2));
      ctx.set(final);
      if (!dnf) {
        ctx.summary = `Lap 1: ${lap1.toFixed(2)}s · Lap 2: ${(time - lap1).toFixed(2)}s`;
        if (!ghost || final < ghost.time) {
          try { localStorage.setItem(GHOST_KEY, JSON.stringify({ time: final, frames: ghostRec })); } catch {}
        }
      } else ctx.summary = `Did not finish within ${DNF_AT}s`;
      ctx.end(dnf ? 'Did not finish' : 'Finished!');
    }

    // Test hook: lets a headless harness read the simulation state.
    if (ctx.debug) ctx.debug.state = () => ({ car, idx, progress, pts, N, time, MAX_SPEED, trackLen, HALF_W: ROAD_HW });

    let recAcc = 0;
    ctx.loop((dt) => {
      if (finished) return;
      // fixed sub-steps keep the handling identical at any frame rate
      const SUB = 1 / 240;
      let rem = dt;
      while (rem > 1e-6) {
        const h = Math.min(SUB, rem);
        step(h); time += h; rem -= h;
        recAcc += h;
        if (recAcc >= 1 / 30) { recAcc -= 1 / 30; ghostRec.push([Math.round(car.x * 10) / 10, Math.round(car.y * 10) / 10, Math.round(car.a * 100) / 100]); }
        if (progress >= N * LAPS) { render(dt); finish(false); return; }
        if (time >= DNF_AT) { render(dt); finish(true); return; }
      }
      hudTick -= dt;
      if (hudTick <= 0) { hudTick = 0.1; ctx.set(Number(time.toFixed(1))); }
      render(dt);
    });
  },
});
