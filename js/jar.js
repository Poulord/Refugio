/* ==========================================================
   Tarro de cosas buenas + historial de ánimo + carta a mañana
   ========================================================== */
const Jar = (() => {
  const { $, $$, store, rand, pick, escapeHtml, fmtDate, fmtShort, dayKey } = U;

  let items = store.get('jar', []);
  let lights = [];
  let raf = 0;

  const IDEAS = [
    'Me levanté aunque costaba',
    'Comí algo rico',
    'Alguien me hizo reír',
    'Terminé algo pendiente',
    'Salí a tomar el aire',
    'Escuché una canción que me gusta',
    'Dije que no a algo que no quería',
    'Ayudé a alguien',
    'Aprendí algo nuevo',
    'Descansé sin culpa',
    'Hablé con alguien que quiero',
    'Hice la cama',
    'Bebí suficiente agua',
    'Me reí de una tontería',
    'Vi algo bonito por la calle',
  ];

  function save() { store.set('jar', items); }

  function add(text) {
    text = text.trim();
    if (!text) return null;
    const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, date: Date.now() };
    items.push(e);
    save();
    render();
    Sky.setOwnStars(items, e.id);
    return e;
  }
  function remove(id) {
    items = items.filter((x) => x.id !== id);
    save();
    render();
    Sky.setOwnStars(items);
  }

  /* ---------- Luces del tarro ---------- */
  function buildLights() {
    const n = Math.min(items.length, 60);
    while (lights.length < n) {
      lights.push({ x: rand(40, 120), y: rand(80, 180), vx: rand(-6, 6), vy: rand(-6, 6), ph: rand(0, 10), r: rand(3, 4.6) });
    }
    lights.length = n;
    const g = $('#jarLights');
    g.innerHTML = lights.map((l, i) => `
      <circle r="${(l.r * 3.2).toFixed(1)}" fill="url(#jl)" opacity=".5" data-i="${i}" class="halo"/>
      <circle r="${l.r.toFixed(1)}" fill="#fff3c4" data-i="${i}" class="core"/>`).join('');
    if (!$('#jl')) {
      const defs = $('.jar defs');
      defs.insertAdjacentHTML('beforeend', `
        <radialGradient id="jl"><stop offset="0" stop-color="#ffd48a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd48a" stop-opacity="0"/></radialGradient>`);
    }
  }
  function animateLights(now) {
    const t = now / 1000;
    const halos = $$('#jarLights .halo'), cores = $$('#jarLights .core');
    lights.forEach((l, i) => {
      l.vx += (Math.random() - 0.5) * 2; l.vy += (Math.random() - 0.5) * 2;
      l.vx *= 0.96; l.vy *= 0.96;
      l.x += l.vx * 0.05; l.y += l.vy * 0.05;
      if (l.x < 38) l.vx += 2; if (l.x > 122) l.vx -= 2;
      if (l.y < 70) l.vy += 2; if (l.y > 180) l.vy -= 2;
      const b = 0.55 + 0.45 * Math.sin(t * 1.4 + l.ph);
      if (halos[i]) { halos[i].setAttribute('cx', l.x.toFixed(1)); halos[i].setAttribute('cy', l.y.toFixed(1)); halos[i].setAttribute('opacity', (0.25 + b * 0.5).toFixed(2)); }
      if (cores[i]) { cores[i].setAttribute('cx', l.x.toFixed(1)); cores[i].setAttribute('cy', l.y.toFixed(1)); cores[i].setAttribute('opacity', (0.5 + b * 0.5).toFixed(2)); }
    });
    raf = requestAnimationFrame(animateLights);
  }
  function startAnim() { cancelAnimationFrame(raf); raf = requestAnimationFrame(animateLights); }
  function stopAnim() { cancelAnimationFrame(raf); }

  function shake() {
    const jar = $('.jar');
    jar.classList.remove('shake'); void jar.offsetWidth; jar.classList.add('shake');
    lights.forEach((l) => { l.vx += rand(-60, 60); l.vy += rand(-60, 60); });
    const pickEl = $('#jarPick');
    if (!items.length) {
      pickEl.hidden = false;
      pickEl.innerHTML = 'El tarro está vacío… de momento. Empieza con algo minúsculo: hasta «me he lavado los dientes» cuenta.';
      return;
    }
    setTimeout(() => {
      const e = pick(items);
      pickEl.hidden = false;
      pickEl.style.animation = 'none'; void pickEl.offsetWidth; pickEl.style.animation = '';
      pickEl.innerHTML = `«${escapeHtml(e.text)}»<small>${fmtDate(new Date(e.date))}</small>`;
    }, 500);
  }

  /* ---------- Render ---------- */
  function render() {
    const n = items.length;
    $('#jarCount').textContent = n === 0 ? 'Tarro vacío' : n === 1 ? '1 cosa buena' : `${n} cosas buenas`;
    const list = $('#jarList');
    if (!n) list.innerHTML = '<li class="empty muted">Aún nada. Todo empieza con una.</li>';
    else list.innerHTML = items.slice().reverse().map((e) => `
      <li><span>${escapeHtml(e.text)}</span><time>${fmtShort(new Date(e.date))}</time><button data-del="${e.id}" title="Quitar">×</button></li>`).join('');
    buildLights();
  }

  function renderIdeas() {
    const shown = IDEAS.slice().sort(() => Math.random() - 0.5).slice(0, 4);
    $('#jarIdeas').innerHTML = shown.map((s) => `<button type="button">${s}</button>`).join('');
  }

  /* ---------- Historial de ánimo ---------- */
  const MOOD_COL = { 1: '#6b74a8', 2: '#7f8fd6', 3: '#a99ae6', 4: '#f0c27b', 5: '#ffd86e' };
  function renderMood() {
    const hist = store.get('moods', {});
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push(d);
    }
    // pequeño resumen
    const bits = [];
    const bs = store.get('breathSessions', 0), bm = store.get('breathMinutes', 0);
    const gs = store.get('guideSessions', 0), ln = store.get('lanterns', 0);
    const logged = Object.keys(hist).length;
    if (items.length) bits.push(`${items.length} ${items.length === 1 ? 'estrella' : 'estrellas'}`);
    if (bs) bits.push(`${bs} ${bs === 1 ? 'sesión' : 'sesiones'} de respiración${bm ? ` (${bm} min)` : ''}`);
    if (gs) bits.push(`${gs} ${gs === 1 ? 'relajación' : 'relajaciones'}`);
    if (ln) bits.push(`${ln} ${ln === 1 ? 'farolillo soltado' : 'farolillos soltados'}`);
    if (logged) bits.push(`${logged} ${logged === 1 ? 'día registrado' : 'días registrados'}`);
    $('#stats').textContent = bits.length ? bits.join(' · ') : 'Aquí irá apareciendo lo que hagas en Refugio.';

    $('#moodHistory').innerHTML = days.map((d, idx) => {
      const m = hist[dayKey(d)];
      const h = m ? 18 + m * 11 : 6;
      const today = idx === 13;
      return `<div class="day${today ? ' today' : ''}" title="${fmtDate(d)}${m ? '' : ' · sin registro'}">
        <div class="bar" style="height:${h}px;${m ? `--c:${MOOD_COL[m]}` : ''}"></div>
        <small>${today ? 'hoy' : U.DIAS[d.getDay()][0].toUpperCase()}</small></div>`;
    }).join('');
  }

  /* ---------- Carta para mañana ---------- */
  function nextMorning() {
    const d = new Date();
    if (d.getHours() >= 7) d.setDate(d.getDate() + 1);
    d.setHours(7, 0, 0, 0);
    return d.getTime();
  }
  function renderPastLetters() {
    const past = store.get('letters', []);
    const wrap = $('#pastLetters');
    wrap.hidden = !past.length;
    if (!past.length) return;
    wrap.querySelector('summary').textContent = past.length === 1 ? 'Una carta anterior' : `${past.length} cartas anteriores`;
    $('#pastLettersList').innerHTML = past.slice().reverse().map((L) => `
      <article class="past-letter">
        <time>${fmtDate(new Date(L.written))}</time>
        ${escapeHtml(L.text).split(/\n+/).map((p) => `<p>${p}</p>`).join('')}
      </article>`).join('');
  }

  function renderLetter() {
    renderPastLetters();
    const box = $('#letterBox');
    const L = store.get('letter', null);
    if (L && !L.opened) {
      const when = new Date(L.unlockAt);
      if (Date.now() < L.unlockAt) {
        const sameDay = dayKey(when) === dayKey();
        const whenTxt = sameDay ? 'hoy a las 7:00' : `el ${fmtDate(when)} a las 7:00`;
        box.innerHTML = `<div class="sealed"><span class="seal">✉️</span><div>Carta sellada.<br><span class="muted">Se abrirá ${whenTxt}. Aquí te estará esperando.</span></div></div>`;
      } else {
        box.innerHTML = `<div class="sealed"><span class="seal">💌</span><div>Tienes una carta de tu yo de ayer.<br><button class="btn small primary" id="openLetter" style="margin-top:8px">Abrirla</button></div></div>`;
        $('#openLetter').onclick = () => App.openUserLetter();
      }
      return;
    }
    box.innerHTML = `
      <p class="muted" style="margin:0 0 10px">Escríbele algo a la persona que se despertará mañana. Se queda sellada hasta las 7:00.</p>
      <textarea class="letter-input" id="letterText" maxlength="1200" placeholder="Hola, yo de mañana…"></textarea>
      <div class="row" style="margin-top:10px"><span class="muted" id="letterHint"></span><button class="btn primary" id="sealLetter">Sellar hasta mañana</button></div>`;
    $('#sealLetter').onclick = () => {
      const text = $('#letterText').value.trim();
      if (text.length < 3) { $('#letterHint').textContent = 'Escribe al menos unas palabras.'; return; }
      store.set('letter', { text, written: Date.now(), unlockAt: nextMorning(), opened: false });
      U.toast('Carta sellada. Te espera mañana ✉️', 3200);
      Sky.burst(window.innerWidth / 2, window.innerHeight - 90, 30);
      renderLetter();
    };
  }

  function init() {
    render();
    renderIdeas();
    renderMood();
    renderLetter();
    Sky.setOwnStars(items);

    $('#jarForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('#jarInput');
      const entry = add(inp.value);
      if (!entry) { inp.focus(); return; }
      inp.value = '';
      renderIdeas();
      Ambient.playBell(81);
      const n = items.length;
      const msgs = { 1: 'Tu primera estrella ya brilla en el cielo ✦', 5: 'Cinco estrellas. Ya es una constelación ✦', 10: 'Diez cosas buenas. Mira hacia arriba ✦', 25: 'Veinticinco. Tu cielo está precioso ✦', 50: '¡Cincuenta estrellas! ✦' };
      U.toast(msgs[n] || 'Nueva estrella en tu cielo ✦', 3000);
    });
    $('#jarIdeas').addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      $('#jarInput').value = e.target.textContent;
      $('#jarInput').focus();
    });
    $('#jarList').addEventListener('click', (e) => {
      const id = e.target.dataset && e.target.dataset.del;
      if (id) remove(id);
    });
    $('#jarShake').addEventListener('click', shake);
  }

  return { init, renderMood, renderLetter, startAnim, stopAnim, get items() { return items; } };
})();
