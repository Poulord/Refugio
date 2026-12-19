/* ==========================================================
   Cielo generativo: vía láctea, aurora, luna real de hoy,
   montañas con una cabaña, luciérnagas, estrellas fugaces
   y tus estrellas doradas (las cosas buenas del tarro).
   ========================================================== */
const Sky = (() => {
  const { rand, pick, clamp, lerp, seeded, hash } = U;
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, DPR = 1;
  let bgCanvas, milkyCanvas, moonCanvas;
  let stars = [], fireflies = [], shooting = [], sparks = [], smoke = [];
  let layers = [], trees = [], cabin = null;
  let own = []; // estrellas propias
  let breath = 0, breathTarget = 0, sound = 0;
  let mouse = { x: 0.5, y: 0.5 }, smooth = { x: 0.5, y: 0.5 };
  let hover = null, pinned = null, pinnedTimer = null;
  let nextAutoShoot = performance.now() + rand(4000, 9000);
  let callbacks = {};
  let moonPos = { x: 0, y: 0, r: 0 };
  let lastT = performance.now();
  let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Luna ---------------- */
  const moon = (() => {
    const SYN = 29.530588853;
    const ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
    const days = Date.now() / 86400000 - ref;
    const age = ((days % SYN) + SYN) % SYN;
    const p = age / SYN;
    const illum = (1 - Math.cos(2 * Math.PI * p)) / 2;
    let name;
    if (p < 0.0339 || p > 0.9661) name = 'Luna nueva';
    else if (p < 0.216) name = 'Luna creciente';
    else if (p < 0.284) name = 'Cuarto creciente';
    else if (p < 0.466) name = 'Gibosa creciente';
    else if (p < 0.534) name = 'Luna llena';
    else if (p < 0.716) name = 'Gibosa menguante';
    else if (p < 0.784) name = 'Cuarto menguante';
    else name = 'Luna menguante';
    const toFull = ((0.5 - p + 1) % 1) * SYN;
    const toNew = ((1 - p) % 1) * SYN;
    return { p, illum, name, age, toFull, toNew };
  })();

  /* ---------------- Calendario del cielo ---------------- */
  // Principales lluvias de meteoros (pico aproximado, mes 0‑11) y su ventana de actividad notable.
  const SHOWERS = [
    { name: 'Cuadrántidas', m: 0, d: 3, span: 2, rate: 'hasta 100/h en el pico' },
    { name: 'Líridas', m: 3, d: 22, span: 2, rate: 'unas 18/h' },
    { name: 'Eta Acuáridas', m: 4, d: 6, span: 3, rate: 'unas 40/h' },
    { name: 'Perseidas', m: 7, d: 12, span: 4, rate: 'hasta 100/h' },
    { name: 'Oriónidas', m: 9, d: 21, span: 3, rate: 'unas 20/h' },
    { name: 'Leónidas', m: 10, d: 17, span: 2, rate: 'unas 15/h' },
    { name: 'Gemínidas', m: 11, d: 14, span: 3, rate: 'hasta 150/h, la más intensa del año' },
    { name: 'Úrsidas', m: 11, d: 22, span: 1, rate: 'unas 10/h' },
  ];
  const shower = (() => {
    const now = new Date();
    for (const s of SHOWERS) {
      for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
        const peak = new Date(y, s.m, s.d, 3);
        const diff = (now - peak) / 86400000;
        if (Math.abs(diff) <= s.span + 0.5) return { ...s, peak, diff };
      }
    }
    return null;
  })();
  const today = new Date();
  const month = today.getMonth(), date = today.getDate();
  const festive = (month === 11) || (month === 0 && date <= 6);
  let snowOn = U.store.get('snow', month === 11 || month <= 1);
  let flakes = [];

  /* ---------------- Sprites ---------------- */
  function glowSprite(size, color, stops = [[0, 1], [0.25, 0.45], [1, 0]]) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, a] of stops) grd.addColorStop(o, color.replace('A', a));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const SPR = {
    white: glowSprite(32, 'rgba(255,255,255,A)'),
    blue: glowSprite(32, 'rgba(200,220,255,A)'),
    warm: glowSprite(32, 'rgba(255,230,200,A)'),
    gold: glowSprite(64, 'rgba(255,212,138,A)', [[0, 1], [0.15, 0.6], [0.4, 0.15], [1, 0]]),
    fly: glowSprite(32, 'rgba(255,240,150,A)', [[0, 1], [0.2, 0.5], [1, 0]]),
    window: glowSprite(64, 'rgba(255,190,100,A)', [[0, 0.9], [0.2, 0.35], [1, 0]]),
    smoke: glowSprite(32, 'rgba(170,175,210,A)', [[0, 0.35], [1, 0]]),
  };

  /* ---------------- Construcción ---------------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
  }

  function build() {
    buildBackground();
    buildMilkyWay();
    buildStars();
    buildMountains();
    buildMoon();
    buildFireflies();
    buildSnow();
    layoutOwn();
  }

  function buildSnow() {
    const n = Math.round(clamp((W * H) / 6000, 60, 320));
    flakes = [];
    for (let i = 0; i < n; i++) {
      const z = Math.random(); // profundidad: 0 lejos, 1 cerca
      flakes.push({
        x: Math.random() * W, y: Math.random() * H,
        z, r: 0.5 + z * 2.1,
        vy: 10 + z * 38, ph: rand(0, 10), sw: rand(0.3, 1.1),
      });
    }
  }

  function drawSnow(t, dt) {
    if (!snowOn) return;
    const wind = Math.sin(t * 0.07) * 12 + (smooth.x - 0.5) * 20;
    ctx.fillStyle = '#eef2ff';
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.x += (wind * (0.4 + f.z) + Math.sin(t * f.sw + f.ph) * 10 * f.z) * dt;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      if (f.x > W + 5) f.x = -5; else if (f.x < -5) f.x = W + 5;
      ctx.globalAlpha = 0.25 + f.z * 0.6;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function buildBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = W * DPR; bgCanvas.height = H * DPR;
    const g = bgCanvas.getContext('2d');
    g.scale(DPR, DPR);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#03050f');
    grd.addColorStop(0.35, '#0a1130');
    grd.addColorStop(0.62, '#1a1f4d');
    grd.addColorStop(0.78, '#2c2a5e');
    grd.addColorStop(1, '#151738');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // brillo de horizonte
    const hg = g.createRadialGradient(W * 0.35, H * 0.8, 0, W * 0.35, H * 0.8, Math.max(W, H) * 0.7);
    hg.addColorStop(0, 'rgba(150,110,200,0.22)');
    hg.addColorStop(0.5, 'rgba(90,70,160,0.06)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, W, H);
  }

  function gauss(r) { return (r() + r() + r() + r() - 2) / 2; }

  function buildMilkyWay() {
    const pad = 80;
    const w = W + pad * 2, h = H;
    milkyCanvas = document.createElement('canvas');
    milkyCanvas.width = w * DPR; milkyCanvas.height = h * DPR;
    const g = milkyCanvas.getContext('2d');
    g.scale(DPR, DPR);
    const r = seeded(42);
    const x0 = -w * 0.05, y0 = h * 0.78, x1 = w * 1.05, y1 = -h * 0.05;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    const width = Math.min(W, H) * 0.16;
    const at = (t, off) => [lerp(x0, x1, t) + nx * off, lerp(y0, y1, t) + ny * off];

    // nubes de color
    g.globalCompositeOperation = 'lighter';
    const tints = ['rgba(140,120,230,A)', 'rgba(110,150,240,A)', 'rgba(230,150,210,A)', 'rgba(255,220,190,A)'];
    for (let i = 0; i < 70; i++) {
      const t = r();
      const [x, y] = at(t, gauss(r) * width * 0.7);
      const rad = width * (0.4 + r() * 1.1);
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      const tint = tints[Math.floor(r() * tints.length)];
      grd.addColorStop(0, tint.replace('A', 0.035 + r() * 0.03));
      grd.addColorStop(1, tint.replace('A', 0));
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // polvo de estrellas
    const n = Math.round((W * H) / 220);
    for (let i = 0; i < n; i++) {
      const t = r();
      const [x, y] = at(t, gauss(r) * width);
      const a = 0.08 + r() * 0.35;
      g.fillStyle = `rgba(${r() < 0.3 ? '210,220,255' : '255,250,240'},${a})`;
      const s = r() < 0.92 ? 0.7 : 1.3;
      g.fillRect(x, y, s, s);
    }
    // carriles de polvo oscuro
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 46; i++) {
      const t = r();
      const [x, y] = at(t, gauss(r) * width * 0.25);
      const rad = width * (0.15 + r() * 0.35);
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(0,0,0,0.45)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.ellipse(x, y, rad * 1.8, rad * 0.6, Math.atan2(y1 - y0, x1 - x0), 0, Math.PI * 2);
      g.fill();
    }
    milkyCanvas.pad = pad;
  }

  function buildStars() {
    const n = Math.round((W * H) / 2300);
    stars = [];
    for (let i = 0; i < n; i++) {
      const big = Math.random() < 0.06;
      const c = Math.random();
      stars.push({
        x: Math.random(),
        y: Math.pow(Math.random(), 1.25) * 0.86,
        r: big ? rand(1.1, 2.1) : rand(0.35, 1.05),
        a: big ? rand(0.7, 1) : rand(0.25, 0.85),
        tw: rand(0.4, 2.8),
        ph: rand(0, Math.PI * 2),
        depth: rand(0.02, 0.12),
        spr: c < 0.7 ? SPR.white : c < 0.87 ? SPR.blue : SPR.warm,
        col: c < 0.7 ? '255,255,255' : c < 0.87 ? '205,222,255' : '255,232,205',
        big,
      });
    }
  }

  function ridge(r, base, amp, w) {
    const oct = [];
    for (let k = 1; k <= 7; k++) oct.push({ f: (0.9 + r() * 0.6) * k * 1.7 / w * Math.PI, ph: r() * 100, a: amp / Math.pow(k, 1.25) });
    return (x) => {
      // mezcla de ondas suaves (lomas) y ruido "ridged" (crestas afiladas)
      let smooth = 0, ridged = 0;
      oct.forEach((o, i) => {
        const s = Math.sin(x * o.f + o.ph);
        smooth += s * o.a;
        ridged += (1 - Math.abs(Math.sin(x * o.f * 0.7 + o.ph * 1.3))) * o.a * (i < 3 ? 1 : 0.6);
      });
      return base - (smooth * 0.45 + ridged * 0.9) + amp * 0.55;
    };
  }

  function buildMountains() {
    const margin = 90;
    const w = W + margin * 2;
    // en vertical (móvil) el dock tapa la parte de abajo: subimos las capas cercanas
    const portrait = H > W * 1.2;
    const lift = portrait ? Math.min(0.07, 110 / H) : 0;
    const ampK = portrait ? 0.6 : 1;
    const conf = [
      { base: 0.72 - lift * 0.5, amp: 0.11 * ampK, top: '#252a5c', bot: '#181c44', depth: 0.012, seed: 7 },
      { base: 0.8 - lift * 0.8, amp: 0.085 * ampK, top: '#161a40', bot: '#0f1230', depth: 0.03, seed: 21 },
      { base: 0.9 - lift, amp: 0.05 * ampK, top: '#0b0e26', bot: '#05071a', depth: 0.06, seed: 99 },
    ];
    layers = conf.map((c, idx) => {
      const r = seeded(c.seed);
      const f = ridge(r, H * c.base, H * c.amp, w);
      const step = 4;
      const pts = [];
      for (let x = 0; x <= w; x += step) pts.push(f(x));
      return { ...c, pts, step, margin, w, idx };
    });

    // cabaña en la capa delantera
    const front = layers[2];
    const cx = W < 700 ? W * 0.18 : W * 0.2;
    const i0 = Math.round((cx + front.margin) / front.step);
    const cy = front.pts[i0] + 2;
    // aplanar el terreno alrededor de la cabaña
    const rad = 22;
    for (let k = -rad; k <= rad; k++) {
      const i = i0 + k;
      if (i < 0 || i >= front.pts.length) continue;
      const t = Math.abs(k) / rad;
      const s = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
      front.pts[i] = lerp(front.pts[i], cy, clamp(s, 0, 1));
    }
    cabin = { x: cx, y: cy, s: clamp(W / 1400, 0.75, 1.2) };

    // pinos
    const r = seeded(1234);
    trees = [];
    for (let li = 1; li <= 2; li++) {
      const L = layers[li];
      const count = Math.round(W / (li === 2 ? 55 : 80));
      for (let i = 0; i < count; i++) {
        const x = r() * W;
        if (li === 2 && Math.abs(x - cx) < 70 * cabin.s) continue;
        const idx = Math.round((x + L.margin) / L.step);
        trees.push({ layer: li, x, y: L.pts[idx] + 3, h: (li === 2 ? 26 : 13) * (0.6 + r() * 0.8) * cabin.s });
      }
    }
  }

  function buildMoon() {
    const r = clamp(Math.min(W, H) * 0.045, 20, 46);
    moonPos = { x: W * (W < 700 ? 0.78 : 0.8), y: H * 0.2, r };
    const size = Math.ceil(r * 2 + 8);
    moonCanvas = document.createElement('canvas');
    moonCanvas.width = moonCanvas.height = size * DPR;
    const g = moonCanvas.getContext('2d');
    g.scale(DPR, DPR);
    const c = size / 2;

    // lado oscuro (luz cenicienta)
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(150,160,210,0.09)'; g.fill();

    // parte iluminada
    const p = moon.p;
    const k = Math.cos(2 * Math.PI * p);
    g.save();
    g.beginPath();
    if (p < 0.5) {
      g.arc(c, c, r, -Math.PI / 2, Math.PI / 2, false);
      g.ellipse(c, c, Math.abs(r * k), r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    } else {
      g.arc(c, c, r, Math.PI / 2, Math.PI * 1.5, false);
      g.ellipse(c, c, Math.abs(r * k), r, 0, -Math.PI / 2, Math.PI / 2, k > 0);
    }
    g.closePath();
    const grd = g.createRadialGradient(c - r * 0.3, c - r * 0.3, r * 0.1, c, c, r);
    grd.addColorStop(0, '#fffaf0');
    grd.addColorStop(0.7, '#efe6d2');
    grd.addColorStop(1, '#d8cdb6');
    g.fillStyle = grd;
    g.fill();
    g.clip();
    // mares y cráteres
    const rr = seeded(5);
    const maria = [[-0.25, -0.2, 0.32], [0.2, -0.32, 0.22], [0.1, 0.15, 0.28], [-0.35, 0.3, 0.18], [0.38, 0.1, 0.14]];
    for (const [mx, my, mr] of maria) {
      g.beginPath();
      g.arc(c + mx * r, c + my * r, mr * r, 0, Math.PI * 2);
      g.fillStyle = 'rgba(150,140,125,0.22)';
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * r * 0.85;
      g.beginPath();
      g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, r * (0.03 + rr() * 0.07), 0, Math.PI * 2);
      g.fillStyle = 'rgba(140,130,115,0.25)';
      g.fill();
    }
    g.restore();
    moonCanvas.size = size;
  }

  function buildFireflies() {
    const n = Math.round(clamp(W / 70, 10, 28));
    fireflies = [];
    for (let i = 0; i < n; i++) {
      fireflies.push({
        x: Math.random() * W,
        y: rand(H * 0.78, H * 0.98),
        a: rand(0, Math.PI * 2),
        v: rand(6, 16),
        f: rand(0.4, 1.1),
        ph: rand(0, 10),
        s: rand(0.7, 1.3),
      });
    }
  }

  /* ---------------- Estrellas propias ---------------- */
  function layoutOwn() {
    for (const s of own) placeOwn(s);
  }
  function placeOwn(s) {
    const r = seeded(hash(s.id));
    // evitar la luna y el centro del texto
    for (let tries = 0; tries < 30; tries++) {
      const x = 0.05 + r() * 0.9;
      const y = 0.08 + r() * 0.48;
      const px = x * W, py = y * H;
      const nearMoon = Math.hypot(px - moonPos.x, py - moonPos.y) < moonPos.r * 3;
      // en pantallas anchas, dejar libre la columna central (texto y paneles)
      const nearText = W > 900
        ? Math.abs(px - W / 2) < 310
        : Math.abs(px - W / 2) < W * 0.4 && py > H * 0.2 && py < H * 0.62;
      if (!nearMoon && !nearText) { s.x = x; s.y = y; break; }
      s.x = x; s.y = y;
    }
    s.rot = r() * Math.PI;
    s.tw = 0.5 + r();
  }

  function setOwnStars(list, newId) {
    const prev = new Map(own.map((s) => [s.id, s]));
    own = list.map((e) => {
      const s = prev.get(e.id) || { id: e.id };
      s.text = e.text; s.date = e.date;
      if (!prev.has(e.id)) {
        placeOwn(s);
        s.born = e.id === newId ? performance.now() : 0;
      }
      return s;
    });
  }

  /* ---------------- Eventos ---------------- */
  function shoot(x, y, fromClick) {
    const ang = fromClick ? rand(Math.PI * 0.62, Math.PI * 0.8) : rand(Math.PI * 0.6, Math.PI * 0.85);
    const sp = rand(700, 1100);
    shooting.push({
      x: x ?? rand(W * 0.3, W * 1.05),
      y: y ?? rand(-20, H * 0.35),
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 0,
      max: rand(0.8, 1.4),
      len: rand(120, 220),
      w: fromClick ? 2.2 : rand(1.1, 1.8),
    });
  }

  function burst(x, y, n = 16, col = '255,212,138') {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(20, 120);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(0.6, 1.4), col, r: rand(0.8, 2) });
    }
  }

  function ownAt(px, py) {
    let best = null, bd = 18;
    for (const s of own) {
      const sx = s.x * W + offX(0.05), sy = s.y * H + offY(0.05);
      const d = Math.hypot(px - sx, py - sy);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  function offX(depth) { return (smooth.x - 0.5) * -W * depth; }
  function offY(depth) { return (smooth.y - 0.5) * -H * depth * 0.5; }

  function onPointerMove(e) {
    mouse.x = e.clientX / W;
    mouse.y = e.clientY / H;
    const s = ownAt(e.clientX, e.clientY);
    if (s !== hover) {
      hover = s;
      showTip(s, e.clientX, e.clientY);
    } else if (s) moveTip(e.clientX, e.clientY);
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (mode === 'draw') { canvas.style.cursor = 'crosshair'; hoverConst = null; return; }
    hoverConst = constAt(e.clientX, e.clientY);
    canvas.style.cursor = s || hoverConst || nearMoon(e.clientX, e.clientY) ? 'pointer' : '';
  }

  function nearMoon(x, y) { return Math.hypot(x - moonPos.x - offX(0.02), y - moonPos.y - offY(0.02)) < moonPos.r * 1.3; }

  /* ---------------- Constelaciones propias ---------------- */
  let consts = [];          // [{id, name, pts:[{x,y}]}]
  let draft = null;         // puntos del dibujo en curso
  let mode = null;          // 'draw' | null
  let hoverConst = null;
  let pointer = { x: -1, y: -1 };
  const lit = new Map();    // "id:i" -> instante en que se iluminó (para la reproducción)
  const CP = 0.05;          // misma profundidad de paralaje que tus estrellas doradas

  const cx = (p) => p.x * W + offX(CP), cy = (p) => p.y * H + offY(CP);

  // Estrella visible más cercana a un punto de la pantalla (para "enganchar" el dibujo)
  function nearestStar(px, py, maxD = 28) {
    let best = null, bd = maxD;
    const ox = offX(1), oy = offY(1);
    for (const s of stars) {
      let x = s.x * W + ox * s.depth;
      const y = s.y * H + oy * s.depth;
      if (x < -5) x += W + 10; else if (x > W + 5) x -= W + 10;
      const d = Math.hypot(px - x, py - y) - (s.big ? 6 : 0);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    for (const s of own) {
      const x = s.x * W + offX(0.05), y = s.y * H + offY(0.05);
      const d = Math.hypot(px - x, py - y) - 8;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    const p = best || { x: px, y: py };
    return { x: (p.x - offX(CP)) / W, y: (p.y - offY(CP)) / H };
  }

  function constAt(px, py) {
    for (const c of consts) {
      for (const p of c.pts) if (Math.hypot(px - cx(p), py - cy(p)) < 14) return c;
    }
    return null;
  }

  function drawConstellations(t, now) {
    const label = (c, a) => {
      const xs = c.pts.map(cx), ys = c.pts.map(cy);
      const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
      const my = Math.max(...ys) + 22;
      ctx.globalAlpha = a;
      ctx.font = 'italic 13px "Palatino Linotype", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d9d0ff';
      ctx.fillText(c.name, mx, my);
    };
    ctx.save();
    ctx.lineCap = 'round';
    for (const c of consts) {
      const hov = c === hoverConst;
      // líneas
      for (let i = 1; i < c.pts.length; i++) {
        const k1 = lit.get(c.id + ':' + i);
        const glow = k1 ? Math.max(0, 1 - (now - k1) / 900) : 0;
        ctx.strokeStyle = `rgba(205,190,255,${0.2 + (hov ? 0.15 : 0) + glow * 0.6})`;
        ctx.lineWidth = 1 + glow * 1.5;
        ctx.beginPath();
        ctx.moveTo(cx(c.pts[i - 1]), cy(c.pts[i - 1]));
        ctx.lineTo(cx(c.pts[i]), cy(c.pts[i]));
        ctx.stroke();
      }
      // nodos
      c.pts.forEach((p, i) => {
        const k = lit.get(c.id + ':' + i);
        const glow = k ? Math.max(0, 1 - (now - k) / 1100) : 0;
        const sz = 10 + glow * 34 + (hov ? 4 : 0);
        ctx.globalAlpha = 0.55 + glow * 0.45;
        ctx.drawImage(SPR.blue, cx(p) - sz / 2, cy(p) - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f2eeff';
        ctx.beginPath(); ctx.arc(cx(p), cy(p), 1.3 + glow * 1.5, 0, Math.PI * 2); ctx.fill();
      });
      label(c, hov ? 0.9 : 0.38);
      ctx.globalAlpha = 1;
    }
    // dibujo en curso
    if (draft) {
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,225,170,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      draft.forEach((p, i) => (i ? ctx.lineTo(cx(p), cy(p)) : ctx.moveTo(cx(p), cy(p))));
      ctx.stroke();
      if (draft.length && pointer.x >= 0) {
        const last = draft[draft.length - 1];
        const snap = nearestStar(pointer.x, pointer.y);
        ctx.setLineDash([3, 6]);
        ctx.strokeStyle = 'rgba(255,225,170,0.35)';
        ctx.beginPath(); ctx.moveTo(cx(last), cy(last)); ctx.lineTo(cx(snap), cy(snap)); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (pointer.x >= 0) {
        // anillo sobre la estrella a la que se engancharía
        const snap = nearestStar(pointer.x, pointer.y);
        ctx.strokeStyle = 'rgba(255,225,170,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx(snap), cy(snap), 7 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
      }
      draft.forEach((p) => {
        ctx.drawImage(SPR.gold, cx(p) - 14, cy(p) - 14, 28, 28);
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath(); ctx.arc(cx(p), cy(p), 1.8, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  }

  function onClick(e) {
    if (document.body.classList.contains('only-sky')) { callbacks.onWake && callbacks.onWake(); return; }
    const x = e.clientX, y = e.clientY;
    if (mode === 'draw') { callbacks.onDrawClick && callbacks.onDrawClick(nearestStar(x, y), x, y); return; }
    const c = constAt(x, y);
    if (c) { callbacks.onConstClick && callbacks.onConstClick(c); return; }
    const s = ownAt(x, y);
    if (s) {
      pinned = s;
      showTip(s, x, y);
      burst(s.x * W + offX(0.05), s.y * H + offY(0.05), 10);
      clearTimeout(pinnedTimer);
      pinnedTimer = setTimeout(() => { pinned = null; if (!hover) showTip(null); }, 3500);
      return;
    }
    if (nearMoon(x, y)) { callbacks.onMoon && callbacks.onMoon(moon); burst(moonPos.x, moonPos.y, 24, '255,250,235'); return; }
    shoot(x + 40, y - 30, true);
    burst(x, y, 14);
    callbacks.onWish && callbacks.onWish(x, y);
  }

  const tip = document.getElementById('tooltip');
  function showTip(s, x, y) {
    if (!s) { if (!pinned) tip.hidden = true; return; }
    const d = new Date(s.date);
    tip.innerHTML = `${U.escapeHtml(s.text)}<small>✦ ${U.fmtDate(d)}</small>`;
    tip.hidden = false;
    moveTip(x, y);
  }
  function moveTip(x, y) {
    tip.style.left = clamp(x, 140, W - 140) + 'px';
    tip.style.top = Math.max(y, 90) + 'px';
  }

  /* ---------------- Dibujo ---------------- */
  // La aurora se pinta en un lienzo pequeño y se escala: así queda difuminada y cuesta poco.
  const AUR_SCALE = 0.2;
  const aurCanvas = document.createElement('canvas');
  const actx = aurCanvas.getContext('2d');
  function drawAurora(t) {
    const aw = Math.ceil(W * AUR_SCALE), ah = Math.ceil(H * AUR_SCALE);
    if (aurCanvas.width !== aw || aurCanvas.height !== ah) { aurCanvas.width = aw; aurCanvas.height = ah; }
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.clearRect(0, 0, aw, ah);
    actx.setTransform(AUR_SCALE, 0, 0, AUR_SCALE, 0, 0);
    paintAurora(actx, t);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(aurCanvas, 0, 0, W, H);
    ctx.restore();
  }
  function paintAurora(ctx, t) {
    const strength = 0.55 + breath * 0.9 + sound * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bands = [
      { base: 0.34, col: '110,242,200', col2: '120,160,255', sp: 0.12, ph: 0 },
      { base: 0.42, col: '150,120,255', col2: '110,242,200', sp: 0.09, ph: 2.1 },
    ];
    const ox = offX(0.02);
    for (const b of bands) {
      const base = H * b.base;
      const grd = ctx.createLinearGradient(0, base - H * 0.26, 0, base + H * 0.02);
      grd.addColorStop(0, `rgba(${b.col2},0)`);
      grd.addColorStop(0.45, `rgba(${b.col2},0.05)`);
      grd.addColorStop(0.85, `rgba(${b.col},0.16)`);
      grd.addColorStop(1, `rgba(${b.col},0)`);
      ctx.fillStyle = grd;
      const step = 10;
      for (let x = -20; x < W + 20; x += step) {
        const X = x + ox;
        const y0 = base
          + Math.sin(X * 0.0035 + t * b.sp + b.ph) * H * 0.045
          + Math.sin(X * 0.011 - t * b.sp * 1.7) * H * 0.012;
        const h = H * (0.1 + 0.07 * (0.5 + 0.5 * Math.sin(X * 0.006 + t * 0.21 + b.ph * 2)));
        const flick = 0.5 + 0.25 * Math.sin(X * 0.017 + t * 0.6 + Math.sin(X * 0.004 + t * 0.2) * 3)
                          + 0.25 * Math.sin(X * 0.031 - t * 0.45);
        const env = Math.pow(Math.sin(clamp((x + 20) / (W + 40), 0, 1) * Math.PI), 0.8);
        ctx.globalAlpha = clamp((0.25 + flick * 0.75) * env * strength * 0.55, 0, 1);
        ctx.fillRect(x, y0 - h, step + 1, h + H * 0.02);
      }
    }
    ctx.restore();
  }

  function drawStars(t) {
    const ox = offX(1), oy = offY(1);
    const boost = 1 + breath * 0.45;
    for (const s of stars) {
      let x = s.x * W + ox * s.depth, y = s.y * H + oy * s.depth;
      if (x < -5) x += W + 10; else if (x > W + 5) x -= W + 10;
      const tw = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * s.tw + s.ph);
      const a = clamp(s.a * tw * boost, 0, 1);
      if (s.big) {
        const sz = s.r * 9 * (0.85 + 0.15 * tw);
        ctx.globalAlpha = a;
        ctx.drawImage(s.spr, x - sz / 2, y - sz / 2, sz, sz);
        ctx.fillStyle = `rgba(${s.col},${a})`;
        ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = `rgb(${s.col})`;
        ctx.fillRect(x - s.r / 2, y - s.r / 2, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

  function drawOwn(t, now) {
    if (!own.length) return;
    const ox = offX(0.05), oy = offY(0.05);
    // constelación
    ctx.save();
    ctx.strokeStyle = 'rgba(255,212,138,0.13)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    let started = false;
    for (const s of own) {
      if (s.born && now - s.born < 1800) continue;
      const x = s.x * W + ox, y = s.y * H + oy;
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    for (const s of own) {
      let x = s.x * W + ox, y = s.y * H + oy, scale = 1;
      if (s.born) {
        const k = (now - s.born) / 1800;
        if (k < 1) {
          const e = easeOut(k);
          const sx = W / 2, sy = H - 70;
          const cx = lerp(sx, x, e), cy = lerp(sy, y, e) - Math.sin(e * Math.PI) * 60;
          if (Math.random() < 0.8) sparks.push({ x: cx, y: cy, vx: rand(-10, 10), vy: rand(-10, 10), life: 0, max: rand(0.4, 0.9), col: '255,212,138', r: rand(0.6, 1.6) });
          x = cx; y = cy; scale = 0.6 + e * 0.4;
        } else if (k < 1.05 && !s.flashed) {
          s.flashed = true; burst(x, y, 26);
        }
      }
      const tw = 0.75 + 0.25 * Math.sin(t * s.tw * 1.3 + s.rot * 5);
      const hov = s === hover || s === pinned;
      const sz = (hov ? 78 : 56) * tw * scale;
      ctx.drawImage(SPR.gold, x - sz / 2, y - sz / 2, sz, sz);
      // destello de cuatro puntas
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.3 + s.rot) * 0.15);
      ctx.fillStyle = `rgba(255,236,190,${0.85 * tw})`;
      const L = (hov ? 20 : 14) * tw * scale, Wd = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -L); ctx.lineTo(Wd, 0); ctx.lineTo(0, L); ctx.lineTo(-Wd, 0); ctx.closePath();
      ctx.moveTo(-L, 0); ctx.lineTo(0, Wd); ctx.lineTo(L, 0); ctx.lineTo(0, -Wd); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(0, 0, 2 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawMoon(t) {
    const x = moonPos.x + offX(0.02), y = moonPos.y + offY(0.02), r = moonPos.r;
    const glowR = r * (5 + moon.illum * 3);
    const grd = ctx.createRadialGradient(x, y, r * 0.8, x, y, glowR);
    grd.addColorStop(0, `rgba(255,245,220,${0.1 + moon.illum * 0.22 + breath * 0.05})`);
    grd.addColorStop(0.3, `rgba(200,190,255,${0.03 + moon.illum * 0.06})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
    const s = moonCanvas.size;
    ctx.drawImage(moonCanvas, x - s / 2, y - s / 2, s, s);
  }

  function drawMountains(t, now) {
    for (const L of layers) {
      const ox = offX(L.depth) - L.margin;
      ctx.beginPath();
      ctx.moveTo(ox, H);
      for (let i = 0; i < L.pts.length; i++) ctx.lineTo(ox + i * L.step, L.pts[i]);
      ctx.lineTo(ox + L.w, H);
      ctx.closePath();
      const top = H * (L.base - 0.12);
      const grd = ctx.createLinearGradient(0, top, 0, H);
      grd.addColorStop(0, L.top);
      grd.addColorStop(1, L.bot);
      ctx.fillStyle = grd;
      ctx.fill();

      // cumbres nevadas (en las capas lejanas)
      if (snowOn && L.idx < 2) {
        if (L.minY == null) L.minY = Math.min(...L.pts);
        ctx.save();
        ctx.clip();
        const sg = ctx.createLinearGradient(0, L.minY, 0, L.minY + H * (L.idx === 0 ? 0.075 : 0.04));
        sg.addColorStop(0, `rgba(215,222,255,${L.idx === 0 ? 0.32 : 0.16})`);
        sg.addColorStop(1, 'rgba(215,222,255,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, L.minY - 2, W, H * 0.1);
        ctx.restore();
      }
      // filo de luz de luna en las crestas
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < L.pts.length; i++) {
        const X = ox + i * L.step;
        if (i === 0) ctx.moveTo(X, L.pts[i]); else ctx.lineTo(X, L.pts[i]);
      }
      ctx.strokeStyle = `rgba(190,190,255,${[0.12, 0.08, 0.05][L.idx]})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // árboles de esta capa
      ctx.fillStyle = L.bot;
      for (const tr of trees) {
        if (tr.layer !== L.idx) continue;
        drawPine(tr.x + offX(L.depth), tr.y, tr.h);
      }

      if (L.idx === 2) drawCabin(t, offX(L.depth));

      // niebla entre capas
      if (L.idx < 2) {
        const fy = H * (L.base + 0.03);
        const drift = Math.sin(t * 0.05 + L.idx) * 30;
        const fg = ctx.createLinearGradient(0, fy - H * 0.06, 0, fy + H * 0.06);
        fg.addColorStop(0, 'rgba(140,140,220,0)');
        fg.addColorStop(0.5, `rgba(140,140,220,${0.07 + breath * 0.03})`);
        fg.addColorStop(1, 'rgba(140,140,220,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(drift - 40, fy - H * 0.06, W + 80, H * 0.12);
      }
    }
  }

  function drawPine(x, y, h) {
    const w = h * 0.42;
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + w * 0.55, y - h * 0.55);
    ctx.lineTo(x + w * 0.3, y - h * 0.55);
    ctx.lineTo(x + w * 0.8, y - h * 0.15);
    ctx.lineTo(x + w * 0.1, y - h * 0.15);
    ctx.lineTo(x + w * 0.1, y + 2);
    ctx.lineTo(x - w * 0.1, y + 2);
    ctx.lineTo(x - w * 0.1, y - h * 0.15);
    ctx.lineTo(x - w * 0.8, y - h * 0.15);
    ctx.lineTo(x - w * 0.3, y - h * 0.55);
    ctx.lineTo(x - w * 0.55, y - h * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  function drawCabin(t, ox) {
    if (!cabin) return;
    const s = cabin.s;
    const x = cabin.x + ox, y = cabin.y;
    const w = 38 * s, h = 22 * s;
    const col = '#05071a';
    // luz cálida derramada en el suelo
    const flick = 0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 3.1) + (Math.random() - 0.5) * 0.05;
    ctx.globalAlpha = 0.55 * flick;
    ctx.drawImage(SPR.window, x - 50 * s, y - h * 0.5 - 50 * s, 100 * s, 100 * s);
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    // cuerpo
    ctx.fillRect(x - w / 2, y - h, w, h + 3);
    // tejado
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 6 * s, y - h + 1);
    ctx.lineTo(x, y - h - 18 * s);
    ctx.lineTo(x + w / 2 + 6 * s, y - h + 1);
    ctx.closePath();
    ctx.fill();
    // chimenea
    const chx = x + w * 0.22, chy = y - h - 10 * s;
    ctx.fillRect(chx, chy - 8 * s, 6 * s, 14 * s);
    const eL = [x - w / 2 - 6 * s, y - h + 1], apex = [x, y - h - 18 * s], eR = [x + w / 2 + 6 * s, y - h + 1];
    // nieve en el tejado
    if (snowOn) {
      ctx.save();
      ctx.strokeStyle = 'rgba(225,232,255,0.85)';
      ctx.lineWidth = 2.6 * s;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(eL[0] + 1, eL[1] - 1); ctx.lineTo(apex[0], apex[1] + 0.5); ctx.lineTo(eR[0] - 1, eR[1] - 1); ctx.stroke();
      ctx.fillStyle = 'rgba(225,232,255,0.85)';
      ctx.fillRect(chx - 0.5 * s, chy - 9.5 * s, 7 * s, 2.2 * s);
      ctx.restore();
    }
    // luces navideñas
    if (festive) {
      const cols = ['255,90,90', '255,210,110', '120,230,150', '120,170,255', '255,140,220'];
      const N = 11;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1);
        const [ax, ay] = k < 0.5 ? eL : apex, [bx, by] = k < 0.5 ? apex : eR;
        const kk = k < 0.5 ? k * 2 : (k - 0.5) * 2;
        const lx = ax + (bx - ax) * kk, ly = ay + (by - ay) * kk + 2.5 * s;
        const on = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
        const c = cols[i % cols.length];
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 6 * s);
        g.addColorStop(0, `rgba(${c},${0.9 * on})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(lx - 6 * s, ly - 6 * s, 12 * s, 12 * s);
      }
      ctx.restore();
      ctx.fillStyle = col;
    }
    // ventanas
    ctx.fillStyle = `rgba(255,${Math.round(180 + 30 * flick)},110,${0.95 * flick})`;
    ctx.fillRect(x - w * 0.32, y - h * 0.68, 8 * s, 8 * s);
    ctx.fillRect(x + w * 0.1, y - h * 0.68, 8 * s, 8 * s);
    ctx.fillStyle = col;
    ctx.fillRect(x - w * 0.32 + 3.5 * s, y - h * 0.68, 1 * s, 8 * s);
    ctx.fillRect(x + w * 0.1 + 3.5 * s, y - h * 0.68, 1 * s, 8 * s);
    // humo
    // (el humo se guarda en coordenadas de la capa, sin paralaje)
    if (Math.random() < 0.18) smoke.push({ x: chx - ox + 3 * s, y: chy - 8 * s, life: 0, max: rand(5, 8), r: rand(4, 7) * s, vx: rand(4, 9), vy: rand(-12, -8) });
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      const k = p.life / p.max;
      ctx.globalAlpha = (1 - k) * 0.35 * Math.min(1, k * 6);
      const sz = p.r * (1 + k * 4) * 2;
      ctx.drawImage(SPR.smoke, p.x + ox - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function stepSmoke(dt) {
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.life += dt;
      p.x += p.vx * dt + Math.sin(p.life * 1.3) * 0.15;
      p.y += p.vy * dt;
      p.vx *= 0.995;
      if (p.life > p.max) smoke.splice(i, 1);
    }
  }

  function drawFireflies(t, dt) {
    if (snowOn) return; // en invierno las luciérnagas duermen
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of fireflies) {
      f.a += (Math.sin(t * 0.7 + f.ph) * 0.9 + (Math.random() - 0.5) * 0.8) * dt;
      f.x += Math.cos(f.a) * f.v * dt;
      f.y += Math.sin(f.a) * f.v * dt * 0.6;
      if (f.y < H * 0.72) f.a = Math.PI / 2;
      if (f.y > H) f.a = -Math.PI / 2;
      if (f.x < -20) f.x = W + 20;
      if (f.x > W + 20) f.x = -20;
      const blink = Math.pow(Math.max(0, Math.sin(t * f.f + f.ph)), 3);
      if (blink < 0.02) continue;
      const sz = 22 * f.s * (0.6 + blink * 0.6);
      ctx.globalAlpha = blink * 0.9;
      ctx.drawImage(SPR.fly, f.x + offX(0.07) - sz / 2, f.y - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  function drawShooting(dt) {
    for (let i = shooting.length - 1; i >= 0; i--) {
      const s = shooting[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const k = s.life / s.max;
      if (k >= 1) { shooting.splice(i, 1); continue; }
      const fade = Math.sin(k * Math.PI);
      const sp = Math.hypot(s.vx, s.vy);
      const tx = s.x - (s.vx / sp) * s.len, ty = s.y - (s.vy / sp) * s.len;
      const grd = ctx.createLinearGradient(s.x, s.y, tx, ty);
      grd.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`);
      grd.addColorStop(0.2, `rgba(200,210,255,${0.45 * fade})`);
      grd.addColorStop(1, 'rgba(160,140,255,0)');
      ctx.strokeStyle = grd;
      ctx.lineWidth = s.w;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalAlpha = fade;
      ctx.drawImage(SPR.white, s.x - 8, s.y - 8, 16, 16);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------------- Farolillos ---------------- */
  let lanterns = [];
  function lantern(text) {
    lanterns.push({
      text: (text || '').slice(0, 160),
      x: W * rand(0.38, 0.62), y: H * 0.86,
      vx: rand(-4, 4), vy: rand(-22, -16),
      ph: rand(0, 10), life: 0, max: rand(34, 42),
    });
  }
  function wrapText(text, maxW) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines.slice(0, 4);
  }
  function drawLanterns(t, dt) {
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const L = lanterns[i];
      L.life += dt;
      const k = L.life / L.max;
      if (k >= 1) { lanterns.splice(i, 1); continue; }
      // sube cada vez más despacio y se aleja
      L.y += L.vy * dt * (1 - k * 0.6);
      L.x += (L.vx + Math.sin(t * 0.4 + L.ph) * 6) * dt;
      const sc = lerp(1.25, 0.18, Math.pow(k, 0.7));
      const fade = Math.min(1, L.life / 1.2) * (1 - Math.pow(k, 3));
      const fl = 0.85 + 0.15 * Math.sin(t * 9 + L.ph) * Math.sin(t * 4.3);
      const x = L.x, y = L.y;
      // halo
      ctx.globalAlpha = fade * 0.75 * fl;
      const hs = 150 * sc;
      ctx.drawImage(SPR.window, x - hs / 2, y - hs / 2, hs, hs);
      // cuerpo de papel
      ctx.globalAlpha = fade;
      const w = 16 * sc, h = 22 * sc;
      const g = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
      g.addColorStop(0, `rgba(255,${Math.round(150 + 40 * fl)},80,0.95)`);
      g.addColorStop(1, `rgba(255,${Math.round(215 + 30 * fl)},150,1)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.6, y - h / 2);
      ctx.lineTo(x + w * 0.6, y - h / 2);
      ctx.quadraticCurveTo(x + w * 0.62, y, x + w * 0.45, y + h / 2);
      ctx.lineTo(x - w * 0.45, y + h / 2);
      ctx.quadraticCurveTo(x - w * 0.62, y, x - w * 0.6, y - h / 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,230,${0.7 * fl})`;
      ctx.beginPath(); ctx.ellipse(x, y + h * 0.42, w * 0.25, h * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      // el texto se queda un momento y se desvanece
      if (L.text && L.life < 7) {
        const ta = Math.min(1, L.life / 0.8) * (1 - Math.max(0, (L.life - 4) / 3));
        ctx.globalAlpha = ta * 0.9;
        ctx.font = 'italic 17px "Palatino Linotype", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe9c4';
        const lines = wrapText(L.text, Math.min(380, W * 0.8));
        lines.forEach((ln, j) => ctx.fillText(ln, x, y - h - 18 - (lines.length - 1 - j) * 22 - L.life * 4));
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawSparks(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt;
      if (p.life > p.max) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy = p.vy * 0.96 + 12 * dt;
      const k = 1 - p.life / p.max;
      ctx.fillStyle = `rgba(${p.col},${k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * k + 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;
    smooth.x += (mouse.x - smooth.x) * 0.03;
    smooth.y += (mouse.y - smooth.y) * 0.03;
    breath += (breathTarget - breath) * 0.06;
    // la aurora reacciona suavemente al sonido
    const lv = typeof Ambient !== 'undefined' ? Ambient.level() : 0;
    sound += (Math.min(1, lv * 6) - sound) * 0.04;

    ctx.drawImage(bgCanvas, 0, 0, W, H);
    const mp = milkyCanvas.pad;
    ctx.globalAlpha = 0.9 + breath * 0.1;
    ctx.drawImage(milkyCanvas, -mp + offX(0.015), offY(0.015), W + mp * 2, H);
    ctx.globalAlpha = 1;
    drawAurora(t);
    drawStars(t);
    drawMoon(t);
    drawOwn(t, now);
    drawConstellations(t, now);
    drawShooting(dt);
    stepSmoke(dt);
    drawMountains(t, now);
    drawFireflies(t, dt);
    drawLanterns(t, dt);
    drawSnow(t, dt);
    drawSparks(dt);

    if (!reduced && now > nextAutoShoot) {
      shoot();
      // durante una lluvia de meteoros real, muchas más estrellas fugaces
      nextAutoShoot = now + (shower ? rand(1800, 7000) : rand(7000, 22000));
    }
    requestAnimationFrame(frame);
  }

  function init(cb = {}) {
    callbacks = cb;
    resize();
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('pointerleave', () => { hover = null; showTip(null); });
    requestAnimationFrame((n) => { lastT = n; frame(n); });
  }

  return {
    init,
    moon,
    shower,
    festive,
    get snow() { return snowOn; },
    setSnow(v) { snowOn = !!v; U.store.set('snow', snowOn); },
    lantern,
    shoot,
    burst,
    setOwnStars,
    setBreath(v) { breathTarget = clamp(v, 0, 1); },
    get size() { return { W, H }; },
    setConstellations(list) { consts = list.map((c) => ({ ...c })); },
    setDraft(pts) { draft = pts ? pts.slice() : null; },
    setMode(m) { mode = m; if (!m) pointer.x = -1; },
    light(id, i) {
      lit.set(id + ':' + i, performance.now());
      const c = consts.find((x) => x.id === id);
      if (c && c.pts[i]) burst(cx(c.pts[i]), cy(c.pts[i]), 6, '210,200,255');
    },
  };
})();
