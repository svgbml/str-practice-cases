'use strict';
const DYES = ['#1f5fae', '#137a35', '#a06a00', '#cc2b1d', '#7a3fa0']; // yellow is drawn as ochre, because yellow on white cannot be read
const MARKS = ['allele', 'stutter', 'artefact'];
const FULL = [70, 450];
const { AT, FROM, STEP, SETTINGS } = Cases;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const recall = (k) => { try { return localStorage.getItem('str-' + k); } catch { return null; } };
const remember = (k, v) => { try { localStorage.setItem('str-' + k, v); } catch { /* not remembered */ } };
let lang = recall('lang') || (navigator.language.startsWith('nl') ? 'nl' : 'en');
const fill = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const t = (key, vars) => fill(TEXT[lang][key], vars);
const number = (v, digits) => v.toLocaleString(lang, { useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits ?? 3 });
const letter = (i) => 'ABC'[i];

let zaak, traces, picked = null, view = [...FULL], tall = 1, dye = null; // dye: the one lane on screen, or null for all five
let work; // {marks: peak index -> label, count, verdicts, checked}: what the student filled in
// An update can change what a code makes; labels then belong to other peaks and are dropped.
const fingerprint = () => zaak.peaks.map((p) => p.height).join();
const save = () => remember('work', JSON.stringify({ code: zaak.code, print: fingerprint(), ...work }));

function openCase(code, old) {
  const made = Cases.make(code);
  $('codeError').textContent = made ? '' : t('badCode');
  if (!made) return false;
  zaak = made; traces = Cases.lanes(made); picked = null; view = innerWidth < 700 ? [70, 220] : [...FULL]; tall = 1; dye = null;
  if (old && old.print !== fingerprint()) old = null;
  work = { marks: old?.marks ?? {}, count: old?.count ?? '', verdicts: old?.verdicts ?? ['', '', ''], checked: old?.checked ?? false };
  $('code').value = made.code;
  save(); render();
  return true;
}

// ---------- drawing ----------

const DIN = getComputedStyle(document.documentElement).getPropertyValue('--din');
const BAND = 20, LABELS = 50, AXIS = 22;
let spots = []; // where labels are on screen: {i, x, y, w}
const xOf = (bp, w) => 44 + ((bp - view[0]) / (view[1] - view[0])) * (w - 52);
const bpAt = (x, w) => view[0] + ((x - 44) / (w - 52)) * (view[1] - view[0]);
// The range of common alleles per marker, with room for stutter; neighbours never overlap on paper.
const RANGE = Object.fromEntries(Kit.loci.map((l) => {
  const all = Object.keys(l.freq ?? l.ladder).map((a) => Cases.sizeOf(l, a));
  return [l.name, [Math.min(...all) - l.unit - 1, Math.max(...all) + l.unit + 1]];
}));
for (let d = 0; d < 5; d++) {
  const row = Kit.loci.filter((l) => l.dye === d).map((l) => RANGE[l.name]).sort((a, b) => a[0] - b[0]);
  row.forEach((r, i) => { if (row[i + 1]) r[1] = Math.min(r[1], row[i + 1][0] - 1); });
}
const verdictOf = (i) => (work.marks[i] === undefined ? null : zaak.peaks[i].accept.includes(work.marks[i]));

