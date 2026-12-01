(() => {
  'use strict';
  const { $, safeRead, safeWrite, showToast } = window.PocketPal;
  const form = $('#shortcut-form');
  const nameInput = $('#shortcut-name');
  const urlInput = $('#shortcut-url');
  const grid = $('#custom-shortcuts');
  const empty = $('#shortcuts-empty');
  const count = $('#shortcut-count');
  let shortcuts = safeRead('pp-shortcuts', []);
  if (!Array.isArray(shortcuts)) shortcuts = [];

  function normalizeUrl(value) {
    const trimmed = value.trim();
    if (!/^https?:\/\//i.test(trimmed)) return null;
    try { const url = new URL(trimmed); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; }
    catch { return null; }
  }
  function render() {
    grid.replaceChildren();
    shortcuts.forEach((item, index) => {
      const card = document.createElement('article'); card.className = 'shortcut-card custom-shortcut';
      const link = document.createElement('a'); link.className = 'custom-shortcut-link'; link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const symbol = document.createElement('span'); symbol.className = 'shortcut-symbol'; symbol.setAttribute('aria-hidden', 'true'); symbol.textContent = '↗';
      const title = document.createElement('strong'); title.textContent = item.name;
      let hostname = item.url;
      try { hostname = new URL(item.url).hostname; } catch {}
      const address = document.createElement('small'); address.textContent = hostname;
      link.append(symbol, title, address);
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-shortcut'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remover ${item.name}`);
      remove.addEventListener('click', () => { shortcuts.splice(index, 1); safeWrite('pp-shortcuts', shortcuts); render(); showToast('Atalho removido.'); });
      card.append(link, remove); grid.append(card);
    });
    count.textContent = String(shortcuts.length);
    empty.hidden = shortcuts.length > 0;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = nameInput.value.trim(); const url = normalizeUrl(urlInput.value);
    if (!url) { showToast('Coloque um endereço começando com http:// ou https://'); urlInput.focus(); return; }
    if (!name) { nameInput.focus(); return; }
    shortcuts.push({ name, url });
    if (!safeWrite('pp-shortcuts', shortcuts)) return;
    form.reset(); render(); showToast('Atalho prontinho.');
  });
  render();
})();
