// Checagens de otimalidade: ciclos de custo negativo no residual.
import { buildArcs, residualCap } from '../core/residual.js?v=202612012241';

/**
 * Procura um ciclo de custo negativo no residual de `flow`.
 * Bellman-Ford a partir de uma fonte virtual (todas as distâncias começam em 0).
 * Devolve a lista de arcos do ciclo, na ordem, ou null.
 */
export function findNegativeCycle(net, flow, G = buildArcs(net)) {
  const dist = {};
  const prev = {};
  for (const n of net.nodes) dist[n.id] = 0;
  const live = G.arcs.filter((a) => residualCap(net, flow, a) > 0);
  let last = null;
  for (let i = 0; i < net.nodes.length; i++) {
    last = null;
    for (const a of live) {
      if (dist[a.from] + a.cost < dist[a.to]) {
        dist[a.to] = dist[a.from] + a.cost;
        prev[a.to] = a.id;
        last = a.to;
      }
    }
    if (last === null) return null;
  }
  // `last` foi relaxado na rodada V: andar V vezes para trás garante estar no ciclo.
  let v = last;
  for (let i = 0; i < net.nodes.length; i++) v = G.arcs[prev[v]].from;
  const cycle = [];
  let u = v;
  do {
    const a = prev[u];
    cycle.push(a);
    u = G.arcs[a].from;
  } while (u !== v);
  cycle.reverse();
  return cycle;
}

export function cycleCost(G, cycle) {
  return cycle.reduce((acc, a) => acc + G.arcs[a].cost, 0);
}

export function cycleCapacity(net, flow, G, cycle) {
  return Math.min(...cycle.map((a) => residualCap(net, flow, G.arcs[a])));
}

/** Empurra `amount` unidades em volta do ciclo. O valor do fluxo não muda; o custo muda em amount × custo do ciclo. */
export function pushCycle(net, flow, G, cycle, amount) {
  const next = flow.slice();
  for (const a of cycle) {
    const arc = G.arcs[a];
    next[arc.edge] += arc.reverse ? -amount : amount;
  }
  return next;
}