function paint(ctx, w, h, lanes) {
  const found = [], laneH = (h - AXIS) / lanes.length;
  ctx.textBaseline = 'middle';
  lanes.forEach((d, k) => {
    const top = k * laneH + BAND + 8, base = (k + 1) * laneH - LABELS, y = traces[d], px = (w - 52) / (view[1] - view[0]);
    const near = zaak.peaks.map((p, i) => ({ p, i })).filter(({ p }) => p.dye === d && p.bp >= view[0] && p.bp <= view[1]);
    const max = (Math.max(400, ...near.map(({ p }) => p.height)) * 1.08) / tall, Y = (v) => base - Math.min(1.02, v / max) * (base - top);
    ctx.font = `600 12px ${DIN}`; ctx.textAlign = 'center';
    for (const l of Kit.loci.filter((m) => m.dye === d)) {
      const a = Math.max(44, xOf(RANGE[l.name][0], w)), b = Math.min(w - 8, xOf(RANGE[l.name][1], w));
      if (b - a < 4) continue;
      ctx.fillStyle = '#eef3f3'; ctx.fillRect(a, k * laneH + 4, b - a, BAND - 4);
      ctx.fillStyle = '#13262c';
      if (ctx.measureText(l.name).width <= b - a + 12) ctx.fillText(l.name, (a + b) / 2, k * laneH + 12.5);
      else if (b - a > 26) { ctx.save(); ctx.font = `600 9px ${DIN}`; ctx.fillText(l.name, (a + b) / 2, k * laneH + 12.5); ctx.restore(); }
    }
    ctx.strokeStyle = '#cbd6d8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(44, base + .5); ctx.lineTo(w - 8, base + .5); ctx.stroke();
    ctx.fillStyle = '#4d626a'; ctx.font = `11px ${DIN}`; ctx.textAlign = 'right';
    const step = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((s) => max / s <= 4) ?? 50000;
    for (let v = 0; v < max; v += step) { ctx.fillText(v, 38, Y(v)); if (v) { ctx.beginPath(); ctx.moveTo(41, Y(v)); ctx.lineTo(44, Y(v)); ctx.stroke(); } }
    if (Y(AT) < base - 5) { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#7d949b'; ctx.beginPath(); ctx.moveTo(44, Y(AT)); ctx.lineTo(w - 8, Y(AT)); ctx.stroke(); ctx.restore(); }

    ctx.save(); ctx.beginPath(); ctx.rect(44, 0, w - 52, h); ctx.clip();
    ctx.strokeStyle = DYES[d]; ctx.lineWidth = 1.4; ctx.beginPath();
    const first = Math.max(0, Math.floor((view[0] - FROM) / STEP)), last = Math.min(y.length - 1, Math.ceil((view[1] - FROM) / STEP));
    for (let i = first; i <= last; i++) ctx.lineTo(44 + (FROM + i * STEP - view[0]) * px, Y(y[i]));
    ctx.stroke(); ctx.restore();

    const ends = [-99, -99, -99]; // where the last label in each of the three rows ends
    ctx.textAlign = 'center';
    for (const { p, i } of near) {
      const x = xOf(p.bp, w), mark = work.marks[i], shown = mark;
      ctx.font = `600 12px ${DIN}`;
      const wrong = work.checked && mark && !verdictOf(i), text = p.allele + (wrong ? ' ×' : ''), half = ctx.measureText(text).width / 2 + 3;
      let row = ends.findIndex((e) => x - half > e + 1);
      if (row < 0) row = ends.indexOf(Math.min(...ends));
      ends[row] = x + half;
      const ly = base + 9 + row * 15;
      const [back, ink, edge] = wrong ? ['#b3261e', '#fff', '#b3261e'] : { allele: ['#0b6170', '#fff', '#0b6170'], stutter: ['#fff', '#13262c', '#13262c'], artefact: ['#fdeccb', '#8a4b00', '#8a4b00'] }[shown] ?? ['#fff', '#13262c', '#cbd6d8'];
      if (row) { ctx.strokeStyle = '#cbd6d8'; ctx.beginPath(); ctx.moveTo(x, base + 1); ctx.lineTo(x, ly - 6); ctx.stroke(); }
      ctx.fillStyle = back; ctx.fillRect(x - half, ly - 6.5, 2 * half, 13);
      ctx.save(); ctx.strokeStyle = edge; if (shown === 'stutter') ctx.setLineDash([2, 2]); ctx.strokeRect(x - half, ly - 6.5, 2 * half, 13); ctx.restore();
      ctx.fillStyle = ink; ctx.fillText(text, x, ly + .5);
      if (i === picked) {
        ctx.strokeStyle = '#c66a00'; ctx.lineWidth = 2.5; ctx.strokeRect(x - half - 2, ly - 8.5, 2 * half + 4, 17);
        ctx.fillStyle = '#c66a00'; const py = Math.max(top - 4, Y(p.height) - 6); ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x - 5, py - 7); ctx.lineTo(x + 5, py - 7); ctx.fill(); ctx.lineWidth = 1;
      }
      found.push({ i, x, y: ly, w: half });
    }
  });
  ctx.fillStyle = '#4d626a'; ctx.font = `11px ${DIN}`; ctx.textAlign = 'center';
  const grid = [5, 10, 20, 50, 100].find((s) => ((w - 52) * s) / (view[1] - view[0]) > 46) ?? 100;
  for (let bp = Math.ceil(view[0] / grid) * grid; bp <= view[1]; bp += grid) ctx.fillText(bp + (bp + grid > view[1] ? ' bp' : ''), Math.min(w - 20, xOf(bp, w)), h - AXIS / 2);
  return found;
}
const shownLanes = () => (dye === null ? [0, 1, 2, 3, 4] : [dye]);
function drawTrace() {
  const cv = $('epg');
  cv.classList.toggle('one', dye !== null);
  const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
  if (!w) return;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr); ctx.lineJoin = 'round';
  spots = paint(ctx, w, h, shownLanes());
}
/** The whole profile without marks, wide enough to read when printed on A3 or enlarged. */
function picture() {
  const keep = [view, tall, picked, work], w = 1900, h = 1150, cv = el('canvas', { width: w * 2, height: (h + 34) * 2 }), ctx = cv.getContext('2d');
  [view, tall, picked, work] = [[...FULL], 1, null, { marks: {} }];
  ctx.scale(2, 2); ctx.lineJoin = 'round'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h + 34);
  ctx.fillStyle = '#13262c'; ctx.font = `600 16px ${DIN}`; ctx.textBaseline = 'middle';
  ctx.fillText(`${t('trace', { code: zaak.code })}   ${number(zaak.dna)} ng   ${Kit.name}   ${t('threshold', { at: AT })} RFU   ${t('invented')}`, 12, 18);
  ctx.translate(0, 34);
  paint(ctx, w, h, [0, 1, 2, 3, 4]);
  [view, tall, picked, work] = keep;
  return Uint8Array.from(atob(cv.toDataURL().split(',')[1]), (c) => c.charCodeAt(0));
}

