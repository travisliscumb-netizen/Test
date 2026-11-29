// Route integrity verification for the IRIS audit.
// Prints counts, stop numbers and hashes only. Never prints row text, notes or addresses.
//
// usage: node --experimental-strip-types verify-route.mjs <private-dir> <astra-src-dir>

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [dir, astraSrc] = process.argv.slice(2);
const { parseRoute, indexStreets } = await import(path.join(astraSrc, 'data/route-parse.ts'));

const rows = JSON.parse(fs.readFileSync(path.join(dir, 'route-source-rows.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'route-meta.json'), 'utf8'));
const qa = JSON.parse(fs.readFileSync(path.join(dir, 'visual-qa-decisions.json'), 'utf8'));
const csvText = fs.readFileSync(path.join(dir, 'route-geocoded.csv'), 'utf8');

function parseCsv(text) {
  const out = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') out.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); out.push(row); }
  return out;
}

const table = parseCsv(csvText);
const header = table[0];
const recs = table.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

check('source is an array of strings', Array.isArray(rows) && rows.every((r) => typeof r === 'string'));
check('row count equals 162 and meta.expectedCount', rows.length === 162 && Number(meta.expectedCount) === rows.length, `${rows.length} rows, expected ${meta.expectedCount}`);
check('email subject and timestamp', meta.subject === 'ROUTE NOV 23/26' && meta.sentAt === '2026-11-23T20:23:56Z', `${meta.subject} @ ${meta.sentAt}`);
check('first row matches expectedFirst', rows[0].startsWith(meta.expectedFirst));
check('last row matches expectedLast', rows.at(-1).startsWith(meta.expectedLast));
check('no duplicate source rows', new Set(rows).size === rows.length, `${new Set(rows).size} unique`);

check('geocoded CSV has one record per row', recs.length === rows.length, `${recs.length} records`);
const seqBad = recs.filter((r, i) => Number(r.stop) !== i + 1).map((r) => r.stop);
check('CSV stop numbers are 1..162 in order', seqBad.length === 0, seqBad.length ? `bad: ${seqBad.slice(0, 10)}` : '');
const rawBad = recs.map((r, i) => (r.email_line_verbatim === rows[i] ? null : i + 1)).filter(Boolean);
check('CSV verbatim line byte-identical to source row', rawBad.length === 0, rawBad.length ? `mismatch at stops ${rawBad.join(',')}` : '162/162');

const csvNotes = recs.map((r, i) => ({ seq: i + 1, note: r.ted_note })).filter((x) => x.note.trim() !== '');
check('CSV note count is 18', csvNotes.length === 18, `${csvNotes.length} notes at stops ${csvNotes.map((x) => x.seq).join(',')}`);
const notSub = csvNotes.filter((x) => !rows[x.seq - 1].replace(/\s+/g, ' ').includes(x.note.replace(/\s+/g, ' ')));
check('every CSV note is an exact substring of its source row', notSub.length === 0, notSub.length ? `not substring at ${notSub.map((x) => x.seq)}` : '');

// Independent re-derivation: run ASTRA's parser over the raw rows, with a street
// index built only from the City street keys recorded in the CSV.
const streets = [...new Set(recs.map((r) => r.city_street))].map((key) => {
  const parts = key.split(' ');
  const dirs = new Set(['E', 'W', 'N', 'S']);
  let dirTok = null;
  if (parts.length > 2 && dirs.has(parts.at(-1))) dirTok = parts.pop();
  const suffix = parts.pop();
  return { name: parts.join(' '), suffix, dir: dirTok };
});
let parsed;
try {
  parsed = parseRoute(rows, indexStreets(streets));
  check('ASTRA parser reads all 162 rows', parsed.length === 162, `${parsed.length} parsed`);
  const pNotes = parsed.filter((p) => p.note && p.note.trim() !== '');
  check('parser independently finds 18 notes', pNotes.length === 18, `${pNotes.length}`);
  const diff = parsed.filter((p, i) => (p.note ?? '') !== (recs[i].ted_note ?? '')).map((p) => p.seq);
  check('parser note text identical to CSV note text', diff.length === 0, diff.length ? `differs at ${diff.join(',')}` : '');
  const keyDiff = parsed.filter((p, i) => p.streetKey !== recs[i].city_street).map((p) => p.seq);
  check('parser street key identical to CSV city_street', keyDiff.length === 0, keyDiff.length ? `differs at ${keyDiff.join(',')}` : '');
} catch (e) {
  check('ASTRA parser runs', false, String(e.message).replace(/[0-9]+ [A-Z][a-z]+.*/g, '<redacted>'));
}

const mapped = recs.filter((r) => Number(r.driveway_outlines_mapped) >= 1).length;
check('driveway outlines mapped (documented 156)', mapped === 156, `${mapped}/162`);
const issues = recs.map((r, i) => ({ seq: i + 1, issues: r.open_issues.trim() })).filter((x) => x.issues !== '');
check('stops with no open question (documented 152)', 162 - issues.length === 152, `${162 - issues.length} clean; open at stops ${issues.map((x) => x.seq).join(',')}`);
const multi = recs.map((r, i) => ({ seq: i + 1, n: Number(r.driveways_in_note), m: Number(r.driveway_outlines_mapped) })).filter((x) => x.n > 1);
console.log(`INFO  multi-driveway notes: ${multi.map((x) => `#${x.seq} note=${x.n} mapped=${x.m}`).join('; ')}`);
const plowClasses = recs.reduce((a, r) => ((a[r.city_plow_class || '?'] = (a[r.city_plow_class || '?'] ?? 0) + 1), a), {});
console.log(`INFO  City plow class distribution: ${JSON.stringify(plowClasses)}`);
const streetCount = new Set(recs.map((r) => r.city_street)).size;
console.log(`INFO  distinct City streets on route: ${streetCount}`);
console.log(`INFO  visual QA decision keys: ${Array.isArray(qa) ? `array(${qa.length})` : Object.keys(qa).length + ' keys'}`);

// Adjacent-cluster structure (for consecutive-property mode), coordinates only.
const R = 6371000;
const toRad = (d) => (d * Math.PI) / 180;
const hav = (a, b) => {
  const dLat = toRad(b[0] - a[0]), dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const ent = recs.map((r) => [Number(r.entrance_lat), Number(r.entrance_lon)]);
const gaps = ent.slice(1).map((p, i) => hav(ent[i], p)).sort((a, b) => a - b);
const pct = (q) => gaps[Math.floor(q * (gaps.length - 1))].toFixed(0);
console.log(`INFO  consecutive entrance gaps (m): p10 ${pct(0.1)}, p25 ${pct(0.25)}, median ${pct(0.5)}, p75 ${pct(0.75)}, p90 ${pct(0.9)}, max ${gaps.at(-1).toFixed(0)}`);
let runs = [], cur = 1;
for (let i = 1; i < ent.length; i++) {
  if (hav(ent[i - 1], ent[i]) <= 30) cur++;
  else { if (cur >= 2) runs.push(cur); cur = 1; }
}
if (cur >= 2) runs.push(cur);
runs.sort((a, b) => b - a);
console.log(`INFO  runs of consecutive stops with entrances <=30 m apart: ${runs.length} runs, sizes ${runs.join(',')}; runs of >=4: ${runs.filter((n) => n >= 4).length}`);
const under15 = gaps.filter((g) => g < 15).length;
console.log(`INFO  consecutive pairs under 15 m apart: ${under15} (below typical phone GPS accuracy)`);

console.log(`\nfingerprints: rows ${sha(JSON.stringify(rows))}, csv ${sha(csvText)}`);
const failed = results.filter((x) => !x).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
