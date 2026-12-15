import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const target = resolve(root, 'www');
const assets = resolve(root, 'assets');
const files = ['index.html', 'app.js', 'styles.css', 'sw.js', 'manifest.webmanifest', 'assets'];

await mkdir(assets, { recursive: true });
await build({
  entryPoints: [resolve(root, 'scripts/firebase-bridge-entry.js')],
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: resolve(assets, 'firebase-bridge.js'),
});

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const file of files) {
  await cp(resolve(root, file), resolve(target, file), { recursive: true });
}

// Capacitor v8 plugins are registered through their package module, not the old
// window.Capacitor.Plugins namespace. Bundle this adapter for the Android WebView.
await build({
  entryPoints: [resolve(root, 'scripts/filesystem-bridge-entry.js')],
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: resolve(target, 'assets/filesystem-bridge.js'),
});

const indexPath = resolve(target, 'index.html');
let html = await readFile(indexPath, 'utf8');
const firebaseScript = '<script src="./assets/firebase-bridge.js" defer></script>';
const appScript = '<script src="./app.js" defer></script>';
if (!html.includes(appScript)) throw new Error('Could not find the app script tag in index.html');
if (!html.includes(firebaseScript)) html = html.replace(appScript, `${firebaseScript}\n  ${appScript}`);
html = html.replace(appScript, '<script src="./assets/filesystem-bridge.js"></script>\n  ' + appScript);
await writeFile(indexPath, html, 'utf8');
console.log('KinoKeeps web assets, Firebase bridge and Capacitor Filesystem bridge built.');