// ---------- peaks and labels ----------

const nameOf = (p) => (p.locus ? `${p.locus} ${p.allele === 'OL' ? t('offLadder') : p.allele}` : t('offLadder'));
/** Where the signal of a peak comes from, as sentences. */
function origin(p) {
  if (p.kind === 'pullup') return [t('isPullup', { from: p.from })];
  if (p.kind === 'spike') return [t('isSpike')];
  if (p.kind === 'dropin') return [t('isDropin')];
  return [...p.donors.flatMap((h, i) => (h > 0 ? [t('isDonor', { who: i + 1, h: Math.round(h) })] : [])),
    ...p.stutter.filter((s) => s.height >= 1).map((s) => t('isStutter_' + s.type, { from: s.from, h: Math.round(s.height) })), ...(p.accept.length > 1 ? [t('both')] : [])];
}
function renderPick() {
  const p = zaak.peaks[picked], box = $('read');
  box.replaceChildren();
  $('marks').replaceChildren(...MARKS.map((m, k) => el('button', { type: 'button', disabled: false, ariaPressed: String(work.marks[picked] === m), onclick: () => mark(m) }, t(m), el('kbd', {}, String(k + 1)))),
    el('button', { type: 'button', onclick: () => mark(null) }, t('wipe')), el('button', { type: 'button', onclick: markRest }, t('rest')));
  if (!p) { box.textContent = t('pickPeak'); return; }
  const words = el('span', {}, el('b', {}, t('peak', { what: nameOf(p), h: p.height, bp: number(p.bp) })), ' ');
  if (work.checked) {
    const v = verdictOf(picked);
    if (v !== null) words.append(el('span', { className: v ? 'good' : 'bad' }, t(v ? 'right1' : 'wrong1')), ' ');
    words.append(origin(p).join(' '));
  } else words.append(Cases.asStutter(zaak, p).map((s) => t('share_' + s.type, { pct: number(s.percent, 1), from: s.from, limit: number(s.limit, 1) })).join(' '));
  box.append(words);
}
function select(i, bring = false) {
  picked = i;
  const p = zaak.peaks[i];
  if (p && bring) {
    if (dye !== null && dye !== p.dye) setDye(p.dye, false);
    if (p.bp < view[0] || p.bp > view[1]) { const half = (view[1] - view[0]) / 2; look(p.bp - half, p.bp + half); }
  }
  drawTrace(); renderPick();
}
function mark(m) {
  if (picked === null) return;
  if (m) work.marks[picked] = m; else delete work.marks[picked];
  save(); drawTrace(); renderPick(); renderWork();
}
function markRest() {
  zaak.peaks.forEach((_, i) => { work.marks[i] ??= 'allele'; });
  save(); drawTrace(); renderPick(); renderWork();
}
function step(d) {
  const list = zaak.peaks.map((p, i) => i).filter((i) => dye === null || zaak.peaks[i].dye === dye);
  const at = list.indexOf(picked);
  select(list[at < 0 ? (d > 0 ? 0 : list.length - 1) : (at + d + list.length) % list.length], true);
}

