import * as db from '../db.js';
import * as model from '../model.js';
import * as sync from '../sync.js';
import { icon, sectionHead, openForm, openModal, toast, confirmDialog, COLORS } from '../ui.js';
import { esc, uid, normalize } from '../util.js';
import { applyTheme } from '../app.js';
import { saveFile } from './forms.js';

export const THEMES = [
  { id: 'vanilla', name: 'Vanilla Latte', c: ['#F6EFE6', '#FFFBF5', '#A47551', '#3B2A21'] },
  { id: 'bloom', name: 'Bloom Postcards', c: ['#FBF3F0', '#FFFFFF', '#C97B84', '#4A2C2A'] },
  { id: 'darkbloom', name: 'Dark Bloom', c: ['#1C1416', '#2A1E21', '#D98C9A', '#F3E6E3'] },
  { id: 'mono', name: 'Mono', c: ['#F4F4F2', '#FFFFFF', '#1A1A1A', '#1A1A1A'] },
  { id: 'claret', name: 'Claret & Pink', c: ['#FBF1F1', '#FFFFFF', '#7B1E2B', '#3D0F18'] },
  { id: 'midnight', name: 'Midnight Gold', c: ['#121319', '#1C1D26', '#C9A45C', '#EDE6D6'] },
];

const COL_LABEL = { tasks: 'Tarea', events: 'Evento', goals: 'Meta', habits: 'Hábito', tx: 'Movimiento', savings: 'Ahorro', contrib: 'Aporte', fixed: 'Gasto fijo', journal: 'Diario', notes: 'Nota', payments: 'Pago', habitlog: 'Registro de hábito', daily: 'Día', weekly: 'Semana', budgets: 'Presupuesto', prefs: 'Preferencias' };

function catForm(cat) {
  const p = model.prefs();
  openForm({
    title: cat ? 'Editar categoría' : 'Nueva categoría',
    fields: [
      { name: 'name', label: 'Nombre', required: true, value: cat?.name },
      { name: 'color', label: 'Color', type: 'color', value: cat?.color || COLORS[0] },
    ],
    onSubmit: async (v) => {
      const cats = cat ? p.taskCats.map((c) => (c.id === cat.id ? { ...c, ...v } : c)) : [...p.taskCats, { id: uid('c'), ...v }];
      await model.savePrefs({ taskCats: cats });
      toast('Categoría guardada');
    },
    onDelete: cat ? async () => { await model.savePrefs({ taskCats: p.taskCats.filter((c) => c.id !== cat.id) }); } : null,
  });
}


async function backupsModal() {
  openModal({
    title: 'Copias de seguridad',
    wide: true,
    body: '<p class="muted">Cargando…</p>',
    onMount: async (m, close) => {
      try {
        const list = await db.listBackups();
        m.querySelector('.modal-body').innerHTML = list.length
          ? `<p class="muted small">Se hace una copia automática por día en tu base de datos y se guardan las últimas 30. Restaurar no borra nada: trae de vuelta los datos de esa copia (lo que creaste después se mantiene).</p>
             <ul class="list">${list.map((b, i) => `<li class="row-between"><span>${new Date(b.date).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })} <span class="muted small">· ${esc(b.label || '')} · ${Number(b.count) || 0} datos</span></span><button class="btn ghost small" data-restore="${i}">Restaurar</button></li>`).join('')}</ul>`
          : '<p>Todavía no hay copias. La primera se crea sola hoy.</p>';
        m.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = async () => {
          if (!(await confirmDialog('¿Restaurar esta copia? Los datos de esa fecha vuelven a la agenda. Antes se crea una copia del estado actual por las dudas.', { ok: 'Restaurar', danger: false }))) return;
          b.disabled = true;
          try {
            const target = list[Number(b.dataset.restore)];
            await db.createBackup('Antes de restaurar');
            const items = await db.getBackup(target);
            const n = await db.bulkRestore(items);
            toast(`Copia restaurada (${n} datos)`);
            close();
          } catch (e) { toast(e.message, 'error'); b.disabled = false; }
        }));
      } catch (e) {
        m.querySelector('.modal-body').innerHTML = `<p class="neg">No se pudieron cargar las copias: ${esc(e.message)}</p><p class="muted small">Revisá tu conexión.</p>`;
      }
    },
  });
}

