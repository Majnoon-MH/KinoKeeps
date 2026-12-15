import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '..', 'android', 'variables.gradle');
let source;
try { source = await readFile(file, 'utf8'); }
catch { console.error('android/variables.gradle not found. Run npx cap add android first.'); process.exit(1); }
const required = [
  ["rgcfaIncludeGoogle", "rgcfaIncludeGoogle = true"],
  ["androidxCredentialsVersion", "androidxCredentialsVersion = '1.3.0'"],
];
for (const [key, line] of required) {
  if (!source.includes(key)) {
    if (/ext\s*\{/.test(source)) source = source.replace(/ext\s*\{/, match => `${match}\n    ${line}`);
    else source = `ext {\n    ${line}\n}\n${source}`;
  }
}
await writeFile(file, source, 'utf8');
console.log('Android Google Sign-In dependencies configured.');
