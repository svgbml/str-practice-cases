// node --test
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
require('./data.js');
require('./generate.js');
const { AT, ST, SETTINGS, makeCode, readCode, make, asStutter, sizeOf, lanes, sampleFile, ladderFile, zip } = globalThis.Cases;
const { loci, standard } = globalThis.Kit;
const locus = (name) => loci.find((l) => l.name === name);
let n = 1;
const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
const many = (mode, count) => Array.from({ length: count }, () => make(makeCode(mode, random)));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const donated = (p) => p.donors.reduce((a, b) => a + b, 0);

test('a code gives the same case every time, and this version keeps old codes working', () => {
  const code = makeCode(2, random);
  assert.deepEqual(make(code), make(` ${code.toLowerCase().replace('-', '')} `));
  // Changing the generator changes every case that a teacher has handed out. Only do that in a new major version.
  const total = (c) => [c.peaks.length, c.peaks.reduce((s, p) => s + p.height, 0), c.references.map((r) => r.genotype.SE33.join()).join(' ')];
  assert.deepEqual([total(make('EB0-0191')), total(make('B3F-0860'))], [[58, 118725, '21.2,27.2 17,28.2 14.2,22'], [76, 114846, '20.2,27.2 15,20 14,30.2']]);
});

test('codes keep their settings and nonsense is refused', () => {
  for (let i = 0; i < 300; i++) {
    const choice = [3, 4, 6, 3, 2].map((s) => Math.floor(random() * s));
    assert.deepEqual(readCode(makeCode(choice, random)).choice, choice);
    assert.equal(readCode(makeCode(i % 3, random)).level, i % 3);
  }
  for (const bad of ['', 'ABC', 'ABC-DEFGH', '???-????']) assert.equal(readCode(bad), null);
});

test('published data is complete and sizes follow the repeat length', () => {
  assert.equal(loci.length, 24);
  for (const l of loci) {
    if (l.freq) assert.ok(Math.abs(Object.values(l.freq).reduce((a, b) => a + b) - 1) < 0.003, l.name);
    for (const a of Object.keys(l.freq ?? {})) assert.ok(sizeOf(l, a) > 60 && sizeOf(l, a) < 460, `${l.name} ${a}`);
    if (l.name !== 'AMEL' && l.name !== 'Yindel') {
      for (const a of Object.keys(l.ladder)) { // each ladder allele, sized as if it were missing from the ladder
        const { [a]: size, ...rest } = l.ladder;
        assert.ok(Math.abs(sizeOf({ ...l, ladder: rest }, a) - size) < 0.7, `${l.name} ${a}`);
      }
    }
  }
  assert.ok(Math.abs(sizeOf(locus('D12S391'), '17.3') - 231.5) < 1);
  // The order on the gel is part of recognising the kit.
  const inDye = (d) => loci.filter((l) => l.dye === d).sort((a, b) => Object.values(a.ladder)[0] - Object.values(b.ladder)[0]).map((l) => l.name).join(' ');
  assert.equal(inDye(0), 'D3S1358 vWA D16S539 CSF1PO TPOX');
  assert.equal(inDye(2), 'D2S441 D19S433 TH01 FGA');
});

test('one person, 1 ng: complete profile, balanced, stutter as published', () => {
  const cases = many([0, 0, 1, 0, 0], 300), balance = [], ratios = { back: {}, fwd: {}, half: {} };
  for (const c of cases) {
    assert.deepEqual(c.donors[0].missing, []);
    for (const l of loci) {
      const [a, b] = c.all.filter((p) => p.locus === l.name && donated(p) > 0).map(donated);
      if (b) balance.push(Math.min(a, b) / Math.max(a, b));
    }
    for (const p of c.all) for (const s of p.stutter) {
      const parent = c.all.find((q) => q.locus === p.locus && q.allele === s.from);
      (ratios[s.type][p.locus] ??= []).push((100 * s.height) / donated(parent));
    }
  }
  assert.ok(mean(balance) > 0.8 && mean(balance) < 0.95, `balance ${mean(balance)}`); // Ludeman 2018: above 80%
  for (const [type, found] of Object.entries(ratios)) for (const [name, list] of Object.entries(found)) {
    assert.ok(Math.abs(mean(list) - locus(name)[type][0]) < 0.45, `${type} ${name} ${mean(list)}`);
  }
  assert.deepEqual(Object.keys(ratios.fwd), ['D22S1045']);
  assert.deepEqual(Object.keys(ratios.half).sort(), ['D1S1656', 'SE33']);
});

