/* ==========================================================
   Refugio — pegamento: navegación, saludo, frases, ánimo,
   deseos, cartas y mezclador de sonido.
   ========================================================== */
const App = (() => {
  const { $, $$, pick, store, dayKey, fmtDate, toast, escapeHtml } = U;

  /* ---------- Frases ---------- */
  const PHRASES = [
    'No tienes que resolverlo todo esta noche.',
    'Los días grises también cuentan como días vividos.',
    'Descansar no es rendirse. Es recargar.',
    'Lo que sientes es real, y también es pasajero.',
    'Un paso pequeño sigue siendo un paso.',
    'Hoy basta con hacer lo justo.',
    'La luna también tiene fases, y sigue siendo la luna.',
    'La luz de esas estrellas lleva años viajando. Tú también puedes ir despacio.',
    'No hace falta brillar todos los días.',
    'Respirar despacio es decirle al cuerpo: aquí estamos a salvo.',
    'Está bien no estar bien durante un rato.',
    'A veces lo más productivo que puedes hacer es dormir.',
    'Eres bastante más que tu peor día.',
    'Las noches largas también terminan.',
    'Lo que hoy pesa, mañana puede pesar un poco menos.',
    'No compares tu capítulo tres con el capítulo veinte de nadie.',
    'Hay gente que se alegra de que existas, aunque no lo diga a menudo.',
    'Puedes empezar de nuevo tantas veces como haga falta.',
    'El cielo no tiene ninguna prisa y, aun así, siempre amanece.',
    'Ser amable contigo también es una habilidad. Se entrena.',
    'Tu valor no depende de lo que hayas producido hoy.',
    'Pedir ayuda es de valientes, no de débiles.',
    'Has sobrevivido a todos tus días difíciles hasta hoy. Todos.',
    'Una cosa a la vez. Solo una.',
    'Las montañas no se mueven y aun así impresionan. Quedarse quieto también vale.',
    'Mañana es una página en blanco. Puedes escribirla con letra pequeña.',
    'Si hoy solo has podido sobrevivir, hoy has ganado.',
    'Los bajones mienten bastante. No te creas todo lo que dicen.',
    'Mereces la misma paciencia que le darías a quien quieres.',
    'Una cabaña pequeña con la luz encendida también es un hogar.',
    'Apaga una pantalla. Enciende una luz cálida. Empieza por ahí.',
    'Cuidarte hoy es un regalo para quien serás mañana.',
  ];
  let phraseOrder = [], phraseIdx = 0;
  function nextPhrase() {
    if (!phraseOrder.length || phraseIdx >= phraseOrder.length) {
      phraseOrder = PHRASES.map((_, i) => i).sort(() => Math.random() - 0.5);
      phraseIdx = 0;
    }
    const el = $('#phrase');
    el.classList.add('fade');
    setTimeout(() => {
      el.textContent = PHRASES[phraseOrder[phraseIdx++]];
      el.classList.remove('fade');
    }, 500);
  }

  /* ---------- Saludo ---------- */
  function greet() {
    const d = new Date(), h = d.getHours();
    $('#greeting').textContent =
      h >= 6 && h < 13 ? 'Buenos días' :
      h >= 13 && h < 20 ? 'Buenas tardes' :
      h >= 2 && h < 6 ? 'Madrugada tranquila' : 'Buenas noches';
    $('#today').textContent = fmtDate(d);
    return store.get('visits', 0);
  }

  /* ---------- Ánimo ---------- */
  const GESTURES = [
    'Bebe un vaso de agua, despacio.',
    'Abre la ventana un minuto y respira aire de fuera.',
    'Estírate 30 segundos: brazos arriba, hombros abajo.',
    'Escríbele un mensaje corto a alguien que te cae bien.',
    'Apaga una pantalla durante diez minutos.',
    'Pon una canción que te guste y no hagas nada más mientras suena.',
    'Date una ducha caliente.',
    'Prepara algo caliente para beber.',
    'Ordena una sola cosa pequeña: la mesa, un cajón, la cama.',
    'Ponte ropa cómoda.',
    'Sal a caminar cinco minutos, aunque sea a la esquina.',
    'Come algo, aunque sea poco.',
    'Escribe en un papel lo que te ronda la cabeza y déjalo ahí hasta mañana.',
    'Mira por la ventana un rato. Sin móvil.',
  ];
  const ANSWERS = {
    1: [
      'Siento que la noche esté siendo así. No hace falta arreglar nada ahora mismo: solo pasar este rato con un poco más de calma.',
      'Si ese peso dura días o se hace demasiado grande, contarlo a alguien de confianza o a un profesional ayuda de verdad. En España, el 024 atiende 24 horas, gratis y sin juicios.',
    ],
    2: [
      'Los bajones son como el mal tiempo: se sienten eternos mientras duran, pero pasan. Vamos a por algo pequeño que le venga bien al cuerpo.',
    ],
    3: [
      'Regular también está bien. Es un buen momento para un gesto pequeño que incline la balanza un poco hacia arriba.',
    ],
    4: [
      '¡Me alegro! Guarda en el tarro lo que haya salido bien hoy: el yo de un día gris te lo agradecerá.',
    ],
    5: [
      '¡Qué bien! Apunta en el tarro qué ha hecho que hoy sea así, que se merece una estrella.',
    ],
  };

  function setMood(m) {
    const hist = store.get('moods', {});
    hist[dayKey()] = m;
    store.set('moods', hist);
    $$('.orb').forEach((o) => o.classList.toggle('sel', +o.dataset.mood === m));
    const box = $('#moodAnswer');
    const lines = ANSWERS[m];
    const g = pick(GESTURES);
    let actions = '';
    if (m <= 2) actions = `<button class="btn small primary" data-go="breath">Respirar 3 minutos</button><button class="btn small" data-go="sound">Poner sonido suave</button>`;
    else if (m === 3) actions = `<button class="btn small primary" data-go="breath">Respirar un poco</button><button class="btn small" data-go="jar">Abrir el tarro</button>`;
    else actions = `<button class="btn small primary" data-go="jar">Guardar algo en el tarro</button>`;
    box.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') +
      (m <= 3 ? `<div class="gesture">✦ <span>Un gesto pequeño: <b>${g}</b></span></div>` : '') +
      `<div class="actions">${actions}</div>`;
    box.hidden = false;
    Jar.renderMood();
    // pequeña celebración visual
    const r = $(`.orb[data-mood="${m}"]`).getBoundingClientRect();
    Sky.burst(r.left + r.width / 2, r.top + 17, m >= 4 ? 22 : 10, m >= 4 ? '255,212,138' : '185,166,255');
  }

  /* ---------- Navegación ---------- */
  let current = 'home';
  function show(name) {
    if (name !== 'home') document.body.classList.remove('watching');
    if (name === current) name = 'home';
    const prev = current;
    current = name;
    $$('.dock [data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
    if (prev !== 'home') {
      const p = $('#panel-' + prev);
      p.classList.add('closing');
      setTimeout(() => { p.hidden = true; p.classList.remove('closing'); }, 300);
      if (prev === 'jar') Jar.stopAnim();
      if (prev === 'diary') Diary.onClose();
    }
    $('#home').classList.toggle('away', name !== 'home');
    if (name !== 'home') {
      const p = $('#panel-' + name);
      setTimeout(() => { p.hidden = false; p.scrollTop = 0; }, prev !== 'home' ? 220 : 0);
      if (name === 'jar') { Jar.renderMood(); Jar.renderLetter(); Jar.startAnim(); }
      if (name === 'diary') Diary.onOpen().then(() => setTimeout(() => {
        if (window.innerWidth > 600) $('#diaryText').focus({ preventScroll: true });
      }, 350));
      if (name === 'const') Constellations.renderList();
    }
  }

  function setOnlySky(on) {
    document.body.classList.toggle('only-sky', on);
    if (on) toast('Toca o pulsa cualquier tecla para volver', 2200);
    // pantalla completa si se puede: el modo "Mirar" sirve de reloj de mesilla
    try {
      if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch {}
  }

  /* ---------- Deseos ---------- */
  const WISH = [
    'Deseo pedido. Las estrellas guardan secretos muy bien ✦',
    'Que se cumpla ✦',
    'Anotado en el cielo ✦',
    'Una estrella fugaz, solo para ti ✦',
    'Cierra los ojos un segundo… ya ✦',
  ];
  let wishCount = 0;
  function onWish() {
    wishCount++;
    Ambient.playBell();
    if (wishCount === 1 || Math.random() < 0.35) toast(pick(WISH));
    if (wishCount === 12) toast('Doce deseos. Se nota que hay ganas ✦', 3000);
  }
  function onMoon(m) {
    const d = Math.round(m.toFull);
    const pct = Math.round(m.illum * 100);
    let extra;
    if (m.name === 'Luna llena') extra = 'Esta noche está completa.';
    else if (d <= 1) extra = 'Mañana estará llena.';
    else if (m.p < 0.5) extra = `Faltan ${d} días para la luna llena.`;
    else extra = `Faltan ${Math.round(m.toNew)} días para la luna nueva.`;
    toast(`${m.name} · ${pct}% iluminada. ${extra}`, 4200);
  }

  /* ---------- Cartas ---------- */
  function openModal(html) {
    $('#letterBody').innerHTML = html;
    $('#modal').hidden = false;
    $('.letter').scrollTop = 0;
    $('#modalClose').focus({ preventScroll: true });
  }
  function closeModal() {
    $('#modal').hidden = true;
  }

  function welcomeLetter() {
    return `
      <div class="meta">Una carta para ti · ${fmtDate(new Date())}</div>
      <p>Hola:</p>
      <p>Esto es Refugio, un sitio tranquilo para las noches raras. No hace falta que hagas nada en concreto: puedes quedarte solo mirando el cielo.</p>
      <p>Arriba a la derecha está la luna de verdad de hoy, en su fase real. Si tocas el cielo, cae una estrella fugaz. En <em>Respirar</em> el cielo respira contigo. En <em>Sonido</em> la música se va inventando mientras suena, con lluvia, chimenea u olas si te apetece. En el <em>Tarro</em> puedes guardar cosas buenas, por pequeñas que sean, y cada una se convierte en una estrella dorada que se queda en tu cielo. En el <em>Diario</em> puedes escribir sin límites, y en <em>Constelar</em>, unir estrellas para dibujar constelaciones que suenan.</p>
      <p>Lo que escribas se guarda solo en este navegador: no hay cuentas y nadie más lo recibe. No va cifrado, así que tenlo en cuenta si compartes el dispositivo. En <em>Tarro → Tus datos</em> puedes guardar una copia.</p>
      <p>Esto no arregla nada grande, ya lo sé. Pero lo pequeño ayuda más de lo que parece: un vaso de agua, tres respiraciones lentas, apuntar una cosa que salió bien.</p>
      <p>Y si el bajón dura, o pesa demasiado, hablarlo con alguien es de lo más valiente que hay.</p>
      <p>Vuelve cuando quieras. La luz de la cabaña se queda encendida.</p>
      <p class="sign">— Refugio</p>`;
  }

  function openUserLetter() {
    const L = store.get('letter', null);
    if (!L) return;
    L.opened = true;
    L.openedAt = Date.now();
    store.set('letter', L);
    const archive = store.get('letters', []);
    archive.push(L);
    store.set('letters', archive);
    store.set('letter', null);
    openModal(`
      <div class="meta">Escrita el ${fmtDate(new Date(L.written))}</div>
      ${escapeHtml(L.text).split(/\n+/).map((p) => `<p>${p}</p>`).join('')}
      <p class="sign">— Tú, ayer</p>`);
    Jar.renderLetter();
  }

  /* ---------- Mezclador ---------- */
  const ICONS = {
    acordes: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    campanas: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    lluvia: '<path d="M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3"/><path d="M8 19v2M8 13v2M16 19v2M16 13v2M12 21v2M12 15v2"/>',
    fuego: '<path d="M12 22c4 0 7-2.7 7-7 0-5-5-8-5-13-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 10 0 4.3 3 7 7 7z"/>',
    olas: '<path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    grillos: '<path d="M12 3c-3 0-5 3-5 7s2 9 5 11c3-2 5-7 5-11s-2-7-5-7z"/><path d="M7 9L3 6M17 9l4-3M7 14l-4 2M17 14l4 2M10 3L8 1M14 3l2-2"/>',
  };
  function buildMixer() {
    const box = $('#mixer');
    box.innerHTML = `
      <button class="btn primary play-all" id="playAll">▶ Reproducir</button>
      ${Ambient.LAYERS.map((l) => `
        <label class="mix-row" data-id="${l.id}">
          <svg viewBox="0 0 24 24">${ICONS[l.id]}</svg>
          <span class="mix-name">${l.name}<small>${l.desc}</small></span>
          <input type="range" min="0" max="1" step="0.01" value="${Ambient.state().vols[l.id]}" aria-label="${l.name}" />
        </label>`).join('')}`;
    box.addEventListener('input', (e) => {
      const row = e.target.closest('.mix-row');
      if (!row) return;
      Ambient.setVolume(row.dataset.id, +e.target.value);
      if (!Ambient.state().playing && +e.target.value > 0) Ambient.play();
    });
    $('#playAll').addEventListener('click', () => Ambient.toggle());
    $$('#presets .chip').forEach((b) => b.addEventListener('click', () => {
      Ambient.preset(b.dataset.preset);
      $$('#presets .chip').forEach((x) => x.classList.toggle('active', x === b));
    }));
    $('#sleepTimer').addEventListener('change', (e) => Ambient.setSleep(+e.target.value));
    Ambient.on((s) => {
      $('#playAll').textContent = s.playing ? '❚❚ Pausar' : '▶ Reproducir';
      $('.dock [data-panel="sound"]').classList.toggle('playing', s.playing);
      $$('.mix-row').forEach((r) => {
        const inp = r.querySelector('input');
        if (document.activeElement !== inp) inp.value = s.vols[r.dataset.id];
        r.classList.toggle('on', s.vols[r.dataset.id] > 0);
        inp.style.setProperty('--v', (s.vols[r.dataset.id] * 100) + '%');
      });
      if (s.sleepLeft) {
        const m = Math.floor(s.sleepLeft / 60000), sec = Math.floor((s.sleepLeft % 60000) / 1000);
        $('#sleepLeft').textContent = `se apaga en ${m}:${String(sec).padStart(2, '0')}`;
      } else {
        $('#sleepLeft').textContent = '';
        if (!s.playing) $('#sleepTimer').value = '0';
      }
    });
    // pintar estado inicial
    Ambient.setVolume('acordes', Ambient.state().vols.acordes);
  }

  /* ---------- Inicio ---------- */
  function init() {
    Sky.init({
      onWish,
      onMoon,
      onWake: () => setOnlySky(false),
      onDrawClick: (p) => Constellations.addPoint(p),
      onConstClick: (c) => Constellations.play(c),
    });
    const m = Sky.moon;
    $('#moonName').textContent = m.name;
    $('#moonPct').textContent = Math.round(m.illum * 100) + '%';
    $('#moonInfo').addEventListener('click', () => onMoon(m));

    // Lluvia de meteoros real activa estos días
    const sh = Sky.shower;
    if (sh) {
      const note = $('#skyNote');
      const peakTxt = `${sh.peak.getDate()} de ${U.MESES[sh.peak.getMonth()]}`;
      note.textContent =
        sh.diff < -1 ? `Se acercan las ${sh.name} · pico el ${peakTxt}` :
        sh.diff <= 1 ? `Lluvia de estrellas: ${sh.name}, en su pico` :
        `Lluvia de estrellas: ${sh.name}, aún activas`;
      note.hidden = false;
      note.addEventListener('click', () => toast(`${sh.name}: ${sh.rate}. Pico el ${peakTxt}. Mejor de madrugada, lejos de luces.`, 5200));
    }

    // Reloj para el modo "Mirar"
    const tickClock = () => {
      const d = new Date();
      $('#clockTime').textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
      $('#clockDate').textContent = fmtDate(d);
    };
    tickClock();
    setInterval(tickClock, 1000);

    const visits = greet();
    store.set('visits', visits + 1);
    nextPhrase();
    $('#phrase').addEventListener('click', nextPhrase);
    setInterval(() => { if (current === 'home' && !document.hidden) nextPhrase(); }, 24000);
    setInterval(greet, 60000);

    $$('.orb').forEach((o) => o.addEventListener('click', () => setMood(+o.dataset.mood)));
    const todayMood = store.get('moods', {})[dayKey()];
    if (todayMood) $$('.orb').forEach((o) => o.classList.toggle('sel', +o.dataset.mood === todayMood));
    $('#moodAnswer').addEventListener('click', (e) => {
      const go = e.target.dataset.go;
      if (!go) return;
      show(go);
      if (go === 'sound' && !Ambient.state().playing) Ambient.preset('noche');
      if (go === 'breath') { setTimeout(() => Breath.start(), 500); }
    });

    $$('.dock [data-panel]').forEach((b) => b.addEventListener('click', () => show(b.dataset.panel)));
    $('.brand').addEventListener('click', () => openModal(welcomeLetter()));
    $('.brand').title = 'Releer la carta';
    $('[data-action="hide"]').addEventListener('click', () => setOnlySky(true));
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => show('home')));

    Breath.init();
    Jar.init();
    Guide.init();
    Diary.init();
    Constellations.init();
    buildMixer();

    // Soltar un farolillo
    const rt = $('#releaseText');
    rt.addEventListener('input', () => { $('#releaseCount').textContent = `${rt.value.length} / 160`; });
    $('#releaseForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = rt.value.trim();
      if (!text) { rt.focus(); return; }
      rt.value = '';
      $('#releaseCount').textContent = '0 / 160';
      show('home');
      // durante unos segundos, solo el cielo y el farolillo
      document.body.classList.add('watching');
      clearTimeout(window.__watchT);
      window.__watchT = setTimeout(() => document.body.classList.remove('watching'), 15000);
      setTimeout(() => {
        Sky.lantern(text);
        Ambient.playBell(74);
        store.set('lanterns', store.get('lanterns', 0) + 1);
      }, 450);
      setTimeout(() => toast('Esta noche ya no tienes que sostenerlo tú.', 3600), 6500);
    });
    rt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#releaseForm').requestSubmit(); }
    });

    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && document.body.classList.contains('only-sky')) setOnlySky(false);
    });

    // Copia de seguridad
    $('#exportBtn').addEventListener('click', async () => {
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith('refugio.')) data[k] = localStorage.getItem(k);
      }
      // el diario vive en IndexedDB: lo añadimos a la copia
      let diary = [];
      try { diary = await Diary.all(); } catch {}
      const text = JSON.stringify({ app: 'refugio', v: 2, saved: new Date().toISOString(), data, diary }, null, 2);
      // descarga + portapapeles (en algunos sitios las descargas están bloqueadas)
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = `refugio-copia-${dayKey()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch {}
      const done = (copied) => toast(copied ? 'Copia descargada y copiada al portapapeles ✦' : 'Copia descargada ✦', 3200);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
      else done(false);
    });

    // Restaurar: con confirmación dentro de la página (sin confirm())
    let pending = null;
    const restoreBox = $('#restoreConfirm');
    $('#importFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const json = JSON.parse(await file.text());
        if (json.app !== 'refugio' || !json.data) throw new Error('formato');
        pending = json;
        restoreBox.hidden = false;
      } catch {
        toast('Ese archivo no parece una copia de Refugio', 3200);
      }
    });
    $('#restoreYes').addEventListener('click', async () => {
      if (!pending) return;
      try {
        Object.keys(localStorage).filter((k) => k.startsWith('refugio.')).forEach((k) => localStorage.removeItem(k));
        for (const [k, v] of Object.entries(pending.data)) if (k.startsWith('refugio.')) localStorage.setItem(k, v);
        // copias antiguas no traen diario: en ese caso se conserva el actual
        if (Array.isArray(pending.diary)) await Diary.replaceAll(pending.diary);
        location.reload();
      } catch { toast('No he podido guardar en este navegador', 3200); }
    });
    $('#restoreNo').addEventListener('click', () => { pending = null; restoreBox.hidden = true; });

    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

    document.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('only-sky')) { setOnlySky(false); e.preventDefault(); return; }
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if (e.key === 'Escape') {
        if (Guide.running) Guide.stop(false);
        else if (Constellations.drawing) Constellations.cancel();
        else if (!$('#modal').hidden) closeModal();
        else if (Diary.focus) Diary.exitFocus();
        else show('home');
        return;
      }
      // modo dibujo de constelaciones
      if (Constellations.drawing && !Constellations.naming) {
        if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) { e.preventDefault(); Constellations.undo(); }
        else if (e.key === 'Enter') { e.preventDefault(); Constellations.finish(); }
        return;
      }
      if (typing || Guide.running) return;
      const k = e.key.toLowerCase();
      if (k === 'h') setOnlySky(true);
      else if (k === '1') show('home');
      else if (k === '2') show('diary');
      else if (k === '3') show('breath');
      else if (k === '4') show('jar');
      else if (k === '5') show('release');
      else if (k === '6') show('const');
      else if (k === '7') show('sound');
      else if (k === 'm') Ambient.toggle();
      else if (k === 'n') { Sky.setSnow(!Sky.snow); toast(Sky.snow ? 'Nieve ❄' : 'Cielo despejado ✦'); }
      else if (k === 's') { const { W, H } = Sky.size; Sky.shoot(Math.random() * W, Math.random() * H * 0.3); }
      else if (k === ' ' && current === 'breath') { e.preventDefault(); $('#breathToggle').click(); }
    });

    // ¿Carta de ayer lista? ¿Primera visita?
    const L = store.get('letter', null);
    setTimeout(() => {
      if (L && !L.opened && Date.now() >= L.unlockAt) {
        openModal(`<div class="meta">Buenos días</div><p>Ayer dejaste una carta sellada para hoy.</p><p>¿La abrimos?</p>`);
        $('#modalClose').textContent = 'Abrirla';
        $('#modalClose').onclick = () => { $('#modalClose').textContent = 'Gracias'; $('#modalClose').onclick = null; closeModal(); setTimeout(openUserLetter, 250); };
      } else if (!store.get('welcomed', false)) {
        store.set('welcomed', true);
        openModal(welcomeLetter());
      }
    }, 2200);
  }

  return { init, show, openUserLetter, openWelcome: () => openModal(welcomeLetter()) };
})();

App.init();
