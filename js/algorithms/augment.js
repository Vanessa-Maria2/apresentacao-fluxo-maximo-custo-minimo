// O método de Ford-Fulkerson. A estratégia de busca é o "critério" de escolha do caminho.
// A execução devolve um RASTRO: lista de passos com o estado completo em cada um.
// A interface só percorre esse rastro (avançar, voltar, comparar).
import { zeroFlow, flowCost, flowValue, edgeName } from '../core/network.js?v=202612012341';
import { buildArcs, residualCap, pathNodes, pathCost, bottleneck, applyPath, minCut, arcName } from '../core/residual.js?v=202612012341';
import { STRATEGIES } from './search.js?v=202612012341';

export const PSEUDO_LINES = [
  '{NOME}(rede, origem, destino):',
  '    zerar o fluxo de todas as arestas',
  '    enquanto existir caminho da origem ao destino no grafo residual:',
  '        caminho ← [ {LACUNA} ]',
  '        gargalo ← menor capacidade residual ao longo do caminho',
  '        enviar gargalo pelo caminho   // soma nas idas, subtrai nas voltas',
  '    devolver o fluxo',
];

const fmtPath = (nodes) => nodes.join(' → ');
const num = (x) => (x < 0 ? `−${-x}` : String(x));

/**
 * Executa o método dos caminhos aumentantes com a estratégia `key`.
 * opts.detailed: inclui um passo por rodada do Bellman-Ford.
 * opts.maxIterations: limite de segurança.
 */
