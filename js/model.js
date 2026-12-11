// Reglas de la agenda: repeticiones, rachas, finanzas, próximos eventos.

import * as db from './db.js';
import { today, addDays, parseYmd, ymd, weekdayMon0, daysBetween, weekStart, daysInMonth, ym, addMonths } from './util.js';

// ---------------- Preferencias ----------------
export const DEFAULT_TASK_CATS = [
  { id: 'trabajo', name: 'Trabajo', color: '#A47551' },
  { id: 'estudio', name: 'Estudio', color: '#7A8FA6' },
  { id: 'gimnasio', name: 'Gimnasio', color: '#8DA399' },
  { id: 'personal', name: 'Vida personal', color: '#C97B84' },
];
export const DEFAULT_EXPENSE_CATS = ['Comida', 'Supermercado', 'Transporte', 'Hogar', 'Alquiler', 'Servicios', 'Salud', 'Estudio', 'Ropa', 'Belleza', 'Salidas', 'Suscripciones', 'Gimnasio', 'Regalos', 'Viajes', 'Otros'];
export const DEFAULT_INCOME_CATS = ['Sueldo', 'Trabajos extra', 'Ventas', 'Regalos', 'Otros'];
export const GOAL_CATS = ['Estudio', 'Trabajo', 'Salud', 'Viajes', 'Compras', 'Finanzas', 'Crecimiento personal', 'Otra'];
export const EVENT_TYPES = [
  { value: 'evento', label: 'Evento' },
  { value: 'cumpleanos', label: 'Cumpleaños' },
  { value: 'reunion', label: 'Reunión' },
  { value: 'viaje', label: 'Viaje' },
  { value: 'turno', label: 'Turno' },
  { value: 'celebracion', label: 'Celebración' },
  { value: 'importante', label: 'Fecha importante' },
  { value: 'recordatorio', label: 'Recordatorio' },
  { value: 'examen', label: 'Examen' },
];
export const eventTypeLabel = (v) => EVENT_TYPES.find((t) => t.value === v)?.label || 'Evento';

export function prefs() {
  const p = db.get('prefs', 'prefs') || {};
  return {
    name: p.name || '',
    theme: p.theme || (() => { try { return localStorage.getItem('agenda.theme'); } catch { return null; } })() || 'vanilla',
    taskCats: p.taskCats?.length ? p.taskCats : DEFAULT_TASK_CATS,
    expenseCats: p.expenseCats?.length ? p.expenseCats : DEFAULT_EXPENSE_CATS,
    incomeCats: p.incomeCats?.length ? p.incomeCats : DEFAULT_INCOME_CATS,
    quotes: p.quotes || [],
    weekStartsMonday: true,
  };
}
export async function savePrefs(patch) {
  const cur = db.get('prefs', 'prefs') || {};
  return db.save('prefs', { ...cur, ...patch, id: 'prefs' });
}
export const catById = (id) => prefs().taskCats.find((c) => c.id === id);

// ---------------- Tareas y actividades ----------------
export const REPEATS = [
  { value: 'none', label: 'No se repite' },
  { value: 'daily', label: 'Todos los días' },
  { value: 'weekdays', label: 'De lunes a viernes' },
  { value: 'weekly', label: 'Todas las semanas' },
  { value: 'monthly', label: 'Todos los meses' },
];
export const PRIORITIES = [
  { value: 'alta', label: 'Alta' },
  { value: 'media', label: 'Media' },
  { value: 'baja', label: 'Baja' },
];
export const STATUSES = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'progreso', label: 'En progreso' },
  { value: 'hecha', label: 'Completada' },
];
const PRI_ORDER = { alta: 0, media: 1, baja: 2 };

export const isRepeating = (t) => t.repeat && t.repeat !== 'none';

