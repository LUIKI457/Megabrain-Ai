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
  const moods = ['neutral', 'curious', 'happy', 'sleepy'];
  let socket;
  let currentCode = '';
  let session = 0;
  let reconnectAttempt = 0;
  let reconnectTimer;
  let blinkTimer;
  let gazeTimer;

  function blink() {
    eyes.classList.remove('is-blinking');
    void eyes.offsetWidth;
    eyes.classList.add('is-blinking');
    clearTimeout(blinkTimer);
    blinkTimer = window.setTimeout(() => eyes.classList.remove('is-blinking'), 190);
  }
  function setLook(direction, duration = 1500) {
    eyes.classList.remove('look-left', 'look-right', 'look-up', 'look-down', 'look-center');
    eyes.classList.add(`look-${['left','right','up','down','center'].includes(direction) ? direction : 'center'}`);
    clearTimeout(gazeTimer);
    if (direction !== 'center' && duration > 0) gazeTimer = window.setTimeout(() => setLook('center', 0), duration);
  }
  function scheduleBlink() { blinkTimer = window.setTimeout(() => { blink(); scheduleBlink(); }, 2900 + Math.random() * 3900); }
  function glance() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const directions = ['left', 'right', 'center'];
    setLook(directions[Math.floor(Math.random() * directions.length)], 950);
    window.setTimeout(glance, 4300 + Math.random() * 6200);
  }
  function setMood(mood) {
    moods.forEach(value => eyes.classList.remove(`mood-${value}`));
    if (moods.includes(mood)) eyes.classList.add(`mood-${mood}`);
  }
  scheduleBlink();
  window.setTimeout(glance, 1700);
  screen?.addEventListener('pointerdown', event => {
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
    });
    ws.addEventListener('error', () => { if (thisSession === session && status) status.textContent = 'Sem conexão por enquanto. Tentando de novo…'; });
    ws.addEventListener('close', () => {
      if (thisSession !== session || socket !== ws) return;
      if (reconnectAttempt < 5) {
        reconnectAttempt += 1;
        if (status) status.textContent = `Reconectando… (${reconnectAttempt}/5)`;
        clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(() => connectEyes(code, thisSession), Math.min(900 * 2 ** (reconnectAttempt - 1), 7000));
      } else if (status) status.textContent = 'Ainda sem rede. Toque em sincronizar para tentar de novo.';
    });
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
  window.addEventListener('online', () => {
    if (currentCode && socket?.readyState !== WebSocket.OPEN) {
      reconnectAttempt = 0; session += 1; socket?.close(); connectEyes(currentCode, session);
    }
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
