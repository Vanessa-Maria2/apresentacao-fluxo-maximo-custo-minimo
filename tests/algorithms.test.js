import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../js/algorithms/augment.js';
import { buildArcs, residualCap } from '../js/core/residual.js';
import { checkFlow, flowCost, flowValue, validateNetwork } from '../js/core/network.js';
import { findNegativeCycle, cycleCost, pushCycle } from '../js/algorithms/verify.js';
import { dijkstraSteps, bellmanFordSteps } from '../js/algorithms/shortest-path.js';
import { DIAMOND, DIAMOND_FLOWS, worstCase, ASSIGNMENT, TRANSPORT, SINGLE_PATH, randomNetwork, DIJKSTRA_TRAP } from '../data/networks.js';

const paths = (r) => r.iterations.map((it) => `${it.pathNodes.join('')}:${it.bottleneck}`);

test('SSP na rede do losango reproduz os slides 14 e 15', () => {
  const r = run(DIAMOND, 'ssp');
  assert.equal(r.error, null);
  assert.deepEqual(paths(r), ['sabt:2', 'sbt:1', 'sat:1', 'sbat:1']);
  assert.deepEqual(r.iterations.map((it) => it.unitCost), [3, 5, 6, 8]);
  assert.deepEqual(r.iterations.map((it) => it.totalCost), [6, 11, 17, 25]);
  assert.deepEqual(r.flow, DIAMOND_FLOWS.solucaoB);
  assert.equal(r.totalFlow, 5);
  assert.equal(r.totalCost, 25);
});

test('residual antes da iteração 4 e distâncias do slide 16', () => {
  const r = run(DIAMOND, 'ssp');
  const search4 = r.steps.filter((s) => s.kind === 'search')[3];
  assert.deepEqual(search4.flow, [3, 1, 2, 1, 3]);
  assert.deepEqual({ s: search4.dist.s, a: search4.dist.a, b: search4.dist.b, t: search4.dist.t }, { s: 0, a: 3, b: 4, t: 8 });
  const G = buildArcs(DIAMOND);
  const cap = (a) => residualCap(DIAMOND, search4.flow, G.arcs[a]);
  assert.equal(cap(5), 2); // b→a (volta de a→b) = 2, custo −1
  assert.equal(G.arcs[5].cost, -1);
  assert.equal(cap(7), 1); // t→a (volta de a→t) = 1, custo −5
  assert.equal(G.arcs[7].cost, -5);
});

test('Dijkstra com potenciais dá o mesmo resultado que Bellman-Ford', () => {
  const r = run(DIAMOND, 'dijkstra');
  assert.deepEqual(paths(r), ['sabt:2', 'sbt:1', 'sat:1', 'sbat:1']);
  assert.equal(r.totalCost, 25);
});

test('Edmonds-Karp e DFS chegam a fluxo 5, mas com custo 28', () => {
  const ek = run(DIAMOND, 'bfs');
  assert.deepEqual(paths(ek), ['sat:3', 'sbt:2']);
  assert.equal(ek.totalFlow, 5);
  assert.equal(ek.totalCost, 28);
  const ff = run(DIAMOND, 'dfs');
  assert.deepEqual(paths(ff), ['sabt:2', 'sat:1', 'sbat:2']);
  assert.equal(ff.totalFlow, 5);
  assert.equal(ff.totalCost, 28);
});

test('soluções A e B do slide 10', () => {
  assert.deepEqual(checkFlow(DIAMOND, DIAMOND_FLOWS.solucaoA), []);
  assert.deepEqual(checkFlow(DIAMOND, DIAMOND_FLOWS.solucaoB), []);
  assert.equal(flowCost(DIAMOND, DIAMOND_FLOWS.solucaoA), 28);
  assert.equal(flowCost(DIAMOND, DIAMOND_FLOWS.solucaoB), 25);
  assert.equal(flowValue(DIAMOND, DIAMOND_FLOWS.valor3), 3);
  assert.deepEqual(checkFlow(DIAMOND, DIAMOND_FLOWS.valor3), []);
});