// ---------- tables, conclusion and answer ----------

const table = (head, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows));
const markerRow = (l, cells) => { const th = el('th', { scope: 'row' }, l.name); th.style.setProperty('--dye', DYES[l.dye]); return el('tr', {}, th, ...cells.map((c) => el('td', {}, ...[c].flat()))); };
const genotype = (g, l) => g[l.name].join(', ') || '-';

function dropdown(options, value, onchange, label) {
  const s = el('select', { onchange: () => onchange(s.value), ariaLabel: label }, el('option', { value: '' }, t('choose')), ...options.map(([v, name]) => el('option', { value: v }, name)));
  s.value = value;
  return s;
}
function renderWork() {
  $('progress').textContent = t('progress', { n: Object.keys(work.marks).length, all: zaak.peaks.length });
  $('ask').replaceChildren(el('span', {}, t('howMany')), dropdown([1, 2, 3, 4].map((n) => [String(n), n]), work.count, (v) => { work.count = v; save(); renderWork(); }, t('howMany')),
    ...[0, 1, 2].flatMap((i) => [el('span', {}, t('could', { p: letter(i) })), dropdown(Object.entries(TEXT[lang].verdicts), work.verdicts[i], (v) => { work.verdicts[i] = v; save(); renderWork(); }, t('could', { p: letter(i) }))]));
  $('check').textContent = t('check');
  $('check').hidden = work.checked; $('hide').hidden = !work.checked;
  renderKey();
}
function renderKey() {
  $('key').hidden = !work.checked;
  if (!work.checked) return $('key').replaceChildren();
  const say = (good, text) => el('span', { className: good ? 'good' : 'bad' }, text), done = Object.keys(work.marks).map(Number), wrong = done.filter((i) => !verdictOf(i));
  const items = [];
  const peaks = [t('keyPeaks', { good: done.length - wrong.length, done: done.length })];
  if (done.length < zaak.peaks.length) peaks.push(t('keyLeft', { n: zaak.peaks.length - done.length }));
  items.push(el('li', {}, peaks.join(' ')));

  const count = el('li', {}, fill(TEXT[lang].keyCount[zaak.count === 1 ? 1 : 'n'], { n: zaak.count, ratio: zaak.ratio.join(' : ') }), ' ');
  if (zaak.atLeast < zaak.count) count.append(t('keyLeast', { n: zaak.atLeast }), ' ');
  if (work.count) { const n = Number(work.count), ok = n === zaak.count || n === zaak.atLeast; count.append(t('yourCount', { n }), ' ', say(ok, t(ok ? 'countGood' : 'countWrong'))); }
  items.push(count);
  zaak.references.forEach((r, i) => {
    const d = zaak.donors[r.donor], v = work.verdicts[i], li = el('li', {}, d ? t('refDonor', { p: letter(i), who: r.donor + 1, pct: Math.round(100 * d.share) }) : t('refNot', { p: letter(i) }), ' ',
      r.missing.length ? t('refMissing', { n: r.missing.length, all: Kit.loci.length }) : t('refComplete'), ' ');
    if (v) li.append(t('you', { v: TEXT[lang].verdicts[v] }), ' ', v === 'unsure' ? t('unsureNote') : say((v === 'in') === !!d, t((v === 'in') === !!d ? 'right1' : 'wrong1')));
    items.push(li);
  });
  if (zaak.degradation) items.push(el('li', {}, TEXT[lang].degraded[zaak.degradation]));

  const cell = (d, l) => (d.genotype[l.name].length ? d.genotype[l.name].flatMap((a, i) => [i ? ', ' : '', d.missing.includes(`${l.name} ${a}`) ? el('s', {}, a) : a]) : '-');
  const parts = [el('h2', {}, t('key')), el('ul', {}, ...items)];
  if (wrong.length) parts.push(el('div', {}, el('button', { type: 'button', onclick: () => { select(wrong.find((i) => i > (picked ?? -1)) ?? wrong[0], true); $('epg').scrollIntoView({ block: 'nearest' }); } }, t('keyWrong'))));
  parts.push(el('h3', {}, t('keyGenotypes')), el('div', { className: 'scroll' }, table([t('marker'), ...zaak.donors.map((_, i) => t('donor', { who: i + 1 }))], Kit.loci.map((l) => markerRow(l, zaak.donors.map((d) => cell(d, l)))))));
  if (zaak.donors.some((d) => d.missing.length)) parts.push(el('p', { className: 'dim' }, t('lostNote', { at: AT })));
  $('key').replaceChildren(...parts);
}

