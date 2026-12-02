// Critérios de escolha do caminho aumentante no método de Ford-Fulkerson.
// Cada estratégia recebe (net, flow, G) e devolve { path: [arcos] | null, ...info }.
import { residualCap } from '../core/residual.js?v=202612020120';
import { bellmanFord, dijkstraReduced } from './shortest-path.js?v=202612020120';

function rebuild(prevArc, G, s, t) {
  if (!(t in prevArc)) return null;
  const path = [];
  let v = t;
  while (v !== s) {
    const a = prevArc[v];
    path.push(a);
    v = G.arcs[a].from;
  }
  return path.reverse();
}

/** DFS: o primeiro caminho que a busca em profundidade encontrar. */
export function dfs(net, flow, G) {
  const s = net.source, t = net.sink;
  const prevArc = {};
  const seen = new Set([s]);
  const visit = (u) => {
    if (u === t) return true;
    for (const a of G.adj[u]) {
      const arc = G.arcs[a];
      if (residualCap(net, flow, arc) > 0 && !seen.has(arc.to)) {
        seen.add(arc.to);
        prevArc[arc.to] = a;
        if (visit(arc.to)) return true;
      }
    }
    return false;
  };
  visit(s);
  return { path: rebuild(prevArc, G, s, t) };
}

/** BFS (Edmonds-Karp): o caminho com menos arestas. */
export function bfs(net, flow, G) {
  const s = net.source, t = net.sink;
  const prevArc = {};
  const level = { [s]: 0 };
  const queue = [s];
  while (queue.length) {
    const u = queue.shift();
    if (u === t) break;
    for (const a of G.adj[u]) {
      const arc = G.arcs[a];
      if (residualCap(net, flow, arc) > 0 && !(arc.to in level)) {
        level[arc.to] = level[u] + 1;
        prevArc[arc.to] = a;
        queue.push(arc.to);
      }
    }
  }
  return { path: rebuild(prevArc, G, s, t), level };
}

/**
 * "Busca azarada": escolhe o caminho aumentante simples com MAIS arestas.
 * Serve para mostrar o pior caso de Ford-Fulkerson. Exaustiva: só para redes pequenas.
 */
export function longest(net, flow, G) {
  const s = net.source, t = net.sink;
  let best = null;
  let budget = 200000;
  const onPath = new Set([s]);
  const cur = [];
  const go = (u) => {
    if (--budget < 0) return;
    if (u === t) {
      if (!best || cur.length > best.length) best = cur.slice();
      return;
    }
    for (const a of G.adj[u]) {
      const arc = G.arcs[a];
      if (residualCap(net, flow, arc) > 0 && !onPath.has(arc.to)) {
        onPath.add(arc.to);
        cur.push(a);
        go(arc.to);
        cur.pop();
        onPath.delete(arc.to);
      }
    }
  };
  go(s);
  return { path: best };
}

/** Caminho mais barato no residual com Bellman-Ford (aceita custos negativos). */
export function cheapest(net, flow, G) {
  const r = bellmanFord(net, flow, G, net.source);
  if (r.negativeCycle) return { path: null, negativeCycle: true, dist: r.dist, rounds: r.rounds };
  return { path: rebuild(r.prevArc, G, net.source, net.sink), dist: r.dist, rounds: r.rounds };
}

/**
 * Caminho mais barato com Dijkstra sobre custos reduzidos p(u,v) + π(u) − π(v).
 * Com estado (os potenciais π), por isso é uma fábrica.
 */
export function makeDijkstraPotentials() {
  let pi = null;
  return function dijkstraPotentials(net, flow, G) {
    if (!pi) {
      const r = bellmanFord(net, flow, G, net.source);
      if (r.negativeCycle) return { path: null, negativeCycle: true };
      pi = {};
      for (const n of net.nodes) pi[n.id] = Number.isFinite(r.dist[n.id]) ? r.dist[n.id] : 0;
    }
    const r = dijkstraReduced(net, flow, G, net.source, pi);
    const dist = {};
    for (const n of net.nodes) {
      const d = r.dist[n.id];
      dist[n.id] = Number.isFinite(d) ? d - pi[net.source] + pi[n.id] : Infinity;
    }
    for (const n of net.nodes) if (Number.isFinite(r.dist[n.id])) pi[n.id] += r.dist[n.id];
    return { path: rebuild(r.prevArc, G, net.source, net.sink), dist };
  };
}

export const STRATEGIES = {
  dfs: { label: 'Ford-Fulkerson (DFS)', gap: 'o primeiro que a DFS encontrar', make: () => dfs, usesCost: false },
  bfs: { label: 'Edmonds-Karp (BFS)', gap: 'o caminho com menos arestas (BFS)', make: () => bfs, usesCost: false },
  ssp: { label: 'Custo mínimo (Bellman-Ford)', gap: 'o caminho mais barato (Bellman-Ford)', make: () => cheapest, usesCost: true },
  dijkstra: { label: 'Custo mínimo (Dijkstra + potenciais)', gap: 'o caminho mais barato (Dijkstra com potenciais)', make: makeDijkstraPotentials, usesCost: true },
  longest: { label: 'Busca azarada (caminho mais longo)', gap: 'o caminho com MAIS arestas (busca azarada)', make: () => longest, usesCost: false },
};
