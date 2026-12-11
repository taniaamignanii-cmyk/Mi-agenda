import { go, replacePath } from '../nav.js';
import * as db from '../db.js';
import { icon, sectionHead, empty, confirmDialog, toast, COLORS } from '../ui.js';
import { esc, normalize, debounce, fmtDate } from '../util.js';

const st = { q: '', folder: '' };

// Muestra el texto con casillas tildables para las líneas "- [ ]" / "- [x]"
function renderBody(body, max = 0) {
  let lines = String(body || '').split('\n');
  let cut = false;
  if (max && lines.length > max) { lines = lines.slice(0, max); cut = true; }
  return lines.map((l, i) => {
    const m = l.match(/^\s*[-*]\s*\[( |x|X)\]\s?(.*)$/);
    if (m) return `<div class="nchk ${m[1] !== ' ' ? 'on' : ''}"><button class="mini-check ${m[1] !== ' ' ? 'on' : ''}" data-line="${i}" aria-label="${esc(m[2])}">${icon('check')}</button><span>${esc(m[2])}</span></div>`;
    return `<div>${esc(l) || '&nbsp;'}</div>`;
  }).join('') + (cut ? '<div class="muted">…</div>' : '');
}
async function toggleLine(id, i) {
  const n = db.get('notes', id);
  const lines = String(n.body || '').split('\n');
  lines[i] = lines[i].replace(/\[( |x|X)\]/, (m, c) => (c === ' ' ? '[x]' : '[ ]'));
  await db.save('notes', { ...n, body: lines.join('\n') });
}

function editor(el, id) {
  const isNew = id === 'nueva';
  let note = isNew ? { title: '', body: '', folder: st.folder || '', color: '', pinned: false } : db.get('notes', id);
  if (!note) { go('#/notas'); return; }
  const folders = [...new Set(db.all('notes').map((n) => n.folder).filter(Boolean))];
  el.innerHTML = `<div class="view note-edit">
    ${sectionHead(isNew ? 'Nueva nota' : 'Nota', '', `<a class="btn ghost" href="#/notas">${icon('left')} Volver</a>`)}
    <section class="card paper" style="--nc:${esc(note.color || 'transparent')}">
      <input class="inline-input serif big" data-k="title" value="${esc(note.title)}" placeholder="Título" aria-label="Título">
      <div class="row-gap wrap">
        <input data-k="folder" list="folders" value="${esc(note.folder || '')}" placeholder="Carpeta (opcional)" aria-label="Carpeta" class="small-input">
        <datalist id="folders">${folders.map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
        <label class="toggle"><input type="checkbox" data-k="pinned" ${note.pinned ? 'checked' : ''}> Fijar arriba</label>
      </div>
      <div class="swatches small" role="radiogroup" aria-label="Color">${['', ...COLORS].map((c) => `<button type="button" class="swatch-btn ${note.color === c ? 'on' : ''}" data-color="${c}" style="--c:${c || 'var(--card)'}" aria-label="${c || 'Sin color'}"></button>`).join('')}</div>
      <textarea class="journal-text" data-k="body" placeholder="Escribí tu nota… (empezá una línea con - [ ] para crear una casilla)" aria-label="Contenido">${esc(note.body)}</textarea>
      <div class="row-between"><span class="muted small" data-saved>${isNew ? 'Se guarda sola mientras escribís' : 'Guardada'}</span>
      ${!isNew ? `<button class="btn ghost small danger-text" data-del>${icon('trash')} Eliminar</button>` : ''}</div>
    </section>
  </div>`;
  const root = el.querySelector('.view');
  const lbl = root.querySelector('[data-saved]');
  const save = debounce(async () => {
    const data = {
      ...(note.id ? db.get('notes', note.id) || {} : {}),
      title: root.querySelector('[data-k=title]').value,
      folder: root.querySelector('[data-k=folder]').value.trim(),
      pinned: root.querySelector('[data-k=pinned]').checked,
      body: root.querySelector('[data-k=body]').value,
      color: note.color || '',
      ...(note.id ? { id: note.id } : {}),
    };
    if (!note.id && !data.title.trim() && !data.body.trim()) return;
    const saved = await db.save('notes', data);
    if (!note.id) { note = saved; replacePath(`notas/${saved.id}`); document.querySelector('#main').dataset.note = saved.id; }
    lbl.textContent = 'Guardada ✓';
  }, 500);
  root.querySelectorAll('[data-k]').forEach((i) => { i.addEventListener('input', () => { lbl.textContent = 'Guardando…'; save(); }); i.addEventListener('change', save); });
  root.querySelectorAll('[data-color]').forEach((b) => (b.onclick = () => {
    note.color = b.dataset.color;
    root.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('on', x === b));
    root.querySelector('.paper').style.setProperty('--nc', note.color || 'transparent');
    save();
  }));
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (await confirmDialog('¿Eliminar esta nota? Vas a poder recuperarla desde Ajustes › Papelera.')) {
      await db.remove('notes', note.id);
      toast('Nota eliminada');
      go('#/notas');
    }
  });
  if (isNew) root.querySelector('[data-k=title]').focus();
}