function trashModal() {
  const items = db.deletedItems().filter((r) => !['habitlog', 'daily', 'weekly', 'prefs'].includes(r.col)).slice(0, 200);
  openModal({
    title: 'Papelera',
    wide: true,
    body: items.length
      ? `<p class="muted small">Lo que eliminás queda acá y lo podés recuperar cuando quieras.</p><ul class="list">${items.map((r) => `<li class="row-between"><span><span class="tag soft">${COL_LABEL[r.col] || r.col}</span> ${esc(r.data.title || r.data.name || r.data.note || r.data.category || '(sin título)')} <span class="muted small">· eliminado ${new Date(r.updated_at).toLocaleDateString('es-AR')}</span></span><button class="btn ghost small" data-restore="${esc(r.id)}">Recuperar</button></li>`).join('')}</ul>`
      : '<p>La papelera está vacía.</p>',
    onMount: (m) => m.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = async () => {
      const r = items.find((x) => x.id === b.dataset.restore);
      await db.restore(r);
      b.closest('li').remove();
      toast('Recuperado');
    })),
  });
}

function installModal() {
  openModal({
    title: 'Instalar en el iPhone',
    body: `<ol class="steps-ol">
      <li>Abrí esta página en <strong>Safari</strong>.</li>
      <li>Tocá el botón <strong>Compartir</strong> (el cuadrado con la flecha hacia arriba).</li>
      <li>Bajá y elegí <strong>“Agregar a pantalla de inicio”</strong>.</li>
      <li>Tocá <strong>Agregar</strong>. Vas a ver el ícono de Mi Agenda junto a tus apps.</li>
    </ol>
    <p class="muted small">En Android o en la compu con Chrome: menú ⋮ › “Instalar app”.</p>`,
  });
}

