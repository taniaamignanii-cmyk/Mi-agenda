// Punto único de acceso a los datos: guardado local (IndexedDB) + nube (Supabase).
export { all, get, save, remove, restore, bulkRestore, deletedItems, rawAll, onChange, pendingCount, isOpen } from './store.js';
export { status, onStatus, listBackups, createBackup, getBackup, dailyBackup, syncNow as retryAll } from './sync.js';
export const COLS = ['prefs', 'daily', 'weekly', 'tasks', 'events', 'goals', 'habits', 'habitlog', 'tx', 'budgets', 'savings', 'contrib', 'fixed', 'payments', 'journal', 'notes', 'subjects'];
export const allLoaded = () => true;
export function lastExport() { try { return Number(localStorage.getItem('mi-agenda.lastExport')) || 0; } catch { return 0; } }
export function markExport() { try { localStorage.setItem('mi-agenda.lastExport', String(Date.now())); } catch {} }
