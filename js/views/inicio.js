import * as db from '../db.js';
import * as model from '../model.js';
import { icon, ring, progressBar, empty } from '../ui.js';
import { fmtMonth, MESES, esc, today, fmtDate, cap, daysBetween, relDays, fmtMoney, debounce, ym, pct, weekStart, addDays } from '../util.js';
import { taskRow, wireTasks, monthGrid, dayLoad, eventRow } from './parts.js';
import { taskForm, eventForm, txForm } from './forms.js';
import { QUOTES } from '../quotes.js';
import { classesOn, classRow, exams } from './facultad.js';

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 13) return 'Buenos días';
  if (h >= 13 && h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

function quoteOfDay(d) {
  const own = model.prefs().quotes.filter(Boolean);
  const list = own.length ? own : QUOTES;
  const n = Math.floor(new Date(d).getTime() / 86400000);
  return list[n % list.length];
}

export const dayDoc = (d) => db.get('daily', 'day-' + d) || { id: 'day-' + d, date: d, intention: '', priorities: [{ text: '', done: false }, { text: '', done: false }, { text: '', done: false }] };

export function wireDaily(root, d) {
  const save = debounce(async () => {
    const cur = dayDoc(d);
    const intention = root.querySelector('[data-intention]')?.value ?? cur.intention;
    const priorities = [0, 1, 2].map((i) => ({
      text: root.querySelector(`[data-pri="${i}"]`)?.value ?? cur.priorities?.[i]?.text ?? '',
      done: root.querySelector(`[data-pri-check="${i}"]`)?.getAttribute('aria-pressed') === 'true',
    }));
    await db.save('daily', { ...cur, date: d, intention, priorities });
  }, 400);
  root.querySelectorAll('[data-intention], [data-pri]').forEach((inp) => {
    inp.addEventListener('input', save);
    inp.addEventListener('blur', save);
  });
  root.querySelectorAll('[data-pri-check]').forEach((b) => (b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    b.closest('.pri-row').classList.toggle('done', on);
    save();
  }));
}

export function dailyBlock(d) {
  const doc = dayDoc(d);
  const pr = doc.priorities || [];
  return `
    <section class="card">
      <h3 class="card-title">Intención del día</h3>
      <input class="inline-input serif" data-intention value="${esc(doc.intention)}" placeholder="¿Cómo querés vivir este día?" aria-label="Intención del día">
    </section>
    <section class="card">
      <h3 class="card-title">Mis tres prioridades</h3>
      ${[0, 1, 2].map((i) => `<div class="pri-row ${pr[i]?.done ? 'done' : ''}">
        <button class="check" data-pri-check="${i}" aria-pressed="${!!pr[i]?.done}" aria-label="Prioridad ${i + 1} cumplida">${icon('check')}</button>
        <input class="inline-input" data-pri="${i}" value="${esc(pr[i]?.text || '')}" placeholder="Prioridad ${i + 1}" aria-label="Prioridad ${i + 1}">
      </div>`).join('')}
    </section>`;
}

