import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty } from '../ui.js';
import { esc, today, fmtDate, daysBetween, relDays } from '../util.js';
import { eventForm } from './forms.js';

let typeFilter = '';
let showPast = false;

export function eventCard(e, t0) {
  const n = daysBetween(t0, e.next);
  const age = e.type === 'cumpleanos' ? model.ageOn(e, e.next) : null;
  return `<li class="event-card" data-event="${esc(e.id)}">
    <div class="ev-date"><span class="d">${Number(e.next.slice(8))}</span><span class="m">${fmtDate(e.next, { weekday: false }).split(' de ')[1].slice(0, 3)}</span></div>
    <div class="grow">
      <div class="task-title">${e.type === 'cumpleanos' ? 'Cumpleaños de ' : ''}${esc(e.title)}${age ? ` <span class="muted">· cumple ${age}</span>` : ''}</div>
      <div class="task-meta"><span class="tag soft">${esc(model.eventTypeLabel(e.type))}</span>${e.time ? `<span>${icon('clock')}${esc(e.time)}</span>` : ''}${e.location ? `<span>${esc(e.location)}</span>` : ''}${e.endDate ? `<span>hasta ${fmtDate(e.endDate, { short: true })}</span>` : ''}${e.yearly ? `<span>${icon('repeat')}anual</span>` : ''}</div>
      ${e.notes ? `<p class="task-notes">${esc(e.notes)}</p>` : ''}
    </div>
    <div class="ev-count ${n <= 3 ? 'soon' : ''}">${n <= 1 ? relDays(n) : `<strong>${n}</strong><span>días</span>`}</div>
  </li>`;
}

export default {
  render(el) {
    const t0 = today();
    const upcoming = model.upcomingEvents(3650, t0).filter((e) => !typeFilter || e.type === typeFilter);
    const past = db.all('events').filter((e) => !e.yearly && (e.endDate || e.date) < t0 && (!typeFilter || e.type === typeFilter)).sort((a, b) => b.date.localeCompare(a.date));
    const types = [...new Set(db.all('events').map((e) => e.type))];

    el.innerHTML = `<div class="view">
      ${sectionHead('Eventos', 'Reuniones, viajes, turnos, celebraciones y fechas importantes', `<button class="btn primary" data-new>${icon('plus')} Nuevo evento</button>`)}
      ${types.length > 1 ? `<div class="chips">${['', ...types].map((t) => `<button class="chip ${typeFilter === t ? 'on' : ''}" data-type="${t}">${t ? esc(model.eventTypeLabel(t)) : 'Todos'}</button>`).join('')}</div>` : ''}
      <section class="card">
        <h3 class="card-title">Próximos</h3>
        ${upcoming.length ? `<ul class="list events">${upcoming.map((e) => eventCard(e, t0)).join('')}</ul>` : empty('No hay eventos próximos.', `<button class="btn ghost small" data-new>${icon('plus')} Agregar evento</button>`)}
      </section>
      <p class="muted small center">Tip: abrí un evento y tocá “Calendario” para sumarlo al calendario de tu iPhone con aviso.</p>
      ${past.length ? `<section class="card">
        <button class="btn link" data-past>${showPast ? 'Ocultar' : 'Ver'} eventos pasados (${past.length})</button>
        ${showPast ? `<ul class="list events">${past.map((e) => eventCard({ ...e, next: e.date }, t0)).join('')}</ul>` : ''}
      </section>` : ''}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => eventForm({}, { important: false })));
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
    root.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => { typeFilter = b.dataset.type; this.render(el); }));
    root.querySelector('[data-past]')?.addEventListener('click', () => { showPast = !showPast; this.render(el); });
  },
};
