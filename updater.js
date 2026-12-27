'use strict';
/* The updater of svgbml/tool-starter, fitted to this program. It uses $, t, recall, remember and download from app.js.
   The release workflow puts the newest program and latest.json on the branch "program". */
const newer = (a, b) => { // is version a newer than version b?
  const [x, y] = [a, b].map((v) => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
let updateState = null, updateNote = null, newest = null, later = false; // newest: {version, bytes}, downloaded and checked

function renderUpdate() {
  const offered = newest && !later, vars = { v: newest?.version, now: TOOL.version };
  $('update').hidden = !offered && !updateNote;
  $('updateText').textContent = updateNote ? t(...updateNote) : offered ? t('updateNew', vars) : '';
  $('updateInstall').hidden = !offered || updateNote?.[0] === 'updateSaved';
  $('updateLater').textContent = t($('updateInstall').hidden ? 'close' : 'updateLater');
  $('version').textContent = t('versionNow', { v: TOOL.version });
  $('updateAuto').checked = recall('auto') !== 'no';
  $('updateCheck').disabled = updateState === 'updateBusy';
  $('updatePage').href = `https://github.com/svgbml/${TOOL.id}/releases/latest`;
  $('updateState').textContent = updateState ? t(updateState, vars) : '';
}
async function getUpdate(name) {
  const r = await fetch(`https://raw.githubusercontent.com/svgbml/${TOOL.id}/program/${name}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(r.status);
  return r;
}
async function checkUpdate() {
  updateState = 'updateBusy';
  renderUpdate();
  try {
    const { version, sha256 } = await (await getUpdate('latest.json')).json();
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version');
    remember('newest', version);
    if (newer(version, TOOL.version)) {
      const bytes = await (await getUpdate(`v${version}.html`)).arrayBuffer();
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (hash !== sha256) throw new Error('incomplete download');
      newest = { version, bytes }; later = false; updateNote = null;
      updateState = 'updateReady';
    } else updateState = 'updateNone';
  } catch { updateState = 'updateFail'; } // offline, no release yet, or an incomplete download
  remember('checked', Date.now());
  renderUpdate();
}
/** Chrome and Edge can replace the program itself; other browsers save the new file as a download. */
async function installUpdate() {
  const { version, bytes } = newest;
  if (!globalThis.showSaveFilePicker) {
    download(TOOL.file, [bytes]);
    updateNote = ['updateSaved', { v: version }];
    return renderUpdate();
  }
  try {
    const own = decodeURIComponent(location.pathname.split('/').pop()) || TOOL.file;
    const handle = await showSaveFilePicker({ id: 'program', startIn: 'downloads', suggestedName: own, types: [{ accept: { 'text/html': ['.html'] } }] });
    const out = await handle.createWritable();
    await out.write(bytes);
    await out.close();
    remember('installed', version);
    location.reload(); // the same file, now with the new version in it; the open case and the labels are kept
  } catch (e) {
    if (e.name === 'AbortError') return; // the person closed the window
    updateNote = ['updateWriteFail', { v: version }];
    renderUpdate();
  }
}
function startUpdates() {
  $('updateCheck').onclick = checkUpdate;
  $('updateInstall').onclick = installUpdate;
  $('updateLater').onclick = () => { later = true; updateNote = null; renderUpdate(); };
  $('updateAuto').onchange = () => remember('auto', $('updateAuto').checked ? 'yes' : 'no');
  const installed = recall('installed'); // set just before the restart after an update
  if (installed) {
    remember('installed', '');
    updateNote = [installed === TOOL.version ? 'updateDone' : 'updateElsewhere', { v: installed }];
  }
  renderUpdate();
  if (installed && installed !== TOOL.version) return;
  const known = recall('newest') || TOOL.version;
  if (location.protocol === 'file:' && recall('auto') !== 'no' && (!(Date.now() - recall('checked') < 864e5) || newer(known, TOOL.version))) checkUpdate();
}
if (typeof module !== 'undefined') module.exports = { newer };
