import AccessTimeIcon from '@mui/icons-material/AccessTime';
import {useLocation} from 'react-router-dom';
import {toggleSimulationControls} from '../uxActions.jsx';
import React, { Component } from 'react';
import Toolbar from '@mui/material/Toolbar';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import MenuIcon from '@mui/icons-material/Menu';
import GamepadIcon from '@mui/icons-material/Gamepad';
import Typography from '@mui/material/Typography';
import { connect } from "react-redux";
import GoogleIDSConnect   from "../../shared/GoogleIDS/GoogleIDX.jsx";

import {siteDialogOpen, siteDialogClose,funcDialogOpen,funcDialogClose,controlPanelDialogClose,controlPanelDialogOpen,
          treeSelectorDialogOpen,treeSelectorDialogClose, toggleDiagramControls} from "../uxActions.jsx";
import AppsIcon from '@mui/icons-material/Apps';
import {topButtonStyles} from '../styleFuncs.jsx';
import { useTheme } from '@mui/material/styles';

import SearchIcon from '@mui/icons-material/Search';

/*
Buttons that go accross the top of the screen
funcdialogclose() is calling redux action and change state to open 
side bar

title in the centre is a button thats clickable
though no action has been assigned to it

siteDialogClose and open are actions that close and open 
list of site applications . 

the DATA from the server for applications and functions is loaded in main.jsx 
and stored in redux

*/ 

function getPageName(pagePath, funcList){

  //console.log('get page name -tb '+ pagePath + ' funcList length: ' + funcList.length);

  var path = pagePath.replace('/','');

  let idx =0;

  let appId =1;
  let pageId =0;
  let title = 'Default';

  while(idx < funcList.length){
    if(funcList[idx].pageName == path){
      appId = funcList[idx].applicationId;
      pageId = funcList[idx].id;
      title = funcList[idx].pageTitle;
    }
    idx++;
  }



  return {
    pageId,
    appId,
    title
  };
}

