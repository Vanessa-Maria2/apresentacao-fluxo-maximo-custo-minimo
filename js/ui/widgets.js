// Componentes interativos pequenos (W1–W8), usados nas seções da página.
import { createGraphView, networkModel, residualModel, weightedModel, fmtDist } from '../viz/graph-view.js?v=202612020120';
import { renderPseudocode } from '../viz/pseudocode-view.js?v=202612020120';
import { pseudocodeFor, run } from '../algorithms/augment.js?v=202612020120';
import { buildArcs, residualCap, applyPath, pathNodes, minCut } from '../core/residual.js?v=202612020120';
import { ICONES } from '../../data/icones.js?v=202612020120';
import { flowCost, flowValue, balance, edgeName } from '../core/network.js?v=202612020120';
import { findNegativeCycle, cycleCost, pushCycle } from '../algorithms/verify.js?v=202612020120';
import { dijkstraSteps, bellmanFordSteps } from '../algorithms/shortest-path.js?v=202612020120';
import { DIAMOND, DIAMOND_FLOWS, worstCase, DIJKSTRA_TRAP, PRESETS } from '../../data/networks.js?v=202612020120';
import { registerStepper, h, refs } from './stepper.js?v=202612020120';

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
  const root = h(`<div class="w w2">
    <figure class="panel w2-graph"><figcaption>Rede <small>fluxo/capacidade · clique num vértice ou numa aresta</small></figcaption><div data-ref="g"></div></figure>
    <p class="hint">Clique no fundo do desenho ou tecle <kbd>Esc</kbd> para limpar a seleção.</p>
    <div class="w2-card" data-ref="info" aria-live="polite"></div>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const f = DIAMOND_FLOWS.valor3;
  const scene = el.closest('.scene') || document;
  let sel = null;
  const view = createGraphView(r.g, {
    label: 'Rede com um fluxo válido de valor 3',
    onNodeClick: (id) => { sel = sel && sel.node === id ? null : { node: id }; draw(); },
    onEdgeClick: (key) => { const i = Number(key.slice(1)); sel = sel && sel.edge === i ? null : { edge: i }; draw(); },
  });
  // clique no fundo do desenho limpa a seleção
  view.svg.addEventListener('click', (ev) => { if (!ev.target.closest('.node, .edge') && sel) { sel = null; draw(); } });
  root.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && sel) { sel = null; draw(); } });

  const chips = (vals, cls) => vals.map((v) => `<span class="num ${cls}">${v}</span>`).join('<span class="op">+</span>');
  const nodeCard = (id) => {
    const ins = DIAMOND.edges.map((e, i) => (e.to === id ? f[i] : null)).filter((x) => x !== null);
    const outs = DIAMOND.edges.map((e, i) => (e.from === id ? f[i] : null)).filter((x) => x !== null);
    if (id === 's') return `<div class="card-head src"><span class="badge-node">s</span><b>Fonte</b><span class="tag">de onde o fluxo sai</span></div>
      <div class="eq"><span class="eq-label out">sai</span>${chips(outs, 'out')}<span class="op">=</span><span class="num total">${outs.reduce((a, b) => a + b, 0)}</span></div>
      <p class="card-foot">Esse é o <b>valor do fluxo</b>.</p>`;
    if (id === 't') return `<div class="card-head snk"><span class="badge-node">t</span><b>Sumidouro</b><span class="tag">onde o fluxo chega</span></div>
      <div class="eq"><span class="eq-label in">chega</span>${chips(ins, 'in')}<span class="op">=</span><span class="num total">${ins.reduce((a, b) => a + b, 0)}</span></div>
      <p class="card-foot">Chega em t exatamente o que saiu de s.</p>`;
    const { inflow, outflow } = balance(DIAMOND, f, id);
    const ok = inflow === outflow;
    return `<div class="card-head"><span class="badge-node">${id}</span><b>Conservação em ${id}</b><span class="check ${ok ? 'ok' : 'bad'}">${ok ? '✓ válido' : '✗ inválido'}</span></div>
      <div class="eq"><span class="eq-label in">entra</span>${chips(ins, 'in')}<span class="op">=</span><span class="num in strong">${inflow}</span></div>
      <div class="eq"><span class="eq-label out">sai</span>${chips(outs, 'out')}<span class="op">=</span><span class="num out strong">${outflow}</span></div>
      <p class="card-foot">${ok ? 'O que entra é igual ao que sai.' : 'O que entra é diferente do que sai.'}</p>`;
  };
  const edgeCard = (i) => {
    const e = DIAMOND.edges[i];
    const x = f[i];
    const sat = x === e.cap;
    return `<div class="card-head"><span class="badge-edge">${edgeName(e)}</span><b>Capacidade</b><span class="check ${x <= e.cap ? 'ok' : 'bad'}">${x <= e.cap ? '✓ válido' : '✗ excede'}</span></div>
      <div class="bar" role="img" aria-label="${x} de ${e.cap}">${Array.from({ length: e.cap }, (_, k) => `<span class="${k < x ? 'used' : 'free'}"></span>`).join('')}</div>
      <div class="bar-legend"><span><i class="used"></i> fluxo <b>${x}</b></span><span><i class="free"></i> folga <b>${e.cap - x}</b></span><span>capacidade <b>${e.cap}</b></span></div>
      <p class="card-foot">${sat ? 'Aresta <b class="sat-word">saturada</b>: não cabe mais nada.' : `Ainda cabe${e.cap - x > 1 ? 'm' : ''} ${e.cap - x}.`}</p>`;
  };
  const draw = () => {
    const nodeCls = {};
    const edgeCls = {};
    if (sel && sel.node) {
      nodeCls[sel.node] = ['is-selected'];
      DIAMOND.edges.forEach((e, i) => {
        if (e.to === sel.node) edgeCls[i] = ['is-in'];
        if (e.from === sel.node) edgeCls[i] = ['is-out'];
      });
    } else if (sel && sel.edge !== undefined) edgeCls[sel.edge] = ['is-selected'];
    view.render(networkModel(DIAMOND, f, { showCost: false, nodeCls, edgeCls }));
    r.info.classList.remove('enter');
    void r.info.offsetWidth; // reinicia a animação de entrada
    r.info.classList.add('enter');
    r.info.dataset.kind = !sel ? 'none' : sel.node ? 'node' : 'edge';
    r.info.innerHTML = !sel
      ? `<div class="card-head"><b>Como ler o desenho</b></div>
         <p class="label-demo"><span class="lbl">2/3</span> passam <b>2</b> unidades numa aresta que comporta <b>3</b>.</p>
         <div class="eq"><span class="eq-label out">valor do fluxo</span><span class="num out">2</span><span class="op">+</span><span class="num out">1</span><span class="op">=</span><span class="num total">3</span></div>
         <p class="card-foot">É o que sai de s.</p>`
      : sel.node ? nodeCard(sel.node) : edgeCard(sel.edge);
    // liga a resposta à regra correspondente no texto ao lado
    scene.querySelectorAll('[data-rule]').forEach((li) => li.classList.remove('active'));
    if (sel && sel.node && sel.node !== 's' && sel.node !== 't') scene.querySelector('[data-rule="cons"]')?.classList.add('active');
    if (sel && sel.edge !== undefined) scene.querySelector('[data-rule="cap"]')?.classList.add('active');
  };
  const seq = [{ node: 'a' }, { node: 'b' }, { edge: 0 }];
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
  const note = el.querySelector('.pair-note');
  // desenho estreito (380 × 136): o grafo fica grande mesmo em meia tela
  const net = { source: 'u', sink: 'v', nodes: [{ id: 'u', x: 46, y: 68 }, { id: 'v', x: 334, y: 68 }], edges: [{ id: 'e1', from: 'u', to: 'v', cap, cost: cost ?? 0 }] };
  const root = h(`<div class="w wpair">
    <div class="pair-slider">
      <label for="pr-${cap}-${f}">Fluxo em u→v</label>
      <button type="button" class="btn icon" data-ref="minus" aria-label="Diminuir fluxo">−</button>
      <input id="pr-${cap}-${f}" type="range" min="0" max="${cap}" step="1" value="${f}" data-ref="range">
      <button type="button" class="btn icon" data-ref="plus" aria-label="Aumentar fluxo">+</button>
      <output data-ref="out"></output>
    </div>
    <div class="pair-graphs">
      <figure class="panel"><figcaption>Na rede <small>fluxo/capacidade${withCost ? ' [custo]' : ''}</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption>No grafo residual <small>capacidade${withCost ? ' [custo]' : ''}</small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="pair-bottom" data-ref="bottom">
      <div class="pcard fwd" data-ref="c1"></div>
      <div class="pcard rev" data-ref="c2"></div>
    </div>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  if (note) r.bottom.appendChild(note); else r.bottom.classList.add('two');
  const v1 = createGraphView(r.g1, { width: 380, height: 136, label: 'Aresta na rede' });
  const v2 = createGraphView(r.g2, { width: 380, height: 136, label: 'Par residual da aresta' });
  const bump = (node) => { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); };
  const draw = (changed) => {
    r.range.value = f;
    r.out.textContent = `${f} / ${cap}`;
    v1.render(networkModel(net, [f], { showCost: withCost, edgeCls: f > 0 ? { 0: ['is-flowing'] } : {} }));
    v2.render(residualModel(net, [f], { showCost: withCost, flowing: true }));
    r.c1.innerHTML = `<span class="pc-tag">Ida u→v</span>
      <span class="pc-big">${cap - f}</span>
      <span class="pc-what">${cap - f === 0 ? 'não cabe mais nada (saturada)' : 'ainda cabe'}</span>
      <span class="pc-formula">c − f = ${cap} − ${f}${withCost ? ` · custo <b>+${cost}</b>` : ''}</span>`;
    r.c2.innerHTML = `<span class="pc-tag">Volta v→u</span>
      <span class="pc-big">${f}</span>
      <span class="pc-what">${f === 0 ? 'nada para desfazer (a volta some)' : 'dá para desfazer'}</span>
      <span class="pc-formula">= f${withCost ? ` · custo <b>−${cost}</b>` : ''}</span>`;
    r.c1.classList.toggle('off', cap - f === 0);
    r.c2.classList.toggle('off', f === 0);
    r.minus.disabled = f <= 0;
    r.plus.disabled = f >= cap;
    if (changed) { bump(r.c1); bump(r.c2); }
  };
  const set = (x) => { const y = Math.max(0, Math.min(cap, x)); if (y === f) return false; f = y; draw(true); return true; };
  r.range.addEventListener('input', () => set(Number(r.range.value)));
  r.minus.addEventListener('click', () => set(f - 1));
  r.plus.addEventListener('click', () => set(f + 1));
  // dentro de um bloco do Modo Estudo, não toma o passador da cena
  if (!el.closest('details')) registerStepper(el, { next: () => set(f + 1), prev: () => set(f - 1) });
  draw(false);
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
    <div class="w-toolbar w8-ctl">
      <button type="button" class="btn" data-ref="find">1. Mostrar o ciclo negativo</button>
      <button type="button" class="btn primary" data-ref="push">2. Empurrar 1 unidade pelo ciclo</button>
      <button type="button" class="btn" data-ref="reset">⟲ Voltar à solução A</button>
    </div>
    <div class="w-grid w8-graphs">
      <figure class="panel"><figcaption data-ref="cap1">Solução A <small>fluxo/capacidade [custo]</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption>Grafo residual <small>capacidade [custo]</small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="w-grid w8-bottom"><div class="table-wrap"><table class="mini" data-ref="table" hidden><thead><tr><th>Trecho</th><th>Tipo</th><th>Custo</th></tr></thead><tbody data-ref="rows"></tbody></table></div>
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

