import React, { useEffect, useRef, useState } from 'react';
import { Button, Grid, Link } from '@material-ui/core';
import { settings } from '../../shared/common.js';
import DuplicateSuggestions from './DuplicateSuggestions.jsx';
import { getToken } from '../../shared/GoogleIDS/libs/googleFuncs.jsx';

const active = (job) => job && ['queued', 'preparing', 'uploading'].includes(job.status);
const labels = { queued: 'Export queued...', preparing: 'Preparing export...', uploading: 'Uploading to Drive...' };
const apiBase = window.location.origin.includes('gnthackray')
    ? settings.GNTServParams.apiBaseUrl : settings.IdServParams.apiBaseUrl;

export async function driveRequest(path, options = {}, publicRequest = false) {
    const token = publicRequest ? null : getToken();
    if (!publicRequest && !token) throw new Error('Sign in to MayflowerMewsings before exporting.');
    const response = await fetch(`${apiBase.replace(/\/?$/, '/')}exports/drive${path}`, {
        ...options,
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(data?.error || (response.status === 401
        ? 'Your website sign-in expired. Sign in again, then retry.' : 'Drive export could not complete the request.')), { status: response.status });
    return data;
}

export default function DriveExports({ onDuplicatesImported }) {
    const [configured, setConfigured] = useState(null);
    const [connection, setConnection] = useState(null);
    const [job, setJob] = useState(null);
    const [lastSuccessful, setLastSuccessful] = useState(null);
    const [busy, setBusy] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [message, setMessage] = useState('');
    const requestId = useRef(null);
    const connectTimer = useRef(null);
    const mounted = useRef(true);

    const refresh = async () => {
        const data = await driveRequest('/connection');
        if (mounted.current) {
            setConnection(data);
            setJob(data.latest);
            setLastSuccessful(data.lastSuccessful);
        }
        return data;
    };

    useEffect(() => {
        mounted.current = true;
        const callback = new URLSearchParams(window.location.search).get('driveExport');
        if (callback) {
            setMessage(callback === 'connected' ? 'Genealogy export Drive connected. You can close this window.'
                : 'Drive connection was not completed. Retry and choose your genealogy account.');
            const url = new URL(window.location.href);
            url.searchParams.delete('driveExport');
            window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
        driveRequest('/config', {}, true).then(async (config) => {
            if (!mounted.current) return;
            setConfigured(config.configured);
            if (config.configured) await refresh();
        }).catch((error) => { if (mounted.current) setMessage(error.message); });
        return () => { mounted.current = false; clearTimeout(connectTimer.current); };
    }, []);

    useEffect(() => {
        if (!active(job)) return undefined;
        let cancelled = false;
        let timer;
        const poll = async () => {
            try {
                const result = await driveRequest(`/${job.id}`);
                if (cancelled) return;
                setJob(result);
                setMessage('');
                if (result.status === 'completed') { setLastSuccessful(result); return; }
                if (result.status === 'failed') return;
                timer = setTimeout(poll, 1500);
            } catch (error) {
                if (!cancelled) { setMessage(error.message); timer = setTimeout(poll, 5000); }
            }
        };
        timer = setTimeout(poll, 1000);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [job?.id, active(job)]);

    const connect = async () => {
        const popup = window.open('about:blank', 'MayflowerExportDrive', 'width=600,height=740');
        if (!popup) { setMessage('Allow the Google connection window, then try again.'); return; }
        popup.opener = null;
        setConnecting(true);
        setMessage('Choose your separate genealogy Google account in the connection window.');
        try {
            const before = connection?.connectionId;
            const result = await driveRequest('/connection/start', { method: 'POST' });
            popup.location.replace(result.authorizationUrl);
            let attempts = 0;
            const poll = async () => {
                try {
                    const updated = await refresh();
                    if (!mounted.current) return;
                    if (updated.connected && updated.connectionId !== before) {
                        popup.close(); setConnecting(false); setMessage('Genealogy export Drive connected.'); return;
                    }
                    if (popup.closed || ++attempts >= 150) {
                        setConnecting(false); setMessage('Connection was not changed. You can reconnect or refresh the connection.'); return;
                    }
                    connectTimer.current = setTimeout(poll, 2000);
                } catch (error) {
                    if (mounted.current) { setConnecting(false); setMessage(error.message); }
                }
            };
            connectTimer.current = setTimeout(poll, 1500);
        } catch (error) { popup.close(); setConnecting(false); setMessage(error.message); }
    };

    const start = async () => {
        if (busy || active(job)) return;
        setBusy(true); setMessage('');
        try {
            requestId.current = requestId.current || window.crypto.randomUUID();
            const result = await driveRequest('', { method: 'POST', body: JSON.stringify({ requestId: requestId.current, connectionId: connection.connectionId }) });
            requestId.current = null;
            setJob(result);
        } catch (error) { setMessage(error.message); }
        finally { setBusy(false); }
    };
    const disconnect = async () => {
        setBusy(true); setMessage('');
        try { await driveRequest('/connection', { method: 'DELETE' }); await refresh(); }
        catch (error) { setMessage(error.message); }
        finally { setBusy(false); }
    };
    const date = (value) => new Date(value).toLocaleString('en-GB', { timeZone: 'Europe/London' });

    return <Grid item xs={12} style={{ marginTop: 20 }}>
        <h3 style={{ marginBottom: 8 }}>Genealogy exports</h3>
        <p>Send all your imported trees to your genealogy Drive as a new dated snapshot.</p>
        {configured === false && <p>Export to Drive has not been configured on the server yet.</p>}
        {configured === null && <p>Checking export connection...</p>}
        {configured && <>
            <p>{connection?.connected ? `Export account: ${connection.email}` : 'Connect your separate genealogy Google account.'}
                {connection?.folderUrl && <> · <Link href={connection.folderUrl} target="_blank" rel="noopener noreferrer">Open exports folder</Link></>}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button variant="outlined" onClick={connect} disabled={busy || connecting || active(job)}>
                    {connecting ? 'Connecting...' : connection?.connected ? 'Reconnect export Drive' : 'Connect export Drive'}
                </Button>
                <Button variant="contained" color="primary" onClick={start}
                    disabled={!connection?.connected || busy || connecting || active(job)}>
                    {busy || active(job) ? 'Exporting...' : 'Export to Drive'}
                </Button>
                <Button variant="outlined" onClick={() => refresh().catch((error) => setMessage(error.message))} disabled={busy}>Refresh connection</Button>
                {connection?.connected && <Button onClick={disconnect} disabled={busy || connecting || active(job)}>Disconnect export Drive</Button>}
            </div>
            {active(job) && <p role="status">{labels[job.status]}</p>}
            {job?.status === 'failed' && <p role="alert">{job.error || 'Export failed. Retry the export.'}</p>}
            {lastSuccessful && <p>Exported {lastSuccessful.rows.toLocaleString('en-GB')} people · {date(lastSuccessful.completedAt)} ·{' '}
                <Link href={lastSuccessful.fileUrl} target="_blank" rel="noopener noreferrer">Open in Drive</Link>
                {lastSuccessful.metadataUrl && <> · <Link href={lastSuccessful.metadataUrl} target="_blank" rel="noopener noreferrer">Field guide</Link></>}</p>}
        </>}
        {configured && connection?.connected && <DuplicateSuggestions connection={connection} request={driveRequest} onImported={onDuplicatesImported} />}
        {message && <p role="status" aria-live="polite">{message}</p>}
    </Grid>;
}