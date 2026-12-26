// Quota engine: plain functions, no page code, so the same file runs in the browser and in Node tests.
var Quota = (function () {
  // Age bands. The list must cover the reference population with no gaps or overlaps.
  function parseBands(text, from, to) {
    const out = [];
    for (const raw of text.split(/[,;\n]+/)) {
      const t = raw.trim(); if (!t) continue;
      let m;
      if ((m = t.match(/^(\d+)\s*(?:-|–|to)\s*(\d+)$/))) out.push({ lo: +m[1], hi: +m[2] });
      else if ((m = t.match(/^(\d+)\s*\+$/))) out.push({ lo: +m[1], hi: null });
      else if ((m = t.match(/^(\d+)$/))) out.push({ lo: +m[1], hi: +m[1] });
      else throw new Error('"' + t + '" is not an age band. Write bands like 18-24, 25-29, 65+.');
    }
    if (!out.length) throw new Error('Enter at least one age band.');
    let next = from;
    out.forEach((b, i) => {
      if (b.hi !== null && b.hi < b.lo) throw new Error('Band ' + b.lo + '-' + b.hi + ' runs backwards.');
      if (b.lo !== next) throw new Error(b.lo > next ? (b.lo - 1 > next ? 'Ages ' + next + ' to ' + (b.lo - 1) + ' are' : 'Age ' + next + ' is') + ' not in any band.' : 'Age ' + b.lo + ' is in two bands, or is below your lowest age.');
      if (b.hi === null && i < out.length - 1) throw new Error('Only the last band can be open-ended.');
      next = b.hi === null ? null : b.hi + 1;
    });
    const last = out[out.length - 1];
    if (to === null && last.hi !== null) throw new Error('The last band stops at ' + last.hi + ', but your population has no upper age. End with ' + (last.hi + 1) + '+.');
    if (to !== null && last.hi !== to) throw new Error('The bands should end at ' + to + ', your highest age.');
    return out.map(b => ({ lo: b.lo, hi: b.hi, label: b.hi === null ? b.lo + '+' : b.lo === b.hi ? '' + b.lo : b.lo + '-' + b.hi }));
  }
  function presetBands(kind, from, to) {
    const cuts = { five: [20, 25, 30, 35, 40, 45, 50, 55, 60, 65], ten: [25, 35, 45, 55, 65], broad: [35, 55] }[kind];
    let c = cuts.filter(a => a > from && (to === null || a <= to));
    if (c.length && c[0] - from < 3) c = c.slice(1);           // 18-24, not 18-19 then 20-24
    const lows = [from, ...c];
    return lows.map((lo, i) => i < lows.length - 1 ? lo + '-' + (lows[i + 1] - 1) : to === null ? lo + '+' : lo + '-' + to).join(', ');
  }
  function sumAges(arr, b) { let s = 0; for (let a = b.lo; a <= (b.hi === null ? 100 : Math.min(b.hi, 100)); a++) s += arr[a] || 0; return s; }

  // Whole numbers that add up to n, in proportion to the weights. Webster (Sainte-Lague) divisor
  // method: raising n never lowers any group's number.
  function webster(weights, n) {
    const seats = weights.map(() => 0), total = weights.reduce((a, b) => a + b, 0);
    if (!(total > 0)) return seats;
    let left = n;
    weights.forEach((w, i) => { seats[i] = Math.max(0, Math.floor(w / total * n) - 1); left -= seats[i]; });
    while (left-- > 0) {
      let best = -1, bq = -1;
      weights.forEach((w, i) => { const q = w / (seats[i] + 0.5); if (w > 0 && q > bq) { bq = q; best = i; } });
      seats[best]++;
    }
    return seats;
  }
  // Sex-by-age cells that agree with both sets of totals.
  function interlock(f, m, ageT, femaleT) {
    const x = ageT.map((t, i) => (f[i] + m[i]) > 0 ? t * f[i] / (f[i] + m[i]) : 0);
    const F = x.map(Math.floor);
    let gap = femaleT - F.reduce((a, b) => a + b, 0);
    while (gap !== 0) {
      const s = Math.sign(gap); let best = -1, bv = -Infinity;
      x.forEach((v, i) => { const nv = F[i] + s; if (nv < 0 || nv > ageT[i]) return; const e = s * (v - F[i]); if (e > bv) { bv = e; best = i; } });
      if (best < 0) break;
      F[best] += s; gap -= s;
    }
    return { F, M: ageT.map((t, i) => t - F[i]) };
  }
  // Allowed range around the exact target: tol points of n, but never more than cap% of the group's own target.
  function range(share, n, target, tol, cap) {
    const exact = share * n;
    let w = tol / 100 * n;
    if (cap !== null) w = Math.min(w, cap / 100 * exact);
    const lo = Math.max(0, Math.ceil(exact - w - 1e-9)), hi = Math.min(n, Math.floor(exact + w + 1e-9));
    return { min: Math.min(lo, target), max: Math.max(hi, target) };
  }
  // The smallest K categories whose combined share is at most pct. Fewer than two is no pool.
  function suggestPool(rows, pct) {
    const total = rows.reduce((s, r) => s + r[1], 0), sorted = rows.slice().sort((a, b) => a[1] - b[1]);
    const names = []; let sum = 0;
    for (const [name, v] of sorted) { if ((sum + v) / total * 100 > pct + 1e-9) break; sum += v; names.push(name); }
    return names.length >= 2 && names.length < rows.length ? { names, share: sum / total } : null;
  }
  function applyPools(rows, pools) {
    const inPool = {}; (pools || []).forEach((p, i) => p.members.forEach(m => { inPool[m] = i; }));
    const out = rows.filter(r => !(r[0] in inPool)).map(r => ({ label: r[0], members: null, w: r[1] }));
    (pools || []).forEach(p => {
      const got = rows.filter(r => p.members.includes(r[0]));
      if (got.length) out.push({ label: p.name, members: got.map(r => r[0]), w: got.reduce((s, r) => s + r[1], 0) });
    });
    return out;
  }
  // One country. extras: [{dim, rows, pools}]. Returns one flat list of quota rows.
  function country(pop, n, bands, opt, extras) {
    const f = bands.map(b => sumAges(pop.f, b)), m = bands.map(b => sumAges(pop.m, b));
    const F = f.reduce((a, b) => a + b, 0), M = m.reduce((a, b) => a + b, 0), T = F + M;
    const cap = opt.cap, tol = d => (opt.tol[d] === undefined ? 3 : opt.tol[d]);
    const rows = [];
    const add = (dim, label, w, tot, target, members) => {
      const share = tot > 0 ? w / tot : 0;
      rows.push(Object.assign({ dim, label, members: members || null, pop: w, share, target, small: w > 0 && target < opt.minN }, range(share, n, target, tol(dim), cap)));
    };
    const sexT = webster([F, M], n), age = bands.map((b, i) => f[i] + m[i]), ageT = webster(age, n);
    if (opt.interlock && opt.sex && opt.age) {
      const c = interlock(f, m, ageT, sexT[0]);
      bands.forEach((b, i) => add('Sex by age', 'Female ' + b.label, f[i], T, c.F[i]));
      bands.forEach((b, i) => add('Sex by age', 'Male ' + b.label, m[i], T, c.M[i]));
    } else {
      if (opt.sex) { add('Sex', 'Female', F, T, sexT[0]); add('Sex', 'Male', M, T, sexT[1]); }
      if (opt.age) bands.forEach((b, i) => add('Age', b.label, age[i], T, ageT[i]));
    }
    (extras || []).forEach(e => {
      const g = applyPools(e.rows, e.pools), tot = g.reduce((s, r) => s + r.w, 0), t = webster(g.map(r => r.w), n);
      g.forEach((r, i) => add(e.dim, r.label, r.w, tot, t[i], r.members));
    });
    return { pop: T, rows };
  }
  // Pasted tables: "category, number" or "country, category, number", with commas, tabs or semicolons.
  function parseTable(text, findCountry) {
    const lines = text.split(/\n/).map(s => s.trim()).filter(Boolean), out = [], bad = [];
    const hit = lines.map(l => l.match(/^(.*?)\s*[\t;,:|]\s*([\d][\d.,\s]*?)\s*%?$/) || l.match(/^(.*?\D)\s+([\d][\d.,]*)\s*%?$/));
    const dots = hit.some(h => h && /^\d{1,3}(\.\d{3}){2,}$/.test(h[2]));
    hit.forEach((h, i) => {
      if (!h || !h[1].trim()) { if (!(i === 0 && !/\d/.test(lines[i]))) bad.push(lines[i]); return; }
      let v = h[2].replace(/\s/g, '');
      if (dots) v = v.replace(/\./g, '').replace(',', '.');
      else if (/^\d+,\d{1,2}$/.test(v)) v = v.replace(',', '.');
      else v = v.replace(/,/g, '');
      const num = Number(v); if (!isFinite(num)) { bad.push(lines[i]); return; }
      let name = h[1].trim().replace(/^"|"$/g, ''), iso = null;
      const p = name.match(/^(.*?)\s*[\t;,|]\s*(.+)$/), c = p && findCountry && findCountry(p[1]);
      if (c) { iso = c.iso; name = p[2].trim(); }
      out.push({ iso, name, value: num });
    });
    return { rows: out, bad };
  }
  // CSV with quoted fields. Returns one object per row, keyed by the header.
  function csv(text) {
    const rows = [[]]; let f = '', q = false;
    const t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { rows[rows.length - 1].push(f); f = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(f); f = ''; rows.push([]); }
      else f += c;
    }
    rows[rows.length - 1].push(f);
    const head = rows.shift().map(h => h.trim().toLowerCase());
    return rows.filter(r => r.some(x => x.trim() !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }
  // A characteristic file: iso3, category, value, and optionally year, note, source, url, ages, label, grouping, level2, level2_name, level3, level3_name.
  // Rows for codes that are not countries here (regional aggregates, say) are skipped.
  function characteristic(text, isCountry) {
    const tables = {}, problems = [], rows = csv(text);
    for (const c of ['iso3', 'category', 'value']) if (!rows.length || !(c in rows[0])) return { tables, problems: ['it needs a column named "' + c + '"'] };
    rows.forEach((r, i) => {
      const iso = r.iso3.toUpperCase(); if (!isCountry(iso)) return;
      const v = Number(r.value.replace(/,/g, ''));
      if (r.value === '' || !(v >= 0)) { problems.push('row ' + (i + 2) + ' (' + iso + ', ' + r.category + ') has no usable number'); return; }
      const t = tables[iso] || (tables[iso] = { rows: [], year: '', note: '', source: '', url: '', ages: '', label: '', grouping: '', levels: [] });
      if (t.rows.some(x => x[0] === r.category)) { problems.push('row ' + (i + 2) + ' repeats ' + iso + ', ' + r.category); return; }
      t.rows.push([r.category, v]);
      // level2 and level3 put the category in a larger unit, such as a state in a census region
      [2, 3].forEach((k, j) => { if (r['level' + k]) (t.levels[j] = t.levels[j] || { label: r['level' + k + '_name'], of: {} }).of[r.category] = r['level' + k]; });
      for (const k of ['year', 'note', 'source', 'url', 'ages', 'label', 'grouping']) if (r[k] && !t[k]) t[k] = r[k];
    });
    for (const iso of Object.keys(tables)) if (tables[iso].rows.length < 2 || !tables[iso].rows.some(r => r[1] > 0)) { problems.push(iso + ' has fewer than two categories'); delete tables[iso]; }
    return { tables, problems };
  }
  return { csv, characteristic, parseBands, presetBands, webster, interlock, range, suggestPool, applyPools, country, parseTable };
})();
if (typeof module !== 'undefined') module.exports = Quota;
