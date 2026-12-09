import React from 'react';
import { number } from './workspaceApi.js';

export default function TreeNotes({ detail, draft, busy, status, onChange, onSave, onDiscard, onRetry }) {
    if (!detail || detail.loading) return <p role="status">Loading notes…</p>;
    if (detail.error) return <p className="tw-error" role="alert">{detail.error} <button className="tw-button" onClick={onRetry}>Retry notes</button></p>;
    const saved = detail.data?.notes || '';
    const value = draft === undefined ? saved : draft;
    const dirty = value !== saved;
    return <section className="tw-panel tw-notes" aria-label="Tree research notes">
        <h3>Notes</h3><p className="tw-muted">Keep research leads, questions and next steps for this tree.</p>
        <form onSubmit={event => { event.preventDefault(); if (!busy && dirty) onSave(value); }}>
            <label htmlFor="tw-tree-notes">Tree notes</label>
            <textarea id="tw-tree-notes" rows={10} maxLength={10000} value={value} disabled={busy} aria-describedby="tw-notes-help"
                placeholder="Add your research notes…" onChange={event => onChange(event.target.value)} />
            <div className="tw-notes-footer"><span className="tw-muted" id="tw-notes-help">{number(value.length)} / 10,000 characters{dirty ? ' · Unsaved changes' : ''}</span>
                <div className="tw-actions"><button className="tw-button" type="button" disabled={busy || !dirty} onClick={onDiscard}>Discard changes</button>
                    <button className="tw-button tw-primary" type="submit" disabled={busy || !dirty}>{status?.saving ? 'Saving…' : 'Save notes'}</button></div></div>
        </form>
        {status?.error && <p className="tw-error" role="alert">{status.error}</p>}
        {status?.message && <p className="tw-status" role="status">{status.message}</p>}
    </section>;
}
