import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, progressBar, openForm, toast, ring } from '../ui.js';
import { esc, today, fmtDate, daysBetween, uid } from '../util.js';

let catFilter = '';
let showDone = false;

function goalForm(g = {}) {
  openForm({
    title: g.id ? 'Editar meta' : 'Nueva meta',
    fields: [
      { name: 'name', label: 'Nombre de la meta', required: true, value: g.name },
      { name: 'category', label: 'Categoría', type: 'select', value: g.category || 'Crecimiento personal', options: model.GOAL_CATS.map((c) => ({ value: c, label: c })), half: true },
      { name: 'status', label: 'Estado', type: 'select', value: g.status || 'activa', half: true, options: [{ value: 'activa', label: 'Activa' }, { value: 'pausada', label: 'En pausa' }, { value: 'lograda', label: 'Lograda' }, { value: 'archivada', label: 'Archivada' }] },
      { name: 'description', label: 'Descripción', type: 'textarea', rows: 2, value: g.description },
      { name: 'why', label: '¿Por qué la quiero conseguir?', type: 'textarea', rows: 2, value: g.why },
      { name: 'start', label: 'Fecha de inicio', type: 'date', value: g.start || today(), half: true },
      { name: 'target', label: 'Fecha objetivo', type: 'date', value: g.target, half: true,
        validate: (v, vals) => (v && vals.start && v < vals.start ? 'Tiene que ser posterior al inicio' : null) },
      { name: 'steps', label: 'Pasos para lograrla', type: 'list', value: g.steps || [], placeholder: 'Agregar paso' },
    ],
    onSubmit: async (v) => {
      const cur = g.id ? db.get('goals', g.id) : { log: [] };
      const log = [...(cur.log || [])];
      if (!g.id) log.push({ id: uid('l'), date: today(), text: 'Meta creada' });
      if (cur.status !== 'lograda' && v.status === 'lograda') log.push({ id: uid('l'), date: today(), text: '¡Meta lograda! 🎉' });
      await db.save('goals', { ...cur, ...v, log });
      toast(g.id ? 'Meta actualizada' : 'Meta creada');
    },
    onDelete: g.id ? () => db.remove('goals', g.id) : null,
  });
}

function noteForm(g) {
  openForm({
    title: 'Registrar avance',
    fields: [
      { name: 'date', label: 'Fecha', type: 'date', value: today(), required: true },
      { name: 'text', label: '¿Qué avanzaste?', type: 'textarea', rows: 3, required: true },
    ],
    onSubmit: async (v) => {
      const cur = db.get('goals', g.id);
      await db.save('goals', { ...cur, log: [...(cur.log || []), { id: uid('l'), ...v }] });
      toast('Avance registrado');
    },
  });
}

