// Cache-busting para o GitHub Pages: acrescenta ?v=<versão> em todos os CSS e módulos JS.
// O GitHub Pages manda o navegador guardar os arquivos por 10 min; sem isso, depois de um
// deploy o navegador pode misturar o HTML novo com CSS/JS antigos.
// Uso: node tools/bump-version.mjs   (rode antes de cada commit que muda CSS ou JS)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const v = new Date().toISOString().replace(/\D/g, '').slice(0, 12); // AAAAMMDDhhmm
const files = ['index.html'];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) files.push(p);
  }
};
walk('js');
walk('data');

for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const out = src
    // import ... from './x.js' / '../x.js'  e  import('./x.js')
    .replace(/(from\s+|import\s*\(\s*)(['"])(\.{1,2}\/[^'"?]+\.js)(\?v=\w+)?\2/g, `$1$2$3?v=${v}$2`)
    // <link href="css/x.css"> e <script src="js/main.js">
    .replace(/((?:href|src)=")((?:css|js)\/[^"?]+\.(?:css|js))(\?v=\w+)?"/g, `$1$2?v=${v}"`);
  if (out !== src) writeFileSync(f, out);
}
console.log(`versão ${v} aplicada em ${files.length} arquivos`);
