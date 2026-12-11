import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, openForm, toast, progressBar, confirmDialog } from '../ui.js';
import { esc, fmtMoney, fmtMonth, addMonths, ym, today, fmtDate, daysBetween, relDays, pct } from '../util.js';

function fixedForm(f = {}) {
  openForm({
    title: f.id ? 'Editar gasto fijo' : 'Nuevo gasto fijo',
    fields: [
      { name: 'name', label: 'Nombre del gasto', required: true, value: f.name, placeholder: 'Ej.: Alquiler, Internet, Netflix' },
      { name: 'category', label: 'Tipo', type: 'select', value: f.category || 'Servicios', half: true, options: model.FIXED_CATS.map((c) => ({ value: c, label: c })) },
      { name: 'amount', label: 'Importe ($)', type: 'money', required: true, value: f.amount ?? '', half: true },
      { name: 'dueDay', label: 'Día de vencimiento', type: 'number', required: true, value: f.dueDay ?? 10, min: 1, max: 31, half: true },
      { name: 'freq', label: 'Frecuencia', type: 'select', value: f.freq || 'mensual', options: model.FREQS, half: true },
      { name: 'startMonth', label: 'Primer vencimiento (mes)', type: 'month', value: f.startMonth || ym(new Date()), half: true, required: true, placeholder: 'AAAA-MM', validate: (v) => (/^\d{4}-\d\d$/.test(v) ? null : 'Usá el formato AAAA-MM, ej.: 2027-01') },
      { name: 'remindDays', label: 'Recordarme', type: 'select', value: String(f.remindDays ?? 3), half: true,
        options: [{ value: '-1', label: 'Sin recordatorio' }, { value: '0', label: 'El día que vence' }, { value: '1', label: '1 día antes' }, { value: '3', label: '3 días antes' }, { value: '5', label: '5 días antes' }, { value: '7', label: '1 semana antes' }] },
      { name: 'active', label: 'Activo', type: 'checkbox', value: f.active !== false },
      { name: 'notes', label: 'Notas', type: 'textarea', rows: 2, value: f.notes, placeholder: 'Ej.: se paga por transferencia' },
    ],
    onSubmit: async (v) => {
      const dd = Math.round(v.dueDay);
      if (dd < 1 || dd > 31) throw new Error('El día de vencimiento tiene que estar entre 1 y 31');
      await db.save('fixed', { ...(f.id ? db.get('fixed', f.id) : {}), ...v, dueDay: dd, remindDays: Number(v.remindDays) });
      toast(f.id ? 'Gasto fijo actualizado' : 'Gasto fijo agregado');
    },
    onDelete: f.id ? () => db.remove('fixed', f.id) : null,
  });
}

function payForm(f, month) {
  openForm({
    title: `Pagar ${f.name}`,
    fields: [
      { name: 'amount', label: 'Importe pagado ($)', type: 'money', required: true, value: f.amount, half: true },
      { name: 'paidAt', label: 'Fecha de pago', type: 'date', required: true, value: today(), half: true },
      { name: 'toFinance', label: 'Registrarlo también como gasto en Mis finanzas', type: 'checkbox', value: true },
    ],
    submitLabel: 'Marcar como pagado',
    onSubmit: async (v) => {
      let txId = null;
      if (v.toFinance) {
        const cat = model.prefs().expenseCats.includes(f.category) ? f.category : 'Servicios';
        const tx = await db.save('tx', { type: 'gasto', amount: v.amount, category: cat, date: v.paidAt, note: f.name, fixedId: f.id });
        txId = tx.id;
      }
      await db.save('payments', { id: model.paymentId(f.id, month), fixedId: f.id, period: month, paid: true, paidAt: v.paidAt, amount: v.amount, txId });
      toast('Marcado como pagado');
    },
  });
}

