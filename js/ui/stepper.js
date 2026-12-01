// Registro de "passos internos" de uma cena. No Modo Apresentação, → e ← (ou o passador
// de slides) primeiro avançam a interação da cena; só quando ela acaba, mudam de cena.
const registry = new WeakMap();

/** stepper: { next(): boolean, prev(): boolean } — devolvem false quando não há mais passos. */
export function registerStepper(el, stepper) {
  // componentes dentro de blocos do Modo Estudo não tomam o passador do slide
  if (el.closest('details')) return;
  const scene = el.closest('.scene') || el;
  registry.set(scene, stepper);
}

export function stepperFor(scene) {
  return registry.get(scene) || null;
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function refs(root) {
  const out = {};
  root.querySelectorAll('[data-ref]').forEach((n) => { out[n.dataset.ref] = n; });
  return out;
}
