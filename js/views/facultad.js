// Organizador académico: materias, horario de cursada, exámenes y notas.
import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, openForm, toast, progressBar } from '../ui.js';
import { weekdayMon0, esc, today, fmtDate, daysBetween, relDays, DIAS, DIAS_CORTOS, cap, pct } from '../util.js';
import { taskForm } from './forms.js';
import { taskRow, wireTasks } from './parts.js';

export const SUBJECT_STATUS = [
  { value: 'cursando', label: 'Cursando' },
  { value: 'regular', label: 'Regular (debo el final)' },
  { value: 'promocionada', label: 'Promocionada' },
  { value: 'aprobada', label: 'Aprobada' },
  { value: 'libre', label: 'Libre' },
  { value: 'pendiente', label: 'Por cursar' },
];
export const EXAM_KINDS = ['Parcial', 'Final', 'Recuperatorio', 'Trabajo práctico', 'Oral', 'Coloquio', 'Entrega'];
const statusLabel = (v) => SUBJECT_STATUS.find((s) => s.value === v)?.label.replace(/ \(.*/, '') || 'Cursando';
const SLOTS = 4;

export function subjects() { return db.all('subjects').sort((a, b) => (a.name || '').localeCompare(b.name || '')); }
export function subjectById(id) { return id ? db.get('subjects', id) : null; }
export function exams() { return db.all('events').filter((e) => e.type === 'examen'); }

// Clases de un día según el horario de cada materia que estás cursando
export function classesOn(d) {
  const wd = weekdayMon0(d);
  const out = [];
  for (const s of db.all('subjects')) {
    if (s.status !== 'cursando') continue;
    if (s.from && d < s.from) continue;
    if (s.to && d > s.to) continue;
    for (const sl of s.schedule || []) if (Number(sl.day) === wd) out.push({ subject: s, ...sl });
  }
  return out.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}
export const classRow = (c) => `<li class="class-row" style="--cat:${esc(c.subject.color || 'var(--accent)')}">
  <span class="class-time">${esc(c.start || '')}${c.end ? `<small>${esc(c.end)}</small>` : ''}</span>
  <div class="grow"><div class="task-title">${esc(c.subject.name)}</div><div class="task-meta"><span>Clase</span>${c.place || c.subject.room ? `<span>${esc(c.place || c.subject.room)}</span>` : ''}</div></div></li>`;

export function subjectForm(s = {}) {
  const sched = s.schedule || [];
  const dayOpts = [{ value: '', label: '—' }, ...DIAS.map((d, i) => ({ value: String(i), label: cap(d) }))];
  const slotFields = [];
  for (let i = 0; i < SLOTS; i++) {
    slotFields.push(
      { name: `d${i}`, label: i === 0 ? 'Día de cursada' : `Otro día (${i + 1})`, type: 'select', value: sched[i] ? String(sched[i].day) : '', options: dayOpts, half: true },
      { name: `s${i}`, label: 'Desde', type: 'time', value: sched[i]?.start || '', half: true },
      { name: `e${i}`, label: 'Hasta', type: 'time', value: sched[i]?.end || '', half: true },
      { name: `p${i}`, label: 'Aula / lugar', value: sched[i]?.place || '', half: true },
    );
  }
  openForm({
    title: s.id ? 'Editar materia' : 'Nueva materia',
    fields: [
      { name: 'name', label: 'Materia', required: true, value: s.name },
      { name: 'status', label: 'Estado', type: 'select', value: s.status || 'cursando', options: SUBJECT_STATUS, half: true },
      { name: 'period', label: 'Período', value: s.period, placeholder: 'Ej.: 1.er cuatrimestre 2027', half: true },
      { name: 'professor', label: 'Profesor/a', value: s.professor, half: true },
      { name: 'room', label: 'Aula habitual', value: s.room, half: true },
      { name: 'from', label: 'La cursada empieza', type: 'date', value: s.from, half: true },
      { name: 'to', label: 'La cursada termina', type: 'date', value: s.to, half: true },
      ...slotFields,
      { name: 'grade', label: 'Nota final', type: 'number', value: s.grade ?? '', min: 0, max: 10, step: '0.01', half: true, hint: 'Cuando la apruebes' },
      { name: 'color', label: 'Color', type: 'color', value: s.color || '#7B1E2B' },
      { name: 'notes', label: 'Notas (bibliografía, contacto, condiciones de cursada…)', type: 'textarea', rows: 3, value: s.notes },
    ],
    onSubmit: async (v) => {
      const schedule = [];
      for (let i = 0; i < SLOTS; i++) {
        if (v[`d${i}`] === '') continue;
        if (v[`s${i}`] && v[`e${i}`] && v[`e${i}`] < v[`s${i}`]) throw new Error('En el horario, la hora de fin tiene que ser después de la de inicio');
        schedule.push({ day: Number(v[`d${i}`]), start: v[`s${i}`], end: v[`e${i}`], place: v[`p${i}`] });
      }
      const data = { name: v.name, status: v.status, period: v.period, professor: v.professor, room: v.room, from: v.from, to: v.to, schedule, grade: v.grade, color: v.color, notes: v.notes };
      if (data.grade != null && (data.grade < 0 || data.grade > 10)) throw new Error('La nota tiene que estar entre 0 y 10');
      await db.save('subjects', { ...(s.id ? db.get('subjects', s.id) : {}), ...data });
      toast(s.id ? 'Materia actualizada' : 'Materia agregada');
    },
    onDelete: s.id ? () => db.remove('subjects', s.id) : null,
  });
}

export function examForm(e = {}, defaults = {}) {
  const x = { kind: 'Parcial', remindDays: 7, important: true, ...defaults, ...e };
  const subs = subjects();
  openForm({
    title: e.id ? 'Editar examen' : 'Nuevo examen o entrega',
    fields: [
      { name: 'subjectId', label: 'Materia', type: 'select', value: x.subjectId || subs[0]?.id || '', options: [{ value: '', label: 'Sin materia' }, ...subs.map((s) => ({ value: s.id, label: s.name }))], half: true },
      { name: 'kind', label: 'Tipo', type: 'select', value: x.kind, options: EXAM_KINDS.map((k) => ({ value: k, label: k })), half: true },
      { name: 'date', label: 'Fecha', type: 'date', required: true, value: x.date, half: true },
      { name: 'time', label: 'Hora', type: 'time', value: x.time, half: true },
      { name: 'location', label: 'Aula / lugar', value: x.location, half: true },
      { name: 'remindDays', label: 'Recordarme', type: 'select', value: String(x.remindDays ?? 7), half: true,
        options: [{ value: '-1', label: 'Sin recordatorio' }, { value: '1', label: '1 día antes' }, { value: '3', label: '3 días antes' }, { value: '7', label: '1 semana antes' }, { value: '14', label: '2 semanas antes' }, { value: '21', label: '3 semanas antes' }] },
      { name: 'topics', label: 'Temas que entran', type: 'list', value: x.topics || [], placeholder: 'Agregar tema o unidad' },
      { name: 'grade', label: 'Nota obtenida', type: 'number', value: x.grade ?? '', min: 0, max: 10, step: '0.01', half: true, hint: 'Completala después del examen' },
      { name: 'important', label: 'Mostrar cuenta regresiva en Inicio', type: 'checkbox', value: x.important },
      { name: 'notes', label: 'Notas', type: 'textarea', rows: 2, value: x.notes },
    ],
    onSubmit: async (v) => {
      if (v.grade != null && (v.grade < 0 || v.grade > 10)) throw new Error('La nota tiene que estar entre 0 y 10');
      const sub = subjectById(v.subjectId);
      const title = `${v.kind}${sub ? ' de ' + sub.name : ''}`;
      await db.save('events', { ...(e.id ? db.get('events', e.id) : {}), ...v, type: 'examen', title, remindDays: Number(v.remindDays) });
      toast(e.id ? 'Examen actualizado' : 'Examen agendado');
    },
    onDelete: e.id ? () => db.remove('events', e.id) : null,
  });
}

let tab = 'materias';

export default {
  render(el) {
    const t0 = today();
    const subs = subjects();
    const all = exams();
    const upcoming = all.filter((e) => e.date >= t0).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const past = all.filter((e) => e.date < t0).sort((a, b) => b.date.localeCompare(a.date));
    const passed = subs.filter((s) => ['aprobada', 'promocionada'].includes(s.status));
    const graded = passed.filter((s) => s.grade != null && s.grade !== '');
    const avg = graded.length ? graded.reduce((a, s) => a + Number(s.grade), 0) / graded.length : null;
    const cursando = subs.filter((s) => s.status === 'cursando');
    const next = upcoming[0];
    const tasksBySub = (id) => db.all('tasks').filter((t) => t.subjectId === id && !model.isRepeating(t) && t.status !== 'hecha');

    let body = '';
    if (tab === 'materias') {
      body = subs.length ? `<div class="cards-grid">${subs.map((s) => {
        const ne = upcoming.find((e) => e.subjectId === s.id);
        const pend = tasksBySub(s.id);
        return `<article class="card subject" data-subject="${esc(s.id)}" style="--c:${esc(s.color || 'var(--accent)')}">
          <div class="goal-head"><span class="sub-dot"></span>
            <div class="grow"><span class="tag soft">${esc(statusLabel(s.status))}</span>${s.period ? ` <span class="muted small">${esc(s.period)}</span>` : ''}
              <h3>${esc(s.name)}</h3>
              <p class="muted small">${[s.professor, s.room].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</p></div>
            ${s.grade != null && s.grade !== '' ? `<div class="streak"><strong>${esc(String(s.grade))}</strong><span>nota</span></div>` : ''}
            <button class="icon-btn" data-edit aria-label="Editar">${icon('edit')}</button></div>
          ${(s.schedule || []).length ? `<p class="small">${icon('clock')} ${(s.schedule || []).map((x) => `${cap(DIAS_CORTOS[x.day])} ${esc(x.start || '')}${x.end ? '–' + esc(x.end) : ''}`).join(' · ')}</p>` : ''}
          ${ne ? `<p class="small sub-next">${icon('flag')} ${esc(ne.kind || 'Examen')} · ${fmtDate(ne.date, { weekday: false })} · <strong>${relDays(daysBetween(t0, ne.date))}</strong></p>` : ''}
          ${pend.length ? `<ul class="list tasks compact">${pend.slice(0, 4).map((t) => taskRow(t, null, { showDate: true, expandSubs: false, noMove: true })).join('')}</ul>` : ''}
          <div class="btn-row"><button class="btn ghost small" data-exam>${icon('flag')} Examen</button><button class="btn ghost small" data-task>${icon('plus')} Tarea / TP</button></div>
        </article>`;
      }).join('')}</div>` : `<section class="card">${empty('Agregá las materias que estás cursando con sus días y horarios: después aparecen solas en Mi día y Mi semana.', `<button class="btn primary small" data-new-sub>${icon('plus')} Agregar materia</button>`)}</section>`;
    } else if (tab === 'examenes') {
      const row = (e) => {
        const n = daysBetween(t0, e.date);
        const sub = subjectById(e.subjectId);
        const topics = e.topics || [];
        return `<li class="event-card" data-exam-id="${esc(e.id)}" style="--c:${esc(sub?.color || 'var(--accent)')}">
          <div class="ev-date exam-date"><span class="d">${Number(e.date.slice(8))}</span><span class="m">${fmtDate(e.date, { weekday: false }).split(' de ')[1].slice(0, 3)}</span></div>
          <div class="grow"><div class="task-title">${esc(e.title)}</div>
            <div class="task-meta">${e.time ? `<span>${icon('clock')}${esc(e.time)}</span>` : ''}${e.location ? `<span>${esc(e.location)}</span>` : ''}${topics.length ? `<span>${topics.filter((t) => t.done).length}/${topics.length} temas repasados</span>` : ''}</div>
            ${topics.length && n >= 0 ? `<div class="topics">${topics.map((t) => `<button class="topic ${t.done ? 'on' : ''}" data-topic="${esc(t.id)}">${t.done ? '✓ ' : ''}${esc(t.text)}</button>`).join('')}</div>` : ''}</div>
          <div class="ev-count ${n <= 7 && n >= 0 ? 'soon' : ''}">${e.grade != null && e.grade !== '' ? `<strong>${esc(String(e.grade))}</strong><span>nota</span>` : n < 0 ? '<span>Sin nota</span>' : n <= 1 ? relDays(n) : `<strong>${n}</strong><span>días</span>`}</div>
        </li>`;
      };
      body = `<section class="card"><div class="card-head"><h3 class="card-title">Próximos</h3><button class="btn primary small" data-new-exam>${icon('plus')} Agendar</button></div>
        ${upcoming.length ? `<ul class="list events">${upcoming.map(row).join('')}</ul>` : '<p class="muted small">No tenés exámenes ni entregas agendados.</p>'}</section>
        ${past.length ? `<section class="card"><h3 class="card-title">Rendidos</h3><ul class="list events">${past.map(row).join('')}</ul></section>` : ''}`;
    } else {
      const days = [0, 1, 2, 3, 4, 5];
      const slots = days.map((d) => cursando.flatMap((s) => (s.schedule || []).filter((x) => Number(x.day) === d).map((x) => ({ subject: s, ...x }))).sort((a, b) => (a.start || '').localeCompare(b.start || '')));
      body = cursando.length ? `<div class="timetable">${days.map((d, i) => `<section class="card tt-day ${weekdayMon0(t0) === d ? 'is-today' : ''}"><h4>${cap(DIAS[d])}</h4>
        ${slots[i].length ? slots[i].map((c) => `<button class="tt-class" data-subject-open="${esc(c.subject.id)}" style="--c:${esc(c.subject.color || 'var(--accent)')}"><strong>${esc(c.start || '')}${c.end ? '–' + esc(c.end) : ''}</strong><span>${esc(c.subject.name)}</span>${c.place || c.subject.room ? `<small>${esc(c.place || c.subject.room)}</small>` : ''}</button>`).join('') : '<p class="muted small">Sin clases</p>'}</section>`).join('')}</div>`
        : `<section class="card">${empty('Cuando cargues materias en estado “Cursando” con sus días y horarios, acá ves tu horario semanal.')}</section>`;
    }

    el.innerHTML = `<div class="view">
      ${sectionHead('Facultad', 'Materias, horarios, exámenes y notas', `<button class="btn primary" data-new-sub>${icon('plus')} Materia</button><button class="btn ghost" data-new-exam>${icon('flag')} Examen</button>`)}
      <div class="stats-row">
        <div class="card stat"><span class="muted small">Cursando</span><strong>${cursando.length}</strong></div>
        <div class="card stat"><span class="muted small">Aprobadas</span><strong>${passed.length}${subs.length ? `<small class="muted"> / ${subs.length}</small>` : ''}</strong>${subs.length ? progressBar(pct(passed.length, subs.length)) : ''}</div>
        <div class="card stat"><span class="muted small">Promedio</span><strong>${avg != null ? avg.toFixed(2).replace('.', ',') : '—'}</strong></div>
        <div class="card stat"><span class="muted small">Próximo examen</span><strong class="next-exam">${next ? (daysBetween(t0, next.date) <= 1 ? relDays(daysBetween(t0, next.date)) : `${daysBetween(t0, next.date)} días`) : '—'}</strong>${next ? `<span class="muted small">${esc(next.title)}</span>` : ''}</div>
      </div>
      <div class="seg wide" role="tablist">
        <button role="tab" data-tab="materias" aria-selected="${tab === 'materias'}">Materias</button>
        <button role="tab" data-tab="examenes" aria-selected="${tab === 'examenes'}">Exámenes</button>
        <button role="tab" data-tab="horario" aria-selected="${tab === 'horario'}">Horario</button>
      </div>
      ${body}
    </div>`;

    const root = el.querySelector('.view');
    wireTasks(root);
    root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; this.render(el); }));
    root.querySelectorAll('[data-new-sub]').forEach((b) => (b.onclick = () => subjectForm()));
    root.querySelectorAll('[data-new-exam]').forEach((b) => (b.onclick = () => examForm()));
    root.querySelectorAll('[data-subject-open]').forEach((b) => (b.onclick = () => subjectForm(db.get('subjects', b.dataset.subjectOpen))));
    root.querySelectorAll('[data-subject]').forEach((card) => {
      const s = () => db.get('subjects', card.dataset.subject);
      card.querySelector('[data-edit]').onclick = () => subjectForm(s());
      card.querySelector('[data-exam]').onclick = () => examForm({}, { subjectId: card.dataset.subject });
      card.querySelector('[data-task]').onclick = () => taskForm({}, { subjectId: card.dataset.subject, categoryId: 'estudio', list: s().name });
    });
    root.querySelectorAll('[data-exam-id]').forEach((li) => {
      li.onclick = (ev) => {
        const tb = ev.target.closest('[data-topic]');
        const e = db.get('events', li.dataset.examId);
        if (tb) {
          db.save('events', { ...e, topics: (e.topics || []).map((t) => (t.id === tb.dataset.topic ? { ...t, done: !t.done } : t)) });
          return;
        }
        examForm(e);
      };
    });
  },
};
