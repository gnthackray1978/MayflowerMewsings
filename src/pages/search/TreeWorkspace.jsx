import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import AncestryLinks, { isAncestryFamilyLink } from './AncestryLinks.jsx';
import { SegmentMap, SegmentPanel } from './TreeSegments.jsx';
import TreeNotes from './TreeNotes.jsx';
import { workspaceRequest, filterTrees, safeColor, number } from './workspaceApi.js';
import './TreeWorkspace.css';

const empty = { trees: [], groups: [] };
const pageSize = 50;
const initialQuery = key => new URLSearchParams(window.location.search).get(key) || '';
export default function TreeWorkspace({ request = workspaceRequest }) {
    const [data, setData] = useState(empty), [reference, setReference] = useState(null);
    const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState('');
    const [revision, setRevision] = useState(0), [detailRevision, setDetailRevision] = useState(0);
    const [name, setName] = useState(() => initialQuery('treeName')), [group, setGroup] = useState(() => initialQuery('group'));
    const [importId, setImportId] = useState(''), [includeInactive, setIncludeInactive] = useState(false);
    const [selectedId, setSelectedId] = useState(() => Number(initialQuery('treeId')) || null), [page, setPage] = useState(0);
    const [noteDrafts, setNoteDrafts] = useState({}), [notesStatus, setNotesStatus] = useState(null);
    const [tab, setTab] = useState('groups'), [detail, setDetail] = useState(null);
    const [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('');
    const [groupDialog, setGroupDialog] = useState(null), [deleteGroup, setDeleteGroup] = useState(null);
    const [ancestryOpen, setAncestryOpen] = useState(false), [mapOpen, setMapOpen] = useState(false);
    const pending = useRef(false), mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const reload = useCallback(() => { setRevision(value => value + 1); setDetailRevision(value => value + 1); }, []);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true); setLoadError('');
        Promise.all([request('?includeInactive=true', { signal: controller.signal }), request('/reference', { signal: controller.signal })])
            .then(([snapshot, lengths]) => { if (!controller.signal.aborted) { setData(snapshot); setReference(lengths); } })
            .catch(failure => { if (!controller.signal.aborted) setLoadError(failure.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [revision, request]);
    const visible = useMemo(() => filterTrees(data.trees, data.groups, { name, group, importId, includeInactive }), [data, name, group, importId, includeInactive]);
    const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
    const currentPage = Math.min(page, pageCount - 1), pageTrees = visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
    const selected = pageTrees.find(tree => tree.id === selectedId) || pageTrees[0] || null;
    const treeId = selected?.id;
    useEffect(() => {
        if (!treeId) { setDetail(null); return undefined; }
        const controller = new AbortController();
        setDetail({ treeId, loading: true });
        request(`/${treeId}`, { signal: controller.signal }).then(result => {
            if (!controller.signal.aborted) setDetail({ treeId, data: result });
        }).catch(failure => { if (!controller.signal.aborted) setDetail({ treeId, error: failure.message }); });
        return () => controller.abort();
    }, [treeId, detailRevision, request]);
    const imports = useMemo(() => [...new Map(data.trees.map(tree => [tree.importId, tree.importName])).entries()], [data]);
    const groupOptions = useMemo(() => [
        ...data.groups.map(item => ({ value: item.name, label: 'Research group' })),
        ...[...new Set(data.trees.flatMap(tree => tree.counties.map(county => county.name)))].sort().map(value => ({ value, label: 'Automatic county' })),
        ...[...new Set(data.trees.flatMap(tree => tree.fileGroups))].sort().map(value => ({ value, label: 'File group' }))
    ], [data]);
    const scopedCount = data.trees.filter(tree => (includeInactive || tree.isActive) && (!importId || tree.importId === Number(importId))).length;
    const clear = () => { setName(''); setGroup(''); setPage(0); };
    const working = useCallback(value => { pending.current = value; if (mounted.current) setBusy(value); }, []);
    const change = async task => {
        if (pending.current) return;
        working(true); setError(''); setNotice('');
        try { await task(); } catch (failure) { if (mounted.current) setError(failure.message); }
        finally { working(false); }
    };
    const membership = (tree, item, checked) => change(async () => {
        await request(`/${tree.id}/groups/${item.id}`, { method: 'PUT', body: JSON.stringify({ isMember: checked }) });
        if (!mounted.current) return;
        setData(current => ({ ...current, trees: current.trees.map(row => row.id !== tree.id ? row
            : { ...row, groupIds: checked ? [...new Set([...row.groupIds, item.id])] : row.groupIds.filter(id => id !== item.id) }) }));
        setNotice(`Saved groups for ${tree.name}.`);
    });
    const saveGroup = async value => {
        const result = await request(groupDialog.id ? `/groups/${groupDialog.id}` : '/groups', { method: groupDialog.id ? 'PUT' : 'POST', body: JSON.stringify(value) });
        if (mounted.current) {
            setData(current => ({ ...current, groups: [...current.groups.filter(item => item.id !== result.id), result].sort((a, b) => a.name.localeCompare(b.name)) }));
            setGroupDialog(null); setNotice(`Saved research group “${result.name}”.`);
        }
    };
    const removeGroup = () => change(async () => {
        const target = deleteGroup;
        await request(`/groups/${target.id}`, { method: 'DELETE' });
        if (!mounted.current) return;
        setData(current => ({ groups: current.groups.filter(item => item.id !== target.id), trees: current.trees.map(tree => ({ ...tree, groupIds: tree.groupIds.filter(id => id !== target.id) })) }));
        setDeleteGroup(null); setNotice(`Deleted research group “${target.name}”.`);
    });
    const segmentChanged = useCallback((id, delta) => {
        if (!mounted.current) return;
        setData(current => ({ ...current, trees: current.trees.map(tree => tree.id === id ? { ...tree, segmentCount: Math.max(0, tree.segmentCount + delta) } : tree) }));
        setDetailRevision(value => value + 1);
    }, []);
    const editNotes = value => {
        const id = selected.id, saved = detail?.treeId === id ? detail.data?.notes || '' : '';
        setNoteDrafts(current => {
            const next = { ...current };
            if (value === saved) delete next[id]; else next[id] = value;
            return next;
        });
        setNotesStatus(null);
    };
    const discardNotes = () => {
        const id = selected.id;
        setNoteDrafts(current => { const next = { ...current }; delete next[id]; return next; });
        setNotesStatus(null);
    };
    const saveNotes = async (tree, notes) => {
        if (pending.current) return;
        working(true); setNotesStatus({ treeId: tree.id, saving: true });
        try {
            const result = await request(`/${tree.id}/notes`, { method: 'PUT', body: JSON.stringify({ notes }) });
            if (!mounted.current) return;
            setDetail(current => current?.treeId === tree.id && current.data ? { ...current, data: { ...current.data, notes: result.notes } } : current);
            setNoteDrafts(current => {
                if (current[tree.id] !== notes) return current;
                const next = { ...current }; delete next[tree.id]; return next;
            });
            setNotesStatus({ treeId: tree.id, message: `Notes saved for ${tree.name}.` });
        } catch (failure) {
            if (mounted.current) setNotesStatus({ treeId: tree.id, error: failure.message });
        } finally { working(false); }
    };
    const tabKeys = ['groups', 'counties', 'segments', 'notes'];
    const tabKeyDown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const index = tabKeys.indexOf(tab);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabKeys.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabKeys.length) % tabKeys.length;
        setTab(tabKeys[next]); document.getElementById(`tw-tab-${tabKeys[next]}`)?.focus();
    };
    const pagination = <div className="tw-pagination">
        <button className="tw-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span>{currentPage + 1} / {pageCount}</span>
        <button className="tw-button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
    </div>;
    return <main className="tree-workspace">
        <div className="tw-toolbar"><div><h1>Tree workspace</h1><p>{loading ? 'Loading your trees…' : `${number(data.trees.filter(tree => tree.isActive).length)} active trees`}</p></div>
            <div className="tw-actions"><button className="tw-button" onClick={reload} disabled={busy || loading}>Refresh</button>
                <button className="tw-button" onClick={() => setAncestryOpen(true)} disabled={busy}>Link to Ancestry</button>
                <button className="tw-button" onClick={() => setMapOpen(true)} disabled={busy || !visible.length || !reference}>DNA map</button>
                <button className="tw-button tw-primary" onClick={() => setGroupDialog({ name: '', color: '#7060c9' })} disabled={busy || loading || !!loadError}>+ New group</button></div>
        </div>
        {loadError && <div className="tw-error" role="alert">{loadError} <button className="tw-button" onClick={reload}>Retry</button></div>}
        <section className="tw-surface" aria-label="Match trees">
            <div className="tw-filters" role="search" aria-label="Find a match tree">
                <label>Tree name<input type="search" placeholder="Search tree names…" value={name} onChange={event => { setName(event.target.value); setPage(0); }} /></label>
                <label>Group<input type="search" list="tw-group-options" placeholder="Search or choose a group…" value={group} onChange={event => { setGroup(event.target.value); setPage(0); }} />
                    <datalist id="tw-group-options">{groupOptions.map(item => <option key={`${item.label}:${item.value}`} value={item.value} label={item.label} />)}</datalist></label>
                <button className="tw-button" disabled={!name && !group} onClick={clear}>Clear filters</button>
                <div className="tw-filter-summary"><span role="status" aria-live="polite">{number(visible.length)} of {number(scopedCount)} trees</span>
                    <div className="tw-scope">{imports.length > 1 && <label>Import<select aria-label="Import" value={importId} onChange={event => { setImportId(event.target.value); setPage(0); }}><option value="">All imports</option>{imports.map(([id, filename]) => <option key={id} value={id}>{filename} (#{id})</option>)}</select></label>}
                        <label className="tw-check"><input type="checkbox" checked={includeInactive} onChange={event => { setIncludeInactive(event.target.checked); setPage(0); }} /> Include inactive</label></div>
                </div>
            </div>
            <div className="tw-body"><aside className="tw-sidebar" aria-label="Matching trees"><h2>Your trees · {number(visible.length)}</h2>
                <div className="tw-tree-list">{pageTrees.map(tree => <button className={`tw-tree-choice${selected?.id === tree.id ? ' is-selected' : ''}`} key={tree.id} aria-pressed={selected?.id === tree.id} onClick={() => setSelectedId(tree.id)}>
                    <strong>{tree.name}</strong><span>{number(tree.personCount)} people · {number(tree.cm)} cM{!tree.isActive ? ' · Inactive' : ''}</span><small>{tree.importName}</small>
                </button>)}{!visible.length && <p className="tw-muted">{loading ? 'Loading…' : 'No matching trees'}</p>}</div>
                {pageCount > 1 && pagination}
            </aside><section className="tw-detail" aria-label="Selected tree">
                {selected ? <>
                    <div className="tw-mobile-picker"><label>Tree<select aria-label="Tree" value={selected.id} onChange={event => setSelectedId(Number(event.target.value))}>{pageTrees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}</select></label>{pageCount > 1 && pagination}</div>
                    <p className="tw-eyebrow">Tree details</p><div className="tw-detail-heading"><div><h2>{selected.name}</h2><p>{number(selected.personCount)} people · {number(selected.cm)} cM · {selected.isActive ? 'Active' : 'Inactive'}</p><small className="tw-muted">{selected.importName}</small></div>
                        {isAncestryFamilyLink(selected.ancestryLink) ? <a className="tw-button" href={selected.ancestryLink} target="_blank" rel="noopener noreferrer">Open in Ancestry ↗</a> : <button className="tw-button" onClick={() => setAncestryOpen(true)}>Add Ancestry link</button>}</div>
                    <div className="tw-tabs" role="tablist" aria-label="Tree details">{[['groups', 'Groups'], ['counties', 'Counties'], ['segments', 'DNA segments'], ['notes', 'Notes']].map(([key, label]) => <button key={key} id={`tw-tab-${key}`} role="tab" tabIndex={tab === key ? 0 : -1} onKeyDown={tabKeyDown} aria-selected={tab === key} aria-controls="tw-detail-panel" className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}{key === 'notes' && noteDrafts[selected.id] !== undefined && <span className="tw-unsaved-dot" aria-label="Unsaved changes" />}{key === 'segments' && selected.segmentCount ? ` (${selected.segmentCount})` : ''}</button>)}</div>
                    <div role="tabpanel" id="tw-detail-panel" aria-labelledby={`tw-tab-${tab}`}>
                        {tab === 'groups' && <div className="tw-two-panels"><section className="tw-panel"><h3>My research groups</h3><p className="tw-muted">This tree can belong to several groups.</p>
                            {!data.groups.length && <p className="tw-empty">Create your first research group to organise trees you want to investigate.</p>}
                            {data.groups.map(item => <div className="tw-group-row" key={item.id}><label className="tw-check"><input type="checkbox" checked={selected.groupIds.includes(item.id)} disabled={busy || loading} onChange={event => membership(selected, item, event.target.checked)} /><span className="tw-dot" style={{ background: safeColor(item.color) }} />{item.name}</label><button className="tw-link-button" disabled={busy} aria-label={`Edit ${item.name}`} onClick={() => setGroupDialog(item)}>Edit</button></div>)}
                            <button className="tw-button" disabled={busy || loading} onClick={() => setGroupDialog({ name: '', color: '#7060c9' })}>+ Create a group</button>
                            <div className="tw-section"><h3>County groups <span className="tw-badge tw-auto">Automatic</span></h3><div className="tw-chips">{selected.counties.map(item => <button className="tw-chip tw-auto" key={item.name} onClick={() => { setGroup(item.name); setPage(0); }}>{item.name}</button>)}</div><p className="tw-note">Membership follows recognised county names in recorded births and deaths.</p></div>
                            {!!selected.fileGroups.length && <div className="tw-section"><h3>File groups</h3><div className="tw-chips">{selected.fileGroups.map(item => <button key={item} className="tw-chip" onClick={() => { setGroup(item); setPage(0); }}>{item}</button>)}</div></div>}
                        </section><section className="tw-panel"><CountyBreakdown tree={selected} browse={value => { setGroup(value); setPage(0); }} /></section></div>}
                        {tab === 'counties' && <section className="tw-panel"><CountyBreakdown tree={selected} browse={value => { setGroup(value); setPage(0); }} /></section>}
                        {tab === 'notes' && <TreeNotes detail={detail?.treeId === selected.id ? detail : null} draft={noteDrafts[selected.id]} busy={busy} status={notesStatus?.treeId === selected.id ? notesStatus : null}
                            onChange={editNotes} onDiscard={discardNotes} onSave={value => saveNotes(selected, value)} onRetry={() => setDetailRevision(value => value + 1)} />}
                        {tab === 'segments' && <SegmentPanel key={selected.id} tree={selected} detail={detail?.treeId === selected.id ? detail : null} reference={reference} request={request} busy={busy} onBusyChange={working} onChanged={segmentChanged} onRetry={() => setDetailRevision(value => value + 1)} />}
                    </div>
                </> : <div className="tw-empty-state"><h2>{loading ? 'Loading your trees…' : 'No matching trees'}</h2><p>Try another tree name or group, or clear the filters.</p><button className="tw-button" onClick={clear}>Show all trees</button>{!data.trees.length && !loading && !loadError && <a className="tw-button" href="/controlpanel">Import a tree</a>}</div>}
            </section></div>
        </section>
        {error && <p className="tw-error" role="alert">{error}</p>}{notice && <p className="tw-status" role="status">{notice}</p>}
        <GroupDialog key={groupDialog?.id || (groupDialog ? 'new' : 'closed')} group={groupDialog} onClose={() => setGroupDialog(null)} save={saveGroup} onDelete={item => { setGroupDialog(null); setDeleteGroup(item); }} onBusyChange={working} />
        <Dialog className="tw-dialog" open={!!deleteGroup} onClose={() => { if (!busy) setDeleteGroup(null); }} maxWidth="xs" fullWidth><DialogTitle>Delete research group?</DialogTitle><DialogContent><p>Delete “{deleteGroup?.name}” and its memberships? Trees, Ancestry links and DNA segments are kept.</p>{error && <p role="alert" className="tw-error">{error}</p>}</DialogContent><DialogActions><button className="tw-button" disabled={busy} onClick={() => setDeleteGroup(null)}>Cancel</button><button className="tw-button tw-danger" disabled={busy} onClick={removeGroup}>Delete group</button></DialogActions></Dialog>
        <Dialog className="tw-dialog" open={ancestryOpen} onClose={() => setAncestryOpen(false)} maxWidth="lg" fullWidth><DialogTitle>Link trees to Ancestry</DialogTitle><DialogContent>{ancestryOpen && <AncestryLinks initiallyOpen onSaved={reload} />}</DialogContent><DialogActions><button className="tw-button" onClick={() => setAncestryOpen(false)}>Close</button></DialogActions></Dialog>
        {mapOpen && <SegmentMap trees={visible} groups={data.groups} importId={importId} includeInactive={includeInactive} reference={reference} request={request} onClose={() => setMapOpen(false)} onOpenTree={id => { setSelectedId(id); setPage(Math.max(0, Math.floor(visible.findIndex(tree => tree.id === id) / pageSize))); setTab('segments'); setMapOpen(false); }} />}
    </main>;
}

function CountyBreakdown({ tree, browse }) {
    return <><h3>Counties in this tree</h3><p className="tw-muted">People with a recorded birth or death in each county.</p>
        {!tree.counties.length && <p className="tw-empty">No recognised county names in the current records.</p>}
        {tree.counties.map(item => <div className="tw-county" key={item.name}><div><button className="tw-link-button" onClick={() => browse(item.name)}>{item.name}</button><span>{number(item.people)} people</span></div><div className="tw-meter" role="img" aria-label={`${item.name}: ${item.people} of ${tree.personCount} people`}><span style={{ width: `${Math.min(100, 100 * item.people / Math.max(1, tree.personCount))}%` }} /></div></div>)}
        <p className="tw-note">{number(tree.locatedPeople)} of {number(tree.personCount)} people have a recognised county. A person can contribute to more than one county. Unrecognised locations are left unassigned.</p>
        {tree.counties[0] && <button className="tw-button" onClick={() => browse(tree.counties[0].name)}>Browse {tree.counties[0].name} matches</button>}
    </>;
}

function GroupDialog({ group, onClose, save, onDelete, onBusyChange }) {
    const [name, setName] = useState(group?.name || ''), [color, setColor] = useState(group?.color || '#7060c9');
    const [saving, setSaving] = useState(false), [error, setError] = useState('');
    const mounted = useRef(true), pending = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const submit = async event => {
        event.preventDefault(); if (pending.current || !name.trim()) return;
        pending.current = true; setSaving(true); setError(''); onBusyChange(true);
        try { await save({ name: name.trim(), color }); }
        catch (failure) { if (mounted.current) setError(failure.message); }
        finally { pending.current = false; if (mounted.current) setSaving(false); onBusyChange(false); }
    };
    return <Dialog className="tw-dialog" open={!!group} onClose={() => { if (!saving) onClose(); }} maxWidth="xs" fullWidth><DialogTitle>{group?.id ? 'Edit research group' : 'Create a research group'}</DialogTitle>
        <form onSubmit={submit}><DialogContent><label>Group name<input autoFocus required maxLength={150} value={name} disabled={saving} onChange={event => setName(event.target.value)} placeholder="e.g. Lincoln connections" /></label>
            <label className="tw-color-label">Colour<input type="color" value={safeColor(color)} disabled={saving} onChange={event => setColor(event.target.value)} /></label>
            <p className="tw-muted">Trees can stay in their other groups.</p>{error && <p className="tw-error" role="alert">{error}</p>}</DialogContent><DialogActions>
                {group?.id && <button type="button" className="tw-button tw-danger" disabled={saving} onClick={() => onDelete(group)}>Delete…</button>}
                <button type="button" className="tw-button" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" className="tw-button tw-primary" disabled={saving || !name.trim()}>{saving ? 'Saving…' : group?.id ? 'Save group' : 'Create group'}</button>
            </DialogActions></form></Dialog>;
}
