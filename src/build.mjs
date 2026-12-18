import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');

fs.mkdirSync(distDir, { recursive: true });

// 1. Bundle frontend app into single self-contained HTML
const jsResult = await esbuild.build({
  entryPoints: [path.join(__dirname, 'app.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  minify: true,
  write: false,
  target: ['es2022'],
});

const jsCode = jsResult.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
const cssCode = fs.readFileSync(path.join(__dirname, 'app.css'), 'utf8');
const htmlTemplate = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');

const singleHtml = htmlTemplate
  .replace('/*__INLINE_CSS__*/', () => cssCode)
  .replace('/*__INLINE_JS__*/', () => jsCode);

fs.writeFileSync(path.join(distDir, 'app.html'), singleHtml, 'utf8');

// 2. Bundle MCP server into single Node ESM file (zero node_modules needed at runtime)
await esbuild.build({
  entryPoints: [path.join(__dirname, 'server.mjs')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node20'],
  outfile: path.join(distDir, 'server.mjs'),
  banner: {
    js: `import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);`,
  },
});

const htmlBytes = fs.statSync(path.join(distDir, 'app.html')).size;
const serverBytes = fs.statSync(path.join(distDir, 'server.mjs')).size;
console.log(`Built dist/app.html (${(htmlBytes / 1024).toFixed(1)} KB)`);
console.log(`Built dist/server.mjs (${(serverBytes / 1024).toFixed(1)} KB)`);
