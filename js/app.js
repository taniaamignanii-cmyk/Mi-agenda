// Arranque de la app: cuenta, navegación, tema, estado de sincronización, búsqueda.

import * as db from './db.js';
import * as sync from './sync.js';
import { go, setHandler, fromHash, currentPath } from './nav.js';
import * as model from './model.js';
import { icon, toast, openModal } from './ui.js';
import { esc, debounce, normalize, fmtDate } from './util.js';
import { quickAdd } from './views/forms.js';

import inicio from './views/inicio.js';
import dia from './views/dia.js';
import semana from './views/semana.js';
import mes from './views/mes.js';
import tareas from './views/tareas.js';
import eventos from './views/eventos.js';
import cumples from './views/cumples.js';
import metas from './views/metas.js';
import habitos from './views/habitos.js';
import finanzas from './views/finanzas.js';
import ahorros from './views/ahorros.js';
import fijos from './views/fijos.js';
import diario from './views/diario.js';
import notas from './views/notas.js';
import ajustes from './views/ajustes.js';
import facultad from './views/facultad.js';

export const ROUTES = [
  { key: 'inicio', label: 'Inicio', icon: 'home', view: inicio },
  { key: 'dia', label: 'Mi día', icon: 'sun', view: dia },
  { key: 'semana', label: 'Mi semana', icon: 'week', view: semana },
  { key: 'mes', label: 'Mi mes', icon: 'month', view: mes },
  { key: 'facultad', label: 'Facultad', icon: 'cap', view: facultad },
  { key: 'tareas', label: 'Mis tareas', icon: 'tasks', view: tareas },
  { key: 'eventos', label: 'Eventos', icon: 'event', view: eventos },
  { key: 'cumples', label: 'Cumpleaños', icon: 'cake', view: cumples },
  { key: 'metas', label: 'Mis metas', icon: 'goal', view: metas },
  { key: 'habitos', label: 'Hábitos', icon: 'habit', view: habitos },
  { key: 'finanzas', label: 'Mis finanzas', icon: 'money', view: finanzas },
  { key: 'ahorros', label: 'Ahorros', icon: 'piggy', view: ahorros },
  { key: 'fijos', label: 'Gastos fijos', icon: 'bill', view: fijos },
  { key: 'diario', label: 'Mi diario', icon: 'diary', view: diario },
  { key: 'notas', label: 'Notas', icon: 'note', view: notas },
  { key: 'ajustes', label: 'Ajustes', icon: 'gear', view: ajustes },
];
const TABS = ['inicio', 'dia', 'semana', 'facultad', 'mes'];

const $ = (s) => document.querySelector(s);
let current = null;

// ---------------- Tema ----------------
export function applyTheme(t) {
  document.documentElement.dataset.skin = t;
  try { localStorage.setItem('agenda.theme', t); } catch {}
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#F6EFE6');
}
try { applyTheme(localStorage.getItem('agenda.theme') || 'vanilla'); } catch { applyTheme('vanilla'); }

// ---------------- Inicio ----------------
async function boot() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
  }
  if (!window.supabase) { showFatal('No se pudo cargar la app. Revisá tu conexión y recargá la página.'); return; }
  if (!sync.hasConfig()) return showSetup();
  sync.init();
  sync.onAuth((ev) => { if (ev === 'PASSWORD_RECOVERY') showNewPassword(); });
  let user = null;
  try { user = await sync.currentUser(); } catch (e) { console.warn(e); }
  if (!user) return showAuth();
  await startApp(user);
}

async function startApp(user) {
  document.body.classList.remove('auth-mode');
  $('#auth').hidden = true;
  $('#shell').hidden = false;
  await sync.start(user);
  applyTheme(model.prefs().theme);
  buildNav();
  $('#user-email') && ($('#user-email').textContent = sync.email());
  db.onChange(debounce(onDataChange, 120));
  db.onStatus(renderStatus);
  setHandler(route);
  window.addEventListener('hashchange', () => { fromHash(); route(); });
  window.addEventListener('popstate', () => { fromHash(); route(); });
  fromHash();
  route();
}
// Descargar un archivo directamente desde el navegador
const dl = {
  async save({ filename, data }) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: filename.endsWith('.ics') ? 'text/calendar' : 'application/json' }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return { status: 'saved' };
  },
};
export const downloads = () => dl;

function onDataChange() {
  applyTheme(model.prefs().theme);
  // No redibujar mientras la persona está escribiendo en la página
  const a = document.activeElement;
  if (a && $('#main').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && !a.closest('.quick-line')) {
    a.addEventListener('blur', () => setTimeout(rerender, 0), { once: true });
    return;
  }
  rerender();
}

