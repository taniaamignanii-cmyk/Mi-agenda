import * as db from '../db.js';
import * as model from '../model.js';
import { icon, sectionHead, empty, openForm, toast, progressBar } from '../ui.js';
import { esc, fmtMoney, fmtMonth, addMonths, ym, fmtDate, normalize, MESES, pct } from '../util.js';
import { txForm } from './forms.js';

const PALETTE = ['#7B1E2B', '#C97B84', '#A47551', '#C9A45C', '#8DA399', '#7A8FA6', '#9B7EA8', '#6B4F3A', '#E8B4BC', '#4A4A4A', '#B5838D', '#D4A373', '#588157', '#3D5A80', '#BC6C25', '#9A8C98'];
const st = { type: '', q: '', cat: '' };

function donut(byCat) {
  const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return '<p class="muted small">Todavía no hay gastos este mes.</p>';
  const R = 60, C = 2 * Math.PI * R;
  let off = 0;
  const segs = entries.map(([k, v], i) => {
    const len = (v / total) * C;
    const s = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${PALETTE[i % PALETTE.length]}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"><title>${esc(k)}: ${fmtMoney(v)}</title></circle>`;
    off += len;
    return s;
  }).join('');
  return `<div class="donut-wrap">
    <svg viewBox="0 0 160 160" class="donut" role="img" aria-label="Gastos por categoría"><g transform="rotate(-90 80 80)">${segs}</g>
      <text x="80" y="76" text-anchor="middle" class="donut-label">Gastos</text><text x="80" y="96" text-anchor="middle" class="donut-total">${fmtMoney(total).replace(/,\d\d$/, '')}</text></svg>
    <ul class="legend-list">${entries.map(([k, v], i) => `<li><i style="background:${PALETTE[i % PALETTE.length]}"></i><span class="grow">${esc(k)}</span><span>${fmtMoney(v)}</span><span class="muted small">${pct(v, total)}%</span></li>`).join('')}</ul>
  </div>`;
}

function compareBars(month) {
  const months = [...Array(6)].map((_, i) => addMonths(month + '-01', i - 5).slice(0, 7));
  const data = months.map((m) => ({ m, ...model.monthSummary(m) }));
  const max = Math.max(1, ...data.map((d) => Math.max(d.ingresos, d.gastos)));
  return `<div class="bars" role="img" aria-label="Ingresos y gastos de los últimos 6 meses">
    ${data.map((d) => `<div class="bar-col ${d.m === month ? 'cur' : ''}">
      <div class="bar-pair"><span class="bar inc" style="height:${(d.ingresos / max) * 100}%" title="Ingresos ${fmtMoney(d.ingresos)}"></span><span class="bar exp" style="height:${(d.gastos / max) * 100}%" title="Gastos ${fmtMoney(d.gastos)}"></span></div>
      <span class="bar-lbl">${MESES[Number(d.m.slice(5)) - 1].slice(0, 3)}</span></div>`).join('')}
  </div>
  <div class="legend"><span class="cat-dot" style="--cat:var(--pos)">Ingresos</span><span class="cat-dot" style="--cat:var(--neg)">Gastos</span></div>
  <table class="mini-table"><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Balance</th></tr></thead><tbody>
    ${data.slice().reverse().map((d) => `<tr><td>${fmtMonth(d.m)}</td><td class="pos">${fmtMoney(d.ingresos)}</td><td class="neg">${fmtMoney(d.gastos)}</td><td>${fmtMoney(d.balance)}</td></tr>`).join('')}
  </tbody></table>`;
}

function budgetForm() {
  const cats = model.prefs().expenseCats;
  const cur = Object.fromEntries(db.all('budgets').map((b) => [b.category, b.amount]));
  openForm({
    title: 'Presupuesto mensual por categoría',
    fields: cats.map((c) => ({ name: 'c_' + c, label: c, type: 'money', value: cur[c] ?? '', half: true, placeholder: 'Sin límite', min: 0 })),
    onSubmit: async (v) => {
      for (const c of cats) {
        const amount = v['c_' + c];
        const id = 'bud-' + normalize(c).replace(/\W+/g, '-');
        if ((amount ?? 0) !== (cur[c] ?? 0)) await db.save('budgets', { id, category: c, amount: amount || 0 });
      }
      toast('Presupuesto guardado');
    },
  });
}

