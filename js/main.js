// Inicialização da página.
import { initModes } from './ui/modes.js?v=202612012341';
import { createSimulator, decodeNetwork } from './ui/simulator.js?v=202612012341';
import { WIDGETS, staticGraph, staticPseudo, fillIcons } from './ui/widgets.js?v=202612012341';
import { initTimeline, initGlossary, initTooltips, initQuiz } from './ui/study.js?v=202612012341';
import { DIAMOND, PRESETS } from '../data/networks.js?v=202612012341';

function safe(fn, el) {
  try { fn(el); } catch (err) {
    console.error(err);
    if (el) el.innerHTML = `<p class="sim-error">Não foi possível carregar este componente: ${err.message}</p>`;
  }
}

fillIcons();
document.querySelectorAll('[data-graph]').forEach((el) => safe(staticGraph, el));
document.querySelectorAll('[data-pseudo]').forEach((el) => safe(staticPseudo, el));
document.querySelectorAll('[data-widget]').forEach((el) => safe(WIDGETS[el.dataset.widget], el));
document.querySelectorAll('[data-timeline]').forEach((el) => safe(initTimeline, el));
document.querySelectorAll('[data-glossary]').forEach((el) => safe(initGlossary, el));

let sim = null;
const simEl = document.querySelector('[data-simulator]');
if (simEl) {
  let net = DIAMOND;
  const p = new URLSearchParams(location.search).get('rede');
  if (p) { try { net = decodeNetwork(p); } catch (e) { console.warn('rede inválida na URL', e); } }
  sim = createSimulator(simEl, { network: net, algorithm: 'ssp' });
}

const openPreset = (key, algorithm) => {
  if (!sim || !PRESETS[key]) return;
  sim.load(PRESETS[key](), algorithm ? { algorithm } : {});
  document.getElementById('simulador')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
document.querySelectorAll('[data-quiz]').forEach((el) => safe((x) => initQuiz(x, { openPreset }), el));
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-open-preset]');
  if (b) openPreset(b.dataset.openPreset, b.dataset.algorithm);
});

initTooltips();
initModes();
