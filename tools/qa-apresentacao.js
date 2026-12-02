// Conferência do Modo Apresentação (rodar no console do navegador, com a página em ?modo=apresentacao):
//   const qa = await import('/tools/qa-apresentacao.js'); await qa.run();
// Percorre todas as cenas e todos os passos (como o passador) e, em cada estado, verifica:
//   - nada sai do palco de 1280 × 720 nem fica cortado por uma caixa com rolagem/overflow;
//   - o menor texto visível (em px do palco; 24 px = 18 pt);
//   - rótulos de aresta que se sobrepõem a outros rótulos ou a vértices.
const W = 1280, H = 720;
const MIN_TEXT = 20;     // texto de leitura
const MIN_CTRL = 18;     // botões, seletores, rótulos de controles
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

function visible(el) {
  if (!el.getClientRects().length) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
}
function hiddenByAncestor(el, scene) {
  for (let x = el; x && x !== scene; x = x.parentElement) {
    const cs = getComputedStyle(x);
    if (Number(cs.opacity) < 0.05 || cs.visibility === 'hidden') return true;
  }
  return false;
}
const isCtrl = (el) => !!el.closest('button, select, label, option, .sim-progress, kbd, .w-toolbar, .sim-controls, .sim-toolbar');

function check(scene) {
  const k = Number(getComputedStyle(document.documentElement).getPropertyValue('--k')) || 1;
  const sr = scene.getBoundingClientRect();
  const issues = [];
  let minFont = Infinity, minWhere = '';
  const toStage = (r) => ({ l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k });
  const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}${el.dataset?.ref ? `[${el.dataset.ref}]` : ''}`;

  // 1) texto HTML: tamanho e posição
  const walker = document.createTreeWalker(scene, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('svg') || !visible(el) || hiddenByAncestor(el, scene)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const lim = isCtrl(el) ? MIN_CTRL : MIN_TEXT;
    if (fs < lim) issues.push(`fonte ${fs}px < ${lim}: "${n.textContent.trim().slice(0, 40)}" (${name(el)})`);
    if (fs < minFont) { minFont = fs; minWhere = n.textContent.trim().slice(0, 30); }
    for (const r of rects) {
      const s = toStage(r);
      if (s.l < -1 || s.t < -1 || s.r > W + 1 || s.b > H + 1) { issues.push(`fora do palco: "${n.textContent.trim().slice(0, 40)}" (${Math.round(s.r)}×${Math.round(s.b)})`); break; }
    }
    // cortado por um ancestral com overflow
    for (let x = el; x && x !== scene; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const xr = x.getBoundingClientRect();
        if (rects.some((r) => r.bottom > xr.bottom + 1 || r.right > xr.right + 1 || r.top < xr.top - 1)) {
          issues.push(`cortado por ${name(x)}: "${n.textContent.trim().slice(0, 40)}"`);
        }
        break;
      }
    }
  }

  // 1b) caixas com rolagem ou conteúdo cortado (barra de rolagem aparecendo, por exemplo)
  for (const el of scene.querySelectorAll('*')) {
    if (el.closest('svg') || !visible(el) || hiddenByAncestor(el, scene)) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) issues.push(`conteúdo maior que a caixa (rolagem/corte): ${name(el)}`);
  }

  // 2) grafos SVG: fonte efetiva, posição e sobreposição de rótulos
  for (const svg of scene.querySelectorAll('svg.graph')) {
    if (!visible(svg) || hiddenByAncestor(svg, scene)) continue;
    const vb = svg.viewBox.baseVal;
    const rr = svg.getBoundingClientRect();
    const sc = Math.min(rr.width / vb.width, rr.height / vb.height) / k;
    const s = toStage(rr);
    if (s.r > W + 1 || s.b > H + 1 || s.l < -1 || s.t < -1) issues.push(`grafo fora do palco (${Math.round(s.r)}×${Math.round(s.b)})`);
    const labels = [...svg.querySelectorAll('.edge-label')].filter((t) => t.textContent.trim());
    for (const t of labels) {
      const fs = parseFloat(getComputedStyle(t).fontSize) * sc;
      if (fs < MIN_TEXT) issues.push(`rótulo de aresta ${fs.toFixed(1)}px: "${t.textContent}"`);
      if (fs < minFont) { minFont = fs; minWhere = `rótulo ${t.textContent}`; }
    }
    for (const t of svg.querySelectorAll('.node-label')) {
      const fs = parseFloat(getComputedStyle(t).fontSize) * sc;
      if (fs < minFont) { minFont = fs; minWhere = `vértice ${t.textContent}`; }
    }
    const boxes = labels.map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
    const circles = [...svg.querySelectorAll('.node circle')].map((c) => c.getBoundingClientRect());
    const inter = (a, b, pad = 1) => a.left + pad < b.right && b.left + pad < a.right && a.top + pad < b.bottom && b.top + pad < a.bottom;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) if (inter(boxes[i].r, boxes[j].r, 2)) issues.push(`rótulos sobrepostos: "${boxes[i].t}" e "${boxes[j].t}"`);
      for (const c of circles) if (inter(boxes[i].r, c, 3)) issues.push(`rótulo "${boxes[i].t}" sobre um vértice`);
    }
  }
  return { issues: [...new Set(issues)], minFont: Math.round(minFont * 10) / 10, minWhere };
}

export async function run({ delay = 250, maxSteps = 40, log = true } = {}) {
  if (!document.body.classList.contains('modo-apresentacao')) throw new Error('Abra com ?modo=apresentacao');
  const scenes = [...document.querySelectorAll('.scene')];
  const report = [];
  key('Home');
  await sleep(delay * 2);
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    location.hash = scene.id;
    await sleep(delay * 2);
    for (let step = 0; step < maxSteps; step++) {
      await sleep(scene.querySelector('.w5') ? 1500 : delay);
      const res = check(scene);
      report.push({ cena: i + 1, id: scene.id, passo: step, ...res });
      const before = location.hash;
      key('ArrowRight');
      await sleep(60);
      if (location.hash !== before) break;
    }
  }
  if (log) {
    const bad = report.filter((r) => r.issues.length);
    console.table(report.map((r) => ({ cena: r.cena, id: r.id, passo: r.passo, minFont: r.minFont, problemas: r.issues.length })));
    bad.forEach((r) => console.log(`${r.cena} ${r.id} passo ${r.passo}:\n  ` + r.issues.join('\n  ')));
  }
  return report;
}
