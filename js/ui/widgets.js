// Componentes interativos pequenos (W1–W8), usados nas seções da página.
import { createGraphView, networkModel, residualModel, weightedModel, fmtDist } from '../viz/graph-view.js';
import { renderPseudocode } from '../viz/pseudocode-view.js';
import { pseudocodeFor, run } from '../algorithms/augment.js';
import { buildArcs, residualCap, applyPath, pathNodes } from '../core/residual.js';
import { flowCost, flowValue, balance, edgeName } from '../core/network.js';
import { findNegativeCycle, cycleCost, pushCycle } from '../algorithms/verify.js';
import { dijkstraSteps, bellmanFordSteps } from '../algorithms/shortest-path.js';
import { DIAMOND, DIAMOND_FLOWS, worstCase, DIJKSTRA_TRAP, PRESETS } from '../../data/networks.js';
import { registerStepper, h, refs } from './stepper.js';

// ---------- estáticos ----------
export function staticGraph(el) {
  const key = el.dataset.graph;
  const net = PRESETS[key] ? PRESETS[key]() : DIAMOND;
  const v = createGraphView(el, { label: el.dataset.label || net.name });
  v.render(networkModel(net, null, { showFlow: false, showCost: el.dataset.cost !== 'no', compact: el.dataset.compact === 'yes' }));
}

export function staticPseudo(el) {
  const key = el.dataset.pseudo;
  renderPseudocode(el, key === 'generic' ? pseudocodeFor('none', { costName: 'FluxoMaximo' }) : pseudocodeFor(key), 3);
}