export default {
  render(el, params) {
    const month = /^\d{4}-\d\d$/.test(params[0] || '') ? params[0] : ym(new Date());
    const s = model.monthSummary(month);
    const budgets = model.budgets();
    const txs = model.monthTx(month).filter((t) =>
      (!st.type || t.type === st.type) && (!st.cat || t.category === st.cat) &&
      (!st.q || normalize(`${t.note} ${t.category}`).includes(normalize(st.q))));
    const cats = [...new Set(model.monthTx(month).map((t) => t.category))];
    const totalBudget = budgets.reduce((a, b) => a + b.amount, 0);

    el.innerHTML = `<div class="view">
      ${sectionHead('Mis finanzas', fmtMonth(month),
        `<a class="icon-btn" href="#/finanzas/${addMonths(month + '-01', -1).slice(0, 7)}" aria-label="Mes anterior">${icon('left')}</a>
         ${month !== ym(new Date()) ? `<a class="btn ghost small" href="#/finanzas">Hoy</a>` : ''}
         <a class="icon-btn" href="#/finanzas/${addMonths(month + '-01', 1).slice(0, 7)}" aria-label="Mes siguiente">${icon('right')}</a>`)}
      <div class="btn-row"><button class="btn primary" data-add="gasto">${icon('plus')} Gasto</button><button class="btn ghost" data-add="ingreso">${icon('plus')} Ingreso</button></div>
      <div class="stats-row">
        <div class="card stat"><span class="muted small">Ingresos</span><strong class="pos">${fmtMoney(s.ingresos)}</strong></div>
        <div class="card stat"><span class="muted small">Gastos</span><strong class="neg">${fmtMoney(s.gastos)}</strong></div>
        <div class="card stat"><span class="muted small">Balance</span><strong class="${s.balance < 0 ? 'neg' : ''}">${fmtMoney(s.balance)}</strong></div>
      </div>
      <div class="grid-2">
        <section class="card"><h3 class="card-title">¿En qué gasto mi dinero?</h3>${donut(s.byCat)}</section>
        <section class="card">
          <div class="card-head"><h3 class="card-title">Presupuesto del mes</h3><button class="btn ghost small" data-budget>${icon('edit')} Editar</button></div>
          ${budgets.length ? `${budgets.map((b) => {
            const spent = s.byCat[b.category] || 0;
            const p = pct(spent, b.amount);
            return `<div class="budget ${p > 100 ? 'over' : p > 85 ? 'warn' : ''}"><div class="row-between"><span>${esc(b.category)}</span><span class="small">${fmtMoney(spent)} / ${fmtMoney(b.amount)}</span></div>${progressBar(Math.min(p, 100))}${p > 100 ? `<p class="small neg">Te pasaste por ${fmtMoney(spent - b.amount)}</p>` : ''}</div>`;
          }).join('')}
          <p class="muted small">Total presupuestado: ${fmtMoney(totalBudget)} · Gastado: ${fmtMoney(budgets.reduce((a, b) => a + (s.byCat[b.category] || 0), 0))}</p>`
          : '<p class="muted small">Definí cuánto querés gastar por mes en cada categoría y te aviso cuando te acerques al límite.</p>'}
        </section>
      </div>
      <section class="card"><h3 class="card-title">Comparación entre meses</h3>${compareBars(month)}</section>
      <section class="card">
        <h3 class="card-title">Movimientos de ${fmtMonth(month)}</h3>
        <div class="filters inline">
          <input type="search" data-f="q" value="${esc(st.q)}" placeholder="Buscar…" aria-label="Buscar movimientos">
          <select data-f="type" aria-label="Tipo"><option value="">Todos</option><option value="ingreso" ${st.type === 'ingreso' ? 'selected' : ''}>Ingresos</option><option value="gasto" ${st.type === 'gasto' ? 'selected' : ''}>Gastos</option></select>
          ${cats.length ? `<select data-f="cat" aria-label="Categoría"><option value="">Toda categoría</option>${cats.map((c) => `<option ${st.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
        </div>
        ${txs.length ? `<ul class="list tx-list">${txs.map((t) => `<li class="tx" data-tx="${esc(t.id)}" tabindex="0">
          <span class="tx-ic ${t.type}">${t.type === 'ingreso' ? icon('down') : icon('up')}</span>
          <div class="grow"><div>${esc(t.note || t.category)}</div><div class="muted small">${esc(t.category)} · ${fmtDate(t.date, { short: true })}</div></div>
          <strong class="${t.type === 'ingreso' ? 'pos' : 'neg'}">${t.type === 'ingreso' ? '+' : '−'}${fmtMoney(t.amount)}</strong></li>`).join('')}</ul>`
          : empty(s.count ? 'No hay movimientos con este filtro.' : 'No registraste movimientos este mes.')}
      </section>
    </div>`;

    const root = el.querySelector('.view');
    root.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => txForm({}, month === ym(new Date()) ? { type: b.dataset.add } : { type: b.dataset.add, date: month + '-01' })));
    root.querySelector('[data-budget]').onclick = budgetForm;
    root.querySelectorAll('[data-tx]').forEach((li) => {
      li.onclick = () => txForm(db.get('tx', li.dataset.tx));
      li.onkeydown = (e) => e.key === 'Enter' && li.onclick();
    });
    root.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener(inp.type === 'search' ? 'input' : 'change', () => {
      st[inp.dataset.f] = inp.value;
      const pos = inp.selectionStart;
      this.render(el, params);
      if (inp.type === 'search') { const n = el.querySelector('[data-f="q"]'); n.focus(); n.setSelectionRange(pos, pos); }
    }));
  },
};
