// Painel de pseudocódigo com a linha atual destacada e a "lacuna" sempre na mesma cor.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderPseudocode(container, lines, current = -1) {
  const html = lines.map((line, i) => {
    let body = esc(line);
    body = body.replace(/\[ (.+) \]/, '<span class="gap">[ $1 ]</span>');
    body = body.replace(/(\/\/.*)$/, '<span class="cm">$1</span>');
    return `<span class="ln${i === current ? ' current' : ''}" data-line="${i}">${body}</span>`;
  }).join('');
  container.innerHTML = `<pre class="pseudo" aria-label="pseudocódigo"><code>${html}</code></pre>`;
}
