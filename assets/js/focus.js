(() => {
  'use strict';
  const { $, safeRead, safeWrite, showToast } = window.PocketPal;
  const durations = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
  const labels = { focus: 'MINUTOS PARA VOCÊ', short: 'RESPIRE UM POUCO', long: 'PAUSA PARA RECARREGAR' };
  const messages = { focus: 'Uma coisa de cada vez. Você consegue.', short: 'Solte os ombros. Respire fundo.', long: 'Afaste os olhos da tela por um pouquinho.' };
  const timeEl = $('#timer-time');
  const ring = $('#timer-ring');
  const caption = $('#timer-label');
  const message = $('#timer-message');
  const toggle = $('#timer-toggle');
  const modes = [...document.querySelectorAll('.mode-button')];
  let state = safeRead('pp-focus', { mode: 'focus', remaining: durations.focus, endsAt: null, running: false });
  if (!durations[state.mode]) state = { mode: 'focus', remaining: durations.focus, endsAt: null, running: false };
  let interval;

  function remainingNow() {
    if (state.running && state.endsAt) return Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
    return Math.max(0, Number(state.remaining) || 0);
  }
  function fmt(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
  function paint() {
    const remaining = remainingNow();
    if (timeEl) { timeEl.textContent = fmt(remaining); timeEl.setAttribute('aria-label', `${Math.floor(remaining / 60)} minutos e ${remaining % 60} segundos restantes`); }
    if (ring) ring.style.setProperty('--progress', Math.max(0, Math.min(1, remaining / durations[state.mode])));
    if (caption) caption.textContent = labels[state.mode];
    if (message) message.textContent = state.running ? 'Você está indo bem. Continue no seu ritmo.' : messages[state.mode];
    if (toggle) toggle.textContent = state.running ? 'Pausar' : remaining < durations[state.mode] && remaining > 0 ? 'Continuar' : 'Começar';
    modes.forEach(button => {
      const selected = button.dataset.mode === state.mode;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    safeWrite('pp-focus', state);
  }
  function finish() {
    clearInterval(interval); state.running = false; state.remaining = 0; state.endsAt = null; paint();
    if (message) message.textContent = state.mode === 'focus' ? 'Sessão concluída. Você mandou bem.' : 'Pausa feita. Volte no seu tempo.';
    if ('vibrate' in navigator) navigator.vibrate([130, 70, 130]);
    showToast(state.mode === 'focus' ? 'Foco concluído. Bom trabalho!' : 'Pausa concluída. Como se sente?');
  }
  function tick() { if (remainingNow() <= 0) finish(); else paint(); }
  function start() {
    if (remainingNow() <= 0) state.remaining = durations[state.mode];
    state.running = true; state.endsAt = Date.now() + remainingNow() * 1000; paint();
    clearInterval(interval); interval = setInterval(tick, 1000);
  }
  toggle?.addEventListener('click', () => {
    if (state.running) { state.remaining = remainingNow(); state.running = false; state.endsAt = null; clearInterval(interval); paint(); }
    else start();
  });
  $('#timer-reset')?.addEventListener('click', () => { clearInterval(interval); state.running = false; state.remaining = durations[state.mode]; state.endsAt = null; paint(); showToast('Temporizador recomeçado.'); });
  modes.forEach(button => button.addEventListener('click', () => {
    clearInterval(interval); state.mode = button.dataset.mode; state.running = false; state.remaining = durations[state.mode]; state.endsAt = null; paint();
  }));
  if (state.running && state.endsAt && state.endsAt > Date.now()) { interval = setInterval(tick, 1000); }
  else if (state.running) { state.running = false; state.remaining = 0; state.endsAt = null; }
  paint();
})();
