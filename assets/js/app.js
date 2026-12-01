(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const safeRead = (key, fallback) => {
    try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
    catch { return fallback; }
  };
  const safeWrite = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { showToast('O armazenamento está cheio neste aparelho.'); return false; }
  };
  window.PocketPal = { $, safeRead, safeWrite, showToast };
  let toastTimer;
  function showToast(message) {
    let toast = $('.toast');
    if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('role', 'status'); document.body.append(toast); }
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 2500);
  }

  const clock = $('#clock');
  const updateClock = () => {
    if (!clock) return;
    const now = new Date();
    clock.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    clock.dateTime = now.toISOString();
    const dateLabel = $('#today-label');
    if (dateLabel) dateLabel.textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now).toUpperCase();
  };
  updateClock();
  if (clock) window.setInterval(updateClock, 15000);

  const connection = $('#connection-state');
  function updateConnection() {
    if (!connection) return;
    const online = navigator.onLine;
    connection.classList.toggle('is-offline', !online);
    const label = connection.querySelector('span:last-child');
    if (label) label.textContent = online ? 'Estou aqui' : 'Modo offline';
  }
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
  updateConnection();

  const checklist = $('#daily-checklist');
  if (checklist) {
    const today = new Intl.DateTimeFormat('en-CA').format(new Date());
    const key = 'pp-daily-checks';
    let state = safeRead(key, null);
    if (!state || state.date !== today) state = { date: today, values: [false, false, false] };
    const tasks = ['Beber um copo de água', 'Alongar por um minutinho', 'Escolher o próximo passo'];
    const paint = () => {
      checklist.replaceChildren();
      tasks.forEach((task, index) => {
        const label = document.createElement('label');
        label.className = 'check-row';
        const input = document.createElement('input');
        input.type = 'checkbox'; input.checked = Boolean(state.values[index]);
        input.addEventListener('change', () => { state.values[index] = input.checked; safeWrite(key, state); });
        const mark = document.createElement('span'); mark.className = 'check-mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = '✓';
        const text = document.createElement('span'); text.className = 'check-label'; text.textContent = task;
        label.append(input, mark, text); checklist.append(label);
      });
      safeWrite(key, state);
    };
    paint();
    $('#reset-steps')?.addEventListener('click', () => { state.values = [false, false, false]; paint(); showToast('Um novo dia, um novo começo.'); });
  }

  const noteCount = $('#note-count');
  if (noteCount) {
    const notes = safeRead('pp-notes', []);
    noteCount.textContent = notes.length ? `${notes.length} ${notes.length === 1 ? 'nota guardada' : 'notas guardadas'}` : 'Suas ideias ficam aqui';
  }

  let deferredInstall;
  const installButton = $('#install-app');
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); deferredInstall = event;
    if (installButton) installButton.hidden = false;
  });
  installButton?.addEventListener('click', async () => {
    if (!deferredInstall) {
      showToast('No menu do navegador, toque em “Adicionar à tela inicial”.');
      return;
    }
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    installButton.hidden = true;
  });
  window.addEventListener('appinstalled', () => { if (installButton) installButton.hidden = true; showToast('PocketPal já está em casa.'); });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/Megabrain-Ai/sw.js', { scope: '/Megabrain-Ai/' }).catch(() => showToast('Não deu para ativar o modo offline ainda.')));
  }
})();
