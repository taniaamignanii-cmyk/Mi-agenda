import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead } from '../ui.js';
import { today, fmtDate, fmtMonth, addMonths, ym } from '../util.js';
import { monthGrid, dayLoad, taskRow, wireTasks, eventRow } from './parts.js';
import { taskForm, eventForm } from './forms.js';

export default {
  render(el, params) {
    const month = /^\d{4}-\d\d$/.test(params[0] || '') ? params[0] : ym(new Date());
    const sel = /^\d{4}-\d\d-\d\d$/.test(params[1] || '') && params[1].startsWith(month) ? params[1] : (today().startsWith(month) ? today() : month + '-01');
    const tasks = model.tasksOn(sel);
    const events = model.eventsOn(sel);
    let busyDays = 0;
    const loadCache = {};
    const load = (d) => (loadCache[d] ||= dayLoad(d));
    const [y, m] = month.split('-').map(Number);
    for (let i = 1; i <= new Date(y, m, 0).getDate(); i++) if (load(`${month}-${String(i).padStart(2, '0')}`).n) busyDays++;

    el.innerHTML = `<div class="view">
      ${sectionHead('Mi mes', fmtMonth(month),
        `<a class="icon-btn" href="#/mes/${addMonths(month + '-01', -1).slice(0, 7)}" aria-label="Mes anterior">${icon('left')}</a>
         ${month !== ym(new Date()) ? `<a class="btn ghost small" href="#/mes">Hoy</a>` : ''}
         <a class="icon-btn" href="#/mes/${addMonths(month + '-01', 1).slice(0, 7)}" aria-label="Mes siguiente">${icon('right')}</a>`)}
      <div class="grid-month">
        <section class="card">
          ${monthGrid(month, { selected: sel, onDayHref: (d) => `#/mes/${month}/${d}`, busy: (d) => load(d).n, dots: (d) => load(d).dots })}
          <p class="muted small cal-legend"><span class="busy-sample"></span> Más color = día más ocupado · ${busyDays} día${busyDays === 1 ? '' : 's'} con actividades</p>
        </section>
        <section class="card">
          <div class="card-head"><h3 class="card-title">${fmtDate(sel)}</h3><a class="link-more" href="#/dia/${sel}">Abrir día ${icon('right')}</a></div>
          ${events.length ? `<ul class="list ev-list">${events.map((e) => eventRow(e, sel)).join('')}</ul>` : ''}
          ${tasks.length ? `<ul class="list tasks">${tasks.map((t) => taskRow(t, sel, { expandSubs: false })).join('')}</ul>` : ''}
          ${!events.length && !tasks.length ? '<p class="muted small">No hay nada agendado este día.</p>' : ''}
          <div class="btn-row">
            <button class="btn small primary" data-new="evento">${icon('plus')} Evento</button>
            <button class="btn small ghost" data-new="tarea">${icon('plus')} Tarea</button>
            <button class="btn small ghost" data-new="recordatorio">${icon('bell')} Recordatorio</button>
            <button class="btn small ghost" data-new="cumpleanos">${icon('cake')} Cumpleaños</button>
            <button class="btn small ghost" data-new="importante">${icon('star')} Fecha importante</button>
          </div>
        </section>
      </div>
    </div>`;

    const root = el.querySelector('.view');
    wireTasks(root);
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.new;
      if (k === 'tarea') return taskForm({}, { date: sel });
      if (k === 'cumpleanos') return eventForm({}, { type: 'cumpleanos', date: sel, remindDays: 3, important: true });
      if (k === 'importante') return eventForm({}, { type: 'importante', date: sel, important: true });
      if (k === 'recordatorio') return eventForm({}, { type: 'recordatorio', date: sel, remindDays: 0 });
      eventForm({}, { date: sel });
    }));
  },
};
