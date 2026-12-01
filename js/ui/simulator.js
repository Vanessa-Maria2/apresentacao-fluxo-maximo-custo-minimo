// Simulador completo: executa os algoritmos de verdade sobre a rede atual
// e permite percorrer o rastro passo a passo, comparar e editar a rede.
import { run, pseudocodeFor } from '../algorithms/augment.js?v=202612012341';
import { STRATEGIES } from '../algorithms/search.js?v=202612012341';
import { createGraphView, networkModel, residualModel, fmtDist } from '../viz/graph-view.js?v=202612012341';
import { renderPseudocode } from '../viz/pseudocode-view.js?v=202612012341';
import { Player } from './player.js?v=202612012341';
import { registerStepper, h, refs } from './stepper.js?v=202612012341';
import { cloneNetwork, validateNetwork, edgeName } from '../core/network.js?v=202612012341';
import { PRESETS } from '../../data/networks.js?v=202612012341';

const ALGOS = ['ssp', 'bfs', 'dfs', 'dijkstra', 'longest'];
const PRESET_LABELS = {
  diamond: 'Básico · Losango (rede da apresentação)',
  single: 'Básico · Caminho único',
  worst: 'Intermediário · Pior caso 1000/1',
  assignment: 'Intermediário · Atribuição 3 × 3',
  transport: 'Avançado · Transporte 2 fábricas × 3 lojas',
  random: 'Avançado · Rede aleatória',
};

