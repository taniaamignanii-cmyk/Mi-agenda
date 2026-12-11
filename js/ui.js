// Componentes reutilizables: íconos, ventanas, formularios, confirmaciones, avisos.

import { esc, uid, toNumber } from './util.js';

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  week: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 13v5M12 13v5M16 13v5"/>',
  month: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><circle cx="8" cy="14" r=".6"/><circle cx="12" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/><circle cx="8" cy="18" r=".6"/><circle cx="12" cy="18" r=".6"/>',
  check: '<path d="M4 12.5 9 17.5 20 6.5"/>',
  tasks: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m8 12 3 3 5-6"/>',
  event: '<path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  cake: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 5 0M12 12V8M12 5.5c.8-.8.8-1.7 0-2.5-.8.8-.8 1.7 0 2.5Z"/>',
  goal: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  habit: '<path d="M12 21c-4.4 0-8-3.4-8-7.7C4 8 12 3 12 3s8 5 8 10.3c0 4.3-3.6 7.7-8 7.7Z"/><path d="M12 21v-8"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  piggy: '<path d="M19 11c0-3.3-3.1-6-7-6S5 7.7 5 11c0 2 1 3.7 2.6 4.8V19h3v-2h3v2h3v-3.2c1-.7 1.8-1.6 2.2-2.8H21v-3h-2.2"/><circle cx="15.5" cy="10" r=".7"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6M9 12h6"/>',
  diary: '<path d="M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2Z"/><path d="M5 20V4M9 7h6"/>',
  note: '<path d="M5 3h10l4 4v14H5Z"/><path d="M15 3v4h4M8 12h8M8 16h6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  cap: '<path d="M2 9.5 12 5l10 4.5L12 14Z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9.5V15"/>',
  cap: '<path d="M2 9.5 12 5l10 4.5L12 14Z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9.5V15"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18Z"/>',
  cloudOff: '<path d="M3 3l18 18"/><path d="M8 8.1A5 5 0 0 0 7 18h11M19.5 10A6 6 0 0 0 10.4 5.6M21.5 16a4 4 0 0 0-2-6"/>',
  sync: '<path d="M20 11A8 8 0 0 0 5.6 6.3L4 8M4 4v4h4M4 13a8 8 0 0 0 14.4 4.7L20 16M20 20v-4h-4"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',
  pin: '<path d="M9 3h6l-1 6 3 3H7l3-3ZM12 12v9"/>',
  down: '<path d="M12 4v12M6 10l6 6 6-6M5 20h14"/>',
  up: '<path d="M12 20V8M6 14l6-6 6 6M5 4h14"/>',
  calPlus: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M12 12v6M9 15h6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11Z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="18" r=".8"/>',
};

export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------- Avisos breves ----------
export function toast(msg, type = 'ok', action) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-action';
    b.textContent = action.label;
    b.onclick = () => { action.fn(); el.remove(); };
    el.appendChild(b);
  }
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), action ? 5500 : 2800);
  setTimeout(() => el.remove(), action ? 6000 : 3300);
}

// ---------- Ventana modal ----------
let modalStack = [];
export function openModal({ title, body, footer = '', onMount, wide = false, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Cerrar">${icon('x')}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => wrap.classList.add('in'));
  const close = () => {
    wrap.classList.remove('in');
    setTimeout(() => wrap.remove(), 200);
    modalStack = modalStack.filter((m) => m !== close);
    if (!modalStack.length) document.body.classList.remove('no-scroll');
    onClose?.();
  };
  modalStack.push(close);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) close();
  });
  onMount?.(wrap.querySelector('.modal'), close);
  return close;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalStack.length) modalStack[modalStack.length - 1]();
});

