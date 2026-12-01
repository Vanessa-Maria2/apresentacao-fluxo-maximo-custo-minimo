// Grafo residual. Cada aresta original i gera duas arestas residuais:
//   arco 2i     (ida)   u → v, capacidade c − f, custo +p
//   arco 2i + 1 (volta) v → u, capacidade f,     custo −p
// O par de um arco a é a ^ 1. A ordem de visita de cada vértice é a ordem de
// criação dos arcos: cada aresta original cria a ida e a volta juntas.

export function buildArcs(net) {
  const arcs = [];
  const adj = {};
  for (const n of net.nodes) adj[n.id] = [];
  net.edges.forEach((e, i) => {
    arcs.push({ id: 2 * i, edge: i, from: e.from, to: e.to, cost: e.cost, reverse: false });
    adj[e.from].push(2 * i);
    arcs.push({ id: 2 * i + 1, edge: i, from: e.to, to: e.from, cost: -e.cost, reverse: true });
    adj[e.to].push(2 * i + 1);
  });
  return { arcs, adj };
}

export function residualCap(net, flow, arc) {
  return arc.reverse ? flow[arc.edge] : net.edges[arc.edge].cap - flow[arc.edge];
}

/** Lista de vértices de um caminho dado como lista de arcos. */
export function pathNodes(G, path) {
  if (!path.length) return [];
  return [G.arcs[path[0]].from, ...path.map((a) => G.arcs[a].to)];
}

export function pathCost(G, path) {
  return path.reduce((acc, a) => acc + G.arcs[a].cost, 0);
}

export function bottleneck(net, flow, G, path) {
  return Math.min(...path.map((a) => residualCap(net, flow, G.arcs[a])));
}

/** Envia `amount` pelo caminho: soma nas idas, subtrai nas voltas. Devolve um novo vetor de fluxo. */
export function applyPath(net, flow, G, path, amount) {
  const next = flow.slice();
  for (const a of path) {
    const arc = G.arcs[a];
    next[arc.edge] += arc.reverse ? -amount : amount;
  }
  return next;
}

/** Vértices alcançáveis a partir de `from` no residual (arcos com capacidade > 0). */
export function reachableSet(net, flow, G, from) {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    const u = stack.pop();
    for (const a of G.adj[u]) {
      const arc = G.arcs[a];
      if (residualCap(net, flow, arc) > 0 && !seen.has(arc.to)) {
        seen.add(arc.to);
        stack.push(arc.to);
      }
    }
  }
  return seen;
}

/** Corte s–t formado pelos alcançáveis de s no residual final. */
export function minCut(net, flow, G) {
  const S = reachableSet(net, flow, G, net.source);
  const edges = [];
  let capacity = 0;
  net.edges.forEach((e, i) => {
    if (S.has(e.from) && !S.has(e.to)) {
      edges.push(i);
      capacity += e.cap;
    }
  });
  return { S: [...S], edges, capacity };
}

export function arcName(net, arc) {
  const e = net.edges[arc.edge];
  return arc.reverse ? `${arc.from}→${arc.to} (volta de ${e.from}→${e.to})` : `${arc.from}→${arc.to}`;
}