export function occursOn(t, d) {
  if (!t.date) return false;
  if (!isRepeating(t)) return t.date === d;
  if (d < t.date) return false;
  if (t.repeatUntil && d > t.repeatUntil) return false;
  if ((t.skipDates || []).includes(d)) return false;
  const wd = weekdayMon0(d);
  switch (t.repeat) {
    case 'daily': return true;
    case 'weekdays': return wd < 5;
    case 'weekly': return t.repeatDays?.length ? t.repeatDays.includes(wd) : wd === weekdayMon0(t.date);
    case 'monthly': {
      const want = parseYmd(t.date).getDate();
      const dd = parseYmd(d);
      const last = daysInMonth(dd.getFullYear(), dd.getMonth());
      return dd.getDate() === Math.min(want, last);
    }
  }
  return false;
}

export function isDoneOn(t, d) {
  return isRepeating(t) ? !!t.doneDates?.[d] : t.status === 'hecha';
}

export async function setDone(t, d, done) {
  const cur = db.get('tasks', t.id);
  if (!cur) return;
  if (isRepeating(cur)) {
    const doneDates = { ...(cur.doneDates || {}) };
    if (done) doneDates[d] = new Date().toISOString(); else delete doneDates[d];
    await db.save('tasks', { ...cur, doneDates });
  } else {
    await db.save('tasks', { ...cur, status: done ? 'hecha' : (cur.status === 'hecha' ? 'pendiente' : cur.status), completedAt: done ? new Date().toISOString() : null });
  }
}

export function tasksOn(d) {
  return db.all('tasks').filter((t) => occursOn(t, d)).sort(sortByTime);
}
export function sortByTime(a, b) {
  if (a.start && b.start) return a.start.localeCompare(b.start);
  if (a.start) return -1;
  if (b.start) return 1;
  return (PRI_ORDER[a.priority] ?? 1) - (PRI_ORDER[b.priority] ?? 1) || (a.title || '').localeCompare(b.title || '');
}
export function sortByPriority(a, b) {
  return (PRI_ORDER[a.priority] ?? 1) - (PRI_ORDER[b.priority] ?? 1) || (a.date || '9999').localeCompare(b.date || '9999');
}
// Tareas únicas atrasadas (fecha pasada y sin completar)
export function overdueTasks(before = today()) {
  return db.all('tasks').filter((t) => !isRepeating(t) && t.date && t.date < before && t.status !== 'hecha').sort((a, b) => a.date.localeCompare(b.date));
}

// Reprogramar: tareas únicas cambian de fecha; en las repetidas se mueve solo esa vez.
export async function reschedule(t, fromDate, toDate) {
  const cur = db.get('tasks', t.id);
  if (!isRepeating(cur)) return db.save('tasks', { ...cur, date: toDate });
  await db.save('tasks', { ...cur, skipDates: [...new Set([...(cur.skipDates || []), fromDate])] });
  const { id, doneDates, skipDates, repeat, repeatDays, repeatUntil, ...rest } = cur;
  return db.save('tasks', { ...rest, date: toDate, repeat: 'none', status: 'pendiente', movedFrom: id });
}

