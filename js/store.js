// Almacenamiento local (IndexedDB) + bandeja de salida de cambios pendientes.
// Cada registro: { id, col, data, updated_at (ms), deleted }
// La nube (sync.js) es la copia permanente; IndexedDB permite trabajar sin conexión.

import { uid } from './util.js';

let idb = null;
const mem = new Map(); // col -> Map(id -> record)
const listeners = new Set();
let outboxCount = 0;

function req(r) {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function txDone(tx) {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error || new Error('Transacción abortada'));
  });
}

export async function openStore(userId) {
  if (idb) idb.close();
  mem.clear();
  idb = await new Promise((res, rej) => {
    const r = indexedDB.open('agenda-' + userId, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('outbox', { keyPath: 'id' });
      db.createObjectStore('meta');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = idb.transaction(['items', 'outbox'], 'readonly');
  const rows = await req(tx.objectStore('items').getAll());
  outboxCount = await req(tx.objectStore('outbox').count());
  for (const r of rows) put(r);
  try { await navigator.storage?.persist?.(); } catch {}
  emit({ type: 'load' });
}

export function isOpen() { return !!idb; }

function put(r) {
  if (!mem.has(r.col)) mem.set(r.col, new Map());
  mem.get(r.col).set(r.id, r);
}

function emit(ev) { for (const fn of listeners) fn(ev); }
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const view = (r) => ({ ...r.data, id: r.id, _updated: r.updated_at });

export function all(col) {
  const m = mem.get(col);
  if (!m) return [];
  const out = [];
  for (const r of m.values()) if (!r.deleted) out.push(view(r));
  return out;
}
export function get(col, id) {
  const r = mem.get(col)?.get(id);
  return r && !r.deleted ? view(r) : null;
}
export function deletedItems() {
  const out = [];
  for (const m of mem.values()) for (const r of m.values()) if (r.deleted) out.push(r);
  return out.sort((a, b) => b.updated_at - a.updated_at);
}
export function rawAll() {
  const out = [];
  for (const m of mem.values()) for (const r of m.values()) out.push(r);
  return out;
}

async function writeLocal(rec) {
  put(rec);
  const tx = idb.transaction(['items', 'outbox'], 'readwrite');
  tx.objectStore('items').put(rec);
  tx.objectStore('outbox').put({ id: rec.id, updated_at: rec.updated_at });
  await txDone(tx);
  outboxCount = await countOutbox();
}

async function countOutbox() {
  return req(idb.transaction('outbox').objectStore('outbox').count());
}
export function pendingCount() { return outboxCount; }

// Guarda (crea o actualiza) un objeto. Devuelve el objeto con su id.
export async function save(col, obj) {
  const { id: givenId, _updated, ...data } = obj;
  const id = givenId || uid(col.slice(0, 2) + '_');
  const prev = mem.get(col)?.get(id);
  const rec = {
    id, col, data,
    updated_at: Math.max(Date.now(), (prev?.updated_at || 0) + 1),
    deleted: false,
  };
  await writeLocal(rec);
  emit({ type: 'local', col, id });
  return { ...data, id };
}

// Borrado "suave": queda en la papelera y se puede recuperar desde Ajustes.
export async function remove(col, id) {
  const prev = mem.get(col)?.get(id);
  if (!prev) return;
  const rec = { ...prev, deleted: true, updated_at: Math.max(Date.now(), prev.updated_at + 1) };
  await writeLocal(rec);
  emit({ type: 'local', col, id });
}
export async function restore(rec) {
  const r = { ...rec, deleted: false, updated_at: Math.max(Date.now(), rec.updated_at + 1) };
  await writeLocal(r);
  emit({ type: 'local', col: r.col, id: r.id });
}

// Cambios que todavía no llegaron a la nube
export async function getOutbox(limit = 200) {
  const keys = await req(idb.transaction('outbox').objectStore('outbox').getAll(null, limit));
  const out = [];
  for (const k of keys) {
    const r = mem.get(findCol(k.id))?.get(k.id);
    if (r) out.push(r);
  }
  return out;
}
function findCol(id) {
  for (const [col, m] of mem) if (m.has(id)) return col;
  return null;
}

// La nube confirmó estos registros: se quitan de la bandeja si no cambiaron después.
export async function ackPushed(recs) {
  const pending = await outboxMap();
  const tx = idb.transaction('outbox', 'readwrite');
  const os = tx.objectStore('outbox');
  for (const r of recs) {
    const cur = pending.get(r.id);
    if (cur !== undefined && cur <= r.updated_at) os.delete(r.id);
  }
  await txDone(tx);
  outboxCount = await countOutbox();
}

async function outboxMap() {
  const rows = await req(idb.transaction('outbox').objectStore('outbox').getAll());
  return new Map(rows.map((r) => [r.id, r.updated_at]));
}

// Aplica registros que vienen de la nube: gana la versión más reciente (por registro).
export async function applyRemote(rows) {
  const changed = [];
  for (const row of rows) {
    const rec = {
      id: row.id, col: row.col, data: row.data || {},
      updated_at: Number(row.updated_at), deleted: !!row.deleted,
    };
    const local = mem.get(rec.col)?.get(rec.id);
    if (!local || rec.updated_at > local.updated_at) changed.push(rec);
  }
  if (!changed.length) return 0;
  const pending = await outboxMap();
  const tx = idb.transaction(['items', 'outbox'], 'readwrite');
  const ob = tx.objectStore('outbox');
  for (const rec of changed) {
    put(rec);
    tx.objectStore('items').put(rec);
    // si había un cambio local más viejo pendiente, la versión de la nube lo reemplaza
    const cur = pending.get(rec.id);
    if (cur !== undefined && cur <= rec.updated_at) ob.delete(rec.id);
  }
  await txDone(tx);
  outboxCount = await countOutbox();
  emit({ type: 'remote', count: changed.length });
  return changed.length;
}

export async function getMeta(key) {
  if (!idb) return null;
  return req(idb.transaction('meta').objectStore('meta').get(key));
}
export async function setMeta(key, val) {
  const tx = idb.transaction('meta', 'readwrite');
  tx.objectStore('meta').put(val, key);
  await txDone(tx);
}

export function closeStore() {
  if (idb) idb.close();
  idb = null;
  mem.clear();
}

// Restaura registros (desde copia de seguridad o archivo): quedan como la versión más nueva.
export async function bulkRestore(recs) {
  const now = Date.now();
  const tx = idb.transaction(['items', 'outbox'], 'readwrite');
  let i = 0;
  for (const r of recs) {
    if (!r || !r.id || !r.col) continue;
    const prev = mem.get(r.col)?.get(r.id);
    const rec = { id: r.id, col: r.col, data: r.data || {}, deleted: !!r.deleted,
      updated_at: Math.max(now + i++, (prev?.updated_at || 0) + 1) };
    put(rec);
    tx.objectStore('items').put(rec);
    tx.objectStore('outbox').put({ id: rec.id, updated_at: rec.updated_at });
  }
  await txDone(tx);
  outboxCount = await countOutbox();
  emit({ type: 'local', col: '*' });
  return i;
}