export function confirmDialog(message, { ok = 'Eliminar', danger = true } = {}) {
  return new Promise((resolve) => {
    let done = false;
    openModal({
      title: 'Confirmar',
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `<button class="btn ghost" data-close>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onMount: (m, close) => {
        m.querySelector('[data-ok]').onclick = () => { done = true; resolve(true); close(); };
        m.querySelector('[data-ok]').focus();
      },
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

// ---------- Formularios ----------
// fields: [{ name, label, type, value, options:[{value,label}], required, placeholder, min, max, step, hint, half }]
export function openForm({ title, fields, submitLabel = 'Guardar', onSubmit, onDelete, deleteLabel = 'Eliminar', extraFoot = '' }) {
  const body = `<form class="form" novalidate>${fields.map(fieldHtml).join('')}<button type="submit" hidden></button></form>`;
  const footer = `
    ${onDelete ? `<button type="button" class="btn ghost danger-text" data-del>${icon('trash')} ${esc(deleteLabel)}</button>` : ''}
    ${extraFoot}
    <span class="grow"></span>
    <button type="button" class="btn ghost" data-close>Cancelar</button>
    <button type="button" class="btn primary" data-submit>${esc(submitLabel)}</button>`;
  return openModal({
    title, body, footer,
    onMount: (m, close) => {
      const form = m.querySelector('form');
      wireListEditors(form);
      const submit = async () => {
        const { values, errors } = readForm(form, fields);
        form.querySelectorAll('.field').forEach((f) => f.classList.remove('invalid'));
        if (errors.length) {
          for (const er of errors) {
            const f = form.querySelector(`[data-field="${er.name}"]`);
            f?.classList.add('invalid');
            const msg = f?.querySelector('.err');
            if (msg) msg.textContent = er.msg;
          }
          form.querySelector('.invalid input, .invalid textarea, .invalid select')?.focus();
          return;
        }
        const btn = m.querySelector('[data-submit]');
        btn.disabled = true;
        btn.classList.add('loading');
        try {
          const res = await onSubmit(values);
          if (res !== false) close();
        } catch (e) {
          toast(e.message || 'No se pudo guardar', 'error');
        } finally {
          btn.disabled = false;
          btn.classList.remove('loading');
        }
      };
      m.querySelector('[data-submit]').onclick = submit;
      form.onsubmit = (e) => { e.preventDefault(); submit(); };
      if (onDelete) {
        m.querySelector('[data-del]').onclick = async () => {
          if (await confirmDialog('¿Seguro que querés eliminarlo? Vas a poder recuperarlo desde Ajustes › Papelera.')) {
            await onDelete();
            close();
            toast('Eliminado');
          }
        };
      }
      const first = form.querySelector('input:not([type=checkbox]):not([type=color]), textarea');
      if (first && window.matchMedia('(pointer:fine)').matches) first.focus();
    },
  });
}

function fieldHtml(f) {
  const v = f.value ?? '';
  const id = 'f_' + f.name + '_' + uid();
  const req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '';
  const wrapCls = `field ${f.half ? 'half' : ''} ${f.type === 'checkbox' ? 'check' : ''}`;
  let input = '';
  switch (f.type) {
    case 'textarea':
      input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
      break;
    case 'select':
      input = `<select id="${id}" name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
      break;
    case 'checkbox':
      return `<label class="${wrapCls}" data-field="${f.name}"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><span>${esc(f.label)}</span></label>`;
    case 'color':
      input = `<div class="swatches">${COLORS.map((c) => `<label class="swatch" style="--c:${c}"><input type="radio" name="${f.name}" value="${c}" ${c === v ? 'checked' : ''}><span></span></label>`).join('')}</div>`;
      break;
    case 'emoji':
      input = `<div class="emoji-pick">${EMOJIS.map((e) => `<label><input type="radio" name="${f.name}" value="${e}" ${e === v ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>`;
      break;
    case 'list': // lista editable (subtareas, pasos)
      input = `<div class="list-editor" data-name="${f.name}">
        <ul>${(v || []).map((it) => listRow(it)).join('')}</ul>
        <div class="list-add"><input type="text" placeholder="${esc(f.placeholder || 'Agregar…')}" aria-label="${esc(f.placeholder || 'Agregar')}"><button type="button" class="btn small" data-add>${icon('plus')}</button></div>
      </div>`;
      break;
    case 'days':
      input = `<div class="days-pick">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, i) => `<label><input type="checkbox" name="${f.name}" value="${i}" ${(v || []).includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>`;
      break;
    default:
      input = `<input id="${id}" name="${f.name}" type="${f.type === 'money' ? 'text' : f.type || 'text'}" ${f.type === 'money' ? 'inputmode="decimal"' : ''} value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} autocomplete="off">`;
  }
  return `<div class="${wrapCls}" data-field="${f.name}">
    <label for="${id}">${esc(f.label)}${req}</label>
    ${input}
    ${f.hint ? `<small class="hint">${esc(f.hint)}</small>` : ''}
    <small class="err"></small>
  </div>`;
}

function listRow(it) {
  return `<li data-id="${esc(it.id)}" data-done="${it.done ? 1 : 0}" ${it.doneAt ? `data-done-at="${esc(it.doneAt)}"` : ''}>
    <input type="text" value="${esc(it.text)}" aria-label="Texto">
    <button type="button" class="icon-btn" data-rm aria-label="Quitar">${icon('x')}</button></li>`;
}

function wireListEditors(form) {
  form.querySelectorAll('.list-editor').forEach((ed) => {
    const input = ed.querySelector('.list-add input');
    const add = () => {
      const t = input.value.trim();
      if (!t) return;
      ed.querySelector('ul').insertAdjacentHTML('beforeend', listRow({ id: uid('s'), text: t, done: false }));
      input.value = '';
      input.focus();
    };
    ed.querySelector('[data-add]').onclick = add;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    ed.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) e.target.closest('li').remove(); });
  });
}

