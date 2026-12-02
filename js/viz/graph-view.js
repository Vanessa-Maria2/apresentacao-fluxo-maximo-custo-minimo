// Desenho de grafos em SVG, sem bibliotecas.
// Um "modelo" descreve o que desenhar:
//   { nodes: [{ id, x, y, cls?, badge? }], edges: [{ key, from, to, label: [{text, cls}], cls: [], title? }] }
// networkModel() e residualModel() traduzem o estado do algoritmo nesse modelo.
import { buildArcs, residualCap } from '../core/residual.js?v=202612020120';
import { edgeName } from '../core/network.js?v=202612020120';

const NS = 'http://www.w3.org/2000/svg';
const R = 22;
let uid = 0;

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

const MARKERS = ['base', 'path', 'sat', 'rev', 'cycle', 'muted', 'cut', 'in', 'out', 'sel', 'zero', 'zerorev'];

export function createGraphView(container, opts = {}) {
  const { width = 600, height = 340, label = 'Grafo', onEdgeClick, onNodeClick, onNodeDrag } = opts;
  const id = `g${++uid}`;
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, class: 'graph', role: 'img', 'aria-label': label });
  const defs = el('defs', {}, svg);
  for (const m of MARKERS) {
    const mk = el('marker', { id: `${id}-${m}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' }, defs);
    mk.setAttribute('markerWidth', 12);
    mk.setAttribute('markerHeight', 12);
    el('path', { d: 'M0 0L10 5L0 10z', class: `arrowhead arrow-${m}` }, mk);
  }
  const gEdges = el('g', { class: 'edges' }, svg);
  const gLabels = el('g', { class: 'labels' }, svg);
  const gNodes = el('g', { class: 'nodes' }, svg);
  container.appendChild(svg);

  let model = { nodes: [], edges: [] };
  let dragging = null;

  function toSvg(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(R, Math.min(width - R, p.x)), y: Math.max(R, Math.min(height - R, p.y)) };
  }

  function render(m) {
    model = m;
    gEdges.replaceChildren();
    gLabels.replaceChildren();
    gNodes.replaceChildren();
    const pos = Object.fromEntries(m.nodes.map((n) => [n.id, n]));
    const pairCount = {};
    for (const e of m.edges) pairCount[`${e.from}|${e.to}`] = (pairCount[`${e.from}|${e.to}`] || 0) + 1;
    const seenPair = {};
    const cxAll = m.nodes.reduce((a, n) => a + n.x, 0) / (m.nodes.length || 1);
    const cyAll = m.nodes.reduce((a, n) => a + n.y, 0) / (m.nodes.length || 1);

    for (const e of m.edges) {
      const p1 = pos[e.from], p2 = pos[e.to];
      if (!p1 || !p2) continue;
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const k = `${e.from}|${e.to}`;
      const idx = (seenPair[k] = (seenPair[k] || 0) + 1) - 1;
      const opposite = pairCount[`${e.to}|${e.from}`] > 0;
      let bend = 0;
      if (opposite) bend = 40 + idx * 26;
      else if (pairCount[k] > 1) bend = (idx - (pairCount[k] - 1) / 2) * 34;
      if (e.bend !== undefined) bend = e.bend;
      const cx = (p1.x + p2.x) / 2 + nx * bend, cy = (p1.y + p2.y) / 2 + ny * bend;
      const d1 = Math.hypot(cx - p1.x, cy - p1.y) || 1;
      const d2 = Math.hypot(cx - p2.x, cy - p2.y) || 1;
      const sx = p1.x + ((cx - p1.x) / d1) * R, sy = p1.y + ((cy - p1.y) / d1) * R;
      const ex = p2.x + ((cx - p2.x) / d2) * (R + 3), ey = p2.y + ((cy - p2.y) / d2) * (R + 3);
      const d = bend ? `M${sx} ${sy}Q${cx} ${cy} ${ex} ${ey}` : `M${sx} ${sy}L${ex} ${ey}`;
      const cls = e.cls || [];
      const marker = cls.includes('is-zero') ? (cls.includes('is-rev') ? 'zerorev' : 'zero')
        : ['in', 'out', 'selected', 'cycle', 'path', 'cut', 'sat', 'undo', 'rev', 'muted'].find((c) => cls.includes(`is-${c}`)) || 'base';
      const g = el('g', { class: `edge ${cls.join(' ')}`, 'data-key': e.key }, gEdges);
      if (e.title) el('title', {}, g).textContent = e.title;
      el('path', { d, class: 'edge-hit' }, g);
      el('path', { d, class: 'edge-line', 'marker-end': `url(#${id}-${marker === 'selected' ? 'sel' : marker === 'undo' ? 'rev' : marker})` }, g);
      if (cls.includes('is-flowing')) el('path', { d, class: 'edge-flow' }, g);
      if (onEdgeClick) {
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        g.setAttribute('aria-label', e.title || `${e.from} para ${e.to}`);
        g.addEventListener('click', () => onEdgeClick(e.key, e));
        g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); onEdgeClick(e.key, e); } });
      }
      if (e.label && e.label.length) {
        // rótulo no meio da curva, empurrado um pouco para fora (separa pares ida/volta)
        const at = e.labelAt ?? 0.5;
        let lx = bend ? 0.25 * sx + 0.5 * cx + 0.25 * ex + nx * bend * 0.35 : sx + (ex - sx) * at;
        let ly = bend ? 0.25 * sy + 0.5 * cy + 0.25 * ey + ny * bend * 0.35 : sy + (ey - sy) * at;
        if (m.labelsOutside && !bend) {
          // rótulo fora da aresta, do lado oposto ao centro do desenho
          const dot = (lx - cxAll) * nx + (ly - cyAll) * ny;
          const sign = Math.abs(dot) < 1 ? -1 : Math.sign(dot);
          const off = m.labelOffset ?? 26;
          lx += nx * off * sign;
          ly += ny * off * sign;
        }
        const chars = e.label.reduce((acc, part) => acc + part.text.length, 0) + e.label.length - 1;
        const lg = el('g', { class: `edge-label-wrap ${cls.join(' ')}`, transform: `translate(${lx} ${ly})` }, gLabels);
        // fundo branco medido em "em": funciona mesmo com a cena oculta e muda junto com o tamanho da fonte
        el('rect', { class: 'edge-label-bg', x: `${-(chars * 0.31 + 0.25)}em`, y: '-0.72em', width: `${chars * 0.62 + 0.5}em`, height: '1.2em', rx: 4 }, lg);
        const t = el('text', { x: 0, y: '0.36em', class: `edge-label ${cls.join(' ')}`, 'text-anchor': 'middle' }, lg);
        e.label.forEach((part, i) => {
          const sp = el('tspan', { class: part.cls || '' }, t);
          sp.textContent = (i ? '\u2009' : '') + part.text;
        });
      }
    }

    for (const n of m.nodes) {
      const g = el('g', { class: `node ${(n.cls || []).join(' ')}`, transform: `translate(${n.x} ${n.y})`, 'data-id': n.id }, gNodes);
      el('circle', { r: R }, g);
      const t = el('text', { class: 'node-label', 'text-anchor': 'middle', y: 6 }, g);
      t.textContent = n.id;
      if (n.id.length > 2) t.classList.add('long');
      if (n.badge !== undefined && n.badge !== null) {
        const bg = el('g', { class: 'badge', transform: `translate(0 ${-R - 16})` }, g);
        const txt = String(n.badge);
        el('rect', { x: -(txt.length * 5 + 9), y: -12, width: txt.length * 10 + 18, height: 22, rx: 11 }, bg);
        const bt = el('text', { 'text-anchor': 'middle', y: 5 }, bg);
        bt.textContent = txt;
      }
      if (onNodeClick) {
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        g.setAttribute('aria-label', `vértice ${n.id}`);
        g.addEventListener('click', () => { if (!g.dataset.moved) onNodeClick(n.id); });
        g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); onNodeClick(n.id); } });
      }
      if (onNodeDrag) {
        g.classList.add('draggable');
        g.addEventListener('pointerdown', (ev) => {
          dragging = { id: n.id, g, moved: false };
          delete g.dataset.moved;
          g.setPointerCapture(ev.pointerId);
        });
        g.addEventListener('pointermove', (ev) => {
          if (!dragging || dragging.id !== n.id) return;
          const p = toSvg(ev);
          dragging.moved = true;
          g.dataset.moved = '1';
          onNodeDrag(n.id, Math.round(p.x), Math.round(p.y));
        });
        g.addEventListener('pointerup', () => { dragging = null; });
      }
    }
  }

  return { svg, render, get model() { return model; } };
}