export default {
  render(el) {
    const p = model.prefs();
    const s = db.status;

    el.innerHTML = `<div class="view settings">
      ${sectionHead('Ajustes', 'Personalizá tu agenda')}

      <section class="card">
        <h3 class="card-title">Apariencia</h3>
        <div class="themes">${THEMES.map((t) => `<button class="theme-opt ${p.theme === t.id ? 'on' : ''}" data-theme="${t.id}" aria-pressed="${p.theme === t.id}">
          <span class="theme-prev" style="background:${t.c[0]}"><i style="background:${t.c[1]}"></i><b style="background:${t.c[2]}"></b><em style="background:${t.c[3]}"></em></span>
          <span>${t.name}</span></button>`).join('')}</div>
      </section>

      <section class="card">
        <h3 class="card-title">Tu nombre</h3>
        <form class="quick-line" data-name><input name="n" value="${esc(p.name)}" placeholder="Para saludarte en Inicio" aria-label="Tu nombre"><button class="btn small primary">Guardar</button></form>
      </section>

      <section class="card">
        <div class="card-head"><h3 class="card-title">Categorías de tareas</h3><button class="btn ghost small" data-cat-new>${icon('plus')} Nueva</button></div>
        <div class="chips">${p.taskCats.map((c) => `<button class="chip cat-chip" data-cat="${esc(c.id)}" style="--cat:${esc(c.color)}"><span class="cat-dot"></span>${esc(c.name)}</button>`).join('')}</div>
        <p class="muted small">Tocá una categoría para cambiarle el nombre o el color.</p>
      </section>

      <section class="card">
        <h3 class="card-title">Categorías de finanzas</h3>
        <form class="form" data-fincats>
          <div class="field"><label>Gastos (separadas por coma)</label><textarea name="exp" rows="3">${esc(p.expenseCats.join(', '))}</textarea></div>
          <div class="field"><label>Ingresos (separadas por coma)</label><textarea name="inc" rows="2">${esc(p.incomeCats.join(', '))}</textarea></div>
          <button class="btn small primary">Guardar categorías</button>
        </form>
      </section>

      <section class="card">
        <h3 class="card-title">Mis frases del día</h3>
        <form class="form" data-quotes>
          <div class="field"><label>Una frase por línea. Si dejás esto vacío, se usan las frases de la agenda.</label><textarea name="q" rows="4">${esc(p.quotes.join('\n'))}</textarea></div>
          <button class="btn small primary">Guardar frases</button>
        </form>
      </section>

      <section class="card">
        <h3 class="card-title">Datos y copias de seguridad</h3>
        <p class="small">Estado: <strong>${s.state === 'ok' && !s.pending ? 'todo guardado en la nube' : s.state === 'offline' ? 'sin conexión (se guarda en el dispositivo y se sube después)' : s.state === 'error' ? 'hay un problema al sincronizar' : 'sincronizando'}</strong>${s.pending ? ` · ${s.pending} cambios pendientes` : ''}${s.pending ? ` · ${s.pending} cambios pendientes` : ''}</p>
        <div class="btn-row">
          <button class="btn ghost small" data-backup-now>${icon('cloud')} Crear copia ahora</button>
          <button class="btn ghost small" data-backups>Copias en la nube</button>
          <button class="btn primary small" data-export>${icon('down')} Descargar copia</button>
          <label class="btn ghost small">${icon('up')} Cargar copia<input type="file" accept="application/json,.json" data-import hidden></label>
          <button class="btn ghost small" data-trash>${icon('trash')} Papelera</button>
        </div>
      </section>

      <section class="card">
        <h3 class="card-title">Cuenta</h3>
        <p class="small">Conectada como <strong>${esc(sync.email())}</strong>. Entrá con este mismo email y contraseña desde el celu, el iPad o cualquier compu y vas a ver lo mismo.</p>
        <div class="btn-row">
          <button class="btn ghost small" data-pass>Cambiar contraseña</button>
          <button class="btn ghost small" data-install>Instalar en el iPhone</button>
          <button class="btn ghost small danger-text" data-logout>${icon('logout')} Cerrar sesión</button>
        </div>
      </section>
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = async () => {
      applyTheme(b.dataset.theme);
      await model.savePrefs({ theme: b.dataset.theme });
    }));
    root.querySelector('[data-name]').onsubmit = async (e) => { e.preventDefault(); await model.savePrefs({ name: e.target.n.value.trim() }); toast('Guardado'); };
    root.querySelector('[data-cat-new]').onclick = () => catForm(null);
    root.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => catForm(p.taskCats.find((c) => c.id === b.dataset.cat))));
    root.querySelector('[data-fincats]').onsubmit = async (e) => {
      e.preventDefault();
      const split = (s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))];
      const exp = split(e.target.exp.value), inc = split(e.target.inc.value);
      if (!exp.length || !inc.length) return toast('Dejá al menos una categoría de cada tipo', 'error');
      await model.savePrefs({ expenseCats: exp, incomeCats: inc });
      toast('Categorías guardadas');
    };
    root.querySelector('[data-quotes]').onsubmit = async (e) => {
      e.preventDefault();
      await model.savePrefs({ quotes: e.target.q.value.split('\n').map((x) => x.trim()).filter(Boolean) });
      toast('Frases guardadas');
    };
        root.querySelector('[data-backup-now]').onclick = async (e) => {
      e.target.disabled = true;
      try { await db.createBackup('Manual'); toast('Copia de seguridad creada'); } catch (er) { toast(er.message, 'error'); }
      e.target.disabled = false;
    };
    root.querySelector('[data-backups]').onclick = backupsModal;
    root.querySelector('[data-trash]').onclick = trashModal;
    root.querySelector('[data-install]').onclick = installModal;
    root.querySelector('[data-pass]').onclick = () => openForm({
      title: 'Cambiar contraseña',
      fields: [{ name: 'p', label: 'Contraseña nueva', type: 'password', required: true, validate: (v) => (v.length < 6 ? 'Mínimo 6 caracteres' : null) }],
      onSubmit: async (v) => { await sync.updatePassword(v.p); toast('Contraseña actualizada'); },
    });
    root.querySelector('[data-logout]').onclick = async () => {
      if (!(await confirmDialog('¿Cerrar sesión en este dispositivo? Tus datos quedan guardados en la nube.', { ok: 'Cerrar sesión', danger: false }))) return;
      try { await sync.signOut(); location.hash = ''; location.reload(); } catch (er) { toast(er.message, 'error'); }
    };
    root.querySelector('[data-export]').onclick = () => {
      const data = { app: 'mi-agenda', version: 1, exported: new Date().toISOString(), items: db.rawAll() };
      saveFile(`mi-agenda-copia-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data)).then((ok) => { if (ok) toast('Copia descargada'); });
    };
    root.querySelector('[data-import]').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const items = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(items)) throw new Error('El archivo no parece una copia de Mi Agenda');
        if (!(await confirmDialog(`¿Importar ${items.length} datos de este archivo? Lo que ya tenés se mantiene; si hay datos repetidos, gana el del archivo.`, { ok: 'Importar', danger: false }))) return;
        const n = await db.bulkRestore(items);
        toast(`Importados ${n} datos`);
      } catch (er) { toast('No se pudo importar: ' + er.message, 'error'); }
      e.target.value = '';
    };
  },
};
