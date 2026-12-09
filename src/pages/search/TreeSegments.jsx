import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { number, safeColor, segmentLanes } from './workspaceApi.js';

const sides = ['Unassigned', 'Maternal', 'Paternal'];
const palette = ['#7361be', '#247e8d', '#bd7637', '#537f45', '#b55078', '#4978b8'];
const chromosome = value => value === 23 ? 'X' : value;
const describe = segment => `Chr ${chromosome(segment.chromosome)} · ${number(segment.startBp)}–${number(segment.endBp)} bp · ${segment.centimorgans} cM · ${segment.genomeBuild} · ${segment.side}`;
const initial = { chromosome: 1, startBp: '', endBp: '', centimorgans: '', genomeBuild: 'GRCh37', side: 'Unassigned', source: '', notes: '' };

export function SegmentPanel({ tree, detail, reference, request, busy, onBusyChange, onChanged, onRetry }) {
    const [editing, setEditing] = useState(null), [removing, setRemoving] = useState(null);
    const [error, setError] = useState(''), [build, setBuild] = useState('GRCh37');
    const mounted = useRef(true), pending = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const segments = detail?.data?.segments || [];
    const save = async value => {
        const result = await request(`/${tree.id}/segments${editing.id ? `/${editing.id}` : ''}`, {
            method: editing.id ? 'PUT' : 'POST', body: JSON.stringify(value)
        });
        onChanged(tree.id, editing.id ? 0 : 1);
        if (mounted.current) { setBuild(result.genomeBuild); setEditing(null); }
    };
    const remove = async () => {
        if (pending.current) return;
        pending.current = true; onBusyChange(true); setError('');
        try {
            await request(`/${tree.id}/segments/${removing.id}`, { method: 'DELETE' });
            onChanged(tree.id, -1);
            if (mounted.current) setRemoving(null);
        } catch (failure) { if (mounted.current) setError(failure.message); }
        finally { pending.current = false; onBusyChange(false); }
    };
    return <section className="tw-panel tw-segments" aria-label="Tree DNA segments">
        <div className="tw-section-heading"><div><h3>DNA segments</h3><p className="tw-muted">Record shared segments for this match tree. Coordinates are kept in the build you supply.</p></div>
            <button className="tw-button tw-primary" disabled={busy || !reference || detail?.loading || !detail?.data} onClick={() => setEditing({ ...initial, genomeBuild: build })}>+ Add segment</button></div>
        {(!detail || detail.loading) && <p role="status">Loading segments…</p>}
        {detail?.error && <p className="tw-error" role="alert">{detail.error} <button className="tw-button" onClick={onRetry}>Retry segments</button></p>}
        {detail?.data && <>
            {!segments.length ? <p className="tw-empty">No DNA segments recorded for this tree. Add positions from your DNA testing provider to start the map.</p> : <>
                <label className="tw-inline-field">Genome build<select aria-label="Genome build" value={build} onChange={event => setBuild(event.target.value)}><option>GRCh37</option><option>GRCh38</option></select></label>
                <SegmentTracks segments={segments.filter(item => item.genomeBuild === build)} reference={reference} build={build} onSelect={item => { if (!busy) setEditing(item); }} />
                <div className="tw-segment-list">{segments.map(item => <article key={item.id} className="tw-segment-row"><div><strong>{describe(item)}</strong>{item.source && <p>Source: {item.source}</p>}{item.notes && <p className="tw-prewrap">{item.notes}</p>}</div><div className="tw-actions"><button className="tw-button" disabled={busy} aria-label={`Edit segment ${item.id}`} onClick={() => setEditing(item)}>Edit</button><button className="tw-link-button tw-danger" disabled={busy} aria-label={`Delete segment ${item.id}`} onClick={() => { setError(''); setRemoving(item); }}>Delete</button></div></article>)}</div>
            </>}
            {!!detail.data.importedSegmentNotes.length && <details className="tw-section"><summary>Segment notes from the CSV ({detail.data.importedSegmentNotes.length})</summary><p className="tw-muted">Original text only. Add confirmed chromosome positions above to show them on the map.</p>{detail.data.importedSegmentNotes.map((text, index) => <p key={index} className="tw-note tw-prewrap">{text}</p>)}</details>}
        </>}
        {editing && <SegmentDialog key={editing.id || 'new'} segment={editing} reference={reference} onClose={() => setEditing(null)} save={save} onBusyChange={onBusyChange} />}
        <Dialog className="tw-dialog" open={!!removing} onClose={() => { if (!busy) setRemoving(null); }} maxWidth="xs" fullWidth><DialogTitle>Delete DNA segment?</DialogTitle><DialogContent><p>{removing && describe(removing)}</p>{error && <p role="alert" className="tw-error">{error}</p>}</DialogContent><DialogActions><button className="tw-button" disabled={busy} onClick={() => setRemoving(null)}>Cancel</button><button className="tw-button tw-danger" disabled={busy} onClick={remove}>Delete segment</button></DialogActions></Dialog>
    </section>;
}

