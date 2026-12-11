// Conexión con la base de datos en la nube (Supabase): cuenta, sincronización,
// tiempo real y copias de seguridad.

import * as db from './store.js';
import { CONFIG } from './config.js';

let client = null;
let user = null;
let channel = null;
let timer = null;
let running = false;
let again = false;
const statusListeners = new Set();
export const status = { state: 'idle', pending: 0, lastSync: null, error: null };

export function getConfig() {
  const url = CONFIG.SUPABASE_URL || localStorage.getItem('agenda.sbUrl') || '';
  const key = CONFIG.SUPABASE_ANON_KEY || localStorage.getItem('agenda.sbKey') || '';
  return { url: url.trim(), key: key.trim() };
}
export function setConfig(url, key) {
  localStorage.setItem('agenda.sbUrl', url.trim());
  localStorage.setItem('agenda.sbKey', key.trim());
}
export function hasConfig() {
  const c = getConfig();
  return !!(c.url && c.key);
}

export function init() {
  const { url, key } = getConfig();
  client = window.supabase.createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'agenda.auth' },
  });
  return client;
}

export async function currentUser() {
  const { data } = await client.auth.getSession();
  if (data?.session?.user) return data.session.user;
  // Sin internet: usamos el último usuario de este dispositivo para trabajar offline
  const cached = localStorage.getItem('agenda.lastUser');
  if (cached && !navigator.onLine) return JSON.parse(cached);
  return null;
}

