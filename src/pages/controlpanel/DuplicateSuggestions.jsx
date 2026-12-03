import React, { useEffect, useRef, useState } from 'react';
import { Button, Link, TextField } from '@material-ui/core';

function fileId(value) {
    const text = value.trim();
    if (/^[A-Za-z0-9_-]{1,200}$/.test(text)) return text;
    try {
        const url = new URL(text);
        if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return '';
        const id = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/)?.[1]
            || (url.pathname === '/open' ? url.searchParams.get('id') : '');
        return /^[A-Za-z0-9_-]{1,200}$/.test(id || '') ? id : '';
    } catch { return ''; }
}

export default function DuplicateSuggestions({ connection, request, onImported }) {
    const [file, setFile] = useState('1LAgwCt4ogxhyE31fJrC9plMayyrCyp8_');
    const [created, setCreated] = useState(null);
    const [preview, setPreview] = useState(null);
    const [imported, setImported] = useState(null);
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const requestId = useRef(null);
    const generation = useRef(0);

    useEffect(() => {
        generation.current += 1;
        requestId.current = null;
        setCreated(null); setPreview(null); setImported(null); setMessage(''); setBusy('');
        return () => { generation.current += 1; };
    }, [connection?.connectionId]);

    const create = async () => {
        if (busy) return;
        const current = generation.current;
        setBusy('create'); setMessage(''); setPreview(null); setImported(null);
        try {
            requestId.current = requestId.current || window.crypto.randomUUID();
            const result = await request('/duplicates/results', { method: 'POST',
                body: JSON.stringify({ connectionId: connection.connectionId, requestId: requestId.current }) });
            if (generation.current !== current) return;
            requestId.current = null;
            setCreated(result); setFile(result.id);
            setMessage('Results CSV created. You or ChatGPT can fill it before previewing.');
        } catch (error) { if (generation.current === current) setMessage(error.message); }
        finally { if (generation.current === current) setBusy(''); }
    };
    const read = async () => {
        if (busy) return;
        const id = fileId(file);
        setPreview(null); setImported(null); setMessage('');
        if (!id) { setMessage('Enter a Google Drive CSV link or file ID.'); return; }
        const current = generation.current;
        setBusy('preview');
        try {
            const result = await request('/duplicates/preview', { method: 'POST',
                body: JSON.stringify({ fileId: id, connectionId: connection.connectionId }) });
            if (generation.current === current) setPreview(result);
        } catch (error) { if (generation.current === current) setMessage(error.message); }
        finally { if (generation.current === current) setBusy(''); }
    };
    const replace = async () => {
        if (busy || !preview?.importToken || imported) return;
        const current = generation.current;
        setBusy('import'); setMessage('');
        try {
            const result = await request('/duplicates/import', { method: 'POST',
                body: JSON.stringify({ fileId: preview.fileId, connectionId: connection.connectionId, previewToken: preview.importToken }) });
            if (generation.current !== current) return;
            setImported(result);
            setMessage(result.alreadyApplied ? 'This report already matches your duplicate list.'
                : 'Duplicate list replaced: ' + result.importedEntries + ' person entries in ' + result.groups + ' match group' + (result.groups === 1 ? '' : 's') + '.');
            onImported?.(result);
        } catch (error) {
            if (generation.current === current) {
                setMessage(error.message);
                if (error.status && error.status < 500) setPreview(null);
            }
        } finally { if (generation.current === current) setBusy(''); }
    };

    const complete = preview?.reportType === 'complete' && !!preview?.importToken;
    return <section className="cp-duplicates" aria-label="Duplicate suggestions">
        <h3 style={{ marginBottom: 8 }}>Duplicate suggestions</h3>
        <p>Create a results CSV for you or ChatGPT to fill, then preview its matches.</p>
        <p>Samples are preview-only. Complete reports can replace your duplicate list after preview.</p>
        <Button variant="outlined" onClick={create} disabled={!!busy || !connection?.connected}>
            {busy === 'create' ? 'Creating results CSV...' : 'Create results CSV'}
        </Button>
        {created && <p><Link href={created.url} target="_blank" rel="noopener noreferrer">Open results CSV in Drive</Link></p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 16, alignItems: 'center' }}>
            <TextField label="Results CSV link or file ID" variant="outlined" value={file}
                onChange={(event) => { setFile(event.target.value); setPreview(null); setImported(null); setMessage(''); }}
                disabled={!!busy} style={{ flex: '1 1 300px', minWidth: 0 }} />
            <Button variant="contained" color="primary" onClick={read} disabled={!!busy || !file.trim() || !connection?.connected}>
                {busy === 'preview' ? 'Reading CSV...' : 'Preview duplicate CSV'}
            </Button>
        </div>
        {message && <p role="status">{message}</p>}
        {preview && <div className="cp-duplicate-preview">
            <p role="status">Previewed {preview.groups.length} match group{preview.groups.length === 1 ? '' : 's'} ({preview.personCount} person records).</p>
            {complete && !imported && <div className="cp-duplicate-summary">
                <p>{preview.personCount === 0
                    ? 'This complete report contains no matches. Importing it will clear your ' + preview.existingEntries + ' existing duplicate entries.'
                    : 'This complete report will replace your ' + preview.existingEntries + ' existing duplicate entries with ' + preview.personCount + ' entries.'}</p>
                <Button variant="outlined" className="cp-replace-button" onClick={replace} disabled={!!busy}>
                    {busy === 'import' ? 'Replacing duplicate list...' : 'Replace duplicate list'}
                </Button>
            </div>}
            {preview.reportType === 'sample' && <p>Sample report: preview only.</p>}
            {preview.groups.length > 100 && <p>Showing the first 100 groups. The import includes all {preview.groups.length} groups.</p>}
            <div className="cp-match-groups" role="region" aria-label="Duplicate match groups" tabIndex={0}>{preview.groups.slice(0, 100).map(group => <div key={group.groupId}>
                <h4>{group.groupId}</h4>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead><tr>{['Person ID', 'Name', 'Tree', 'Years', 'Location'].map(label =>
                            <th key={label} scope="col" style={{ padding: 8, borderBottom: '1px solid #ccc' }}>{label}</th>)}</tr></thead>
                        <tbody>{group.people.map(person => <tr key={person.id}>
                            {[person.id, [person.firstName, person.surname].filter(Boolean).join(' '), person.origin,
                                person.yearStart === person.yearEnd ? person.yearStart || 'Unknown'
                                    : [person.yearStart || '?', person.yearEnd || '?'].join('–'), person.location].map((value, index) =>
                                <td key={index} style={{ padding: 8, borderBottom: '1px solid #eee', verticalAlign: 'top' }}>{value}</td>)}
                        </tr>)}</tbody>
                    </table>
                </div>
            </div>)}</div>
        </div>}
    </section>;
}
