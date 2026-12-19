/* ==========================================================
   Diario: entradas sin límite de longitud ni de número,
   guardado automático en IndexedDB (con localStorage de
   respaldo), búsqueda, modo pantalla completa y exportación.
   ========================================================== */
const Diary = (() => {
  const { $, $$, store, escapeHtml, fmtDate, dayKey, toast, pick, MESES } = U;

  /* ---------------- Almacenamiento ---------------- */
  const DBNAME = 'refugio', STORE = 'diary';
  let dbp = null, useLS = false;

  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open(DBNAME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  async function req(mode, fn) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  const backend = {
    async all() {
      if (!useLS) {
        try { return await req('readonly', (s) => s.getAll()); }
        catch { useLS = true; }
      }
      return store.get('diaryLS', []);
    },
    async put(e) {
      if (!useLS) {
        try { await req('readwrite', (s) => s.put(e)); return; }
        catch { useLS = true; }
      }
      const arr = store.get('diaryLS', []).filter((x) => x.id !== e.id);
      arr.push(e);
      store.set('diaryLS', arr);
    },
    async del(id) {
      if (!useLS) {
        try { await req('readwrite', (s) => s.delete(id)); return; }
        catch { useLS = true; }
      }
      store.set('diaryLS', store.get('diaryLS', []).filter((x) => x.id !== id));
    },
    async replaceAll(arr) {
      if (!useLS) {
        try {
          await req('readwrite', (s) => { s.clear(); arr.forEach((e) => s.put(e)); });
          return;
        } catch { useLS = true; }
      }
      store.set('diaryLS', arr);
    },
  };

  /* ---------------- Estado ---------------- */
  let entries = [];      // ordenadas de más nueva a más vieja
  let current = null;    // entrada abierta (puede ser un borrador aún no guardado)
  let saveTimer = null, dirty = false, query = '';

  const PROMPTS = [
    '¿Qué te ronda la cabeza ahora mismo?',
    'Cuenta cómo ha sido hoy, sin adornos.',
    'Algo que te ha hecho sentir bien hoy…',
    '¿Qué necesitarías ahora mismo?',
    'Si hoy fuera un tiempo atmosférico, ¿cuál sería?',
    'Escribe sin parar cinco minutos. Lo que salga.',
    'Una conversación que se te ha quedado dando vueltas…',
    '¿Qué le dirías a alguien que se sintiera como tú hoy?',
    'Tres cosas que has notado hoy: un sonido, un olor, un color.',
    'Algo que quieres soltar…',
    '¿Qué te gustaría que pasara mañana?',
    'Lo que no le has contado a nadie…',
    'Algo que hayas hecho hace poco y que te enorgullezca, aunque sea pequeño.',
    'Un recuerdo que te haya venido hoy sin avisar.',
    '¿Qué te está costando más últimamente? ¿Y qué te está ayudando?',
    'Describe el sitio donde estás ahora, como si fuera una foto.',
    '¿Qué harías si nadie fuera a juzgarte?',
    'Una persona a la que hoy darías las gracias, y por qué.',
  ];

  const words = (s) => (s.trim().match(/\S+/g) || []).length;
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmtNum = (n) => n.toLocaleString('es-ES');
  const timeOf = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sortEntries = () => entries.sort((a, b) => b.created - a.created);

  function newDraft() {
    return { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: Date.now(), updated: Date.now(), title: '', text: '', draft: true };
  }

  /* ---------------- Guardado ---------------- */
  function setStatus(t) { $('#diaryStatus').textContent = t; }

  async function saveNow() {
    clearTimeout(saveTimer);
    if (!current || !dirty) return;
    dirty = false;
    const isEmpty = !current.text.trim() && !current.title.trim();
    if (isEmpty) {
      if (!current.draft) { await backend.del(current.id); entries = entries.filter((e) => e.id !== current.id); current.draft = true; renderList(); }
      setStatus('');
      return;
    }
    current.updated = Date.now();
    const wasDraft = current.draft;
    delete current.draft;
    try {
      await backend.put({ id: current.id, created: current.created, updated: current.updated, title: current.title, text: current.text });
      if (wasDraft) { entries.push(current); sortEntries(); }
      setStatus('Guardado ✓');
      renderList();
    } catch {
      current.draft = wasDraft;
      dirty = true;
      setStatus('No se ha podido guardar');
    }
  }
  function scheduleSave() {
    dirty = true;
    setStatus('Escribiendo…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 700);
  }

  /* ---------------- Render ---------------- */
  const MOOD_COL = { 1: '#6b74a8', 2: '#7f8fd6', 3: '#a99ae6', 4: '#f0c27b', 5: '#ffd86e' };

  function excerpt(e) {
    const t = e.title.trim() || e.text.trim().split('\n').find((l) => l.trim()) || '';
    return t.length > 70 ? t.slice(0, 70) + '…' : t;
  }

  function renderList() {
    const list = $('#diaryList');
    const q = norm(query.trim());
    const shown = q ? entries.filter((e) => norm(e.title + ' ' + e.text).includes(q)) : entries;
    const moods = store.get('moods', {});
    if (!entries.length) {
      list.innerHTML = '<p class="muted diary-empty">Aquí aparecerán tus entradas. La primera página siempre cuesta un poco; luego sale sola.</p>';
    } else if (!shown.length) {
      list.innerHTML = '<p class="muted diary-empty">Nada coincide con esa búsqueda.</p>';
    } else {
      let lastMonth = '';
      list.innerHTML = shown.map((e) => {
        const d = new Date(e.created);
        const month = `${MESES[d.getMonth()]} ${d.getFullYear()}`;
        const head = month !== lastMonth ? `<h4>${month}</h4>` : '';
        lastMonth = month;
        const m = moods[dayKey(d)];
        return `${head}<button class="diary-item${current && current.id === e.id ? ' active' : ''}" data-id="${e.id}">
          <span class="di-day"><b>${d.getDate()}</b><small>${U.DIAS[d.getDay()].slice(0, 3)}</small></span>
          <span class="di-body"><span class="di-title">${escapeHtml(excerpt(e)) || '<i>Sin texto</i>'}</span>
          <small>${timeOf(d)} · ${fmtNum(words(e.text))} palabras${m ? ` <i class="di-mood" style="--c:${MOOD_COL[m]}"></i>` : ''}</small></span>
        </button>`;
      }).join('');
    }
    const total = entries.reduce((s, e) => s + words(e.text), 0);
    $('#diaryTotal').textContent = entries.length
      ? `${fmtNum(entries.length)} ${entries.length === 1 ? 'entrada' : 'entradas'} · ${fmtNum(total)} palabras`
      : '';
  }

  function renderEditor() {
    if (!current) return;
    const d = new Date(current.created);
    $('#diaryDate').textContent = `${fmtDate(d)} · ${timeOf(d)}`;
    $('#diaryTitle').value = current.title;
    $('#diaryText').value = current.text;
    $('#diaryText').placeholder = current.text ? '' : pick(PROMPTS) + '\n\nEscribe lo que quieras, todo lo que quieras. Se guarda solo.';
    updateCount();
    setStatus(current.draft ? 'Nueva entrada' : `Editada ${timeOf(new Date(current.updated))}`);
    $('#diaryDelete').textContent = 'Borrar';
    $('#diaryDelete').classList.remove('danger');
    renderList();
  }

  function updateCount() {
    const w = words(current ? current.text : '');
    const mins = Math.max(1, Math.round(w / 200));
    $('#diaryWords').textContent = w ? `${fmtNum(w)} ${w === 1 ? 'palabra' : 'palabras'} · ${mins} min de lectura` : '';
  }

  /* ---------------- Acciones ---------------- */
  async function openEntry(e) {
    await saveNow();
    current = e;
    renderEditor();
    $('.diary').classList.add('show-main');
  }

  async function openToday() {
    await saveNow();
    const today = dayKey();
    const e = entries.find((x) => dayKey(new Date(x.created)) === today);
    current = e || newDraft();
    renderEditor();
  }

  async function newEntry() {
    await saveNow();
    current = newDraft();
    renderEditor();
    $('.diary').classList.add('show-main');
    $('#diaryText').focus();
  }

  let delTimer = null;
  async function deleteCurrent() {
    const btn = $('#diaryDelete');
    if (!current) return;
    if (current.draft) { current.text = ''; current.title = ''; renderEditor(); return; }
    if (!btn.classList.contains('danger')) {
      btn.classList.add('danger');
      btn.textContent = '¿Seguro? Pulsa otra vez';
      clearTimeout(delTimer);
      delTimer = setTimeout(() => { btn.classList.remove('danger'); btn.textContent = 'Borrar'; }, 3500);
      return;
    }
    clearTimeout(delTimer);
    await backend.del(current.id);
    entries = entries.filter((e) => e.id !== current.id);
    toast('Entrada borrada');
    current = newDraft();
    renderEditor();
  }

  function insertPrompt() {
    const ta = $('#diaryText');
    const p = pick(PROMPTS);
    if (!ta.value.trim()) {
      ta.placeholder = p;
      ta.focus();
      return;
    }
    const pos = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, pos), after = ta.value.slice(pos);
    const sep = before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const ins = `${sep}— ${p}\n`;
    ta.value = before + ins + after;
    ta.selectionStart = ta.selectionEnd = pos + ins.length;
    ta.focus();
    current.text = ta.value;
    updateCount();
    scheduleSave();
  }

  function setFocus(on) {
    document.body.classList.toggle('diary-focus', on);
    $('#diaryFocus').textContent = on ? 'Salir de pantalla completa' : 'Pantalla completa';
    if (on) $('#diaryText').focus();
  }

  function exportText() {
    const sorted = entries.slice().sort((a, b) => a.created - b.created);
    const txt = `MI DIARIO · Refugio\nExportado el ${fmtDate(new Date())}\n\n` + sorted.map((e) => {
      const d = new Date(e.created);
      return `════════════════════════════════════════\n${fmtDate(d)} · ${timeOf(d)}${e.title.trim() ? `\n${e.title.trim()}` : ''}\n\n${e.text.trim()}\n`;
    }).join('\n');
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
      a.download = `diario-${dayKey()}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {}
    const done = (c) => toast(c ? 'Diario descargado y copiado al portapapeles' : 'Diario descargado', 3200);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => done(true), () => done(false));
    else done(false);
  }

  /* ---------------- Inicio ---------------- */
  async function load() {
    try { entries = (await backend.all()) || []; } catch { entries = []; }
    sortEntries();
  }

  async function init() {
    await load();
    $('#diaryText').addEventListener('input', (e) => { current.text = e.target.value; updateCount(); scheduleSave(); });
    $('#diaryTitle').addEventListener('input', (e) => { current.title = e.target.value; scheduleSave(); });
    $('#diaryTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#diaryText').focus(); } });
    $('#diaryText').addEventListener('blur', saveNow);
    $('#diaryNew').addEventListener('click', newEntry);
    $('#diaryDelete').addEventListener('click', deleteCurrent);
    $('#diaryPrompt').addEventListener('click', insertPrompt);
    $('#diaryFocus').addEventListener('click', () => setFocus(!document.body.classList.contains('diary-focus')));
    $('#diaryExport').addEventListener('click', exportText);
    $('#diaryBack').addEventListener('click', async () => { await saveNow(); $('.diary').classList.remove('show-main'); });
    $('#diarySearch').addEventListener('input', (e) => { query = e.target.value; renderList(); });
    $('#diaryList').addEventListener('click', (e) => {
      const b = e.target.closest('.diary-item');
      if (!b) return;
      const en = entries.find((x) => x.id === b.dataset.id);
      if (en) openEntry(en);
    });
    // Ctrl+S por costumbre: guarda al momento
    $('#panel-diary').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); dirty = true; saveNow(); }
    });
    window.addEventListener('beforeunload', () => { if (dirty) saveNow(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
    renderList();
  }

  return {
    init,
    async onOpen() { await openToday(); },
    async onClose() { await saveNow(); setFocus(false); },
    get focus() { return document.body.classList.contains('diary-focus'); },
    exitFocus() { setFocus(false); },
    async all() { await saveNow(); return backend.all(); },
    replaceAll: (arr) => backend.replaceAll(arr),
    get count() { return entries.length; },
  };
})();
