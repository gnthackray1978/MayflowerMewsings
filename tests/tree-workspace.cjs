// Run with node tests/tree-workspace.cjs. Uses simulated API data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const website = path.resolve(__dirname, '..');
const webRequire = Module.createRequire(path.join(website, 'package.json'));
const { JSDOM } = webRequire('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:1234/ftmtrees' });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'DocumentFragment']) global[name] = name === 'window' ? dom.window : dom.window[name];
global.getComputedStyle = window.getComputedStyle.bind(window);
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = webRequire('react'), { act } = React, { createRoot } = webRequire('react-dom/client');
const cache = new Map(); let token = 'site-token';
function compile(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const item = new Module(file, module); item.filename = file; item.paths = Module._nodeModulePaths(path.dirname(file)); cache.set(file, item);
    const ordinary = item.require.bind(item);
    item.require = name => {
        if (name.endsWith('.css')) return {};
        if (name.endsWith('common.js')) return { settings: { IdServParams: { apiBaseUrl: 'https://api.example.test/' } } };
        if (name.endsWith('googleFuncs.jsx')) return { getToken: () => token };
        if (name.startsWith('.')) return compile(path.resolve(path.dirname(file), name));
        return ordinary(name);
    };
    item._compile(webRequire('@swc/core').transformSync(fs.readFileSync(file, 'utf8'), {
        jsc: { target: 'es2020', parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } }, module: { type: 'commonjs' }
    }).code, file);
    return item.exports;
}
const source = path.join(website, 'src/pages/search');
const { default: Workspace } = compile(path.join(source, 'TreeWorkspace.jsx'));
const { filterTrees, segmentLanes, workspaceRequest } = compile(path.join(source, 'workspaceApi.js'));
const tree = (id, name, values = {}) => ({ id, importId: 5, importName: 'People.csv', name, personCount: 100, cm: 50, isActive: true, ancestryLink: null, counties: [], groupIds: [], fileGroups: ['People.csv'], locatedPeople: 0, segmentCount: 0, ...values });
let data, segments, calls, failMembership, deferredMembership, nextGroup = 20, nextSegment = 100;
let savedNotes = {}, failNotes = false, pendingNotes = null;
const reference = { GRCh37: Array(23).fill(249250621), GRCh38: Array(23).fill(248956422) };
const clone = value => JSON.parse(JSON.stringify(value));
const request = async (url = '', options = {}) => {
    const method = options.method || 'GET', body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, method, body });
    if (url.startsWith('?')) return clone(data);
    if (url === '/reference') return reference;
    if (method === 'GET' && /^\/\d+$/.test(url)) return { segments: clone(segments.filter(item => item.treeId === Number(url.slice(1)))), importedSegmentNotes: [], notes: savedNotes[Number(url.slice(1))] || '' };
    if (url.startsWith('/segments?')) return clone(segments);
    let match;
    if ((match = url.match(/^\/(\d+)\/notes$/))) {
        if (failNotes) { failNotes = false; throw new Error('Notes were not saved'); }
        if (pendingNotes) await new Promise(resolve => { pendingNotes.resolve = resolve; });
        const treeId = Number(match[1]); savedNotes[treeId] = body.notes;
        return { treeId, notes: body.notes };
    }
    if ((match = url.match(/^\/(\d+)\/groups\/(\d+)$/))) {
        if (failMembership) { failMembership = false; throw new Error('Membership was not saved'); }
        if (deferredMembership) await new Promise(resolve => { deferredMembership.resolve = resolve; });
        const row = data.trees.find(item => item.id === Number(match[1])), id = Number(match[2]);
        row.groupIds = body.isMember ? [...new Set([...row.groupIds, id])] : row.groupIds.filter(value => value !== id);
        return { treeId: row.id, groupId: id, isMember: body.isMember };
    }
    if (url === '/groups' || /^\/groups\/\d+$/.test(url)) {
        const id = url === '/groups' ? ++nextGroup : Number(url.split('/')[2]);
        data.groups = data.groups.filter(item => item.id !== id);
        if (method === 'DELETE') { data.trees.forEach(item => { item.groupIds = item.groupIds.filter(value => value !== id); }); return { deleted: true }; }
        const result = { id, ...body }; data.groups.push(result); return result;
    }
    if ((match = url.match(/^\/(\d+)\/segments(?:\/(\d+))?$/))) {
        const id = match[2] ? Number(match[2]) : ++nextSegment, treeId = Number(match[1]);
        segments = segments.filter(item => item.id !== id);
        if (method === 'DELETE') return { deleted: true };
        const result = { id, treeId, treeName: data.trees.find(item => item.id === treeId).name, ...body }; segments.push(result); return result;
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
};
const text = () => document.body.textContent;
const buttons = name => [...document.querySelectorAll('button')].filter(item => item.textContent.trim() === name);
const button = name => buttons(name)[0];
const control = name => {
    const label = [...document.querySelectorAll('label')].reverse().find(item => item.firstChild?.textContent.trim() === name || item.textContent.trim() === name);
    return label?.querySelector('input,select,textarea') || (label?.htmlFor ? document.getElementById(label.htmlFor) : undefined);
};
async function flush(task = () => {}) { await act(async () => { await task(); await new Promise(resolve => setTimeout(resolve, 20)); }); }
async function click(item) { assert.ok(item, 'Expected control'); await flush(() => item.click()); }
async function change(item, value) {
    assert.ok(item, 'Expected input'); await flush(() => {
        const prototype = item.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : item.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(item, value);
        item.dispatchEvent(new window.Event(item.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    });
}
const selectTree = name => click([...document.querySelectorAll('.tw-tree-choice')].find(item => item.querySelector('strong').textContent === name));
let root;
(async () => {
    data = { groups: [{ id: 10, name: 'Priority', color: '#123456' }, { id: 11, name: 'Thackray line', color: '#654321' }], trees: [
        tree(1, 'Alex!Ellul', { groupIds: [10, 11], counties: [{ name: 'Lincolnshire', people: 58 }, { name: 'Yorkshire', people: 32 }], locatedPeople: 70, ancestryLink: 'https://www.ancestry.co.uk/family-tree/tree/123/family?cfpid=456' }),
        tree(2, 'Beta', { counties: [{ name: 'Norfolk', people: 14 }], ancestryLink: 'javascript:alert(1)' }),
        tree(3, 'Alex Harriet', { groupIds: [11], counties: [{ name: 'Norfolk', people: 5 }] }),
        tree(4, 'Inactive', { isActive: false, groupIds: [10] })
    ] }; segments = []; calls = [];
    assert.deepEqual(filterTrees(data.trees, data.groups, { name: ' ALEX ', group: 'lincoln' }).map(item => item.id), [1]);
    assert.deepEqual(filterTrees(data.trees, data.groups, { group: 'thack' }).map(item => item.id), [1, 3]);
    assert.equal(filterTrees(data.trees, data.groups, { group: 'people.csv' }).length, 3);
    assert.equal(filterTrees(data.trees, data.groups, { includeInactive: true }).length, 4);
    assert.equal(filterTrees(data.trees, data.groups, { importId: '99' }).length, 0);
    const lanes = segmentLanes([{ id: 1, startBp: 1, endBp: 10 }, { id: 2, startBp: 5, endBp: 12 }, { id: 3, startBp: 10, endBp: 15 }]);
    assert.deepEqual(lanes.map(lane => lane.map(item => item.id)), [[1, 3], [2]]);
    let fetched;
    global.fetch = async (address, options) => { fetched = { address, options }; return { ok: true, json: async () => data }; };
    await workspaceRequest('?includeInactive=true');
    assert.equal(fetched.address, 'https://api.example.test/trees/workspace?includeInactive=true');
    assert.equal(fetched.options.headers.Authorization, 'Bearer site-token');assert.equal(fetched.options.cache, 'no-store');
    token = ''; await assert.rejects(workspaceRequest(), /Sign in/); token = 'site-token';
    root = createRoot(document.getElementById('root')); await flush(() => root.render(React.createElement(Workspace, { request })));
    assert.match(text(), /3 of 3 trees/); assert.equal(document.querySelector('.tw-detail h2').textContent, 'Alex!Ellul');
    assert.ok(document.querySelector('a[href^="https://www.ancestry.co.uk/"]'));
    await change(control('Tree name'), 'alex'); await change(control('Group'), 'lincoln');
    assert.match(text(), /1 of 3 trees/); assert.equal(document.querySelectorAll('.tw-tree-choice').length, 1);
    await change(control('Group'), 'no such group');
    assert.match(document.querySelector('.tw-detail').textContent, /No matching trees/); assert.equal(document.querySelector('.tw-detail a'), null);
    await click(button('Clear filters')); await selectTree('Beta');
    assert.equal(document.querySelector('.tw-detail a[href^="javascript:"]'), null);
    await selectTree('Alex!Ellul');
    failMembership = true; await click(control('Thackray line')); assert.equal(control('Thackray line').checked, true); assert.match(text(), /Membership was not saved/);
    deferredMembership = {}; await click(control('Thackray line')); await selectTree('Beta');
    await flush(() => deferredMembership.resolve()); deferredMembership = null;
    assert.equal(control('Thackray line').checked, false); // Response for Alex cannot change Beta.
    await selectTree('Alex!Ellul'); assert.equal(control('Thackray line').checked, false); assert.equal(control('Priority').checked, true);
    await click(button('+ New group')); await change(control('Group name'), 'New interest'); await click(button('Create group'));
    assert.ok(control('New interest')); await click(control('New interest'));
    assert.equal(calls.at(-1).body.isMember, true);
    await click(document.querySelector('[aria-label="Edit New interest"]')); await change(control('Group name'), 'Renamed interest'); await click(button('Save group')); assert.ok(control('Renamed interest'));
    await click(document.querySelector('[aria-label="Edit Renamed interest"]')); await click(button('Delete…')); await click(button('Delete group'));
    assert.equal(control('Renamed interest'), undefined);
    await click(button('Notes'));
    const draft = 'Research log\nÃ‰lise: <script>plain text</script>\n';
    await change(control('Tree notes'), draft);
    assert.equal(button('Save notes').disabled, false);
    await click(button('Groups')); await click(button('Notes')); assert.equal(control('Tree notes').value, draft);
    await selectTree('Beta'); assert.equal(control('Tree notes').value, '');
    await change(control('Tree notes'), 'Beta draft'); await selectTree('Alex!Ellul'); assert.equal(control('Tree notes').value, draft);
    failNotes = true; await click(button('Save notes')); assert.match(text(), /Notes were not saved/);
    assert.equal(control('Tree notes').value, draft); assert.equal(savedNotes[1], undefined);
    pendingNotes = {}; await click(button('Save notes')); await selectTree('Beta');
    assert.equal(control('Tree notes').value, 'Beta draft');
    await flush(() => pendingNotes.resolve()); pendingNotes = null;
    assert.equal(control('Tree notes').value, 'Beta draft'); assert.equal(savedNotes[1], draft);
    await selectTree('Alex!Ellul'); assert.equal(control('Tree notes').value, draft); assert.equal(button('Save notes').disabled, true);
    assert.equal(document.querySelectorAll('script,img').length, 0);
    await change(control('Tree notes'), 'Unwanted edit'); await click(button('Discard changes')); assert.equal(control('Tree notes').value, draft);
    await change(control('Tree notes'), ''); await click(button('Save notes')); assert.equal(savedNotes[1], '');
    await selectTree('Beta'); assert.equal(control('Tree notes').value, 'Beta draft'); await click(button('Discard changes')); assert.equal(control('Tree notes').value, '');
    await selectTree('Alex!Ellul');
    await click(button('DNA segments')); await click(button('+ Add segment'));
    await change(control('Start position (bp)'), '2000000'); await change(control('End position (bp)'), '1000000'); await change(control('Shared cM'), '12.5');
    await click(button('Save segment')); assert.match(text(), /end must follow start/); assert.equal(segments.length, 0);
    await change(control('End position (bp)'), '3000000'); await change(control('Source (optional)'), '<img src=x onerror=alert(1)>'); await click(button('Save segment'));
    assert.equal(segments.length, 1); assert.equal(document.querySelectorAll('img').length, 0);
    assert.equal(document.querySelectorAll('.tw-segment-mark').length, 1);
    await click(document.querySelector('[aria-label="Edit segment 101"]')); await change(control('Genome build'), 'GRCh38'); await change(control('Side'), 'Maternal'); await click(button('Save segment'));
    assert.equal(segments[0].genomeBuild, 'GRCh38'); assert.equal(segments[0].side, 'Maternal');
    await click(button('DNA map')); // Map starts at GRCh37; incompatible builds remain hidden.
    const dialog = document.querySelector('.tw-map-dialog'); assert.equal(dialog.querySelectorAll('.tw-segment-mark').length, 0);
    await change([...dialog.querySelectorAll('label')].find(item => item.firstChild.textContent === 'Genome build').querySelector('select'), 'GRCh38');
    assert.equal(dialog.querySelectorAll('.tw-segment-mark').length, 1); // Tree belongs to several groups, still one segment.
    await click(dialog.querySelector('.tw-segment-mark')); assert.match(dialog.textContent, /Selected DNA segment|2,000,000/);
    await click(button('Open tree')); assert.equal(document.querySelector('.tw-detail h2').textContent, 'Alex!Ellul');
    await click(document.querySelector('[aria-label="Delete segment 101"]')); await click(button('Delete segment')); assert.equal(segments.length, 0);
    await flush(() => root.unmount());
    data.trees = Array.from({ length: 61 }, (_, index) => tree(index + 1, `Tree ${index + 1}`));
    root = createRoot(document.getElementById('root')); await flush(() => root.render(React.createElement(Workspace, { request })));
    assert.equal(document.querySelectorAll('.tw-tree-choice').length, 50); await click(button('Next')); assert.equal(document.querySelectorAll('.tw-tree-choice').length, 11); assert.equal(document.querySelector('.tw-detail h2').textContent, 'Tree 51');
    await flush(() => root.unmount()); dom.window.close();
    console.log('Tree workspace checks passed: combined search, county/file groups, owner-authenticated requests, safe links/text, membership failure and in-flight selection changes, group CRUD, segment validation/CRUD, build separation, map deduplication, notes save/clear, draft retention, failed saves, in-flight tree changes and paging.');
})().catch(async error => { console.error(error); await act(async () => root?.unmount()); dom.window.close(); process.exitCode = 1; });
