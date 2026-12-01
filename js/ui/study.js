// Linha do tempo, glossário com tooltips e exercícios.
import { TIMELINE, GLOSSARY, QUIZ } from '../../data/content.js?v=202612012037';
import { registerStepper } from './stepper.js?v=202612012037';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function initTimeline(el) {
  el.innerHTML = `<ol class="tl" role="list">${TIMELINE.map((t, i) => `
    <li class="tl-item${t.star ? ' star' : ''}"><button type="button" class="tl-dot" data-i="${i}" aria-expanded="false">
      <span class="tl-year">${esc(t.year)}</span><span class="tl-title">${esc(t.title)}</span></button></li>`).join('')}</ol>
    <div class="tl-card" aria-live="polite"></div>`;
  const card = el.querySelector('.tl-card');
  const buttons = [...el.querySelectorAll('.tl-dot')];
  let current = -1;
  const show = (i) => {
    current = i;
    buttons.forEach((b) => { b.setAttribute('aria-expanded', String(Number(b.dataset.i) === i)); b.classList.toggle('active', Number(b.dataset.i) === i); });
    if (i < 0) { card.innerHTML = '<p class="muted">Clique num marco para ver detalhes e a fonte.</p>'; return; }
    const t = TIMELINE[i];
    card.innerHTML = `<p class="tl-meta"><b>${esc(t.year)}</b> · ${esc(t.who)}</p><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p>
      <p class="src">Fonte: <a href="${esc(t.src.url)}" target="_blank" rel="noopener">${esc(t.src.label)}</a></p>`;
  };
  el.addEventListener('click', (ev) => { const b = ev.target.closest('.tl-dot'); if (b) show(Number(b.dataset.i)); });
  // Na apresentação, o passador percorre só os marcos com estrela.
  const visible = () => buttons.filter((b) => b.offsetParent !== null).map((b) => Number(b.dataset.i));
  registerStepper(el, {
    next: () => { const v = visible(); const j = v.findIndex((x) => x > current); if (j < 0) return false; show(v[j]); return true; },
    prev: () => { const v = visible().filter((x) => x < current); if (current < 0) return false; show(v.length ? v.at(-1) : -1); return true; },
  });
  show(-1);
}

export function initGlossary(el) {
  el.innerHTML = `<label class="search">Buscar termo <input type="search" placeholder="ex.: residual" data-g="q"></label>
    <dl class="glossary">${GLOSSARY.map(([t, d]) => `<div id="gl-${slug(t)}"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  const q = el.querySelector('[data-g="q"]');
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    el.querySelectorAll('.glossary > div').forEach((d) => { d.hidden = v && !d.textContent.toLowerCase().includes(v); });
  });
}

export const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Termos marcados com <dfn data-term="..."> ou <span class="term" data-term="..."> ganham tooltip. */
export function initTooltips(root = document) {
  const map = Object.fromEntries(GLOSSARY.map(([t, d]) => [t.toLowerCase(), d]));
  let tip = document.querySelector('.tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.appendChild(tip);
  }
  root.querySelectorAll('.term').forEach((t) => {
    const key = (t.dataset.term || t.textContent).toLowerCase();
    if (!map[key]) return;
    t.setAttribute('tabindex', '0');
    t.setAttribute('aria-describedby', 'tooltip');
    const show = () => {
      tip.innerHTML = `<b>${esc(key)}</b>: ${esc(map[key])}`;
      tip.hidden = false;
      const r = t.getBoundingClientRect();
      const w = Math.min(320, window.innerWidth - 16);
      tip.style.width = `${w}px`;
      tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
      tip.style.top = `${r.bottom + 8 + window.scrollY}px`;
    };
    const hide = () => { tip.hidden = true; };
    t.addEventListener('mouseenter', show);
    t.addEventListener('focus', show);
    t.addEventListener('mouseleave', hide);
    t.addEventListener('blur', hide);
  });
  tip.id = 'tooltip';
}

export function initQuiz(el, { openPreset } = {}) {
  el.innerHTML = QUIZ.map((x, i) => {
    // embaralha as alternativas de forma determinística (a resposta não fica sempre em primeiro)
    const order = x.options.map((_, j) => j).sort((a, b) => ((a * 7 + i * 3) % 5) - ((b * 7 + i * 3) % 5));
    return `<fieldset class="q" data-i="${i}"><legend><span class="qn">${i + 1}.</span> ${esc(x.q)}</legend>
      ${order.map((j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"> ${esc(x.options[j])}</label>`).join('')}
      <div class="feedback" hidden></div></fieldset>`;
  }).join('') + '<p class="score" aria-live="polite"></p>';
  const answered = new Map();
  el.addEventListener('change', (ev) => {
    const input = ev.target;
    if (input.type !== 'radio') return;
    const fs = input.closest('.q');
    const i = Number(fs.dataset.i);
    const x = QUIZ[i];
    const ok = Number(input.value) === x.answer;
    answered.set(i, ok);
    const fb = fs.querySelector('.feedback');
    fb.hidden = false;
    fb.className = `feedback ${ok ? 'ok' : 'bad'}`;
    fb.innerHTML = `<b>${ok ? 'Certo.' : `Ainda não. A resposta é: ${esc(x.options[x.answer])}.`}</b> ${esc(x.why)}${x.preset && openPreset ? ` <button type="button" class="btn small" data-preset="${x.preset}">Abrir no simulador</button>` : ''}`;
    el.querySelector('.score').textContent = `Acertos: ${[...answered.values()].filter(Boolean).length} de ${QUIZ.length} (respondidas: ${answered.size}).`;
  });
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-preset]');
    if (b && openPreset) openPreset(b.dataset.preset);
  });
}
