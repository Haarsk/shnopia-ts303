/* =========================================================================
   NOTICE en 5 langues, dédicace, et « Yenkov would love to add » (demande par e-mail)
   ========================================================================= */
const Help = (() => {
  const MAIL = 'contact@ucinegrip.com'; /* v2.56 : adresse de contact UCineGrip */
  const SUBJECT = window.TS303_SKIN === 'yenkov' ? 'SHNOPIA TS303 Yenkov : I would love to add' : 'SHNOPIA TS303 : I would love to add';
  const LANGS = { fr: 'Français', en: 'English', es: 'Español', it: 'Italiano', de: 'Deutsch' };
  const UI = {
    fr: { language: 'Langue', notice: 'Notice', title: "Mode d'emploi", wish: 'Yenkov aimerait ajouter…', ph: "Écris ici ce que tu aimerais voir dans l'appli…", ask: 'Demander', close: 'Fermer',
      note: "Ton appli mail s'ouvre avec le message prêt : il reste à appuyer sur Envoyer.", empty: "Écris d'abord ton message.",
      dedic: 'Pour Yenkov. De Pantin à Marseille : que ça sonne fort.' },
    en: { language: 'Language', notice: 'Manual', title: 'User manual', wish: 'Yenkov would love to add…', ph: 'Write here what you would love to see in the app…', ask: 'Ask', close: 'Close',
      note: 'Your mail app opens with the message ready: just press Send.', empty: 'Write your message first.',
      dedic: 'For Yenkov. From Pantin to Marseille: play it loud.' },
    es: { language: 'Idioma', notice: 'Manual', title: 'Manual de uso', wish: 'A Yenkov le encantaría añadir…', ph: 'Escribe aquí lo que te gustaría ver en la app…', ask: 'Pedir', close: 'Cerrar',
      note: 'Se abre tu app de correo con el mensaje listo: solo falta pulsar Enviar.', empty: 'Escribe primero tu mensaje.',
      dedic: 'Para Yenkov. De Pantin a Marsella: que suene fuerte.' },
    it: { language: 'Lingua', notice: 'Manuale', title: "Istruzioni per l'uso", wish: 'Yenkov vorrebbe aggiungere…', ph: "Scrivi qui cosa ti piacerebbe vedere nell'app…", ask: 'Chiedi', close: 'Chiudi',
      note: "Si apre la tua app di posta con il messaggio pronto: basta premere Invia.", empty: 'Scrivi prima il tuo messaggio.',
      dedic: 'Per Yenkov. Da Pantin a Marsiglia: che suoni forte.' },
    de: { language: 'Sprache', notice: 'Anleitung', title: 'Bedienungsanleitung', wish: 'Yenkov hätte gern noch…', ph: 'Schreib hier, was du dir in der App wünschst…', ask: 'Anfragen', close: 'Schließen',
      note: 'Deine Mail-App öffnet sich mit der fertigen Nachricht: nur noch auf Senden drücken.', empty: 'Schreib zuerst deine Nachricht.',
      dedic: 'Für Yenkov. Von Pantin nach Marseille: dreh es laut auf.' }
  };
  /* Hors compte Yenkov : pas de dédicace, et la demande d'ajout porte un nom neutre */
  const YENKOV = window.TS303_SKIN === 'yenkov';
  if (!YENKOV) {
    const wish = { fr: "J'aimerais ajouter…", en: 'I would love to add…', es: 'Me encantaría añadir…', it: 'Vorrei aggiungere…', de: 'Ich hätte gern noch…' };
    Object.keys(UI).forEach((l) => { UI[l].wish = wish[l]; UI[l].dedic = ''; });
  }
  let app = { key: 'app', name: '', version: () => '', manual: {} };
  let dlg = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function lang() {
    let l = '';
    try { l = localStorage.getItem(app.key + '-lang') || ''; } catch (err) { /* sans importance */ }
    if (!LANGS[l]) l = (navigator.language || 'fr').slice(0, 2).toLowerCase();
    return LANGS[l] ? l : 'fr';
  }
  function setLang(l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem(app.key + '-lang', l); } catch (err) { /* sans importance */ }
    document.querySelectorAll('.hp-block').forEach((el) => { el.outerHTML = block(); });
  }
  const langOptions = () => Object.keys(LANGS).map((k) => `<option value="${k}"${k === lang() ? ' selected' : ''}>${LANGS[k]}</option>`).join('');

  /** Bloc à placer dans le menu Préférences */
  function block() {
    const t = UI[lang()];
    return `<div class="hp-block">
      <label class="hp-lang"><span>${t.language}</span><select data-hp-lang>${langOptions()}</select></label>
      <div class="hp-btns"><button type="button" class="hp-btn" data-hp-notice>${t.notice}</button>
      <button type="button" class="hp-btn hp-wish" data-hp-wish>${t.wish}</button></div></div>`;
  }

  function open(html) {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'hp-dlg';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-hp-close]')) dlg.close(); });
    }
    dlg.innerHTML = html;
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    dlg.scrollTop = 0;
  }
  function notice() {
    const l = lang();
    const t = UI[l];
    open(`<div class="hp-head"><h2>${esc(app.name)} · ${t.title}</h2><button type="button" class="hp-btn" data-hp-close>${t.close}</button></div>
      <div class="hp-tabs">${Object.keys(LANGS).map((k) => `<button type="button" class="hp-tab${k === l ? ' on' : ''}" data-hp-setlang="${k}">${LANGS[k]}</button>`).join('')}</div>
      ${t.dedic ? `<p class="hp-dedic">${esc(t.dedic)}</p>` : ''}
      <ol class="hp-list">${(app.manual[l] || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <button type="button" class="hp-btn hp-wish" data-hp-wish>${t.wish}</button>`);
  }
  function wish() {
    const t = UI[lang()];
    open(`<div class="hp-head"><h2>${t.wish}</h2><button type="button" class="hp-btn" data-hp-close>${t.close}</button></div>
      <textarea class="hp-text" rows="7" placeholder="${esc(t.ph)}" aria-label="${esc(t.wish)}"></textarea>
      <p class="hp-note" data-hp-msg>${esc(t.note)}</p>
      <button type="button" class="hp-btn hp-ask" data-hp-ask>${t.ask}</button>`);
    dlg.querySelector('.hp-text').focus();
  }
  /** « Demander » : ouvre l'appli mail avec le message prêt à envoyer */
  function ask() {
    const t = UI[lang()];
    const area = dlg.querySelector('.hp-text');
    const text = area.value.trim();
    if (!text) { dlg.querySelector('[data-hp-msg]').textContent = t.empty; area.focus(); return; }
    const body = `${text}\n\n— ${app.name} ${app.version()}`;
    const url = `mailto:${MAIL}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
    api.lastMail = url;
    const a = document.createElement('a');
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest ? e.target.closest('[data-hp-notice],[data-hp-wish],[data-hp-ask],[data-hp-setlang]') : null;
    if (!t) return;
    if (t.dataset.hpSetlang) { setLang(t.dataset.hpSetlang); notice(); }
    else if (t.dataset.hpNotice !== undefined) notice();
    else if (t.dataset.hpWish !== undefined) wish();
    else if (t.dataset.hpAsk !== undefined) ask();
  });
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.hpLang !== undefined) setLang(e.target.value); });

  const api = { init(cfg) { app = cfg; }, block, lang, lastMail: '' };
  return api;
})();

Help.init({ key: 'shnopia-ts303', name: 'SHNOPIA TS303', version: () => (typeof TS303_VERSION === 'string' ? 'v' + TS303_VERSION : ''), manual: {
  fr: [
    "PLAY lance la séquence, STOP l'arrête. LOOP éteint : elle s'arrête à la fin des mesures.",
    "Chaque pas a sa note, son octave, GATE (joué ou non), ACC (accent) et SLIDE (note liée). Touche un pas puis une touche du clavier pour écrire vite.",
    "Tourne les potards en glissant vers le haut ou le bas. Sur téléphone, le potard se déplie en grand curseur.",
    "MESURES fixe la longueur de la boucle, de 1 à 128. CLICK est le métronome.",
    "REC enregistre les mouvements de potards en remplaçant, OVERDUB ajoute par-dessus, DEL efface tout.",
    "ARP : le séquenceur garde son rythme et joue les notes tenues au clavier.",
    "MIDI branche un clavier (Chrome, Edge ou Firefox). CLAVIER montre ce que commande chaque bouton.",
    "WAV et MIDI exportent la boucle, par exemple pour Ableton. SAVE mémorise un preset. PRÉFS choisit la sortie audio."
  ],
  en: [
    "PLAY starts the sequence, STOP stops it. With LOOP off, it stops at the end of the bars.",
    "Each step has its note, octave, GATE (played or not), ACC (accent) and SLIDE (tied note). Tap a step, then a key, to write fast.",
    "Turn the knobs by dragging up or down. On a phone, the knob unfolds into a tall slider.",
    "MESURES sets the loop length, from 1 to 128 bars. CLICK is the metronome.",
    "REC records knob moves and replaces what was there, OVERDUB adds on top, DEL erases everything.",
    "ARP: the sequencer keeps its rhythm and plays the notes you hold on the keyboard.",
    "MIDI connects a keyboard (Chrome, Edge or Firefox). CLAVIER shows what each control does.",
    "WAV and MIDI export the loop, for Ableton for example. SAVE stores a preset. PRÉFS picks the audio output."
  ],
  es: [
    "PLAY inicia la secuencia, STOP la detiene. Con LOOP apagado, se detiene al final de los compases.",
    "Cada paso tiene su nota, su octava, GATE (suena o no), ACC (acento) y SLIDE (nota ligada). Toca un paso y luego una tecla para escribir rápido.",
    "Gira los potenciómetros deslizando hacia arriba o hacia abajo. En el móvil, el potenciómetro se despliega en un deslizador grande.",
    "MESURES fija la duración del bucle, de 1 a 128 compases. CLICK es el metrónomo.",
    "REC graba los movimientos de los potenciómetros sustituyendo lo anterior, OVERDUB añade encima, DEL lo borra todo.",
    "ARP: el secuenciador mantiene su ritmo y toca las notas que mantienes en el teclado.",
    "MIDI conecta un teclado (Chrome, Edge o Firefox). CLAVIER muestra qué controla cada botón.",
    "WAV y MIDI exportan el bucle, por ejemplo para Ableton. SAVE guarda un preset. PRÉFS elige la salida de audio."
  ],
  it: [
    "PLAY avvia la sequenza, STOP la ferma. Con LOOP spento, si ferma alla fine delle battute.",
    "Ogni passo ha la sua nota, la sua ottava, GATE (suona o no), ACC (accento) e SLIDE (nota legata). Tocca un passo e poi un tasto per scrivere in fretta.",
    "Gira le manopole trascinando in alto o in basso. Sul telefono, la manopola si apre in un grande cursore.",
    "MESURES imposta la lunghezza del loop, da 1 a 128 battute. CLICK è il metronomo.",
    "REC registra i movimenti delle manopole sostituendo quelli di prima, OVERDUB aggiunge sopra, DEL cancella tutto.",
    "ARP: il sequencer mantiene il suo ritmo e suona le note tenute sulla tastiera.",
    "MIDI collega una tastiera (Chrome, Edge o Firefox). CLAVIER mostra cosa comanda ogni controllo.",
    "WAV e MIDI esportano il loop, per esempio per Ableton. SAVE salva un preset. PRÉFS sceglie l'uscita audio."
  ],
  de: [
    "PLAY startet die Sequenz, STOP hält sie an. Ist LOOP aus, stoppt sie am Ende der Takte.",
    "Jeder Schritt hat Note, Oktave, GATE (klingt oder nicht), ACC (Akzent) und SLIDE (gebundene Note). Tippe einen Schritt an, dann eine Taste, um schnell zu schreiben.",
    "Drehe die Regler durch Ziehen nach oben oder unten. Auf dem Handy klappt der Regler zu einem großen Schieberegler auf.",
    "MESURES legt die Länge der Schleife fest, von 1 bis 128 Takten. CLICK ist das Metronom.",
    "REC nimmt Reglerbewegungen auf und ersetzt die alten, OVERDUB legt neue darüber, DEL löscht alles.",
    "ARP: Der Sequenzer behält seinen Rhythmus und spielt die auf der Tastatur gehaltenen Noten.",
    "MIDI verbindet ein Keyboard (Chrome, Edge oder Firefox). CLAVIER zeigt, was jeder Regler steuert.",
    "WAV und MIDI exportieren die Schleife, zum Beispiel für Ableton. SAVE speichert ein Preset. PRÉFS wählt den Audioausgang."
  ]
} });