export async function signIn(email, password) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw traducir(error);
  return data.user;
}
export async function signUp(email, password) {
  const { data, error } = await client.auth.signUp({
    email, password, options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw traducir(error);
  return data;
}
export async function resetPassword(email) {
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw traducir(error);
}
export async function updatePassword(password) {
  const { error } = await client.auth.updateUser({ password });
  if (error) throw traducir(error);
}
export function onAuth(fn) {
  return client.auth.onAuthStateChange((ev, session) => fn(ev, session));
}

export async function signOut() {
  // Antes de salir, intentamos subir todo lo pendiente para no perder nada.
  await syncNow();
  if (db.pendingCount() > 0) {
    throw new Error('Hay cambios que todavía no se subieron a la nube. Conectate a internet e intentá de nuevo.');
  }
  stop();
  await client.auth.signOut();
  localStorage.removeItem('agenda.lastUser');
  db.closeStore();
}

function traducir(e) {
  const m = (e && e.message) || String(e);
  const map = [
    [/Invalid login credentials/i, 'El email o la contraseña no son correctos.'],
    [/Email not confirmed/i, 'Falta confirmar tu email: revisá tu correo y tocá el link de confirmación.'],
    [/User already registered/i, 'Ya existe una cuenta con ese email. Probá iniciar sesión.'],
    [/Password should be at least/i, 'La contraseña tiene que tener al menos 6 caracteres.'],
    [/rate limit/i, 'Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.'],
    [/Failed to fetch|NetworkError|Load failed/i, 'No hay conexión con la nube. Revisá tu internet.'],
    [/Unable to validate email|invalid format/i, 'El email no tiene un formato válido.'],
  ];
  for (const [re, txt] of map) if (re.test(m)) return new Error(txt);
  return new Error(m);
}

// ---------------- Sincronización ----------------
export function onStatus(fn) { statusListeners.add(fn); fn(status); return () => statusListeners.delete(fn); }
function setStatus(patch) {
  Object.assign(status, patch, { pending: db.pendingCount() });
  for (const fn of statusListeners) fn(status);
}

export async function start(u) {
  user = u;
  localStorage.setItem('agenda.lastUser', JSON.stringify({ id: u.id, email: u.email }));
  await db.openStore(u.id);
  db.onChange((ev) => {
    if (ev.type === 'local') { setStatus({}); scheduleSync(); }
  });
  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => setStatus({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  timer = setInterval(() => syncNow(), 60000);
  subscribeRealtime();
  syncNow().then(() => dailyBackup());
}

function stop() {
  clearInterval(timer);
  if (channel) client.removeChannel(channel);
  channel = null;
}

let schedT = null;
function scheduleSync() {
  clearTimeout(schedT);
  schedT = setTimeout(() => syncNow(), 600);
}

function subscribeRealtime() {
  if (!user || !navigator.onLine) return;
  try {
    channel = client
      .channel('items-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `user_id=eq.${user.id}` },
        (p) => { if (p.new && p.new.id) db.applyRemote([p.new]); })
      .subscribe();
  } catch (e) { console.warn('Realtime no disponible', e); }
}

export async function syncNow() {
  if (!user || !db.isOpen()) return;
  if (running) { again = true; return; }
  if (!navigator.onLine) { setStatus({ state: 'offline' }); return; }
  running = true;
  setStatus({ state: 'syncing', error: null });
  try {
    await push();
    await pull();
    setStatus({ state: db.pendingCount() ? 'error' : 'ok', lastSync: new Date(), error: db.pendingCount() ? 'Quedaron cambios sin subir' : null });
  } catch (e) {
    const off = !navigator.onLine || /fetch|network|load failed/i.test(e.message || '');
    setStatus({ state: off ? 'offline' : 'error', error: off ? null : (e.message || String(e)) });
    console.error('Error de sincronización', e);
  } finally {
    running = false;
    if (again) { again = false; setTimeout(() => syncNow(), 50); }
  }
}

async function push() {
  for (let i = 0; i < 50; i++) {
    const batch = await db.getOutbox(200);
    if (!batch.length) return;
    const rows = batch.map((r) => ({ id: r.id, col: r.col, data: r.data, updated_at: r.updated_at, deleted: r.deleted }));
    const { error } = await client.rpc('push_items', { rows });
    if (error) throw new Error('No se pudo guardar en la nube: ' + error.message);
    await db.ackPushed(batch);
  }
}

async function pull() {
  // Traemos lo que cambió desde la última vez (con 2 min de margen por seguridad).
  let since = (await db.getMeta('lastPull')) || '1970-01-01T00:00:00Z';
  const margin = new Date(new Date(since).getTime() - 120000).toISOString();
  let from = margin;
  let newest = since;
  for (let page = 0; page < 200; page++) {
    const { data, error } = await client
      .from('items').select('id,col,data,updated_at,deleted,server_at')
      .gt('server_at', from).order('server_at', { ascending: true }).limit(1000);
    if (error) throw new Error('No se pudo leer de la nube: ' + error.message);
    if (!data.length) break;
    await db.applyRemote(data);
    newest = data[data.length - 1].server_at;
    if (data.length < 1000) break;
    from = newest;
  }
  if (newest > since) await db.setMeta('lastPull', newest);
}

// ---------------- Copias de seguridad ----------------
export async function dailyBackup() {
  try {
    const todayKey = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('agenda.lastBackup.' + user.id) === todayKey) return;
    const { data } = await client.from('backups').select('created_at').order('created_at', { ascending: false }).limit(1);
    if (!db.rawAll().length) return;
    if (data?.[0] && data[0].created_at.slice(0, 10) === todayKey) {
      localStorage.setItem('agenda.lastBackup.' + user.id, todayKey);
      return;
    }
    await createBackup('Automática diaria');
    localStorage.setItem('agenda.lastBackup.' + user.id, todayKey);
  } catch (e) { console.warn('Backup diario no realizado', e); }
}

export async function createBackup(label = 'Manual') {
  const items = db.rawAll();
  const { error } = await client.from('backups').insert({ label, item_count: items.length, data: items });
  if (error) throw new Error('No se pudo crear la copia: ' + error.message);
}
export async function listBackups() {
  const { data, error } = await client.from('backups').select('id,created_at,label,item_count').order('created_at', { ascending: false }).limit(40);
  if (error) throw new Error(error.message);
  return data.map((b) => ({ id: b.id, date: b.created_at, label: b.label, count: b.item_count }));
}
export async function getBackup(b) {
  const { data, error } = await client.from('backups').select('data').eq('id', b.id).single();
  if (error) throw new Error(error.message);
  return data.data;
}

export function email() { return user?.email || ''; }
