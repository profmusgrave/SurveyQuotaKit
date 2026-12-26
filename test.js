// Run with: node test.js
const assert = require('assert'), Q = require('./engine.js'), P = require('./data/population.js'), fs = require('fs');
const sum = a => a.reduce((s, v) => s + v, 0), by = i => P.find(p => p.iso === i);
// every characteristic listed in data/characteristics.csv
const file = f => fs.readFileSync(__dirname + '/data/' + f, 'utf8'), isC = i => !!by(i), X = {};
for (const c of Q.csv(file('characteristics.csv'))) {
  const r = Q.characteristic(file(c.file), isC); X[c.name] = r.tables;
  assert.deepEqual(r.problems, [], c.file); assert(Object.keys(r.tables).length > 0, c.file);
  for (const [iso, t] of Object.entries(r.tables)) { const s = sum(t.rows.map(x => x[1])); if (s < 200) assert(Math.abs(s - 100) < 0.1, c.file + ' ' + iso + ' adds up to ' + s); }
  for (const [iso, t] of Object.entries(r.tables)) for (const l of t.levels) for (const [cat] of t.rows) assert(l.label && l.of[cat], c.file + ' ' + iso + ' ' + cat + ' has no ' + l.label);
  console.log(c.name + ':', Object.keys(r.tables).length, 'countries');
}
assert.deepEqual(Q.characteristic('iso3,category,value\nCHL,"Yes, often",40\nCHL,No,60\nWLD,No,60\nIND,Yes,\nIND,No,3', isC), { tables: { CHL: { rows: [['Yes, often', 40], ['No', 60]], year: '', note: '', source: '', url: '', ages: '', label: '', grouping: '', levels: [] } }, problems: ['row 5 (IND, Yes) has no usable number', 'IND has fewer than two categories'] });
assert.equal(Q.characteristic('country,share\nCHL,3', isC).problems.length, 1);
// US census regions against the Census Bureau's own regional totals, ages 18 and over
const us = X.Region.USA, by3 = {}; us.rows.forEach(([c, v]) => { const g = us.levels[1].of[c]; by3[g] = (by3[g] || 0) + v; });
assert.deepEqual(by3, { South: 104825514, West: 63382438, Northeast: 46732659, Midwest: 54822898 });
// bands
assert.equal(Q.presetBands('five', 18, null), '18-24, 25-29, 30-34, 35-39, 40-44, 45-49, 50-54, 55-59, 60-64, 65+');
assert.equal(Q.presetBands('five', 16, 74), '16-19, 20-24, 25-29, 30-34, 35-39, 40-44, 45-49, 50-54, 55-59, 60-64, 65-74');
for (const bad of ['18-24, 26-29, 30+', '18-24, 24-29, 30+', '18-24, 25-29', '18+, 25+', 'young']) assert.throws(() => Q.parseBands(bad, 18, null), undefined, bad);
for (const k of ['five', 'ten', 'broad']) for (const f of [15, 16, 18, 21, 25]) for (const t of [null, 64, 65, 74, 80]) Q.parseBands(Q.presetBands(k, f, t), f, t);
// Webster: exact sum, and no group ever loses a respondent when N rises
const w = X.Region.IND.rows.map(r => r[1]); let prev = w.map(() => 0);
for (let n = 1; n <= 4000; n++) { const s = Q.webster(w, n); assert.equal(sum(s), n); s.forEach((v, i) => assert(v >= prev[i], 'fell at ' + n)); prev = s; }
// every country, several N, both modes: totals agree and ranges contain targets
const bands = Q.parseBands(Q.presetBands('five', 18, null), 18, null);
let checks = 0;
for (const p of P) for (const n of [100, 537, 2000, 2500]) for (const interlock of [false, true]) for (const cap of [null, 20]) {
  const r = Q.country(p, n, bands, { sex: true, age: true, interlock, cap, tol: {}, minN: 30 }, []);
  for (const d of new Set(r.rows.map(x => x.dim))) assert.equal(sum(r.rows.filter(x => x.dim === d).map(x => x.target)), n);
  for (const x of r.rows) { assert(x.min <= x.target && x.target <= x.max && x.min >= 0 && x.max <= n); assert(Math.abs(x.target - x.share * n) < 1.6, p.name + x.label + x.target + ' ' + x.share * n); checks++; }
  if (interlock) { const m = Q.country(p, n, bands, { sex: true, age: true, interlock: false, cap, tol: {}, minN: 30 }, []);
    assert.equal(sum(r.rows.slice(0, 10).map(x => x.target)), m.rows[0].target);
    bands.forEach((b, i) => assert.equal(r.rows[i].target + r.rows[i + 10].target, m.rows[2 + i].target)); }
}
// tolerance
assert.deepEqual(Q.range(0.5, 2000, 1000, 3, null), { min: 940, max: 1060 });
assert.deepEqual(Q.range(0.1, 2000, 200, 3, 20), { min: 160, max: 240 });
// pooling: Canada at 1% and 5%, checked by hand earlier
const can = X.Region.CAN.rows;
assert.deepEqual(Q.suggestPool(can, 1).names.sort(), ['Northwest Territories', 'Nunavut', 'Prince Edward Island', 'Yukon']);
assert.equal(Q.suggestPool(can, 5).names.length, 6);
const pooled = Q.applyPools(can, [{ name: 'North', members: ['Yukon', 'Nunavut', 'Northwest Territories'] }]);
assert.equal(pooled.length, 11); assert.equal(sum(pooled.map(r => r.w)), sum(can.map(r => r[1])));
// pasted tables
const fc = s => P.find(p => p.name.toLowerCase() === s.trim().toLowerCase());
assert.deepEqual(Q.parseTable('Region, Population\nBihar, 13,22,65,000\nGoa\t1599000', fc).rows.map(r => [r.name, r.value]), [['Bihar', 132265000], ['Goa', 1599000]]);
assert.deepEqual(Q.parseTable('Aysén 100.745\nBiobío 1.613.059').rows.map(r => r.value), [100745, 1613059]);
assert.deepEqual(Q.parseTable('Primary; 32,5%\nTertiary: 12.5').rows.map(r => r.value), [32.5, 12.5]);
assert.deepEqual(Q.parseTable('Chile, Primary or less, 20\nIndia\tTertiary\t14', fc).rows, [{ iso: 'CHL', name: 'Primary or less', value: 20 }, { iso: 'IND', name: 'Tertiary', value: 14 }]);
console.log('All tests passed:', P.length, 'countries,', checks, 'quota rows checked.');
const show = (i, n) => { const r = Q.country(by(i), n, bands, { sex: true, age: true, cap: 20, tol: {}, minN: 30 }, []); console.log(i, Math.round(r.pop), r.rows.map(x => x.label + ':' + x.target + ' [' + x.min + '-' + x.max + ']').join('  ')); };
if (process.argv[2]) ['IND', 'CHL', 'NAM'].forEach(i => show(i, 2000));