// ---------------- Navegación ----------------
function buildNav() {
  $('#side-nav').innerHTML = ROUTES.map((r) =>
    `<a href="#/${r.key}" data-key="${r.key}">${icon(r.icon)}<span>${r.label}</span></a>`).join('');
  $('#tabbar').innerHTML = TABS.map((k) => {
    const r = ROUTES.find((x) => x.key === k);
    return `<a href="#/${k}" data-key="${k}">${icon(r.icon)}<span>${r.label.replace('Mi ', '').replace(/^./, (c) => c.toUpperCase())}</span></a>`;
  }).join('') + `<button type="button" id="more-btn" aria-label="Más secciones">${icon('menu')}<span>Más</span></button>`;
  $('#more-btn').onclick = openMoreMenu;
  $('#fab').onclick = () => quickAdd(currentDate());
  $('#search-btn').onclick = openSearch;
  $('#search-btn-side').onclick = openSearch;
  $('#sync-pill').onclick = showSyncInfo;
  $('#sync-pill-side').onclick = showSyncInfo;
  
}

function openMoreMenu() {
  const close = openModal({
    title: 'Secciones',
    body: `<nav class="more-grid">${ROUTES.map((r) =>
      `<a href="#/${r.key}" data-key="${r.key}" class="${current?.key === r.key ? 'active' : ''}">${icon(r.icon)}<span>${r.label}</span></a>`).join('')}</nav>`,
    onMount: (m) => m.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setTimeout(close, 30))),
  });
}

function parseHash() {
  const parts = currentPath().split('/').filter(Boolean);
  const key = parts[0] || 'inicio';
  return { key, params: parts.slice(1).map(decodeURIComponent) };
}

function currentDate() {
  const { key, params } = parseHash();
  if ((key === 'dia') && /^\d{4}-\d\d-\d\d$/.test(params[0] || '')) return params[0];
  return null;
}

