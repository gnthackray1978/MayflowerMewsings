import React from 'react';
import Dialog from '@mui/material/Dialog';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import { connect } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { applicationSelected, siteDialogClose } from '../uxActions.jsx';

function SiteDialog({ ShowAppListDialog, applicationSelected, siteDialogClose, stateObj }) {
    const navigate = useNavigate();
    return <Dialog open={ShowAppListDialog} onClose={siteDialogClose}
        fullWidth={false} maxWidth={false}
        PaperProps={{ 'aria-label': 'Applications', style: { width: 232, maxWidth: 'calc(100% - 32px)', margin: 16, padding: 0, boxSizing: 'border-box' } }}>
        <List component="div" aria-label="Choose an application" style={{ padding: '8px 0', width: '100%' }}>
            {(stateObj?.sites || []).map(site => <ListItemButton key={site.id} component="button" type="button"
                style={{ display: 'flex', alignItems: 'center', width: '100%', minHeight: 48,
                    padding: '12px 16px', margin: 0, border: 0, textAlign: 'left', boxSizing: 'border-box' }}
                onClick={() => {
                    applicationSelected(String(site.id));
                    siteDialogClose();
                    navigate('/' + site.defaultPageName);
                }}>
                <ListItemText primary={site.name} style={{ margin: 0 }}
                    primaryTypographyProps={{ style: { fontSize: 16, lineHeight: '24px', fontWeight: 400 } }} />
            </ListItemButton>)}
        </List>
    </Dialog>;
}

const mapStateToProps = state => ({ ShowAppListDialog: state.ux.showAppListDialog });
const mapDispatchToProps = dispatch => ({
    applicationSelected: selectedApp => dispatch(applicationSelected(selectedApp)),
    siteDialogClose: () => dispatch(siteDialogClose())
});
export default connect(mapStateToProps, mapDispatchToProps)(SiteDialog);
