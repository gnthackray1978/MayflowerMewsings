import {Vector} from "../types/Vector.js";
import {Utils} from "./Utils.js";

export class RenderLib{

  constructor(graph,settings){
    this.graph = graph;
    this.settings = settings;
  
  }
  clear(ctx) {
      // Zoom changes graph dimensions, not the canvas bitmap. Clear the entire
      // bitmap in device pixels, then restore the display's pixel-ratio scale.
      this.labels = [];
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
  }

  drawPersonMarker(ctx, x, y, selectionId, radius = 12) {
      ctx.save();
      const selected = selectionId === 3 || selectionId === 4;
      const ringColor = selectionId === 4 ? '#df3434' : '#087bff';
      if (selected) {
          ctx.beginPath();
          ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 2;
          ctx.shadowColor = ringColor;
          ctx.shadowBlur = 12;
          ctx.fill();
          ctx.stroke();
      }
      ctx.shadowBlur = 0;
      const fill = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
      fill.addColorStop(0, '#8bd34f');
      fill.addColorStop(1, '#087d2b');
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = selected ? ringColor : selectionId === 2 ? '#237f42' : '#103d18';
      ctx.lineWidth = selected ? 1.5 : 2;
      ctx.stroke();
      ctx.restore();
  }

  drawEdges(ctx,dims, edge, p1, p2) {

      var _utils = new Utils(dims.currentBB, dims.graph_width, dims.graph_height, this.settings.colourScheme);
      let colourScheme =  this.settings.colourScheme;

      var x1 = dims.mapOffset(_utils.toScreen(p1)).x;
      var y1 = dims.mapOffset(_utils.toScreen(p1)).y;

      var x2 = dims.mapOffset(_utils.toScreen(p2)).x;
      var y2 = dims.mapOffset(_utils.toScreen(p2)).y;


      if (!dims.validToDraw(x1, y1) && !dims.validToDraw(x2, y2)) return;

      if (edge.data.type == 'data' && colourScheme.infoLineColour == colourScheme.mapbackgroundColour) {
          return;
      }


      var direction = new Vector(x2 - x1, y2 - y1);

      // negate y
      var normal = direction.normal().normalise();


      var from = this.graph.getEdges(edge.source, edge.target);
      var to = this.graph.getEdges(edge.target, edge.source);

      var total = from.length + to.length;

      // Figure out edge's position in relation to other edges between the same nodes
      var n = 0;
      for (var i = 0; i < from.length; i++) {
          if (from[i].id === edge.id) {
              n = i;
          }
      }

      var spacing = 6.0;

      // Figure out how far off center the line should be drawn
      var offset = normal.multiply(-((total - 1) * spacing) / 2.0 + (n * spacing));


      var s1 = dims.mapOffset(_utils.toScreen(p1).add(offset));
      var s2 = dims.mapOffset(_utils.toScreen(p2).add(offset));


      var boxWidth = edge.target.getWidth(ctx);
      var boxHeight = edge.target.getHeight(ctx);

      var intersection = _utils.intersect_line_box(s1, s2, { x: x2 - boxWidth / 2.0, y: y2 - boxHeight / 2.0 }, boxWidth, boxHeight);

      if (!intersection) {
          intersection = s2;
      }

      var arrowWidth;
      var arrowLength;

      var weight = typeof(edge.data.weight) !== 'undefined' ? edge.data.weight : 1.0;

      ctx.lineWidth = Math.max(weight * 2, 0.1);
      arrowWidth = 10 + ctx.lineWidth;
      arrowLength = 10;


      var stroke = '';
      if (edge.data.type == 'data') {
          stroke = colourScheme.infoLineColour;
      } else {
          var averagedesc = (edge.source.data.RecordLink.currentDescendantCount + edge.target.data.RecordLink.currentDescendantCount) / 2;
          stroke = _utils.getLevel(300, averagedesc, colourScheme.normalLineGradient);
      }

      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();

      // arrow
      var distance = s1.distance(s2);
      var directional = typeof(edge.data.directional) !== 'undefined' ? edge.data.directional : true;
      if (directional && distance > 75) {
          ctx.save();
          ctx.fillStyle = stroke;

          ctx.translate((intersection.x + s1.x) / 2, (intersection.y + s1.y) / 2);

          ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
          ctx.beginPath();
          ctx.moveTo(-arrowLength, arrowWidth);
          ctx.lineTo(0, 0);
          ctx.lineTo(-arrowLength, -arrowWidth);
          ctx.lineTo(-arrowLength * 0.8, -0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
      }


  }

  drawNodes(ctx,layout, dims, node, p) {
      var _utils = new Utils(dims.currentBB, dims.graph_width, dims.graph_height, this.settings.colourScheme);

      var x1 = dims.mapOffset(_utils.toScreen(p)).x;
      var y1 = dims.mapOffset(_utils.toScreen(p)).y;

      if (!dims.validToDraw(x1, y1)) return;

      var s = dims.mapOffset(_utils.toScreen(p));

      var distance = 0;

      if (layout.parentNode && layout.parentLayout) {
        const parentDims = layout.parentLayout.drawing.dims;
        const utils = new Utils(parentDims.currentBB, parentDims.graph_width, parentDims.graph_height);
    
        let parentNodePoint = layout.parentLayout.nodePoints[layout.parentNode.id];
        parentNodePoint = parentDims.mapOffset(utils.toScreen(parentNodePoint.p));
    
        distance = s.distance(parentNodePoint);
    }

      ctx.save();
      //2 = nearest
      var selectionId = layout.getSelection(node);


      if (node.data.type != undefined && node.data.type == 'infonode') {
          if (node.data.label != '' && distance < 150) {
              _utils.drawText(dims, ctx, s.x, s.y + 20, node.data.label, node.data.type, selectionId);
              this.drawPersonMarker(ctx, s.x, s.y, 1, 4);
          }

      } else {

          this.drawPersonMarker(ctx, s.x, s.y, selectionId);


          if (node.data.RecordLink && (selectionId === 3 || selectionId === 4)) {
              this.labels = this.labels || [];
              this.labels.push({x: s.x, y: s.y, record: node.data.RecordLink, selected: true});
          }

      }

      ctx.restore();
  }

  // Paint cards after all nodes/edges so graph elements cannot cover the text.
  drawLabels(ctx) {
      (this.labels || []).sort((a, b) => Number(a.selected) - Number(b.selected))
          .forEach(label => this.drawPersonLabel(ctx, label));
  }

  drawPersonLabel(ctx, {x, y, record, selected}) {
      ctx.save();
      const accent = selected ? '#687585' : '#b3831c';
      const border = selected ? '#c9cdd5' : '#e6b526';
      const name = String(record.Name || 'Unknown name');
      const born = 'Born: ' + (Number(record.DOB) > 0 ? record.DOB : 'Unknown');
      const location = String(record.BirthLocation || 'Location unknown');
      const wrap = (text, maxWidth) => {
          const lines = [];
          let line = '';
          for (const word of text.split(/\s+/)) {
              if (line && ctx.measureText(line + ' ' + word).width > maxWidth) {
                  lines.push(line); line = word;
              } else line = line ? line + ' ' + word : word;
          }
          lines.push(line);
          return lines;
      };
      ctx.font = 'bold 18px Roboto, Arial, sans-serif';
      const nameLines = wrap(name, 260);
      const nameWidth = Math.max(...nameLines.map(line => ctx.measureText(line).width));
      ctx.font = '15px Roboto, Arial, sans-serif';
      const locationLines = wrap(location, 234);
      const width = Math.max(205, nameWidth + 28, ctx.measureText(born).width + 50,
          ...locationLines.map(line => ctx.measureText(line).width + 50));
      const height = 24 + nameLines.length * 22 + 24 + locationLines.length * 20;
      const cssWidth = ctx.canvas.width / (ctx.getTransform().a || 1);
      const cssHeight = ctx.canvas.height / (ctx.getTransform().d || 1);
      const leftSide = x + 30 + width > cssWidth - 8;
      const left = leftSide ? Math.max(8, x - width - 30) : x + 30;
      const top = Math.max(8, Math.min(y - 18, cssHeight - height - 8));
      const right = left + width;
      const bottom = top + height;
      const pointerY = Math.max(top + 16, Math.min(y, bottom - 16));
      const radius = 10;
      ctx.beginPath();
      ctx.moveTo(left + radius, top);
      ctx.lineTo(right - radius, top); ctx.quadraticCurveTo(right, top, right, top + radius);
      if (leftSide) {
          ctx.lineTo(right, pointerY - 9); ctx.lineTo(right + 18, pointerY);
          ctx.lineTo(right, pointerY + 9);
      }
      ctx.lineTo(right, bottom - radius); ctx.quadraticCurveTo(right, bottom, right - radius, bottom);
      ctx.lineTo(left + radius, bottom); ctx.quadraticCurveTo(left, bottom, left, bottom - radius);
      if (!leftSide) {
          ctx.lineTo(left, pointerY + 9); ctx.lineTo(left - 18, pointerY);
          ctx.lineTo(left, pointerY - 9);
      }
      ctx.lineTo(left, top + radius); ctx.quadraticCurveTo(left, top, left + radius, top);
      ctx.closePath();
      ctx.fillStyle = selected ? '#f8f9fb' : '#fcf7e7';
      ctx.strokeStyle = border; ctx.lineWidth = 1.25;
      ctx.shadowColor = 'rgba(30, 40, 55, 0.16)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = selected ? '#101923' : '#282824';
      ctx.font = 'bold 18px Roboto, Arial, sans-serif';
      nameLines.forEach((line, i) => ctx.fillText(line, left + 14, top + 12 + i * 22));
      let rowY = top + 16 + nameLines.length * 22;
      ctx.font = '15px Roboto, Arial, sans-serif';
      ctx.fillStyle = '#36404a';
      ctx.fillText(born, left + 42, rowY);
      this.drawLabelIcon(ctx, left + 17, rowY + 1, accent, false);
      rowY += 24;
      locationLines.forEach((line, i) => ctx.fillText(line, left + 42, rowY + i * 20));
      this.drawLabelIcon(ctx, left + 17, rowY, accent, true);
      ctx.restore();
  }

  drawLabelIcon(ctx, x, y, color, location) {
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.7;
      if (location) {
          ctx.beginPath(); ctx.moveTo(7, 18);
          ctx.bezierCurveTo(4, 14, 0, 10, 0, 7);
          ctx.arc(7, 7, 7, Math.PI, 0);
          ctx.bezierCurveTo(14, 10, 10, 14, 7, 18); ctx.fill();
          ctx.beginPath(); ctx.arc(7, 7, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff'; ctx.fill();
      } else {
          ctx.strokeRect(0, 3, 14, 13);
          ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(14, 7);
          ctx.moveTo(4, 0); ctx.lineTo(4, 5); ctx.moveTo(10, 0); ctx.lineTo(10, 5); ctx.stroke();
          for (let col = 0; col < 3; col++) for (let row = 0; row < 2; row++)
              ctx.fillRect(2 + col * 4, 9 + row * 4, 2, 2);
      }
      ctx.restore();
  }

}
