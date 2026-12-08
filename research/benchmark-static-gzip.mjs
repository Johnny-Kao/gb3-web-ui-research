import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {gzipSync, gunzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
const root = process.argv[2] ?? 'dist/browser';
const levels = [1, 6, 9];
const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(?:js|mjs|css|html|svg|json|xml|txt)$/.test(path) && statSync(path).size >= 1024) files.push(path);
  }
}
walk(root);
if (!files.length) throw new Error('No eligible build output');
const payloads = files.map(path => ({path, data: readFileSync(path)}));
const totals = levels.map(level => ({level, bytes: 0, cpuMs: 0}));
for (const {path, data} of payloads) {
  const row = {path: relative(root, path), raw: data.length};
  for (const total of totals) {
    const start = performance.now();
    const gz = gzipSync(data, {level: total.level});
    total.cpuMs += performance.now() - start;
    if (!gunzipSync(gz).equals(data)) throw new Error('Round-trip mismatch: ' + path);
    row['gzip' + total.level] = gz.length;
    total.bytes += gz.length;
    if (process.env['GB3_WRITE_GZIP'] === '1' && total.level === 6) writeFileSync(path + '.gz', gz);
  }
  console.log('GB3_ASSET ' + JSON.stringify(row));
}
console.log('GB3_GZIP_TOTAL ' + JSON.stringify({
  files: files.length,
  raw: payloads.reduce((sum, entry) => sum + entry.data.length, 0),
  currentEligible: payloads.filter(entry => entry.data.length >= 10240).length,
  levels: totals,
  scope: 'Build output, not actual production transfer; includes lazy assets',
}));
