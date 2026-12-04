// Run from MayflowerMewsings: node tests/ancestry-links.cjs
// All API responses are simulated. No real tree records or credentials are used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const website = path.resolve(__dirname, '..');
const webRequire = Module.createRequire(path.join(website, 'package.json'));
const { JSDOM } = webRequire('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:1234/ftmtrees' });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'DocumentFragment']) global[name] = windowValue(name);
function windowValue(name) { return name === 'window' ? dom.window : dom.window[name]; }
global.getComputedStyle = window.getComputedStyle.bind(window);
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = webRequire('react');
const { act } = React;
const { createRoot } = webRequire('react-dom/client');
let token = 'simulated-website-token';
const common = { settings: { IdServParams: { apiBaseUrl: 'https://api.example.test/' } }, pobj: { params: '', pobj: '', defaults: {} } };
const source = path.join(website, 'src/pages/search/AncestryLinks.jsx');
function compile(file, customRequire) {
  const item = new Module(file, module); item.filename = file; item.paths = Module._nodeModulePaths(path.dirname(file));
  const ordinary = item.require.bind(item);
  item.require = name => {
    const custom = customRequire?.(name);
    if (custom != null) return typeof custom === 'object' && 'default' in custom ? { __esModule: true, ...custom } : custom;
    return name.endsWith('common.js') ? common : name.endsWith('googleFuncs.jsx') ? { getToken: () => token } : ordinary(name);
  };
  item._compile(webRequire('@swc/core').transformSync(fs.readFileSync(file, 'utf8'), {
    jsc: { target: 'es2020', parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } }, module: { type: 'commonjs' }
  }).code, file);
  return item.exports;
}
const { default: Importer, ancestryRequest, isAncestryFamilyLink } = compile(source);
const url = person => `https://www.ancestry.co.uk/family-tree/tree/123/family?cfpid=${person}`;
const calls = [];
let failSave = 0;
let conflictOnly = false;
let saved = 0;
global.fetch = async (address, options) => {
  assert.equal(options.headers.Authorization, 'Bearer simulated-website-token');
  const body = options.body ? JSON.parse(options.body) : null;
  calls.push({ address, body });
  let value;
  if (address.endsWith('/imports')) value = [{ id: 5, fileName: 'Example.csv', treeCount: 12 }, { id: 6, fileName: 'Other.csv', treeCount: 3 }];
  else if (address.endsWith('/preview')) value = {
    previewToken: conflictOnly ? null : 'bound-preview-token', proposals: conflictOnly
      ? [{ sourceName: 'Existing', treeName: 'Tree A', treeId: 10, url: url(1), existingUrl: url(2), status: 'conflict' }]
      : [
        { sourceName: '<img src=x onerror="alert(1)">', treeName: 'Tree A', treeId: 10, url: url(1), status: 'ready', matchKind: 'annotated' },
        { sourceName: 'Already linked', treeName: 'Tree B', treeId: 11, url: url(2), status: 'unchanged', matchKind: 'exact' },
        { sourceName: 'Conflict', treeName: 'Tree C', treeId: 12, url: url(3), existingUrl: url(4), status: 'conflict' },
        { sourceName: 'Ambiguous', url: 'javascript:alert(1)', status: 'ambiguous' },
        { sourceName: 'Unknown', url: 'https://www.ancestry.co.uk.evil.test/path', status: 'unmatched' },
        { sourceName: 'Repeated', url: url(5), status: 'duplicate' }
      ]
  };
  else if (address.endsWith('/apply')) {
    if (failSave-- > 0) return { ok: false, status: 409, json: async () => ({ error: 'Tree data changed. Preview again.' }) };
    value = { updated: 1, unchanged: 1 };
  } else if (address.endsWith('/ancestry-links')) value = [{ treeId: 10, url: url(9) }, { treeId: 30, url: 'javascript:alert(1)' }];
  else throw new Error('Unexpected simulated endpoint.');
  return { ok: true, status: 200, json: async () => value };
};
const button = name => [...document.querySelectorAll('button')].find(item => item.textContent === name);
const text = () => document.body.textContent;
async function click(item) { assert.ok(item, 'Expected a control'); await act(async () => { item.click(); await new Promise(resolve => setTimeout(resolve, 0)); }); }
async function change(selector, value) {
  await act(async () => {
    const input = document.querySelector(selector);
    const prototype = input.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

(async () => {
  for (const address of [url(123), 'https://www.ancestry.co.uk/family-tree/tree/001/family?cfpid=001']) assert.equal(isAncestryFamilyLink(address), true);
  for (const address of ['javascript:alert(1)', url(1) + '&evil=1', url(1) + '#fragment', url(1).replace('co.uk', 'co.uk.evil.test'), url(1).replace('https:', 'http:'), 'https://user@www.ancestry.co.uk/family-tree/tree/1/family?cfpid=2']) assert.equal(isAncestryFamilyLink(address), false);
  let root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(Importer, { onSaved: async () => { saved++; } })));
  assert.equal(calls.length, 0);
  await click(button('Link trees to Ancestry'));
  assert.equal(calls.at(-1).address, 'https://api.example.test/trees/ancestry-links/imports');
  await change('#ancestry-tree-import', '5');
  const html = '<tbody><tr><script>window.pastedHtmlRan=true</script></tr></tbody>';
  await change('#ancestry-search-html', html);
  await click(button('Preview links'));
  assert.deepEqual(calls.at(-1).body, { importId: 5, html });
  assert.match(text(), /Ready to save: 1/); assert.match(text(), /Existing link differs: 1/);
  assert.equal(document.querySelectorAll('img').length, 0);
  assert.equal(window.pastedHtmlRan, undefined);
  assert.equal(document.querySelectorAll('a[href^="javascript:"]').length, 0);
  assert.ok(document.querySelector(`a[href="${url(1)}"]`));
  assert.ok(document.querySelector(`a[href="${url(4)}"]`));
  await change('#ancestry-tree-import', '6');
  assert.equal(button('Save matched links'), undefined);
  await change('#ancestry-tree-import', '5');
  await click(button('Preview links'));
  await change('#ancestry-search-html', html + ' ');
  assert.equal(button('Save matched links'), undefined);
  await click(button('Preview links'));
  failSave = 1;
  await click(button('Save matched links'));
  assert.match(text(), /Tree data changed/);
  assert.equal(button('Save matched links'), undefined);
  assert.equal(saved, 0);
  await click(button('Preview links'));
  await click(button('Save matched links'));
  assert.deepEqual(calls.at(-1).body, { importId: 5, previewToken: 'bound-preview-token' });
  assert.equal(saved, 1);
  assert.match(text(), /Saved 1 Ancestry link/);
  conflictOnly = true;
  await click(button('Preview links'));
  assert.equal(button('Save matched links'), undefined);
  const previewsBefore = calls.filter(call => call.address.endsWith('/preview')).length;
  await change('#ancestry-search-html', 'é'.repeat(600000));
  await click(button('Preview links'));
  assert.equal(calls.filter(call => call.address.endsWith('/preview')).length, previewsBefore);
  assert.match(text(), /no larger than 1 MiB/);
  const fileInput = document.querySelector('input[type="file"]');
  let reads = 0;
  await act(async () => {
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [{ size: 1024 * 1024 + 1, text: async () => { reads++; return 'bad'; } }] });
    fileInput.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  assert.equal(reads, 0);
  assert.equal(document.querySelector('textarea').value, '');
  await act(async () => root.unmount());
  token = '';
  const count = calls.length;
  await assert.rejects(ancestryRequest('/imports'), /Sign in/);
  assert.equal(calls.length, count);
  token = 'simulated-website-token';

  // Owned link data is loaded separately; public tree rows cannot supply URLs.
  const tableState = { rows: [{ id: 10, ancestryLink: 'javascript:bad' }, { id: 20, ancestryLink: url(20) }], refetch: async () => {} };
  const { default: Trees } = compile(path.join(website, 'src/pages/search/trs.jsx'), name => {
    if (name === './AncestryLinks.jsx') return { default: () => null, ancestryRequest, isAncestryFamilyLink };
    if (name.includes('GenericToolbar')) return { default: () => null };
    if (name.includes('TableWrapper')) return { default: props => React.createElement('div', null, props.children) };
    if (name.includes('GenericTable')) return { default: props => React.createElement('div', null, props.state.rows.map(row => React.createElement('div', { key: row.id, 'data-tree': row.id }, props.customCellRender.ancestryLink(row)))) };
    if (name.includes('useTable')) return { useTableState: () => tableState };
    if (name.includes('qryStringFuncs')) return { getParams: () => ({}) };
    if (name === '@apollo/client') return { gql: strings => strings.join('') };
  });
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Trees)); await new Promise(resolve => setTimeout(resolve, 0)); });
  assert.equal(document.querySelector('[data-tree="10"] a').href, url(9));
  assert.equal(document.querySelector('[data-tree="20"] a'), null);
  await act(async () => root.unmount());
  // The enriched Ancestry column has no server sort field. Other headers still sort.
  assert.equal(tableState.headCells.find(cell => cell.id === 'ancestryLink').sortable, false);
  const sorts = [];
  const { default: TableHeader } = compile(path.join(website, 'src/features/Table/TableHeaderFromState.jsx'), name => {
    if (name.endsWith('styleFuncs.jsx')) return { useStyles: () => ({ visuallyHidden: 'test-hidden' }) };
  });
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement('table', null, React.createElement(TableHeader, {
    state: { headCells: tableState.headCells, order: 'asc', orderBy: 'ancestryLink', onRequestSort: (_, property) => sorts.push(property) }
  }))));
  const ancestryHeader = [...document.querySelectorAll('th')].find(cell => cell.textContent === 'Ancestry');
  assert.ok(ancestryHeader);
  assert.equal(ancestryHeader.querySelector('[role="button"]'), null);
  assert.equal(ancestryHeader.hasAttribute('aria-sort'), false);
  await click(ancestryHeader);
  assert.deepEqual(sorts, []);
  const nameHeader = [...document.querySelectorAll('th')].find(cell => cell.textContent === 'Name');
  await click(nameHeader.querySelector('[role="button"]'));
  assert.deepEqual(sorts, ['name']);
  await act(async () => root.unmount());
  dom.window.close();
  console.log('Ancestry-link UI checks passed: sign-in, import scope, preview invalidation, safe text/URLs, conflict handling, size limits, token-bound save, owned tree-link rendering and non-sortable Ancestry header.');
})().catch(error => { console.error(error); dom.window.close(); process.exitCode = 1; });
