/* ==========================================================
   Constelaciones musicales: une estrellas del cielo para
   dibujar tu propia constelación. Cada estrella suena según
   su altura, así que cada constelación es también una melodía.
   ========================================================== */
const Constellations = (() => {
  const { $, store, escapeHtml, fmtDate, toast, pick, clamp } = U;

  // Re mayor pentatónica, de grave a agudo
  const SCALE = [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
  const MAX_PTS = 24;
  const NAMES = [
    'La Cabaña', 'El Farolillo', 'La Taza de Té', 'El Gato Dormido', 'La Ventana Encendida',
    'El Abrazo', 'La Bufanda', 'El Columpio', 'La Llave', 'El Pájaro Quieto',
    'La Manta', 'El Barco de Papel', 'La Escalera', 'El Faro', 'La Cometa', 'El Puente',
  ];

  let list = store.get('constellations', []);
  let draft = null;
  let playing = null;    // { id, timers }

  const noteFor = (p) => SCALE[Math.round(clamp(1 - p.y / 0.85, 0, 1) * (SCALE.length - 1))];
  const save = () => { store.set('constellations', list); Sky.setConstellations(list); };

  /* ---------------- Reproducción ---------------- */
  function play(c) {
    stop();
    const timers = [];
    // ritmo: notas más separadas cuando la estrella está más lejos de la anterior
    let t = 0;
    c.pts.forEach((p, i) => {
      if (i) {
        const q = c.pts[i - 1];
        const dist = Math.hypot(p.x - q.x, (p.y - q.y) * 0.6);
        t += clamp(0.22 + dist * 1.6, 0.25, 0.75);
      }
      Ambient.note(noteFor(p), t, 0.8);
      timers.push(setTimeout(() => Sky.light(c.id, i), t * 1000));
    });
    timers.push(setTimeout(() => { playing = null; renderList(); }, (t + 1.2) * 1000));
    playing = { id: c.id, timers };
    renderList();
  }
  function stop() {
    if (playing) playing.timers.forEach(clearTimeout);
    playing = null;
  }

  /* ---------------- Dibujo ---------------- */
  function startDrawing() {
    draft = [];
    App.show('home');
    document.body.classList.add('drawing');
    Sky.setMode('draw');
    Sky.setDraft(draft);
    $('#drawBar').hidden = false;
    $('#drawName').hidden = true;
    $('#drawTools').hidden = false;
    updateBar();
  }

  function addPoint(p) {
    if (!draft) return;
    if (draft.length >= MAX_PTS) { toast(`Máximo ${MAX_PTS} estrellas por constelación`); return; }
    const last = draft[draft.length - 1];
    if (last && Math.hypot((last.x - p.x) * window.innerWidth, (last.y - p.y) * window.innerHeight) < 6) return;
    draft.push(p);
    Sky.setDraft(draft);
    Ambient.note(noteFor(p), 0, 0.85);
    updateBar();
  }

  function undo() {
    if (!draft || !draft.length) return;
    draft.pop();
    Sky.setDraft(draft);
    updateBar();
  }

  function updateBar() {
    const n = draft ? draft.length : 0;
    $('#drawCount').textContent = n === 0 ? 'Toca estrellas para unirlas. Cada una suena según su altura.' :
      n === 1 ? '1 estrella. Sigue uniendo…' : `${n} estrellas`;
    $('#drawUndo').disabled = !n;
    $('#drawDone').disabled = n < 2;
  }

  function finish() {
    if (!draft || draft.length < 2) return;
    $('#drawTools').hidden = true;
    $('#drawName').hidden = false;
    const used = new Set(list.map((c) => c.name));
    const free = NAMES.filter((n) => !used.has(n));
    const inp = $('#drawNameInput');
    inp.value = '';
    inp.placeholder = pick(free.length ? free : NAMES);
    inp.focus();
    // la escuchamos mientras se le pone nombre
    play({ id: '__draft', pts: draft });
  }

  function saveDraft() {
    const name = ($('#drawNameInput').value.trim() || $('#drawNameInput').placeholder).slice(0, 40);
    const c = { id: 'c' + Date.now().toString(36), name, pts: draft.map((p) => ({ x: +p.x.toFixed(4), y: +p.y.toFixed(4) })), created: Date.now() };
    list.push(c);
    store.set('drawnOnce', true);
    end();
    save();
    setTimeout(() => play(c), 500);
    toast(`Nueva constelación: «${name}» ✦`, 3400);
  }

  function end() {
    draft = null;
    Sky.setDraft(null);
    Sky.setMode(null);
    document.body.classList.remove('drawing');
    $('#drawBar').hidden = true;
    renderList();
  }

  /* ---------------- Panel ---------------- */
  let delArm = null, delT = null;
  function renderList() {
    const box = $('#constList');
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<p class="muted const-empty">Aún no has dibujado ninguna. La primera puede ser de solo dos estrellas.</p>';
      return;
    }
    box.innerHTML = list.slice().reverse().map((c) => `
      <div class="const-item${playing && playing.id === c.id ? ' playing' : ''}">
        <svg viewBox="0 0 60 40" aria-hidden="true">${miniature(c)}</svg>
        <span class="const-name">${escapeHtml(c.name)}<small>${c.pts.length} estrellas · ${fmtDate(new Date(c.created))}</small></span>
        <button class="btn small" data-play="${c.id}">${playing && playing.id === c.id ? 'Sonando…' : '▶ Escuchar'}</button>
        <button class="const-del${delArm === c.id ? ' armed' : ''}" data-del="${c.id}" title="Borrar">${delArm === c.id ? '¿Borrar?' : '×'}</button>
      </div>`).join('');
  }

  // Dibujo en miniatura de la constelación (para la lista)
  function miniature(c) {
    const xs = c.pts.map((p) => p.x), ys = c.pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min(50 / Math.max(maxX - minX, 0.001), 30 / Math.max((maxY - minY) * (window.innerHeight / window.innerWidth), 0.001));
    const pts = c.pts.map((p) => [5 + (p.x - minX) * s + (50 - (maxX - minX) * s) / 2, 5 + (p.y - minY) * s * (window.innerHeight / window.innerWidth) + (30 - (maxY - minY) * s * (window.innerHeight / window.innerWidth)) / 2]);
    return `<polyline points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#b9a6ff" stroke-width="1" opacity=".7"/>` +
      pts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6" fill="#fff"/>`).join('');
  }

  function playAll() {
    if (!list.length) return;
    let delay = 0;
    list.forEach((c) => {
      setTimeout(() => play(c), delay * 1000);
      delay += c.pts.length * 0.45 + 1.4;
    });
  }

  function init() {
    Sky.setConstellations(list);
    $('#constNew').addEventListener('click', startDrawing);
    $('#constAll').addEventListener('click', playAll);
    $('#drawUndo').addEventListener('click', undo);
    $('#drawDone').addEventListener('click', finish);
    $('#drawCancel').addEventListener('click', () => { stop(); end(); });
    $('#drawSave').addEventListener('click', saveDraft);
    $('#drawNameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveDraft(); } });
    $('#constList').addEventListener('click', (e) => {
      const p = e.target.closest('[data-play]');
      if (p) { const c = list.find((x) => x.id === p.dataset.play); if (c) play(c); return; }
      const d = e.target.closest('[data-del]');
      if (d) {
        const id = d.dataset.del;
        if (delArm !== id) {
          delArm = id; clearTimeout(delT);
          delT = setTimeout(() => { delArm = null; renderList(); }, 3000);
          renderList();
          return;
        }
        list = list.filter((x) => x.id !== id);
        delArm = null;
        save();
        renderList();
      }
    });
    renderList();
  }

  return {
    init,
    renderList,
    addPoint,
    undo,
    finish,
    cancel() { stop(); end(); },
    play,
    get drawing() { return !!draft; },
    get naming() { return !!draft && !$('#drawName').hidden; },
  };
})();