function TopButtons(props) {
  
    
    const theme = useTheme();
    const route = useLocation();

    const {siteDialogOpen, siteDialogClose,
       ShowAppListDialog, ShowFuncListDialog, funcDialogOpen , showControlPanelDialog,
       funcDialogClose, metaSubset,showTreeSelectorDialog, controlPanelDialogOpen,controlPanelDialogClose,
       treeSelectorDialogOpen,treeSelectorDialogClose, toggleDiagramControls, title, refetch} = props;

    const classes =  topButtonStyles(theme);
 
      //console.log(props);
    var selection = getPageName(route.pathname, metaSubset.sites);

    const showDiagramControls = selection.appId === 2;
    const isControlPanel = route.pathname === '/controlpanel';
    const showControlPanelControls = selection.appId === 11 && !isControlPanel;
    const showAppList = metaSubset.siteCount > 1;
    const isHomePage = route.pathname === '/' || route.pathname === '/default';

    //console.log('top buttons: ', title);

    if(showDiagramControls && (title == 'No Data' || title == '')){
      selection.title = 'Select Tree';
    }
    else{     
      if (selection.title == 'Descendants') {        
          selection.title = 'Descendant Diagram for ' + title;
      }
      
      if (selection.title == 'Ancestors') {        
          selection.title = 'Ancestor Diagram for ' + title;
      }
      
      if (selection.title == 'FDDescendants') {
          selection.title = 'Force Directed Diagram for ' + title;
      }    
    }

    //console.log('top buttons: ', selection);

    return (
      <Toolbar style={{ display: 'flex', alignItems: 'center' }} sx={{position: 'sticky', top: 0, zIndex: theme.zIndex.appBar,
          backgroundColor: route.pathname === '/controlpanel' ? '#fff' : 'transparent',
          borderBottom: route.pathname === '/controlpanel' ? '1px solid #dde2ec' : 'none', pointerEvents: 'none',
          '& > :not(#titleButton)': {pointerEvents: 'auto'}}}>
          {selection.appId != 1 && !isControlPanel && <IconButton
            className={classes.menuButton}
            color="inherit"
            aria-label="Menu"
            onClick= { ()=>
                   {
                     if(ShowFuncListDialog)
                       funcDialogClose();
                     else
                       funcDialogOpen();
                   }
                 }
            size="large">
              <MenuIcon />
          </IconButton>}

          {showDiagramControls && <IconButton
            className={classes.menuButton}
            color="inherit"
            aria-label="Menu"
            onClick= {()=>
              {
            //    console.log('onclick');
                if(showTreeSelectorDialog)
                  treeSelectorDialogClose();
                else
                  treeSelectorDialogOpen();
              }}
            size="large">
           <SearchIcon />
         </IconButton>}

          {showControlPanelControls && <IconButton
            className={classes.menuButton}
            color="inherit"
            aria-label="Menu"
            onClick= {()=>
            {
            //    console.log('onclick');
                if(showControlPanelDialog)
                  controlPanelDialogClose();
                else
                  controlPanelDialogOpen();
            }}
            size="large">
           <SearchIcon />
         </IconButton>}



          <Button id="titleButton" color="inherit" className={classes.grow} disableRipple
              tabIndex={isControlPanel ? -1 : undefined}
              style={isControlPanel
                  ? { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
                      margin: 0, padding: 0, minWidth: 0, maxWidth: 'calc(100% - 240px)', overflow: 'hidden' }
                  : { flex: '1 1 0', minWidth: 0, overflow: 'hidden' }}
              sx={{backgroundColor: 'transparent', '&:hover': {backgroundColor: 'transparent'},
                  pointerEvents: 'none'}}>
              {!isHomePage && <Typography variant="h6" color="inherit" className={classes.tolowerBtn}
                  sx={{backgroundColor: theme.palette.background.paper, px: 1, py: 0.25, borderRadius: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                  {selection.title}
              </Typography>}
          </Button>
          
          {route.pathname === '/fddescendants' && <IconButton
            className={classes.menuButton} color="inherit" size="large"
            aria-label="Simulation time controls" title="Simulation time controls"
            aria-pressed={props.showSimulationControls}
            onClick={props.toggleSimulationControls}>
            <AccessTimeIcon />
          </IconButton>}
          {showDiagramControls && 
           <IconButton
             className={classes.menuButton}
             color="inherit"
             aria-label="Menu"
             onClick= {()=>
               {
                 toggleDiagramControls();
               }}
             size="large">
             <GamepadIcon />
           </IconButton>
          }

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10,
              flexShrink: 0, position: 'relative' }}>
            {showAppList && <IconButton
                color="inherit"
                style={{ width: 48, height: 48, margin: 0, border: '1px solid #1b1b1b', borderRadius: '50%',
                    backgroundColor: '#fff', position: 'relative', zIndex: 2, flexShrink: 0 }}
                aria-label="Applications menu"
                onClick={() => {
                    if (ShowAppListDialog) siteDialogClose();
                    else siteDialogOpen();
                }}
                size="large">
                <AppsIcon />
            </IconButton>}
            <div style={{ position: 'relative', zIndex: 1, flexShrink: 0 }}>
                <GoogleIDSConnect refetch={refetch} withBackdrop={!isControlPanel} />
            </div>
          </div>

      </Toolbar>
    );
   

}

 

const mapStateToProps = state => {
 
  let showAppListDialog =  state.ux.showAppListDialog;
  let showFuncListDialog = state.ux.showFuncListDialog;
 
  return {
    title : state.ux.title,
    showSimulationControls: state.ux.showSimulationControls,
    showTreeSelectorDialog : state.ux.showTreeSelectorDialog,
    showControlPanelDialog : state.ux.showControlPanelDialog,
    ShowAppListDialog :showAppListDialog,
    ShowFuncListDialog :showFuncListDialog,
   // selectedPersonCache: state.ux.selectedPersonCache,
 //   selectedTreePerson: state.ux.selectedTreePerson
  };
};

const mapDispatchToProps = dispatch => {
  return {
    
    toggleSimulationControls: () => dispatch(toggleSimulationControls()),
    funcDialogOpen: () => dispatch(funcDialogOpen()),
    funcDialogClose: () => dispatch(funcDialogClose()),
    siteDialogOpen: () => dispatch(siteDialogOpen()),
    siteDialogClose: () => dispatch(siteDialogClose()),
    treeSelectorDialogOpen: () => dispatch(treeSelectorDialogOpen()),
    treeSelectorDialogClose: () => dispatch(treeSelectorDialogClose()),
    toggleDiagramControls: ()=> dispatch(toggleDiagramControls()),
    controlPanelDialogOpen : () => dispatch(controlPanelDialogOpen()),
    controlPanelDialogClose : () => dispatch(controlPanelDialogClose())
  };
};

export default connect(mapStateToProps, mapDispatchToProps)(TopButtons);