function SegmentDialog({ segment, reference, onClose, save, onBusyChange }) {
    const [form, setForm] = useState(segment), [saving, setSaving] = useState(false), [error, setError] = useState('');
    const pending = useRef(false), mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const field = name => ({ value: form[name], disabled: saving, onChange: event => setForm(current => ({ ...current, [name]: event.target.value })) });
    const limit = reference?.[form.genomeBuild]?.[Number(form.chromosome) - 1];
    const submit = async event => {
        event.preventDefault(); if (pending.current) return;
        const value = { chromosome: Number(form.chromosome), startBp: Number(form.startBp), endBp: Number(form.endBp), centimorgans: Number(form.centimorgans), genomeBuild: form.genomeBuild, side: form.side, source: form.source.trim(), notes: form.notes.trim() };
        if (!Number.isInteger(value.startBp) || !Number.isInteger(value.endBp) || value.startBp < 0 || value.endBp <= value.startBp || !limit || value.endBp > limit) { setError('Enter positions in bp within this chromosome; end must follow start.'); return; }
        if (!Number.isFinite(value.centimorgans) || value.centimorgans <= 0 || value.centimorgans > 999999.999 || Math.abs(value.centimorgans * 1000 - Math.round(value.centimorgans * 1000)) > 0.00001) { setError('Shared cM must be positive, with at most three decimal places.'); return; }
        pending.current = true; setSaving(true); setError(''); onBusyChange(true);
        try { await save(value); }
        catch (failure) { if (mounted.current) setError(failure.message); }
        finally { pending.current = false; if (mounted.current) setSaving(false); onBusyChange(false); }
    };
    return <Dialog className="tw-dialog" open onClose={() => { if (!saving) onClose(); }} maxWidth="sm" fullWidth><DialogTitle>{segment.id ? 'Edit DNA segment' : 'Add DNA segment'}</DialogTitle><form onSubmit={submit}><DialogContent>
        <div className="tw-form-grid"><label>Chromosome<select aria-label="Chromosome" autoFocus {...field('chromosome')}>{Array.from({ length: 23 }, (_, index) => <option key={index + 1} value={index + 1}>{chromosome(index + 1)}</option>)}</select></label>
            <label>Genome build<select aria-label="Genome build" {...field('genomeBuild')}><option>GRCh37</option><option>GRCh38</option></select></label>
            <label>Start position (bp)<input type="number" required min="0" max={limit} step="1" {...field('startBp')} /></label>
            <label>End position (bp)<input type="number" required min="1" max={limit} step="1" {...field('endBp')} /></label>
            <label>Shared cM<input type="number" required min="0.001" max="999999.999" step="0.001" {...field('centimorgans')} /></label>
            <label>Side<select aria-label="Side" {...field('side')}>{sides.map(side => <option key={side}>{side}</option>)}</select></label></div>
        <p className="tw-note">Use the provider’s bp positions and genome build. Maximum end: {number(limit)} bp. Builds are shown separately; no coordinates are converted.</p>
        <label>Source (optional)<input maxLength={200} placeholder="e.g. testing provider and kit" {...field('source')} /></label>
        <label>Notes (optional)<textarea rows={3} maxLength={1000} {...field('notes')} /></label>
        {error && <p role="alert" className="tw-error">{error}</p>}
    </DialogContent><DialogActions><button type="button" className="tw-button" disabled={saving} onClick={onClose}>Cancel</button><button className="tw-button tw-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save segment'}</button></DialogActions></form></Dialog>;
}

