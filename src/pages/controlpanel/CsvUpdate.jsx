import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@material-ui/core';
import { settings } from '../../shared/common.js';
import { getToken } from '../../shared/GoogleIDS/libs/googleFuncs.jsx';

const apiBase = window.location.origin.includes('gnthackray') ? settings.GNTServParams.apiBaseUrl : settings.IdServParams.apiBaseUrl;
export async function csvUpdateRequest(path, file) {
    const token = getToken();
    if (!token) throw new Error('Sign in to MayflowerMewsings to update a CSV import.');
    const response = await fetch(`${apiBase.replace(/\/?$/, '/')}data/persons/csv/${path}`, {
        method: file ? 'PUT' : 'GET', cache: 'no-store', body: file,
        headers: { Authorization: `Bearer ${token}`, ...(file ? { 'Content-Type': 'text/csv' } : {}) }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const reason = data?.error || (response.status === 401 ? 'Your sign-in expired. Sign in again, then retry.' : 'The CSV request could not complete.');
        throw new Error(data?.record != null ? `Record ${data.record}: ${reason}` : reason);
    }
    return data;
}

const field = { display: 'block', width: '100%', padding: 10, font: 'inherit', border: '1px solid #bfc7d6', borderRadius: 5, boxSizing: 'border-box', background: '#fff' };
export default function CsvUpdate({ disabled, onUpdated, onBusyChange, request = csvUpdateRequest }) {
    const [open, setOpen] = useState(false);
    const [imports, setImports] = useState(null);
    const [target, setTarget] = useState('');
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const mounted = useRef(true);
    const fileInput = useRef(null);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const working = value => { if (mounted.current) setBusy(value); onBusyChange?.(value); };
    const load = async () => {
        working(true); setMessage('');
        try {
            const result = await request('imports');
            if (mounted.current) { setImports(result); if (!result.some(item => String(item.id) === target)) setTarget(''); }
        } catch (error) { if (mounted.current) setMessage(error.message); }
        finally { working(false); }
    };
    const toggle = () => { setOpen(!open); if (!open) load(); };
    const choose = event => {
        const chosen = event.target.files?.[0]; setFile(null); setMessage('');
        if (!chosen) return;
        if (!/\.csv$/i.test(chosen.name) || chosen.name.length > 100) { event.target.value = ''; setMessage('Choose a CSV file with a filename of at most 100 characters.'); return; }
        if (chosen.size > 1073741824) { event.target.value = ''; setMessage('The CSV must be no larger than 1 GiB.'); return; }
        setFile(chosen);
    };
    const update = async () => {
        if (busy || disabled || !file || !imports?.some(item => String(item.id) === target)) return;
        working(true); setMessage(`Updating with ${file.name}...`);
        try {
            const result = await request(`${target}?fileName=${encodeURIComponent(file.name)}`, file);
            if (!mounted.current) return;
            const summary = `Updated ${result.rowsImported.toLocaleString('en-GB')} people: ${result.reusedTrees} existing trees reused, ${result.newTrees} new, ${result.inactiveTrees} inactive (${result.reactivatedTrees} reactivated).`;
            setMessage(summary);
            setImports(current => current.map(item => String(item.id) === target ? { ...item, fileName: file.name, activeTrees: result.reusedTrees + result.newTrees } : item));
            setFile(null); if (fileInput.current) fileInput.current.value = '';
            try { await onUpdated?.(summary); }
            catch { if (mounted.current) setMessage(summary + ' Refresh the control panel to reload its statistics.'); }
        } catch (error) { if (mounted.current) setMessage(error.message); }
        finally { working(false); }
    };
    const blocked = busy || disabled;
    return <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e0e3eb' }}>
        <Button variant="outlined" disabled={blocked} onClick={toggle} aria-expanded={open} aria-controls="csv-update-panel">{open ? 'Hide CSV update' : 'Update existing CSV'}</Button>
        <div id="csv-update-panel" hidden={!open}>
            <p>Replace the people in an existing CSV import. Tree links and groups are kept; missing subtrees become inactive. Affected duplicate suggestions are cleared.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12 }}>
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                    <label htmlFor="csv-update-import">CSV import to update</label>
                    <select id="csv-update-import" style={field} value={target} disabled={blocked} onChange={event => { setTarget(event.target.value); setMessage(''); }}>
                        <option value="">Choose an existing CSV import</option>
                        {(imports || []).map(item => <option key={item.id} value={item.id}>{item.fileName} (import #{item.id}, {item.activeTrees} active trees)</option>)}
                    </select>
                </div>
                <Button variant="outlined" disabled={blocked} onClick={load}>Refresh CSV imports</Button>
            </div>
            {imports?.length === 0 && <p>No CSV imports are available for this signed-in account.</p>}
            <label htmlFor="csv-update-file" style={{ display: 'block', margin: '14px 0 5px' }}>Updated CSV file</label>
            <input ref={fileInput} id="csv-update-file" type="file" accept=".csv,text/csv" disabled={blocked} onChange={choose} style={{ maxWidth: '100%' }} />
            <div style={{ marginTop: 14 }}><Button variant="contained" color="primary" disabled={blocked || !target || !file} onClick={update}>{busy ? 'Working...' : 'Replace selected CSV data'}</Button></div>
            {message && <p role="status" style={{ overflowWrap: 'anywhere' }}>{message}</p>}
        </div>
    </div>;
}