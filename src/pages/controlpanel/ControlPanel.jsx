import React, { useEffect, useState } from 'react';
import { connect } from 'react-redux';
import { Button, Tabs, Tab } from '@mui/material';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { getPlaceInfo, getPeopleInfo, getGEDFiles, getGEDSelectionInfo, selectGEDFile, deleteGEDFile } from './data.jsx';
import GEDTable from './GEDTable.jsx';
import GedOperations from './GedOperations.jsx';
import MessageContainer from './signalr/MessageContainer.jsx';
import './ControlPanel.css';

const tabs = ['Imports', 'Duplicates', 'Places', 'Drive'];
const number = value => value == null ? '\u2014' : Number(value).toLocaleString('en-GB');

function Stat({ icon: Icon, value, label, id }) {
    return <div className="cp-stat" id={id}>
        <Icon className="cp-stat-icon" aria-hidden="true" />
        <div><strong>{number(value)}</strong><span>{label}</span></div>
    </div>;
}

export function ControlPanel({ config }) {
    const [tab, setTab] = useState('imports');
    const [revision, setRevision] = useState(0);
    const [people, setPeople] = useState(null);
    const [places, setPlaces] = useState(null);
    const [imports, setImports] = useState(null);
    const [selection, setSelection] = useState(null);
    const [loadErrors, setLoadErrors] = useState({});
    const [messages, setMessages] = useState([{ msgType: 'announce', message: 'Starting up' }]);
    const [connectionStatus, setConnectionStatus] = useState('Connecting');
    const [feedbackOpen, setFeedbackOpen] = useState(true);
    const [importBusy, setImportBusy] = useState(false);

    const append = (msgType, message) => setMessages(current => [...current, { msgType, message }]);
    const handleResponse = (comment, response) => {
        const success = response?.status === 'success';
        const detail = typeof response?.data === 'string' ? response.data : response?.data?.message;
        append(success ? 'success' : 'error', success ? comment : `${comment}: ${detail || 'The request could not complete.'}`);
        if (success) setRevision(value => value + 1);
    };

    useEffect(() => {
        let current = true;
        setLoadErrors({});
        const read = (key, request, setter) => request(response => {
            if (!current) return;
            if (response?.status === 'success') setter(response.data);
            else {
                setter(null);
                setLoadErrors(errors => ({ ...errors, [key]: true }));
            }
        });
        read('people', getPeopleInfo, setPeople);
        read('places', getPlaceInfo, setPlaces);
        read('imports', getGEDFiles, setImports);
        // Clear stale operation eligibility while the selected import is refreshed.
        setSelection(null);
        read('selection', getGEDSelectionInfo, setSelection);
        return () => { current = false; };
    }, [revision]);

    useEffect(() => {
        let current = true;
        if (!config?.msgnotificationhub || config.msgnotificationhub === 'Not Set') {
            setConnectionStatus('Unavailable');
            return undefined;
        }
        const hub = new HubConnectionBuilder().withUrl(config.msgnotificationhub, { withCredentials: false })
            .withAutomaticReconnect().configureLogging(LogLevel.Warning).build();
        const receive = (type, first, second) => {
            if (current) append(type, [first, second].filter(value => value != null && value !== '').join(' '));
        };
        hub.on('announce', (first, second) => receive('announce', first, second));
        hub.on('crud', first => receive('crud', first));
        hub.on('refresh', first => receive('refresh', first));
        hub.onreconnecting(() => { if (current) setConnectionStatus('Reconnecting'); });
        hub.onreconnected(() => { if (current) setConnectionStatus('Connected'); });
        hub.onclose(() => { if (current) setConnectionStatus('Disconnected'); });
        setConnectionStatus('Connecting');
        hub.start().then(() => {
            if (current) { setConnectionStatus('Connected'); append('announce', 'API connected'); }
        }).catch(() => {
            if (current) { setConnectionStatus('Disconnected'); append('error', 'Feedback connection unavailable. Reload to reconnect.'); }
        });
        return () => { current = false; hub.stop().catch(() => {}); };
    }, [config?.msgnotificationhub]);

    const selected = imports?.find(row => row.selected);
    const changeImport = (event, id) => {
        event.preventDefault();
        if (importBusy) return;
        setImportBusy(true);
        setSelection(null);
        selectGEDFile(id, response => {
            setImportBusy(false); handleResponse('Import selected', response);
            if (response?.status !== 'success') setRevision(value => value + 1);
        });
    };
    const deleteImport = (event, id) => {
        event.preventDefault();
        if (importBusy) return;
        setImportBusy(true);
        deleteGEDFile(id, response => { setImportBusy(false); handleResponse('Import deleted', response); });
    };

    const selectedSummary = <div className="cp-selected-import">
        <div><span className="cp-eyebrow">Selected import</span>
            <strong title={selected?.name}>{selected?.name || 'Select an imported file to use its processing tools.'}</strong></div>
        {selected && <a href="/ftmtrees">View trees</a>}
    </div>;

    return <main className={`control-panel${feedbackOpen ? '' : ' cp-feedback-collapsed'}`}>
        <h1 className="cp-sr-only">Control panel</h1>
        <div className="cp-stats" aria-label="Genealogy statistics">
            <Stat icon={PeopleOutlineIcon} label="People" value={people?.personViewCount} id="personCount" />
            <Stat icon={AccountTreeOutlinedIcon} label="Trees" value={people?.treeRecordCount} id="treerecordcount" />
            <Stat icon={ContentCopyOutlinedIcon} label="Duplicate entries" value={people?.dupeEntryCount} id="dupeCount" />
            <Stat icon={UploadFileOutlinedIcon} label="Imports" value={imports?.length} id="importCount" />
        </div>
        {Object.keys(loadErrors).length > 0 && <div className="cp-load-error" role="alert">
            Some control-panel data could not be loaded. <Button onClick={() => setRevision(value => value + 1)}>Retry</Button>
        </div>}
        <div className="cp-layout">
            <div className="cp-workspace">
                <Tabs value={tab} onChange={(_event, value) => setTab(value)} className="cp-tabs"
                    variant="scrollable" scrollButtons="auto" aria-label="Control panel work areas">
                    {tabs.map(label => <Tab key={label} value={label.toLowerCase()} label={label}
                        id={`cp-tab-${label.toLowerCase()}`} aria-controls={`cp-panel-${label.toLowerCase()}`} />)}
                </Tabs>
                <GedOperations activeTab={tab} selection={selection} hasSelection={!!selected && !importBusy}
                    handleResponse={handleResponse} selectedSummary={selectedSummary} onTabChange={setTab} onBusyChange={setImportBusy}>
                    <GEDTable rows={imports} loading={imports === null && !loadErrors.imports} error={loadErrors.imports}
                        selectGEDClick={changeImport} deleteGEDClick={deleteImport} disabled={importBusy} />
                </GedOperations>
                <div className="cp-secondary-stats" aria-label="Place and relationship statistics">
                    <span id="placesCount"><strong>{number(places?.placesCount)}</strong> Places</span>
                    <span id="unsearchedCount"><strong>{number(places?.unsearched)}</strong> Unsearched</span>
                    <span id="incompleteCount"><strong>{number(places?.badLocationsCount)}</strong> Bad names</span>
                    <span id="notfoundCount"><strong>{number(places?.notFound)}</strong> Not found</span>
                    <span id="originCount"><strong>{number(people?.originMappingCount)}</strong> Origin mappings</span>
                    <span id="marriagecount"><strong>{number(people?.marriagesCount)}</strong> Marriages</span>
                </div>
            </div>
            <aside className="cp-feedback" aria-label="Feedback">
                <div className="cp-feedback-heading">
                    <h2>Feedback</h2>
                    <Button className="cp-icon-button" onClick={() => setFeedbackOpen(value => !value)}
                        aria-expanded={feedbackOpen} aria-controls="cp-feedback-content"
                        aria-label={feedbackOpen ? 'Collapse Feedback' : 'Expand Feedback'}>
                        {feedbackOpen ? <ChevronRightIcon /> : <ChevronLeftIcon />}
                    </Button>
                </div>
                <div id="cp-feedback-content" hidden={!feedbackOpen}>
                    <MessageContainer messages={messages} clearClicked={event => {
                        event.preventDefault(); setMessages([{ msgType: 'announce', message: 'Feedback cleared' }]);
                    }} />
                </div>
                <div className="cp-connection-status" role="status">
                    <span className={`cp-status-dot${connectionStatus === 'Connected' ? ' is-connected' : ''}`} />
                    {feedbackOpen ? `API ${connectionStatus.toLowerCase()}` : <span className="cp-sr-only">API {connectionStatus.toLowerCase()}</span>}
                </div>
            </aside>
        </div>
    </main>;
}

const mapStateToProps = state => ({ config: window.location.origin.includes('gnthackray') ? state.ids.GNTServParams : state.ids.IdServParams });
export default connect(mapStateToProps)(ControlPanel);
