// Navegación interna. El artefacto solo admite "#nombre" en la dirección,
// así que los detalles (fecha, nota abierta…) se guardan acá.
let path = '';
let handler = () => {};
export function setHandler(fn) { handler = fn; }
export function currentPath() { return path; }
const norm = (p) => String(p || '').replace(/^#\/?/, '');
// Ir a una sección: go('#/dia/2027-03-01')
export function go(p) {
  path = norm(p);
  const key = path.split('/')[0] || 'inicio';
  if (location.hash.slice(1) !== key) {
    try { history.pushState(null, '', '#' + key); } catch { try { location.hash = key; } catch {} }
  }
  handler();
}
// Cambiar el detalle sin redibujar (p. ej. una nota nueva que ya tiene id)
export function replacePath(p) { path = norm(p); }
export function fromHash() {
  const key = location.hash.slice(1);
  if ((path.split('/')[0] || 'inicio') !== (key || 'inicio')) path = key;
}
// Enlaces <a href="#/..."> dentro de la app
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
