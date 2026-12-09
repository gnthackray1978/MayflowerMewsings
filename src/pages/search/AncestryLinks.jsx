import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@mui/material';
import { settings } from '../../shared/common.js';
import { getToken } from '../../shared/GoogleIDS/libs/googleFuncs.jsx';

const MAX_BYTES = 1024 * 1024;
const apiBase = window.location.origin.includes('gnthackray') ? settings.GNTServParams.apiBaseUrl : settings.IdServParams.apiBaseUrl;
export const isAncestryFamilyLink = value => typeof value === 'string'
    && /^https:\/\/www\.ancestry\.co\.uk\/family-tree\/tree\/[0-9]+\/family\?cfpid=[0-9]+$/.test(value);

export async function ancestryRequest(path = '', options = {}) {
    const token = getToken();
    if (!token) throw new Error('Sign in to MayflowerMewsings to manage Ancestry links.');
    const response = await fetch(`${apiBase.replace(/\/?$/, '/')}trees/ancestry-links${path}`, {
        ...options, cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(data?.error || (response.status === 401
        ? 'Your sign-in expired. Sign in again, then retry.' : 'The Ancestry-link request could not complete.')), { status: response.status });
    return data;
}

const box = { border: '1px solid #dde2ec', borderRadius: 7, background: '#fff', padding: 18, margin: '12px 16px 20px', color: '#19243b', fontSize: 14 };
const label = { display: 'block', fontWeight: 600, marginBottom: 6 };
const field = { display: 'block', width: '100%', padding: 10, font: 'inherit', border: '1px solid #bfc7d6', borderRadius: 5, boxSizing: 'border-box', background: '#fff' };
const cell = { padding: '9px 10px', borderBottom: '1px solid #e5e8ef', textAlign: 'left', verticalAlign: 'top', overflowWrap: 'anywhere' };
const describe = { ready: 'Ready to save', unchanged: 'Already linked', conflict: 'Existing link differs', ambiguous: 'Multiple tree matches', unmatched: 'No matching tree', duplicate: 'Duplicate source mapping' };

export default function AncestryLinks({ onSaved, onOpened, initiallyOpen = false, request = ancestryRequest }) {
    const [open, setOpen] = useState(initiallyOpen);
    const [imports, setImports] = useState(null);
    const [importId, setImportId] = useState('');
    const [html, setHtml] = useState('');
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const generation = useRef(0);
    const mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; }; }, []);
    const current = id => mounted.current && generation.current === id;
    const invalidate = () => { generation.current++; setPreview(null); setMessage(''); };

    const loadImports = async () => {
        const id = ++generation.current;
        setBusy('imports'); setPreview(null); setMessage('');
        try {
            const result = await request('/imports');
            if (!current(id)) return;
            setImports(result);
            if (!result.some(item => String(item.id) === importId)) setImportId('');
        } catch (error) { if (current(id)) setMessage(error.message); }
        finally { if (current(id)) setBusy(''); }
    };
    useEffect(() => { if (initiallyOpen) loadImports(); }, [initiallyOpen, request]);
    const toggle = () => {
        setOpen(!open);
        if (!open) { if (imports === null) loadImports(); onOpened?.(); }
    };
    const loadFile = async event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file) return;
        invalidate(); setHtml('');
        if (file.size > MAX_BYTES) { setMessage('The HTML must be no larger than 1 MiB.'); return; }
        const id = ++generation.current; setBusy('file');
        try { const text = await file.text(); if (current(id)) setHtml(text); }
        catch { if (current(id)) setMessage('The selected file could not be read as text.'); }
        finally { if (current(id)) setBusy(''); }
    };
    const read = async () => {
        if (busy || !importId || !html.trim()) return;
        invalidate();
        if (new Blob([html]).size > MAX_BYTES) { setMessage('The HTML must be no larger than 1 MiB.'); return; }
        const id = ++generation.current; setBusy('preview');
        try {
            const result = await request('/preview', { method: 'POST', body: JSON.stringify({ importId: Number(importId), html }) });
            if (current(id)) setPreview(result);
        } catch (error) { if (current(id)) setMessage(error.message); }
        finally { if (current(id)) setBusy(''); }
    };
    const save = async () => {
        if (busy || !preview?.previewToken) return;
        const id = ++generation.current; setBusy('save'); setMessage('');
        try {
            const result = await request('/apply', { method: 'POST', body: JSON.stringify({ importId: Number(importId), previewToken: preview.previewToken }) });
            if (!current(id)) return;
            setPreview(null);
            const saved = `Saved ${result.updated} Ancestry link${result.updated === 1 ? '' : 's'}; ${result.unchanged} already linked.`;
            setMessage(saved);
            try { await onSaved?.(); } catch { if (current(id)) setMessage(saved + ' Reload the tree list to refresh its links.'); }
        } catch (error) {
            if (current(id)) { setMessage(error.message); if (error.status && error.status < 500) setPreview(null); }
        } finally { if (current(id)) setBusy(''); }
    };
    const counts = {};
    for (const proposal of preview?.proposals || []) counts[proposal.status] = (counts[proposal.status] || 0) + 1;
    return <section style={box} aria-label="Ancestry tree links">
        {!initiallyOpen && <Button onClick={toggle} aria-expanded={open} aria-controls="ancestry-link-importer" style={{ textTransform: 'none', paddingLeft: 0 }}>
            {open ? 'Hide Ancestry link importer' : 'Link trees to Ancestry'}
        </Button>}
        <div id="ancestry-link-importer" hidden={!open}>
            <p style={{ margin: '8px 0 16px' }}>Paste copied Ancestry search-result HTML, preview its subtree matches, then save the ready links. Existing different links are kept for review.</p>
            <div style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                    <label htmlFor="ancestry-tree-import" style={label}>Imported file</label>
                    <select id="ancestry-tree-import" value={importId} disabled={!!busy} style={field} onChange={event => { invalidate(); setImportId(event.target.value); }}>
                        <option value="">Choose an import</option>
                        {(imports || []).map(item => <option key={item.id} value={item.id}>{item.fileName} ({item.treeCount} trees)</option>)}
                    </select>
                </div>
                <Button variant="outlined" disabled={!!busy} onClick={loadImports} style={{ textTransform: 'none' }}>{busy === 'imports' ? 'Loading imports...' : 'Refresh imports'}</Button>
            </div>
            {imports?.length === 0 && <p>No imported trees are available for this signed-in account.</p>}
            <label htmlFor="ancestry-search-html" style={label}>Ancestry search results HTML</label>
            <textarea id="ancestry-search-html" rows={5} value={html} disabled={!!busy} maxLength={MAX_BYTES} style={{ ...field, resize: 'vertical' }}
                onChange={event => { invalidate(); setHtml(event.target.value); }} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 12 }}>
                <label style={{ fontWeight: 400, margin: 0 }}>Or load a text/HTML file (up to 1 MiB)
                    <input aria-label="Load Ancestry HTML file" type="file" accept=".txt,.html,.htm,text/plain,text/html" disabled={!!busy} onChange={loadFile} style={{ display: 'block', marginTop: 5, maxWidth: '100%' }} />
                </label>
                <Button variant="contained" color="primary" disabled={!!busy || !importId || !html.trim()} onClick={read} style={{ textTransform: 'none' }}>
                    {busy === 'preview' ? 'Previewing links...' : 'Preview links'}
                </Button>
            </div>
            {message && <p role="status" style={{ margin: '14px 0 0', overflowWrap: 'anywhere' }}>{message}</p>}
            {preview && <div style={{ marginTop: 18 }}>
                <p role="status">{Object.entries(counts).map(([status, count]) => `${describe[status] || status}: ${count}`).join(' · ') || 'No link proposals.'}</p>
                <div style={{ overflow: 'auto', maxHeight: 380, margin: '12px 0' }} tabIndex={0} role="region" aria-label="Ancestry link preview">
                    <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead><tr>{['Ancestry name', 'Imported subtree', 'Result', 'Link'].map(text => <th key={text} style={{ ...cell, background: '#f1f3f8', fontWeight: 600 }}>{text}</th>)}</tr></thead>
                        <tbody>{preview.proposals.map((proposal, index) => <tr key={`${proposal.treeId || 'unmatched'}-${index}`}>
                            <td style={cell}>{proposal.sourceName}</td><td style={cell}>{proposal.treeName || '—'}</td>
                            <td style={cell}>{describe[proposal.status] || proposal.status}{proposal.matchKind === 'annotated' && <div style={{ color: '#65718a', fontSize: 11 }}>Name annotations adjusted</div>}</td>
                            <td style={cell}>{isAncestryFamilyLink(proposal.url) && <a href={proposal.url} target="_blank" rel="noopener noreferrer">Open proposed link</a>}
                                {proposal.status === 'conflict' && proposal.existingUrl && <div style={{ marginTop: 5 }}>Current: {isAncestryFamilyLink(proposal.existingUrl)
                                    ? <a href={proposal.existingUrl} target="_blank" rel="noopener noreferrer">Open existing link</a> : <span>{proposal.existingUrl}</span>}</div>}</td>
                        </tr>)}</tbody>
                    </table>
                </div>
                {!!counts.ready && preview.previewToken && <Button variant="contained" color="primary" disabled={!!busy} onClick={save} style={{ textTransform: 'none' }}>
                    {busy === 'save' ? 'Saving links...' : 'Save matched links'}
                </Button>}
                <p style={{ color: '#65718a', fontSize: 12, margin: '10px 0 0' }}>Only ready links are saved. Conflicts, ambiguous names and unmatched rows are left unchanged.</p>
            </div>}
        </div>
    </section>;
}