// ---------- A ideia central: revela os dois ramos com o passador ----------
export function wIdeia(el) {
  let shown = 0; // 0: só a lacuna · 1: + velocidade · 2: + custo
  const set = (n) => { shown = n; el.dataset.shown = String(n); };
  registerStepper(el, {
    next: () => { if (shown >= 2) return false; set(shown + 1); return true; },
    prev: () => { if (shown <= 0) return false; set(shown - 1); return true; },
  });
  set(0);
}


// ---------- aresta ampliada u→v (rede ou par residual), estática ----------
export function wEdge(el) {
  const cap = Number(el.dataset.cap || 3);
  const f = Number(el.dataset.flow || 2);
  const cost = el.dataset.cost !== undefined ? Number(el.dataset.cost) : null;
  const res = el.dataset.mode === 'res';
  const net = { source: 'u', sink: 'v', nodes: [{ id: 'u', x: 46, y: res ? 60 : 44 }, { id: 'v', x: 334, y: res ? 60 : 44 }], edges: [{ id: 'e1', from: 'u', to: 'v', cap, cost: cost ?? 0 }] };
  const v = createGraphView(el, { width: 380, height: res ? 120 : 88, label: res ? 'Par residual de uma aresta' : 'Uma aresta da rede' });
  if (res) v.render(residualModel(net, [f], { showCost: cost !== null }));
  else v.render(networkModel(net, [f], { showCost: cost !== null }));
}

