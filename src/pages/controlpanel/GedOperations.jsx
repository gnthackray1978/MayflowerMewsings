import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@material-ui/core';
import DriveExports from './DriveExports.jsx';
import CsvUpdate from './CsvUpdate.jsx';
import { addGed, updatePlaceCacheLocations, updatePersonLocations, addPersonLocations, addPersons, addDupes, uploadPersonsCsv } from './data.jsx';

export default function GedOperations({ activeTab, selection, hasSelection, handleResponse, selectedSummary, children, onTabChange, onBusyChange }) {
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const gedInput = useRef(null);
    const csvInput = useRef(null);
    useEffect(() => { onBusyChange?.(!!busy); }, [busy, onBusyChange]);

    const upload = (event, csv) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || busy) return;
        if (csv && !/\.csv$/i.test(file.name)) { setMessage('Please select a CSV file.'); return; }
        setBusy(csv ? 'csv' : 'ged');
        setMessage(`Uploading ${file.name}...`);
        (csv ? uploadPersonsCsv : addGed)(response => {
            setBusy('');
            if (response.status === 'success') {
                setMessage(`Uploaded ${file.name}.`);
                handleResponse(`${csv ? 'CSV' : 'GED'} uploaded: ${file.name}`, response);
            } else {
                const error = response.data;
                const detail = error?.response?.data;
                const validation = detail?.errors ? Object.values(detail.errors).flat().join('; ') : '';
                const reason = typeof detail === 'string' ? detail
                    : detail?.error || detail?.detail || validation || detail?.title || error?.message || 'Upload failed';
                const description = detail?.record != null ? `Record ${detail.record}: ${reason}` : reason;
                setMessage(`Upload failed: ${description}`);
                handleResponse('Upload failed', { status: 'error', data: description });
            }
        }, file);
    };

    const run = (key, action, label) => {
        if (busy) return;
        setBusy(key); setMessage(`${label}...`);
        action(response => {
            setBusy('');
            setMessage(response.status === 'success' ? `${label} finished.` : `${label} could not complete. See Feedback for details.`);
            handleResponse(label, response);
        });
    };

    const ready = hasSelection && !!selection;
    const legacyDuplicates = <div className="cp-legacy-tool">
        <div><h3>Built-in duplicate search</h3><p>Use the existing MSGAPI matcher to create the duplicate list.</p></div>
        <Button variant="outlined" disabled={!!busy} onClick={() => run('dupes', addDupes, 'Duplicate search')}>
            {busy === 'dupes' ? 'Creating Dupe List...' : 'Create Dupe List'}
        </Button>
    </div>;

    return <>
        <section className="cp-panel" role="tabpanel" id="cp-panel-imports" aria-labelledby="cp-tab-imports" hidden={activeTab !== 'imports'}>
            <div className="cp-section-heading">
                <div><h2>Imported files</h2><p>Upload and manage your genealogy sources.</p></div>
                <div className="cp-actions">
                    <input ref={gedInput} type="file" accept=".ged,.gedcom" hidden onChange={event => upload(event, false)} disabled={!!busy} aria-label="GED file" />
                    <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={event => upload(event, true)} disabled={!!busy} aria-label="CSV file" />
                    <Button variant="outlined" disabled={!!busy} onClick={() => gedInput.current.click()}>{busy === 'ged' ? 'Uploading GED...' : 'Upload GED'}</Button>
                    <Button variant="contained" color="primary" disabled={!!busy} onClick={() => csvInput.current.click()}>{busy === 'csv' ? 'Uploading CSV...' : 'Upload CSV'}</Button>
                </div>
            </div>
            {children}
            {selectedSummary}
            <CsvUpdate disabled={!!busy} onBusyChange={value => setBusy(value ? 'csv-update' : '')}
                onUpdated={summary => handleResponse(summary, { status: 'success' })} />
            {ready && !selection.personsProcessed && <div className="cp-inline-tool">
                <div><h3>Import people</h3><p>Load the people from the selected GED file.</p></div>
                <Button variant="outlined" disabled={!!busy} onClick={() => run('people', addPersons, 'Import people')}>{busy === 'people' ? 'Importing people...' : 'Import Persons'}</Button>
            </div>}
            <p className="cp-context-note">Place tools apply to the selected import. Drive exports include all your imports.</p>
        </section>

        <section className="cp-panel" role="tabpanel" id="cp-panel-places" aria-labelledby="cp-tab-places" hidden={activeTab !== 'places'}>
            <div className="cp-section-heading"><div><h2>Place processing</h2><p>Fill missing coordinates while preserving coordinates supplied with your CSV.</p></div></div>
            {selectedSummary}
            {!ready && <p className="cp-context-note">Select an imported file on the Imports tab to use these tools.</p>}
            <div className="cp-place-steps">
                <div className="cp-place-step"><span className="cp-step-number">1</span><div><h3>Add missing locations</h3>
                    <p>Add places that need coordinates to the place cache.</p>
                    <Button variant="outlined" disabled={!!busy || !ready || !selection.personsProcessed || !!selection.missingLocationsProcessed}
                        onClick={() => run('places', addPersonLocations, 'Add missing locations')}>{busy === 'places' ? 'Adding locations...' : 'Add missing locations'}</Button>
                    {selection?.missingLocationsProcessed && <span className="cp-badge cp-badge-success">Completed</span>}</div></div>
                <div className="cp-place-step"><span className="cp-step-number">2</span><div><h3>Geocode the place cache</h3>
                    <p>Look up coordinates for eligible unsearched cache entries. This updates the shared place cache.</p>
                    <Button variant="outlined" disabled={!!busy || !ready || !selection.missingLocationsProcessed}
                        onClick={() => run('geocode', updatePlaceCacheLocations, 'Geocode location entries')}>{busy === 'geocode' ? 'Geocoding...' : 'GeoCode Location entries'}</Button></div></div>
                <div className="cp-place-step"><span className="cp-step-number">3</span><div><h3>Apply coordinates to people</h3>
                    <p>Copy matching cached coordinates into missing fields in the selected import.</p>
                    <Button variant="contained" color="primary" disabled={!!busy || !ready || !selection.missingLocationsProcessed}
                        onClick={() => run('coordinates', updatePersonLocations, 'Apply cached coordinates to people')}>{busy === 'coordinates' ? 'Applying coordinates...' : 'Apply cached coordinates to people'}</Button></div></div>
            </div>
        </section>

        <DriveExports activeTab={activeTab} onTabChange={onTabChange} duplicateTools={legacyDuplicates}
            onDuplicatesImported={() => handleResponse('Duplicate list imported', { status: 'success' })} />
        {message && <p className="cp-operation-status" role="status" aria-live="polite">{message}</p>}
    </>;
}