test('above the stochastic threshold a lost partner is rare', () => {
  let alone = 0, lost = 0;
  for (const dna of [2, 3, 4, 5]) for (const c of many([0, 0, dna, 1, 0], 400)) for (const l of loci) {
    const pair = c.all.filter((p) => p.locus === l.name && donated(p) > 0);
    if (pair.length === 2 && Math.max(...pair.map((p) => p.height)) >= ST) { alone++; if (Math.min(...pair.map((p) => p.height)) < AT) lost++; }
  }
  assert.ok(alone > 2000 && lost / alone < 0.01, `${lost} of ${alone}`);
});

test('mixtures keep their ratio, little DNA drops out, degradation takes long fragments', () => {
  const share = mean(many([1, 2, 1, 0, 0], 200).map((c) => { const s = [0, 1].map((i) => c.all.reduce((t, p) => t + p.donors[i], 0)); return s[0] / s[1]; }));
  assert.ok(share > 3.6 && share < 4.5, `ratio ${share}`);
  const lost = (mode) => mean(many(mode, 100).map((c) => c.donors[0].missing.length));
  assert.ok(lost([0, 0, 5, 0, 0]) > 5);
  const c = many([0, 0, 1, 2, 0], 100), size = (from, to) => mean(c.flatMap((x) => x.all.filter((p) => donated(p) && p.bp > from && p.bp < to).map(donated)));
  assert.ok(size(300, 450) < 0.15 * size(70, 150));
});

test('the answer key agrees with the peaks', () => {
  const kinds = new Set();
  for (const c of [0, 1, 2].flatMap((level) => many(level, 200))) {
    assert.ok(c.atLeast <= c.count, c.code);
    assert.equal(c.references.length, 3);
    for (const p of c.peaks) {
      assert.ok(p.height >= AT && p.accept.length);
      if (p.kind) kinds.add(p.kind);
      const donor = c.donors.some((d) => p.locus && d.genotype[p.locus].includes(p.allele));
      if (!p.kind) assert.equal(p.accept.includes('allele'), donor, `${c.code} ${p.locus} ${p.allele}`);
    }
    for (const r of c.references) if (r.donor !== null) assert.equal(r.genotype, c.donors[r.donor].genotype);
    const seen = c.peaks.map((p) => `${p.dye} ${p.bp}`);
    assert.equal(new Set(seen).size, seen.length, `two peaks on one spot in ${c.code}`);
  }
  assert.deepEqual([...kinds].sort(), ['dropin', 'pullup', 'spike']);
});

test('innocent people hardly ever fit a good single-source trace', () => {
  for (const c of many([0, 0, 1, 0, 0], 200)) for (const r of c.references) assert.ok(r.donor === null ? r.missing.length > 8 : r.missing.length === 0, c.code);
});

test('stutter shares point to the parent peak', () => {
  const c = many([0, 0, 1, 0, 0], 1)[0], p = c.peaks.find((q) => q.accept[0] === 'stutter');
  assert.ok(asStutter(c, p).some((s) => s.from === p.stutter[0].from && s.percent < 30));
});