export default {
  render(el, params) {
    const month = /^\d{4}-\d\d$/.test(params[0] || '') ? params[0] : ym(new Date());
    const t0 = today();
    const all = db.all('fixed').sort((a, b) => (a.dueDay || 0) - (b.dueDay || 0));
    const due = all.filter((f) => model.fixedDueIn(f, month));
    const inactive = all.filter((f) => f.active === false);
    const others = all.filter((f) => f.active !== false && !model.fixedDueIn(f, month));
    const total = due.reduce((a, f) => a + (model.fixedPayment(f.id, month)?.amount ?? f.amount ?? 0), 0);
    const paid = due.filter((f) => model.fixedPayment(f.id, month)?.paid);
    const paidTotal = paid.reduce((a, f) => a + (model.fixedPayment(f.id, month).amount || 0), 0);

    const row = (f) => {
      const pay = model.fixedPayment(f.id, month);
      const dd = model.fixedDueDate(f, month);
      const n = daysBetween(t0, dd);
      const hist = db.all('payments').filter((p) => p.fixedId === f.id && p.paid).sort((a, b) => b.period.localeCompare(a.period));
      return `<li class="fixed ${pay?.paid ? 'paid' : n < 0 ? 'late' : n <= (f.remindDays ?? 3) ? 'soon' : ''}" data-fixed="${esc(f.id)}">
        <button class="check" data-pay aria-pressed="${!!pay?.paid}" aria-label="${pay?.paid ? 'Marcar como pendiente' : 'Marcar como pagado'}">${icon('check')}</button>
        <div class="grow" data-edit>
          <div class="task-title">${esc(f.name)}</div>
          <div class="task-meta"><span class="tag soft">${esc(f.category || '')}</span><span>Vence ${fmtDate(dd, { short: true })}</span>
            ${pay?.paid ? `<span class="pos">Pagado el ${fmtDate(pay.paidAt, { short: true })}</span>` : `<span class="${n < 0 ? 'neg' : ''}">${n < 0 ? `Vencido hace ${-n} días` : relDays(n)}</span>`}
            <span>${esc(model.FREQS.find((x) => x.value === f.freq)?.label || 'Mensual')}</span></div>
          <details class="log" onclick="event.stopPropagation()"><summary>Historial de pagos (${hist.length})</summary><ul>${hist.map((p) => `<li class="row-between"><span>${fmtMonth(p.period)}</span><span>${fmtMoney(p.amount)} · ${fmtDate(p.paidAt, { short: true })}</span></li>`).join('') || '<li class="muted small">Sin pagos registrados.</li>'}</ul></details>
        </div>
        <strong>${fmtMoney(pay?.amount ?? f.amount)}</strong>
      </li>`;
    };

    el.innerHTML = `<div class="view">
      ${sectionHead('Gastos fijos', fmtMonth(month),
        `<a class="icon-btn" href="#/fijos/${addMonths(month + '-01', -1).slice(0, 7)}" aria-label="Mes anterior">${icon('left')}</a>
         ${month !== ym(new Date()) ? `<a class="btn ghost small" href="#/fijos">Hoy</a>` : ''}
         <a class="icon-btn" href="#/fijos/${addMonths(month + '-01', 1).slice(0, 7)}" aria-label="Mes siguiente">${icon('right')}</a>`)}
      <div class="btn-row"><button class="btn primary" data-new>${icon('plus')} Nuevo gasto fijo</button></div>
      ${due.length ? `<div class="stats-row">
        <div class="card stat"><span class="muted small">Total del mes</span><strong>${fmtMoney(total)}</strong></div>
        <div class="card stat"><span class="muted small">Pagado</span><strong class="pos">${fmtMoney(paidTotal)}</strong>${progressBar(pct(paid.length, due.length))}<span class="muted small">${paid.length} de ${due.length}</span></div>
        <div class="card stat"><span class="muted small">Pendiente</span><strong class="neg">${fmtMoney(total - paidTotal)}</strong></div>
      </div>` : ''}
      <section class="card">
        <h3 class="card-title">Vencen en ${fmtMonth(month)}</h3>
        ${due.length ? `<ul class="list fixed-list">${due.map(row).join('')}</ul>` : empty(all.length ? 'Nada vence este mes.' : 'Agregá tus gastos recurrentes: alquiler, gimnasio, internet, servicios, suscripciones, celular…')}
      </section>
      ${others.length ? `<section class="card"><h3 class="card-title">No vencen este mes</h3><ul class="list">${others.map((f) => `<li class="row-between" data-fixed="${esc(f.id)}"><span data-edit>${esc(f.name)} <span class="muted small">· ${esc(model.FREQS.find((x) => x.value === f.freq)?.label)}</span></span><span>${fmtMoney(f.amount)}</span></li>`).join('')}</ul></section>` : ''}
      ${inactive.length ? `<section class="card"><h3 class="card-title">Inactivos</h3><ul class="list">${inactive.map((f) => `<li class="row-between muted" data-fixed="${esc(f.id)}"><span data-edit>${esc(f.name)}</span><span>${fmtMoney(f.amount)}</span></li>`).join('')}</ul></section>` : ''}
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => fixedForm()));
    root.querySelectorAll('[data-fixed]').forEach((li) => {
      const f = () => db.get('fixed', li.dataset.fixed);
      li.querySelector('[data-edit]').onclick = () => fixedForm(f());
      li.querySelector('[data-pay]')?.addEventListener('click', async () => {
        const pay = model.fixedPayment(li.dataset.fixed, month);
        if (pay?.paid) {
          if (!(await confirmDialog('¿Volver a marcarlo como pendiente?' + (pay.txId ? ' También se quita el gasto registrado en Mis finanzas.' : ''), { ok: 'Sí, pendiente', danger: false }))) return;
          await db.save('payments', { ...pay, paid: false });
          if (pay.txId) await db.remove('tx', pay.txId);
          toast('Marcado como pendiente');
        } else payForm(f(), month);
      });
    });
  },
};