test('ciclo negativo a→b→t→a na solução A (slide 17)', () => {
  const G = buildArcs(DIAMOND);
  const cyc = findNegativeCycle(DIAMOND, DIAMOND_FLOWS.solucaoA, G);
  assert.ok(cyc);
  assert.equal(cycleCost(G, cyc), -3);
  const names = new Set(cyc.map((a) => `${G.arcs[a].from}${G.arcs[a].to}`));
  assert.deepEqual(names, new Set(['ab', 'bt', 'ta']));
  const after = pushCycle(DIAMOND, DIAMOND_FLOWS.solucaoA, G, cyc, 1);
  assert.deepEqual(after, DIAMOND_FLOWS.solucaoB);
  assert.equal(findNegativeCycle(DIAMOND, after, G), null);
});

test('pior caso: BFS em 2 iterações, busca azarada em 2C', () => {
  for (const C of [10, 100, 1000]) {
    const net = worstCase(C);
    const ek = run(net, 'bfs');
    assert.equal(ek.iterations.length, 2);
    assert.equal(ek.totalFlow, 2 * C);
    const bad = run(net, 'longest');
    assert.equal(bad.iterations.length, 2 * C);
    assert.equal(bad.totalFlow, 2 * C);
    assert.ok(bad.iterations.every((it) => it.bottleneck === 1));
  }
});

test('Dijkstra puro erra no grafo-armadilha; Bellman-Ford acerta', () => {
  const d = dijkstraSteps(DIJKSTRA_TRAP, 's');
  assert.equal(d.dist.t, 3);
  assert.equal(d.dist.a, 2); // a foi fixado com 2; a volta por b (5 − 4 = 1) chega tarde demais
  const b = bellmanFordSteps(DIJKSTRA_TRAP, 's');
  assert.equal(b.dist.t, 2);
  assert.equal(b.dist.a, 1);
});

test('atribuição 3×3: custo ótimo 8, com reorganização por aresta reversa', () => {
  const r = run(ASSIGNMENT, 'ssp');
  assert.equal(r.totalFlow, 3);
  assert.equal(r.totalCost, 8);
  assert.ok(r.iterations.some((it) => it.usedReverse));
  // força bruta nas 6 permutações
  const c = [[1, 2, 7], [2, 6, 8], [3, 9, 4]];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  assert.equal(Math.min(...perms.map((p) => c[0][p[0]] + c[1][p[1]] + c[2][p[2]])), 8);
});

test('caminho único: gargalo 2', () => {
  const r = run(SINGLE_PATH, 'ssp');
  assert.equal(r.totalFlow, 2);
  assert.equal(r.iterations.length, 1);
});

// Força bruta: enumera todos os fluxos inteiros válidos (redes pequenas).
function bruteForce(net) {
  let best = null;
  const flow = net.edges.map(() => 0);
  const rec = (i) => {
    if (i === net.edges.length) {
      if (checkFlow(net, flow).length) return;
      const v = flowValue(net, flow), c = flowCost(net, flow);
      if (!best || v > best.value || (v === best.value && c < best.cost)) best = { value: v, cost: c };
      return;
    }
    for (let f = 0; f <= net.edges[i].cap; f++) { flow[i] = f; rec(i + 1); }
    flow[i] = 0;
  };
  rec(0);
  return best;
}

test('transporte: fluxo 7 e residual final sem ciclo negativo', () => {
  const r = run(TRANSPORT, 'ssp');
  assert.equal(r.totalFlow, 7);
  assert.equal(findNegativeCycle(TRANSPORT, r.flow), null);
});