// ---------- tradução do estado do algoritmo para o modelo de desenho ----------

/**
 * Rede: rótulo "fluxo/capacidade [custo]".
 * opts.pathEdges: Map(índice da aresta → 'fwd' | 'rev') para destacar o caminho.
 * opts.cutEdges: arestas do corte mínimo. opts.cutSet: vértices do lado de s.
 */
export function networkModel(net, flow, opts = {}) {
  const { showFlow = true, showCost = true, pathEdges = new Map(), cutEdges = [], cutSet = null, cycleEdges = new Set(), badges = {}, nodeCls = {}, edgeCls = {}, compact = false } = opts;
  return {
    nodes: net.nodes.map((n) => ({
      ...n,
      badge: badges[n.id],
      cls: [
        n.id === net.source ? 'is-source' : '', n.id === net.sink ? 'is-sink' : '',
        cutSet && cutSet.includes(n.id) ? 'in-cut' : '', ...(nodeCls[n.id] || []),
      ].filter(Boolean),
    })),
    edges: net.edges.map((e, i) => {
      const f = flow ? flow[i] : 0;
      const cls = [];
      if (flow && e.cap > 0 && f === e.cap) cls.push('is-sat');
      if (flow && f === 0) cls.push('is-empty');
      if (pathEdges.has(i)) cls.push(pathEdges.get(i) === 'rev' ? 'is-undo' : 'is-path');
      if (cycleEdges.has(i)) cls.push('is-cycle');
      if (cutEdges.includes(i)) cls.push('is-cut');
      if (edgeCls[i]) cls.push(...edgeCls[i]);
      let label = [{ text: showFlow ? `${f}/${e.cap}` : `${e.cap}`, cls: 'lbl-cap' }];
      if (showCost) label.push({ text: `[${num(e.cost)}]`, cls: 'lbl-cost' });
      // modo compacto (redes densas): só o custo nas arestas com custo, só a capacidade nas demais
      if (compact) label = e.cost !== 0 ? [{ text: `[${num(e.cost)}]`, cls: 'lbl-cost' }] : [{ text: `${e.cap}`, cls: 'lbl-cap' }];
      return {
        key: `e${i}`, from: e.from, to: e.to, label, cls, labelAt: e.labelAt ?? (compact && e.cost !== 0 ? 0.3 : undefined),
        title: `${edgeName(e)}: fluxo ${f} de capacidade ${e.cap}${showCost ? `, custo ${e.cost} por unidade` : ''}${f === e.cap && e.cap > 0 ? ' (saturada)' : ''}`,
      };
    }),
  };
}