function render() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-ta]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.ta)); if (e.tagName === 'BUTTON') e.title = t(e.dataset.ta); });
  $('lang').textContent = t('other');
  feedback($('feedback'), { ...TOOL, lang });
  $('name').textContent = t('trace', { code: zaak.code });
  $('amount').textContent = t('amount', { dna: number(zaak.dna) });
  $('refs').replaceChildren(table([t('marker'), ...[0, 1, 2].map((i) => t('person', { p: letter(i) }))], Kit.loci.map((l) => markerRow(l, zaak.references.map((r) => genotype(r.genotype, l))))));
  const level = Number(recall('level') ?? 0);
  $('levels').replaceChildren($('levels').firstElementChild, ...TEXT[lang].levels.map((name, i) => el('label', { className: 'level' }, el('input', { type: 'radio', name: 'level', value: i, checked: i === level, onchange: () => remember('level', i) }), el('span', {}, name, el('br'), el('small', {}, TEXT[lang].levelHints[i])))));
  const options = (id, names) => { const old = $(id).value || '0'; $(id).replaceChildren(...names.map((n, i) => el('option', { value: i }, n))); $(id).value = old; };
  options('s0', SETTINGS.donors); ratios();
  options('s2', SETTINGS.dna.map((v) => `${number(v)} ng`)); options('s3', TEXT[lang].degradations);
  $('aboutText').replaceChildren(...TEXT[lang].about.flatMap(([title, lines]) => [el('h3', {}, title), el('ul', {}, ...lines.map((s) => el('li', {}, s)))]),
    el('h3', {}, t('sources')), el('ol', {}, ...SOURCES.map(([name, href]) => el('li', {}, el('a', { href, target: '_blank', rel: 'noreferrer' }, name)))));
  renderDyes(); renderPick(); renderWork(); drawTrace(); renderUpdate();
}
function ratios() {
  const count = SETTINGS.donors[$('s0').value], old = $('s1').value || '0';
  $('s1').replaceChildren(...SETTINGS.ratio[count].map((r, i) => el('option', { value: i }, r.join(' : '))));
  $('s1').value = old; $('s1').closest('label').hidden = count === 1;
}
function renderDyes() {
  $('dyes').replaceChildren(...[null, 0, 1, 2, 3, 4].map((d) => {
    const b = el('button', { type: 'button', ariaPressed: String(dye === d), onclick: () => setDye(d) }, d === null ? t('all') : TEXT[lang].dyeNames[d]);
    if (d !== null) { const dot = el('i'); dot.style.background = DYES[d]; b.prepend(dot); }
    return b;
  }));
}
function setDye(d, redraw = true) {
  dye = d; renderDyes();
  $('dyes').children[d === null ? 0 : d + 1].focus();
  if (redraw) drawTrace();
}

