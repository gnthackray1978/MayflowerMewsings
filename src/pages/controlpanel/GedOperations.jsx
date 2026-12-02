import React, { useEffect, useState } from 'react';
import { Button, Grid, Link } from '@material-ui/core';
import {useStyles} from './styleFuncs.jsx';
import DriveExports from './DriveExports.jsx';
import {addGed, updatePlaceCacheLocations, updatePersonLocations,getGEDSelectionInfo,
    addPersonLocations,addPersons,addDupes,uploadPersonsCsv} from './data.jsx';




const GedOperations = ({ file, handleChange,handleResponse,timeStamp }) => {

    const [gedinfo,setGedinfo] = React.useState({});
    const [csvUploading, setCsvUploading] = useState(false);
    const [csvMessage, setCsvMessage] = useState('');
    const [dupesProcessing, setDupesProcessing] = useState(false);
    const [gedUploading, setGedUploading] = useState(false);
    const [gedMessage, setGedMessage] = useState('');
    const gedInput = React.useRef(null);
    const csvInput = React.useRef(null);

    const uploadCsv = (event) => {
        const csvFile = event.target.files[0];
        event.target.value = '';
        if (!csvFile || csvUploading) return;

        if (!/\.csv$/i.test(csvFile.name)) {
            setCsvMessage('Please select a CSV file.');
            return;
        }

        setCsvUploading(true);
        setCsvMessage(`Uploading ${csvFile.name}...`);
        uploadPersonsCsv((response) => {
            setCsvUploading(false);
            if (response.status === 'success') {
                setCsvMessage(`Uploaded ${csvFile.name}.`);
                handleResponse(`CSV uploaded: ${csvFile.name}`, response);
            } else {
                const error = response.data;
                const detail = error?.response?.data;
                const validationErrors = detail?.errors
                    ? Object.values(detail.errors).flat().join('; ') : '';
                const message = typeof detail === 'string' ? detail
                    : detail?.error || detail?.detail || validationErrors || detail?.title
                        || error?.message || 'Upload failed';
                const description = detail?.record != null
                    ? `Record ${detail.record}: ${message}` : message;
                setCsvMessage(`CSV upload failed: ${description}`);
                handleResponse('CSV upload failed', { status: 'error', data: description });
            }
        }, csvFile);
    };

    

    const uploadGed = (event) => {
        const gedFile = event.target.files[0];
        event.target.value = '';
        if (!gedFile || gedUploading) return;
        handleChange(gedFile);
        setGedUploading(true);
        setGedMessage(`Uploading ${gedFile.name}...`);
        addGed((response)=>{
            setGedUploading(false);
            setGedMessage(response.status === 'success'
                ? `Uploaded ${gedFile.name}.` : `GED upload failed: ${gedFile.name}.`);
            handleResponse('GED Imported', response);
            handleChange(null);
        }, gedFile);
    };
    
    const importPeopleClicked = (event,id) => {
        console.log('import people clicked');
        
        addPersons((response)=>{
            handleResponse('Imported People', response);                       
        });

        event.preventDefault() ;
    };
    
    const dupesClicked = () => {
        if (dupesProcessing) return;
        setDupesProcessing(true);
        addDupes((response)=>{
            setDupesProcessing(false);
            handleResponse('Dupes', response);
        });
    };
    const addMissingLocationsClicked = (event,id) => {
        console.log('add missing locations clicked');

        addPersonLocations((response)=>{
            handleResponse('Added Missing Locations to cache', response);
        });

        event.preventDefault() ;

    };
    
    const updatePlaceCacheClicked = (event,id) => {     
        updatePlaceCacheLocations((response)=>{
            handleResponse('Updated Place Cache', response);
        });

        event.preventDefault() ;
    };

    const updateCountyCountryClicked = (event,id) => {
        //geocoder controller
        console.log('update county country clicked');

        updatePersonLocations((response)=>{
            handleResponse('Applied cached coordinates to people', response);
        });

        event.preventDefault() ;
    };
    

    useEffect(() => {
        getGEDSelectionInfo((data)=>{
          //  console.log('ged info');
            if(data && data.status == 'success'){
                setGedinfo(data.data);
                console.log('ged info: ' +data.data);
            }
          }
        );
    }, [timeStamp]);

    const classes = useStyles();

    return (
        <Grid container spacing={2} style = {{marginLeft : '5px'}}>
            <Grid item style={{ flex: '0 0 auto' }}>
                <div className={classes.toolbarHeading}>Uploads</div>
                <input ref={gedInput} type="file" accept=".ged,.gedcom" hidden
                    onChange={uploadGed} disabled={gedUploading} />
                <input ref={csvInput} type="file" accept=".csv,text/csv" hidden
                    onChange={uploadCsv} disabled={csvUploading} />
                <div className={classes.toolbarButtons}>
                    <Button variant="outlined" className={classes.toolbarButton} disabled={gedUploading}
                        onClick={() => gedInput.current.click()}>
                        {gedUploading ? 'Uploading GED...' : 'Upload GED'}
                    </Button>
                    <Button variant="outlined" className={classes.toolbarButton} disabled={csvUploading}
                        onClick={() => csvInput.current.click()}>
                        {csvUploading ? 'Uploading CSV...' : 'Upload CSV'}
                    </Button>
                </div>
                <div role="status" aria-live="polite">{gedMessage}</div>
                <div role="status" aria-live="polite">{csvMessage}</div>
            </Grid>
            <Grid item style={{ flex: '0 0 auto', marginLeft: '24px' }}>
                <div className={classes.toolbarHeading}>Actions</div>
                <Button variant="outlined" className={`${classes.toolbarButton} ${classes.dupesButton}`}
                    disabled={dupesProcessing} onClick={dupesClicked}>
                    {dupesProcessing ? 'Creating Dupe List...' : 'Create Dupe List'}
                </Button>
            </Grid>
            <DriveExports onDuplicatesImported={() => handleResponse('Duplicate list imported', { status: 'success' })} />
            <Grid item xs={12} >
                <div className={classes.sectionHeader} style ={{marginTop : '15px'}}>Operations</div>
                {oktoprocess(gedinfo) && <div className={classes.sectionHeader}>People and Events</div>}
                {oktoprocess(gedinfo) && <div><Link href="#" onClick={(event) => importPeopleClicked(event, 1)}>Import Persons</Link>
                    </div>}             
                {(oktomissinglocs(gedinfo) || oktogeocode(gedinfo)|| oktoupdatecounties(gedinfo)) && <div className={classes.sectionHeader}>Location Processing</div>}
                {oktomissinglocs(gedinfo) && <div><Link href="#" onClick={(event) => addMissingLocationsClicked(event, 1)}>Adding missing locations</Link></div>}
                {oktogeocode(gedinfo) && <div><Link href="#" onClick={(event) => updatePlaceCacheClicked(event, 1)}>GeoCode Location entries</Link></div>}                            
                {oktoupdatecounties(gedinfo) && <div><Link href="#" onClick={(event) => updateCountyCountryClicked(event, 1)}>Apply cached coordinates to people</Link></div>}
            </Grid>
        </Grid>
    );
};

export default GedOperations;

const oktoupdatecounties = (d)=>{
    if(!d) return false;

    if(!d.missingLocationsProcessed) return false;
   
    return true;
}

const oktogeocode = (d)=>{
    if(!d) return false;
 
    if(d.missingLocationsProcessed)
        return true;

    return false;
};

const oktomissinglocs =(d)=>{
    if(!d) return false;

    if(d.missingLocationsProcessed) return false;

    if(d.personsProcessed)
        return true;

    return false;
}



const oktoprocess =(d)=>{
    if(!d) return false;

    if(!d.personsProcessed)
        return true;

    return false;
};

// if(d.personsProcessed)
// result += 'P';
// if(d.ccProcessed)
// result += 'C';
// if(d.geocodingProcessed)
// result += 'G';
// if(d.missingLocationsProcessed)
// result += 'M';
// if(d.dupesProcessed)
// result += 'D';