export default {
  render(el) {
    const d = today();
    const p = model.prefs();
    const tasks = model.tasksOn(d);
    const events = model.eventsOn(d);
    const doneN = tasks.filter((t) => model.isDoneOn(t, d)).length;
    const taskPct = pct(doneN, tasks.length);
    const reminders = model.reminders(d).filter((r) => r.days > 0 || r.kind === 'fixed');
    const countdowns = model.upcomingEvents(400, d).filter((e) => e.important && e.next > d).slice(0, 4);
    const habits = db.all('habits').filter((h) => !h.archived && model.habitScheduled(h, d));
    const habitsDone = habits.filter((h) => model.habitDone(h.id, d)).length;
    const goals = db.all('goals').filter((g) => g.status !== 'lograda' && g.status !== 'archivada').sort((a, b) => (a.target || '9999').localeCompare(b.target || '9999')).slice(0, 3);
    const month = ym(new Date());
    const fin = model.monthSummary(month);
    const overdue = model.overdueTasks(d);
    const classes = classesOn(d);
    const nextExams = exams().filter((e) => e.date >= d).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 3);

    el.innerHTML = `<div class="view home">
      <header class="hero">
        <p class="eyebrow">${cap(fmtDate(d, { year: true }))}</p>
        <h1>${greeting()}${p.name ? `, ${esc(p.name)}` : ''}</h1>
        <blockquote class="quote">“${esc(quoteOfDay(d))}”</blockquote>
      </header>

      <div class="grid-home">
        <div class="col">
          ${dailyBlock(d)}

          <section class="card">
            <div class="card-head">
              <h3 class="card-title">Agenda de hoy</h3>
              <a class="link-more" href="#/dia">Ver mi día ${icon('right')}</a>
            </div>
            <div class="today-progress">
              ${ring(taskPct, 58)}
              <div><strong>${doneN} de ${tasks.length}</strong> completadas<br><span class="muted small">${tasks.length ? (taskPct === 100 ? '¡Terminaste todo por hoy!' : 'Vas muy bien') : 'Nada agendado para hoy'}</span></div>
            </div>
            ${events.length ? `<ul class="list ev-list">${events.map((e) => eventRow(e, d)).join('')}</ul>` : ''}
            ${tasks.length ? `<ul class="list tasks">${tasks.map((t) => taskRow(t, d, { expandSubs: false })).join('')}</ul>` : ''}
            ${overdue.length ? `<a class="notice" href="#/semana">${icon('bell')} Tenés ${overdue.length} tarea${overdue.length > 1 ? 's' : ''} atrasada${overdue.length > 1 ? 's' : ''}</a>` : ''}
            <button class="btn ghost block" data-add-task>${icon('plus')} Agregar para hoy</button>
          </section>

          <section class="card">
            <div class="card-head"><h3 class="card-title">Facultad</h3><a class="link-more" href="#/facultad">Ver ${icon('right')}</a></div>
            ${classes.length ? `<h4 class="group-title">Clases de hoy</h4><ul class="list classes">${classes.map(classRow).join('')}</ul>` : '<p class="muted small">Hoy no tenés clases.</p>'}
            <h4 class="group-title">Próximos exámenes y entregas</h4>
            ${nextExams.length ? `<ul class="list">${nextExams.map((e) => `<li class="rem-row"><span class="rem-when">${relDays(daysBetween(d, e.date))}</span><span class="grow">${esc(e.title)}</span><span class="muted small">${fmtDate(e.date, { short: true })}</span></li>`).join('')}</ul>` : '<p class="muted small">No hay exámenes agendados.</p>'}
          </section>

          ${reminders.length ? `<section class="card">
            <h3 class="card-title">Recordatorios</h3>
            <ul class="list">${reminders.map((r) => `<li class="rem-row"><span class="rem-when ${r.days < 0 ? 'late' : ''}">${r.days < 0 ? 'Vencido' : relDays(r.days)}</span>
              <span class="grow">${r.kind === 'fixed' ? `Pagar ${esc(r.item.name)} · ${fmtMoney(r.item.amount)}` : `${r.item.type === 'cumpleanos' ? 'Cumpleaños de ' : ''}${esc(r.item.title)}`}</span>
              <a class="link-more" href="${r.kind === 'fixed' ? '#/fijos' : r.item.type === 'cumpleanos' ? '#/cumples' : '#/eventos'}">${icon('right')}</a></li>`).join('')}</ul>
          </section>` : ''}
        </div>

        <div class="col">
          <section class="card">
            <div class="card-head"><h3 class="card-title">${fmtMonth(month)}</h3><a class="link-more" href="#/mes">Mi mes ${icon('right')}</a></div>
            ${monthGrid(month, { busy: (x) => dayLoad(x).n, dots: (x) => dayLoad(x).dots })}
          </section>

          <section class="card">
            <div class="card-head"><h3 class="card-title">Cuenta regresiva</h3><button class="link-more" data-add-event>${icon('plus')} Agregar</button></div>
            ${countdowns.length ? `<div class="countdowns">${countdowns.map((e) => {
              const n = daysBetween(d, e.next);
              return `<a class="countdown" href="${e.type === 'cumpleanos' ? '#/cumples' : '#/eventos'}"><span class="cd-num">${n}</span><span class="cd-unit">${n === 1 ? 'día' : 'días'}</span><span class="cd-title">${e.type === 'cumpleanos' ? 'Cumple de ' : ''}${esc(e.title)}</span><span class="cd-date">${fmtDate(e.next, { weekday: false })}</span></a>`;
            }).join('')}</div>` : `<p class="muted small">Marcá un evento, viaje o cumpleaños con “Mostrar cuenta regresiva” y aparece acá.</p>`}
          </section>

          <section class="card">
            <div class="card-head"><h3 class="card-title">Hábitos de hoy</h3><a class="link-more" href="#/habitos">Ver ${icon('right')}</a></div>
            ${habits.length ? `
              ${progressBar(pct(habitsDone, habits.length), 'Hábitos de hoy')}
              <p class="muted small">${habitsDone} de ${habits.length} cumplidos</p>
              <div class="habit-chips">${habits.map((h) => `<button class="habit-chip ${model.habitDone(h.id, d) ? 'on' : ''}" data-habit="${esc(h.id)}" style="--c:${esc(h.color || 'var(--accent)')}" aria-pressed="${model.habitDone(h.id, d)}"><span>${esc(h.icon || '✨')}</span>${esc(h.name)}</button>`).join('')}</div>`
              : empty('Todavía no creaste hábitos.', '<a class="btn ghost small" href="#/habitos">Crear hábito</a>')}
          </section>

          <section class="card">
            <div class="card-head"><h3 class="card-title">Mis metas</h3><a class="link-more" href="#/metas">Ver ${icon('right')}</a></div>
            ${goals.length ? goals.map((g) => {
              const gp = model.goalProgress(g);
              return `<div class="goal-mini"><div class="row-between"><span>${esc(g.name)}</span><span class="muted small">${gp}%</span></div>${progressBar(gp, g.name)}</div>`;
            }).join('') : empty('Todavía no tenés metas activas.', '<a class="btn ghost small" href="#/metas">Crear meta</a>')}
          </section>

          <section class="card">
            <div class="card-head"><h3 class="card-title">Finanzas de ${MESES[new Date().getMonth()]}</h3><a class="link-more" href="#/finanzas">Ver ${icon('right')}</a></div>
            <div class="fin-mini">
              <div><span class="muted small">Ingresos</span><strong class="pos">${fmtMoney(fin.ingresos)}</strong></div>
              <div><span class="muted small">Gastos</span><strong class="neg">${fmtMoney(fin.gastos)}</strong></div>
              <div><span class="muted small">Balance</span><strong>${fmtMoney(fin.balance)}</strong></div>
            </div>
            <div class="row-gap"><button class="btn ghost small" data-tx="gasto">${icon('plus')} Gasto</button><button class="btn ghost small" data-tx="ingreso">${icon('plus')} Ingreso</button></div>
          </section>
        </div>
      </div>
    </div>`;

    const root = el.querySelector('.view');
    wireDaily(root, d);
    wireTasks(root);
    root.querySelector('[data-add-task]').onclick = () => taskForm({}, { date: d });
    root.querySelector('[data-add-event]').onclick = () => eventForm({}, { important: true });
    root.querySelectorAll('[data-tx]').forEach((b) => (b.onclick = () => txForm({}, { type: b.dataset.tx })));
    root.querySelectorAll('[data-habit]').forEach((b) => (b.onclick = () => {
      b.classList.toggle('on');
      model.toggleHabit(b.dataset.habit, d);
    }));
    root.querySelectorAll('[data-event]').forEach((li) => (li.onclick = () => eventForm(db.get('events', li.dataset.event))));
  },
};