export function SegmentTracks({ segments, reference, build, onSelect, colorFor = item => palette[item.treeId % palette.length] }) {
    const lengths = reference?.[build];
    const chromosomes = [...new Set(segments.map(item => item.chromosome))].sort((a, b) => a - b);
    if (!lengths) return <p className="tw-muted">Chromosome reference is unavailable.</p>;
    if (!segments.length) return <p className="tw-empty">No segments to show for {build} with these filters.</p>;
    const maximum = Math.max(...lengths);
    return <div className="tw-chromosomes" aria-label={`${build} chromosome map`}>
        <p className="tw-muted">Bars use the same bp scale. Overlapping segments have separate lanes. Select a segment for details.</p>
        {chromosomes.map(chr => <div className="tw-chromosome" key={chr}><strong className="tw-chromosome-label">{chromosome(chr)}</strong><div className="tw-chromosome-plot">
            <div className="tw-chromosome-length" style={{ width: `${100 * lengths[chr - 1] / maximum}%` }}>
                {sides.filter(side => segments.some(item => item.chromosome === chr && item.side === side)).map(side => <div className="tw-side" key={side}><span>{side}</span>{segmentLanes(segments.filter(item => item.chromosome === chr && item.side === side)).map((lane, index) => <div className="tw-segment-lane" key={index}>{lane.map(item => <button key={item.id} type="button" className="tw-segment-mark" aria-label={`${item.treeName}: ${describe(item)}`} title={`${item.treeName}: ${describe(item)}`} style={{ left: `${100 * item.startBp / lengths[chr - 1]}%`, width: `${Math.max(0.25, 100 * (item.endBp - item.startBp) / lengths[chr - 1])}%`, background: safeColor(colorFor(item)) }} onClick={() => onSelect(item)} />)}</div>)}</div>)}
                <div className="tw-axis"><span>0</span><span>{(lengths[chr - 1] / 1000000).toFixed(1)} Mb</span></div>
            </div>
        </div></div>)}
    </div>;
}

export function SegmentMap({ trees, groups, importId, includeInactive, reference, request, onClose, onOpenTree }) {
    const [all, setAll] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
    const [revision, setRevision] = useState(0), [build, setBuild] = useState('GRCh37'), [group, setGroup] = useState(''), [side, setSide] = useState(''), [selectedId, setSelectedId] = useState(null);
    useEffect(() => {
        const controller = new AbortController(), query = new URLSearchParams({ includeInactive: String(includeInactive) });
        if (importId) query.set('importId', importId);
        setLoading(true); setError('');
        request(`/segments?${query}`, { signal: controller.signal }).then(data => { if (!controller.signal.aborted) setAll(data); })
            .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [importId, includeInactive, revision, request]);
    const segments = useMemo(() => {
        const ids = new Set(trees.filter(tree => !group || tree.groupIds.includes(Number(group))).map(tree => tree.id));
        return all.filter(item => ids.has(item.treeId) && item.genomeBuild === build && (!side || side === item.side));
    }, [all, trees, group, build, side]);
    const selected = segments.find(item => item.id === selectedId);
    const chosenGroup = groups.find(item => item.id === Number(group));
    const colorFor = item => chosenGroup ? chosenGroup.color : palette[item.treeId % palette.length];
    const legend = [...new Map(segments.map(item => [item.treeId, item])).values()];
    return <Dialog className="tw-dialog tw-map-dialog" open onClose={onClose} maxWidth="lg" fullWidth><DialogTitle>DNA segment map</DialogTitle><DialogContent>
        <p className="tw-muted">Segments from the {number(trees.length)} trees matching your workspace filters. Group colours organise matches; they do not identify an inherited ancestor.</p>
        <div className="tw-map-filters"><label>Genome build<select aria-label="Genome build" value={build} onChange={event => setBuild(event.target.value)}><option>GRCh37</option><option>GRCh38</option></select></label>
            <label>Research group<select aria-label="Research group" value={group} onChange={event => setGroup(event.target.value)}><option value="">All matching trees</option>{groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label>Side<select aria-label="Side" value={side} onChange={event => setSide(event.target.value)}><option value="">All sides</option>{sides.map(value => <option key={value}>{value}</option>)}</select></label></div>
        {loading ? <p role="status">Loading segment map…</p> : error ? <p className="tw-error" role="alert">{error} <button className="tw-button" onClick={() => setRevision(value => value + 1)}>Retry map</button></p> : <>
            <p role="status">{number(segments.length)} segments · {number(legend.length)} trees</p>
            <SegmentTracks segments={segments} reference={reference} build={build} colorFor={colorFor} onSelect={item => setSelectedId(item.id)} />
            {selected && <section className="tw-note" aria-label="Selected DNA segment"><h3>{selected.treeName}</h3><p>{describe(selected)}</p>{selected.source && <p>Source: {selected.source}</p>}{selected.notes && <p className="tw-prewrap">{selected.notes}</p>}<button className="tw-button" onClick={() => onOpenTree(selected.treeId)}>Open tree</button></section>}
            {!!legend.length && <details className="tw-section"><summary>Tree colour key ({number(legend.length)})</summary><div className="tw-chips">{legend.map(item => <button className="tw-chip" key={item.treeId} onClick={() => onOpenTree(item.treeId)}><span className="tw-dot" style={{ background: safeColor(colorFor(item)) }} />{item.treeName}</button>)}</div></details>}
        </>}
    </DialogContent><DialogActions><button className="tw-button" onClick={onClose}>Close map</button></DialogActions></Dialog>;
}