/**
 * Residual: arcos com capacidade residual > 0. Rótulo "capacidade [custo]".
 * Ida em cinza, volta em laranja tracejado.
 * opts.showZero: desenha também os arcos de capacidade 0 (tracejados e esmaecidos), como nos slides.
 */
export function residualModel(net, flow, opts = {}) {
  const { showCost = true, pathArcs = [], bottleneckArcs = [], cycleArcs = [], hideReverse = false, badges = {}, cutSet = null, flowing = false, showZero = false } = opts;
  const G = opts.G || buildArcs(net);
  const edges = [];
  for (const arc of G.arcs) {
    const r = residualCap(net, flow, arc);
    if (r <= 0 && !showZero) continue;
    if (hideReverse && arc.reverse) continue;
    const cls = [];
    if (arc.reverse) cls.push('is-rev');
    if (r <= 0) cls.push('is-zero');
    if (flowing) cls.push('is-flowing');
    if (pathArcs.includes(arc.id)) cls.push('is-path');
    if (bottleneckArcs.includes(arc.id)) cls.push('is-bottleneck');
    if (cycleArcs.includes(arc.id)) cls.push('is-cycle');
    const label = [{ text: `${r}`, cls: 'lbl-cap' }];
    if (showCost) label.push({ text: `[${num(arc.cost)}]`, cls: 'lbl-cost' });
    const e = net.edges[arc.edge];
    edges.push({
      key: `a${arc.id}`, from: arc.from, to: arc.to, label, cls,
      title: arc.reverse
        ? `volta ${arc.from}→${arc.to}: dá para desfazer ${r} ${r === 1 ? 'unidade' : 'unidades'} de ${edgeName(e)}${showCost ? `; custo ${num(arc.cost)} (devolve o que foi pago)` : ''}`
        : `ida ${arc.from}→${arc.to}: ainda cabem ${r}${showCost ? `; custo ${arc.cost} por unidade` : ''}`,
    });
  }
  return {
    nodes: net.nodes.map((n) => ({
      ...n, badge: badges[n.id],
      cls: [n.id === net.source ? 'is-source' : '', n.id === net.sink ? 'is-sink' : '', cutSet && cutSet.includes(n.id) ? 'in-cut' : ''].filter(Boolean),
    })),
    edges,
  };
}

/** Modelo para grafos simples com pesos (comparação Dijkstra × Bellman-Ford). */
export function weightedModel(graph, opts = {}) {
  const { badges = {}, nodeCls = {}, edgeCls = {} } = opts;
  return {
    nodes: graph.nodes.map((n) => ({ ...n, badge: badges[n.id], cls: nodeCls[n.id] || [] })),
    edges: graph.edges.map((e, i) => ({
      key: `w${i}`, from: e.from, to: e.to,
      label: [{ text: num(e.w), cls: e.w < 0 ? 'lbl-cost neg' : 'lbl-cost' }],
      cls: [...(e.w < 0 ? ['is-rev'] : []), ...(edgeCls[i] || [])],
    })),
  };
}

export const num = (x) => (x < 0 ? `−${-x}` : String(x));
export const fmtDist = (d) => (d === undefined ? undefined : Number.isFinite(d) ? num(d) : '∞');
