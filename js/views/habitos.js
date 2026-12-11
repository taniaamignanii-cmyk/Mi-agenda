import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, openForm, openModal, toast, progressBar } from '../ui.js';
import { esc, today, addDays, weekStart, DIAS_CORTOS, fmtDate, fmtMonth, ym, addMonths, daysInMonth } from '../util.js';

let showArchived = false;

function habitForm(h = {}) {
  openForm({
    title: h.id ? 'Editar hábito' : 'Nuevo hábito',
    fields: [
      { name: 'name', label: 'Nombre', required: true, value: h.name, placeholder: 'Ej.: Tomar 2 litros de agua' },
      { name: 'icon', label: 'Ícono', type: 'emoji', value: h.icon || '✨' },
      { name: 'color', label: 'Color', type: 'color', value: h.color || '#C97B84' },
      { name: 'freq', label: 'Frecuencia', type: 'select', value: h.freq || 'daily', half: true, options: [{ value: 'daily', label: 'Diario' }, { value: 'weekly', label: 'Semanal (X veces por semana)' }] },
      { name: 'perWeek', label: 'Veces por semana (si es semanal)', type: 'number', value: h.perWeek ?? 3, min: 1, max: 7, half: true },
      { name: 'days', label: 'Días (si es diario; vacío = todos)', type: 'days', value: h.days || [] },
      { name: 'start', label: 'Empezó el', type: 'date', value: h.start || today(), half: true },
      { name: 'archived', label: 'Archivado (deja de aparecer en el día)', type: 'checkbox', value: h.archived },
    ],
    onSubmit: async (v) => {
      await db.save('habits', { ...(h.id ? db.get('habits', h.id) : {}), ...v, perWeek: Math.max(1, Math.min(7, Number(v.perWeek) || 1)) });
      toast(h.id ? 'Hábito actualizado' : 'Hábito creado');
    },
    onDelete: h.id ? () => db.remove('habits', h.id) : null,
  });
}

