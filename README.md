# Fluxo máximo de custo mínimo — página interativa

Material da apresentação de Grafos (DIM0549, UFRN). A página tem dois modos:

- **Apresentação** (`?modo=apresentacao`): 18 cenas (os slides do roteiro mais “Aplicações” no fim; o simulador cobre os slides 15 e 16, e “Como achar o caminho mais barato” ficou só no Modo Estudo), cerca de 21 min e meio. Cada cena é um palco 16:9 de 1280 × 720 px escalado para a tela: no projetor, tudo cabe sem rolar.
- **Estudo** (`?modo=estudo`): todas as seções abertas, com explicações, exercícios, glossário e referências.

Os algoritmos rodam de verdade no navegador: o simulador aceita qualquer rede editada.

## Rodar localmente

Módulos ES não carregam via `file://`, então use um servidor estático:

```bash
python3 -m http.server 8000
# abra http://localhost:8000/?modo=apresentacao
```

## Testes

```bash
npm test        # node --test, sem dependências (Node 18+)
```

Os testes conferem os números dos slides (iterações 3, 5, 6, 8 → custo 25), o residual e as distâncias antes da iteração 4, Edmonds-Karp e DFS (custo 28), o pior caso 1000/1, o contraexemplo de Dijkstra, o ciclo negativo da solução A e invariantes em 200 redes aleatórias, com força bruta em redes pequenas.

## Publicar no GitHub Pages

**Antes de cada commit que muda CSS ou JS, rode `npm run bump`.** O GitHub Pages manda o navegador guardar os arquivos por 10 minutos; o script acrescenta `?v=<data>` em todos os CSS e módulos JS, e o navegador baixa a versão nova na hora. Se ainda vir a versão antiga, recarregue com Ctrl+F5.


1. Crie um repositório e envie esta pasta.
2. Em *Settings → Pages*, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. O workflow em `.github/workflows/test.yml` roda os testes a cada push.

## Atalhos no Modo Apresentação

| Tecla | Ação |
| --- | --- |
| → / PageDown / espaço | avança a interação da cena; quando ela acaba, vai para a próxima cena |
| ← / PageUp | volta |
| Home / End | primeira / última cena |
| F | tela cheia |
| T | cronômetro (total e da cena, amarelo nos 15 s finais) |
| N | janela de notas do apresentador |
| M | mostra/esconde a barra do topo (ela também aparece com o mouse no alto da tela) |

Passadores de slides enviam PageDown/PageUp e funcionam direto.

## Conferir o Modo Apresentação

Com a página aberta em `?modo=apresentacao`, rode no console do navegador:

```js
const qa = await import('/tools/qa-apresentacao.js'); await qa.run();
```

O script percorre todas as cenas e todos os passos e lista o que sai do palco 16:9, textos abaixo de 20 px (do palco de 1280 × 720) e rótulos de aresta sobrepostos.

## Organização

```
index.html              estrutura das seções e cenas
css/                    tokens (cores e convenções), layout, grafos; apresentacao.css = o palco 16:9 e o layout de cada cena
js/core/                rede e grafo residual (pares ida/volta)
js/algorithms/          esqueleto de Ford-Fulkerson + buscas (DFS, BFS, Bellman-Ford, Dijkstra com potenciais),
                        caminhos mínimos passo a passo, verificação de ciclos negativos
js/viz/                 desenho SVG dos grafos e do pseudocódigo
js/ui/                  simulador, componentes interativos, modos, linha do tempo, glossário, exercícios
data/                   exemplos de redes e conteúdo (linha do tempo, glossário, exercícios)
tests/                  testes automáticos
```

Cada algoritmo devolve um **rastro** (lista de passos com o estado completo). A interface só percorre esse rastro, o que torna voltar, comparar e testar simples.

## Convenções visuais

| Elemento | Aparência |
| --- | --- |
| aresta / residual de ida | cinza-escuro, contínua |
| residual de volta | laranja, tracejada |
| caminho escolhido | roxo, grossa |
| aresta saturada | vermelha |
| custo por unidade | magenta, entre colchetes: `2/3 [5]` |
| lacuna do esqueleto | caixa azul-petróleo no pseudocódigo |