test('invariantes e otimalidade em 200 redes aleatórias', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const net = randomNetwork(seed);
    assert.deepEqual(validateNetwork(net).errors, []);
    const results = ['dfs', 'bfs', 'ssp', 'dijkstra'].map((k) => run(net, k));
    for (const r of results) {
      assert.equal(r.error, null, `semente ${seed}, ${r.key}`);
      for (const s of r.steps) assert.deepEqual(checkFlow(net, s.flow), [], `semente ${seed}`);
      const done = r.steps.at(-1);
      assert.equal(done.kind, 'done');
      assert.equal(done.cut.capacity, r.totalFlow, 'fluxo máximo = corte mínimo');
    }
    const values = new Set(results.map((r) => r.totalFlow));
    assert.equal(values.size, 1, 'todas as estratégias acham o mesmo fluxo máximo');
    const ssp = results[2];
    assert.equal(results[3].totalCost, ssp.totalCost);
    assert.equal(findNegativeCycle(net, ssp.flow), null, 'residual final sem ciclo negativo');
    for (let i = 1; i < ssp.iterations.length; i++) {
      assert.ok(ssp.iterations[i].unitCost >= ssp.iterations[i - 1].unitCost, 'custo por unidade não decresce');
    }
    for (const r of results) assert.ok(r.totalCost >= ssp.totalCost);
  }
});

test('força bruta confirma o custo mínimo em redes pequenas', () => {
  let checked = 0;
  for (let seed = 1; seed <= 400 && checked < 25; seed++) {
    const net = randomNetwork(seed);
    const space = net.edges.reduce((acc, e) => acc * (e.cap + 1), 1);
    if (space > 400000) continue;
    const best = bruteForce(net);
    const r = run(net, 'ssp');
    assert.equal(r.totalFlow, best.value, `semente ${seed}`);
    assert.equal(r.totalCost, best.cost, `semente ${seed}`);
    checked++;
  }
  assert.ok(checked >= 5, `poucas redes checadas: ${checked}`);
  assert.deepEqual(bruteForce(DIAMOND), { value: 5, cost: 25 });
});

test('casos de borda', () => {
  const unreachable = { source: 's', sink: 't', nodes: [{ id: 's' }, { id: 'a' }, { id: 't' }], edges: [{ id: 'e1', from: 's', to: 'a', cap: 3, cost: 1 }] };
  assert.equal(run(unreachable, 'ssp').totalFlow, 0);
  assert.equal(validateNetwork(unreachable).warnings.length, 1);
  const zero = { ...DIAMOND, edges: DIAMOND.edges.map((e) => (e.id === 'e3' ? { ...e, cap: 0 } : e)) };
  assert.equal(run(zero, 'ssp').totalFlow, 5);
  assert.equal(run(zero, 'ssp').totalCost, 28);
  const anti = { source: 's', sink: 't', nodes: [{ id: 's' }, { id: 'a' }, { id: 'b' }, { id: 't' }], edges: [
    { id: 'e1', from: 's', to: 'a', cap: 2, cost: 1 }, { id: 'e2', from: 's', to: 'b', cap: 2, cost: 1 },
    { id: 'e3', from: 'a', to: 'b', cap: 1, cost: 1 }, { id: 'e4', from: 'b', to: 'a', cap: 1, cost: 1 },
    { id: 'e5', from: 'a', to: 't', cap: 1, cost: 1 }, { id: 'e6', from: 'b', to: 't', cap: 3, cost: 1 }] };
  const ra = run(anti, 'ssp');
  assert.equal(ra.totalFlow, 4);
  assert.deepEqual(bruteForce(anti), { value: 4, cost: ra.totalCost });
  const negNoCycle = { ...DIAMOND, edges: DIAMOND.edges.map((e) => (e.id === 'e4' ? { ...e, cost: -2 } : e)) };
  const rn = run(negNoCycle, 'ssp');
  assert.equal(rn.error, null);
  assert.deepEqual(bruteForce(negNoCycle), { value: 5, cost: rn.totalCost });
  const negCycle = { source: 's', sink: 't', nodes: [{ id: 's' }, { id: 'a' }, { id: 'b' }, { id: 't' }], edges: [
    { id: 'e1', from: 's', to: 'a', cap: 1, cost: 1 }, { id: 'e2', from: 'a', to: 'b', cap: 1, cost: -5 },
    { id: 'e3', from: 'b', to: 'a', cap: 1, cost: 1 }, { id: 'e4', from: 'a', to: 't', cap: 1, cost: 1 }] };
  assert.match(run(negCycle, 'ssp').error, /ciclo de custo negativo/);
});
