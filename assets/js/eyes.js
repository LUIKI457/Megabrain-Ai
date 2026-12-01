(() => {
  'use strict';
  const eyes = document.querySelector('#eyes-pair');
  if (!eyes) return;

  const screen = document.querySelector('#eyes-screen');
  const menuButton = document.querySelector('#eyes-menu-trigger');
  const dock = document.querySelector('#eyes-dock');
  const codeBox = document.querySelector('#sync-code-box');
  const codeText = document.querySelector('#sync-code');
  const status = document.querySelector('#sync-status');
  const qrBox = document.querySelector('#sync-qr');
  const qrImage = document.querySelector('#sync-qr-image');
  const qrButton = document.querySelector('#show-pair-qr');
  const shareButton = document.querySelector('#share-pair-link');
  const moods = ['neutral', 'curious', 'happy', 'sleepy', 'surprised', 'sad'];
  const moodColors = {
    neutral: '#50eadf',
    curious: '#b18cff',
    happy: '#ff78bd',
    sleepy: '#ffc86b',
    surprised: '#ff9b60',
    sad: '#78aaff'
  };
  const appearanceKey = 'pocketpal-appearance-v1';
  const moodKey = 'pocketpal-mood-v1';
  let appearance = loadAppearance();
  let currentMood = loadMood();
  let socket;
  let currentCode = '';
  let session = 0;
  let reconnectAttempt = 0;
  let reconnectTimer;
  let blinkTimer;
  let gazeTimer;
  let glanceTimer;
  let emotionTimer;
  let reactionTimers = [];
  let speechUnlocked = false;
  let pendingSpeech = '';

  function validColor(color) { return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color); }
  function loadAppearance() {
    const defaults = { autoColor: true, color: '#50eadf', motion: 'expressive' };
    try {
      const saved = JSON.parse(localStorage.getItem(appearanceKey) || 'null');
      if (!saved || typeof saved !== 'object') return defaults;
      return {
        autoColor: typeof saved.autoColor === 'boolean' ? saved.autoColor : defaults.autoColor,
        color: validColor(saved.color) ? saved.color : defaults.color,
        motion: ['expressive', 'soft', 'minimal'].includes(saved.motion) ? saved.motion : defaults.motion
      };
    } catch { return defaults; }
  }
  function loadMood() {
    try {
      const saved = localStorage.getItem(moodKey);
      return moods.includes(saved) ? saved : 'neutral';
    } catch { return 'neutral'; }
  }
  function storeAppearance() {
    try { localStorage.setItem(appearanceKey, JSON.stringify(appearance)); } catch {}
  }
  function storeMood() {
    try { localStorage.setItem(moodKey, currentMood); } catch {}
  }

  function setEyeColor(color) {
    const hex = validColor(color) ? color : moodColors.neutral;
    const channels = hex.slice(1).match(/.{2}/g).map(part => parseInt(part, 16) / 255);
    const max = Math.max(...channels), min = Math.min(...channels);
    const delta = max - min;
    let hue = 0;
    if (delta !== 0) {
      if (max === channels[0]) hue = 60 * (((channels[1] - channels[2]) / delta) % 6);
      else if (max === channels[1]) hue = 60 * ((channels[2] - channels[0]) / delta + 2);
      else hue = 60 * ((channels[0] - channels[1]) / delta + 4);
    }
    hue = (Math.round(hue) + 360) % 360;
    const lightness = (max + min) / 2;
    const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
    const sat = Math.round(Math.max(70, Math.min(100, saturation * 100)));
    const base = Math.round(Math.max(46, Math.min(70, lightness * 100)));
    const light = Math.min(91, base + 18);
    const deep = Math.max(24, base - 18);
    eyes.style.setProperty('--eye-color-light', `hsl(${hue}, ${sat}%, ${light}%)`);
    eyes.style.setProperty('--eye-color-main', hex.toLowerCase());
    eyes.style.setProperty('--eye-color-deep', `hsl(${hue}, ${sat}%, ${deep}%)`);
    eyes.style.setProperty('--eye-glow', `hsla(${hue}, ${sat}%, ${base}%, .78)`);
    eyes.style.setProperty('--eye-glow-soft', `hsla(${hue}, ${sat}%, ${base}%, .22)`);
    eyes.style.setProperty('--eye-depth-shadow', `hsla(${hue}, ${sat}%, 15%, .42)`);
  }

  function applyMotionClass() {
    eyes.classList.remove('motion-expressive', 'motion-soft', 'motion-minimal');
    eyes.classList.add(`motion-${appearance.motion}`);
  }
  function updateEyeTone() {
    setEyeColor(appearance.autoColor ? moodColors[currentMood] : appearance.color);
  }
  function setAppearance(data) {
    if (!data || typeof data.autoColor !== 'boolean' || !validColor(data.color) || !['expressive', 'soft', 'minimal'].includes(data.motion)) return;
    appearance = { autoColor: data.autoColor, color: data.color, motion: data.motion };
    applyMotionClass();
    updateEyeTone();
    storeAppearance();
    if (appearance.motion !== 'minimal') {
      clearTimeout(glanceTimer);
      glanceTimer = window.setTimeout(glance, 500);
    }
  }

  function blink() {
    eyes.classList.remove('is-blinking');
    void eyes.offsetWidth;
    eyes.classList.add('is-blinking');
    clearTimeout(blinkTimer);
    blinkTimer = window.setTimeout(() => eyes.classList.remove('is-blinking'), 190);
  }
  function setLook(direction, duration = 1500) {
    eyes.classList.remove('look-left', 'look-right', 'look-up', 'look-down', 'look-center');
    eyes.classList.add(`look-${['left', 'right', 'up', 'down', 'center'].includes(direction) ? direction : 'center'}`);
    clearTimeout(gazeTimer);
    if (direction !== 'center' && duration > 0) gazeTimer = window.setTimeout(() => setLook('center', 0), duration);
  }
  function triggerEmotion() {
    if (appearance.motion === 'minimal' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    eyes.classList.remove('is-emoting');
    void eyes.offsetWidth;
    eyes.classList.add('is-emoting');
    clearTimeout(emotionTimer);
    emotionTimer = window.setTimeout(() => eyes.classList.remove('is-emoting'), 1200);
  }
  function setMood(mood, animate = true) {
    if (!moods.includes(mood)) return;
    moods.forEach(value => eyes.classList.remove(`mood-${value}`));
    eyes.classList.add(`mood-${mood}`);
    currentMood = mood;
    updateEyeTone();
    storeMood();
    if (animate) triggerEmotion();
  }
  function scheduleBlink() {
    blinkTimer = window.setTimeout(() => { blink(); scheduleBlink(); }, 2900 + Math.random() * 3900);
  }
  function say(text) {
    const phrase = String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!phrase || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance !== 'function') {
      if (status) status.textContent = 'Este navegador não oferece fala em voz alta. Os olhos continuam funcionando.';
      return;
    }
    if (!speechUnlocked) {
      pendingSpeech = phrase;
      if (status) status.textContent = 'Toque uma vez na tela para habilitar a voz do Pip.';
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = 'pt-BR';
    utterance.rate = 0.95;
    utterance.pitch = 1.12;
    utterance.onerror = () => { if (status) status.textContent = 'Não foi possível falar neste momento. Verifique o volume e a síntese de voz do aparelho.'; };
    window.speechSynthesis.speak(utterance);
    if (status) status.textContent = 'O Pip está falando.';
  }
  function clearReactionTimers() {
    reactionTimers.forEach(timer => clearTimeout(timer));
    reactionTimers = [];
    eyes.classList.remove('is-bouncing');
  }
  function react(name) {
    clearReactionTimers();
    if (name === 'double-blink') {
      blink();
      reactionTimers.push(window.setTimeout(blink, 250));
    } else if (name === 'bounce') {
      setMood('happy');
      eyes.classList.add('is-bouncing');
      reactionTimers.push(window.setTimeout(() => eyes.classList.remove('is-bouncing'), 700));
    } else if (name === 'peek') {
      setLook('left', 0);
      reactionTimers.push(window.setTimeout(() => setLook('right', 0), 430));
      reactionTimers.push(window.setTimeout(() => { setLook('center', 0); blink(); }, 900));
    }
  }
  function glance() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || appearance.motion === 'minimal') {
      glanceTimer = window.setTimeout(glance, 6000);
      return;
    }
    const directions = ['left', 'right', 'center'];
    setLook(directions[Math.floor(Math.random() * directions.length)], 950);
    glanceTimer = window.setTimeout(glance, 4300 + Math.random() * 6200);
  }

  applyMotionClass();
  setMood(currentMood, false);
  scheduleBlink();
  glanceTimer = window.setTimeout(glance, 1700);

  screen?.addEventListener('pointerdown', event => {
    speechUnlocked = true;
    if ('speechSynthesis' in window) window.speechSynthesis.resume();
    if (pendingSpeech) { const queued = pendingSpeech; pendingSpeech = ''; say(queued); }
    if (event.target.closest('button, a, .eyes-dock')) return;
    blink();
  });
  screen?.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.pointerType === 'touch') {
      const x = (event.clientX / window.innerWidth - .5) * 2;
      const y = (event.clientY / window.innerHeight - .5) * 2;
      if (Math.abs(x) > .22) setLook(x < 0 ? 'left' : 'right', 1000);
      else if (Math.abs(y) > .27) setLook(y < 0 ? 'up' : 'down', 1000);
    }
  });
  screen?.addEventListener('pointerup', () => window.setTimeout(() => setLook('center', 0), 800));

  menuButton?.addEventListener('click', () => {
    const open = dock.hidden;
    dock.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
  });
  document.querySelector('#dock-close')?.addEventListener('click', () => {
    dock.hidden = true;
    menuButton?.setAttribute('aria-expanded', 'false');
  });
  function makeCode() {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    let randomValue = 0;
    for (const byte of bytes) randomValue = randomValue * 256 + byte;
    return String(1000000000 + (randomValue % 9000000000));
  }
  function pairingUrl() {
    const url = new URL('/Megabrain-Ai/control/', location.origin);
    url.searchParams.set('code', codeText?.textContent || '');
    return url.toString();
  }
  function connectEyes(code, thisSession) {
    if (thisSession !== session) return;
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = window.PocketPalRealtime && window.PocketPalSocket
      ? new window.PocketPalSocket(code, 'eyes')
      : new WebSocket(`${protocol}//${location.host}/Megabrain-Ai/sync?role=eyes&code=${code}`);
    socket = ws;
    ws.addEventListener('message', event => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === 'waiting') { reconnectAttempt = 0; if (status) status.textContent = 'Pronto. Escaneie o QR com o celular novo.'; }
      if (data.type === 'paired') { reconnectAttempt = 0; if (status) status.textContent = 'Conectado! O Pip está ouvindo.'; }
      if (data.type === 'disconnected' && status) status.textContent = 'O outro celular caiu. Tentando manter a conexão…';
      if (data.type === 'blink') blink();
      if (data.type === 'mood') setMood(data.mood);
      if (data.type === 'look') setLook(data.direction);
      if (data.type === 'appearance') setAppearance(data);
      if (data.type === 'say' && typeof data.text === 'string' && data.text.length <= 160) say(data.text);
      if (data.type === 'reaction' && ['double-blink', 'bounce', 'peek'].includes(data.reaction)) react(data.reaction);
      if (['blink', 'mood', 'look'].includes(data.type) && typeof data.reply === 'string' && data.reply.length <= 160) say(data.reply);
    });
    ws.addEventListener('error', () => { if (thisSession === session && status) status.textContent = 'Sem conexão por enquanto. Tentando de novo…'; });
    ws.addEventListener('close', () => {
      if (thisSession !== session || socket !== ws) return;
      reconnectAttempt += 1;
      if (status) status.textContent = `Conexão interrompida. Reconectando… tentativa ${reconnectAttempt}`;
      clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => connectEyes(code, thisSession), Math.min(1000 * 2 ** Math.min(reconnectAttempt - 1, 5), 30000));
    });
  }
  function reconnectEyesOnReturn() {
    if (!currentCode || navigator.onLine === false || socket?.readyState === WebSocket.OPEN) return;
    clearTimeout(reconnectTimer);
    reconnectAttempt = 0;
    const thisSession = session;
    const previousSocket = socket;
    socket = null;
    previousSocket?.close();
    if (status) status.textContent = 'Rede disponível. Reabrindo conexão…';
    reconnectTimer = window.setTimeout(() => connectEyes(currentCode, thisSession), 500);
  }
  function pair() {
    session += 1;
    clearTimeout(reconnectTimer);
    socket?.close();
    currentCode = makeCode(); reconnectAttempt = 0;
    if (codeText) codeText.textContent = currentCode;
    if (codeBox) codeBox.hidden = false;
    if (qrBox) qrBox.hidden = true;
    if (qrButton) { qrButton.textContent = 'Mostrar QR'; qrButton.setAttribute('aria-expanded', 'false'); }
    if (status) status.textContent = 'Preparando conexão…';
    connectEyes(currentCode, session);
  }
  document.querySelector('#start-sync')?.addEventListener('click', pair);
  window.addEventListener('online', reconnectEyesOnReturn);
  window.addEventListener('offline', () => {
    if (currentCode && status) status.textContent = 'Sem internet neste celular. Vou reconectar quando a rede voltar.';
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reconnectEyesOnReturn();
  });
  qrButton?.addEventListener('click', () => {
    if (qrBox.hidden) {
      try {
        if (typeof window.qrcode !== 'function') throw new Error('QR indisponível');
        const qr = window.qrcode(0, 'M');
        qr.addData(pairingUrl()); qr.make();
        qrImage.src = qr.createDataURL(5, 2);
        qrBox.hidden = false; qrButton.textContent = 'Ocultar QR'; qrButton.setAttribute('aria-expanded', 'true');
      } catch { if (status) status.textContent = 'Não foi possível criar o QR. Use o código de dez números.'; }
    } else {
      qrBox.hidden = true; qrButton.textContent = 'Mostrar QR'; qrButton.setAttribute('aria-expanded', 'false');
    }
  });
  shareButton?.addEventListener('click', async () => {
    const url = pairingUrl();
    try {
      if (navigator.share) await navigator.share({ title: 'Olhos do Pip', text: 'Abra este link no outro celular para conectar os controles:', url });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Link copiado. Envie para o celular novo e abra por lá.'; }
      else if (status) status.textContent = `Abra no outro celular: ${url}`;
    } catch (error) {
      if (error?.name !== 'AbortError' && status) status.textContent = 'Não foi possível compartilhar. Escaneie o QR ou digite o código.';
    }
  });
})();
