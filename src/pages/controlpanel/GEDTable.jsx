import React, { useState } from 'react';
import { Button, IconButton, Menu, MenuItem } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';

const formatSize = size => {
    const bytes = Number(size);
    if (!Number.isFinite(bytes)) return size || '\u2014';
    if (bytes < 1000) return `${bytes} B`;
    if (bytes < 1000000) return `${(bytes / 1000).toLocaleString('en-GB', { maximumFractionDigits: 1 })} KB`;
    return `${(bytes / 1000000).toLocaleString('en-GB', { maximumFractionDigits: 2 })} MB`;
};

export default function GEDTable({ rows, loading, error, selectGEDClick, deleteGEDClick, disabled }) {
    const [menu, setMenu] = useState(null);
    const close = () => setMenu(null);
    return <>
        <p className="cp-scroll-hint">Scroll the table sideways to see dates, status and file actions.</p>
        <div className="cp-table-scroll" role="region" aria-label="Imported files table" tabIndex={0}>
            <table className="cp-import-table" aria-label="Imported genealogy files">
                <thead><tr><th scope="col">File</th><th scope="col">Size</th><th scope="col">Imported</th><th scope="col">Status</th><th scope="col"><span className="cp-sr-only">Actions</span></th></tr></thead>
                <tbody>
                    {rows?.map(row => <tr key={row.id} className={row.selected ? 'is-selected' : ''} aria-selected={!!row.selected}>
                        <td><div className="cp-file-cell">
                            <span className="cp-file-icon" aria-hidden="true">{/\.csv$/i.test(row.name) ? 'CSV' : 'GED'}</span>
                            <div className="cp-file-name"><strong title={row.name}>{row.name}</strong>
                                {row.selected ? <span className="cp-selected-label">Selected</span>
                                    : <Button size="small" disabled={disabled} onClick={event => selectGEDClick(event, row.id)} aria-label={`Select ${row.name}`}>Select</Button>}
                            </div>
                        </div></td>
                        <td>{formatSize(row.size)}</td><td>{row.dateImported}</td>
                        <td><span className={`cp-badge${row.importStatus?.includes('P') ? ' cp-badge-success' : ''}`}
                            title={`Processing flags: ${row.importStatus || 'None'}`}>{row.importStatus?.includes('P') ? 'People imported' : 'Awaiting processing'}</span></td>
                        <td><IconButton size="small" disabled={disabled} aria-label={`Actions for ${row.name}`}
                            aria-haspopup="menu" aria-expanded={menu?.row.id === row.id ? true : undefined}
                            onClick={event => setMenu({ anchor: event.currentTarget, row })}><MoreVertIcon /></IconButton></td>
                    </tr>)}
                </tbody>
            </table>
        </div>
        {loading && <p className="cp-empty" role="status">Loading imported files...</p>}
        {error && <p className="cp-empty" role="alert">Imported files could not be loaded.</p>}
        {rows?.length === 0 && <p className="cp-empty">No files imported yet. Upload a GED or CSV to get started.</p>}
        <Menu anchorEl={menu?.anchor} open={!!menu} onClose={close}>
            <MenuItem onClick={event => { const row = menu.row; close(); selectGEDClick(event, row.id); }} disabled={disabled || !!menu?.row.selected}>Select import</MenuItem>
            <MenuItem sx={{ color: 'error.main' }} disabled={disabled}
                onClick={event => { const row = menu.row; close(); deleteGEDClick(event, row.id); }}>Delete import</MenuItem>
        </Menu>
    </>;
}
