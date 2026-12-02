// Exemplos predefinidos. Coordenadas no sistema do SVG (600 × 340).

export const DIAMOND = {
  name: 'Losango (rede da apresentação)',
  level: 'Básico',
  description: 'A rede usada em toda a apresentação. Fluxo máximo 5; custo mínimo 25.',
  source: 's',
  sink: 't',
  nodes: [
    { id: 's', x: 70, y: 170 },
    { id: 'a', x: 300, y: 55 },
    { id: 'b', x: 300, y: 285 },
    { id: 't', x: 530, y: 170 },
  ],
  edges: [
    { id: 'e1', from: 's', to: 'a', cap: 3, cost: 1 },
    { id: 'e2', from: 's', to: 'b', cap: 2, cost: 4 },
    { id: 'e3', from: 'a', to: 'b', cap: 2, cost: 1 },
    { id: 'e4', from: 'a', to: 't', cap: 3, cost: 5 },
    { id: 'e5', from: 'b', to: 't', cap: 3, cost: 1 },
  ],
};

/** Fluxos conhecidos da rede do losango (na ordem das arestas). */
export const DIAMOND_FLOWS = {
  valor3: [2, 1, 1, 1, 2],   // slide 3: fluxo válido de valor 3
  travado4: [3, 1, 2, 1, 3], // slide 7: Ford-Fulkerson sem voltas trava em 4
  solucaoA: [3, 2, 0, 3, 2], // fluxo 5, custo 28
  solucaoB: [3, 2, 1, 2, 3], // fluxo 5, custo 25 (ótima)
};

export function worstCase(C = 1000) {
  return {
    name: `Pior caso de Ford-Fulkerson (${C}/1)`,
    level: 'Intermediário',
    description: `Quatro arestas de capacidade ${C} e uma aresta do meio de capacidade 1. Uma busca azarada leva ${2 * C} iterações; a BFS, 2.`,
    source: 's',
    sink: 't',
    nodes: [
      { id: 's', x: 70, y: 170 },
      { id: 'x', x: 300, y: 55 },
      { id: 'y', x: 300, y: 285 },
      { id: 't', x: 530, y: 170 },
    ],
    edges: [
      { id: 'e1', from: 's', to: 'x', cap: C, cost: 1 },
      { id: 'e2', from: 's', to: 'y', cap: C, cost: 1 },
      { id: 'e3', from: 'x', to: 't', cap: C, cost: 1 },
      { id: 'e4', from: 'y', to: 't', cap: C, cost: 1 },
      { id: 'e5', from: 'x', to: 'y', cap: 1, cost: 1 },
    ],
  };
}

export const SINGLE_PATH = {
  name: 'Caminho único',
  level: 'Básico',
  description: 'Um só caminho: o gargalo é a menor capacidade, e a aresta do gargalo fica saturada.',
  source: 's',
  sink: 't',
  nodes: [
    { id: 's', x: 70, y: 170 },
    { id: 'a', x: 223, y: 170 },
    { id: 'b', x: 377, y: 170 },
    { id: 't', x: 530, y: 170 },
  ],
  edges: [
    { id: 'e1', from: 's', to: 'a', cap: 4, cost: 1 },
    { id: 'e2', from: 'a', to: 'b', cap: 2, cost: 2 },
    { id: 'e3', from: 'b', to: 't', cap: 5, cost: 1 },
  ],
};

/** Atribuição: 3 pessoas, 3 tarefas. Custo = horas para cada pessoa fazer cada tarefa. */
export const ASSIGNMENT = {
  name: 'Atribuição: 3 pessoas × 3 tarefas',
  level: 'Intermediário',
  description: 'Cada pessoa faz uma tarefa; o custo é o tempo (em horas). Ótimo: Ana→T2, Beto→T1, Caio→T3, total 8 h. A escolha gulosa (Ana→T1) é desfeita por uma aresta reversa.',
  source: 's',
  sink: 't',
  nodes: [
    { id: 's', x: 50, y: 170 },
    { id: 'Ana', x: 180, y: 55 },
    { id: 'Beto', x: 180, y: 170 },
    { id: 'Caio', x: 180, y: 285 },
    { id: 'T1', x: 420, y: 55 },
    { id: 'T2', x: 420, y: 170 },
    { id: 'T3', x: 420, y: 285 },
    { id: 't', x: 550, y: 170 },
  ],
  edges: [
    { id: 'e1', from: 's', to: 'Ana', cap: 1, cost: 0 },
    { id: 'e2', from: 's', to: 'Beto', cap: 1, cost: 0 },
    { id: 'e3', from: 's', to: 'Caio', cap: 1, cost: 0 },
    { id: 'e4', from: 'Ana', to: 'T1', cap: 1, cost: 1, labelAt: 0.25 },
    { id: 'e5', from: 'Ana', to: 'T2', cap: 1, cost: 2, labelAt: 0.25 },
    { id: 'e6', from: 'Ana', to: 'T3', cap: 1, cost: 7, labelAt: 0.25 },
    { id: 'e7', from: 'Beto', to: 'T1', cap: 1, cost: 2, labelAt: 0.5 },
    { id: 'e8', from: 'Beto', to: 'T2', cap: 1, cost: 6, labelAt: 0.5 },
    { id: 'e9', from: 'Beto', to: 'T3', cap: 1, cost: 8, labelAt: 0.5 },
    { id: 'e10', from: 'Caio', to: 'T1', cap: 1, cost: 3, labelAt: 0.75 },
    { id: 'e11', from: 'Caio', to: 'T2', cap: 1, cost: 9, labelAt: 0.75 },
    { id: 'e12', from: 'Caio', to: 'T3', cap: 1, cost: 4, labelAt: 0.75 },
    { id: 'e13', from: 'T1', to: 't', cap: 1, cost: 0 },
    { id: 'e14', from: 'T2', to: 't', cap: 1, cost: 0 },
    { id: 'e15', from: 'T3', to: 't', cap: 1, cost: 0 },
  ],
};

