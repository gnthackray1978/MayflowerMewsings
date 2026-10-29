import { SimulationTimeline } from './SimulationTimeline.js';
import {Utils} from "./Utils.js";
import {FDLayout} from "./FDLayout.js";
import {Graph} from "./Graph.js";
import {DrawingDimensions} from "./DrawingDimensions.js";
import { Zoom } from "@mui/material";
import {getOffset} from '../../drawinglib/graphDataFuncs';

// we have a drawing that contains a graph, data source, renderer and control channel
//graph.ZoomOut();
//graph.ZoomIn();
//graph.movementx = 1;
//graph.movementx = 0;
//graph.movementy = 1;
//graph.movementy = 0;

export function Drawing(channel, graph, renderer, settings, dataSource){
    this.graph = graph;    
    this.settings = settings;
    this.channel = channel;
    this.layouts =[];
    this.dataSource = dataSource;  
    this.renderer = renderer;  
    //this.forceDirect = forceDirect;

    this.energyCount = -9999;
    this.colourScheme = this.settings.colourScheme;

    this.dims = new DrawingDimensions(window.innerWidth, window.innerHeight);

    this.IsValid = ()=>{return true;}

}


//init
//add new layout

Drawing.prototype ={
    Init : function(){

        var parentLayout = this.layout = new FDLayout(this.channel, this.graph, this, this.settings, null, null, null,this.dataSource);   
        
        //base layout.
        this.layouts.push({ layout: parentLayout, type: 'parent' });
        this.simulation = new SimulationTimeline(this.dataSource.Generations, this.selectedPersonId, this.settings);
        this.simulation.onChange = () => this.channel.emit('simulation', this.simulation.snapshot());
        this.RestartSimulation();
    },
    RestartSimulation: function () {
        this.graph.nodes.slice().forEach(node => this.graph.removeNode(node));
        this.graph.addedNodes = [];
        this.dataSource.Generations.flat().forEach(p => { delete p.nodeLink; });
        this.layouts = [this.layouts[0]];
        this.layout = this.TopLayout();
        this.layout.nodePoints = {};
        this.layout.edgeSprings = {};
        this.simulation.restart();
        const root = this.simulation.root;
        if (root) {
            root.nodeLink = this.graph.newNode({label: root.RecordLink.Name,
                RecordLink: root.RecordLink, RecordId: root.PersonId, type: 'normal'});
        }
        // The first frame renders the seeded root before populateGraph runs.
        this.dims.currentBB = this.layout.getBoundingBox();
        this.dims.targetBB = this.layout.getBoundingBox();
        this.layout.runCount = 0;
    },
    SetMovementX: function (x) {
        //console.log('movement x: ' + x);
        this.dims.movementx = x;
    },
    SetMovementY: function (y) {    
        this.dims.movementy = y;
    },
    // done like this to make compatible with other diagrams.
    // needs changing in the future.
    ZoomOut: function (z) {
        this.dims.zoomVelocity = z;
    },
    ZoomIn: function (z) {
        this.dims.zoomVelocity = z;
    },
    
    AddLayout : function(parentLayout, entry){
        // adds a node to a parent layout
        // if entry is specified then adds edges/nodes representing 
        // biographical information

        // create a new graph

        var infoGraph = new Graph(this.channel);

        var centreNode = infoGraph.newNode({
            label: '',
            parentId: entry.data.RecordLink.PersonId,
            type: 'infonode'
        });

        

        if (entry.data.RecordLink.Name != '') {
            var nameNode = infoGraph.newNode({
                label: entry.data.RecordLink.Name,
                parentId: entry.data.RecordLink.PersonId,
                type: 'infonode'
            });

            infoGraph.newEdge(centreNode, nameNode, { type: 'data', directional: false });
        }

        if (entry.data.RecordLink.DOB != '') {
            var dobNode = infoGraph.newNode({
                label: 'DOB:' + entry.data.RecordLink.DOB,
                parentId: entry.data.RecordLink.PersonId,
                type: 'infonode'
            });

            infoGraph.newEdge(centreNode, dobNode, { type: 'data', directional: false });
        }

        if (entry.data.RecordLink.DOD != '') {
            var dodNode = infoGraph.newNode({
                label: 'DOD:' + entry.data.RecordLink.DOD,
                parentId: entry.data.RecordLink.PersonId,
                type: 'infonode'
            });

            infoGraph.newEdge(centreNode, dodNode, { type: 'data', directional: false });
        }

        if (entry.data.RecordLink.BirthLocation != '') {
            var blocNode = infoGraph.newNode({
                label: 'Born: ' + entry.data.RecordLink.BirthLocation,
                parentId: entry.data.RecordLink.PersonId,
                type: 'infonode'
            });

            infoGraph.newEdge(centreNode, blocNode, { type: 'data', directional: false });
        }

        if (entry.data.RecordLink.DeathLocation != '') {
            var dlocNode = infoGraph.newNode({
                label: 'Died:' + entry.data.RecordLink.DeathLocation,
                parentId: entry.data.RecordLink.PersonId,
                type: 'infonode'
            });

            infoGraph.newEdge(centreNode, dlocNode, { type: 'data', directional: false });
        }

        return new FDLayout(this.channel,infoGraph,
            {dims: new DrawingDimensions(200, 200)}, this.settings, entry, parentLayout, centreNode);

    },

    /// update the layout
    UpdateActiveLayouts : function(){

        var that = this;

        let onScreenList = that.onscreenNodes();
        
        // create a list of the new layouts we need to add
        onScreenList.forEach(node => {
            const nodePresent = that.layouts.some(value => 
                value.type === 'child' && value.layout.parentNode.id === node.id
            );

            if (!nodePresent) {
                that.layouts.push({ layout: that.AddLayout(that.layouts[0].layout, node), type: 'child' });
            }
        });
        
      // Remove the layouts for nodes that are no longer on the screen
        for (let i = that.layouts.length - 1; i >= 0; i--) {
            if (that.layouts[i].type === 'child') {
                const nodePresent = onScreenList.some(node => that.layouts[i].layout.parentNode.id === node.id);

                if (!nodePresent) {
                    that.layouts.splice(i, 1);
                }
            }
        }

        that.layouts.forEach(function(layout, index, ar) {            
            that.adjustPosition(layout.layout);            
        });



    },

    DrawRequired : function(){  

        if(this.dims.zoomVelocity!==0 || this.dims.movementx!==0 || this.dims.movementy!==0){
            return true;
        }

        if(this.TopLayout().hasFinished()){         
            return false;
        }

        return true;
    },

    TopLayout: function(){
        return this.layouts[0].layout;
    },

    addToMovementPath: function (x, y) {        
        this.dims.addToMouseQueue(x, y);
    },
   
    adjustPosition: function (layout) {
        if (layout.parentNode == undefined) {
           // console.log('adjusting position undefined parent');
            this.dims.targetBB = layout.getBoundingBox();

            // current gets 20% closer to target every iteration
            this.dims.zoomCurrentBB(this.dims.targetBB, 10);

            while (this.dims.mouseQueue.length > 0) {
                let _point = this.dims.mouseQueue.shift();
                this.dims.SetCentrePoint(_point[0], _point[1]);
            }

            this.dims.UpdateLocation();
        }
        else {
          //  console.log('adjusting position undefined parent');

            if (layout.parentNode && layout.firstNode) {
                let firstNodePoint = layout.nodePoints[layout.firstNode.id].p;

                let currentUtils = new Utils(this.dims.currentBB, this.dims.graph_width, this.dims.graph_height);

                let screenFirstNode = currentUtils.toScreen(firstNodePoint);

                let parentLayoutCameraView = layout.parentLayout.drawing.dims;

                let parentUtils = new Utils(parentLayoutCameraView.currentBB, parentLayoutCameraView.graph_width, parentLayoutCameraView.graph_height);

                let parentPoint = layout.parentLayout.nodePoints[layout.parentNode.id].p;

                let screenParentNode = parentUtils.toScreen(parentPoint);

                // add parentlayout centre points !
                layout.drawing.dims.centrePoint = parentLayoutCameraView.centrePoint + screenParentNode.x - screenFirstNode.x; // (this.graph_width / 2);

                layout.drawing.dims.centreVerticalPoint = parentLayoutCameraView.centreVerticalPoint + screenParentNode.y - screenFirstNode.y; // (this.graph_height / 2);
            }
        }

    },

    onscreenNodes: function () {

        let maxnumber = this.settings.sublayoutNodeThreshold;
        let sublayoutZoom = this.settings.sublayoutZoom;
        let that = this;
        let countonscreen = 0;
        let onscreenNodes = [];
        let offscreenNodes = [];
        let maxNodes = false;

        if (this.dims.zoompercentage <= sublayoutZoom) {
            return onscreenNodes;
        }


        //console.log('debug');

        this.layout.eachNode(function (node, point) {

            //console.log(node.data.label);
            let _utils = new Utils(that.dims.currentBB, that.dims.graph_width, that.dims.graph_height);

            let x1 = that.dims.mapOffset(_utils.toScreen(point.p)).x;
            let y1 = that.dims.mapOffset(_utils.toScreen(point.p)).y;

            if (that.dims.validToDraw(x1, y1, 0)) {

                if (countonscreen <= maxnumber)
                    onscreenNodes.push(node);

                if (node.data.type == 'normal')
                    countonscreen++;


            }
            else {

                if (!that.dims.validToDraw(x1, y1, 2000)) {
                    if (node.data.type == 'normal')
                        offscreenNodes.push(node);
                }
            }



            // console.log(node.data.label + ' - ' + x1 + ' ' + y1);
        });

        // if there are more nodes on the screen than the max allowed then we arent interested
        if (countonscreen > maxnumber) onscreenNodes = [];

        return onscreenNodes;
    },

    countOnscreenNodes: function () {

        let that = this;
        let countonscreen = 0;
        let onscreenNodes = [];
        let offscreenNodes = [];
        let maxNodes = false;

        this.layout.eachNode(function (node, point) {

            //console.log(node.data.label);
            let _utils = new Utils(that.dims.currentBB, that.dims.graph_width, that.dims.graph_height);

            let x1 = that.dims.mapOffset(_utils.toScreen(point.p)).x;
            let y1 = that.dims.mapOffset(_utils.toScreen(point.p)).y;

            if (that.dims.validToDraw(x1, y1, 0)) {
                onscreenNodes.push(node);
                if (node.data.type == 'normal')
                    countonscreen++;
            }
            else {
                if (!that.dims.validToDraw(x1, y1, 2000)) {
                    if (node.data.type == 'normal')
                        offscreenNodes.push(node);
                }
            }

        });

        return countonscreen;
    },

    doubleClick: function(position) {
        const layout = this.TopLayout();
        if (!layout.selected?.node?.data) return;
        const utils = new Utils(this.dims.currentBB, this.dims.graph_width, this.dims.graph_height);
        const selectedPosition = this.dims.mapOffset(utils.toScreen(layout.selected.point.p));
        if (Math.hypot(position.x - selectedPosition.x, position.y - selectedPosition.y) <= 18) {
            layout.releaseSelection();
        }
    },

    mouseDown : function(e){
                
        const p = this.dims.currentPositionFromScreen(e);
     
        this.TopLayout().processNewSelections(p);
    },

    mouseUp : function(){
        
        this.TopLayout().handlermouseUp();
    },

    drag: function(e){
        let p = this.dims.currentPositionFromScreen(e);

        p.clientX = e.clientX;
        p.clientY = e.clientY;
        this.TopLayout().checkForHighLights(p);
    }
};
 