// ---------- rede do losango → grafo residual (slides “Grafo residual” e “com custos”) ----------
export function wResNet(el) {
  const withCost = el.dataset.cost === 'yes';
  const f = DIAMOND_FLOWS.valor3;
  const G = buildArcs(DIAMOND);
  const root = h(`<div class="w resnet">
    <figure class="panel"><figcaption>Grafo residual <small>capacidade${withCost ? ' [custo]' : ''} · clique numa aresta</small></figcaption><div data-ref="g"></div></figure>
    <div class="table-wrap"><table class="mini res-table"><thead><tr><th>Aresta</th>${DIAMOND.edges.map((e, i) => `<th data-col="${i}">${edgeName(e)}</th>`).join('')}</tr></thead>
      <tbody>
        ${withCost ? '' : `<tr><th>Rede</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${f[i]}/${e.cap}</td>`).join('')}</tr>`}
        <tr><th>Ida</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${e.cap - f[i]}${withCost ? ` [${e.cost}]` : ''}</td>`).join('')}</tr>
        <tr class="rev-row"><th>Volta</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${f[i]}${withCost ? ` [−${e.cost}]` : ''}</td>`).join('')}</tr>
      </tbody></table></div>
    <p class="info" data-ref="msg" aria-live="polite"></p>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  let sel = null;    // índice da aresta da rede selecionada
  let mode = null;   // 'path' | 'neg' | null
  const view = createGraphView(r.g, {
    label: 'Grafo residual da rede de exemplo',
    onEdgeClick: (key) => { const e = G.arcs[Number(key.slice(1))].edge; sel = sel === e ? null : e; mode = null; draw(); },
  });
  view.svg.addEventListener('click', (ev) => { if (!ev.target.closest('.edge') && (sel !== null || mode)) { sel = null; mode = null; draw(); } });
  const PATH = [0, 6]; // s→a (ida), a→t (ida): um caminho aumentante
  const draw = () => {
    let pathArcs = [], cycleArcs = [];
    if (sel !== null) pathArcs = [2 * sel, 2 * sel + 1];
    if (mode === 'path') pathArcs = PATH;
    if (mode === 'neg') cycleArcs = G.arcs.filter((a) => a.reverse).map((a) => a.id);
    view.render(residualModel(DIAMOND, f, { G, showCost: withCost, pathArcs, cycleArcs, showZero: true }));
    root.querySelectorAll('[data-col]').forEach((c) => c.classList.toggle('hl', sel !== null && Number(c.dataset.col) === sel));
    if (sel !== null) {
      const e = DIAMOND.edges[sel];
      r.msg.innerHTML = `<b>${edgeName(e)}</b> leva ${f[sel]} de ${e.cap}: a <b>ida</b> ${e.from}→${e.to} vale ${e.cap - f[sel]}${withCost ? ` com custo +${e.cost}` : ' (quanto ainda cabe)'}; a <b class="key-rev">volta</b> ${e.to}→${e.from} vale ${f[sel]}${withCost ? ` com custo −${e.cost}` : ' (quanto dá para desfazer)'}.`;
    } else if (mode === 'path') {
      r.msg.innerHTML = '<b>Caminho aumentante:</b> s → a → t, todo com capacidade residual positiva. Dá para enviar mais 1 por ele (o gargalo é s→a).';
    } else if (mode === 'neg') {
      r.msg.innerHTML = 'Em verde, todas as <b>voltas</b>: <b>toda volta tem custo negativo</b>, mesmo que a rede original não tenha nenhum custo negativo.';
    } else {
      r.msg.innerHTML = withCost
        ? 'Residual com custos do fluxo de valor 3: cada ida custa <b>+p</b>; cada volta, <b>−p</b>.'
        : 'Residual do fluxo de valor 3, com os vértices nos mesmos lugares da rede. Clique numa aresta para ver o seu par.';
    }
  };
  const seq = withCost ? [{ sel: 3 }, { mode: 'neg' }] : [{ sel: 0 }, { mode: 'path' }];
  let i = -1;
  const apply = () => { const x = i >= 0 ? seq[i] : {}; sel = x.sel ?? null; mode = x.mode ?? null; draw(); };
  registerStepper(el, {
    next: () => { if (i >= seq.length - 1) return false; i++; apply(); return true; },
    prev: () => { if (i < 0) return false; i--; apply(); return true; },
  });
  draw();
}

