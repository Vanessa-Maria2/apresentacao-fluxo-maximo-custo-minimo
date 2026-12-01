// Caminhos mínimos no grafo residual e em grafos simples (para a comparação Dijkstra × Bellman-Ford).
import { residualCap } from '../core/residual.js?v=202612012241';

/**
 * Bellman-Ford no residual (só arcos com capacidade > 0).
 * Registra as distâncias ao fim de cada rodada. Para cedo se uma rodada não muda nada.
 */
export function bellmanFord(net, flow, G, source) {
  const dist = {};
  const prevArc = {};
  for (const n of net.nodes) dist[n.id] = Infinity;
  dist[source] = 0;
  const live = G.arcs.filter((arc) => residualCap(net, flow, arc) > 0);
  const rounds = [];
  const V = net.nodes.length;
  for (let r = 1; r <= V - 1; r++) {
    const relaxed = [];
    for (const arc of live) {
      if (dist[arc.from] + arc.cost < dist[arc.to]) {
        dist[arc.to] = dist[arc.from] + arc.cost;
        prevArc[arc.to] = arc.id;
        relaxed.push(arc.id);
      }
    }
    rounds.push({ round: r, dist: { ...dist }, relaxed });
    if (!relaxed.length) break;
  }
  let negativeCycle = false;
  for (const arc of live) {
    if (dist[arc.from] + arc.cost < dist[arc.to]) negativeCycle = true;
  }
  return { dist, prevArc, rounds, negativeCycle };
}

/** Dijkstra sobre custos reduzidos (todos ≥ 0 quando os potenciais são válidos). */
export function dijkstraReduced(net, flow, G, source, pi) {
  const dist = {};
  const prevArc = {};
  const done = new Set();
  for (const n of net.nodes) dist[n.id] = Infinity;
  dist[source] = 0;
  while (true) {
    let u = null;
    for (const n of net.nodes) {
      if (!done.has(n.id) && dist[n.id] < Infinity && (u === null || dist[n.id] < dist[u])) u = n.id;
    }
    if (u === null) break;
    done.add(u);
    for (const a of G.adj[u]) {
      const arc = G.arcs[a];
      if (residualCap(net, flow, arc) <= 0) continue;
      const w = arc.cost + pi[arc.from] - pi[arc.to];
      if (dist[u] + w < dist[arc.to]) {
        dist[arc.to] = dist[u] + w;
        prevArc[arc.to] = a;
      }
    }
  }
  return { dist, prevArc };
}

// ---------- grafos simples: { nodes: [{id}], edges: [{from, to, w}] } ----------

/**
 * Dijkstra "puro" passo a passo. Cada passo fixa um vértice (o de menor distância
 * provisória) e relaxa suas arestas. Vértices fixados NÃO são revistos — por isso
 * ele erra com pesos negativos.
 */
export function dijkstraSteps(graph, source) {
  const dist = {};
  const prev = {};
  for (const n of graph.nodes) dist[n.id] = Infinity;
  dist[source] = 0;
  const fixed = [];
  const steps = [{ kind: 'init', dist: { ...dist }, fixed: [], text: `Início: ${source} tem distância 0; os outros, ∞.` }];
  while (true) {
    let u = null;
    for (const n of graph.nodes) {
      if (!fixed.includes(n.id) && dist[n.id] < Infinity && (u === null || dist[n.id] < dist[u])) u = n.id;
    }
    if (u === null) break;
    fixed.push(u);
    const relaxed = [];
    const ignored = [];
    for (const e of graph.edges.filter((x) => x.from === u)) {
      if (fixed.includes(e.to)) {
        if (dist[u] + e.w < dist[e.to]) ignored.push(e);
        continue;
      }
      if (dist[u] + e.w < dist[e.to]) {
        dist[e.to] = dist[u] + e.w;
        prev[e.to] = u;
        relaxed.push(e);
      }
    }
    let text = `Fixa ${u} com distância ${dist[u]} (a menor entre os não fixados).`;
    if (relaxed.length) text += ` Atualiza ${relaxed.map((e) => `${e.to} = ${dist[e.to]}`).join(', ')}.`;
    if (ignored.length) text += ` A aresta ${ignored.map((e) => `${e.from}→${e.to} [${e.w}]`).join(', ')} levaria ${ignored.map((e) => `${e.to} a ${dist[u] + e.w}`).join(', ')}, mas ${ignored.map((e) => e.to).join(', ')} já foi fixado: Dijkstra não volta atrás.`;
    steps.push({ kind: 'fix', node: u, dist: { ...dist }, fixed: fixed.slice(), relaxed, ignored, text });
  }
  return { steps, dist, prev };
}

/** Bellman-Ford passo a passo: cada passo é uma rodada completa de relaxamentos. */
export function bellmanFordSteps(graph, source) {
  const dist = {};
  for (const n of graph.nodes) dist[n.id] = Infinity;
  dist[source] = 0;
  const steps = [{ kind: 'init', dist: { ...dist }, text: `Início: ${source} tem distância 0; os outros, ∞.` }];
  for (let r = 1; r <= graph.nodes.length - 1; r++) {
    const relaxed = [];
    for (const e of graph.edges) {
      if (dist[e.from] + e.w < dist[e.to]) {
        dist[e.to] = dist[e.from] + e.w;
        relaxed.push(e);
      }
    }
    const text = relaxed.length
      ? `Rodada ${r}: testa todas as arestas; melhora ${relaxed.map((e) => `${e.to} = ${dist[e.to]} (via ${e.from}→${e.to})`).join(', ')}.`
      : `Rodada ${r}: nenhuma aresta melhora nada. As distâncias estão corretas.`;
    steps.push({ kind: 'round', round: r, dist: { ...dist }, relaxed, text });
    if (!relaxed.length) break;
  }
  return { steps, dist };
}
