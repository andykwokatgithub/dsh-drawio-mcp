const fs = require('node:fs');
const zlib = require('node:zlib');
const p = process.argv[2];
const raw = fs.readFileSync(p);
let text;
try { text = zlib.zstdDecompressSync(raw).toString('utf8'); }
catch (e) { console.log('zstd failed:', e.message); process.exit(1); }
const lines = text.split('\n').filter(Boolean);
console.log('events:', lines.length);
const names = new Set();
for (const line of lines) {
  if (!line.includes('drawio')) continue;
  try {
    const ev = JSON.parse(line);
    const t = ev.type || ev.event || '';
    const s = JSON.stringify(ev);
    const m = s.match(/"(?:name|toolName)\\?":\\?"([^"\\\\]*drawio[^"\\\\]*)/);
    if (m) names.add(m[1]);
    if (t.includes('tool')) console.log(t, '->', m ? m[1] : '(no name field)');
  } catch {}
}
console.log('names seen:', [...names]);