// ---------- files ----------

function download(name, parts) {
  const a = el('a', { href: URL.createObjectURL(new Blob(parts)), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** Excel expects semicolons where the comma is the decimal sign, and the mark in front to read accents. */
const csv = (rows) => '\ufeff' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(lang === 'nl' ? ';' : ',')).join('\r\n') + '\r\n';
const bytes = (s) => new TextEncoder().encode(s);
// The space keeps Excel from reading allele 9.3 as 9 March.
const safe = (allele) => ` ${allele}`;
function studentPack() {
  const f = TEXT[lang].files;
  download(`${t('file')}_${zaak.code}.zip`, Cases.zip([
    { name: f.read, data: bytes(t('readme', { code: zaak.code })) }, { name: f.png, data: picture() },
    { name: f.refs, data: bytes(csv([TEXT[lang].csvRef, ...Kit.loci.map((l) => [l.name, ...zaak.references.map((r) => safe(genotype(r.genotype, l)))])])) },
    { name: f.sample, data: Cases.sampleFile(zaak) }, { name: f.ladder, data: Cases.ladderFile() }]));
}
function answerSheet() {
  const facts = [[t('csvKey'), zaak.code], [t('donors'), zaak.count], [t('ratio'), safe(zaak.ratio.join(' : '))], [t('dna'), `${number(zaak.dna)} ng`], [t('degradation'), TEXT[lang].degradations[zaak.degradation]],
    ...zaak.references.map((r, i) => [t('person', { p: letter(i) }), r.donor === null ? t('refNot', { p: letter(i) }) : t('refDonor', { p: letter(i), who: r.donor + 1, pct: Math.round(100 * zaak.donors[r.donor].share) }), r.missing.length ? t('refMissing', { n: r.missing.length, all: Kit.loci.length }) : t('refComplete')])];
  const donors = [[t('marker'), ...zaak.donors.map((_, i) => t('donor', { who: i + 1 })), t('lost')], ...Kit.loci.map((l) => [l.name, ...zaak.donors.map((d) => safe(genotype(d.genotype, l))),
    zaak.donors.flatMap((d, i) => d.missing.filter((m) => m.startsWith(l.name + ' ')).map((m) => `${t('donor', { who: i + 1 })}: ${m.split(' ')[1]}`)).join('; ')])];
  const peaks = [TEXT[lang].csvPeak, ...zaak.peaks.map((p) => [p.locus ?? '-', safe(p.allele), number(p.bp), p.height, p.accept.map((a) => t(a)).join(' / '), origin(p).join(' ')])];
  download(`${TEXT[lang].files.key}_${zaak.code}.csv`, [csv([...facts, [], ...donors, [], ...peaks])]);
}

// ---------- controls ----------

function look(a, b) {
  const span = Math.min(FULL[1] - FULL[0], Math.max(12, b - a)), from = Math.min(FULL[1] - span, Math.max(FULL[0], (a + b - span) / 2));
  view = [from, from + span];
  drawTrace();
}
const pan = (part) => { const d = (view[1] - view[0]) * part; look(view[0] + d, view[1] + d); };
function zoom(f, bp) {
  const mid = bp ?? (zaak.peaks[picked]?.bp >= view[0] && zaak.peaks[picked]?.bp <= view[1] ? zaak.peaks[picked].bp : (view[0] + view[1]) / 2);
  look(mid - (mid - view[0]) * f, mid + (view[1] - mid) * f);
}
$('left').onclick = () => pan(-0.6);
$('right').onclick = () => pan(0.6);
$('in').onclick = () => zoom(0.6);
$('out').onclick = () => zoom(1 / 0.6);
$('whole').onclick = () => { tall = 1; look(...FULL); };
$('taller').onclick = () => { tall = Math.min(64, tall * 2); drawTrace(); };
$('lower').onclick = () => { tall = Math.max(1, tall / 2); drawTrace(); };

const cv = $('epg');
let drag = null;
cv.onpointerdown = (e) => { drag = { x: e.clientX, view: [...view], moved: false }; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 5) drag.moved = true;
  if (drag.moved) { const d = (-dx / (cv.clientWidth - 52)) * (drag.view[1] - drag.view[0]); look(drag.view[0] + d, drag.view[1] + d); }
};
cv.onpointercancel = () => { drag = null; };
cv.onpointerup = (e) => {
  const click = drag && !drag.moved;
  drag = null;
  if (!click) return;
  const x = e.offsetX, y = e.offsetY, lanes = shownLanes(), laneH = (cv.clientHeight - AXIS) / lanes.length;
  const onLabel = spots.filter((s) => Math.abs(s.x - x) <= s.w + 3 && Math.abs(s.y - y) <= 9).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  const inLane = spots.filter((s) => zaak.peaks[s.i].dye === lanes[Math.floor(y / laneH)] && Math.abs(s.x - x) < 14).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  const hit = onLabel ?? inLane;
  if (hit) select(hit.i);
};
cv.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8, bpAt(e.offsetX, cv.clientWidth)); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('about').open || e.target.closest('input, select, summary')) return;
  const act = { 1: () => mark('allele'), 2: () => mark('stutter'), 3: () => mark('artefact'), 0: () => mark(null), ArrowRight: () => step(1), ArrowLeft: () => step(-1), '+': () => zoom(0.6), '-': () => zoom(1 / 0.6) }[e.key];
  if (act) { e.preventDefault(); act(); }
});

