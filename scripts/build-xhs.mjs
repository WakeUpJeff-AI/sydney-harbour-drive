// npm run build:xhs  ->  dist-xhs/ and sydney-harbour-drive-xhs.zip, the package for a Xiaohongshu mini tool.
// Same source as the web page; only platform.js is swapped for platform.xhs.js. The build then checks the result
// against the published container rules and fails if one is broken.
import { build } from 'esbuild';
import { parse } from 'acorn';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist-xhs'), zip = join(root, 'sydney-harbour-drive-xhs.zip');
await rm(out, { recursive: true, force: true }); await rm(zip, { force: true }); await mkdir(out, { recursive: true });

const swap = { name: 'swap', setup(b) {
  b.onResolve({ filter: /^\.\/platform\.js$/ }, () => ({ path: join(root, 'platform.xhs.js') }));
  b.onResolve({ filter: /^three$/ }, () => ({ path: join(root, 'vendor/three/three.module.js') }));
} };
await build({ entryPoints: [join(root, 'main.js')], inject: [join(root, 'scripts/polyfills.js')], outfile: join(out, 'app.js'), bundle: true, format: 'iife', target: ['es2017', 'chrome61'], minify: true, charset: 'utf8', legalComments: 'none', sourcemap: false, plugins: [swap], logLevel: 'warning' });
await build({ entryPoints: [join(root, 'style.css')], outfile: join(out, 'style.css'), minify: true, target: ['chrome61'], logLevel: 'warning' });

let html = await readFile(join(root, 'index.html'), 'utf8');
html = html.replace(/<!-- web:start -->[\s\S]*?<!-- web:end -->\n?/, '').replace(/<!--[\s\S]*?-->\n?/g, '').replace('<script type="module" src="main.js"></script>', '<script defer src="app.js"></script>').replace('href="style.css"', 'href="./style.css"').replace('src="app.js"', 'src="./app.js"');
await writeFile(join(out, 'index.html'), html);
// three.js is MIT: its notice has to travel with it. Scripts and styles are the only text files the container takes.
const js = await readFile(join(out, 'app.js'), 'utf8'); await writeFile(join(out, 'app.js'), '/*! Includes three.js, MIT License, Copyright 2010-2026 Three.js Authors */\n' + js.replace(/\/\/\s*https?:\/\/[^\s\\`"']+/g, '//')); // addresses inside shader comments

/* ---------- checks ---------- */
const bad = [], files = (await readdir(out)).sort(), sizes = {}; for (const f of files) sizes[f] = (await stat(join(out, f))).size;
const must = (ok, why) => { if (!ok) bad.push(why); };
must(files.filter((f) => f.endsWith('.html')).join() === 'index.html', 'exactly one index.html'); must(files.every((f) => /\.(html|css|js|png|jpe?g|webp|svg|woff2?|json)$/.test(f)), 'file types');
must(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), 'no inline script'); must(!/type="module"|importmap|modulepreload/.test(html), 'no module scripts'); must(!/\son[a-z]+\s*=/i.test(html), 'no inline event handlers'); must(!/<(iframe|object|base|form)\b/i.test(html), 'no banned tags');
for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) must(m[1].startsWith('./') && files.includes(m[1].slice(2)), 'missing or outside file: ' + m[1]);
const app = await readFile(join(out, 'app.js'), 'utf8'), css = await readFile(join(out, 'style.css'), 'utf8'), everything = html + app + css;
must(!/\beval\s*\(|new Function\s*\(|WebAssembly|\bimport\s*\(/.test(app), 'no dynamic code'); must(!/github/i.test(everything), 'no GitHub address'); must(!/__film|OfflineAudioContext/.test(app), 'no capture hook');
const urls = [...new Set(everything.match(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)]*/gi) || [])].filter((u) => !u.startsWith('http://www.w3.org/')); must(!urls.length, 'addresses found: ' + urls.slice(0, 5).join(' '));
try { parse(app, { ecmaVersion: 2017, sourceType: 'script' }); } catch (e) { bad.push('not ES2017: ' + e.message); }

execFileSync('zip', ['-X', '-9', '-q', '-r', zip, ...files], { cwd: out }); const zipped = (await stat(zip)).size, raw = Object.values(sizes).reduce((a, b) => a + b, 0);
must(zipped <= 10 * 1048576, 'zip over 10 MB'); must(raw <= 30 * 1048576, 'over 30 MB unpacked');
console.log(files.map((f) => `${f}  ${(sizes[f] / 1024).toFixed(0)} KB`).join('\n')); console.log(`zip ${(zipped / 1024).toFixed(0)} KB, unpacked ${(raw / 1024).toFixed(0)} KB`);
if (bad.length) { console.error('不符合小工具规则：\n- ' + bad.join('\n- ')); process.exit(1); } console.log('规则检查通过：' + zip);
