(() => {
  'use strict';
  const { $, safeRead, safeWrite, showToast } = window.PocketPal;
  const form = $('#note-form');
  const titleInput = $('#note-title');
  const bodyInput = $('#note-body');
  const idInput = $('#note-id');
  const list = $('#notes-list');
  const empty = $('#notes-empty');
  const total = $('#notes-total');
  const cancel = $('#cancel-note');
  let notes = safeRead('pp-notes', []);
  if (!Array.isArray(notes)) notes = [];

  const formatDate = (timestamp) => new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp));
  function render() {
    list.replaceChildren();
    notes.sort((a, b) => b.updatedAt - a.updatedAt);
    notes.forEach(note => {
      const card = document.createElement('article'); card.className = 'note-card';
      if (note.title) { const heading = document.createElement('h3'); heading.textContent = note.title; card.append(heading); }
      const content = document.createElement('p'); content.textContent = note.body; card.append(content);
      const meta = document.createElement('div'); meta.className = 'note-meta';
      const date = document.createElement('time'); date.dateTime = new Date(note.updatedAt).toISOString(); date.textContent = formatDate(note.updatedAt);
      const actions = document.createElement('div'); actions.className = 'note-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.addEventListener('click', () => beginEdit(note));
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'delete-note'; remove.textContent = 'Apagar'; remove.addEventListener('click', () => deleteNote(note.id));
      actions.append(edit, remove); meta.append(date, actions); card.append(meta); list.append(card);
    });
    empty.hidden = notes.length > 0;
    total.textContent = String(notes.length);
    safeWrite('pp-notes', notes);
  }
  function clearForm() { form.reset(); idInput.value = ''; cancel.hidden = true; $('#save-note').textContent = 'Guardar nota'; }
  function beginEdit(note) { idInput.value = note.id; titleInput.value = note.title; bodyInput.value = note.body; cancel.hidden = false; $('#save-note').textContent = 'Salvar alterações'; bodyInput.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function deleteNote(id) { notes = notes.filter(note => note.id !== id); render(); if (idInput.value === id) clearForm(); showToast('Nota apagada deste aparelho.'); }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const title = titleInput.value.trim(); const body = bodyInput.value.trim();
    if (!body) { bodyInput.focus(); return; }
    const existing = notes.find(note => note.id === idInput.value);
    if (existing) { existing.title = title; existing.body = body; existing.updatedAt = Date.now(); }
    else notes.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title, body, updatedAt: Date.now() });
    if (!safeWrite('pp-notes', notes)) return;
    clearForm(); render(); showToast(existing ? 'Nota atualizada.' : 'Ideia guardada.');
  });
  cancel.addEventListener('click', clearForm);
  render();
})();
