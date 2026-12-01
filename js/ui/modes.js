// Modo Apresentação (cenas em tela cheia, passador, cronômetro, notas) e Modo Estudo (rolagem, menu lateral).
import { stepperFor } from './stepper.js?v=202612012241';

const body = document.body;
let scenes = [];
let current = 0;
let timer = { start: null, sceneStart: null, interval: null, visible: false };
let notesWin = null;

export function initModes() {
  scenes = [...document.querySelectorAll('.scene')];
  const params = new URLSearchParams(location.search);
  setMode(params.get('modo') === 'apresentacao' ? 'apresentacao' : 'estudo', { initial: true });

  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelector('[data-action="fullscreen"]')?.addEventListener('click', toggleFullscreen);
  document.querySelector('[data-action="menu"]')?.addEventListener('click', () => body.classList.toggle('menu-open'));
  document.querySelectorAll('.sidebar a').forEach((a) => a.addEventListener('click', () => body.classList.remove('menu-open')));
  // os botões ◀ ▶ fazem o mesmo que o passador: primeiro a interação da cena, depois a troca de cena
  document.querySelector('[data-action="prev"]')?.addEventListener('click', () => advance(-1));
  document.querySelector('[data-action="next"]')?.addEventListener('click', () => advance(1));
  document.querySelector('[data-action="timer"]')?.addEventListener('click', toggleTimer);
  document.querySelector('[data-action="notes"]')?.addEventListener('click', openNotes);

  document.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('hashchange', () => { if (isPresentation()) goToHash(); });
  window.addEventListener('resize', fitStage);
  document.addEventListener('fullscreenchange', fitStage);
  document.addEventListener('mousemove', onMouse, { passive: true });
  setupScrollSpy();
}

// ---------- palco 16:9 ----------
// No Modo Apresentação, cada cena é um palco de 1280 × 720 px (o tamanho de um slide 16:9),
// escalado para caber na janela. Nada rola; o projetor mostra a cena inteira.
export const STAGE = { w: 1280, h: 720 };
function fitStage() {
  const k = Math.min(window.innerWidth / STAGE.w, window.innerHeight / STAGE.h);
  document.documentElement.style.setProperty('--k', String(k));
}

// barra do topo e botões ◀ ▶ somem durante a apresentação; voltam ao mexer o mouse
let idleTimer = null;
function onMouse(ev) {
  if (!isPresentation()) return;
  body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => body.classList.add('idle'), 2500);
  const overBar = ev.target.closest && ev.target.closest('.topbar');
  if (ev.clientY < 48 || overBar) body.classList.add('bar-on');
  else if (ev.clientY > 110) body.classList.remove('bar-on');
}

const isPresentation = () => body.classList.contains('modo-apresentacao');

export function setMode(mode, { initial = false } = {}) {
  const pres = mode === 'apresentacao';
  // guarda a posição: cena visível no momento da troca
  if (!initial) {
    if (pres) current = Math.max(0, sceneInView());
  }
  body.classList.toggle('modo-apresentacao', pres);
  body.classList.toggle('modo-estudo', !pres);
  if (!pres) body.classList.remove('idle', 'bar-on');
  document.documentElement.classList.toggle('pres', pres); // o rem acompanha o modo
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  const url = new URL(location.href);
  url.searchParams.set('modo', mode);
  history.replaceState(null, '', url);
  if (pres) {
    fitStage();
    if (initial) goToHash(); else show(current);
    if (!timer.start) startTimer();
  } else {
    scenes.forEach((s) => s.classList.remove('current'));
    if (!initial && scenes[current]) scenes[current].scrollIntoView({ block: 'start' });
    else if (initial && location.hash) document.querySelector(location.hash)?.scrollIntoView({ block: 'start' });
  }
  updateProgress();
}

function goToHash() {
  const id = location.hash.slice(1);
  let i = scenes.findIndex((s) => s.id === id);
  if (i < 0 && id) {
    const sec = document.getElementById(id);
    if (sec) i = scenes.findIndex((s) => sec.contains(s));
  }
  show(i < 0 ? 0 : i);
}

let leaveTimer = null;
function show(i) {
  const prev = current;
  current = Math.max(0, Math.min(scenes.length - 1, i));
  const s = scenes[current];
  const old = scenes[prev];
  // transição: cenas com data-transicao="fade" se formam sobre a anterior (mesmo layout)
  const slow = old && old !== s && ((s.dataset.transicao === 'fade' && current === prev + 1) || (old.dataset.transicao === 'fade' && current === prev - 1));
  clearTimeout(leaveTimer);
  scenes.forEach((x) => x.classList.remove('leaving', 'fade-slow'));
  if (slow && isPresentation()) {
    old.classList.add('leaving');
    s.classList.add('fade-slow');
    leaveTimer = setTimeout(() => { old.classList.remove('leaving'); s.classList.remove('fade-slow'); }, 1000);
  }
  scenes.forEach((x, j) => x.classList.toggle('current', j === current));
  // ao entrar numa cena, a interação começa do início (ou do fim, se voltamos para ela)
  if (old !== s && isPresentation()) {
    const st = stepperFor(s);
    if (st?.enter) st.enter(current >= prev ? 1 : -1);
    else if (st && current > prev) for (let n = 0; n < 300 && st.prev(); n++); // volta ao primeiro passo
  }
  history.replaceState(null, '', `${location.pathname}${location.search}#${s.id}`);
  if (!isPresentation()) window.scrollTo(0, 0);
  timer.sceneStart = Date.now();
  updateProgress();
  syncNotes();
  s.querySelector('h2, h3, h1')?.setAttribute('tabindex', '-1');
}