export default {
  render(el, params) {
    if (params[0]) {
      if (el.querySelector('.note-edit') && el.dataset.note === params[0]) return;
      el.dataset.note = params[0];
      return editor(el, params[0]);
    }
    el.dataset.note = '';
    const all = db.all('notes');
    const folders = [...new Set(all.map((n) => n.folder).filter(Boolean))].sort();
    const notes = all
      .filter((n) => !st.folder || n.folder === st.folder)
      .filter((n) => !st.q || normalize(`${n.title} ${n.body} ${n.folder}`).includes(normalize(st.q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b._updated - a._updated);

    el.innerHTML = `<div class="view">
      ${sectionHead('Notas', 'Ideas, listas, apuntes y recordatorios', `<a class="btn primary" href="#/notas/nueva">${icon('plus')} Nueva nota</a>`)}
      <section class="card filters"><input type="search" data-q value="${esc(st.q)}" placeholder="Buscar notas…" aria-label="Buscar notas"></section>
      ${folders.length ? `<div class="chips">${['', ...folders].map((f) => `<button class="chip ${st.folder === f ? 'on' : ''}" data-folder="${esc(f)}">${f ? esc(f) : 'Todas'}</button>`).join('')}</div>` : ''}
      ${notes.length ? `<div class="notes-grid">${notes.map((n) => `<article class="card note-card" data-note="${esc(n.id)}" style="--nc:${esc(n.color || 'transparent')}" tabindex="0">
        <div class="row-between"><h3>${n.pinned ? icon('pin', 'pin') : ''}${esc(n.title || 'Sin título')}</h3></div>
        <div class="note-body">${renderBody(n.body, 10)}</div>
        <div class="muted small">${n.folder ? esc(n.folder) + ' · ' : ''}${fmtDate(new Date(n._updated).toISOString().slice(0, 10), { short: true })}</div>
      </article>`).join('')}</div>`
        : `<section class="card">${empty(st.q || st.folder ? 'No hay notas con este filtro.' : 'Todavía no tenés notas.', st.q || st.folder ? '' : `<a class="btn primary small" href="#/notas/nueva">${icon('plus')} Crear nota</a>`)}</section>`}
    </div>`;

    const root = el.querySelector('.view');
    const inp = root.querySelector('[data-q]');
    inp.addEventListener('input', () => { st.q = inp.value; const pos = inp.selectionStart; this.render(el, params); const n = el.querySelector('[data-q]'); n.focus(); n.setSelectionRange(pos, pos); });
    root.querySelectorAll('[data-folder]').forEach((b) => (b.onclick = () => { st.folder = b.dataset.folder; this.render(el, params); }));
    root.querySelectorAll('[data-note]').forEach((c) => {
      c.onclick = (e) => {
        const chk = e.target.closest('[data-line]');
        if (chk) { e.stopPropagation(); toggleLine(c.dataset.note, Number(chk.dataset.line)); return; }
        go(`#/notas/${c.dataset.note}`);
      };
      c.onkeydown = (e) => e.key === 'Enter' && go(`#/notas/${c.dataset.note}`);
    });
  },
};
