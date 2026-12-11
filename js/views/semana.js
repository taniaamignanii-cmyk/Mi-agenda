import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, progressBar } from '../ui.js';
import { esc, today, fmtDate, addDays, weekStart, pct, uid, DIAS, cap } from '../util.js';
import { taskRow, wireTasks, eventRow } from './parts.js';
import { taskForm, eventForm } from './forms.js';
import { classesOn, classRow } from './facultad.js';

const weekDoc = (ws) => db.get('weekly', 'wk-' + ws) || { id: 'wk-' + ws, start: ws, objectives: [] };

export default {
  render(el, params) {
    const ws = weekStart(/^\d{4}-\d\d-\d\d$/.test(params[0] || '') ? params[0] : today());
    const days = [...Array(7)].map((_, i) => addDays(ws, i));
    const t0 = today();
    let total = 0, done = 0;
    const perDay = days.map((d) => {
      const tasks = model.tasksOn(d);
      total += tasks.length;
      done += tasks.filter((t) => model.isDoneOn(t, d)).length;
      return { d, tasks, events: model.eventsOn(d), classes: classesOn(d) };
    });
    const overdue = model.overdueTasks(ws);
    const undated = db.all('tasks').filter((t) => !t.date && t.status !== 'hecha').sort(model.sortByPriority);
    const wd = weekDoc(ws);
    const objs = wd.objectives || [];
    const cats = model.prefs().taskCats;

    el.innerHTML = `<div class="view">
      ${sectionHead('Mi semana', `${fmtDate(ws, { weekday: false })} al ${fmtDate(addDays(ws, 6), { weekday: false })}`,
        `<a class="icon-btn" href="#/semana/${addDays(ws, -7)}" aria-label="Semana anterior">${icon('left')}</a>
         ${ws !== weekStart(t0) ? `<a class="btn ghost small" href="#/semana">Esta semana</a>` : ''}
         <a class="icon-btn" href="#/semana/${addDays(ws, 7)}" aria-label="Semana siguiente">${icon('right')}</a>`)}

      <div class="week-top">
        <section class="card">
          <h3 class="card-title">Progreso de la semana</h3>
          ${progressBar(pct(done, total), 'Progreso semanal')}
          <p class="muted small">${done} de ${total} tareas y actividades completadas (${pct(done, total)}%)</p>
          <div class="legend">${cats.map((c) => `<span class="cat-dot" style="--cat:${c.color}">${esc(c.name)}</span>`).join('')}</div>
        </section>
        <section class="card">
          <h3 class="card-title">Objetivos de la semana</h3>
          <ul class="list objs">${objs.map((o) => `<li class="pri-row ${o.done ? 'done' : ''}"><button class="check" data-obj="${esc(o.id)}" aria-pressed="${!!o.done}" aria-label="Cumplido">${icon('check')}</button><span class="grow">${esc(o.text)}</span><button class="icon-btn" data-obj-rm="${esc(o.id)}" aria-label="Quitar">${icon('x')}</button></li>`).join('')}</ul>
          <form class="quick-line" data-obj-add><input placeholder="Nuevo objetivo semanal" aria-label="Nuevo objetivo semanal"><button class="icon-btn" aria-label="Agregar">${icon('plus')}</button></form>
        </section>
      </div>

      <div class="week-grid">
        ${perDay.map(({ d, tasks, events, classes }) => `
          <section class="card day-col ${d === t0 ? 'is-today' : ''}">
            <div class="card-head"><a class="day-name" href="#/dia/${d}"><span>${cap(DIAS[(new Date(d + 'T12:00').getDay() + 6) % 7])}</span><strong>${Number(d.slice(8))}</strong></a>
              <button class="icon-btn" data-add="${d}" aria-label="Agregar el ${fmtDate(d)}">${icon('plus')}</button></div>
            ${classes.length ? `<ul class="list classes">${classes.map(classRow).join('')}</ul>` : ''}
            ${events.length ? `<ul class="list ev-list">${events.map((e) => eventRow(e, d)).join('')}</ul>` : ''}
            ${tasks.length ? `<ul class="list tasks compact">${tasks.map((t) => taskRow(t, d, { expandSubs: false })).join('')}</ul>` : (events.length || classes.length ? '' : '<p class="muted small">Libre</p>')}
            <form class="quick-line" data-quick="${d}"><input placeholder="Tarea rápida" aria-label="Tarea rápida para ${fmtDate(d)}"></form>
          </section>`).join('')}
      </div>

      <section class="card">
        <h3 class="card-title">Pendientes acumulados</h3>
        ${overdue.length || undated.length ? `<ul class="list tasks">${[...overdue, ...undated].map((t) => taskRow(t, null, { showDate: true, expandSubs: false })).join('')}</ul>`
          : '<p class="muted small">No tenés pendientes atrasados. ✨</p>'}
      </section>
    </div>`;

    const root = el.querySelector('.view');
    wireTasks(root);
    root.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => taskForm({}, { date: b.dataset.add })));
    root.querySelectorAll('[data-quick]').forEach((f) => (f.onsubmit = async (e) => {
      e.preventDefault();
      const inp = f.querySelector('input');
      const title = inp.value.trim();
      if (!title) return;
      inp.value = '';
      await db.save('tasks', { title, date: f.dataset.quick, priority: 'media', status: 'pendiente', repeat: 'none' });
    }));
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
    const saveObjs = (objectives) => db.save('weekly', { ...weekDoc(ws), objectives });
    root.querySelector('[data-obj-add]').onsubmit = (e) => {
      e.preventDefault();
      const inp = e.target.querySelector('input');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      saveObjs([...(weekDoc(ws).objectives || []), { id: uid('o'), text, done: false }]);
    };
    root.querySelectorAll('[data-obj]').forEach((b) => (b.onclick = () =>
      saveObjs(weekDoc(ws).objectives.map((o) => (o.id === b.dataset.obj ? { ...o, done: !o.done } : o)))));
    root.querySelectorAll('[data-obj-rm]').forEach((b) => (b.onclick = () =>
      saveObjs(weekDoc(ws).objectives.filter((o) => o.id !== b.dataset.objRm))));
  },
};
