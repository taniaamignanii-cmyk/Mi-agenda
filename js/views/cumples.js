import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty } from '../ui.js';
import { esc, today, MESES, cap } from '../util.js';
import { eventForm } from './forms.js';
import { eventCard } from './eventos.js';

export default {
  render(el) {
    const t0 = today();
    const list = model.upcomingEvents(400, t0).filter((e) => e.type === 'cumpleanos');
    const all = db.all('events').filter((e) => e.type === 'cumpleanos');
    const byMonth = {};
    for (const e of all) (byMonth[Number(e.date.slice(5, 7)) - 1] ||= []).push(e);

    el.innerHTML = `<div class="view">
      ${sectionHead('Cumpleaños', 'Que no se te pase ninguno', `<button class="btn primary" data-new>${icon('plus')} Agregar</button>`)}
      <section class="card">
        <h3 class="card-title">Próximos cumpleaños</h3>
        ${list.length ? `<ul class="list events">${list.slice(0, 8).map((e) => eventCard(e, t0)).join('')}</ul>` : empty('Todavía no agregaste cumpleaños.', `<button class="btn ghost small" data-new>${icon('cake')} Agregar cumpleaños</button>`)}
      </section>
      ${all.length ? `<section class="card">
        <h3 class="card-title">Por mes</h3>
        <div class="bday-months">${MESES.map((m, i) => `<div class="bday-month"><h4>${cap(m)}</h4>${(byMonth[i] || []).sort((a, b) => a.date.slice(8).localeCompare(b.date.slice(8))).map((e) => `<button class="bday" data-event="${esc(e.id)}"><span>${Number(e.date.slice(8))}</span>${esc(e.title)}</button>`).join('') || '<span class="muted small">—</span>'}</div>`).join('')}</div>
      </section>` : ''}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => eventForm({}, { type: 'cumpleanos', remindDays: 3, important: true })));
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
  },
};