export function run(net, key, opts = {}) {
  const { detailed = false, maxIterations = 5000 } = opts;
  const meta = STRATEGIES[key];
  const search = meta.make();
  const G = buildArcs(net);
  let flow = zeroFlow(net);
  let totalFlow = 0;
  let totalCost = 0;
  const steps = [];
  const iterations = [];
  const base = () => ({ flow: flow.slice(), totalFlow, totalCost, iteration: iterations.length });

  steps.push({
    ...base(), kind: 'init', line: 1,
    text: 'Começamos com fluxo zero em todas as arestas. No grafo residual, as idas têm toda a capacidade livre e as voltas têm 0 (tracejadas).',
  });

  let error = null;
  let done = false;
  while (!done) {
    if (iterations.length >= maxIterations) {
      error = `Limite de ${maxIterations} iterações atingido.`;
      break;
    }
    const k = iterations.length + 1;
    const found = search(net, flow, G);
    if (found.negativeCycle) {
      error = 'A rede tem um ciclo de custo negativo. Partindo do fluxo zero, o caminho mais barato não leva ao custo mínimo: é preciso cancelar o ciclo antes.';
      steps.push({ ...base(), kind: 'error', line: 2, text: error });
      break;
    }
    if (detailed && found.rounds) {
      for (const r of found.rounds) {
        steps.push({
          ...base(), kind: 'bf-round', line: 3, dist: r.dist, relaxedArcs: r.relaxed,
          text: `Iteração ${k}, Bellman-Ford, rodada ${r.round}: ${r.relaxed.length ? `melhoram ${[...new Set(r.relaxed.map((a) => G.arcs[a].to))].map((v) => `${v} (${r.dist[v]})`).join(', ')}` : 'nada melhora; as distâncias estão prontas'}.`,
        });
      }
    }
    if (!found.path) {
      const cut = minCut(net, flow, G);
      steps.push({
        ...base(), kind: 'done', line: 6, dist: found.dist, cut,
        text: `Não há mais caminho de ${net.source} a ${net.sink} no grafo residual: fim. Fluxo ${totalFlow}, custo ${totalCost}. `
          + `Os vértices alcançáveis a partir de ${net.source} são {${cut.S.join(', ')}}; as arestas ${cut.edges.map((i) => edgeName(net.edges[i])).join(', ') || '(nenhuma)'} formam um corte de capacidade ${cut.capacity}, igual ao fluxo.`,
      });
      done = true;
      break;
    }
    const path = found.path;
    const nodes = pathNodes(G, path);
    const unit = pathCost(G, path);
    const b = bottleneck(net, flow, G, path);
    const bArcs = path.filter((a) => residualCap(net, flow, G.arcs[a]) === b);
    const reverses = path.filter((a) => G.arcs[a].reverse);

    steps.push({
      ...base(), kind: 'search', line: 2, dist: found.dist,
      text: found.dist
        ? `Iteração ${k}: buscamos o caminho mais barato. Distâncias a partir de ${net.source}: ${Object.entries(found.dist).filter(([, d]) => Number.isFinite(d)).map(([v, d]) => `${v} = ${num(d)}`).join(', ')}.`
        : `Iteração ${k}: ainda existe caminho de ${net.source} a ${net.sink} no residual. Vamos escolher um.`,
    });

    let chooseText = `Caminho escolhido: ${fmtPath(nodes)}.`;
    if (meta.usesCost) chooseText += ` Custo por unidade: ${path.map((a) => G.arcs[a].cost).join(' + ').replace(/\+ -/g, '− ')} = ${unit}.`;
    else chooseText += ` (${path.length} arestas.)`;
    if (reverses.length) {
      chooseText += ' Ele usa ' + reverses.map((a) => {
        const arc = G.arcs[a];
        const e = net.edges[arc.edge];
        return `a volta ${arc.from}→${arc.to}${meta.usesCost ? `, que custa ${num(arc.cost)}` : ''}: desfaz unidades que iam de ${e.from} para ${e.to}`;
      }).join('; e ') + '.';
    }
    steps.push({ ...base(), kind: 'choose', line: 3, path, pathNodes: nodes, unitCost: unit, dist: found.dist, text: chooseText });

    steps.push({
      ...base(), kind: 'bottleneck', line: 4, path, pathNodes: nodes, unitCost: unit, bottleneck: b, bottleneckArcs: bArcs,
      text: `Gargalo: ${b}, a menor capacidade residual do caminho (${path.map((a) => residualCap(net, flow, G.arcs[a])).join(', ')}), na aresta ${bArcs.map((a) => arcName(net, G.arcs[a])).join(' e ')}.`,
    });

    const prevCost = totalCost;
    flow = applyPath(net, flow, G, path, b);
    totalFlow += b;
    totalCost += b * unit;
    const it = { k, path, pathNodes: nodes, unitCost: unit, bottleneck: b, totalFlow, totalCost, usedReverse: reverses.length > 0 };
    iterations.push(it);
    steps.push({
      ...base(), kind: 'augment', line: 5, path, pathNodes: nodes, unitCost: unit, bottleneck: b,
      text: `Enviamos ${b} ${b === 1 ? 'unidade' : 'unidades'} por ${fmtPath(nodes)}. Fluxo total: ${totalFlow}. Custo: ${prevCost} + ${b} × ${unit} = ${totalCost}.`
        + (reverses.length ? ' Na rede, nada anda para trás: o fluxo foi reorganizado.' : ''),
    });
  }

  // Conferência interna: o custo acumulado tem de bater com a soma f × p.
  if (!error && totalCost !== flowCost(net, flow)) error = 'Inconsistência interna de custo.';
  if (!error && totalFlow !== flowValue(net, flow)) error = 'Inconsistência interna de fluxo.';

  return { key, label: meta.label, steps, iterations, flow, totalFlow, totalCost, error, G };
}

export function pseudocodeFor(key, { costName = null } = {}) {
  const meta = STRATEGIES[key] || { gap: 'escolher um caminho aumentante', usesCost: false };
  const name = costName ?? (meta.usesCost ? 'FluxoMaximoCustoMinimo' : 'FluxoMaximo');
  return PSEUDO_LINES.map((l) => l.replace('{NOME}', name).replace('{LACUNA}', meta.gap));
}
