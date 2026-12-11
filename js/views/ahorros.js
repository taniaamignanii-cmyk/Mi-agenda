import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, openForm, toast, progressBar, confirmDialog } from '../ui.js';
import { esc, fmtMoney, today, fmtDate, daysBetween, pct } from '../util.js';

function savingForm(s = {}) {
  openForm({
    title: s.id ? 'Editar objetivo' : 'Nuevo objetivo de ahorro',
    fields: [
      { name: 'name', label: 'Para qué ahorrás', required: true, value: s.name, placeholder: 'Ej.: Vacaciones, fondo de emergencia, computadora' },
      { name: 'icon', label: 'Ícono', type: 'emoji', value: s.icon || '💰' },
      { name: 'target', label: 'Cuánto querés ahorrar ($)', type: 'money', required: true, value: s.target ?? '', half: true },
      { name: 'targetDate', label: 'Fecha objetivo', type: 'date', value: s.targetDate, half: true },
      { name: 'color', label: 'Color', type: 'color', value: s.color || '#C9A45C' },
    ],
    onSubmit: async (v) => {
      await db.save('savings', { ...(s.id ? db.get('savings', s.id) : { created: today() }), ...v });
      toast(s.id ? 'Objetivo actualizado' : 'Objetivo creado');
    },
    onDelete: s.id ? async () => {
      await db.remove('savings', s.id);
      for (const c of db.all('contrib').filter((c) => c.savingId === s.id)) await db.remove('contrib', c.id);
    } : null,
  });
}

function contribForm(s, kind = 'aporte') {
  openForm({
    title: kind === 'aporte' ? `Sumar a “${s.name}”` : `Retirar de “${s.name}”`,
    fields: [
      { name: 'amount', label: 'Importe ($)', type: 'money', required: true, half: true },
      { name: 'date', label: 'Fecha', type: 'date', value: today(), required: true, half: true },
      { name: 'note', label: 'Nota', placeholder: 'Opcional' },
    ],
    onSubmit: async (v) => {
      await db.save('contrib', { savingId: s.id, ...v, amount: kind === 'aporte' ? v.amount : -v.amount });
      const total = model.savingTotal(s.id);
      toast(total >= s.target ? '¡Llegaste a tu objetivo! 🎉' : kind === 'aporte' ? 'Aporte registrado' : 'Retiro registrado');
    },
  });
}

export default {
  render(el) {
    const t0 = today();
    const list = db.all('savings').sort((a, b) => (a.targetDate || '9999').localeCompare(b.targetDate || '9999'));
    const totalSaved = list.reduce((a, s) => a + model.savingTotal(s.id), 0);
    const totalTarget = list.reduce((a, s) => a + (s.target || 0), 0);

    el.innerHTML = `<div class="view">
      ${sectionHead('Ahorros', 'Tus objetivos de ahorro', `<button class="btn primary" data-new>${icon('plus')} Nuevo objetivo</button>`)}
      ${list.length ? `<div class="stats-row">
        <div class="card stat"><span class="muted small">Ahorrado en total</span><strong class="pos">${fmtMoney(totalSaved)}</strong></div>
        <div class="card stat"><span class="muted small">Meta total</span><strong>${fmtMoney(totalTarget)}</strong>${progressBar(pct(totalSaved, totalTarget))}</div>
      </div>` : ''}
      ${list.length ? `<div class="cards-grid">${list.map((s) => {
        const saved = model.savingTotal(s.id);
        const left = Math.max(0, (s.target || 0) - saved);
        const p = pct(saved, s.target);
        const days = s.targetDate ? daysBetween(t0, s.targetDate) : null;
        const months = days != null ? Math.max(1, Math.ceil(days / 30.4)) : null;
        const contribs = db.all('contrib').filter((c) => c.savingId === s.id).sort((a, b) => b.date.localeCompare(a.date));
        return `<article class="card saving" data-saving="${esc(s.id)}" style="--c:${esc(s.color || 'var(--gold)')}">
          <div class="goal-head"><span class="habit-icon">${esc(s.icon || '💰')}</span>
            <div class="grow"><h3>${esc(s.name)}</h3><p class="muted small">${s.targetDate ? `Para el ${fmtDate(s.targetDate, { weekday: false, year: true })}` : 'Sin fecha objetivo'}</p></div>
            <button class="icon-btn" data-edit aria-label="Editar">${icon('edit')}</button></div>
          <div class="saving-nums"><strong>${fmtMoney(saved)}</strong><span class="muted"> de ${fmtMoney(s.target)}</span></div>
          ${progressBar(Math.min(100, p))}
          <p class="small">${left > 0 ? `Te faltan <strong>${fmtMoney(left)}</strong> (${p}% logrado)` : '<strong>¡Objetivo cumplido! 🎉</strong>'}
            ${left > 0 && days != null ? (days >= 0 ? `<br><span class="muted">Para llegar a tiempo: ${fmtMoney(left / months)} por mes</span>` : '<br><span class="neg">La fecha objetivo ya pasó</span>') : ''}</p>
          <div class="btn-row"><button class="btn primary small" data-add>${icon('plus')} Sumar</button><button class="btn ghost small" data-out>Retirar</button></div>
          <details class="log"><summary>Historial de aportes (${contribs.length})</summary>
            <ul>${contribs.map((c) => `<li class="row-between"><span><span class="muted small">${fmtDate(c.date, { short: true })}</span> ${esc(c.note || '')}</span><span class="${c.amount < 0 ? 'neg' : 'pos'}">${c.amount < 0 ? '−' : '+'}${fmtMoney(Math.abs(c.amount))} <button class="icon-btn tiny" data-rm-c="${esc(c.id)}" aria-label="Eliminar aporte">${icon('x')}</button></span></li>`).join('') || '<li class="muted small">Todavía no hay aportes.</li>'}</ul>
          </details>
        </article>`;
      }).join('')}</div>` : `<section class="card">${empty('Creá un objetivo de ahorro: vacaciones, fondo de emergencia, computadora, ropa…', `<button class="btn primary small" data-new>${icon('plus')} Nuevo objetivo</button>`)}</section>`}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => savingForm()));
    root.querySelectorAll('[data-saving]').forEach((card) => {
      const s = () => db.get('savings', card.dataset.saving);
      card.querySelector('[data-edit]').onclick = () => savingForm(s());
      card.querySelector('[data-add]').onclick = () => contribForm(s(), 'aporte');
      card.querySelector('[data-out]').onclick = () => contribForm(s(), 'retiro');
      card.querySelectorAll('[data-rm-c]').forEach((b) => (b.onclick = async () => {
        if (await confirmDialog('¿Eliminar este aporte del historial?')) { await db.remove('contrib', b.dataset.rmC); toast('Aporte eliminado'); }
      }));
    });
  },
};
