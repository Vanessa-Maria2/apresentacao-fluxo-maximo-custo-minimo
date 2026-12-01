// Rede de fluxo: vértices, arestas (capacidade e custo), fonte e sumidouro.
// Formato:
// { nodes: [{ id, x, y }], edges: [{ id, from, to, cap, cost }], source, sink }

export function cloneNetwork(net) {
  return JSON.parse(JSON.stringify(net));
}

export function zeroFlow(net) {
  return net.edges.map(() => 0);
}

export function edgeName(e) {
  return `${e.from}→${e.to}`;
}

/** Valor do fluxo: o que sai da fonte menos o que entra nela. */
export function flowValue(net, flow) {
  let v = 0;
  net.edges.forEach((e, i) => {
    if (e.from === net.source) v += flow[i];
    if (e.to === net.source) v -= flow[i];
  });
  return v;
}

/** custo(f) = soma de f(u,v) × p(u,v) em todas as arestas. */
export function flowCost(net, flow) {
  return net.edges.reduce((acc, e, i) => acc + flow[i] * e.cost, 0);
}

/** Verifica as duas regras de um fluxo válido. Devolve a lista de problemas (vazia = válido). */
export function checkFlow(net, flow) {
  const problems = [];
  net.edges.forEach((e, i) => {
    if (flow[i] < 0) problems.push(`fluxo negativo em ${edgeName(e)}`);
    if (flow[i] > e.cap) problems.push(`capacidade excedida em ${edgeName(e)} (${flow[i]} > ${e.cap})`);
  });
  for (const n of net.nodes) {
    if (n.id === net.source || n.id === net.sink) continue;
    const { inflow, outflow } = balance(net, flow, n.id);
    if (inflow !== outflow) problems.push(`conservação violada em ${n.id} (entra ${inflow}, sai ${outflow})`);
  }
  return problems;
}

export function balance(net, flow, id) {
  let inflow = 0, outflow = 0;
  net.edges.forEach((e, i) => {
    if (e.to === id) inflow += flow[i];
    if (e.from === id) outflow += flow[i];
  });
  return { inflow, outflow };
}

/** Validação de uma rede editada pelo usuário. */
export function validateNetwork(net) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  for (const n of net.nodes) {
    if (!/^[A-Za-z0-9_]{1,6}$/.test(n.id)) errors.push(`nome de vértice inválido: "${n.id}" (use até 6 letras ou números)`);
    if (ids.has(n.id)) errors.push(`vértice repetido: ${n.id}`);
    ids.add(n.id);
  }
  if (!ids.has(net.source)) errors.push('a fonte precisa ser um vértice da rede');
  if (!ids.has(net.sink)) errors.push('o sumidouro precisa ser um vértice da rede');
  if (net.source === net.sink) errors.push('fonte e sumidouro precisam ser vértices diferentes');
  if (net.nodes.length > 20) errors.push('use no máximo 20 vértices');
  if (net.edges.length > 60) errors.push('use no máximo 60 arestas');
  for (const e of net.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) errors.push(`aresta ${edgeName(e)} usa vértice inexistente`);
    if (e.from === e.to) errors.push(`laço em ${e.from} não é permitido`);
    if (!Number.isInteger(e.cap) || e.cap < 0 || e.cap > 9999) errors.push(`capacidade de ${edgeName(e)} deve ser inteira entre 0 e 9999`);
    if (!Number.isInteger(e.cost) || e.cost < -99 || e.cost > 99) errors.push(`custo de ${edgeName(e)} deve ser inteiro entre −99 e 99`);
  }
  if (!errors.length && !reaches(net, net.source, net.sink)) {
    warnings.push('o sumidouro não é alcançável a partir da fonte: o fluxo máximo será 0');
  }
  return { errors, warnings };
}

function reaches(net, from, to) {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    const u = stack.pop();
    if (u === to) return true;
    for (const e of net.edges) {
      if (e.from === u && e.cap > 0 && !seen.has(e.to)) {
        seen.add(e.to);
        stack.push(e.to);
      }
    }
  }
  return false;
}
