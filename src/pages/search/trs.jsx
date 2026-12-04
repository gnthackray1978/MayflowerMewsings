import React, { useEffect, useState } from 'react';
import AncestryLinks, { ancestryRequest, isAncestryFamilyLink } from './AncestryLinks.jsx';
import GenericToolbar from '../../features/Table/GenericToolbar.jsx';
import TableWrapper from '../../features/Table/TableWrapper.jsx';
import GenericTable from '../../features/Table/GenericTable.jsx';
import {gql} from '@apollo/client';
import {useTableState} from '../../features/Table/useTable';
import {getParams} from '../../features/Table/qryStringFuncs';
import {pobj} from '../../shared/common.js'

function Trs() {
  const [ancestryLinks, setAncestryLinks] = useState({});
  const refreshAncestryLinks = async () => {
    try {
      const links = await ancestryRequest();
      setAncestryLinks(Object.fromEntries(links.filter(link => isAncestryFamilyLink(link.url)).map(link => [link.treeId, link.url])));
    } catch { setAncestryLinks({}); }
  };
  useEffect(() => { refreshAncestryLinks(); }, []);



  const GET_Trs = gql`
  query Query(${pobj.params} ){    
      treerecsearch(${pobj.pobj}) {
       page
       error
       totalRows
       rows {
           id
           cm
           located
           origin
           personCount
           name
       }
     }    
  }
  `;

    const headCells = [
        { id: 'name', numeric: false, disablePadding: true, label: 'Name', isRowHeader: true, width: '15%' },
        { id: 'personCount', numeric: false, disablePadding: true, label: 'Persons', width: '10%' },
        { id: 'cm', numeric: false, disablePadding: true, label: 'cM', width: '10%' },
        { id: 'located', numeric: false, disablePadding: true, label: 'Located', width: '0%' },
        { id: 'origin', numeric: false, disablePadding: true, label: 'Origin', width: '53%' },
        { id: 'ancestryLink', numeric: false, disablePadding: true, label: 'Ancestry', width: '12%', sortable: false }
    ];

    const filterConfig = [
      { id: 'treeName', label: 'Tree Name', initialValue: '', className: 'filter', width: '200px' }
    ];

    const params = getParams(pobj.defaults);

    const state = useTableState(GET_Trs,params,'treerecsearch');

    state.headCells = headCells;
    state.title = 'Trees Over View';
    state.filterConfig = filterConfig;

    return (
        <div>
          <AncestryLinks onOpened={refreshAncestryLinks} onSaved={async () => { await refreshAncestryLinks(); await state.refetch(); }} />
          <TableWrapper state = {state} >
            <GenericToolbar state ={state}/>
            <GenericTable state={state} customCellRender={{ ancestryLink: row => ancestryLinks[row.id]
              ? <a href={ancestryLinks[row.id]} target="_blank" rel="noopener noreferrer" onClick={event => event.stopPropagation()}>Open in Ancestry</a>
              : '—' }} />
          </TableWrapper>
        </div>
    );

}


export default Trs ;