import { downloads } from '../app.js';
import { go, replacePath } from '../nav.js';
// Formularios compartidos entre secciones (tarea, evento, movimiento, nota rápida).

import * as db from '../db.js';
import * as model from '../model.js';
import { openForm, openModal, icon, toast } from '../ui.js';
import { today, esc } from '../util.js';
import { examForm, subjectForm, subjects } from './facultad.js';

export function taskForm(task = {}, defaults = {}) {
  const t = { priority: 'media', status: 'pendiente', repeat: 'none', ...defaults, ...task };
  const p = model.prefs();
  const lists = [...new Set(db.all('tasks').map((x) => x.list).filter(Boolean))];
  openForm({
    title: task.id ? 'Editar' : 'Nueva tarea o actividad',
    fields: [
      { name: 'title', label: 'Qué tenés que hacer', required: true, value: t.title, placeholder: 'Ej.: Ir al gimnasio' },
      { name: 'date', label: 'Fecha', type: 'date', value: t.date, half: true, hint: 'Dejala vacía si no tiene día' },
      { name: 'categoryId', label: 'Categoría', type: 'select', value: t.categoryId || '', half: true,
        options: [{ value: '', label: 'Sin categoría' }, ...p.taskCats.map((c) => ({ value: c.id, label: c.name }))] },
      { name: 'start', label: 'Empieza', type: 'time', value: t.start, half: true },
      { name: 'end', label: 'Termina', type: 'time', value: t.end, half: true,
        validate: (v, vals) => (v && vals.start && v < vals.start ? 'Tiene que ser después del inicio' : null) },
      { name: 'priority', label: 'Prioridad', type: 'select', value: t.priority, options: model.PRIORITIES, half: true },
      { name: 'status', label: 'Estado', type: 'select', value: t.status, options: model.STATUSES, half: true },
      { name: 'repeat', label: 'Repetir', type: 'select', value: t.repeat, options: model.REPEATS, half: true,
        validate: (v, vals) => (v !== 'none' && !vals.date ? 'Para repetir, elegí una fecha de inicio' : null) },
      { name: 'repeatUntil', label: 'Repetir hasta', type: 'date', value: t.repeatUntil, half: true, hint: 'Opcional' },
      { name: 'repeatDays', label: 'Días (si se repite todas las semanas)', type: 'days', value: t.repeatDays || [] },
      ...(subjects().length ? [{ name: 'subjectId', label: 'Materia', type: 'select', value: t.subjectId || '', half: true,
        options: [{ value: '', label: 'Ninguna' }, ...subjects().map((s) => ({ value: s.id, label: s.name }))] }] : []),
      { name: 'list', label: 'Lista', value: t.list, placeholder: lists.length ? `Ej.: ${lists.slice(0, 3).join(', ')}` : 'Ej.: Facultad, Casa, Compras', hint: 'Opcional, para agrupar tareas' },
      { name: 'subtasks', label: 'Subtareas', type: 'list', value: t.subtasks || [], placeholder: 'Agregar subtarea' },
      { name: 'notes', label: 'Notas', type: 'textarea', value: t.notes, rows: 3 },
    ],
    onSubmit: async (v) => {
      const cur = task.id ? db.get('tasks', task.id) : {};
      const data = { ...cur, ...v };
      if (data.status === 'hecha' && !cur?.completedAt) data.completedAt = new Date().toISOString();
      if (data.status !== 'hecha') data.completedAt = null;
      await db.save('tasks', data);
      toast(task.id ? 'Cambios guardados' : 'Agregado');
    },
    onDelete: task.id ? () => db.remove('tasks', task.id) : null,
  });
}

