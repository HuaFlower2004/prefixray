import { decorate } from '../src/decorate.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { examples } from '../src/core.js';
import { demoTrace } from '../src/scenario.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
mkdirSync('docs', { recursive: true });
// Inline the same modules the CLI tests. file:// needs neither imports nor a server.
const code = ['core', 'scenario', 'app', 'timeline']
  .map((file) =>
    read('src/' + file + '.js')
      .replace(/^import .* from '\.\/core\.js';$/gm, '')
      .replace(/^export /gm, ''),
  )
  .join('\n');
const html = read('src/page.html')
  .replace('/* css */', () => read('src/style.css'))
  .replace('/* js */', () => code.replace(/<\/script/gi, '<\\/script'));
writeFileSync('docs/index.html', decorate(html));
mkdirSync('examples', { recursive: true });
writeFileSync(
  'examples/workload.jsonl',
  demoTrace()
    .map((x) => JSON.stringify(x))
    .join('\n') + '\n',
);
for (const [key, requests] of Object.entries(examples)) {
  writeFileSync(
    'examples/' + key + '.jsonl',
    requests.map((v) => JSON.stringify(v)).join('\n') + '\n',
  );
}