function readForm(form, fields) {
  const values = {};
  const errors = [];
  for (const f of fields) {
    let v;
    if (f.type === 'checkbox') v = form.querySelector(`[name="${f.name}"]`).checked;
    else if (f.type === 'color' || f.type === 'emoji') v = form.querySelector(`[name="${f.name}"]:checked`)?.value || f.value || '';
    else if (f.type === 'days') v = [...form.querySelectorAll(`[name="${f.name}"]:checked`)].map((x) => Number(x.value));
    else if (f.type === 'list') {
      const ed = form.querySelector(`.list-editor[data-name="${f.name}"]`);
      const pendingText = ed.querySelector('.list-add input').value.trim();
      v = [...ed.querySelectorAll('li')].map((li) => ({
        id: li.dataset.id, text: li.querySelector('input').value.trim(), done: li.dataset.done === '1',
        ...(li.dataset.doneAt ? { doneAt: li.dataset.doneAt } : {}),
      })).filter((x) => x.text);
      if (pendingText) v.push({ id: uid('s'), text: pendingText, done: false });
    } else {
      v = form.querySelector(`[name="${f.name}"]`).value;
      if (typeof v === 'string') v = v.trim();
    }
    if (f.type === 'money' || f.type === 'number') {
      if (v === '' || v == null) v = f.required ? NaN : null;
      else v = toNumber(v);
      if (v !== null && !Number.isFinite(v)) { errors.push({ name: f.name, msg: 'Ingresá un número válido' }); continue; }
      if (v !== null && f.min != null && v < f.min) { errors.push({ name: f.name, msg: `Tiene que ser mayor o igual a ${f.min}` }); continue; }
      if (f.type === 'money' && f.required && v <= 0) { errors.push({ name: f.name, msg: 'El importe tiene que ser mayor a 0' }); continue; }
    }
    if (f.required && (v === '' || v == null || (Array.isArray(v) && !v.length && f.type !== 'list'))) {
      errors.push({ name: f.name, msg: 'Este dato es obligatorio' });
      continue;
    }
    if (f.validate) {
      const msg = f.validate(v, values);
      if (msg) { errors.push({ name: f.name, msg }); continue; }
    }
    values[f.name] = v;
  }
  return { values, errors };
}

export const COLORS = ['#7B1E2B', '#C97B84', '#E8B4BC', '#A47551', '#C9A45C', '#6B4F3A', '#8DA399', '#7A8FA6', '#9B7EA8', '#2B2B2B'];
export const EMOJIS = ['💧', '🏃‍♀️', '📚', '✍️', '🧴', '🧹', '😴', '🥗', '🧘‍♀️', '💊', '🌿', '☀️', '🎧', '💪', '🙏', '📖', '🚶‍♀️', '🍎', '💰', '🦷', '📵', '🌸', '✨', '❤️'];

// ---------- Piezas visuales ----------
export const progressBar = (p, label = '') =>
  `<div class="progress" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" ${label ? `aria-label="${esc(label)}"` : ''}><span style="width:${Math.max(0, Math.min(100, p))}%"></span></div>`;

export const ring = (p, size = 64) => {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${p}%">
    <circle cx="32" cy="32" r="${r}" class="ring-bg"/>
    <circle cx="32" cy="32" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(100, p)) / 100)}"/>
    <text x="32" y="36" text-anchor="middle">${p}%</text></svg>`;
};

export const empty = (text, btn = '') =>
  `<div class="empty"><p>${esc(text)}</p>${btn}</div>`;

export const sectionHead = (title, subtitle = '', actions = '') =>
  `<header class="page-head"><div><h1>${esc(title)}</h1>${subtitle ? `<p class="sub">${subtitle}</p>` : ''}</div><div class="head-actions">${actions}</div></header>`;
