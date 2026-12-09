import { settings } from '../../shared/common.js';
import { getToken } from '../../shared/GoogleIDS/libs/googleFuncs.jsx';

const base = window.location.origin.includes('gnthackray') ? settings.GNTServParams.apiBaseUrl : settings.IdServParams.apiBaseUrl;
export async function workspaceRequest(path = '', options = {}) {
    const token = getToken();
    if (!token) throw new Error('Sign in to MayflowerMewsings to view and manage your trees.');
    const response = await fetch(`${base.replace(/\/?$/, '/')}trees/workspace${path}`, {
        ...options, cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(data?.error || (response.status === 401
        ? 'Your sign-in expired. Sign in again, then refresh.' : 'The tree workspace request could not complete.')), { status: response.status });
    return data;
}
export const safeColor = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#5049bf';
export const number = value => Number(value || 0).toLocaleString('en-GB');
export function filterTrees(trees, groups, { name = '', group = '', importId = '', includeInactive = false }) {
    const needle = name.trim().toLocaleLowerCase('en-GB'), tag = group.trim().toLocaleLowerCase('en-GB');
    const names = new Map(groups.map(item => [item.id, item.name]));
    return trees.filter(tree => (includeInactive || tree.isActive) && (!importId || tree.importId === Number(importId))
        && tree.name.toLocaleLowerCase('en-GB').includes(needle)
        && (!tag || [...tree.groupIds.map(id => names.get(id) || ''), ...tree.fileGroups, ...tree.counties.map(county => county.name)]
            .some(value => value.toLocaleLowerCase('en-GB').includes(tag))));
}
// Keep every overlapping segment visible in its own lane; a segment is never repeated for multiple groups.
export function segmentLanes(segments) {
    const lanes = [];
    for (const segment of [...segments].sort((a, b) => a.startBp - b.startBp || a.id - b.id)) {
        let lane = lanes.find(items => items[items.length - 1].endBp <= segment.startBp);
        if (!lane) { lane = []; lanes.push(lane); }
        lane.push(segment);
    }
    return lanes;
}