// Historial: calendario de un mes por hábito, se puede corregir tocando los días
function historyModal(h) {
  let month = ym(new Date());
  const draw = (m) => {
    const [y, mo] = month.split('-').map(Number);
    const n = daysInMonth(y, mo - 1);
    const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
    const rate = model.habitRate(h, `${month}-01`, `${month}-${String(n).padStart(2, '0')}`);
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="cal-cell empty"></span>';
    for (let d = 1; d <= n; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      const on = model.habitDone(h.id, ds);
      const fut = ds > today();
      cells += `<button class="cal-cell hcell ${on ? 'on' : ''} ${!model.habitScheduled(h, ds) ? 'off' : ''}" ${fut ? 'disabled' : ''} data-d="${ds}" aria-pressed="${on}" aria-label="${fmtDate(ds)}"><span class="num">${d}</span></button>`;
    }
    m.querySelector('.modal-body').innerHTML = `
      <div class="row-between"><button class="icon-btn" data-prev aria-label="Mes anterior">${icon('left')}</button><strong>${fmtMonth(month)}</strong><button class="icon-btn" data-next aria-label="Mes siguiente">${icon('right')}</button></div>
      <div class="cal habit-cal" style="--c:${esc(h.color || 'var(--accent)')}"><div class="cal-head">${DIAS_CORTOS.map((x) => `<span>${x}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div>
      <p class="muted small">Cumplimiento del mes: <strong>${rate ?? 0}%</strong>. Tocá un día para corregirlo.</p>`;
    m.querySelector('[data-prev]').onclick = () => { month = addMonths(month + '-01', -1).slice(0, 7); draw(m); };
    m.querySelector('[data-next]').onclick = () => { month = addMonths(month + '-01', 1).slice(0, 7); draw(m); };
    m.querySelectorAll('[data-d]').forEach((b) => (b.onclick = async () => { await model.toggleHabit(h.id, b.dataset.d); draw(m); }));
  };
  openModal({ title: `${h.icon || ''} ${h.name}`, body: '', onMount: (m) => draw(m) });
}

export default {
  render(el) {
    const t0 = today();
    const ws = weekStart(t0);
    const days = [...Array(7)].map((_, i) => addDays(ws, i));
    const habits = db.all('habits').filter((h) => !!h.archived === showArchived).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const monthStart = t0.slice(0, 8) + '01';
    const active = db.all('habits').filter((h) => !h.archived);
    const rates = active.map((h) => model.habitRate(h, monthStart, t0)).filter((x) => x != null);
    const avgMonth = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : 0;
    const wRates = active.map((h) => model.habitRate(h, ws, t0)).filter((x) => x != null);
    const avgWeek = wRates.length ? Math.round(wRates.reduce((a, b) => a + b, 0) / wRates.length) : 0;

    el.innerHTML = `<div class="view">
      ${sectionHead('Hábitos', 'Pequeñas acciones que repetís todos los días', `<button class="btn primary" data-new>${icon('plus')} Nuevo hábito</button>`)}
      ${active.length ? `<div class="stats-row">
        <div class="card stat"><span class="muted small">Esta semana</span><strong>${avgWeek}%</strong>${progressBar(avgWeek)}</div>
        <div class="card stat"><span class="muted small">Este mes</span><strong>${avgMonth}%</strong>${progressBar(avgMonth)}</div>
        <div class="card stat"><span class="muted small">Hábitos activos</span><strong>${active.length}</strong></div>
      </div>` : ''}
      <div class="chips"><button class="chip ${!showArchived ? 'on' : ''}" data-arch="0">Activos</button><button class="chip ${showArchived ? 'on' : ''}" data-arch="1">Archivados</button></div>
      ${habits.length ? `<div class="habit-list">${habits.map((h) => {
        const s = model.habitStreak(h, t0);
        const best = model.habitBestStreak(h);
        const wr = model.habitRate(h, ws, t0);
        const mr = model.habitRate(h, monthStart, t0);
        const weekCount = days.filter((d) => model.habitDone(h.id, d)).length;
        return `<article class="card habit" data-habit="${esc(h.id)}" style="--c:${esc(h.color || 'var(--accent)')}">
          <div class="habit-head">
            <span class="habit-icon">${esc(h.icon || '✨')}</span>
            <div class="grow"><h3>${esc(h.name)}</h3>
              <p class="muted small">${h.freq === 'weekly' ? `${weekCount} de ${h.perWeek || 1} esta semana` : h.days?.length && h.days.length < 7 ? h.days.map((x) => DIAS_CORTOS[x]).join(', ') : 'Todos los días'}</p></div>
            <div class="streak" title="Racha actual"><strong>${s.n}</strong><span>${s.unit}</span></div>
          </div>
          <div class="week-strip">${days.map((d, i) => {
            const on = model.habitDone(h.id, d);
            const sch = model.habitScheduled(h, d);
            return `<button class="hday ${on ? 'on' : ''} ${d === t0 ? 'today' : ''} ${!sch ? 'off' : ''}" data-d="${d}" ${d > t0 ? 'disabled' : ''} aria-pressed="${on}" aria-label="${fmtDate(d)}"><span>${DIAS_CORTOS[i][0].toUpperCase()}</span><i>${on ? icon('check') : Number(d.slice(8))}</i></button>`;
          }).join('')}</div>
          <div class="habit-stats">
            <span>Semana <strong>${wr ?? 0}%</strong></span><span>Mes <strong>${mr ?? 0}%</strong></span>${best != null ? `<span>Mejor racha <strong>${best}</strong></span>` : ''}
          </div>
          <div class="btn-row"><button class="btn ghost small" data-hist>${icon('month')} Historial</button><button class="btn ghost small" data-edit>${icon('edit')} Editar</button></div>
        </article>`;
      }).join('')}</div>` : `<section class="card">${empty(showArchived ? 'No hay hábitos archivados.' : 'Creá tus propios hábitos: tomar agua, hacer ejercicio, leer, estudiar, skincare, ordenar, dormir bien…', showArchived ? '' : `<button class="btn primary small" data-new>${icon('plus')} Crear hábito</button>`)}</section>`}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => habitForm()));
    root.querySelectorAll('[data-arch]').forEach((b) => (b.onclick = () => { showArchived = b.dataset.arch === '1'; this.render(el); }));
    root.querySelectorAll('[data-habit]').forEach((card) => {
      const h = () => db.get('habits', card.dataset.habit);
      card.querySelector('[data-edit]').onclick = () => habitForm(h());
      card.querySelector('[data-hist]').onclick = () => historyModal(h());
      card.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => {
        b.classList.toggle('on');
        model.toggleHabit(card.dataset.habit, b.dataset.d);
      }));
    });
  },
};