export function encodeNetwork(net) {
  const slim = { s: net.source, t: net.sink, n: net.nodes.map((n) => [n.id, n.x, n.y]), e: net.edges.map((e) => [e.from, e.to, e.cap, e.cost]) };
  return btoa(unescape(encodeURIComponent(JSON.stringify(slim)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeNetwork(str) {
  const json = decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/'))));
  const o = JSON.parse(json);
  return {
    name: 'Rede compartilhada', source: o.s, sink: o.t,
    nodes: o.n.map(([id, x, y]) => ({ id, x, y })),
    edges: o.e.map(([from, to, cap, cost], i) => ({ id: `e${i + 1}`, from, to, cap, cost })),
  };
}

const TEMPLATE = `
<div class="sim">
  <div class="sim-toolbar">
    <label>Algoritmo <select data-ref="algo"></select></label>
    <label class="study">Exemplo <select data-ref="preset"><option value="">— escolher —</option></select></label>
    <label class="study check"><input type="checkbox" data-ref="detailed"> mostrar rodadas do Bellman-Ford</label>
    <span class="spacer"></span>
    <button type="button" class="btn study" data-ref="editBtn">Editar rede</button>
    <button type="button" class="btn" data-ref="compareBtn">Comparar os algoritmos</button>
  </div>
  <p class="sim-net-name" data-ref="netName"></p>
  <div class="sim-error" data-ref="error" hidden></div>
  <div class="sim-board">
    <div class="sim-graphs">
      <figure class="panel"><figcaption>Rede <small>fluxo/capacidade [custo]</small></figcaption><div data-ref="net"></div></figure>
      <figure class="panel"><figcaption>Grafo residual <small>capacidade [custo] · <span class="key-rev">volta</span></small></figcaption><div data-ref="res"></div></figure>
    </div>
    <div class="sim-side">
      <div data-ref="pseudo" class="panel"></div>
      <dl class="sim-stats" data-ref="stats"></dl>
      <p class="sim-text" data-ref="text" aria-live="polite"></p>
    </div>
  </div>
  <div class="sim-controls" role="group" aria-label="Controles da execução">
    <button type="button" class="btn icon" data-ref="first" title="Início (Home)" aria-label="Início">⏮</button>
    <button type="button" class="btn icon" data-ref="prev" title="Passo anterior" aria-label="Passo anterior">◀</button>
    <button type="button" class="btn primary" data-ref="next" title="Próximo passo">Próximo passo ▶</button>
    <button type="button" class="btn icon" data-ref="last" title="Fim (End)" aria-label="Fim">⏭</button>
    <button type="button" class="btn" data-ref="play">⏵ Reproduzir</button>
    <label>Velocidade <select data-ref="speed"><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
    <label>Avançar por <select data-ref="gran"><option value="step">passo</option><option value="iter">iteração</option></select></label>
    <button type="button" class="btn" data-ref="reset" title="Reiniciar">⟲ Reiniciar</button>
    <span class="sim-progress" data-ref="progress"></span>
  </div>
  <div class="table-wrap"><table class="sim-summary">
    <caption>Resumo das iterações</caption>
    <thead><tr><th>Iteração</th><th>Caminho</th><th>Custo por unidade</th><th>Gargalo</th><th>Fluxo total</th><th>Custo acumulado</th></tr></thead>
    <tbody data-ref="summary"></tbody>
  </table></div>
  <div class="sim-editor panel" data-ref="editor" hidden></div>
  <div class="sim-compare panel" data-ref="compare" hidden></div>
</div>`;

export function createSimulator(container, { network, algorithm = 'ssp', compact = false } = {}) {
  const root = h(TEMPLATE);
  // conteúdo extra da cena (ex.: conclusões mostradas no fim da execução) vai para o lado do texto
  const extra = container.querySelector(':scope > .sim-fim');
  container.appendChild(root);
  const r = refs(root);
  if (extra) r.text.after(extra);
  let net = cloneNetwork(network);
  let algo = algorithm;
  let result = null;

  for (const k of ALGOS) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = STRATEGIES[k].label;
    if (k === 'dijkstra' || k === 'longest') o.className = 'study';
    r.algo.appendChild(o);
  }
  r.algo.value = algo;
  for (const [k, label] of Object.entries(PRESET_LABELS)) {
    const o = document.createElement('option');
    o.value = k; o.textContent = label;
    r.preset.appendChild(o);
  }

  const netView = createGraphView(r.net, { label: 'Rede com fluxo, capacidade e custo de cada aresta' });
  const resView = createGraphView(r.res, { label: 'Grafo residual' });
  const player = new Player(renderStep);

  function compute() {
    const big = net.edges.some((e) => e.cap > 50);
    result = run(net, algo, { detailed: r.detailed.checked, maxIterations: algo === 'longest' || big ? 2500 : 5000 });
    r.error.hidden = !result.error;
    r.error.textContent = result.error || '';
    r.netName.textContent = `${net.name || 'Rede editada'} — ${STRATEGIES[algo].label}`;
    player.load(result.steps);
  }

  function pathEdgesOf(step) {
    const m = new Map();
    if (step.path && ['choose', 'bottleneck', 'augment'].includes(step.kind)) {
      for (const a of step.path) {
        const arc = result.G.arcs[a];
        m.set(arc.edge, arc.reverse ? 'rev' : 'fwd');
      }
    }
    return m;
  }

  function renderStep(step, index, total) {
    if (!step) return;
    const showDist = step.dist && ['search', 'choose', 'bf-round', 'bottleneck'].includes(step.kind);
    const badges = {};
    if (showDist) for (const [v, d] of Object.entries(step.dist)) badges[v] = fmtDist(d);
    const cut = step.kind === 'done' ? step.cut : null;
    netView.render(networkModel(net, step.flow, {
      pathEdges: pathEdgesOf(step), cutEdges: cut ? cut.edges : [], cutSet: cut ? cut.S : null,
    }));
    const showPath = ['choose', 'bottleneck'].includes(step.kind);
    resView.render(residualModel(net, step.flow, {
      G: result.G, badges,
      pathArcs: showPath ? step.path : [],
      bottleneckArcs: step.kind === 'bottleneck' ? step.bottleneckArcs : [],
      cutSet: cut ? cut.S : null,
      showZero: net.edges.length <= 6, // redes pequenas: as arestas de capacidade 0 aparecem esmaecidas
    }));
    renderPseudocode(r.pseudo, pseudocodeFor(algo), step.line);
    const it = result.iterations;
    const k = step.kind === 'init' ? '—' : (['augment', 'done'].includes(step.kind) ? step.iteration : step.iteration + 1);
    const stats = [
      ['Iteração', step.kind === 'done' ? `${step.iteration} (fim)` : k],
      ['Caminho', step.pathNodes ? step.pathNodes.join(' → ') : '—'],
      ['Custo por unidade', step.unitCost ?? '—'],
      ['Gargalo', step.bottleneck ?? '—'],
      ['Fluxo total', step.totalFlow],
      ['Custo acumulado', step.totalCost],
    ];
    r.stats.innerHTML = stats.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    r.text.textContent = step.text;
    const done = it.slice(0, step.iteration).map((x) => `<tr${x.usedReverse ? ' class="used-rev"' : ''}><td>${x.k}</td><td>${x.pathNodes.join(' → ')}${x.usedReverse ? ' <span class="tag-rev">volta</span>' : ''}</td><td>${x.unitCost}</td><td>${x.bottleneck}</td><td>${x.totalFlow}</td><td>${x.totalCost}</td></tr>`);
    // iteração em andamento: a linha aparece e vai sendo preenchida (caminho, custo, gargalo)
    if (['search', 'bf-round', 'choose', 'bottleneck'].includes(step.kind)) {
      const rev = step.path && step.path.some((a) => result.G.arcs[a].reverse);
      done.push(`<tr class="atual"><td>${step.iteration + 1}</td><td>${step.pathNodes ? step.pathNodes.join(' → ') + (rev ? ' <span class="tag-rev">volta</span>' : '') : '<span class="muted">buscando…</span>'}</td><td>${step.unitCost ?? ''}</td><td>${step.kind === 'bottleneck' ? step.bottleneck : ''}</td><td></td><td></td></tr>`);
    }
    r.summary.innerHTML = done.join('') || '<tr><td colspan="6" class="muted">Nenhuma iteração ainda.</td></tr>';
    container.dataset.passo = `${index + 1}/${total}`;
    root.dataset.kind = step.kind;
    r.progress.textContent = `passo ${index + 1} de ${total}`;
    r.prev.disabled = index === 0;
    r.first.disabled = index === 0;
    r.next.disabled = index === total - 1;
    r.last.disabled = index === total - 1;
    r.play.textContent = player.playing ? '⏸ Pausar' : '⏵ Reproduzir';
  }

  const iterKinds = ['init', 'augment', 'done', 'error'];
  const fwd = () => (r.gran.value === 'iter' ? player.nextOfKind(iterKinds) : player.next());
  const back = () => (r.gran.value === 'iter' ? player.prevOfKind(iterKinds) : player.prev());

  r.next.addEventListener('click', () => { player.stop(); fwd(); });
  r.prev.addEventListener('click', () => { player.stop(); back(); });
  r.first.addEventListener('click', () => player.first());
  r.last.addEventListener('click', () => player.last());
  r.reset.addEventListener('click', () => player.first());
  r.play.addEventListener('click', () => player.toggle());
  r.speed.addEventListener('change', () => { player.speed = Number(r.speed.value); if (player.playing) player.play(); });
  r.algo.addEventListener('change', () => { algo = r.algo.value; compute(); closeCompare(); });
  r.detailed.addEventListener('change', compute);
  r.preset.addEventListener('change', () => {
    if (!r.preset.value) return;
    load(PRESETS[r.preset.value]());
    r.preset.value = '';
  });

  root.addEventListener('keydown', (ev) => {
    if (ev.target.closest('input, select, textarea, .sim-editor')) return;
    if (document.body.classList.contains('modo-apresentacao')) return;
    if (ev.key === 'ArrowRight') { ev.preventDefault(); fwd(); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); back(); }
    else if (ev.key === 'Home') { ev.preventDefault(); player.first(); }
    else if (ev.key === 'End') { ev.preventDefault(); player.last(); }
  });

  function load(newNet, opts = {}) {
    net = cloneNetwork(newNet);
    if (opts.algorithm) { algo = opts.algorithm; r.algo.value = algo; }
    if (newNet.edges.some((e) => e.cap > 50) && algo === 'longest') r.gran.value = 'iter';
    closeEditor();
    closeCompare();
    compute();
  }

  // ---------------- comparação ----------------
  const CMP = ['dfs', 'bfs', 'ssp'];
  let cmp = null;
  function openCompare() {
    closeEditor();
    const results = CMP.map((k) => run(net, k, { maxIterations: 2500 }));
    const max = Math.max(...results.map((x) => x.iterations.length));
    r.compare.hidden = false;
    r.compare.innerHTML = `
      <div class="cmp-head"><h4>Mesma rede, três critérios de escolha</h4>
      <button type="button" class="btn" data-c="close">Fechar comparação</button></div>
      <div class="cmp-grid">${results.map((x, i) => `<div class="cmp-col"><h5>${x.label}</h5><div data-c="g${i}"></div><dl class="cmp-stats" data-c="s${i}"></dl></div>`).join('')}</div>
      <div class="sim-controls">
        <button type="button" class="btn icon" data-c="prev" aria-label="Iteração anterior">◀</button>
        <button type="button" class="btn primary" data-c="next">Próxima iteração ▶</button>
        <button type="button" class="btn" data-c="end">Ir ao fim</button>
        <span class="sim-progress" data-c="prog"></span>
      </div>
      <div class="table-wrap"><table class="cmp-table" data-c="table" hidden><thead><tr><th>Algoritmo</th><th>Iterações</th><th>Fluxo</th><th>Custo</th></tr></thead><tbody>${results.map((x) => `<tr><td>${x.label}</td><td>${x.iterations.length}</td><td>${x.totalFlow}</td><td>${x.totalCost}</td></tr>`).join('')}</tbody></table></div>
      <p class="cmp-msg" data-c="msg"></p>`;
    const q = (n) => r.compare.querySelector(`[data-c="${n}"]`);
    const views = results.map((_, i) => createGraphView(q(`g${i}`), { label: `Rede: ${results[i].label}` }));
    cmp = { results, max, k: 0, views, q };
    const minCost = Math.min(...results.map((x) => x.totalCost));
    const allMax = new Set(results.map((x) => x.totalFlow)).size === 1;
    const draw = () => {
      cmp.k = Math.max(0, Math.min(max, cmp.k));
      results.forEach((x, i) => {
        const kk = Math.min(cmp.k, x.iterations.length);
        const it = x.iterations[kk - 1];
        const st = [...x.steps].reverse().find((s) => s.kind === 'augment' && s.iteration === kk) || x.steps[0];
        const pe = new Map();
        if (it && cmp.k <= x.iterations.length) for (const a of it.path) { const arc = x.G.arcs[a]; pe.set(arc.edge, arc.reverse ? 'rev' : 'fwd'); }
        views[i].render(networkModel(net, st.flow, { pathEdges: pe }));
        const fin = cmp.k >= x.iterations.length;
        q(`s${i}`).innerHTML = `<div><dt>Iteração</dt><dd>${kk}${fin ? ' (fim)' : ''}</dd></div><div><dt>Caminho</dt><dd>${it && cmp.k <= x.iterations.length ? it.pathNodes.join('→') : '—'}</dd></div><div><dt>Fluxo</dt><dd>${st.totalFlow}</dd></div><div><dt>Custo</dt><dd class="${fin && x.totalCost === minCost ? 'best' : ''}">${st.totalCost}</dd></div>`;
      });
      q('prog').textContent = `iteração ${cmp.k} de ${max}`;
      const end = cmp.k >= max;
      q('table').hidden = !end;
      q('msg').textContent = end
        ? (allMax ? `Os três acham o mesmo fluxo máximo (${results[0].totalFlow}). ` : '') + (results.every((x) => x.totalCost === minCost) ? `Aqui todos chegam ao custo mínimo (${minCost}).` : `Só o critério do caminho mais barato garante o menor custo (${minCost}); os outros terminam com ${results.filter((x) => x.totalCost !== minCost).map((x) => x.totalCost).join(' e ')}.`)
        : '';
    };
    q('next').addEventListener('click', () => { cmp.k++; draw(); });
    q('prev').addEventListener('click', () => { cmp.k--; draw(); });
    q('end').addEventListener('click', () => { cmp.k = max; draw(); });
    q('close').addEventListener('click', closeCompare);
    draw();
    cmp.draw = draw;
    if (!document.body.classList.contains('modo-apresentacao')) r.compare.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function closeCompare() { r.compare.hidden = true; r.compare.innerHTML = ''; cmp = null; }
  r.compareBtn.addEventListener('click', () => (cmp ? closeCompare() : openCompare()));

  // Na apresentação, a comparação também anda com o passador quando está aberta.
  registerStepper(container, {
    next: () => {
      if (cmp) { if (cmp.k >= cmp.max) return false; cmp.k++; cmp.draw(); return true; }
      player.stop(); return fwd();
    },
    prev: () => {
      if (cmp) { if (cmp.k <= 0) { closeCompare(); return true; } cmp.k--; cmp.draw(); return true; }
      player.stop(); return back();
    },
  });

  // ---------------- editor ----------------
  let draft = null;
  let edView = null;
  function openEditor() {
    closeCompare();
    draft = cloneNetwork(net);
    const fresh = r.editor.cloneNode(false); // descarta ouvintes de aberturas anteriores
    r.editor.replaceWith(fresh);
    r.editor = fresh;
    r.editor.hidden = false;
    r.editor.innerHTML = `
      <div class="cmp-head"><h4>Editar a rede</h4><span class="muted">Arraste os vértices no desenho. Capacidades inteiras de 0 a 9999; custos inteiros de −99 a 99.</span></div>
      <div class="ed-grid">
        <div data-e="view" class="ed-view"></div>
        <div>
          <div class="ed-row">
            <label>Fonte <select data-e="src"></select></label>
            <label>Sumidouro <select data-e="snk"></select></label>
          </div>
          <div class="ed-row"><label>Novo vértice <input data-e="newNode" maxlength="6" size="6" placeholder="ex.: c"></label><button type="button" class="btn" data-e="addNode">Adicionar vértice</button></div>
          <div class="ed-nodes" data-e="nodes"></div>
          <div class="table-wrap"><table class="ed-table"><thead><tr><th>De</th><th>Para</th><th>Capacidade</th><th>Custo</th><th></th></tr></thead><tbody data-e="edges"></tbody></table></div>
          <button type="button" class="btn" data-e="addEdge">+ Aresta</button>
        </div>
      </div>
      <div class="ed-msg" data-e="msg" aria-live="polite"></div>
      <div class="ed-row ed-actions">
        <button type="button" class="btn primary" data-e="apply">Aplicar e executar</button>
        <button type="button" class="btn" data-e="cancel">Cancelar</button>
        <button type="button" class="btn" data-e="link">Copiar link desta rede</button>
        <button type="button" class="btn" data-e="export">Exportar JSON</button>
        <button type="button" class="btn" data-e="import">Importar JSON</button>
      </div>
      <textarea data-e="json" rows="6" hidden aria-label="JSON da rede"></textarea>`;
    const q = (n) => r.editor.querySelector(`[data-e="${n}"]`);
    edView = createGraphView(q('view'), {
      label: 'Rede em edição',
      onNodeDrag: (id, x, y) => { const n = draft.nodes.find((m) => m.id === id); n.x = x; n.y = y; drawEditor(); },
    });
    const opt = (sel, val) => { sel.innerHTML = draft.nodes.map((n) => `<option${n.id === val ? ' selected' : ''}>${n.id}</option>`).join(''); };
    function drawEditor() {
      edView.render(networkModel(draft, null, { showFlow: false }));
      opt(q('src'), draft.source);
      opt(q('snk'), draft.sink);
      q('nodes').innerHTML = draft.nodes.map((n) => `<span class="chip">${n.id}<button type="button" data-del-node="${n.id}" aria-label="remover ${n.id}">×</button></span>`).join('');
      q('edges').innerHTML = draft.edges.map((e, i) => `<tr>
        <td><select data-i="${i}" data-f="from">${draft.nodes.map((n) => `<option${n.id === e.from ? ' selected' : ''}>${n.id}</option>`).join('')}</select></td>
        <td><select data-i="${i}" data-f="to">${draft.nodes.map((n) => `<option${n.id === e.to ? ' selected' : ''}>${n.id}</option>`).join('')}</select></td>
        <td><input type="number" data-i="${i}" data-f="cap" value="${e.cap}" min="0" max="9999" step="1"></td>
        <td><input type="number" data-i="${i}" data-f="cost" value="${e.cost}" min="-99" max="99" step="1"></td>
        <td><button type="button" class="btn icon" data-del-edge="${i}" aria-label="remover aresta">×</button></td></tr>`).join('');
      const v = validateNetwork(draft);
      q('msg').innerHTML = [...v.errors.map((x) => `<p class="err">✗ ${x}</p>`), ...v.warnings.map((x) => `<p class="warn">! ${x}</p>`)].join('');
      q('apply').disabled = v.errors.length > 0;
    }
    r.editor.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.f) {
        const e = draft.edges[Number(t.dataset.i)];
        e[t.dataset.f] = t.type === 'number' ? Number(t.value) : t.value;
        drawEditor();
      } else if (t === q('src')) { draft.source = t.value; drawEditor(); }
      else if (t === q('snk')) { draft.sink = t.value; drawEditor(); }
    });
    r.editor.addEventListener('click', (ev) => {
      const t = ev.target;
      if (t.dataset.delEdge !== undefined) { draft.edges.splice(Number(t.dataset.delEdge), 1); drawEditor(); }
      else if (t.dataset.delNode !== undefined) {
        const id = t.dataset.delNode;
        draft.nodes = draft.nodes.filter((n) => n.id !== id);
        draft.edges = draft.edges.filter((e) => e.from !== id && e.to !== id);
        drawEditor();
      } else if (t === q('addNode')) {
        const id = q('newNode').value.trim();
        if (!id || draft.nodes.some((n) => n.id === id)) { q('msg').innerHTML = '<p class="err">✗ escolha um nome novo para o vértice</p>'; return; }
        draft.nodes.push({ id, x: 300, y: 170 });
        q('newNode').value = '';
        drawEditor();
      } else if (t === q('addEdge')) {
        draft.edges.push({ id: `e${Date.now()}`, from: draft.source, to: draft.sink, cap: 1, cost: 1 });
        drawEditor();
      } else if (t === q('apply')) {
        draft.name = 'Rede editada';
        load(draft);
      } else if (t === q('cancel')) closeEditor();
      else if (t === q('link')) {
        const url = `${location.origin}${location.pathname}?modo=estudo&rede=${encodeNetwork(draft)}#simulador`;
        navigator.clipboard?.writeText(url).then(() => { q('msg').innerHTML = '<p class="ok">✓ Link copiado.</p>'; }, () => { q('json').hidden = false; q('json').value = url; });
      } else if (t === q('export')) {
        q('json').hidden = false;
        q('json').value = JSON.stringify({ source: draft.source, sink: draft.sink, nodes: draft.nodes, edges: draft.edges }, null, 2);
      } else if (t === q('import')) {
        const ta = q('json');
        if (ta.hidden || !ta.value.trim()) { ta.hidden = false; ta.placeholder = 'Cole aqui o JSON e clique de novo em "Importar JSON".'; return; }
        try {
          const o = JSON.parse(ta.value);
          draft = { name: 'Rede importada', source: o.source, sink: o.sink, nodes: o.nodes.map((n, i) => ({ id: String(n.id), x: n.x ?? 80 + i * 70, y: n.y ?? 170 })), edges: o.edges.map((e, i) => ({ id: e.id || `e${i + 1}`, from: String(e.from), to: String(e.to), cap: Number(e.cap), cost: Number(e.cost ?? 0) })) };
          drawEditor();
        } catch (err) { q('msg').innerHTML = `<p class="err">✗ JSON inválido: ${err.message}</p>`; }
      }
    });
    drawEditor();
    r.editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function closeEditor() { r.editor.hidden = true; r.editor.innerHTML = ''; draft = null; }
  r.editBtn.addEventListener('click', () => (r.editor.hidden ? openEditor() : closeEditor()));

  compute();
  return { root, load, player, get network() { return net; }, setAlgorithm(k) { algo = k; r.algo.value = k; compute(); } };
}

export { edgeName };