/** Transporte: 2 fábricas (ofertas 4 e 3) e 3 lojas (demandas 3, 2 e 2). */
export const TRANSPORT = {
  name: 'Transporte: 2 fábricas, 3 lojas',
  level: 'Avançado',
  description: 'A super-fonte s liga às fábricas com capacidade = oferta; as lojas ligam ao super-sumidouro t com capacidade = demanda. Custo = frete por unidade.',
  source: 's',
  sink: 't',
  nodes: [
    { id: 's', x: 50, y: 170 },
    { id: 'F1', x: 210, y: 90 },
    { id: 'F2', x: 210, y: 250 },
    { id: 'L1', x: 400, y: 55 },
    { id: 'L2', x: 400, y: 170 },
    { id: 'L3', x: 400, y: 285 },
    { id: 't', x: 555, y: 170 },
  ],
  edges: [
    { id: 'e1', from: 's', to: 'F1', cap: 4, cost: 0 },
    { id: 'e2', from: 's', to: 'F2', cap: 3, cost: 0 },
    { id: 'e3', from: 'F1', to: 'L1', cap: 5, cost: 2 },
    { id: 'e4', from: 'F1', to: 'L2', cap: 5, cost: 4 },
    { id: 'e5', from: 'F1', to: 'L3', cap: 5, cost: 5 },
    { id: 'e6', from: 'F2', to: 'L1', cap: 5, cost: 3 },
    { id: 'e7', from: 'F2', to: 'L2', cap: 5, cost: 1 },
    { id: 'e8', from: 'F2', to: 'L3', cap: 5, cost: 3 },
    { id: 'e9', from: 'L1', to: 't', cap: 3, cost: 0 },
    { id: 'e10', from: 'L2', to: 't', cap: 2, cost: 0 },
    { id: 'e11', from: 'L3', to: 't', cap: 2, cost: 0 },
  ],
};

/** Gerador determinístico (com semente) de redes em camadas. */
export function randomNetwork(seed = 1) {
  let x = seed >>> 0 || 1;
  const rnd = () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const layers = [['s'], ['a', 'b'], ['c', 'd'], ['t']];
  const nodes = [];
  layers.forEach((layer, li) => {
    layer.forEach((id, j) => {
      nodes.push({ id, x: 70 + li * 153, y: layer.length === 1 ? 170 : 70 + j * 200 });
    });
  });
  const edges = [];
  let n = 0;
  const add = (from, to) => edges.push({ id: `e${++n}`, from, to, cap: int(1, 6), cost: int(1, 9) });
  for (let li = 0; li < layers.length - 1; li++) {
    for (const u of layers[li]) for (const v of layers[li + 1]) if (rnd() < 0.85 || layers[li].length === 1) add(u, v);
  }
  if (rnd() < 0.7) add('a', 'b');
  if (rnd() < 0.7) add('d', 'c');
  return {
    name: `Rede aleatória (semente ${seed})`,
    level: 'Avançado',
    description: 'Rede gerada a partir de uma semente: a mesma semente gera sempre a mesma rede.',
    source: 's', sink: 't', nodes, edges,
  };
}

export const PRESETS = {
  diamond: () => DIAMOND,
  single: () => SINGLE_PATH,
  worst: () => worstCase(1000),
  assignment: () => ASSIGNMENT,
  transport: () => TRANSPORT,
  random: () => randomNetwork(Math.floor(Math.random() * 9000) + 1),
};

/** Grafo simples (com pesos) para comparar Dijkstra e Bellman-Ford. */
export const DIJKSTRA_TRAP = {
  nodes: [
    { id: 's', x: 70, y: 170 },
    { id: 'a', x: 300, y: 70 },
    { id: 'b', x: 300, y: 280 },
    { id: 't', x: 530, y: 70 },
  ],
  edges: [
    { from: 's', to: 'a', w: 2 },
    { from: 's', to: 'b', w: 5 },
    { from: 'b', to: 'a', w: -4 },
    { from: 'a', to: 't', w: 1 },
  ],
};
