import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (file, encoding) => readFile(new URL(file, root), encoding);
const [template, css, art, bundle] = await Promise.all([
  read('index.html', 'utf8'), read('styles.css', 'utf8'), read('assets/play-study.webp'),
  build({ entryPoints: [fileURLToPath(new URL('app.js', root))], bundle: true, minify: true,
    format: 'iife', charset: 'utf8', target: 'es2022', write: false })
]);
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const html = template
  .replace('<link rel="stylesheet" href="./styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.js"></script>', '')
  .replace('src="./assets/play-study.webp"', () => `src="data:image/webp;base64,${art.toString('base64')}"`)
  .replace('</body>', () => `<script>\n${script}\n</script>\n</body>`);
if (html.includes('src="./') || html.includes('href="./styles.css"') || !html.includes(script)) {
  throw new Error('Artifact still contains a local dependency or the application bundle is missing.');
}
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/quadro-planner.html', root), html);
console.log(`dist/quadro-planner.html · ${Buffer.byteLength(html)} bytes`);
