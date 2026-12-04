// Run from the website repository: node tests/control-panel.cjs
// Render the real components against simulated API/SignalR responses; never call live services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const website = path.resolve(__dirname, '..');
const webRequire = Module.createRequire(path.join(website, 'package.json'));
const { JSDOM } = webRequire('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:1234/controlpanel' });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'DocumentFragment']) global[name] = dom.window[name];
global.getComputedStyle = window.getComputedStyle.bind(window);
global.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window, 'crypto', { value: { randomUUID: require('node:crypto').randomUUID } });
const React = webRequire('react');
const { act } = React;
const { createRoot } = webRequire('react-dom/client');
const calls = [];
let selectedId = 5;
let failImports = false;
let complete = false;
let starts = 0;
let stops = 0;
let configurationReads = 0;
let csvUpdatePending;
let failCsvUpdate = false;
const handlers = {};
const imports = [
  { id: 2, name: 'Bannanas.ged', size: 4910, dateImported: '19/04/2024', importStatus: 'PCM' },
  { id: 4, name: 'georgenicholasthackray_familytree.csv', size: 587367, dateImported: '19/11/2026', importStatus: 'PCM' },
  { id: 5, name: 'DNA Match File_V5_20261113_183343_413.csv', size: 3355502, dateImported: '02/12/2026', importStatus: 'PCM' }
];
const people = { personViewCount: 39659, treeRecordCount: 456, dupeEntryCount: 322, originMappingCount: 180, marriagesCount: 7 };
const ok = data => ({ status: 'success', data });
const operations = {};
for (const key of ['addPersons', 'addDupes', 'addPersonLocations', 'updatePlaceCacheLocations', 'updatePersonLocations']) {
  operations[key] = callback => { calls.push({ key }); callback(ok({})); };
}
const data = {
  getPeopleInfo: callback => callback(ok({ ...people })),
  getPlaceInfo: callback => callback(ok({ placesCount: 27922, badLocationsCount: 0, unsearched: 1, notFound: 0 })),
  getGEDFiles: callback => callback(failImports ? { status: 'error' } : ok(imports.map(row => ({ ...row, selected: row.id === selectedId })))),
  getGEDSelectionInfo: callback => callback(ok({ id: selectedId, personsProcessed: '2026-12-02', missingLocationsProcessed: '2026-12-02' })),
  selectGEDFile: (id, callback) => { calls.push({ key: 'select', id }); selectedId = id; callback(ok({})); },
  deleteGEDFile: (id, callback) => { calls.push({ key: 'delete', id }); callback(ok({})); },
  uploadPersonsCsv: (callback, file) => { calls.push({ key: 'uploadCsv', name: file.name }); callback(ok({})); },
  addGed: (callback, file) => { calls.push({ key: 'uploadGed', name: file.name }); callback(ok({})); },
  ...operations
};
class FakeHub {
  withUrl() { return this; }
  withAutomaticReconnect() { return this; }
  configureLogging() { return this; }
  build() { return this; }
  on(type, callback) { handlers[type] = callback; }
  onclose() {}
  onreconnecting() {}
  onreconnected() {}
  start() { starts++; return Promise.resolve(); }
  stop() { stops++; return Promise.resolve(); }
}
const componentCache = new Map();
function loadComponent(file) {
  if (componentCache.has(file)) return componentCache.get(file).exports;
  const item = new Module(file, module);
  componentCache.set(file, item);
  item.filename = file;
  item.paths = Module._nodeModulePaths(path.dirname(file));
  const ordinaryRequire = item.require.bind(item);
  item.require = name => {
    if (name === './data.jsx') return data;
    if (name === '@microsoft/signalr') return { HubConnectionBuilder: FakeHub, LogLevel: { Warning: 3 } };
    if (name.endsWith('.css')) return {};
    if (name.endsWith('common.js')) return { settings: { IdServParams: { apiBaseUrl: 'https://api.example.test/' } } };
    if (name.endsWith('googleFuncs.jsx')) return { getToken: () => 'simulated-id-token' };
    if (name.startsWith('.') && name.endsWith('.jsx')) return loadComponent(path.resolve(path.dirname(file), name));
    return ordinaryRequire(name);
  };
  item._compile(webRequire('@swc/core').transformSync(fs.readFileSync(file, 'utf8'), {
    jsc: { target: 'es2020', parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } },
    module: { type: 'commonjs' }
  }).code, file);
  return item.exports;
}
const { ControlPanel } = loadComponent(path.join(website, 'src/pages/controlpanel/ControlPanel.jsx'));
const response = value => ({ ok: true, status: 200, json: async () => value });
const drive = { connected: true, email: 'genealogy@example.test', connectionId: 'connection-version',
  folderUrl: 'https://drive.google.com/drive/folders/simulated', latest: null, lastSuccessful: {
    rows: 39659, completedAt: '2026-12-02T16:03:22Z', fileUrl: 'https://drive.google.com/file/d/simulated-export', metadataUrl: 'https://drive.google.com/file/d/simulated-guide'
  } };