// ---------- “O problema”: rede com fluxo 3, custos e a conta do custo total ----------
export function wNetCost(el) {
  const f = DIAMOND_FLOWS.valor3;
  const root = h(`<div class="w netcost">
    <figure class="panel"><figcaption>Rede <small>fluxo/capacidade [custo] · clique numa aresta</small></figcaption><div data-ref="g"></div></figure>
    <div class="table-wrap"><table class="mini res-table"><thead><tr><th>Aresta</th>${DIAMOND.edges.map((e, i) => `<th data-col="${i}">${edgeName(e)}</th>`).join('')}</tr></thead>
      <tbody>
        <tr><th>Fluxo</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${f[i]}</td>`).join('')}</tr>
        <tr class="cost-row"><th>Custo</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${e.cost}</td>`).join('')}</tr>
        <tr class="prod-row"><th>f × p</th>${DIAMOND.edges.map((e, i) => `<td data-col="${i}">${f[i] * e.cost}</td>`).join('')}</tr>
      </tbody></table></div>
    <div class="total-line"><span>Custo total do fluxo</span><span class="calc" data-ref="calc"></span></div>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  let sel = null;
  const view = createGraphView(r.g, {
    label: 'Rede de exemplo com fluxo de valor 3 e custos',
    onEdgeClick: (key) => { const i = Number(key.slice(1)); sel = sel === i ? null : i; draw(); },
  });
  const draw = () => {
    view.render(networkModel(DIAMOND, f, { edgeCls: sel !== null ? { [sel]: ['is-selected'] } : {} }));
    root.querySelectorAll('[data-col]').forEach((c) => c.classList.toggle('hl', sel !== null && Number(c.dataset.col) === sel));
    const parts = DIAMOND.edges.map((e, i) => f[i] * e.cost);
    r.calc.innerHTML = parts.map((x, i) => `<span class="${i === sel ? 'hl' : ''}">${x}</span>`).join(' + ') + ` = <b>${flowCost(DIAMOND, f)}</b>`;
  };
  registerStepper(el, {
    next: () => { if (sel === 3) return false; sel = 3; draw(); return true; },
    prev: () => { if (sel === null) return false; sel = null; draw(); return true; },
  });
  draw();
}

// ---------- “O método de Ford-Fulkerson”: os três critérios aparecem um por vez ----------
export function wMetodo(el) {
  let shown = 0;
  const set = (n) => { shown = n; el.dataset.shown = String(n); };
  registerStepper(el, {
    next: () => { if (shown >= 3) return false; set(shown + 1); return true; },
    prev: () => { if (shown <= 0) return false; set(shown - 1); return true; },
  });
  set(0);
}

// ---------- Edmonds-Karp na rede 1000/1: os dois caminhos de 2 arestas ----------
export function wEkGraph(el) {
  const base = worstCase(1000);
  // mesma disposição do slide: x e y alinhados no meio, s e t nas pontas
  const net = { ...base, nodes: [{ id: 's', x: 80, y: 150 }, { id: 'x', x: 300, y: 60 }, { id: 'y', x: 300, y: 240 }, { id: 't', x: 520, y: 150 }] };
  const view = createGraphView(el, { width: 600, height: 300, label: 'Edmonds-Karp na rede 1000/1: duas iterações' });
  // 0: fluxo zero · 1: s→x→t (1000) · 2: + s→y→t (1000)
  const states = [
    { flow: [0, 0, 0, 0, 0], path: [] },
    { flow: [1000, 0, 1000, 0, 0], path: [0, 2] },
    { flow: [1000, 1000, 1000, 1000, 0], path: [0, 1, 2, 3] },
  ];
  let k = 2;
  const draw = () => {
    const st = states[k];
    const model = networkModel(net, st.flow, { showCost: false, pathEdges: new Map(st.path.map((i) => [i, 'fwd'])) });
    // como no slide: rótulos fora das arestas, caminho em roxo (sem o vermelho de saturada)
    model.edges.forEach((e) => { e.cls = e.cls.filter((c) => c !== 'is-sat'); });
    model.labelsOutside = true;
    model.labelOffset = 36;
    view.render(model);
    el.dataset.step = String(k);
  };
  const inPres = () => document.body.classList.contains('modo-apresentacao');
  registerStepper(el, {
    next: () => { if (k >= 2) return false; k++; draw(); return true; },
    prev: () => { if (k <= 0) return false; k--; draw(); return true; },
  });
  // na apresentação, ao entrar no slide começa vazio e o passador mostra as duas iterações;
  // no Modo Estudo, mostra o resultado final
  const scene = el.closest('.scene');
  if (scene) new MutationObserver(() => {
    const want = inPres() && scene.classList.contains('current') ? null : 2;
    if (want === 2 && k !== 2 && !inPres()) { k = 2; draw(); }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (scene) new MutationObserver((muts) => {
    for (const m of muts) {
      const was = (m.oldValue || '').includes('current');
      if (inPres() && scene.classList.contains('current') && !was) { k = 0; draw(); }
    }
  }).observe(scene, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  if (inPres()) k = 0;
  draw();
}

// ---------- “Um novo critério: pedágio”: soluções A e B lado a lado, como no slide ----------
export function wPedagio(el) {
  const sols = [
    { name: 'Solução A', f: DIAMOND_FLOWS.solucaoA },
    { name: 'Solução B', f: DIAMOND_FLOWS.solucaoB },
  ];
  const diff = DIAMOND.edges.map((_, i) => i).filter((i) => DIAMOND_FLOWS.solucaoA[i] !== DIAMOND_FLOWS.solucaoB[i]);
  const root = h(`<div class="w pedagio">${sols.map((x, i) => `
    <figure class="panel ped-sol ${i ? 'b' : 'a'}"><figcaption>${x.name} <small>fluxo/capacidade [custo]</small></figcaption>
      <div data-ref="g${i}"></div>
      <div class="ped-stats"><span>Fluxo</span><b>${flowValue(DIAMOND, x.f)}</b><span>Custo</span><b class="cost">${flowCost(DIAMOND, x.f)}</b></div>
    </figure>`).join('')}</div>`);
  el.appendChild(root);
  const r = refs(root);
  const views = sols.map((x, i) => createGraphView(r[`g${i}`], { label: `${x.name}: fluxo 5, custo ${flowCost(DIAMOND, x.f)}` }));
  let showDiff = false;
  const draw = () => {
    sols.forEach((x, i) => {
      const edgeCls = showDiff ? Object.fromEntries(diff.map((d) => [d, ['is-diff']])) : {};
      views[i].render(networkModel(DIAMOND, x.f, { edgeCls }));
    });
    root.classList.toggle('show-diff', showDiff);
  };
  registerStepper(el, {
    next: () => { if (showDiff) return false; showDiff = true; draw(); return true; },
    prev: () => { if (!showDiff) return false; showDiff = false; draw(); return true; },
  });
  draw();
}

// ---------- Execução de Ford-Fulkerson passo a passo (busca e aumento), rede e residual juntos ----------
// data-inicio="0": iterações 1 a 3 · data-inicio="4": a volta destrava (iteração 4 e fim)
export function wFF(el) {
  const G = buildArcs(DIAMOND);
  const ROTEIRO = [['s', 'a', 'b', 't'], ['s', 'a', 't'], ['s', 'b', 't'], ['s', 'b', 'a', 't']];
  const its = [];
  let fl = DIAMOND.edges.map(() => 0);
  for (const nodes of ROTEIRO) {
    const path = nodes.slice(1).map((v, i) => {
      const u = nodes[i];
      const cand = G.adj[u].map((a) => G.arcs[a]).filter((a) => a.to === v && residualCap(DIAMOND, fl, a) > 0);
      return (cand.find((a) => !a.reverse) || cand[0]).id;
    });
    const caps = path.map((a) => residualCap(DIAMOND, fl, G.arcs[a]));
    const b = Math.min(...caps);
    const after = applyPath(DIAMOND, fl, G, path, b);
    its.push({ nodes, path, caps, b, before: fl, after, value: flowValue(DIAMOND, after), usedRev: path.some((a) => G.arcs[a].reverse) });
    fl = after;
  }
  const fromFour = el.dataset.inicio === '4';
  // cada passo: { flow, it (índice), fase: 'busca' | 'aumento', etapa, msg, rows: função(j) → 0 oculta, 1 busca, 2 completa }
  const steps = fromFour ? [
    { flow: its[3].before, etapa: 'Depois da iteração 3', noSat: true, rows: (j) => (j < 3 ? 2 : 0),
      msg: 'Fluxo 4 depois das três primeiras iterações.' },
    { flow: its[3].before, etapa: 'Sem voltas: trava em 4', cls: 'bad', rows: (j) => (j < 3 ? 2 : 0),
      msg: '<span class="sat-word">Procurando só na rede original, não há mais caminho com folga: trava em 4.</span> Mas o máximo é 5.' },
    { flow: its[3].before, it: 3, fase: 'busca', etapa: 'Iteração 4 · busca', rows: (j) => (j < 3 ? 2 : 1),
      msg: 'O caminho usa a <b class="key-rev">volta de b para a</b>: o fluxo de a para b vai diminuir.' },
    { flow: its[3].after, it: 3, fase: 'aumento', etapa: 'Iteração 4 · aumento', rows: () => 2,
      msg: 'A aresta de a para b caiu de 2 para 1: o fluxo foi <b>reorganizado</b>. Fluxo 5.' },
    { flow: its[3].after, etapa: 'Fim', cls: 'good', fim: true, noSat: true, rows: () => 2,
      msg: '<b class="good-word">Fim: no residual, s não alcança t.</b> As duas arestas que saem de s formam uma barreira.' },
  ] : [
    { flow: its[0].before, etapa: 'Início', rows: () => 0,
      msg: 'Fluxo zero: no residual, as idas têm a capacidade toda e as voltas têm 0 (tracejadas).' },
    ...[0, 1, 2].flatMap((i) => [
      { flow: its[i].before, it: i, fase: 'busca', etapa: `Iteração ${i + 1} · busca`, rows: (j) => (j < i ? 2 : j === i ? 1 : 0),
        msg: 'Busca: um caminho de s até t no residual. O gargalo é a menor capacidade residual dele.' },
      { flow: its[i].after, it: i, fase: 'aumento', etapa: `Iteração ${i + 1} · aumento`, rows: (j) => (j <= i ? 2 : 0),
        msg: i < 2 ? 'Aumento: cada ida do caminho perde o gargalo e a volta correspondente ganha o gargalo.' : 'Fluxo 4. Até aqui, nenhuma volta foi usada.' },
    ]),
  ];
  const nRows = fromFour ? 4 : 3;
  const root = h(`<div class="w ff">
    <div class="w-toolbar ff-ctl">
      <button type="button" class="btn icon" data-ref="prev" aria-label="Passo anterior">◀</button>
      <button type="button" class="btn primary" data-ref="next">Próximo passo ▶</button>
      <button type="button" class="btn" data-ref="reset">⟲ Reiniciar</button>
      <span class="sim-progress" data-ref="prog"></span>
    </div>
    <div class="ff-graphs">
      <figure class="panel"><figcaption>Rede <small>fluxo/capacidade</small></figcaption><div data-ref="g1"></div></figure>
      <figure class="panel"><figcaption>Grafo residual <small>capacidade · <span class="key-rev">volta</span></small></figcaption><div data-ref="g2"></div></figure>
    </div>
    <div class="table-wrap"><table class="ff-table"><thead><tr><th>Iteração</th><th>Caminho no residual</th><th>Capacidades residuais</th><th>Gargalo</th><th>Fluxo</th></tr></thead><tbody data-ref="rows"></tbody></table></div>
    <p class="ff-msg" data-ref="msg" aria-live="polite"></p>
  </div>`);
  el.appendChild(root);
  const r = refs(root);
  const v1 = createGraphView(r.g1, { label: 'Rede com o fluxo atual' });
  const v2 = createGraphView(r.g2, { label: 'Grafo residual do fluxo atual' });
  const scene = el.closest('.scene');
  const tag = scene?.querySelector('.etapa');
  let k = 0;
  const draw = () => {
    const st = steps[k];
    const it = st.it !== undefined ? its[st.it] : null;
    const pe = new Map();
    if (it) for (const a of it.path) pe.set(G.arcs[a].edge, G.arcs[a].reverse ? 'rev' : 'fwd');
    const cut = st.fim ? minCut(DIAMOND, st.flow, G) : null;
    const nm = networkModel(DIAMOND, st.flow, { showCost: false, pathEdges: pe, cutEdges: cut ? cut.edges : [] });
    if (st.noSat) nm.edges.forEach((e) => { e.cls = e.cls.filter((c) => c !== 'is-sat'); });
    if (cut) nm.edges.forEach((e, i) => { if (cut.edges.includes(i)) e.cls = e.cls.filter((c) => c !== 'is-sat'); });
    v1.render(nm);
    const rm = residualModel(DIAMOND, st.flow, { G, showCost: false, showZero: true, pathArcs: it && st.fase === 'busca' ? it.path : [] });
    if (cut) rm.nodes.forEach((n) => { if (cut.S.includes(n.id)) n.cls.push('in-reach'); });
    v2.render(rm);
    r.rows.innerHTML = Array.from({ length: nRows }, (_, j) => {
      const v = st.rows(j);
      const x = its[j];
      if (!v) return '<tr class="vazia"><td colspan="5">&nbsp;</td></tr>';
      const caminho = x.nodes.join(' → ') + (x.usedRev ? ' <span class="tag-rev">volta</span>' : '');
      return `<tr class="${v === 1 ? 'atual' : ''}${x.usedRev ? ' used-rev' : ''}"><td>${j + 1}</td><td class="mono">${caminho}</td><td class="mono">${x.caps.join(', ')}</td><td class="mono"><b>${x.b}</b></td><td class="mono"><b>${v === 2 ? x.value : ''}</b></td></tr>`;
    }).join('');
    r.msg.innerHTML = st.msg;
    r.prog.textContent = `passo ${k} de ${steps.length - 1}`;
    r.prev.disabled = k === 0;
    r.next.disabled = k === steps.length - 1;
    if (tag) { tag.textContent = st.etapa; tag.dataset.cls = st.cls || ''; }
  };
  const go = (n) => { const m = Math.max(0, Math.min(steps.length - 1, n)); if (m === k) return false; k = m; draw(); return true; };
  r.next.addEventListener('click', () => go(k + 1));
  r.prev.addEventListener('click', () => go(k - 1));
  r.reset.addEventListener('click', () => go(0));
  registerStepper(el, {
    next: () => go(k + 1),
    prev: () => go(k - 1),
    enter: (dir) => { k = dir < 0 ? steps.length - 1 : 0; draw(); },
  });
  draw();
}

// ---------- “Estradas com pedágio”: a rede da transportadora, com ícones ----------
export function wEstradas(el) {
  const view = createGraphView(el, { label: 'A rede como estradas: capacidade em caminhões por dia e pedágio por caminhão' });
  view.render(networkModel(DIAMOND, null, { showFlow: false }));
  const put = (name, x, y, size, cls) => {
    const doc = new DOMParser().parseFromString(ICONES[name].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml');
    const svg = document.importNode(doc.documentElement, true);
    svg.setAttribute('x', x); svg.setAttribute('y', y); svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('class', `ico ${cls}`);
    view.svg.appendChild(svg);
  };
  const s = DIAMOND.nodes.find((n) => n.id === 's');
  const t = DIAMOND.nodes.find((n) => n.id === 't');
  put('deposito', s.x - 26, s.y - 84, 52, 'ico-deposito');
  put('cidade', t.x - 26, t.y - 84, 52, 'ico-cidade');
}

// Ícones em HTML: <span data-icone="caminhao"></span>
export function fillIcons(root = document) {
  root.querySelectorAll('[data-icone]').forEach((n) => { n.innerHTML = ICONES[n.dataset.icone] || ''; });
}

// ---------- “Aplicações”: na apresentação, um exemplo por vez com o grafo grande ----------
export function wAplicacoes(el) {
  const cards = [...el.querySelectorAll('.app-card')];
  let k = 0;
  const set = (n) => {
    const m = Math.max(0, Math.min(cards.length - 1, n));
    if (m === k && cards[k].classList.contains('ativo')) return false;
    k = m;
    cards.forEach((c, i) => c.classList.toggle('ativo', i === k));
    return true;
  };
  cards.forEach((c, i) => c.addEventListener('click', (ev) => { if (!ev.target.closest('button')) set(i); }));
  registerStepper(el, { next: () => set(k + 1), prev: () => set(k - 1), enter: (dir) => { k = -1; set(dir < 0 ? cards.length - 1 : 0); } });
  set(0);
}

export const WIDGETS = {
  aplicacoes: wAplicacoes,
  ff: wFF,
  estradas: wEstradas,
  pedagio: wPedagio,
  ekgraph: wEkGraph,
  edge: wEdge,
  resnet: wResNet,
  netcost: wNetCost,
  metodo: wMetodo,
  ideia: wIdeia,
  w1: w1Solutions, w2: w2Flow, pair: wResidualPair, w4: w4Manual, w5: w5Race, w7: w7Dijkstra, w8: w8Cycle,
};

export { pathNodes };
