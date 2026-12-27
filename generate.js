/* Makes an invented STR case from a code. The same code always gives the same case, with its answer key.
   No dependencies, no network. Loaded as a classic script so index.html also works from disk (file://).

   Peak heights: expected height = DNA per person x RFU_PER_NG x exp(-degradation x length), and
   log10(observed / expected) is normal with variance SPREAD / expected, so small peaks vary more.
   RFU_PER_NG, SPREAD, the degradation rates and the artefact rates are choices, not measurements. */
globalThis.Cases = (() => {
  'use strict';
  const { loci: LOCI, standard: STANDARD } = globalThis.Kit;
  const RFU_PER_NG = 4000; // height of one heterozygous allele from 1 ng
  const SPREAD = 8;
  const AT = 175; // peak call threshold in Ludeman 2018
  const ST = 600; // above this, losing the partner of a heterozygote is rare in this model (see test.js)
  const WIDTH = 0.3; // standard deviation of a peak, in bp
  const SETTINGS = {
    donors: [1, 2, 3],
    ratio: { 1: [[1], [1], [1], [1]], 2: [[1, 1], [2, 1], [4, 1], [9, 1]], 3: [[1, 1, 1], [3, 2, 1], [5, 2, 1], [10, 5, 1]] },
    dna: [1.5, 1, 0.5, 0.25, 0.1, 0.05], // ng
    degradation: [0, 0.004, 0.012], // per bp
    artefacts: [false, true],
  };
  const SIZES = [3, 4, 6, 3, 2]; // number of choices per setting, in the order donors, ratio, dna, degradation, artefacts
  const CUSTOM = SIZES.reduce((a, b) => a * b);
  const LEVELS = [ // choices per setting that a level draws from; a repeated choice is more likely
    [[0, 0, 1], [1, 2], [1], [0], [0]],
    [[0, 1, 1, 1], [0, 1, 2, 3], [1, 2], [0, 1], [1]],
    [[1, 1, 2, 2], [0, 1, 2, 3], [1, 2, 3, 4], [0, 1, 2], [1]],
  ];

  // ---------- random numbers and case codes ----------

  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return h >>> 0; }
  function generator(seed) { // mulberry32
    let a = seed;
    const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
    return { next, pick, normal };
  }
  const DIGITS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, so a code can be read aloud
  const digits = (n, count) => Array.from({ length: count }, (_, i) => DIGITS[(n >>> (5 * (count - 1 - i))) & 31]).join('');
  /** mode: a level (0, 1, 2) or five setting indexes. The code hides the mode, because it gives answers away. */
  function makeCode(mode, random = Math.random) {
    const number = Array.isArray(mode) ? mode.reduce((n, v, i) => n * SIZES[i] + v, 0) : CUSTOM + mode;
    const seed = digits(Math.floor(random() * 2 ** 25), 5);
    return `${digits((number ^ hash(seed)) & 1023, 2)}${seed.slice(0, 1)}-${seed.slice(1)}`;
  }
  /** Returns the clean code and its mode, or null when this cannot be a case code. */
  function readCode(text) {
    const s = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (s.length !== 7 || [...s].some((c) => !DIGITS.includes(c))) return null;
    let number = ((DIGITS.indexOf(s[0]) * 32 + DIGITS.indexOf(s[1])) ^ hash(s.slice(2))) & 1023;
    const code = `${s.slice(0, 3)}-${s.slice(3)}`;
    if (number >= CUSTOM) return number < CUSTOM + LEVELS.length ? { code, level: number - CUSTOM } : null;
    const choice = [];
    for (let i = SIZES.length - 1; i >= 0; i--) { choice[i] = number % SIZES[i]; number = Math.floor(number / SIZES[i]); }
    return { code, choice };
  }

  // ---------- alleles ----------

  const nt = (locus, allele) => { const [whole, rest = 0] = allele.split('.').map(Number); return whole * locus.unit + rest; };
  const named = (locus, n) => { const rest = n % locus.unit; return `${Math.floor(n / locus.unit)}${rest ? '.' + rest : ''}`; };
  function sizeOf(locus, allele) {
    if (allele in locus.ladder) return locus.ladder[allele];
    const n = nt(locus, allele); // a variant that is not in the ladder: count from the nearest one that is
    const near = Object.keys(locus.ladder).reduce((a, b) => (Math.abs(nt(locus, b) - n) < Math.abs(nt(locus, a) - n) ? b : a));
    return Math.round(100 * (locus.ladder[near] + n - nt(locus, near))) / 100;
  }
  const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const sorted = (alleles) => [...alleles].sort((a, b) => Number(a) - Number(b) || order(a, b));

  function draw(rng, freq) {
    const list = Object.entries(freq).sort((a, b) => Number(a[0]) - Number(b[0]));
    let x = rng.next() * list.reduce((s, [, f]) => s + f, 0);
    for (const [allele, f] of list) if ((x -= f) < 0) return allele;
    return list.at(-1)[0];
  }
  /** Genotype per locus: two alleles, one for a man at a Y marker, none for a woman there. */
  function person(rng) {
    const male = rng.next() < 0.5;
    return Object.fromEntries(LOCI.map((l) => {
      if (l.name === 'AMEL') return [l.name, male ? ['X', 'Y'] : ['X', 'X']];
      if (l.name === 'DYS391' || l.name === 'Yindel') return [l.name, male ? [draw(rng, l.freq)] : []];
      return [l.name, sorted([draw(rng, l.freq), draw(rng, l.freq)])];
    }));
  }

  // ---------- one case ----------

  function make(text) {
    const read = readCode(text);
    if (!read) return null;
    const rng = generator(hash('case 1 ' + read.code));
    const choice = read.choice ?? LEVELS[read.level].map((options) => rng.pick(options));
    const count = SETTINGS.donors[choice[0]], ratio = SETTINGS.ratio[count][choice[1]];
    const dna = SETTINGS.dna[choice[2]], degradation = SETTINGS.degradation[choice[3]], artefacts = SETTINGS.artefacts[choice[4]];
    const total = ratio.reduce((a, b) => a + b);
    const donors = ratio.map((part) => ({ part, share: part / total, genotype: person(rng) }));

    const peaks = new Map();
    const at = (locus, allele) => {
      const key = `${locus.name} ${allele}`;
      if (!peaks.has(key)) peaks.set(key, { locus: locus.name, allele, dye: locus.dye, bp: sizeOf(locus, allele), donors: donors.map(() => 0), stutter: [], kind: null, extra: 0 });
      return peaks.get(key);
    };
    const spread = (expected) => expected * 10 ** (rng.normal() * Math.sqrt(SPREAD / Math.max(expected, 1)));
    for (const locus of LOCI) {
      const efficiency = 10 ** (rng.normal() * 0.05); // loci never amplify equally well
      const heights = new Map(); // allele -> summed height, the parent of its stutter
      donors.forEach((d, i) => {
        for (const allele of new Set(d.genotype[locus.name])) {
          const copies = d.genotype[locus.name].filter((a) => a === allele).length, bp = sizeOf(locus, allele);
          const h = spread(copies * dna * d.share * RFU_PER_NG * efficiency * Math.exp(-degradation * (bp - 80)));
          at(locus, allele).donors[i] += h;
          heights.set(allele, (heights.get(allele) ?? 0) + h);
        }
      });
      for (const [allele, h] of heights) {
        for (const [type, step] of [['back', -locus.unit], ['fwd', locus.unit], ['half', -2]]) {
          if (!locus[type]) continue;
          const [mean, sd] = locus[type];
          const height = (h * Math.max(mean * 0.3, mean + sd * rng.normal())) / 100;
          at(locus, named(locus, nt(locus, allele) + step)).stutter.push({ type, from: allele, height });
        }
      }
    }
    const extra = (kind, dye, bp, height, more = {}) => {
      if (bp < 72 || bp > 448 || [...peaks.values()].some((p) => p.dye === dye && Math.abs(p.bp - bp) < 0.95 && heightOf(p) > 30)) return;
      const locus = LOCI.find((l) => l.dye === dye && Object.keys(l.ladder).some((a) => Math.abs(l.ladder[a] - bp) <= 0.5));
      const allele = locus ? Object.keys(locus.ladder).find((a) => Math.abs(locus.ladder[a] - bp) <= 0.5) : 'OL'; // OL: off-ladder
      peaks.set(`${kind} ${dye} ${bp}`, { locus: locus?.name ?? null, allele, dye, bp, donors: donors.map(() => 0), stutter: [], kind, extra: height, ...more });
    };
    if (artefacts) {
      for (const p of [...peaks.values()].filter((q) => heightOf(q) > 3000)) {
        if (rng.next() < 0.2) extra('pullup', p.dye + (p.dye === 4 || (p.dye && rng.next() < 0.5) ? -1 : 1), p.bp, heightOf(p) * (0.03 + 0.03 * rng.next()), { from: `${p.locus} ${p.allele}` });
      }
      if (rng.next() < 0.5) { const bp = Math.round((90 + 330 * rng.next()) * 10) / 10, h = 250 + 700 * rng.next(); for (let d = 0; d < 5; d++) extra('spike', d, bp, h * (0.7 + 0.6 * rng.next())); }
      for (let left = Math.exp(-0.6), u = rng.next(); u > left; u *= rng.next()) { // on average 0.6 drop-in alleles
        const locus = rng.pick(LOCI.filter((l) => l.back && l.name !== 'DYS391')), allele = draw(rng, locus.freq);
        extra('dropin', locus.dye, sizeOf(locus, allele), AT - 60 * Math.log(1 - rng.next()), { locus: locus.name, allele });
      }
    }

    const all = [...peaks.values()].map((p) => ({ ...p, height: Math.round(heightOf(p)) })).sort((a, b) => a.dye - b.dye || a.bp - b.bp);
    const called = all.filter((p) => p.height >= AT);
    called.forEach((p) => { p.accept = accept(p); });
    const seen = new Set(called.filter((p) => p.locus).map((p) => `${p.locus} ${p.allele}`));
    const missing = (genotype) => LOCI.filter((l) => genotype[l.name].some((a) => !seen.has(`${l.name} ${a}`))).map((l) => l.name);
    donors.forEach((d) => { d.missing = LOCI.flatMap((l) => [...new Set(d.genotype[l.name])].filter((a) => !seen.has(`${l.name} ${a}`)).map((a) => `${l.name} ${a}`)); });

    // Three known people: usually at least one of them left DNA, sometimes nobody did.
    const known = rng.next() < 0.15 ? 0 : 1 + Math.floor(rng.next() * Math.min(count, 3));
    const chosen = donors.map((_, i) => [rng.next(), i]).sort((a, b) => a[0] - b[0]).slice(0, known).map(([, i]) => i);
    const references = [0, 1, 2].map((i) => (i < known ? { donor: chosen[i], genotype: donors[chosen[i]].genotype } : { donor: null, genotype: person(rng) }))
      .map((r) => [rng.next(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => ({ ...r, missing: missing(r.genotype) }));
    // What the allele count alone proves; homozygotes, shared alleles and drop-out can hide a person.
    const perLocus = LOCI.map((l) => Math.ceil(called.filter((p) => p.locus === l.name && p.donors.some((h) => h > 0)).length / (l.name === 'DYS391' ? 1 : 2)));
    return { code: read.code, count, ratio, dna, degradation: choice[3], artefacts, donors, references, atLeast: Math.max(1, ...perLocus), all, peaks: called };
  }
  const heightOf = (p) => p.donors.reduce((a, b) => a + b, 0) + p.stutter.reduce((s, x) => s + x.height, 0) + p.extra;
  /** Which labels are right for a peak. Two are right when it holds a small allele under more stutter, or a drop-in allele. */
  function accept(p) {
    if (p.kind === 'dropin') return ['allele', 'artefact'];
    if (p.kind) return ['artefact'];
    const donor = p.donors.reduce((a, b) => a + b, 0), stutter = p.stutter.reduce((s, x) => s + x.height, 0);
    return donor === 0 ? ['stutter'] : stutter > donor ? ['allele', 'stutter'] : ['allele'];
  }
  /** What a student can work out from the peaks alone: the height as a share of the peaks that could have made it as stutter. */
  function asStutter(c, p) {
    const locus = LOCI.find((l) => l.name === p.locus);
    if (!locus || p.allele === 'OL') return [];
    return [['back', locus.unit], ['fwd', -locus.unit], ['half', 2]].flatMap(([type, step]) => {
      if (!locus[type]) return [];
      const parent = c.peaks.find((q) => q.locus === p.locus && q.allele === named(locus, nt(locus, p.allele) + step));
      return parent && parent.height > p.height ? [{ type, from: parent.allele, percent: (100 * p.height) / parent.height, limit: locus[type][2] }] : [];
    });
  }

  // ---------- the trace ----------

  /** Adds bell-shaped peaks to y; x turns a size in bp into an index, width is in index units. */
  function bells(y, peaks, x, perBp) {
    for (const p of peaks) {
      const mid = x(p.bp), w = (p.kind === 'spike' ? WIDTH / 3 : WIDTH) * perBp;
      for (let i = Math.max(0, Math.ceil(mid - 5 * w)); i <= Math.min(y.length - 1, mid + 5 * w); i++) y[i] += p.height * Math.exp(-0.5 * ((i - mid) / w) ** 2);
    }
    return y;
  }
  const FROM = 60, TO = 460, STEP = 0.1; // the drawn range, in bp
  function lanes(c) {
    const rng = generator(hash('noise ' + c.code));
    return Kit.dyes.map((_, d) => bells(Float32Array.from({ length: Math.round((TO - FROM) / STEP) + 1 }, () => 5 + 5 * Math.abs(rng.normal())), c.all.filter((p) => p.dye === d), (bp) => (bp - FROM) / STEP, 1 / STEP));
  }

  // ---------- .fsa files (ABIF: big-endian, 28-byte directory entries) ----------

  const scanOf = (bp) => 1500 + 12 * (bp - 60) + 0.002 * (bp - 60) ** 2; // a slight curve, so software has to use the size standard
  const ascii = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
  const bytes16 = (list) => { const dv = new DataView(new ArrayBuffer(2 * list.length)); list.forEach((v, i) => dv.setInt16(2 * i, v)); return new Uint8Array(dv.buffer); };
  function writeAbif(tags) {
    const list = [...tags].sort((a, b) => order(a.name, b.name) || a.num - b.num);
    const body = list.reduce((s, t) => s + (t.data.length > 4 ? t.data.length : 0), 128);
    const out = new Uint8Array(body + 28 * list.length), dv = new DataView(out.buffer);
    const entry = (at, name, num, type, esize, n, size) => { out.set(ascii(name), at); dv.setInt32(at + 4, num); dv.setInt16(at + 8, type); dv.setInt16(at + 10, esize); dv.setInt32(at + 12, n); dv.setInt32(at + 16, size); };
    out.set(ascii('ABIF')); dv.setInt16(4, 101);
    entry(6, 'tdir', 1, 1023, 28, list.length, 28 * list.length); dv.setInt32(26, body);
    let end = 128;
    list.forEach((t, i) => {
      const at = body + 28 * i;
      entry(at, t.name, t.num, t.type, t.esize, t.data.length / t.esize, t.data.length);
      if (t.data.length <= 4) out.set(t.data, at + 20);
      else { dv.setInt32(at + 20, end); out.set(t.data, end); end += t.data.length; }
    });
    return out;
  }
  function fsa(name, peaks, well) {
    const rng = generator(hash('fsa ' + name)), length = Math.round(scanOf(TO)) + 600;
    const channel = (list) => bytes16(Array.from(bells(Float64Array.from({ length }, () => 5 * rng.normal()), list, scanOf, 12.8), (v) => Math.round(Math.min(32000, v))));
    const word = (tag, num, s) => ({ name: tag, num, type: 18, esize: 1, data: new Uint8Array([s.length, ...ascii(s)]) });
    const short = (tag, num, v) => ({ name: tag, num, type: 4, esize: 2, data: bytes16([v]) });
    const standard = STANDARD.map((bp) => ({ bp, height: 1200 }));
    return writeAbif([
      ...Kit.dyes.map((_, d) => ({ name: 'DATA', num: d < 4 ? d + 1 : 106, type: 4, esize: 2, data: channel(peaks.filter((p) => p.dye === d)) })),
      { name: 'DATA', num: 105, type: 4, esize: 2, data: channel(standard) }, // dye 5 is the size standard, dye 6 the purple one
      ...['6-FAM', 'VIC', 'NED', 'TAZ', 'LIZ', 'SID'].map((s, i) => word('DyeN', i + 1, s)),
      short('Dye#', 1, 6), short('LANE', 1, 1), short('Scal', 1, 1),
      word('SpNm', 1, name), word('SMPL', 1, name), word('StdF', 1, 'GS600LIZ'), word('TUBE', 1, well),
      word('CMNT', 1, 'INVENTED PRACTICE DATA, NOT A REAL SAMPLE. STR Practice Cases.'),
    ]);
  }
  const sampleFile = (c) => fsa(`PRACTICE_${c.code}`, c.all, 'A01');
  const ladderFile = () => fsa('PRACTICE_Ladder', LOCI.flatMap((l) => Object.values(l.ladder).map((bp) => ({ dye: l.dye, bp, height: 1500 }))), 'B01');

  // ---------- zip (stored, no compression) ----------

  function crc32(u8) {
    let c = ~0;
    for (const v of u8) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return ~c >>> 0;
  }
  function zip(files) {
    const parts = [], dir = [];
    let at = 0, dirSize = 0;
    for (const { name, data } of files) {
      const nm = new TextEncoder().encode(name), local = new DataView(new ArrayBuffer(30)), central = new DataView(new ArrayBuffer(46));
      // version 2.0, UTF-8 names, stored, 1 January 1980
      const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [nm.length, 2]];
      const put = (dv, o) => common.forEach(([v, s]) => { s === 2 ? dv.setUint16(o, v, true) : dv.setUint32(o, v, true); o += s; });
      local.setUint32(0, 0x04034b50, true); put(local, 4);
      central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); put(central, 6); central.setUint32(42, at, true);
      parts.push(new Uint8Array(local.buffer), nm, data);
      dir.push(new Uint8Array(central.buffer), nm);
      at += 30 + nm.length + data.length; dirSize += 46 + nm.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, dirSize, true); end.setUint32(16, at, true);
    return [...parts, ...dir, new Uint8Array(end.buffer)];
  }

  return { AT, ST, FROM, TO, STEP, SETTINGS, makeCode, readCode, make, asStutter, sizeOf, lanes, sampleFile, ladderFile, zip };
})();