function readAbif(u8) {
  const dv = new DataView(u8.buffer), text = (a, b) => String.fromCharCode(...u8.subarray(a, b)), tags = {};
  assert.equal(text(0, 4), 'ABIF');
  for (let i = 0; i < dv.getInt32(18); i++) {
    const at = dv.getInt32(26) + 28 * i, size = dv.getInt32(at + 16), where = size <= 4 ? at + 20 : dv.getInt32(at + 20);
    tags[text(at, at + 4) + dv.getInt32(at + 4)] = dv.getInt16(at + 8) === 4 ? Array.from({ length: size / 2 }, (_, k) => dv.getInt16(where + 2 * k)) : text(where + 1, where + size);
  }
  return tags;
}
const tops = (y, min) => y.flatMap((v, i) => (v >= min && v >= y[i - 1] && v > y[i + 1] && v === Math.max(...y.slice(i - 5, i + 6)) ? [i] : []));

test('.fsa files give the same sizes back through the size standard', () => {
  const c = many([0, 0, 1, 0, 0], 1)[0], file = readAbif(sampleFile(c)), marks = tops(file.DATA105, 600);
  assert.equal(marks.length, standard.length);
  assert.match(file.CMNT1, /NOT A REAL SAMPLE/);
  const sizeAt = (s) => { const i = Math.min(marks.length - 2, Math.max(0, marks.findLastIndex((m) => m <= s))); return standard[i] + ((s - marks[i]) / (marks[i + 1] - marks[i])) * (standard[i + 1] - standard[i]); };
  [1, 2, 3, 4, 106].forEach((num, dye) => {
    const found = tops(file['DATA' + num], AT + 40).map(sizeAt);
    for (const p of c.peaks.filter((q) => q.dye === dye && q.height > AT + 60)) assert.ok(found.some((bp) => Math.abs(bp - p.bp) < 0.25), `${p.locus} ${p.allele}`);
  });
  const ladder = readAbif(ladderFile()), blue = loci.filter((l) => l.dye === 0).reduce((s, l) => s + Object.keys(l.ladder).length, 0);
  assert.equal(tops(ladder.DATA1, 700).length, blue);
});

test('the drawn trace is as high as the peak list says', () => {
  const c = many([0, 0, 1, 0, 0], 1)[0], y = lanes(c), p = c.peaks.find((q) => q.locus === 'D3S1358' && q.accept[0] === 'allele');
  assert.ok(Math.abs(y[0][Math.round((p.bp - 60) * 10)] - p.height) < 60);
});

test('zip has the right checksum', () => {
  const data = new TextEncoder().encode('test'), out = Buffer.concat(zip([{ name: 'a.txt', data }]));
  assert.equal(out.readUInt32LE(14), zlib.crc32(data));
});

// ---------- the page and the updater ----------

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
const TEXT = new Function(`${read('text.js')}; return TEXT;`)();

test('version numbers are compared as numbers', () => {
  const { newer } = require('./updater.js');
  assert.ok(newer('1.10.0', '1.9.3') && !newer('1.0.0', '1.0.0') && !newer('0.9.9', '1.0.0'));
});

test('both languages are complete, and the page has every text and element that the code uses', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), html = read('index.html'), code = read('app.js') + read('updater.js');
  assert.deepEqual(Object.keys(TEXT.nl).sort(), Object.keys(TEXT.en).sort());
  for (const k of Object.keys(TEXT.nl)) assert.deepEqual(gaps(TEXT.nl[k]), gaps(TEXT.en[k]), k);
  for (const [, k] of (html + code).matchAll(/(?:data-ta?="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl, k);
  for (const [, id] of code.matchAll(/\$\('(\w+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('the build is one file that can only reach its own updates', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const built = read('dist/STR-Oefenzaken.html');
  assert.match(built, /default-src 'none'.*connect-src https:\/\/raw\.githubusercontent\.com\/svgbml\/str-practice-cases\/program\/;/);
  assert.doesNotMatch(built, /<script[^>]+src=|<link[^>]+href="(?!data:)/);
});