function route() {
  const { key, params } = parseHash();
  const r = ROUTES.find((x) => x.key === key) || ROUTES[0];
  const changed = current?.key !== r.key;
  current = { ...r, params };
  document.querySelectorAll('#side-nav a, #tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.key === r.key));
  $('#more-btn')?.classList.toggle('active', !TABS.includes(r.key));
  $('#top-title').textContent = r.label;
  document.title = `${r.label} · Mi Agenda`;
  rerender();
  if (changed) {
    window.scrollTo(0, 0);
    $('#main').classList.remove('enter');
    void $('#main').offsetWidth;
    $('#main').classList.add('enter');
  }
}

let rendering = false;
function rerender() {
  if (!current || rendering) return;
  rendering = true;
  const y = window.scrollY;
  // Si estaba escribiendo en una "tarea rápida", devolvemos el foco después de redibujar
  const a = document.activeElement;
  const quick = a && a.closest && a.closest('.quick-line');
  const quickKey = quick ? (quick.dataset.quick ?? '') + '|' + [...quick.attributes].map((x) => x.name).join(',') : null;
  try {
    current.view.render($('#main'), current.params || []);
    if (quickKey) {
      const again = [...$('#main').querySelectorAll('.quick-line')].find((f) => (f.dataset.quick ?? '') + '|' + [...f.attributes].map((x) => x.name).join(',') === quickKey);
      again?.querySelector('input')?.focus({ preventScroll: true });
    }
  } catch (e) {
    console.error(e);
    $('#main').innerHTML = `<div class="card error-card"><h2>Algo salió mal en esta sección</h2><p>Tus datos están a salvo. Probá recargar la página.</p><pre>${esc(e.message)}</pre></div>`;
  }
  window.scrollTo(0, y);
  rendering = false;
}
export { rerender };

// ---------------- Estado de sincronización ----------------
function renderStatus(s) {
  const map = {
    ok: ['cloud', 'Guardado en la nube', 'ok'],
    syncing: ['sync', 'Guardando…', 'busy'],
    loading: ['sync', 'Cargando…', 'busy'],
    offline: ['cloudOff', s.pending ? `Sin conexión · ${s.pending} cambio${s.pending > 1 ? 's' : ''} guardado${s.pending > 1 ? 's' : ''} en el dispositivo` : 'Sin conexión', 'off'],
    error: ['cloudOff', s.error || 'No se pudo guardar', 'err'],
    idle: ['cloud', 'Conectando…', 'busy'],
  };
  let [ic, text, cls] = map[s.state] || map.idle;
  if (s.state === 'ok' && s.pending) { ic = 'sync'; text = 'Guardando…'; cls = 'busy'; }
  for (const id of ['#sync-pill', '#sync-pill-side']) {
    const el = $(id);
    if (!el) continue;
    el.className = 'sync-pill ' + cls + (id === '#sync-pill' ? ' compact' : '');
    el.innerHTML = `${icon(ic)}<span>${esc(text)}</span>`;
    el.title = text;
  }
  if (s.state === 'error' && s.error && !renderStatus.warned) {
    renderStatus.warned = true;
    toast(s.error || 'Un cambio no se pudo guardar. Se reintenta solo.', 'error');
    setTimeout(() => (renderStatus.warned = false), 60000);
  }
}

function showSyncInfo() {
  const s = db.status;
  const last = s.lastSync ? s.lastSync.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '—';
  openModal({
    title: 'Estado de guardado',
    body: `
      <p><strong>${s.state === 'ok' && !s.pending ? 'Todo está guardado en la nube.' : s.state === 'offline' ? 'Sin conexión: no se pudo confirmar el guardado.' : s.state === 'error' ? 'Hubo un problema al guardar.' : 'Guardando…'}</strong></p>
      <ul class="plain">
        <li>Cambios pendientes de subir: <strong>${s.pending}</strong></li>
        <li>Última sincronización: <strong>${last}</strong></li>
      </ul>
      ${s.error ? `<p class="muted small">Detalle: ${esc(s.error)}</p>` : ''}
      <p class="muted small">Cada cambio se guarda al instante en este dispositivo y se sube a tu base de datos apenas hay internet. Si estás sin conexión, no se pierde nada: se sube solo cuando vuelve.</p>`,
    footer: `<button class="btn primary" id="sync-now">${icon('sync')} Sincronizar ahora</button>`,
    onMount: (m) => { m.querySelector('#sync-now').onclick = async () => { await sync.syncNow(); toast(sync.status.pending ? 'Quedan cambios pendientes' : 'Todo sincronizado'); }; },
  });
}

// ---------------- Búsqueda general ----------------
function openSearch() {
  openModal({
    title: 'Buscar',
    wide: true,
    body: `<input type="search" class="search-input" placeholder="Buscar en tareas, eventos, notas, diario, metas, movimientos…" aria-label="Buscar"><div class="search-results"></div>`,
    onMount: (m, close) => {
      const input = m.querySelector('input');
      const out = m.querySelector('.search-results');
      input.focus();
      const run = () => {
        const q = normalize(input.value.trim());
        if (q.length < 2) { out.innerHTML = '<p class="muted">Escribí al menos 2 letras.</p>'; return; }
        const hits = [];
        const add = (col, label, route, fields) => {
          for (const it of db.all(col)) {
            const txt = normalize(fields.map((f) => (typeof f === 'function' ? f(it) : it[f]) || '').join(' '));
            if (txt.includes(q)) hits.push({ label, route: route(it), title: it.title || it.name || it.note || it.category || '(sin título)', date: it.date || '' });
          }
        };
        add('tasks', 'Tarea', (t) => t.date ? `#/dia/${t.date}` : '#/tareas', ['title', 'notes', 'list', (t) => (t.subtasks || []).map((s) => s.text).join(' ')]);
        add('events', 'Evento', (e) => e.type === 'cumpleanos' ? '#/cumples' : '#/eventos', ['title', 'notes', 'location']);
        add('notes', 'Nota', (n) => `#/notas/${n.id}`, ['title', 'body', 'folder']);
        add('journal', 'Diario', (j) => `#/diario/${j.id}`, ['title', 'body']);
        add('goals', 'Meta', () => '#/metas', ['name', 'description', 'why', 'category']);
        add('habits', 'Hábito', () => '#/habitos', ['name']);
        add('tx', 'Movimiento', (t) => `#/finanzas/${(t.date || '').slice(0, 7)}`, ['note', 'category']);
        add('savings', 'Ahorro', () => '#/ahorros', ['name']);
        add('fixed', 'Gasto fijo', () => '#/fijos', ['name', 'category']);
        add('subjects', 'Materia', () => '#/facultad', ['name', 'professor', 'notes']);
        out.innerHTML = hits.length
          ? `<ul class="list">${hits.slice(0, 60).map((h) => `<li><a class="row-link" href="${h.route}"><span class="tag">${h.label}</span><span class="grow">${esc(h.title)}</span><span class="muted small">${h.date ? fmtDate(h.date, { short: true }) : ''}</span></a></li>`).join('')}</ul>`
          : '<p class="muted">No encontré nada con esa búsqueda.</p>';
        out.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setTimeout(close, 30)));
      };
      input.addEventListener('input', debounce(run, 150));
      run();
    },
  });
}