export default {
  render(el) {
    const t0 = today();
    const all = db.all('goals');
    const goals = all.filter((g) => (showDone ? ['lograda', 'archivada'].includes(g.status) : !['lograda', 'archivada'].includes(g.status)))
      .filter((g) => !catFilter || g.category === catFilter)
      .sort((a, b) => (a.target || '9999').localeCompare(b.target || '9999'));
    const cats = [...new Set(all.map((g) => g.category))];

    el.innerHTML = `<div class="view">
      ${sectionHead('Mis metas', 'Lo que querés lograr, paso a paso', `<button class="btn primary" data-new>${icon('plus')} Nueva meta</button>`)}
      <div class="chips">
        <button class="chip ${!showDone ? 'on' : ''}" data-done="0">Activas</button>
        <button class="chip ${showDone ? 'on' : ''}" data-done="1">Logradas y archivadas</button>
        ${cats.length > 1 ? `<span class="chip-sep"></span>${['', ...cats].map((c) => `<button class="chip ${catFilter === c ? 'on' : ''}" data-cat="${esc(c)}">${c ? esc(c) : 'Todas'}</button>`).join('')}` : ''}
      </div>
      ${goals.length ? `<div class="cards-grid">${goals.map((g) => {
        const p = model.goalProgress(g);
        const left = g.target ? daysBetween(t0, g.target) : null;
        const steps = g.steps || [];
        return `<article class="card goal" data-goal="${esc(g.id)}">
          <div class="goal-head">
            ${ring(p, 64)}
            <div class="grow"><span class="tag soft">${esc(g.category || '')}</span>${g.status === 'pausada' ? ' <span class="tag">En pausa</span>' : ''}
              <h3>${esc(g.name)}</h3>
              <p class="muted small">${g.target ? `Objetivo: ${fmtDate(g.target, { weekday: false, year: true })}${left != null && g.status !== 'lograda' ? ` · ${left >= 0 ? `faltan ${left} días` : `vencida hace ${-left} días`}` : ''}` : 'Sin fecha objetivo'}</p></div>
            <button class="icon-btn" data-edit aria-label="Editar">${icon('edit')}</button>
          </div>
          ${g.description ? `<p>${esc(g.description)}</p>` : ''}
          ${g.why ? `<p class="why"><span>Por qué:</span> ${esc(g.why)}</p>` : ''}
          ${steps.length ? `<ul class="steps">${steps.map((s) => `<li class="${s.done ? 'done' : ''}"><button class="mini-check ${s.done ? 'on' : ''}" data-step="${esc(s.id)}" aria-label="${esc(s.text)}">${icon('check')}</button><span>${esc(s.text)}</span></li>`).join('')}</ul>${progressBar(p)}<p class="muted small">${steps.filter((s) => s.done).length} de ${steps.length} pasos</p>` : '<p class="muted small">Agregá pasos para que el progreso se calcule solo.</p>'}
          <details class="log"><summary>Historial de avances (${(g.log || []).length})</summary>
            <ul>${[...(g.log || [])].reverse().map((l) => `<li><span class="muted small">${fmtDate(l.date, { short: true })}</span> ${esc(l.text)}</li>`).join('')}</ul>
          </details>
          <div class="btn-row"><button class="btn ghost small" data-log>${icon('plus')} Registrar avance</button>${g.status !== 'lograda' && p === 100 && steps.length ? '<button class="btn primary small" data-win>Marcar como lograda</button>' : ''}</div>
        </article>`;
      }).join('')}</div>` : `<section class="card">${empty(showDone ? 'Todavía no hay metas logradas.' : 'Creá tu primera meta: estudio, trabajo, salud, viajes, compras, finanzas o crecimiento personal.', showDone ? '' : `<button class="btn primary small" data-new>${icon('plus')} Nueva meta</button>`)}</section>`}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => goalForm()));
    root.querySelectorAll('[data-done]').forEach((b) => (b.onclick = () => { showDone = b.dataset.done === '1'; this.render(el); }));
    root.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { catFilter = b.dataset.cat; this.render(el); }));
    root.querySelectorAll('[data-goal]').forEach((card) => {
      const g = () => db.get('goals', card.dataset.goal);
      card.querySelector('[data-edit]').onclick = () => goalForm(g());
      card.querySelector('[data-log]').onclick = () => noteForm(g());
      card.querySelector('[data-win]')?.addEventListener('click', async () => {
        const cur = g();
        await db.save('goals', { ...cur, status: 'lograda', log: [...(cur.log || []), { id: uid('l'), date: today(), text: '¡Meta lograda! 🎉' }] });
        toast('¡Felicitaciones! Meta lograda 🎉');
      });
      card.querySelectorAll('[data-step]').forEach((b) => (b.onclick = async () => {
        const cur = g();
        let txt = '';
        const steps = cur.steps.map((s) => {
          if (s.id !== b.dataset.step) return s;
          txt = s.text;
          return { ...s, done: !s.done, doneAt: !s.done ? today() : null };
        });
        const nowDone = steps.find((s) => s.id === b.dataset.step).done;
        const log = [...(cur.log || [])];
        if (nowDone) log.push({ id: uid('l'), date: today(), text: `Paso completado: ${txt}` });
        await db.save('goals', { ...cur, steps, log });
      }));
    });
  },
};
