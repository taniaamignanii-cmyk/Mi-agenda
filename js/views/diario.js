import { go, replacePath } from '../nav.js';
import * as db from '../db.js';
import { icon, sectionHead, empty, confirmDialog, toast } from '../ui.js';
import { esc, today, fmtDate, fmtMonth, normalize, debounce } from '../util.js';

const MOODS = ['😊', '😌', '🥰', '😐', '😔', '😣', '😴', '🤩'];
let q = '';

function editor(el, id) {
  const isNew = id === 'nueva';
  let entry = isNew ? { date: today(), title: '', body: '', mood: '' } : db.get('journal', id);
  if (!entry) { go('#/diario'); return; }
  el.innerHTML = `<div class="view journal-edit">
    ${sectionHead(isNew ? 'Nueva entrada' : 'Mi diario', '', `<a class="btn ghost" href="#/diario">${icon('left')} Volver</a>`)}
    <section class="card paper">
      <div class="row-gap wrap">
        <input type="date" data-k="date" value="${esc(entry.date)}" aria-label="Fecha">
        <div class="moods" role="radiogroup" aria-label="Cómo me siento">${MOODS.map((m) => `<button type="button" data-mood="${m}" class="${entry.mood === m ? 'on' : ''}" aria-pressed="${entry.mood === m}">${m}</button>`).join('')}</div>
      </div>
      <input class="inline-input serif big" data-k="title" value="${esc(entry.title)}" placeholder="Título (opcional)" aria-label="Título">
      <textarea class="journal-text" data-k="body" placeholder="Escribí lo que quieras: pensamientos, experiencias, reflexiones…" aria-label="Texto">${esc(entry.body)}</textarea>
      <div class="row-between"><span class="muted small" data-saved>${isNew ? 'Se guarda solo mientras escribís' : 'Guardado'}</span>
        ${!isNew ? `<button class="btn ghost small danger-text" data-del>${icon('trash')} Eliminar</button>` : ''}</div>
    </section>
  </div>`;
  const root = el.querySelector('.view');
  const savedLbl = root.querySelector('[data-saved]');
  const save = debounce(async () => {
    const data = {
      ...(entry.id ? db.get('journal', entry.id) || {} : {}),
      date: root.querySelector('[data-k=date]').value || today(),
      title: root.querySelector('[data-k=title]').value,
      body: root.querySelector('[data-k=body]').value,
      mood: entry.mood || '',
      ...(entry.id ? { id: entry.id } : {}),
    };
    if (!entry.id && !data.title.trim() && !data.body.trim()) return;
    const saved = await db.save('journal', data);
    if (!entry.id) { entry = saved; replacePath(`diario/${saved.id}`); document.querySelector('#main').dataset.entry = saved.id; }
    savedLbl.textContent = 'Guardado ✓';
  }, 500);
  root.querySelectorAll('[data-k]').forEach((i) => { i.addEventListener('input', () => { savedLbl.textContent = 'Guardando…'; save(); }); i.addEventListener('change', save); });
  root.querySelectorAll('[data-mood]').forEach((b) => (b.onclick = () => {
    entry.mood = entry.mood === b.dataset.mood ? '' : b.dataset.mood;
    root.querySelectorAll('[data-mood]').forEach((x) => { x.classList.toggle('on', x.dataset.mood === entry.mood); x.setAttribute('aria-pressed', x.dataset.mood === entry.mood); });
    save();
  }));
  root.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (await confirmDialog('¿Eliminar esta entrada del diario? Vas a poder recuperarla desde Ajustes › Papelera.')) {
      await db.remove('journal', entry.id);
      toast('Entrada eliminada');
      go('#/diario');
    }
  });
  if (isNew) root.querySelector('[data-k=body]').focus();
}

export default {
  render(el, params) {
    if (params[0]) {
      // Si la persona está escribiendo, no redibujamos (evita perder el cursor)
      if (el.querySelector('.journal-edit') && el.dataset.entry === params[0]) return;
      el.dataset.entry = params[0];
      return editor(el, params[0]);
    }
    el.dataset.entry = '';
    const entries = db.all('journal')
      .filter((j) => !q || normalize(`${j.title} ${j.body}`).includes(normalize(q)))
      .sort((a, b) => b.date.localeCompare(a.date) || b._updated - a._updated);
    const groups = {};
    for (const j of entries) (groups[j.date.slice(0, 7)] ||= []).push(j);

    el.innerHTML = `<div class="view">
      ${sectionHead('Mi diario', 'Tu espacio privado para escribir', `<a class="btn primary" href="#/diario/nueva">${icon('plus')} Escribir</a>`)}
      <section class="card filters"><input type="search" data-q value="${esc(q)}" placeholder="Buscar en el diario…" aria-label="Buscar en el diario"></section>
      ${entries.length ? Object.entries(groups).map(([m, js]) => `
        <h4 class="group-title">${fmtMonth(m)}</h4>
        <div class="journal-list">${js.map((j) => `<a class="card journal-card" href="#/diario/${esc(j.id)}">
          <div class="jc-date"><span>${Number(j.date.slice(8))}</span><small>${fmtDate(j.date).split(' ')[0].slice(0, 3)}</small></div>
          <div class="grow"><h3>${j.mood ? j.mood + ' ' : ''}${esc(j.title || 'Sin título')}</h3><p class="muted">${esc((j.body || '').slice(0, 180))}${(j.body || '').length > 180 ? '…' : ''}</p></div></a>`).join('')}</div>`).join('')
        : `<section class="card">${empty(q ? 'No encontré entradas con esa búsqueda.' : 'Todavía no escribiste en tu diario.', q ? '' : `<a class="btn primary small" href="#/diario/nueva">${icon('plus')} Primera entrada</a>`)}</section>`}
    </div>`;
    const inp = el.querySelector('[data-q]');
    inp.addEventListener('input', () => { q = inp.value; const pos = inp.selectionStart; this.render(el, params); const n = el.querySelector('[data-q]'); n.focus(); n.setSelectionRange(pos, pos); });
  },
};
