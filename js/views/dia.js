import { go, replacePath } from '../nav.js';
import * as db from '../db.js';
import * as model from '../model.js';
import { icon, ring, sectionHead, empty } from '../ui.js';
import { esc, today, fmtDate, addDays, pct, debounce, relDays, daysBetween } from '../util.js';
import { taskRow, wireTasks, eventRow } from './parts.js';
import { taskForm, eventForm } from './forms.js';
import { dailyBlock, wireDaily, dayDoc } from './inicio.js';
import { classesOn, classRow } from './facultad.js';

let filter = 'todas';

export default {
  render(el, params) {
    const d = /^\d{4}-\d\d-\d\d$/.test(params[0] || '') ? params[0] : today();
    const all = model.tasksOn(d);
    const timed = all.filter((t) => t.start);
    const untimed = all.filter((t) => !t.start);
    const doneN = all.filter((t) => model.isDoneOn(t, d)).length;
    const events = model.eventsOn(d);
    const classes = classesOn(d);
    const show = (t) => filter === 'todas' || (filter === 'hechas' ? model.isDoneOn(t, d) : !model.isDoneOn(t, d));
    const doc = dayDoc(d);
    const rel = daysBetween(today(), d);

    el.innerHTML = `<div class="view">
      ${sectionHead('Mi día', `${fmtDate(d, { year: true })}${Math.abs(rel) <= 1 ? ` · ${relDays(rel)}` : ''}`,
        `<a class="icon-btn" href="#/dia/${addDays(d, -1)}" aria-label="Día anterior">${icon('left')}</a>
         ${d !== today() ? `<a class="btn ghost small" href="#/dia">Hoy</a>` : ''}
         <input type="date" class="date-jump" value="${d}" aria-label="Ir a fecha">
         <a class="icon-btn" href="#/dia/${addDays(d, 1)}" aria-label="Día siguiente">${icon('right')}</a>`)}

      <div class="grid-2">
        <div class="col">
          <section class="card">
            <div class="today-progress">
              ${ring(pct(doneN, all.length), 58)}
              <div><strong>${doneN} de ${all.length}</strong> completadas<br><span class="muted small">${all.length - doneN} pendiente${all.length - doneN === 1 ? '' : 's'}</span></div>
            </div>
            <div class="seg" role="tablist">
              ${['todas', 'pendientes', 'hechas'].map((f) => `<button role="tab" aria-selected="${filter === f}" data-filter="${f}">${f === 'todas' ? 'Todas' : f === 'pendientes' ? 'Pendientes' : 'Realizadas'}</button>`).join('')}
            </div>
          </section>

          ${classes.length ? `<section class="card"><h3 class="card-title">Clases</h3><ul class="list classes">${classes.map(classRow).join('')}</ul></section>` : ''}
          ${events.length ? `<section class="card"><h3 class="card-title">Eventos</h3><ul class="list ev-list">${events.map((e) => eventRow(e, d)).join('')}</ul></section>` : ''}

          <section class="card">
            <div class="card-head"><h3 class="card-title">Horarios y actividades</h3><button class="btn small primary" data-add>${icon('plus')} Agregar</button></div>
            ${timed.filter(show).length ? `<ul class="list tasks timeline">${timed.filter(show).map((t) => taskRow(t, d, { showNotes: true })).join('')}</ul>` : `<p class="muted small">${timed.length ? 'Nada en este filtro.' : 'Sin actividades con horario.'}</p>`}
          </section>

          <section class="card">
            <h3 class="card-title">Tareas del día</h3>
            ${untimed.filter(show).length ? `<ul class="list tasks">${untimed.filter(show).map((t) => taskRow(t, d, { showNotes: true })).join('')}</ul>` : `<p class="muted small">${untimed.length ? 'Nada en este filtro.' : 'Sin tareas para este día.'}</p>`}
            <form class="quick-line" data-quick><input placeholder="Agregar tarea rápida y Enter" aria-label="Tarea rápida"><button class="icon-btn" aria-label="Agregar">${icon('plus')}</button></form>
          </section>
        </div>
        <div class="col">
          ${dailyBlock(d)}
          <section class="card">
            <h3 class="card-title">Notas del día</h3>
            <textarea class="inline-area" data-daynote rows="6" placeholder="Algo que quieras recordar de hoy…" aria-label="Notas del día">${esc(doc.notes || '')}</textarea>
            <p class="muted small">Se guarda solo mientras escribís.</p>
          </section>
          <section class="card">
            <button class="btn ghost block" data-add-event>${icon('event')} Agregar evento este día</button>
          </section>
        </div>
      </div>
    </div>`;

    const root = el.querySelector('.view');
    wireTasks(root);
    wireDaily(root, d);
    root.querySelector('.date-jump').onchange = (e) => e.target.value && go(`#/dia/${e.target.value}`);
    root.querySelectorAll('[data-filter]').forEach((b) => (b.onclick = () => { filter = b.dataset.filter; this.render(el, params); }));
    root.querySelector('[data-add]').onclick = () => taskForm({}, { date: d, start: '09:00' });
    root.querySelector('[data-add-event]').onclick = () => eventForm({}, { date: d });
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
    root.querySelector('[data-quick]').onsubmit = async (e) => {
      e.preventDefault();
      const inp = e.target.querySelector('input');
      const title = inp.value.trim();
      if (!title) return;
      inp.value = '';
      await db.save('tasks', { title, date: d, priority: 'media', status: 'pendiente', repeat: 'none' });
    };
    const note = root.querySelector('[data-daynote]');
    const saveNote = debounce(() => db.save('daily', { ...dayDoc(d), notes: note.value }), 500);
    note.addEventListener('input', saveNote);
    note.addEventListener('blur', saveNote);
  },
};