// ---------------- Eventos y cumpleaños ----------------
export function nextOccurrence(e, from = today()) {
  if (!e.date) return null;
  if (!e.yearly) return e.date;
  const [, m, d] = e.date.split('-');
  const y = Number(from.slice(0, 4));
  let cand = `${y}-${m}-${d}`;
  if (m === '02' && d === '29') cand = ymd(new Date(y, 1, daysInMonth(y, 1)));
  if (cand < from) {
    cand = `${y + 1}-${m}-${d}`;
    if (m === '02' && d === '29') cand = ymd(new Date(y + 1, 1, daysInMonth(y + 1, 1)));
  }
  return cand;
}
export function eventsOn(d) {
  return db.all('events').filter((e) => {
    if (!e.date) return false;
    if (e.yearly) return d >= e.date && nextOccurrence(e, d) === d;
    if (e.endDate && e.endDate > e.date) return d >= e.date && d <= e.endDate;
    return e.date === d;
  }).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
export function upcomingEvents(days = 365, from = today()) {
  return db.all('events')
    .map((e) => ({ ...e, next: nextOccurrence(e, from) }))
    .filter((e) => e.next && e.next >= from && daysBetween(from, e.next) <= days)
    .sort((a, b) => a.next.localeCompare(b.next) || (a.time || '').localeCompare(b.time || ''));
}
export function ageOn(e, d) {
  if (!e.birthYear) return null;
  return Number(d.slice(0, 4)) - Number(e.birthYear);
}

// ---------------- Hábitos ----------------
// Registro de hábitos: un documento por hábito y por mes, con los días cumplidos.
export const habitLogId = (hid, d) => `hl-${hid}-${d.slice(0, 7)}`;
export function habitDone(hid, d) {
  return !!db.get('habitlog', habitLogId(hid, d))?.days?.[d.slice(8, 10)];
}
export async function toggleHabit(hid, d) {
  const id = habitLogId(hid, d);
  const cur = db.get('habitlog', id) || { habitId: hid, month: d.slice(0, 7), days: {} };
  const days = { ...(cur.days || {}) };
  if (days[d.slice(8, 10)]) delete days[d.slice(8, 10)]; else days[d.slice(8, 10)] = true;
  return db.save('habitlog', { ...cur, id, habitId: hid, month: d.slice(0, 7), days });
}
export function habitDoneDates(hid) {
  const out = [];
  for (const l of db.all('habitlog')) if (l.habitId === hid) for (const [dd, v] of Object.entries(l.days || {})) if (v) out.push(`${l.month}-${dd}`);
  return out.sort();
}
export function habitScheduled(h, d) {
  if (h.start && d < h.start) return false;
  if (h.freq === 'weekly') return true;
  if (h.days?.length) return h.days.includes(weekdayMon0(d));
  return true;
}
export function habitStreak(h, ref = today()) {
  if (h.freq === 'weekly') {
    const target = h.perWeek || 1;
    let n = 0;
    let ws = weekStart(ref);
    const countWeek = (s) => { let c = 0; for (let i = 0; i < 7; i++) if (habitDone(h.id, addDays(s, i))) c++; return c; };
    if (countWeek(ws) >= target) n++;
    ws = addDays(ws, -7);
    for (let i = 0; i < 520; i++) {
      if (countWeek(ws) >= target) { n++; ws = addDays(ws, -7); } else break;
    }
    return { n, unit: n === 1 ? 'semana' : 'semanas' };
  }
  let d = ref;
  if (!habitDone(h.id, d)) d = addDays(d, -1); // hoy todavía está a tiempo
  let n = 0;
  for (let i = 0; i < 3660; i++) {
    if (h.start && d < h.start) break;
    if (!habitScheduled(h, d)) { d = addDays(d, -1); continue; }
    if (habitDone(h.id, d)) { n++; d = addDays(d, -1); } else break;
  }
  return { n, unit: n === 1 ? 'día' : 'días' };
}
export function habitBestStreak(h) {
  const logs = habitDoneDates(h.id);
  if (!logs.length || h.freq === 'weekly') return null;
  let best = 0, run = 0, prev = null;
  for (const d of logs) {
    if (prev) {
      // días programados intermedios sin marcar cortan la racha
      let gap = false;
      for (let x = addDays(prev, 1); x < d; x = addDays(x, 1)) if (habitScheduled(h, x)) { gap = true; break; }
      run = gap ? 1 : run + 1;
    } else run = 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
// Porcentaje de cumplimiento entre dos fechas (incluidas), sin contar días futuros
export function habitRate(h, from, to) {
  const end = to > today() ? today() : to;
  if (end < from) return null;
  if (h.freq === 'weekly') {
    const target = h.perWeek || 1;
    let got = 0, need = 0;
    for (let ws = weekStart(from); ws <= end; ws = addDays(ws, 7)) {
      let c = 0;
      for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d >= from && d <= end && habitDone(h.id, d)) c++; }
      got += Math.min(c, target);
      need += target;
    }
    return need ? Math.round((got / need) * 100) : null;
  }
  let got = 0, need = 0;
  for (let d = from; d <= end; d = addDays(d, 1)) {
    if (!habitScheduled(h, d)) continue;
    need++;
    if (habitDone(h.id, d)) got++;
  }
  return need ? Math.round((got / need) * 100) : null;
}

// ---------------- Metas ----------------
export function goalProgress(g) {
  const steps = g.steps || [];
  if (!steps.length) return g.status === 'lograda' ? 100 : 0;
  return Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
}

// ---------------- Finanzas ----------------
export function monthTx(month) {
  return db.all('tx').filter((t) => t.date && t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || (b._updated - a._updated));
}
export function monthSummary(month) {
  const txs = monthTx(month);
  let ingresos = 0, gastos = 0;
  const byCat = {};
  for (const t of txs) {
    if (t.type === 'ingreso') ingresos += t.amount;
    else { gastos += t.amount; byCat[t.category || 'Otros'] = (byCat[t.category || 'Otros'] || 0) + t.amount; }
  }
  return { ingresos, gastos, balance: ingresos - gastos, byCat, count: txs.length };
}
export function budgets() {
  return db.all('budgets').filter((b) => b.amount > 0);
}

// ---------------- Ahorros ----------------
export function savingTotal(sid) {
  return db.all('contrib').filter((c) => c.savingId === sid).reduce((a, c) => a + (c.amount || 0), 0);
}

// ---------------- Gastos fijos ----------------
export const FREQS = [
  { value: 'mensual', label: 'Mensual', months: 1 },
  { value: 'bimestral', label: 'Cada 2 meses', months: 2 },
  { value: 'trimestral', label: 'Cada 3 meses', months: 3 },
  { value: 'semestral', label: 'Cada 6 meses', months: 6 },
  { value: 'anual', label: 'Anual', months: 12 },
];
export const FIXED_CATS = ['Alquiler', 'Gimnasio', 'Internet', 'Servicios', 'Suscripciones', 'Celular', 'Expensas', 'Seguro', 'Educación', 'Otros'];
const monthsDiff = (a, b) => { const [y1, m1] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
export function fixedDueIn(f, month) {
  if (f.active === false) return false;
  const start = f.startMonth || month;
  const diff = monthsDiff(start, month);
  if (diff < 0) return false;
  const every = FREQS.find((x) => x.value === f.freq)?.months || 1;
  return diff % every === 0;
}
export function fixedDueDate(f, month) {
  const [y, m] = month.split('-').map(Number);
  const day = Math.min(Number(f.dueDay) || 1, daysInMonth(y, m - 1));
  return `${month}-${String(day).padStart(2, '0')}`;
}
export const paymentId = (fid, month) => `pay-${fid}-${month}`;
export function fixedPayment(fid, month) {
  return db.get('payments', paymentId(fid, month));
}

// ---------------- Recordatorios (se muestran dentro de la app) ----------------
export function reminders(ref = today()) {
  const out = [];
  for (const e of upcomingEvents(60, ref)) {
    const n = daysBetween(ref, e.next);
    const lim = e.remindDays ?? (e.type === 'cumpleanos' ? 3 : 1);
    if (lim >= 0 && n <= lim) out.push({ kind: 'event', item: e, date: e.next, days: n });
  }
  const month = ref.slice(0, 7);
  const nextMonth = addMonths(ref, 1).slice(0, 7);
  for (const f of db.all('fixed')) {
    for (const mm of [month, nextMonth]) {
      if (!fixedDueIn(f, mm) || fixedPayment(f.id, mm)?.paid) continue;
      const due = fixedDueDate(f, mm);
      const n = daysBetween(ref, due);
      if (n <= (f.remindDays ?? 3) && (n >= -31)) out.push({ kind: 'fixed', item: f, date: due, days: n, month: mm });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

export function currentMonth() { return ym(new Date()); }
