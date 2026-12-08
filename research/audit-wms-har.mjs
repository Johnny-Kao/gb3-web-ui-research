import {readFileSync} from 'node:fs';
import {gzipSync, brotliCompressSync} from 'node:zlib';

const files = ['map-pan-zoom-rotate', 'change-background', 'attribute-filter', 'layer-navigation'];
const capabilities = new Map();
for (const name of files) {
  const {log: {entries}} = JSON.parse(readFileSync('e2e/hars/' + name + '.har', 'utf8'));
  const images = [];
  for (const entry of entries) {
    const url = new URL(entry.request.url);
    const request = [...url.searchParams].find(([key]) => key.toLowerCase() === 'request')?.[1]?.toLowerCase();
    if (request === 'getmap') {
      images.push({url: url.href, timestampRedacted: url.searchParams.get('_ts') === '**redacted**', bodyBytes: entry.response.bodySize});
    }
    if (request === 'getcapabilities' && entry.response.content.text) {
      const key = url.origin + url.pathname;
      if (!capabilities.has(key)) {
        const xml = Buffer.from(entry.response.content.text, 'utf8');
        const getMap = xml.toString().match(/<GetMap>[\s\S]*?<\/GetMap>/i)?.[0] ?? '';
        capabilities.set(key, {
          service: url.pathname, xmlBytes: xml.length, gzipBytes: gzipSync(xml).length,
          brotliBytes: brotliCompressSync(xml).length,
          formats: [...getMap.matchAll(/<Format>([^<]+)<\/Format>/g)].map((match) => match[1]),
        });
      }
    }
  }
  const exact = images.filter((image) => !image.timestampRedacted);
  console.log('HAR_IMAGE_METRIC ' + JSON.stringify({
    scenario: name, requests: images.length, unredactedExactDuplicates: exact.length - new Set(exact.map((image) => image.url)).size,
    redactedTimestamps: images.length - exact.length, knownBodySizes: images.filter((image) => image.bodyBytes >= 0).length,
  }));
}
const values = [...capabilities.values()];
const sum = (key) => values.reduce((total, value) => total + value[key], 0);
console.log('CAPABILITY_COMPRESSION ' + JSON.stringify({
  uniqueServices: values.length, xmlBytes: sum('xmlBytes'), gzipBytes: sum('gzipBytes'), brotliBytes: sum('brotliBytes'),
  note: 'Offline XML encoding comparison, not observed transfer bytes; image payloads unavailable.',
}));
for (const value of values) console.log('CAPABILITY_FORMAT ' + JSON.stringify(value));
