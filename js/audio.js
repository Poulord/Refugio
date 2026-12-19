/* ==========================================================
   Ambiente generativo con Web Audio: todo se sintetiza en
   tiempo real, nada se descarga y nunca suena igual dos veces.
   ========================================================== */
const Ambient = (() => {
  const { rand, pick, clamp, store } = U;

  const LAYERS = [
    { id: 'acordes', name: 'Acordes', desc: 'pads lentos en re mayor', def: 0.55 },
    { id: 'campanas', name: 'Campanitas', desc: 'notas sueltas con eco', def: 0.4 },
    { id: 'lluvia', name: 'Lluvia', desc: 'sobre el tejado', def: 0 },
    { id: 'fuego', name: 'Chimenea', desc: 'leña crepitando', def: 0 },
    { id: 'olas', name: 'Olas', desc: 'mar lejano', def: 0 },
    { id: 'grillos', name: 'Grillos', desc: 'noche de verano', def: 0.25 },
  ];
  const PRESETS = {
    noche: { acordes: 0.5, campanas: 0.35, lluvia: 0, fuego: 0, olas: 0, grillos: 0.35 },
    lluvia: { acordes: 0.3, campanas: 0.15, lluvia: 0.7, fuego: 0.55, olas: 0, grillos: 0 },
    mar: { acordes: 0.35, campanas: 0.25, lluvia: 0, fuego: 0, olas: 0.75, grillos: 0.1 },
    musica: { acordes: 0.7, campanas: 0.55, lluvia: 0, fuego: 0, olas: 0, grillos: 0 },
    silencio: { acordes: 0, campanas: 0, lluvia: 0, fuego: 0, olas: 0, grillos: 0 },
  };

  let ac = null, master, bus, reverb, revSend, delay, delaySend, analyser, levelBuf, comp, direct = null;
  // Nivel RMS de la salida (0..~1), útil para que el cielo reaccione al sonido
  function level() {
    if (!analyser || !playing) return 0;
    analyser.getFloatTimeDomainData(levelBuf);
    let s = 0;
    for (let i = 0; i < levelBuf.length; i++) s += levelBuf[i] * levelBuf[i];
    return Math.sqrt(s / levelBuf.length);
  }
  const gains = {};
  const vols = Object.assign(Object.fromEntries(LAYERS.map((l) => [l.id, l.def])), store.get('vols', {}));
  let playing = false;
  let sched = null;
  const next = { chord: 0, bell: 0, cricket: 0, crackle: 0, drip: 0 };
  let chordIdx = 0;
  let sleepEnd = 0, sleepTimer = null;
  const listeners = new Set();

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------------- Utilidades de audio ---------------- */
  function impulse(sec, decay) {
    const len = Math.floor(ac.sampleRate * sec);
    const b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  function noiseBuffer(type, sec = 6) {
    const len = Math.floor(ac.sampleRate * sec);
    const b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else if (type === 'brown') {
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        } else d[i] = w;
      }
      // fundido en los bordes para que el bucle no haga clic
      const f = Math.floor(ac.sampleRate * 0.05);
      for (let i = 0; i < f; i++) { d[i] *= i / f; d[len - 1 - i] *= i / f; }
    }
    return b;
  }
  function loopNoise(type) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(type, 7 + Math.random() * 3);
    src.loop = true;
    src.start(ac.currentTime + Math.random() * 0.1, Math.random() * 3);
    return src;
  }

  /* ---------------- Montaje ---------------- */
  function setup() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = 0;
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp).connect(ac.destination);
    analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    comp.connect(analyser);
    levelBuf = new Float32Array(analyser.fftSize);

    bus = ac.createGain();
    bus.connect(master);

    reverb = ac.createConvolver();
    reverb.buffer = impulse(4.5, 2.6);
    revSend = ac.createGain(); revSend.gain.value = 1;
    revSend.connect(reverb).connect(master);

    delay = ac.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ac.createGain(); fb.gain.value = 0.38;
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
    delay.connect(dlp).connect(fb).connect(delay);
    delaySend = ac.createGain(); delaySend.gain.value = 1;
    delaySend.connect(delay);
    dlp.connect(revSend);
    dlp.connect(bus);

    for (const l of LAYERS) {
      const g = ac.createGain();
      g.gain.value = curve(vols[l.id]);
      g.connect(bus);
      gains[l.id] = g;
    }
    // envíos a reverb
    sendTo(gains.acordes, revSend, 0.6);
    sendTo(gains.campanas, revSend, 0.9);
    sendTo(gains.grillos, revSend, 0.25);

    buildRain();
    buildWaves();
    buildFire();
  }
  function sendTo(src, dest, amt) { const g = ac.createGain(); g.gain.value = amt; src.connect(g).connect(dest); }
  const curve = (v) => v * v;

  function buildRain() {
    const src = loopNoise('pink');
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    const g = ac.createGain(); g.gain.value = 0.55;
    src.connect(hp).connect(lp).connect(g).connect(gains.lluvia);
    // capa grave del agua en el tejado
    const src2 = loopNoise('brown');
    const lp2 = ac.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 500;
    const g2 = ac.createGain(); g2.gain.value = 0.35;
    src2.connect(lp2).connect(g2).connect(gains.lluvia);
    // variación lenta de intensidad
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.05;
    const depth = ac.createGain(); depth.gain.value = 0.12;
    lfo.connect(depth).connect(g.gain); lfo.start();
  }

  function buildWaves() {
    const src = loopNoise('brown');
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.6;
    const amp = ac.createGain(); amp.gain.value = 0.9;
    src.connect(lp).connect(amp).connect(gains.olas);
    const src2 = loopNoise('pink');
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.4;
    const amp2 = ac.createGain(); amp2.gain.value = 0.12;
    src2.connect(bp).connect(amp2).connect(gains.olas);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.085;
    const d1 = ac.createGain(); d1.gain.value = 520;
    const d2 = ac.createGain(); d2.gain.value = 0.75;
    const d3 = ac.createGain(); d3.gain.value = 0.11;
    lfo.connect(d1).connect(lp.frequency);
    lfo.connect(d2).connect(amp.gain);
    lfo.connect(d3).connect(amp2.gain);
    lfo.start();
  }

  let fireNoise;
  function buildFire() {
    const src = loopNoise('brown');
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    const g = ac.createGain(); g.gain.value = 0.55;
    src.connect(lp).connect(g).connect(gains.fuego);
    fireNoise = noiseBuffer('white', 1);
  }

  /* ---------------- Generadores ---------------- */
  // Progresión: Dmaj9 – Bm7(add11) – Gmaj9 – A6sus – Em9 – Gmaj7
  const CHORDS = [
    [50, 57, 61, 64, 66],
    [47, 54, 57, 62, 64],
    [43, 50, 54, 57, 62],
    [45, 52, 54, 59, 62],
    [40, 47, 54, 59, 62],
    [43, 50, 57, 59, 66],
  ];
  function playChord(t) {
    const notes = CHORDS[chordIdx % CHORDS.length];
    chordIdx++;
    const dur = 13;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1400 + Math.random() * 600, t + 5);
    lp.frequency.linearRampToValueAtTime(600, t + dur);
    lp.connect(gains.acordes);
    notes.forEach((m, i) => {
      const f = mtof(m);
      const env = ac.createGain();
      const peak = (i === 0 ? 0.11 : 0.07) / (1 + i * 0.1);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + 3.5 + i * 0.25);
      env.gain.setValueAtTime(peak, t + dur - 5);
      env.gain.linearRampToValueAtTime(0, t + dur);
      const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (pan) { pan.pan.value = (i / (notes.length - 1) - 0.5) * 0.7; env.connect(pan).connect(lp); } else env.connect(lp);
      for (const [type, det, gain] of [['sine', 0, 1], ['triangle', 7, 0.35], ['triangle', -6, 0.35]]) {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = det + rand(-2, 2);
        const og = ac.createGain(); og.gain.value = gain;
        o.connect(og).connect(env);
        o.start(t); o.stop(t + dur + 0.1);
      }
    });
  }

  const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
  let lastBell = 74;
  // Salida propia para notas sueltas (constelaciones): suena aunque la música esté parada
  function directOut() {
    if (direct) return direct;
    direct = ac.createGain();
    direct.gain.value = 0.85;
    direct.connect(comp);
    const rv = ac.createConvolver();
    rv.buffer = reverb.buffer;
    const rg = ac.createGain(); rg.gain.value = 0.7;
    direct.connect(rv).connect(rg).connect(comp);
    return direct;
  }

  function playBell(t, vel = 1, midi, dest) {
    // movimiento melódico suave: preferir notas cercanas a la anterior
    let m = midi;
    if (m == null) {
      const near = PENTA.filter((n) => Math.abs(n - lastBell) <= 7 && n !== lastBell);
      m = pick(near.length ? near : PENTA);
      lastBell = m;
    }
    const f = mtof(m);
    const out = ac.createGain();
    out.gain.value = 0.32 * vel;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    const target = dest || gains.campanas;
    if (pan) { pan.pan.value = rand(-0.6, 0.6); out.connect(pan).connect(target); } else out.connect(target);
    if (!dest) { const dsend = ac.createGain(); dsend.gain.value = 0.35; out.connect(dsend).connect(delaySend); }
    for (const [ratio, amp, dec] of [[1, 1, 3.2], [2, 0.22, 1.6], [2.76, 0.12, 1.1], [5.4, 0.04, 0.5]]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * ratio;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + dec + 0.05);
    }
  }

  function cricketChirp(t, f, panv) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const am = ac.createOscillator(); am.type = 'square'; am.frequency.value = rand(28, 36);
    const amg = ac.createGain(); amg.gain.value = 0.5;
    const env = ac.createGain(); env.gain.value = 0;
    const pulses = 2 + Math.floor(Math.random() * 3);
    const pl = 0.045, gap = 0.035;
    for (let i = 0; i < pulses; i++) {
      const s = t + i * (pl + gap);
      env.gain.setValueAtTime(0, s);
      env.gain.linearRampToValueAtTime(0.08, s + 0.006);
      env.gain.setValueAtTime(0.08, s + pl - 0.01);
      env.gain.linearRampToValueAtTime(0, s + pl);
    }
    const ring = ac.createGain(); ring.gain.value = 0.5;
    am.connect(amg).connect(ring.gain);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    o.connect(ring).connect(env).connect(hp);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = panv; hp.connect(p).connect(gains.grillos); } else hp.connect(gains.grillos);
    const end = t + pulses * (pl + gap) + 0.05;
    o.start(t); am.start(t); o.stop(end); am.stop(end);
  }

  function crackle(t) {
    const src = ac.createBufferSource();
    src.buffer = fireNoise;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = rand(900, 5000); bp.Q.value = rand(0.7, 3);
    const g = ac.createGain();
    const len = rand(0.004, 0.03);
    const a = rand(0.15, Math.random() < 0.1 ? 1.4 : 0.6);
    g.gain.setValueAtTime(a, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(bp).connect(g).connect(gains.fuego);
    src.start(t, Math.random() * 0.9, len + 0.02);
  }

  function drip(t) {
    const o = ac.createOscillator(); o.type = 'sine';
    const f = rand(900, 1700);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.06);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(gains.lluvia);
    o.start(t); o.stop(t + 0.1);
  }

  function tick() {
    if (!ac) return;
    const now = ac.currentTime, ahead = now + 0.6;
    if (vols.acordes > 0) {
      if (next.chord < now) next.chord = now + 0.1;
      while (next.chord < ahead) { playChord(next.chord); next.chord += 9.5; }
    }
    if (vols.campanas > 0) {
      if (next.bell < now) next.bell = now + rand(0.5, 2);
      while (next.bell < ahead) {
        playBell(next.bell, rand(0.5, 1));
        // a veces una pequeña frase de 2‑3 notas
        if (Math.random() < 0.25) { playBell(next.bell + 0.32, rand(0.4, 0.7)); }
        next.bell += rand(1.6, 6.5);
      }
    }
    if (vols.grillos > 0) {
      if (next.cricket < now) next.cricket = now + 0.2;
      while (next.cricket < ahead) {
        cricketChirp(next.cricket, 4400, -0.5);
        if (Math.random() < 0.7) cricketChirp(next.cricket + rand(0.25, 0.5), 4950, 0.55);
        next.cricket += Math.random() < 0.15 ? rand(2.5, 5) : rand(0.7, 1.2);
      }
    }
    if (vols.fuego > 0) {
      if (next.crackle < now) next.crackle = now;
      while (next.crackle < ahead) {
        crackle(next.crackle);
        next.crackle += Math.random() < 0.2 ? rand(0.01, 0.05) : rand(0.06, 0.5);
      }
    }
    if (vols.lluvia > 0) {
      if (next.drip < now) next.drip = now;
      while (next.drip < ahead) { drip(next.drip); next.drip += rand(0.3, 2.2); }
    }
  }

  /* ---------------- API ---------------- */
  async function play() {
    if (!ac) setup();
    if (ac.state === 'suspended') await ac.resume();
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(0.9, ac.currentTime, 0.8);
    if (!sched) sched = setInterval(tick, 200);
    tick();
    playing = true;
    emit();
  }
  function pause() {
    if (!ac) return;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(0, ac.currentTime, 0.4);
    clearInterval(sched); sched = null;
    playing = false;
    setSleep(0);
    emit();
  }
  function toggle() { playing ? pause() : play(); }

  function setVolume(id, v) {
    vols[id] = clamp(v, 0, 1);
    store.set('vols', vols);
    if (ac) gains[id].gain.setTargetAtTime(curve(vols[id]), ac.currentTime, 0.25);
    emit();
  }
  function preset(name) {
    const p = PRESETS[name];
    if (!p) return;
    for (const id in p) setVolume(id, p[id]);
    if (name === 'silencio') pause(); else play();
  }

  // Sonido suave para la respiración (no depende de las capas)
  function chime(kind) {
    if (!ac) setup();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime + 0.02;
    const notes = { in: [69, 76], hold: [74], out: [66, 62], end: [62, 66, 69, 74] }[kind] || [69];
    notes.forEach((m, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m);
      const g = ac.createGain();
      const s = t + i * (kind === 'end' ? 0.22 : 0.12);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.06, s + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 2.4);
      o.connect(g);
      g.connect(master.gain.value < 0.05 ? ac.destination : bus);
      const r = ac.createGain(); r.gain.value = 0.5; g.connect(r).connect(revSend);
      o.start(s); o.stop(s + 2.5);
    });
  }

  function setSleep(min) {
    clearInterval(sleepTimer);
    sleepEnd = min ? Date.now() + min * 60000 : 0;
    if (min) {
      if (!playing) play();
      sleepTimer = setInterval(() => {
        const left = sleepEnd - Date.now();
        if (left <= 0) {
          clearInterval(sleepTimer); sleepEnd = 0;
          // fundido largo y suave
          if (ac) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, 12); }
          setTimeout(() => { pause(); }, 45000);
        }
        emit();
      }, 1000);
    }
    emit();
  }

  function on(fn) { listeners.add(fn); }
  function emit() { listeners.forEach((fn) => fn(state())); }
  function state() { return { playing, vols: { ...vols }, sleepLeft: sleepEnd ? Math.max(0, sleepEnd - Date.now()) : 0 }; }

  return { LAYERS, level, play, pause, toggle, setVolume, preset, chime, setSleep, on, state, playBell: (m) => { if (ac && playing) playBell(ac.currentTime + 0.01, 0.9, m); },
    // Nota suelta que siempre suena (crea el audio si hace falta). delay en segundos.
    note(m, delay = 0, vel = 0.9) {
      try {
        if (!ac) setup();
        if (ac.state === 'suspended') ac.resume();
        playBell(ac.currentTime + 0.02 + delay, vel, m, directOut());
      } catch {}
    },
  };
})();
