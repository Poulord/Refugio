/* ==========================================================
   Relajación guiada: recorrido corporal con texto que aparece
   y se desvanece, el cielo respirando despacio y, si se quiere,
   la voz del sistema leyendo en español.
   ========================================================== */
const Guide = (() => {
  const { $, store } = U;

  const SCRIPT = [
    [8, 'Busca una postura cómoda.'],
    [9, 'Si te apetece, cierra los ojos. O deja la mirada suave, sin fijarla en nada.'],
    [10, 'Respira hondo por la nariz… y suelta el aire despacio por la boca.'],
    [10, 'Otra vez. Llena el pecho… y vacíalo, sin prisa.'],
    [10, 'Ahora deja que la respiración vaya a su ritmo. No hace falta controlarla.'],
    [12, 'Lleva la atención a los pies. Nota su peso. Déjalos pesados.'],
    [13, 'Sube a las piernas. Las pantorrillas, las rodillas, los muslos. Que se aflojen.'],
    [13, 'La cadera y la parte baja de la espalda. Deja que la cama, el sofá o la silla te sostengan.'],
    [12, 'La tripa. Nota cómo sube y baja con cada respiración.'],
    [13, 'El pecho. Los hombros… déjalos caer un poco, lejos de las orejas.'],
    [12, 'Los brazos, hasta las manos. Abre un poco los dedos, y suéltalos.'],
    [13, 'El cuello. La mandíbula: separa un poco los dientes. Afloja la lengua.'],
    [13, 'La frente, el espacio entre las cejas, alrededor de los ojos. Todo suave.'],
    [14, 'Ahora todo el cuerpo a la vez, de los pies a la cabeza. Pesado, tranquilo, sostenido.'],
    [14, 'Si aparece algún pensamiento, no pasa nada. Míralo pasar como una nube, y vuelve a la respiración.'],
    [14, 'Imagina una cabaña pequeña en la montaña. Dentro hace calor. Fuera, todo está en calma.'],
    [12, 'Aquí no tienes que hacer nada. No tienes que demostrar nada. Solo estar.'],
    [20, 'Quédate un rato en este silencio.'],
    [10, 'Cuando quieras, mueve un poco los dedos de las manos y de los pies.'],
    [8, 'Respira hondo una vez más.'],
    [10, 'Si es de noche y toca dormir, quédate así. Si no, abre los ojos despacio. Buenas noches, o buenos días.'],
  ];
  const TOTAL = SCRIPT.reduce((s, [d]) => s + d, 0);

  let running = false, timers = [], startAt = 0, raf = 0, voice = null;

  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices();
    return vs.find((v) => v.lang === 'es-ES' && /natural|online/i.test(v.name))
      || vs.find((v) => v.lang === 'es-ES')
      || vs.find((v) => v.lang && v.lang.startsWith('es'))
      || null;
  }
  if ('speechSynthesis' in window) {
    speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); };
    voice = pickVoice();
  }

  function say(text) {
    if (!$('#guideVoice').checked || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/…/g, ', '));
    u.lang = 'es-ES';
    if (voice) u.voice = voice;
    u.rate = 0.82; u.pitch = 0.95; u.volume = 0.9;
    speechSynthesis.speak(u);
  }

  function showLine(text) {
    const el = $('#guideText');
    el.classList.add('out');
    setTimeout(() => {
      el.textContent = text;
      el.classList.remove('out');
      say(text);
    }, 900);
  }

  function animate(now) {
    if (!running) return;
    const el = (now - startAt) / 1000;
    // el cielo respira muy despacio (~10 s por ciclo)
    Sky.setBreath(0.5 - 0.5 * Math.cos((el / 10) * Math.PI * 2));
    $('#guideBar').style.width = Math.min(100, (el / TOTAL) * 100) + '%';
    raf = requestAnimationFrame(animate);
  }

  function start() {
    if (running) return;
    running = true;
    store.set('voiceOn', $('#guideVoice').checked);
    if (typeof Breath !== 'undefined' && Breath.running) Breath.stop();
    document.body.classList.add('guiding');
    $('#guide').hidden = false;
    $('#guideText').textContent = '';
    if (!Ambient.state().playing) {
      Ambient.setVolume('acordes', Math.max(Ambient.state().vols.acordes, 0.45));
      Ambient.play();
    }
    let t = 1.2;
    SCRIPT.forEach(([d, text]) => {
      timers.push(setTimeout(() => showLine(text), t * 1000));
      t += d;
    });
    timers.push(setTimeout(() => stop(true), (t + 2) * 1000));
    startAt = performance.now() + 1200;
    raf = requestAnimationFrame(animate);
  }

  function stop(finished) {
    running = false;
    timers.forEach(clearTimeout); timers = [];
    cancelAnimationFrame(raf);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    Sky.setBreath(0);
    $('#guideText').classList.add('out');
    setTimeout(() => {
      $('#guide').hidden = true;
      document.body.classList.remove('guiding');
      $('#guideText').classList.remove('out');
    }, 700);
    if (finished === true) {
      store.set('guideSessions', store.get('guideSessions', 0) + 1);
      U.toast('Que descanses ✦', 3000);
    }
  }

  function init() {
    $('#guideVoice').checked = store.get('voiceOn', false);
    if (!('speechSynthesis' in window)) $('#guideVoice').closest('label').hidden = true;
    $('#guideStart').addEventListener('click', start);
    $('#guideStop').addEventListener('click', () => stop(false));
  }

  return { init, start, stop, get running() { return running; } };
})();