// ---------- W1: duas soluções de fluxo máximo ----------
export function w1Solutions(el) {
  const root = h(`<div class="w w1">
    <div class="seg" role="group" aria-label="Escolher solução">
      <button type="button" class="btn seg-btn" data-ref="a" aria-pressed="true">Solução A</button>
      <button type="button" class="btn seg-btn" data-ref="b" aria-pressed="false">Solução B</button>
    </div>
    <div class="w-grid"><div data-ref="g" class="panel"></div>
    <div><div class="big-stats"><div><span>Fluxo</span><strong data-ref="flow"></strong></div><div><span>Custo</span><strong data-ref="cost"></strong></div></div>
    <div class="table-wrap"><table class="mini"><thead><tr><th>Aresta</th><th>Fluxo × custo</th><th></th></tr></thead><tbody data-ref="rows"></tbody></table></div></div></div>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const view = createGraphView(r.g, { label: 'Rede com uma solução de fluxo máximo' });
  let cur = 'A';
  const draw = () => {
    const f = cur === 'A' ? DIAMOND_FLOWS.solucaoA : DIAMOND_FLOWS.solucaoB;
    const diff = new Set(DIAMOND.edges.map((_, i) => i).filter((i) => DIAMOND_FLOWS.solucaoA[i] !== DIAMOND_FLOWS.solucaoB[i]));
    view.render(networkModel(DIAMOND, f, { edgeCls: Object.fromEntries([...diff].map((i) => [i, ['is-diff']])) }));
    r.flow.textContent = flowValue(DIAMOND, f);
    r.cost.textContent = flowCost(DIAMOND, f);
    r.rows.innerHTML = DIAMOND.edges.map((e, i) => `<tr class="${diff.has(i) ? 'diff' : ''}"><td>${edgeName(e)}</td><td>${f[i]} × ${e.cost}</td><td>${f[i] * e.cost}</td></tr>`).join('')
      + `<tr class="total"><td>Total</td><td></td><td>${flowCost(DIAMOND, f)}</td></tr>`;
    r.a.setAttribute('aria-pressed', cur === 'A');
    r.b.setAttribute('aria-pressed', cur === 'B');
  };
  r.a.addEventListener('click', () => { cur = 'A'; draw(); });
  r.b.addEventListener('click', () => { cur = 'B'; draw(); });
  registerStepper(el, {
    next: () => { if (cur === 'B') return false; cur = 'B'; draw(); return true; },
    prev: () => { if (cur === 'A') return false; cur = 'A'; draw(); return true; },
  });
  draw();
}

// ---------- W2: rede com fluxo de valor 3, clicável ----------
export function w2Flow(el) {
  const root = h(`<div class="w w2"><div class="w-grid"><div data-ref="g" class="panel"></div>
    <div><p class="hint">Clique num vértice ou numa aresta.</p><div class="info" data-ref="info" aria-live="polite"></div>
    <p class="formula">Valor do fluxo = o que sai de <b>s</b> = 2 + 1 = <b>3</b></p></div></div></div>`);
  el.appendChild(root);
  const r = refs(root);
  const f = DIAMOND_FLOWS.valor3;
  let sel = null;
  const view = createGraphView(r.g, {
    label: 'Rede com um fluxo válido de valor 3',
    onNodeClick: (id) => { sel = { node: id }; draw(); },
    onEdgeClick: (key) => { sel = { edge: Number(key.slice(1)) }; draw(); },
  });
  const nodeInfo = (id) => {
    if (id === 's') return '<b>s</b> é a <b>fonte</b>: de onde o fluxo sai. Saem 2 + 1 = 3.';
    if (id === 't') return '<b>t</b> é o <b>sumidouro</b>: onde o fluxo chega. Chegam 1 + 2 = 3.';
    const ins = DIAMOND.edges.map((e, i) => (e.to === id ? f[i] : null)).filter((x) => x !== null);
    const outs = DIAMOND.edges.map((e, i) => (e.from === id ? f[i] : null)).filter((x) => x !== null);
    const { inflow, outflow } = balance(DIAMOND, f, id);
    return `<b>Conservação em ${id}:</b> entra ${ins.join(' + ')} = ${inflow}; sai ${outs.join(' + ')} = ${outflow}. ${inflow === outflow ? '✓ o que entra é igual ao que sai.' : '✗'}`;
  };
  const draw = () => {
    const nodeCls = sel && sel.node ? { [sel.node]: ['is-selected'] } : {};
    const edgeCls = sel && sel.edge !== undefined ? { [sel.edge]: ['is-selected'] } : {};
    view.render(networkModel(DIAMOND, f, { showCost: false, nodeCls, edgeCls }));
    if (!sel) r.info.innerHTML = 'Rótulo <code>2/3</code>: passam 2 unidades numa aresta que comporta 3.';
    else if (sel.node) r.info.innerHTML = nodeInfo(sel.node);
    else {
      const e = DIAMOND.edges[sel.edge];
      const x = f[sel.edge];
      r.info.innerHTML = `<b>${edgeName(e)}</b>: fluxo ${x}, capacidade ${e.cap}. ${x <= e.cap ? '✓ não passa da capacidade.' : ''} Folga: ${e.cap - x}${x === e.cap ? ' (aresta <b>saturada</b>)' : ''}.`;
    }
  };
  const seq = [{ node: 'a' }, { node: 'b' }];
  let i = -1;
  registerStepper(el, {
    next: () => { if (i >= seq.length - 1) return false; sel = seq[++i]; draw(); return true; },
    prev: () => { if (i < 0) return false; i--; sel = i >= 0 ? seq[i] : null; draw(); return true; },
  });
  draw();
}

// ---------- W3 / W6: uma aresta e seu par residual ----------
export function wResidualPair(el) {
  const cap = Number(el.dataset.cap || 3);
  const cost = el.dataset.cost !== undefined ? Number(el.dataset.cost) : null;
  let f = Number(el.dataset.flow || 2);
  const withCost = cost !== null;
  const net = { source: 'u', sink: 'v', nodes: [{ id: 'u', x: 110, y: 75 }, { id: 'v', x: 490, y: 75 }], edges: [{ id: 'e1', from: 'u', to: 'v', cap, cost: cost ?? 0 }] };
  const root = h(`<div class="w wpair">
    <label class="slider">Fluxo em u→v: <input type="range" min="0" max="${cap}" step="1" value="${f}" data-ref="range"> <output data-ref="out"></output></label>
    <div class="w-grid">
      <figure class="panel"><figcaption>Na rede <small>fluxo/capacidade${withCost ? ' [custo]' : ''}</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption>No grafo residual <small>capacidade${withCost ? ' [custo]' : ''}</small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="cards"><div class="card fwd" data-ref="c1"></div><div class="card rev" data-ref="c2"></div></div>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const v1 = createGraphView(r.g1, { height: 150, label: 'Aresta na rede' });
  const v2 = createGraphView(r.g2, { height: 150, label: 'Par residual da aresta' });
  const draw = () => {
    r.range.value = f;
    r.out.textContent = `${f}`;
    v1.render(networkModel(net, [f], { showCost: withCost }));
    v2.render(residualModel(net, [f], { showCost: withCost }));
    r.c1.innerHTML = `<b>Ida u→v</b><br>capacidade c − f = ${cap} − ${f} = <b>${cap - f}</b>${withCost ? `<br>custo <b>+${cost}</b>` : ''}<br><small>${withCost ? 'Mandar mais uma unidade custa p.' : 'Quanto ainda cabe.'}</small>`;
    r.c2.innerHTML = `<b>Volta v→u</b><br>capacidade f = <b>${f}</b>${withCost ? `<br>custo <b>−${cost}</b>` : ''}<br><small>${withCost ? 'Desfazer uma unidade devolve o que foi pago.' : 'Quanto dá para desfazer.'}</small>${f === 0 ? '<br><small>(com fluxo 0, a volta não existe)</small>' : ''}`;
  };
  r.range.addEventListener('input', () => { f = Number(r.range.value); draw(); });
  registerStepper(el, {
    next: () => { if (f >= cap) return false; f++; draw(); return true; },
    prev: () => { if (f <= 0) return false; f--; draw(); return true; },
  });
  draw();
}

// ---------- W4: Ford-Fulkerson manual ----------
export function w4Manual(el) {
  const SCRIPT = [['s', 'a', 'b', 't'], ['s', 'a', 't'], ['s', 'b', 't'], ['s', 'b', 'a', 't']];
  const G = buildArcs(DIAMOND);
  const root = h(`<div class="w w4">
    <div class="w-toolbar">
      <label class="check"><input type="checkbox" data-ref="rev"> usar arestas de volta (grafo residual)</label>
      <button type="button" class="btn primary" data-ref="script">Próximo caminho do roteiro ▶</button>
      <button type="button" class="btn" data-ref="undo">Desfazer último envio</button>
      <button type="button" class="btn" data-ref="reset">⟲ Reiniciar</button>
    </div>
    <div class="w-grid">
      <figure class="panel"><figcaption>Rede <small>fluxo/capacidade · clique nos vértices para montar um caminho a partir de s</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption data-ref="cap2">Folgas <small>capacidade residual</small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="w4-status"><div class="big-stats"><div><span>Fluxo</span><strong data-ref="flow">0</strong></div><div><span>Caminho atual</span><strong data-ref="path">—</strong></div></div>
    <p class="info" data-ref="msg" aria-live="polite"></p></div>
    <ol class="log" data-ref="log"></ol>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  let flow = DIAMOND.edges.map(() => 0);
  let cur = [];
  let history = [];
  let si = 0;
  const v1 = createGraphView(r.g1, { label: 'Rede: clique nos vértices', onNodeClick: (id) => clickNode(id) });
  const v2 = createGraphView(r.g2, { label: 'Grafo residual' });

  const arcBetween = (u, v, f) => {
    const cand = G.adj[u].map((a) => G.arcs[a]).filter((a) => a.to === v && residualCap(DIAMOND, f, a) > 0 && (!a.reverse || r.rev.checked));
    return cand.find((a) => !a.reverse) || cand[0] || null;
  };
  const hasPath = (allowRev) => {
    const seen = new Set(['s']);
    const st = ['s'];
    while (st.length) {
      const u = st.pop();
      if (u === 't') return true;
      for (const a of G.adj[u].map((x) => G.arcs[x])) {
        if (residualCap(DIAMOND, flow, a) > 0 && (allowRev || !a.reverse) && !seen.has(a.to)) { seen.add(a.to); st.push(a.to); }
      }
    }
    return false;
  };
  function status() {
    const total = flowValue(DIAMOND, flow);
    if (!hasPath(true)) return `Fim: fluxo máximo ${total}. As duas arestas que saem de s estão cheias: formam uma barreira (um corte) entre s e t.`;
    if (!hasPath(false)) return r.rev.checked
      ? 'Na rede não há mais caminho com folga, mas no residual há: use a volta b→a (s → b → a → t).'
      : `Travou em ${total}: as arestas em vermelho estão cheias e não existe caminho com folga na rede. Mas o máximo é 5… Ligue “usar arestas de volta”.`;
    return cur.length ? `Caminho em construção: ${cur.join(' → ')}. Continue até t.` : 'Clique em s e depois nos vértices do caminho até t (ou use o roteiro).';
  }
  function draw(msg) {
    const pe = new Map();
    const pa = [];
    for (let i = 0; i + 1 < cur.length; i++) {
      const a = arcBetween(cur[i], cur[i + 1], flow);
      if (a) { pe.set(a.edge, a.reverse ? 'rev' : 'fwd'); pa.push(a.id); }
    }
    v1.render(networkModel(DIAMOND, flow, { showCost: false, pathEdges: pe, nodeCls: cur.length ? { [cur.at(-1)]: ['is-selected'] } : {} }));
    v2.render(residualModel(DIAMOND, flow, { showCost: false, hideReverse: !r.rev.checked, pathArcs: pa }));
    r.cap2.innerHTML = r.rev.checked ? 'Grafo residual <small>idas e <span class="key-rev">voltas</span></small>' : 'Folgas na rede <small>só idas: quanto ainda cabe</small>';
    r.flow.textContent = flowValue(DIAMOND, flow);
    r.path.textContent = cur.length ? cur.join('→') : '—';
    r.msg.textContent = msg || status();
    r.log.innerHTML = history.map((x) => `<li>${x.label}</li>`).join('');
    r.undo.disabled = !history.length;
    r.script.disabled = si >= SCRIPT.length;
  }
  function send(nodes) {
    const path = [];
    for (let i = 0; i + 1 < nodes.length; i++) {
      const a = arcBetween(nodes[i], nodes[i + 1], flow);
      if (!a) return false;
      path.push(a.id);
    }
    const b = Math.min(...path.map((a) => residualCap(DIAMOND, flow, G.arcs[a])));
    const usedRev = path.some((a) => G.arcs[a].reverse);
    history.push({ flow, label: `${nodes.join(' → ')}: gargalo ${b} → fluxo ${flowValue(DIAMOND, flow) + b}${usedRev ? ' (usou a volta: reorganizou o fluxo)' : ''}`, si });
    flow = applyPath(DIAMOND, flow, G, path, b);
    cur = [];
    draw();
    return true;
  }
  function clickNode(id) {
    if (!cur.length) {
      if (id !== 's') { draw('O caminho começa na fonte s.'); return; }
      cur = ['s']; draw(); return;
    }
    if (cur.includes(id)) { cur = cur.slice(0, cur.indexOf(id) + 1); draw(); return; }
    const a = arcBetween(cur.at(-1), id, flow);
    if (!a) {
      const blockedRev = !r.rev.checked && G.adj[cur.at(-1)].some((x) => G.arcs[x].to === id && G.arcs[x].reverse && residualCap(DIAMOND, flow, G.arcs[x]) > 0);
      draw(blockedRev ? `De ${cur.at(-1)} para ${id} só existe a volta. Ligue “usar arestas de volta”.` : `Não há folga de ${cur.at(-1)} para ${id}.`);
      return;
    }
    cur.push(id);
    if (id === 't') send(cur); else draw();
  }
  function nextScript() {
    if (si >= SCRIPT.length) return false;
    if (SCRIPT[si].includes('b') && SCRIPT[si].indexOf('b') < SCRIPT[si].indexOf('a') && !r.rev.checked) {
      if (!hasPath(false)) { r.rev.checked = true; draw('Ligamos as voltas: agora aparece s → b → a → t no residual.'); return true; }
    }
    cur = [];
    send(SCRIPT[si]);
    si++;
    draw();
    return true;
  }
  r.script.addEventListener('click', nextScript);
  r.undo.addEventListener('click', () => { const x = history.pop(); if (x) { flow = x.flow; si = x.si; cur = []; } draw(); });
  r.reset.addEventListener('click', () => { flow = flow.map(() => 0); history = []; cur = []; si = 0; r.rev.checked = false; draw(); });
  r.rev.addEventListener('change', () => { cur = []; draw(); });
  registerStepper(el, {
    next: nextScript,
    prev: () => {
      if (r.rev.checked && si === 3) { r.rev.checked = false; draw(); return true; }
      const x = history.pop(); if (!x) return false; flow = x.flow; si = x.si; cur = []; draw(); return true;
    },
  });
  draw();
}

// ---------- W5: pior caso × BFS ----------
export function w5Race(el) {
  const root = h(`<div class="w w5">
    <div class="w-toolbar">
      <label>Capacidade das arestas grandes <select data-ref="cap"><option>10</option><option>100</option><option selected>1000</option></select></label>
      <button type="button" class="btn primary" data-ref="step">Próxima iteração ▶</button>
      <button type="button" class="btn" data-ref="all">Rodar até o fim</button>
      <button type="button" class="btn" data-ref="reset">⟲ Reiniciar</button>
    </div>
    <div class="w-grid">
      <figure class="panel"><figcaption>Busca azarada <small>escolhe o caminho mais longo</small></figcaption><div data-ref="g1"></div><div class="counter"><span>iterações</span><strong data-ref="n1">0</strong><span>fluxo</span><strong data-ref="f1">0</strong></div></figure>
      <figure class="panel"><figcaption>Edmonds-Karp <small>BFS: o caminho com menos arestas</small></figcaption><div data-ref="g2"></div><div class="counter"><span>iterações</span><strong data-ref="n2">0</strong><span>fluxo</span><strong data-ref="f2">0</strong></div></figure>
    </div>
    <p class="info" data-ref="msg" aria-live="polite"></p>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const v1 = createGraphView(r.g1, { label: 'Busca azarada' });
  const v2 = createGraphView(r.g2, { label: 'Edmonds-Karp' });
  let net, A, B, k = 0, anim = null;
  const setup = () => {
    cancelAnimationFrame(anim); anim = null;
    net = worstCase(Number(r.cap.value));
    A = run(net, 'longest', { maxIterations: 2500 });
    B = run(net, 'bfs');
    k = 0;
    draw();
  };
  const stateAt = (res, kk) => {
    const n = Math.min(kk, res.iterations.length);
    const st = n === 0 ? res.steps[0] : res.steps.find((s) => s.kind === 'augment' && s.iteration === n);
    const it = res.iterations[n - 1];
    const pe = new Map();
    if (it && kk <= res.iterations.length) for (const a of it.path) { const arc = res.G.arcs[a]; pe.set(arc.edge, arc.reverse ? 'rev' : 'fwd'); }
    return { n, st, pe, it };
  };
  const draw = () => {
    const a = stateAt(A, k), b = stateAt(B, k);
    v1.render(networkModel(net, a.st.flow, { showCost: false, pathEdges: a.pe }));
    v2.render(networkModel(net, b.st.flow, { showCost: false, pathEdges: b.pe }));
    r.n1.textContent = a.n; r.f1.textContent = a.st.totalFlow;
    r.n2.textContent = b.n; r.f2.textContent = b.st.totalFlow;
    const C = Number(r.cap.value);
    if (k === 0) r.msg.textContent = `Fluxo máximo: ${2 * C}. Dá para chegar lá em 2 iterações: ${C} por cima e ${C} por baixo.`;
    else if (k <= 2) r.msg.textContent = `Azarada: ${a.it ? a.it.pathNodes.join(' → ') : ''} (gargalo 1${a.it && a.it.usedReverse ? ', usando a volta y→x para desfazer' : ''}). BFS: ${b.it ? `${b.it.pathNodes.join(' → ')} (gargalo ${b.it.bottleneck})` : 'já terminou'}.`;
    else if (k < A.iterations.length) r.msg.textContent = `A busca azarada continua alternando os dois caminhos pelo meio, 1 unidade por vez…`;
    else r.msg.textContent = `Mesmo resultado (${2 * C}), mas ${A.iterations.length} iterações contra 2. Com capacidade de um bilhão, seriam dois bilhões de iterações.`;
  };
  const runAll = () => {
    cancelAnimationFrame(anim);
    const total = A.iterations.length;
    const per = Math.max(1, Math.ceil(total / 150));
    const tick = () => {
      k = Math.min(total, k + per);
      draw();
      if (k < total) anim = requestAnimationFrame(tick); else anim = null;
    };
    anim = requestAnimationFrame(tick);
  };
  r.step.addEventListener('click', () => { if (k < A.iterations.length) { k++; draw(); } });
  r.all.addEventListener('click', runAll);
  r.reset.addEventListener('click', setup);
  r.cap.addEventListener('change', setup);
  registerStepper(el, {
    next: () => { if (k >= A.iterations.length) return false; if (k < 2) { k++; draw(); } else runAll(); return true; },
    prev: () => { if (k === 0) return false; cancelAnimationFrame(anim); k = k > 2 ? 2 : k - 1; draw(); return true; },
  });
  setup();
}

// ---------- W7: Dijkstra × Bellman-Ford ----------
export function w7Dijkstra(el) {
  const D = dijkstraSteps(DIJKSTRA_TRAP, 's').steps;
  const B = bellmanFordSteps(DIJKSTRA_TRAP, 's').steps;
  const max = Math.max(D.length, B.length) - 1;
  const root = h(`<div class="w w7">
    <div class="w-toolbar">
      <button type="button" class="btn icon" data-ref="prev" aria-label="Passo anterior">◀</button>
      <button type="button" class="btn primary" data-ref="next">Próximo passo ▶</button>
      <button type="button" class="btn" data-ref="reset">⟲ Reiniciar</button>
      <span class="sim-progress" data-ref="prog"></span>
    </div>
    <div class="w-grid">
      <figure class="panel"><figcaption>Dijkstra <small>fixa um vértice por vez e não volta atrás</small></figcaption><div data-ref="g1"></div><p class="info" data-ref="t1"></p></figure>
      <figure class="panel"><figcaption>Bellman-Ford <small>rodadas testando todas as arestas</small></figcaption><div data-ref="g2"></div><p class="info" data-ref="t2"></p></figure>
    </div>
    <p class="verdict" data-ref="verdict" aria-live="polite"></p>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const v1 = createGraphView(r.g1, { label: 'Dijkstra no grafo com aresta negativa' });
  const v2 = createGraphView(r.g2, { label: 'Bellman-Ford no grafo com aresta negativa' });
  let i = 0;
  const badges = (dist) => Object.fromEntries(Object.entries(dist).map(([k, d]) => [k, fmtDist(d)]));
  const draw = () => {
    const d = D[Math.min(i, D.length - 1)];
    const b = B[Math.min(i, B.length - 1)];
    const nodeCls = Object.fromEntries((d.fixed || []).map((id) => [id, ['is-fixed']]));
    const edgeCls = {};
    (d.ignored || []).forEach((e) => { edgeCls[DIJKSTRA_TRAP.edges.indexOf(e)] = ['is-bad']; });
    (d.relaxed || []).forEach((e) => { edgeCls[DIJKSTRA_TRAP.edges.indexOf(e)] = ['is-path']; });
    v1.render(weightedModel(DIJKSTRA_TRAP, { badges: badges(d.dist), nodeCls, edgeCls }));
    const ec2 = {};
    (b.relaxed || []).forEach((e) => { ec2[DIJKSTRA_TRAP.edges.indexOf(e)] = ['is-path']; });
    v2.render(weightedModel(DIJKSTRA_TRAP, { badges: badges(b.dist), edgeCls: ec2 }));
    r.t1.textContent = i >= D.length ? 'Dijkstra já terminou.' : d.text;
    r.t2.textContent = i >= B.length ? 'Bellman-Ford já terminou.' : b.text;
    r.prog.textContent = `passo ${i} de ${max}`;
    r.verdict.innerHTML = i >= max
      ? `Dijkstra diz que t está a <b>${D.at(-1).dist.t}</b>; o certo é <b>${B.at(-1).dist.t}</b> (s → b → a → t = 5 − 4 + 1). Ele fixou <b>a</b> com 2 antes de ver a aresta negativa b→a.`
      : '';
    r.prev.disabled = i === 0;
    r.next.disabled = i >= max;
  };
  r.next.addEventListener('click', () => { if (i < max) { i++; draw(); } });
  r.prev.addEventListener('click', () => { if (i > 0) { i--; draw(); } });
  r.reset.addEventListener('click', () => { i = 0; draw(); });
  registerStepper(el, {
    next: () => { if (i >= max) return false; i++; draw(); return true; },
    prev: () => { if (i <= 0) return false; i--; draw(); return true; },
  });
  draw();
}

// ---------- W8: ciclo negativo ----------
export function w8Cycle(el) {
  const G = buildArcs(DIAMOND);
  const root = h(`<div class="w w8">
    <div class="w-toolbar">
      <button type="button" class="btn" data-ref="find">1. Mostrar o ciclo negativo</button>
      <button type="button" class="btn primary" data-ref="push">2. Empurrar 1 unidade pelo ciclo</button>
      <button type="button" class="btn" data-ref="reset">⟲ Voltar à solução A</button>
    </div>
    <div class="w-grid">
      <figure class="panel"><figcaption data-ref="cap1">Solução A <small>fluxo/capacidade [custo]</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption>Grafo residual <small>capacidade [custo]</small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="w-grid"><div class="table-wrap"><table class="mini" data-ref="table" hidden><thead><tr><th>Trecho</th><th>Tipo</th><th>Custo</th></tr></thead><tbody data-ref="rows"></tbody></table></div>
    <div class="big-stats"><div><span>Fluxo</span><strong data-ref="flow"></strong></div><div><span>Custo</span><strong data-ref="cost"></strong></div></div></div>
    <p class="info" data-ref="msg" aria-live="polite"></p>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const v1 = createGraphView(r.g1, { label: 'Solução com o fluxo atual' });
  const v2 = createGraphView(r.g2, { label: 'Grafo residual com o ciclo destacado' });
  let state = 0;
  const cycle = findNegativeCycle(DIAMOND, DIAMOND_FLOWS.solucaoA, G);
  // Ordena o ciclo para começar em a: a→b, b→t, t→a
  const start = cycle.findIndex((a) => G.arcs[a].from === 'a' && G.arcs[a].to === 'b');
  const cyc = start >= 0 ? [...cycle.slice(start), ...cycle.slice(0, start)] : cycle;
  const draw = () => {
    const f = state === 2 ? pushCycle(DIAMOND, DIAMOND_FLOWS.solucaoA, G, cyc, 1) : DIAMOND_FLOWS.solucaoA;
    const showCyc = state === 1;
    v1.render(networkModel(DIAMOND, f, { cycleEdges: new Set(showCyc ? cyc.map((a) => G.arcs[a].edge) : []) }));
    v2.render(residualModel(DIAMOND, f, { G, cycleArcs: showCyc ? cyc : [] }));
    r.cap1.innerHTML = state === 2 ? 'Depois de empurrar: solução B <small>fluxo/capacidade [custo]</small>' : 'Solução A <small>fluxo/capacidade [custo]</small>';
    r.flow.textContent = flowValue(DIAMOND, f);
    r.cost.textContent = flowCost(DIAMOND, f);
    r.table.hidden = state === 0;
    r.rows.innerHTML = cyc.map((a) => {
      const arc = G.arcs[a];
      return `<tr><td>${arc.from} → ${arc.to}</td><td>${arc.reverse ? `volta (desfaz ${DIAMOND.edges[arc.edge].from}→${DIAMOND.edges[arc.edge].to})` : 'ida'}</td><td>${arc.cost > 0 ? `+${arc.cost}` : `−${-arc.cost}`}</td></tr>`;
    }).join('') + `<tr class="total"><td>Total do ciclo</td><td></td><td>−${-cycleCost(G, cyc)}</td></tr>`;
    r.msg.textContent = [
      'A solução A entrega 5 unidades com custo 28. Será que dá para economizar sem mudar o total entregue?',
      `No residual da solução A existe um ciclo de custo −${-cycleCost(G, cyc)}: a → b → t → a. Um ciclo negativo é uma economia esquecida.`,
      'Empurrar 1 unidade pelo ciclo reorganiza o fluxo (o total continua 5) e baixa o custo de 28 para 25. Agora o residual não tem ciclo negativo: a solução é ótima.',
    ][state];
    r.push.disabled = state === 2;
    r.find.disabled = state !== 0;
  };
  r.find.addEventListener('click', () => { state = 1; draw(); });
  r.push.addEventListener('click', () => { state = 2; draw(); });
  r.reset.addEventListener('click', () => { state = 0; draw(); });
  registerStepper(el, {
    next: () => { if (state >= 2) return false; state++; draw(); return true; },
    prev: () => { if (state <= 0) return false; state--; draw(); return true; },
  });
  draw();
}

export const WIDGETS = {
  w1: w1Solutions, w2: w2Flow, pair: wResidualPair, w4: w4Manual, w5: w5Race, w7: w7Dijkstra, w8: w8Cycle,
};

export { pathNodes };
