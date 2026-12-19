/* ==========================================================
   Respiración guiada. El cielo (aurora, estrellas, niebla)
   respira contigo mientras dura el ejercicio.
   ========================================================== */
const Breath = (() => {
  const { $, $$, clamp, store } = U;

  // fases: [nombre, segundos, escala objetivo]
  const PATTERNS = {
    box: {
      phases: [['Inhala', 4, 1], ['Mantén', 4, 1], ['Exhala', 4, 0], ['Mantén', 4, 0]],
      desc: 'La usan pilotos y equipos de emergencia para calmarse bajo presión. Cuatro lados iguales, como una caja.',
    },
    478: {
      phases: [['Inhala por la nariz', 4, 1], ['Mantén', 7, 1], ['Exhala por la boca', 8, 0]],
      desc: 'Exhalar el doble de lo que inhalas activa la respuesta de calma del cuerpo. Buena para antes de dormir.',
    },
    coherence: {
      phases: [['Inhala', 5, 1], ['Exhala', 5, 0]],
      desc: 'Unas seis respiraciones por minuto, sin pausas. Ritmo suave y constante, como una ola.',
    },
    sigh: {
      phases: [['Inhala', 2.2, 0.8], ['Un poco más', 1, 1], ['Exhala despacio', 6.5, 0]],
      desc: 'Dos inhalaciones seguidas y una exhalación larga. Una de las formas más rápidas de bajar revoluciones.',
    },
  };

  let pattern = store.get('breathPattern', 'box');
  if (!PATTERNS[pattern]) pattern = 'box';
  let minutes = store.get('breathMin', 3);
  let running = false;
  let startAt = 0, raf = 0, lastPhase = -1, scale = 0.55;
  let onFinish = null;

  const orb = () => $('#breathOrb');
  const label = () => $('#breathLabel');
  const count = () => $('#breathCount');
  const ring = () => $('#breathRing');
  const CIRC = 2 * Math.PI * 104;

  function cycleLen() { return PATTERNS[pattern].phases.reduce((s, p) => s + p[1], 0); }

  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  function loop(now) {
    if (!running) return;
    const el = (now - startAt) / 1000;
    const total = minutes ? minutes * 60 : Infinity;
    if (el >= total) { finish(); return; }

    const ph = PATTERNS[pattern].phases;
    const L = cycleLen();
    let c = el % L, i = 0;
    while (c >= ph[i][1]) { c -= ph[i][1]; i++; }
    const [name, dur, target] = ph[i];
    const prevTarget = ph[(i - 1 + ph.length) % ph.length][2];
    const k = ease(clamp(c / dur, 0, 1));
    const lv = prevTarget + (target - prevTarget) * k; // 0..1
    scale = 0.55 + lv * 0.45;
    orb().style.transform = `scale(${scale})`;
    Sky.setBreath(lv);

    if (i !== lastPhase) {
      lastPhase = i;
      label().textContent = name;
      if ($('#breathChime').checked) Ambient.chime(target > prevTarget ? 'in' : target < prevTarget ? 'out' : 'hold');
    }
    count().textContent = Math.ceil(dur - c);
    if (minutes) ring().style.strokeDashoffset = CIRC * (1 - el / total);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    running = true;
    lastPhase = -1;
    startAt = performance.now() + 1200;
    label().textContent = 'Prepárate…';
    count().textContent = '';
    ring().style.strokeDashoffset = CIRC;
    $('#breathToggle').textContent = 'Parar';
    setTimeout(() => { if (running) raf = requestAnimationFrame(loop); }, 1200);
  }
  function stop(msg = 'Listo cuando quieras') {
    running = false;
    cancelAnimationFrame(raf);
    orb().style.transform = 'scale(0.55)';
    Sky.setBreath(0);
    label().textContent = msg;
    count().textContent = '';
    ring().style.strokeDashoffset = CIRC;
    $('#breathToggle').textContent = 'Empezar';
  }
  function finish() {
    if ($('#breathChime').checked) Ambient.chime('end');
    const sessions = store.get('breathSessions', 0) + 1;
    store.set('breathSessions', sessions);
    store.set('breathMinutes', store.get('breathMinutes', 0) + minutes);
    stop('Muy bien. ✦');
    count().textContent = '';
    U.toast(sessions === 1 ? 'Primera sesión completada. Vuelve cuando quieras.' : `Sesión nº ${sessions}. Tu cuerpo te lo agradece.`, 3800);
    onFinish && onFinish();
  }

  function renderDesc() { $('#patternDesc').textContent = PATTERNS[pattern].desc; }

  function init(opts = {}) {
    onFinish = opts.onFinish;
    $$('#breathPatterns .chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.pattern === pattern);
      b.addEventListener('click', () => {
        pattern = b.dataset.pattern;
        store.set('breathPattern', pattern);
        $$('#breathPatterns .chip').forEach((x) => x.classList.toggle('active', x === b));
        renderDesc();
        if (running) { stop(); start(); }
      });
    });
    $$('#breathDur .chip').forEach((b) => {
      b.classList.toggle('active', +b.dataset.min === minutes);
      b.addEventListener('click', () => {
        minutes = +b.dataset.min;
        store.set('breathMin', minutes);
        $$('#breathDur .chip').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    $('#breathToggle').addEventListener('click', () => (running ? stop() : start()));
    renderDesc();
  }

  return { init, start, stop, get running() { return running; } };
})();
