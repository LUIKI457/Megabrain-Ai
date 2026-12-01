(() => {
  'use strict';
  const form = document.querySelector('#pair-form');
  const codeInput = document.querySelector('#pair-code');
  const status = document.querySelector('#pair-status');
  const controls = document.querySelector('#remote-controls');
  const installButton = document.querySelector('#install-control');
  const voiceButton = document.querySelector('#voice-toggle');
  const voiceStatus = document.querySelector('#voice-status');
  const colorInput = document.querySelector('#pip-color');
  const autoColorInput = document.querySelector('#auto-expression-color');
  const motionInput = document.querySelector('#pip-motion');
  const controlTabs = controls?.querySelectorAll('[role="tab"][data-tab]');
  const controlPanes = controls?.querySelectorAll('[role="tabpanel"][data-panel]');
  const tabPreferenceKey = 'pocketpal-control-tab';
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const appearanceKey = 'pocketpal-appearance-v1';
  const defaultAppearance = { autoColor: true, color: '#50eadf', motion: 'expressive' };
  let socket;
  let installPrompt;
  let currentCode = '';
  let session = 0;
  let reconnectAttempt = 0;
  let pairedOnce = false;
  let intentionalClose = false;
  let recognition;
  let voiceActive = false;
  let reconnectTimer;
  let appearance = loadAppearance();

  function validColor(color) { return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color); }
  function loadAppearance() {
    try {
      const saved = JSON.parse(localStorage.getItem(appearanceKey) || 'null');
      if (!saved || typeof saved !== 'object') return { ...defaultAppearance };
      return {
        autoColor: typeof saved.autoColor === 'boolean' ? saved.autoColor : defaultAppearance.autoColor,
        color: validColor(saved.color) ? saved.color : defaultAppearance.color,
        motion: ['expressive', 'soft', 'minimal'].includes(saved.motion) ? saved.motion : defaultAppearance.motion
      };
    } catch { return { ...defaultAppearance }; }
  }
  function saveAppearance() {
    try { localStorage.setItem(appearanceKey, JSON.stringify(appearance)); } catch {}
  }
  function syncAppearanceInputs() {
    if (colorInput) colorInput.value = appearance.color;
    if (autoColorInput) autoColorInput.checked = appearance.autoColor;
    if (motionInput) motionInput.value = appearance.motion;
  }
  syncAppearanceInputs();

  function activateControlTab(name, focus = false) {
    const selected = name === 'appearance' ? 'appearance' : 'control';
    controlTabs?.forEach(tab => {
      const active = tab.dataset.tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    controlPanes?.forEach(panel => { panel.hidden = panel.dataset.panel !== selected; });
    try { localStorage.setItem(tabPreferenceKey, selected); } catch {}
  }
  let savedTab = 'control';
  try {
    const storedTab = localStorage.getItem(tabPreferenceKey);
    if (storedTab === 'appearance') savedTab = 'appearance';
  } catch {}
  activateControlTab(savedTab);
  controlTabs?.forEach(tab => tab.addEventListener('click', () => activateControlTab(tab.dataset.tab)));
  controls?.querySelector('[role="tablist"]')?.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(controlTabs || []);
    if (!tabs.length) return;
    event.preventDefault();
    const current = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    activateControlTab(tabs[next].dataset.tab, true);
  });

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); installPrompt = event;
    if (installButton) installButton.hidden = false;
  });
  installButton?.addEventListener('click', async () => {
    if (!installPrompt) { window.PocketPal?.showToast('No menu do navegador, escolha “Adicionar à tela inicial”.'); return; }
    installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null;
  });

  function stopVoice(message) {
    voiceActive = false;
    voiceButton?.setAttribute('aria-pressed', 'false');
    voiceButton?.classList.remove('is-listening');
    try { recognition?.stop(); } catch {}
    if (message && voiceStatus) voiceStatus.textContent = message;
  }
  function connect(code, thisSession) {
    if (thisSession !== session) return;
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    status.textContent = reconnectAttempt ? `Reconectando… (${reconnectAttempt}/5)` : 'Conectando ao celular antigo…';
    const ws = window.PocketPalRealtime && window.PocketPalSocket
      ? new window.PocketPalSocket(code, 'controller')
      : new WebSocket(`${protocol}//${location.host}/Megabrain-Ai/sync?role=controller&code=${code}`);
    socket = ws;
    ws.addEventListener('message', event => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === 'paired') {
        pairedOnce = true; reconnectAttempt = 0;
        status.textContent = 'Conectado. Os olhos estão ouvindo.';
        controls.hidden = false;
        sendAppearance();
      }
      if (data.type === 'waiting') { status.textContent = 'Aguardando o celular dos olhos se conectar…'; controls.hidden = true; }
      if (data.type === 'disconnected') {
        controls.hidden = true; stopVoice('A conexão caiu. Tentando reconectar…');
        try { ws.close(); } catch {}
      }
    });
    ws.addEventListener('open', () => { if (thisSession === session && !pairedOnce) status.textContent = 'Código recebido. Confirmando conexão…'; });
    ws.addEventListener('error', () => { if (thisSession === session && !pairedOnce) { status.textContent = 'Não foi possível conectar. Confirme se os dois celulares têm internet.'; controls.hidden = true; } });
    ws.addEventListener('close', () => {
      if (thisSession !== session || socket !== ws) return;
      controls.hidden = true;
      if (intentionalClose) return;
      if (pairedOnce && reconnectAttempt < 5) {
        reconnectAttempt += 1;
        status.textContent = `Conexão interrompida. Tentando novamente (${reconnectAttempt}/5)…`;
        clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(() => connect(code, thisSession), Math.min(1000 * 2 ** (reconnectAttempt - 1), 8000));
      } else {
        status.textContent = pairedOnce ? 'Sem conexão. Gere um novo código no celular antigo.' : 'Código indisponível. Gere outro no celular antigo e tente novamente.';
        pairedOnce = false;
      }
    });
  }
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const code = codeInput.value.replace(/\D/g, '').slice(0, 10);
    if (!/^\d{10}$/.test(code)) { status.textContent = 'Digite os dez números mostrados no celular antigo.'; return; }
    intentionalClose = true; clearTimeout(reconnectTimer); socket?.close();
    session += 1; currentCode = code; reconnectAttempt = 0; pairedOnce = false; intentionalClose = false;
    connect(currentCode, session);
  });

  function sendAction(action) {
    if (socket?.readyState !== WebSocket.OPEN) { if (voiceStatus) voiceStatus.textContent = 'A conexão caiu. Aguarde a reconexão e tente de novo.'; return false; }
    socket.send(JSON.stringify(action)); return true;
  }
  function sendAppearance() {
    return sendAction({ type: 'appearance', autoColor: appearance.autoColor, color: appearance.color, motion: appearance.motion });
  }
  function markMood(mood) {
    controls?.querySelectorAll('[data-mood]').forEach(button => {
      const active = button.dataset.mood === mood;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  function setCustomColor(color) {
    if (!validColor(color)) return;
    appearance.color = color.toLowerCase();
    appearance.autoColor = false;
    saveAppearance();
    syncAppearanceInputs();
    sendAppearance();
  }
  controls?.addEventListener('click', event => {
    const colorButton = event.target.closest('[data-pip-color]');
    if (colorButton) { setCustomColor(colorButton.dataset.pipColor); return; }
    const button = event.target.closest('[data-command], [data-mood], [data-look]');
    if (!button) return;
    if (button.dataset.command === 'blink') sendAction({ type: 'blink' });
    else if (button.dataset.mood) {
      if (sendAction({ type: 'mood', mood: button.dataset.mood })) markMood(button.dataset.mood);
    } else if (button.dataset.look) sendAction({ type: 'look', direction: button.dataset.look });
  });
  autoColorInput?.addEventListener('change', () => {
    appearance.autoColor = autoColorInput.checked;
    saveAppearance(); syncAppearanceInputs(); sendAppearance();
  });
  colorInput?.addEventListener('change', () => setCustomColor(colorInput.value));
  motionInput?.addEventListener('change', () => {
    appearance.motion = ['expressive', 'soft', 'minimal'].includes(motionInput.value) ? motionInput.value : 'expressive';
    saveAppearance(); syncAppearanceInputs(); sendAppearance();
  });
  document.querySelector('#disconnect-control')?.addEventListener('click', () => {
    intentionalClose = true; session += 1; clearTimeout(reconnectTimer);
    stopVoice('Comandos de voz pausados.');
    socket?.close(); socket = null; pairedOnce = false; reconnectAttempt = 0;
    controls.hidden = true; status.textContent = 'Desconectado. O código continua ativo enquanto a tela dos olhos estiver aberta.';
  });
  codeInput?.addEventListener('input', () => { codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 10); });

  function interpret(text) {
    const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/\b(pisca|piscar|pisque|pisca os olhos)\b/.test(words)) return { type: 'blink', label: 'piscar' };
    if (/\b(feliz|alegre|contente|sorria|sorrir)\b/.test(words)) return { type: 'mood', mood: 'happy', label: 'ficar feliz' };
    if (/\b(curioso|curiosidade)\b/.test(words)) return { type: 'mood', mood: 'curious', label: 'ficar curioso' };
    if (/\b(surpreso|surpresa)\b/.test(words)) return { type: 'mood', mood: 'surprised', label: 'ficar surpreso' };
    if (/\b(triste|tristeza)\b/.test(words)) return { type: 'mood', mood: 'sad', label: 'ficar triste' };
    if (/\b(sono|soninho|dormir|cansado|cansada)\b/.test(words)) return { type: 'mood', mood: 'sleepy', label: 'ficar com sono' };
    if (/\b(normal|acorda|acordar|neutro|neutra|volta)\b/.test(words)) return { type: 'mood', mood: 'neutral', label: 'voltar ao normal' };
    if (/\b(esquerda|esquerdo)\b/.test(words)) return { type: 'look', direction: 'left', label: 'olhar para a esquerda' };
    if (/\b(direita|direito)\b/.test(words)) return { type: 'look', direction: 'right', label: 'olhar para a direita' };
    if (/\b(cima|acima|alto)\b/.test(words)) return { type: 'look', direction: 'up', label: 'olhar para cima' };
    if (/\b(baixo|abaixo)\b/.test(words)) return { type: 'look', direction: 'down', label: 'olhar para baixo' };
    if (/\b(centro|frente|mim|aqui)\b/.test(words)) return { type: 'look', direction: 'center', label: 'olhar para frente' };
    return null;
  }
  if (!SpeechRecognition) {
    if (voiceButton) voiceButton.disabled = true;
    if (voiceStatus) voiceStatus.textContent = 'Comando de voz não disponível neste navegador. Os botões continuam funcionando.';
  } else {
    recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR'; recognition.continuous = true; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onstart = () => { voiceActive = true; voiceButton?.setAttribute('aria-pressed', 'true'); voiceButton?.classList.add('is-listening'); if (voiceStatus) voiceStatus.textContent = 'Estou ouvindo. Diga “pisca”, “feliz”, “surpresa”, “triste”, “soninho” ou uma direção.'; };
    recognition.onresult = event => {
      const transcript = event.results[event.results.length - 1][0].transcript.trim();
      const action = interpret(transcript);
      if (!action) { if (voiceStatus) voiceStatus.textContent = `Ouvi “${transcript}”. Tente: pisca, feliz, curioso, surpresa, triste, soninho, normal ou olhar para uma direção.`; return; }
      const { label, ...payload } = action;
      if (sendAction(payload)) {
        if (payload.type === 'mood') markMood(payload.mood);
        if (voiceStatus) voiceStatus.textContent = `Ouvi “${transcript}” — ${label}.`;
      }
    };
    recognition.onerror = event => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') stopVoice('Microfone bloqueado. Permita o microfone nas configurações do navegador.');
      else if (event.error !== 'no-speech' && voiceStatus) voiceStatus.textContent = 'Não entendi. Tente falar mais perto do microfone.';
    };
    recognition.onend = () => {
      if (voiceActive && socket?.readyState === WebSocket.OPEN) window.setTimeout(() => { try { recognition.start(); } catch {} }, 250);
      else if (voiceActive) stopVoice('Reconhecimento pausado porque a conexão caiu.');
    };
  }
  voiceButton?.addEventListener('click', () => {
    if (!SpeechRecognition) return;
    if (voiceActive) { stopVoice('Comandos de voz pausados.'); return; }
    if (socket?.readyState !== WebSocket.OPEN) { if (voiceStatus) voiceStatus.textContent = 'Conecte primeiro ao celular dos olhos.'; return; }
    try { recognition.start(); } catch { if (voiceStatus) voiceStatus.textContent = 'Aguarde um instante e tente novamente.'; }
  });
  const sharedCode = new URLSearchParams(location.search).get('code');
  if (sharedCode && /^\d{10}$/.test(sharedCode) && form && codeInput) {
    codeInput.value = sharedCode;
    history.replaceState(null, '', location.pathname);
    status.textContent = 'Link recebido. Conectando automaticamente…';
    window.setTimeout(() => form.requestSubmit(), 180);
  }
})();
