// Piezas de interfaz compartidas: fila de tarea, mini calendario, etc.

import * as db from '../db.js';
import * as model from '../model.js';
import { icon, openModal, toast } from '../ui.js';
import { esc, fmtDate, addDays, today, parseYmd, daysInMonth, ymd, DIAS_CORTOS } from '../util.js';
import { taskForm } from './forms.js';

const PRI_LABEL = { alta: 'Alta', media: 'Media', baja: 'Baja' };

export function taskRow(t, date, opts = {}) {
  const done = date ? model.isDoneOn(t, date) : t.status === 'hecha';
  const cat = model.catById(t.categoryId);
  const subs = t.subtasks || [];
  const subDone = subs.filter((s) => s.done).length;
  const time = t.start ? `${t.start}${t.end ? '–' + t.end : ''}` : '';
  return `<li class="task ${done ? 'done' : ''} pri-${t.priority || 'media'}" data-task="${esc(t.id)}" data-date="${esc(date || '')}" style="--cat:${cat?.color || 'var(--line)'}">
    <button class="check" data-act="toggle" aria-label="${done ? 'Marcar como pendiente' : 'Marcar como completada'}" aria-pressed="${done}">${icon('check')}</button>
    <div class="task-main" data-act="edit">
      <div class="task-title">${esc(t.title)}</div>
      <div class="task-meta">
        ${time ? `<span>${icon('clock')}${time}</span>` : ''}
        ${opts.showDate && t.date ? `<span>${fmtDate(t.date, { short: true })}</span>` : ''}
        ${cat ? `<span class="cat-dot">${esc(cat.name)}</span>` : ''}
        ${t.priority === 'alta' ? `<span class="pri">${icon('flag')}${PRI_LABEL[t.priority]}</span>` : ''}
        ${t.status === 'progreso' && !done ? '<span class="tag soft">En progreso</span>' : ''}
        ${model.isRepeating(t) ? `<span title="Se repite">${icon('repeat')}</span>` : ''}
        ${subs.length ? `<span>${subDone}/${subs.length} subtareas</span>` : ''}
        ${t.list ? `<span class="tag soft">${esc(t.list)}</span>` : ''}
      </div>
      ${subs.length && opts.expandSubs !== false ? `<ul class="subs">${subs.map((s) => `<li><button class="mini-check ${s.done ? 'on' : ''}" data-act="sub" data-sub="${esc(s.id)}" aria-label="${esc(s.text)}">${icon('check')}</button><span class="${s.done ? 'strike' : ''}">${esc(s.text)}</span></li>`).join('')}</ul>` : ''}
      ${t.notes && opts.showNotes ? `<p class="task-notes">${esc(t.notes)}</p>` : ''}
    </div>
    ${opts.noMove ? '' : `<button class="icon-btn" data-act="move" aria-label="Reprogramar">${icon('arrowRight')}</button>`}
  </li>`;
}

// Un solo manejador para todas las filas de tareas de un contenedor
export function wireTasks(root) {
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const li = btn.closest('[data-task]');
    if (!li) return;
    const t = db.get('tasks', li.dataset.task);
    if (!t) return;
    const date = li.dataset.date || t.date || today();
    const act = btn.dataset.act;
    if (act === 'toggle') {
      const willBeDone = !(li.dataset.date ? model.isDoneOn(t, date) : t.status === 'hecha');
      li.classList.toggle('done', willBeDone);
      await model.setDone(t, date, willBeDone);
      if (willBeDone) toast('¡Completada!', 'ok', { label: 'Deshacer', fn: () => model.setDone(t, date, false) });
    } else if (act === 'sub') {
      const subtasks = (t.subtasks || []).map((s) => (s.id === btn.dataset.sub ? { ...s, done: !s.done } : s));
      await db.save('tasks', { ...t, subtasks });
    } else if (act === 'edit') {
      taskForm(t);
    } else if (act === 'move') {
      moveDialog(t, date);
    }
  });
}

export function moveDialog(t, fromDate) {
  const opts = [
    ['Mañana', addDays(today(), 1)],
    ['Pasado mañana', addDays(today(), 2)],
    ['En una semana', addDays(fromDate > today() ? fromDate : today(), 7)],
  ];
  openModal({
    title: 'Reprogramar',
    body: `<p class="muted">${esc(t.title)}${model.isRepeating(t) ? ' · se mueve solo esta vez' : ''}</p>
      <div class="stack">${opts.map(([l, d]) => `<button class="btn ghost block" data-d="${d}">${l} · ${fmtDate(d, { short: true })}</button>`).join('')}
      <label class="field"><span>Otra fecha</span><input type="date" id="mv-date" value="${fromDate}"></label></div>`,
    footer: '<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="mv-ok">Mover</button>',
    onMount: (m, close) => {
      const go = async (d) => {
        if (!d) return;
        await model.reschedule(t, fromDate, d);
        close();
        toast(`Movida al ${fmtDate(d, { weekday: false })}`);
      };
      m.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => go(b.dataset.d)));
      m.querySelector('#mv-ok').onclick = () => go(m.querySelector('#mv-date').value);
    },
  });
}

// Mini calendario mensual (Inicio y Mi mes usan la misma lógica)
export function monthGrid(month, { selected, onDayHref = (d) => `#/dia/${d}`, busy = () => 0, dots = () => [] } = {}) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = daysInMonth(y, m - 1);
  const t = today();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="cal-cell empty"></span>';
  for (let d = 1; d <= n; d++) {
    const ds = ymd(new Date(y, m - 1, d));
    const b = busy(ds);
    const ds2 = dots(ds).slice(0, 4);
    cells += `<a class="cal-cell ${ds === t ? 'today' : ''} ${ds === selected ? 'sel' : ''} ${b >= 4 ? 'busy3' : b >= 2 ? 'busy2' : b ? 'busy1' : ''}" href="${onDayHref(ds)}" data-day="${ds}" aria-label="${fmtDate(ds)}${b ? `, ${b} cosas` : ''}">
      <span class="num">${d}</span><span class="dots">${ds2.map((c) => `<i style="background:${c}"></i>`).join('')}</span></a>`;
  }
  return `<div class="cal"><div class="cal-head">${DIAS_CORTOS.map((d) => `<span>${d}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div>`;
}

// Cuánto hay en un día (para marcar días ocupados) y colores de puntos
export function dayLoad(d) {
  const tasks = model.tasksOn(d);
  const events = model.eventsOn(d);
  const dots = [
    ...events.map((e) => (e.type === 'cumpleanos' ? 'var(--accent2)' : 'var(--accent)')),
    ...tasks.map((t) => model.catById(t.categoryId)?.color || 'var(--muted)'),
  ];
  return { n: tasks.length + events.length, dots };
}

export function eventRow(e, date) {
  const d = date || e.next || e.date;
  const age = e.type === 'cumpleanos' ? model.ageOn(e, d) : null;
  return `<li class="ev-row" data-event="${esc(e.id)}">
    <span class="ev-badge t-${esc(e.type)}">${icon(e.type === 'cumpleanos' ? 'cake' : 'event')}</span>
    <div class="grow"><div class="task-title">${e.type === 'cumpleanos' ? 'Cumpleaños de ' : ''}${esc(e.title)}${age ? ` <span class="muted">(${age})</span>` : ''}</div>
    <div class="task-meta">${e.time ? `<span>${icon('clock')}${esc(e.time)}</span>` : ''}<span>${esc(model.eventTypeLabel(e.type))}</span>${e.location ? `<span>${esc(e.location)}</span>` : ''}</div></div>
  </li>`;
}