function move(d) {
  if (!isPresentation()) {
    const i = sceneInView();
    scenes[Math.max(0, Math.min(scenes.length - 1, i + d))]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  show(current + d);
}

function onKey(ev) {
  if (ev.target.closest('input, select, textarea, [contenteditable]')) return;
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const k = ev.key;
  if ((k === ' ' || k === 'Enter') && ev.target.closest('button, a, summary, [role="button"]')) return;
  if (k === 'f' || k === 'F') { toggleFullscreen(); return; }
  if (!isPresentation()) return;
  const fwd = ['ArrowRight', 'PageDown', ' ', 'ArrowDown'].includes(k);
  const back = ['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k);
  if (fwd || back) {
    ev.preventDefault();
    advance(fwd ? 1 : -1);
  } else if (k === 'Home') { ev.preventDefault(); show(0); }
  else if (k === 'End') { ev.preventDefault(); show(scenes.length - 1); }
  else if (k === 't' || k === 'T') toggleTimer();
  else if (k === 'n' || k === 'N') openNotes();
  else if (k === 'm' || k === 'M') body.classList.toggle('bar-on');
  else if (k === 'Escape') body.classList.remove('menu-open');
}

function advance(d) {
  if (!isPresentation()) { move(d); return; }
  const st = stepperFor(scenes[current]);
  if (st && (d > 0 ? st.next() : st.prev())) { syncNotes(); return; }
  move(d);
}

function sceneInView() {
  const y = window.innerHeight * 0.3;
  let best = 0;
  scenes.forEach((s, i) => { if (s.getBoundingClientRect().top <= y) best = i; });
  return best;
}

function onScroll() {
  if (isPresentation()) return;
  updateProgress();
}

function updateProgress() {
  const bar = document.querySelector('.progress > span');
  const label = document.querySelector('.progress-label');
  if (!bar) return;
  if (isPresentation()) {
    const total = scenes.reduce((a, s) => a + Number(s.dataset.time || 0), 0);
    const before = scenes.slice(0, current).reduce((a, s) => a + Number(s.dataset.time || 0), 0);
    bar.style.width = `${((current + 1) / scenes.length) * 100}%`;
    if (label) label.textContent = `cena ${current + 1}/${scenes.length} · roteiro ${fmt(before)}–${fmt(before + Number(scenes[current].dataset.time || 0))} de ${fmt(total)}`;
  } else {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = `${h > 0 ? (window.scrollY / h) * 100 : 0}%`;
    if (label) label.textContent = '';
  }
}

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function startTimer() {
  timer.start = Date.now();
  timer.sceneStart = Date.now();
  clearInterval(timer.interval);
  timer.interval = setInterval(tickTimer, 500);
}

function tickTimer() {
  const el = document.querySelector('.timer');
  if (!el || !isPresentation()) return;
  const total = (Date.now() - timer.start) / 1000;
  const inScene = (Date.now() - timer.sceneStart) / 1000;
  const target = Number(scenes[current]?.dataset.time || 0);
  el.textContent = `${fmt(total)} · cena ${fmt(inScene)}/${fmt(target)}`;
  el.classList.toggle('warn', target && inScene > target - 15 && inScene <= target);
  el.classList.toggle('over', target && inScene > target);
  if (notesWin && !notesWin.closed) {
    const t = notesWin.document.querySelector('#t');
    if (t) t.textContent = el.textContent;
  }
}

function toggleTimer() {
  timer.visible = !timer.visible;
  body.classList.toggle('show-timer', timer.visible);
  if (timer.visible && !timer.start) startTimer();
}

function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
}

function openNotes() {
  if (!notesWin || notesWin.closed) {
    notesWin = window.open('', 'notas-apresentador', 'width=560,height=640');
    if (!notesWin) return;
    notesWin.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Notas do apresentador</title>
      <style>body{font:18px/1.5 system-ui,sans-serif;margin:24px;color:#1d2433}h1{font-size:20px;margin:0 0 4px}#t{font:600 22px ui-monospace,monospace;color:#6d28d9}#next{color:#5b6474;font-size:15px;border-top:1px solid #d7dbe3;margin-top:16px;padding-top:8px}</style></head>
      <body><div id="t"></div><h1 id="h"></h1><div id="n"></div><div id="next"></div></body></html>`);
    notesWin.document.close();
  }
  syncNotes();
}

function syncNotes() {
  if (!notesWin || notesWin.closed) return;
  const s = scenes[current];
  const d = notesWin.document;
  d.querySelector('#h').textContent = `${current + 1}. ${s.dataset.title || s.querySelector('h1,h2,h3')?.textContent || ''} (${fmt(Number(s.dataset.time || 0))})`;
  d.querySelector('#n').innerHTML = s.querySelector('.notes')?.innerHTML || '<p>(sem notas)</p>';
  const nx = scenes[current + 1];
  d.querySelector('#next').textContent = nx ? `Próxima: ${nx.dataset.title || nx.querySelector('h1,h2,h3')?.textContent || ''}` : 'Última cena.';
}

function setupScrollSpy() {
  const links = new Map([...document.querySelectorAll('.sidebar a[href^="#"]')].map((a) => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && links.has(e.target.id)) {
        links.forEach((a) => a.removeAttribute('aria-current'));
        links.get(e.target.id).setAttribute('aria-current', 'true');
      }
    }
  }, { rootMargin: '-30% 0px -60% 0px' });
  document.querySelectorAll('main > section[id]').forEach((s) => io.observe(s));
}
