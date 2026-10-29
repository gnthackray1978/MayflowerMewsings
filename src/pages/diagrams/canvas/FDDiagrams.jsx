import React, { useRef, useEffect , useState} from 'react'
import { connect } from "react-redux";
import { Canvas } from './Canvas';
import {getOffset} from '../drawinglib/graphDataFuncs';       


//comes from FDDescendants -> FDDescendantsBody
function FDDiagrams(props) {

    const {drawingContainer} = props;

    const draw = (ctx, drawing,frameCountx, frameCounty,timestamp) => { 
    
      let layouts = drawing.layouts;      
      let renderer = drawing.renderer;
      let channel = drawing.channel;

      drawing.simulation.tick(timestamp, year => drawing.TopLayout().populateGraph(year));

      // stop simulation when energy of the system goes below a threshold
      // change so that it handles all layouts including sublayouts.
      if(!drawing.DrawRequired()){
      //  console.log("finished");
        return;
      }

      if(drawing){
          
        drawing.UpdateActiveLayouts();

        renderer.clear(ctx,drawing.dims);

        channel.emit( "nodecount", { value: drawing.countOnscreenNodes() } );

        layouts.forEach(function(l,idx) {
            let layout = l.layout;
            let drawingDimensions = layout.drawing.dims;

            layout.applyCoulombsLaw();
            layout.applyHookesLaw();
            layout.attractToCentre();
            layout.updateVelocity(0.03);
            layout.updatePosition(0.03);
            layout.runCount++;
            
            // render
            layout.eachEdge(function(edge, spring) {
              renderer.drawEdges(ctx,drawingDimensions, edge, spring.point1.p, spring.point2.p);
            });

            layout.eachNode(function(node, point) {
              renderer.drawNodes(ctx,layout, drawingDimensions, node, point.p);          
            });
            
            idx++;
        });

        renderer.drawLabels(ctx);

        channel.emit( "energy",  {value: drawing.energyCount.toFixed(2) });
             
      } 
    }
 


    return (
        <div>          
         {drawingContainer && <Canvas drawing ={drawingContainer} draw={draw}
         onDoubleClick={e => {
            const offset = getOffset(e.currentTarget);
            drawingContainer.doubleClick({x: e.pageX - offset.left, y: e.pageY - offset.top});
         }}
         onMouseDown={(e)=>{
            console.log('on mouse down: ' + e.pageX + ' ' + e.pageY + ' '+e.target.localName  );
            
            if(e.target.localName == 'canvas'){
              let pos = getOffset(e.target);

              const tp = {
                  clickCount: e.detail,
                  top: pos.top,
                  left: pos.left,
                  pageX : e.pageX,
                  pageY : e.pageY,
                  x: e.clientX,
                  y: e.clientY
              }

              drawingContainer.mouseDown(tp);
            }
          }}
          onMouseUp={(e)=>{
            console.log('on mouse up: ' + e.pageX + ' ' + e.pageY);
            if(e.target.localName == 'canvas'){
              drawingContainer.mouseUp();
            }
          }}
         onMouseMove={(e)=>{
          console.log('on move')

          if(e.target.localName == 'canvas'){
            let pos = getOffset(e.target);

            const tp = {
                top: pos.top,
                left: pos.left,
                pageX : e.pageX,
                pageY : e.pageY,
                x: e.clientX,
                y: e.clientY,
                clientX: e.clientX,
                clientY: e.clientY
            }

            drawingContainer.drag(tp);
          }
         }
        
        }
          

          style ={{height:"100%", width: "100%", position: "absolute", top :"0", left :"0"}}></Canvas>}
        </div>
    );

}

const mapStateToProps = state => {
  return { 
    ancestorConfig : state.ux.ancestorConfig
  };
};

const mapDispatchToProps = dispatch => {
  return {
  };
};
export default connect(mapStateToProps, mapDispatchToProps)(FDDiagrams);