const fresh = (mode) => { openCase(Cases.makeCode(mode)); document.querySelector('main').scrollTop = 0; };
$('new').onclick = () => fresh(Number(document.querySelector('[name=level]:checked').value));
$('s0').onchange = ratios;
$('make').onclick = () => fresh([0, 1, 2, 3].map((i) => Number($('s' + i).value)).concat($('s4').checked ? 1 : 0));
$('codeForm').onsubmit = (e) => { e.preventDefault(); openCase($('code').value); };
$('check').onclick = () => { work.checked = true; save(); renderWork(); renderPick(); drawTrace(); $('key').scrollIntoView({ block: 'nearest' }); };
$('hide').onclick = () => { work.checked = false; save(); renderWork(); renderPick(); drawTrace(); };
$('student').onclick = studentPack;
$('answers').onclick = answerSheet;
$('png').onclick = () => download(`${t('file')}_${zaak.code}.png`, [picture()]);
$('help').onclick = () => $('about').showModal();
$('lang').onclick = () => { lang = lang === 'nl' ? 'en' : 'nl'; remember('lang', lang); $('codeError').textContent = ''; render(); };
new ResizeObserver(drawTrace).observe($('stage'));

// A link such as STR-Oefenzaken.html#EB0-0191 opens that case; otherwise the last one, or a first easy one.
const fromLink = () => location.hash.length > 1 && openCase(decodeURIComponent(location.hash.slice(1)));
addEventListener('hashchange', fromLink);
let last = null;
try { last = JSON.parse(recall('work')); } catch { /* start fresh */ }
fromLink() || (last && openCase(last.code, last)) || openCase(Cases.makeCode(0));
startUpdates();
