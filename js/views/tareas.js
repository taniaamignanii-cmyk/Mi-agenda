import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty } from '../ui.js';
import { esc, today, fmtDate, addDays, normalize, weekStart } from '../util.js';
import { taskRow, wireTasks } from './parts.js';
import { taskForm } from './forms.js';

const st = { tab: 'pendiente', q: '', pri: '', cat: '', list: '', when: '', group: true };

function nextDate(t) {
  if (!model.isRepeating(t)) return t.date;
  let d = today() > t.date ? today() : t.date;
  for (let i = 0; i < 400; i++) {
    if (model.occursOn(t, d) && !model.isDoneOn(t, d)) return d;
    d = addDays(d, 1);
  }
  return null;
}

export default {
  render(el) {
    const p = model.prefs();
    const all = db.all('tasks');
    const lists = [...new Set(all.map((t) => t.list).filter(Boolean))].sort();
    const t0 = today();
    const ws = weekStart(t0);
    const match = (t) => {
      if (st.q && !normalize([t.title, t.notes, t.list, ...(t.subtasks || []).map((s) => s.text)].join(' ')).includes(normalize(st.q))) return false;
      if (st.pri && t.priority !== st.pri) return false;
      if (st.cat && t.categoryId !== st.cat) return false;
      if (st.list && t.list !== st.list) return false;
      const nd = t._next;
      if (st.when === 'hoy' && nd !== t0) return false;
      if (st.when === 'semana' && !(nd && nd >= ws && nd <= addDays(ws, 6))) return false;
      if (st.when === 'atrasadas' && !(nd && nd < t0)) return false;
      if (st.when === 'sinfecha' && t.date) return false;
      return true;
    };

    let body = '';
    if (st.tab === 'hecha') {
      // Historial: tareas completadas y cada vez que se cumplió una repetida
      const hist = [];
      for (const t of all) {
        if (model.isRepeating(t)) for (const [d, at] of Object.entries(t.doneDates || {})) hist.push({ t, d, at: typeof at === 'string' ? at : d });
        else if (t.status === 'hecha') hist.push({ t, d: t.date, at: t.completedAt || t.date || '' });
      }
      const rows = hist.filter((h) => match({ ...h.t, _next: h.d })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      body = rows.length ? `<ul class="list tasks">${rows.slice(0, 300).map((h) => taskRow(h.t, model.isRepeating(h.t) ? h.d : null, { showDate: true, expandSubs: false, noMove: true }).replace('<div class="task-meta">', `<div class="task-meta"><span>Completada ${h.at ? fmtDate(String(h.at).slice(0, 10), { short: true }) : ''}</span>`)).join('')}</ul>`
        : empty('Todavía no hay tareas completadas con estos filtros.');
    } else {
      const rows = all
        .map((t) => ({ ...t, _next: nextDate(t) }))
        .filter((t) => (model.isRepeating(t) ? st.tab === 'pendiente' && t._next : t.status === st.tab || (st.tab === 'pendiente' && !t.status)))
        .filter(match)
        .sort((a, b) => (a._next || '9999').localeCompare(b._next || '9999') || model.sortByPriority(a, b));
      if (!rows.length) body = empty(all.length ? 'No hay tareas con estos filtros.' : 'Todavía no creaste tareas.', `<button class="btn primary small" data-new>${icon('plus')} Nueva tarea</button>`);
      else if (st.group) {
        const groups = {};
        for (const t of rows) (groups[t.list || 'Sin lista'] ||= []).push(t);
        body = Object.entries(groups).sort(([a], [b]) => (a === 'Sin lista') - (b === 'Sin lista') || a.localeCompare(b))
          .map(([g, ts]) => `<h4 class="group-title">${esc(g)} <span class="muted">${ts.length}</span></h4><ul class="list tasks">${ts.map((t) => taskRow(t, model.isRepeating(t) ? t._next : null, { showDate: true, expandSubs: true })).join('')}</ul>`).join('');
      } else body = `<ul class="list tasks">${rows.map((t) => taskRow(t, model.isRepeating(t) ? t._next : null, { showDate: true })).join('')}</ul>`;
    }

    const counts = {
      pendiente: all.filter((t) => model.isRepeating(t) || t.status === 'pendiente' || !t.status).length,
      progreso: all.filter((t) => !model.isRepeating(t) && t.status === 'progreso').length,
    };

    el.innerHTML = `<div class="view">
      ${sectionHead('Mis tareas', 'Todo lo que tenés que hacer, en un solo lugar', `<button class="btn primary" data-new>${icon('plus')} Nueva</button>`)}
      <div class="seg wide" role="tablist">
        <button role="tab" data-tab="pendiente" aria-selected="${st.tab === 'pendiente'}">Pendientes <span class="count">${counts.pendiente}</span></button>
        <button role="tab" data-tab="progreso" aria-selected="${st.tab === 'progreso'}">En progreso <span class="count">${counts.progreso}</span></button>
        <button role="tab" data-tab="hecha" aria-selected="${st.tab === 'hecha'}">Historial</button>
      </div>
      <section class="card filters">
        <input type="search" data-f="q" value="${esc(st.q)}" placeholder="Buscar tareas…" aria-label="Buscar tareas">
        <select data-f="when" aria-label="Cuándo"><option value="">Cualquier fecha</option><option value="hoy" ${st.when === 'hoy' ? 'selected' : ''}>Hoy</option><option value="semana" ${st.when === 'semana' ? 'selected' : ''}>Esta semana</option><option value="atrasadas" ${st.when === 'atrasadas' ? 'selected' : ''}>Atrasadas</option><option value="sinfecha" ${st.when === 'sinfecha' ? 'selected' : ''}>Sin fecha</option></select>
        <select data-f="pri" aria-label="Prioridad"><option value="">Toda prioridad</option>${model.PRIORITIES.map((x) => `<option value="${x.value}" ${st.pri === x.value ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
        <select data-f="cat" aria-label="Categoría"><option value="">Toda categoría</option>${p.taskCats.map((c) => `<option value="${esc(c.id)}" ${st.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        ${lists.length ? `<select data-f="list" aria-label="Lista"><option value="">Todas las listas</option>${lists.map((l) => `<option ${st.list === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : ''}
        <label class="toggle"><input type="checkbox" data-f="group" ${st.group ? 'checked' : ''}> Agrupar por lista</label>
        <a class="link-more" href="#/ajustes">Editar categorías</a>
      </section>
      <section class="card">${body}</section>
    </div>`;

    const root = el.querySelector('.view');
    wireTasks(root);
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => taskForm({})));
    root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { st.tab = b.dataset.tab; this.render(el); }));
    root.querySelectorAll('[data-f]').forEach((inp) => {
      const k = inp.dataset.f;
      const ev = inp.type === 'search' ? 'input' : 'change';
      inp.addEventListener(ev, () => {
        st[k] = inp.type === 'checkbox' ? inp.checked : inp.value;
        const pos = inp.selectionStart;
        this.render(el);
        if (k === 'q') { const n = el.querySelector('[data-f="q"]'); n.focus(); n.setSelectionRange(pos, pos); }
      });
    });
  },
};