global.fetch = async (url, options) => {
  if (url.endsWith('/config')) { configurationReads++; return response({ configured: true }); }
  if (url.endsWith('/connection')) return response(drive);
  if (url.endsWith('/data/persons/csv/imports')) {
    assert.equal(options.headers.Authorization, 'Bearer simulated-id-token');
    return response([{ id: 4, fileName: 'original.csv', activeTrees: 2 }, { id: 5, fileName: 'other.csv', activeTrees: 1 }]);
  }
  if (url.includes('/data/persons/csv/4?')) {
    assert.equal(options.method, 'PUT'); assert.equal(options.headers['Content-Type'], 'text/csv');
    assert.equal(options.headers.Authorization, 'Bearer simulated-id-token');
    assert.equal(options.body.name, 'updated.csv');
    calls.push({ key: 'updateCsv', route: url, file: options.body });
    if (failCsvUpdate) return { ok: false, status: 503, json: async () => ({ error: 'Previous import preserved. Retry the upload.' }) };
    return new Promise(resolve => { csvUpdatePending = () => resolve(response({ importId: 4, rowsImported: 42, reusedTrees: 2, newTrees: 1, inactiveTrees: 1, reactivatedTrees: 0 })); });
  }
  const body = options.body ? JSON.parse(options.body) : null;
  calls.push({ route: url, body });
  if (url.endsWith('/duplicates/preview')) return response({ fileId: body.fileId, reportType: complete ? 'complete' : 'sample',
    personCount: 2, existingEntries: 322, importToken: complete ? 'simulated-preview-token' : null,
    groups: [{ groupId: 'match-0001', people: [
      { id: 80998, firstName: 'Anne', surname: 'Example', origin: 'Tree A', yearStart: 1850, yearEnd: 1850, location: 'Lincoln/Lincolnshire/England' },
      { id: 80999, firstName: 'Anne', surname: 'Example', origin: 'Tree B', yearStart: 1850, yearEnd: 1850, location: 'Lincoln/Lincolnshire/England' }
    ] }] });
  if (url.endsWith('/duplicates/import')) {
    people.dupeEntryCount = 2;
    return response({ importedEntries: 2, groups: 1 });
  }
  if (url.endsWith('/exports/drive')) return response({ id: 'export-job', status: 'queued' });
  if (url.endsWith('/export-job')) return response({ ...drive.lastSuccessful, id: 'export-job', status: 'completed' });
  throw new Error(`Unexpected simulated request: ${url}`);
};
const visible = element => element && !element.closest('[hidden]');
const button = label => [...document.querySelectorAll('button')].find(element => visible(element) && element.textContent === label);
async function click(element) { assert.ok(element, 'Expected visible control'); await act(async () => { element.click(); await new Promise(resolve => setTimeout(resolve, 0)); }); }
async function tab(label) { await click(document.getElementById(`cp-tab-${label.toLowerCase()}`)); }
async function enterFile(value) {
  await act(async () => {
    const input = document.querySelector('#cp-panel-duplicates input');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}
function capture(name) {
  if (!process.env.CONTROL_PANEL_PREVIEWS) return;
  const css = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules].map(rule => rule.cssText)).join('\n');
  const localCss = fs.readFileSync(path.join(website, 'src/pages/controlpanel/ControlPanel.css'), 'utf8');
  fs.mkdirSync(process.env.CONTROL_PANEL_PREVIEWS, { recursive: true });
  const header = '<header style="height:64px;display:flex;align-items:center;gap:20px;padding:0 20px;border-bottom:1px solid #dde2ec;font:600 20px Segoe UI,Arial;color:#19243b;background:white"><span style="font-size:24px">\u2630</span><span class="cp-preview-brand">MayflowerMewsings</span><span>Control panel</span></header>';
  fs.writeFileSync(path.join(process.env.CONTROL_PANEL_PREVIEWS, `${name}.html`),
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}@media(max-width:600px){.cp-preview-brand{display:none}}${css}\n${localCss}</style></head><body>${header}${document.getElementById('root').outerHTML}</body></html>`);
}

(async () => {
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(ControlPanel, { config: { msgnotificationhub: 'https://api.example.test/hub' } })); await new Promise(resolve => setTimeout(resolve, 0)); });
  assert.equal(document.querySelectorAll('[role="tab"]').length, 4);
  assert.equal([...document.querySelectorAll('[role="tabpanel"]')].filter(visible).length, 1);
  assert.match(document.getElementById('personCount').textContent, /39,659/);
  assert.match(document.getElementById('importCount').textContent, /3/);
  assert.equal(document.querySelectorAll('.cp-import-table tbody tr').length, 3);
  assert.match(document.querySelector('[aria-selected="true"] .cp-file-name').textContent, /DNA Match/);
  assert.match(document.querySelector('[role="log"]').textContent, /API connected/);
  capture('imports');
  await click(document.querySelector('button[aria-label="Select georgenicholasthackray_familytree.csv"]'));
  assert.equal(calls.at(-1).id, 4);
  assert.match(document.querySelector('.cp-selected-import').textContent, /georgenicholasthackray_familytree/);
  const deletesBefore = calls.filter(call => call.key === 'delete').length;
  const actions = document.querySelector('button[aria-label="Actions for Bannanas.ged"]');
  actions.getBoundingClientRect = () => ({ top: 10, left: 10, right: 42, bottom: 42, width: 32, height: 32 });
  await click(actions);
  assert.equal(calls.filter(call => call.key === 'delete').length, deletesBefore);
  await click([...document.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === 'Delete import'));
  assert.equal(calls.at(-1).key, 'delete');
  assert.equal(calls.at(-1).id, 2);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
  await tab('Places');
  assert.equal(button('Add missing locations').disabled, true);
  assert.equal(button('Apply cached coordinates to people').disabled, false);
  capture('places');
  await click(button('Apply cached coordinates to people'));
  assert.equal(calls.at(-1).key, 'updatePersonLocations');
  assert.match(document.querySelector('[role="log"]').textContent, /Apply cached coordinates to people/);
  await tab('Duplicates');
  assert.equal(document.querySelector('#cp-panel-duplicates input').value, '1LAgwCt4ogxhyE31fJrC9plMayyrCyp8_');
  await click(button('Preview duplicate CSV'));
  assert.equal(button('Replace duplicate list'), undefined);
  complete = true;
  await enterFile('different-results-file');
  await click(button('Preview duplicate CSV'));
  assert.ok(button('Replace duplicate list'));
  capture('duplicates');
  await tab('Drive');
  capture('drive');
  await tab('Duplicates');
  assert.equal(document.querySelector('#cp-panel-duplicates input').value, 'different-results-file');
  assert.ok(button('Replace duplicate list'));
  assert.equal(configurationReads, 1);
  assert.equal(calls.filter(call => call.route?.endsWith('/duplicates/import')).length, 0);
  await click(button('Replace duplicate list'));
  assert.equal(calls.at(-1).body.fileId, 'different-results-file');
  assert.match(document.getElementById('dupeCount').textContent, /2/);
  await tab('Drive');
  await click(button('Export to Drive'));
  await tab('Imports');
  assert.match(document.querySelector('.cp-operation-status').textContent, /Export queued/);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 1250)); });
  await tab('Drive');
  assert.match(document.querySelector('.cp-export-result').textContent, /39,659/);
  await tab('Imports');
  const csv = document.querySelector('input[aria-label="CSV file"]');
  await act(async () => {
    Object.defineProperty(csv, 'files', { configurable: true, value: [new window.File(['sample'], 'new-tree.csv')] });
    csv.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  assert.equal(calls.at(-1).key, 'uploadCsv');
  await click(button('Update existing CSV'));
  const target = document.getElementById('csv-update-import');
  assert.equal(target.options.length, 3);
  assert.equal(button('Replace selected CSV data').disabled, true);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(target, '4');
    target.dispatchEvent(new window.Event('change', { bubbles: true }));
    const updatedFile = document.getElementById('csv-update-file');
    Object.defineProperty(updatedFile, 'files', { configurable: true, value: [new window.File(['replacement'], 'updated.csv')] });
    updatedFile.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  assert.equal(calls.filter(call => call.key === 'updateCsv').length, 0);
  capture('csv-update');
  await click(button('Replace selected CSV data'));
  assert.equal(calls.at(-1).key, 'updateCsv');
  assert.equal(calls.at(-1).route, 'https://api.example.test/data/persons/csv/4?fileName=updated.csv');
  assert.equal(button('Upload CSV').disabled, true);
  assert.equal(document.querySelector('button[aria-label="Actions for Bannanas.ged"]').disabled, true);
  await act(async () => { csvUpdatePending(); await new Promise(resolve => setTimeout(resolve, 0)); });
  assert.match(document.querySelector('[role="log"]').textContent, /Updated 42 people/);
  assert.match(document.getElementById('csv-update-panel').textContent, /1 inactive/);
  assert.equal(button('Upload CSV').disabled, false);
  assert.equal(button('Replace selected CSV data').disabled, true);
  failCsvUpdate = true;
  await act(async () => {
    const updatedFile = document.getElementById('csv-update-file');
    Object.defineProperty(updatedFile, 'files', { configurable: true, value: [new window.File(['replacement'], 'updated.csv')] });
    updatedFile.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await click(button('Replace selected CSV data'));
  assert.match(document.getElementById('csv-update-panel').textContent, /Previous import preserved/);
  assert.equal(button('Replace selected CSV data').disabled, false);
  assert.equal(button('Upload CSV').disabled, false);
  await click(button('Hide CSV update'));
  await act(async () => handlers.announce('Additional message', ''));
  const filters = document.querySelector('.cp-feedback-filters');
  await click(filters.querySelector('input'));
  assert.doesNotMatch(document.querySelector('[role="log"]').textContent, /Additional message/);
  await tab('Places');
  await tab('Imports');
  assert.equal(filters.querySelector('input').checked, false);
  await click(document.querySelector('button[aria-label="Collapse Feedback"]'));
  assert.equal(document.getElementById('cp-feedback-content').hidden, true);
  await click(document.querySelector('button[aria-label="Expand Feedback"]'));
  assert.equal(filters.querySelector('input').checked, false);
  await click(button('Clear'));
  assert.equal(starts, 1);
  failImports = true;
  await click(document.querySelector('button[aria-label="Select DNA Match File_V5_20261113_183343_413.csv"]'));
  assert.ok(document.querySelector('.cp-load-error'));
  failImports = false;
  await click(button('Retry'));
  assert.equal(document.querySelector('.cp-load-error'), null);
  await act(async () => root.unmount());
  assert.equal(stops, 1);
  dom.window.close();
  console.log('Control panel checks passed: tabs, current stats, selection, uploads, place actions, persistent duplicate preview/export, preview-bound replacement, Feedback filters/collapse and connection cleanup.');
})().catch(error => { console.error(error); dom.window.close(); process.exitCode = 1; });