export function eventForm(ev = {}, defaults = {}) {
  if ((ev.type || defaults.type) === 'examen') return examForm(ev, defaults);
  const e = { type: 'evento', remindDays: 1, ...defaults, ...ev };
  const isBday = e.type === 'cumpleanos';
  openForm({
    title: ev.id ? 'Editar' : isBday ? 'Nuevo cumpleaños' : 'Nuevo evento',
    fields: [
      { name: 'title', label: isBday ? 'Nombre de la persona' : 'Título', required: true, value: e.title },
      { name: 'type', label: 'Tipo', type: 'select', value: e.type, options: model.EVENT_TYPES, half: true },
      { name: 'date', label: isBday ? 'Fecha del cumpleaños' : 'Fecha', type: 'date', required: true, value: e.date, half: true },
      ...(isBday
        ? [{ name: 'birthYear', label: 'Año de nacimiento', type: 'number', value: e.birthYear, half: true, hint: 'Opcional, para ver cuántos cumple', min: 1900, max: 2100 }]
        : [
          { name: 'time', label: 'Hora', type: 'time', value: e.time, half: true },
          { name: 'endDate', label: 'Hasta (si dura varios días)', type: 'date', value: e.endDate, half: true,
            validate: (v, vals) => (v && vals.date && v < vals.date ? 'Tiene que ser después de la fecha' : null) },
          { name: 'location', label: 'Lugar', value: e.location, half: true },
        ]),
      { name: 'remindDays', label: 'Recordarme', type: 'select', value: String(e.remindDays ?? 1), half: true,
        options: [{ value: '-1', label: 'Sin recordatorio' }, { value: '0', label: 'El mismo día' }, { value: '1', label: '1 día antes' }, { value: '2', label: '2 días antes' }, { value: '3', label: '3 días antes' }, { value: '7', label: '1 semana antes' }, { value: '14', label: '2 semanas antes' }, { value: '30', label: '1 mes antes' }] },
      ...(isBday ? [] : [{ name: 'yearly', label: 'Se repite todos los años', type: 'checkbox', value: e.yearly }]),
      { name: 'important', label: 'Mostrar cuenta regresiva en Inicio', type: 'checkbox', value: e.important ?? isBday },
      { name: 'notes', label: isBday ? 'Ideas de regalo / notas' : 'Notas', type: 'textarea', rows: 3, value: e.notes },
    ],
    onSubmit: async (v) => {
      const data = { ...(ev.id ? db.get('events', ev.id) : {}), ...v, remindDays: Number(v.remindDays) };
      if (data.type === 'cumpleanos') data.yearly = true;
      await db.save('events', data);
      toast(ev.id ? 'Cambios guardados' : 'Agregado');
    },
    onDelete: ev.id ? () => db.remove('events', ev.id) : null,
    extraFoot: ev.id ? `<button type="button" class="btn ghost" onclick="window.__ics('${esc(ev.id)}')">${icon('calPlus')} Calendario</button>` : '',
  });
}

