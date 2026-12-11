// Utilidades generales: fechas, formato, escape de HTML, ids.

export const uid = (p = '') =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Fechas (siempre en hora local, formato YYYY-MM-DD) ----------
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ym = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const parseYmd = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const today = () => ymd(new Date());
export const addDays = (s, n) => {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const addMonths = (s, n) => {
  const d = parseYmd(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return ymd(d);
};
// Lunes de la semana de la fecha
export const weekStart = (s) => {
  const d = parseYmd(s);
  const wd = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - wd);
  return ymd(d);
};
export const weekdayMon0 = (s) => (parseYmd(s).getDay() + 6) % 7;
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
export const daysInMonth = (y, m0) => new Date(y, m0 + 1, 0).getDate();

export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DIAS_CORTOS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const fmtDate = (s, opts = {}) => {
  if (!s) return '';
  const d = parseYmd(s);
  const wd = DIAS[(d.getDay() + 6) % 7];
  const base = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  if (opts.short) return `${d.getDate()}/${d.getMonth() + 1}`;
  if (opts.year) return `${base} de ${d.getFullYear()}`;
  return opts.weekday === false ? base : `${cap(wd)} ${base}`;
};
export const fmtMonth = (s) => {
  const [y, m] = s.split('-').map(Number);
  return `${cap(MESES[m - 1])} ${y}`;
};
export const relDays = (n) => {
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  if (n > 0) return `Faltan ${n} días`;
  return `Hace ${-n} días`;
};

// ---------- Dinero ----------
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
export const fmtMoney = (n, currency) => {
  if (currency && currency !== 'ARS') {
    try { return new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(n || 0); } catch {}
  }
  return money.format(n || 0);
};
export const toNumber = (v) => {
  if (typeof v === 'number') return v;
  // Acepta "1.234,56" o "1234.56"
  let s = String(v || '').trim().replace(/\s|\$/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 150.000 = ciento cincuenta mil
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
};

export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

export const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

export const normalize = (s) =>
  String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