// ---------------- Pantallas de cuenta ----------------
function showFatal(msg) {
  $('#auth').hidden = false;
  $('#auth').innerHTML = `<div class="auth-card"><h1 class="brand">Mi Agenda</h1><p>${esc(msg)}</p><button class="btn primary" onclick="location.reload()">Recargar</button></div>`;
}

function showSetup() {
  document.body.classList.add('auth-mode');
  $('#auth').hidden = false;
  $('#auth').innerHTML = `
    <form class="auth-card" id="setup-form">
      <h1 class="brand">Mi Agenda</h1>
      <p class="muted">Conectá tu base de datos de Supabase (se hace una sola vez por dispositivo).</p>
      <label>Project URL<input name="url" type="url" required placeholder="https://xxxx.supabase.co" autocomplete="off"></label>
      <label>Clave pública (anon / publishable key)<input name="key" required autocomplete="off"></label>
      <button class="btn primary block">Conectar</button>
    </form>`;
  $('#setup-form').onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const url = String(f.get('url')).trim();
    if (!/^https:\/\/.+/.test(url)) return toast('La URL tiene que empezar con https://', 'error');
    sync.setConfig(url, String(f.get('key')));
    location.reload();
  };
}

function showAuth(mode = 'login') {
  document.body.classList.add('auth-mode');
  $('#shell').hidden = true;
  $('#auth').hidden = false;
  const login = mode === 'login';
  $('#auth').innerHTML = `
    <form class="auth-card" id="auth-form" novalidate>
      <h1 class="brand">Mi Agenda</h1>
      <p class="tagline">Tu espacio personal de organización</p>
      <label>Email<input name="email" type="email" autocomplete="email" required inputmode="email"></label>
      <label>Contraseña<input name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" required minlength="6"></label>
      ${login ? '' : '<label>Repetí la contraseña<input name="password2" type="password" autocomplete="new-password" required></label>'}
      <p class="form-error" role="alert"></p>
      <button class="btn primary block" type="submit">${login ? 'Entrar' : 'Crear mi cuenta'}</button>
      <button class="btn link" type="button" id="auth-switch">${login ? '¿No tenés cuenta? Crear una' : 'Ya tengo cuenta: entrar'}</button>
      ${login ? '<button class="btn link small" type="button" id="auth-forgot">Olvidé mi contraseña</button>' : ''}
    </form>`;
  const form = $('#auth-form');
  const err = form.querySelector('.form-error');
  $('#auth-switch').onclick = () => showAuth(login ? 'signup' : 'login');
  $('#auth-forgot')?.addEventListener('click', async () => {
    const email = form.email.value.trim();
    if (!email) { err.textContent = 'Escribí tu email arriba y volvé a tocar "Olvidé mi contraseña".'; return; }
    try { await sync.resetPassword(email); err.textContent = ''; toast('Te mandamos un email para crear una contraseña nueva.'); }
    catch (e) { err.textContent = e.message; }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const email = form.email.value.trim();
    const pw = form.password.value;
    if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Escribí un email válido.'; return; }
    if (pw.length < 6) { err.textContent = 'La contraseña tiene que tener al menos 6 caracteres.'; return; }
    if (!login && pw !== form.password2.value) { err.textContent = 'Las contraseñas no coinciden.'; return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true; btn.classList.add('loading');
    try {
      if (login) {
        const u = await sync.signIn(email, pw);
        await startApp(u);
      } else {
        const res = await sync.signUp(email, pw);
        if (res.session) await startApp(res.user);
        else {
          $('#auth').innerHTML = `<div class="auth-card"><h1 class="brand">Mi Agenda</h1><p>¡Listo! Te mandamos un email a <strong>${esc(email)}</strong>. Tocá el link para confirmar tu cuenta y después volvé acá para entrar.</p><button class="btn primary block" id="back-login">Ir a entrar</button></div>`;
          $('#back-login').onclick = () => showAuth('login');
        }
      }
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      btn.disabled = false; btn.classList.remove('loading');
    }
  };
}

function showNewPassword() {
  openModal({
    title: 'Nueva contraseña',
    body: `<form class="form" id="np"><div class="field"><label>Contraseña nueva</label><input type="password" name="p" minlength="6" autocomplete="new-password"></div></form>`,
    footer: '<button class="btn primary" id="np-ok">Guardar</button>',
    onMount: (m, close) => {
      m.querySelector('#np-ok').onclick = async () => {
        const p = m.querySelector('[name=p]').value;
        if (p.length < 6) return toast('Mínimo 6 caracteres', 'error');
        try { await sync.updatePassword(p); toast('Contraseña actualizada'); close(); location.hash = 'inicio'; location.reload(); }
        catch (e) { toast(e.message, 'error'); }
      };
    },
  });
}

boot();