// Descarga un .ics para sumar el evento al calendario del celular (con alarma real).
window.__ics = (id) => {
  if (!downloads()) { toast('Descargar no está disponible en esta vista', 'error'); return; }
  const e = db.get('events', id);
  if (!e) return;
  const d = e.date.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi Agenda//ES', 'BEGIN:VEVENT', `UID:${e.id}@mi-agenda`, `DTSTAMP:${stamp}`];
  if (e.time) {
    const t = e.time.replace(':', '') + '00';
    lines.push(`DTSTART:${d}T${t}`, `DTEND:${d}T${String(Math.min(23, Number(e.time.slice(0, 2)) + 1)).padStart(2, '0')}${e.time.slice(3)}00`);
  } else {
    const end = new Date(e.endDate || e.date); end.setDate(end.getDate() + 1);
    lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, '')}`);
  }
  if (e.yearly) lines.push('RRULE:FREQ=YEARLY');
  const clean = (s) => String(s || '').replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  lines.push(`SUMMARY:${clean((e.type === 'cumpleanos' ? 'Cumpleaños de ' : '') + e.title)}`);
  if (e.location) lines.push(`LOCATION:${clean(e.location)}`);
  if (e.notes) lines.push(`DESCRIPTION:${clean(e.notes)}`);
  if ((e.remindDays ?? 1) >= 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio', `TRIGGER:-P${e.remindDays ?? 1}D${e.time ? '' : 'T0H'}`.replace('-P0DT0H', '-PT0M').replace('-P0D', '-PT0M'), 'END:VALARM');
  lines.push('END:VEVENT', 'END:VCALENDAR');
  saveFile((e.title || 'evento').replace(/[^\w\sáéíóúñ-]/gi, '') + '.ics', lines.join('\r\n'));
};

export function txForm(tx = {}, defaults = {}) {
  const t = { type: 'gasto', date: today(), ...defaults, ...tx };
  const p = model.prefs();
  const cats = (type) => (type === 'ingreso' ? p.incomeCats : p.expenseCats).map((c) => ({ value: c, label: c }));
  openForm({
    title: tx.id ? 'Editar movimiento' : t.type === 'ingreso' ? 'Nuevo ingreso' : 'Nuevo gasto',
    fields: [
      { name: 'type', label: 'Tipo', type: 'select', value: t.type, half: true, options: [{ value: 'gasto', label: 'Gasto' }, { value: 'ingreso', label: 'Ingreso' }] },
      { name: 'amount', label: 'Importe ($)', type: 'money', required: true, value: t.amount ?? '', half: true, placeholder: '0' },
      { name: 'category', label: 'Categoría', type: 'select', value: t.category || cats(t.type)[0].value, half: true,
        options: [...new Map([...cats('gasto'), ...cats('ingreso')].map((o) => [o.value, o])).values()] },
      { name: 'date', label: 'Fecha', type: 'date', required: true, value: t.date, half: true },
      { name: 'note', label: 'Detalle', value: t.note, placeholder: 'Ej.: supermercado del sábado' },
    ],
    onSubmit: async (v) => {
      await db.save('tx', { ...(tx.id ? db.get('tx', tx.id) : {}), ...v });
      toast(tx.id ? 'Cambios guardados' : v.type === 'ingreso' ? 'Ingreso registrado' : 'Gasto registrado');
    },
    onDelete: tx.id ? () => db.remove('tx', tx.id) : null,
  });
}

export function noteForm(note = {}) {
  const folders = [...new Set(db.all('notes').map((n) => n.folder).filter(Boolean))];
  openForm({
    title: note.id ? 'Editar nota' : 'Nueva nota',
    fields: [
      { name: 'title', label: 'Título', value: note.title, required: true },
      { name: 'folder', label: 'Carpeta', value: note.folder, placeholder: folders.length ? folders.slice(0, 3).join(', ') : 'Ej.: Ideas, Facultad, Listas', half: true },
      { name: 'color', label: 'Color', type: 'color', value: note.color || '' },
      { name: 'pinned', label: 'Fijar arriba', type: 'checkbox', value: note.pinned },
      { name: 'body', label: 'Contenido', type: 'textarea', rows: 10, value: note.body, hint: 'Tip: empezá una línea con "- [ ]" para crear una casilla tildable.' },
    ],
    onSubmit: async (v) => {
      await db.save('notes', { ...(note.id ? db.get('notes', note.id) : {}), ...v });
      toast('Nota guardada');
    },
    onDelete: note.id ? () => db.remove('notes', note.id) : null,
  });
}

// Botón "+" flotante: acceso rápido a crear cualquier cosa
export function quickAdd(date) {
  const d = date || today();
  const close = openModal({
    title: 'Agregar',
    body: `<div class="quick-grid">
      <button data-q="task">${icon('tasks')}<span>Tarea o actividad</span></button>
      <button data-q="event">${icon('event')}<span>Evento</span></button>
      <button data-q="exam">${icon('flag')}<span>Examen o entrega</span></button>
      <button data-q="subject">${icon('cap')}<span>Materia</span></button>
      <button data-q="bday">${icon('cake')}<span>Cumpleaños</span></button>
      <button data-q="gasto">${icon('money')}<span>Gasto</span></button>
      <button data-q="ingreso">${icon('money')}<span>Ingreso</span></button>
      <button data-q="note">${icon('note')}<span>Nota</span></button>
      <button data-q="journal">${icon('diary')}<span>Entrada de diario</span></button>
    </div>`,
    onMount: (m) => {
      m.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => {
        close();
        const q = b.dataset.q;
        setTimeout(() => {
          if (q === 'task') taskForm({}, { date: d });
          if (q === 'event') eventForm({}, { date: d });
          if (q === 'exam') examForm({}, { date: d });
          if (q === 'subject') subjectForm({});
          if (q === 'bday') eventForm({}, { type: 'cumpleanos', remindDays: 3, important: true });
          if (q === 'gasto' || q === 'ingreso') txForm({}, { type: q, date: d });
          if (q === 'note') go('#/notas/nueva');
          if (q === 'journal') go('#/diario/nueva');
        }, 220);
      }));
    },
  });
}

// Guarda un archivo en el dispositivo (pide confirmación al navegador)
export async function saveFile(filename, data) {
  const dl = downloads();
  if (!dl) { toast('Descargar archivos no está disponible en esta vista', 'error'); return false; }
  try { await dl.save({ filename, data }); return true; }
  catch (e) { if (e?.code !== 'declined') toast(e?.code === 'host_unavailable' ? 'Esta app no puede guardar archivos: abrila desde un navegador.' : 'No se pudo descargar el archivo', 'error'); return false; }
}
