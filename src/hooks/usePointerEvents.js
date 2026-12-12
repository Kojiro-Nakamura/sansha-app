import { useCallback } from 'react';
import * as Constants from '../constants/defaults.js';
import * as Geometry from '../utils/geometry.js';

export function usePointerEvents({
  camera, setCamera,
  dragState, setDragState,
  nodes, setNodes,
  edges, setEdges,
  quads, setQuads,
  lines, setLines,
  texts, setTexts,
  faces,
  selectedIds, setSelectedIds,
  currentMode,
  svgRef,
  setShouldSaveHistory,
  executeDelete,
  tryCloseModals,
  setLengthModalInfo,
  setFaceModalInfo,
  setTextModalInfo,
  snapLine, setSnapLine,
  hoveredTarget, setHoveredTarget,
  abortCurrentOperation
}) {
  const handlePointerDown = useCallback((e) => {
    let tType = e.target.getAttribute('data-type'), tId = e.target.getAttribute('data-id');
    const isRotateHandle = e.target.classList.contains('rotate-handle'), isMoveHandle = e.target.classList.contains('move-handle');
    
    if (tryCloseModals(e, tType)) return;

    if (currentMode === 'select' && tType === 'trapezoid_height') tType = 'face';
    if (tType === 'edge_text') tType = 'edge';
    const pt = Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());

    if (e.button === 2 || e.button === 1 || (e.shiftKey && !tId && currentMode !== 'select')) { 
      e.preventDefault();
      if (e.button === 2 && currentMode === 'select' && selectedIds.size > 0 && !tId && !isMoveHandle) { setSelectedIds(new Set()); return; }
      if (e.button === 2 && (dragState.type?.startsWith('draw_line_') || dragState.type?.startsWith('draw_triangle') || dragState.type?.startsWith('draw_rect') || dragState.type?.startsWith('draw_trap'))) { abortCurrentOperation(); return; }
      if (e.button === 2 && tId && tType !== 'drawing-layer') {
        setDragState({ ...Constants.initialDragState, isDragging: true, type: 'wait_for_pan_or_right_click', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, targetType: tType, targetId: tId, initCamera: { ...camera } });
        return;
      }
      setDragState(prev => ({ ...prev, isDragging: true, type: 'pan', startX: e.clientX, startY: e.clientY, initCamera: { ...camera }, returnTo: (prev.type === 'draw_line_active' || prev.type === 'draw_line_continue_down') ? 'draw_line_active' : null })); 
      return; 
    }

    if (currentMode === 'select') {
      if (isRotateHandle) {
        const elementsToMove = Geometry.getActiveMovableElements(selectedIds, nodes, lines, texts, edges, faces);
        const bbox = Geometry.getSelectionBoundingBox(nodes, lines, texts, elementsToMove);
        if (bbox) setDragState({ ...Constants.initialDragState, isDragging: true, type: 'rotate_selection', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, centerX: bbox.cx, centerY: bbox.cy, initialNodes: nodes, initialLines: lines, initialTexts: texts, elementsToMove });
        return;
      }
      if (isMoveHandle) {
        const elementsToMove = Geometry.getActiveMovableElements(selectedIds, nodes, lines, texts, edges, faces);
        setDragState({ ...Constants.initialDragState, isDragging: true, type: 'move_selection', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, initialNodes: nodes, initialLines: lines, initialTexts: texts, elementsToMove });
        return;
      }
      if (tId && tType !== 'drawing-layer') {
        const newSelected = new Set(e.shiftKey ? selectedIds : []);
        if (e.shiftKey) { if (newSelected.has(tId)) newSelected.delete(tId); else newSelected.add(tId); } 
        else { if (!newSelected.has(tId)) { newSelected.clear(); newSelected.add(tId); } }
        setSelectedIds(newSelected);
        const elementsToMove = Geometry.getActiveMovableElements(newSelected, nodes, lines, texts, edges, faces);
        setDragState({ ...Constants.initialDragState, isDragging: true, type: 'move_selection', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, initialNodes: nodes, initialLines: lines, initialTexts: texts, elementsToMove });
        return;
      }
      if (!e.shiftKey) setSelectedIds(new Set());
      setDragState({ ...Constants.initialDragState, isDragging: true, type: 'box_select', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, currentX: pt.x, currentY: pt.y, initCamera: { ...camera } });
      return;
    }

    if (tId && tType !== 'drawing-layer' && !dragState.type?.startsWith('draw_line_')) setSelectedIds(new Set([tId]));

    if (currentMode === 'line' || currentMode === 'curve') {
      let snapPt = { x: pt.x, y: pt.y };
      if (tType === 'node') { const n = nodes.find(n => n.id === tId); if (n) snapPt = { x: n.x, y: n.y }; } 
      else if (tType === 'edge') { const edge = edges.find(ed => ed.id === tId); if (edge) snapPt = Geometry.getEdgeSnapPoint(pt, edge, nodes); }

      if (dragState.type === 'draw_line_active') {
        setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_line_continue_down', startX: e.clientX, startY: e.clientY, currentX: snapPt.x, currentY: snapPt.y, initCamera: { ...camera } }));
      } else {
        if (!tId) setSelectedIds(new Set());
        setDragState({ ...Constants.initialDragState, isDragging: true, type: 'draw_line_start_down', startX: e.clientX, startY: e.clientY, logicalStartX: snapPt.x, logicalStartY: snapPt.y, currentX: snapPt.x, currentY: snapPt.y, initCamera: { ...camera }, isCurveMode: currentMode === 'curve' });
      }
      return;
    }

    if (currentMode === 'text') {
      if (tType === 'text') {
        const textObj = texts.find(t => t.id === tId);
        if (textObj) {
          setTextModalInfo({ isOpen: true, textId: tId, initialText: textObj.text, x: e.clientX, y: e.clientY, logicalX: pt.x, logicalY: pt.y });
          return;
        }
      }
      if (!tId) setSelectedIds(new Set());
      setTextModalInfo({ isOpen: true, textId: null, initialText: '', x: e.clientX, y: e.clientY, logicalX: pt.x, logicalY: pt.y });
      return;
    }

    if (dragState.type === 'draw_triangle_step1') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_triangle_step1_end_down' }));
    if (dragState.type === 'draw_triangle_step2') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_triangle_step2_end_down' }));
    if (dragState.type === 'draw_rect_step1') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_rect_step1_end_down' }));
    if (dragState.type === 'draw_rect_step2') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_rect_step2_end_down' }));
    if (dragState.type === 'draw_trap_step1') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_trap_step1_end_down' }));
    if (dragState.type === 'draw_trap_step2') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_trap_step2_end_down' }));
    if (dragState.type === 'draw_trap_step3') return setDragState(prev => ({ ...prev, isDragging: true, type: 'draw_trap_step3_end_down' }));

    if (tType === 'node') {
      const trackingNodeIds = edges.filter(ed => ed.source === tId || ed.target === tId).map(ed => ed.source === tId ? ed.target : ed.source);
      setDragState({ ...Constants.initialDragState, isDragging: true, type: 'node_down', sourceNodeId: tId, startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, trackingNodeIds });
      return;
    } 

    if (e.target.getAttribute('data-type') === 'edge_text') {
      setLengthModalInfo({ isOpen: true, edgeId: tId, targetType: 'edge', initialValue: edges.find(ed => ed.id === tId)?.length?.toString() || '', x: e.clientX, y: e.clientY });
      return;
    }

    if (e.target.getAttribute('data-type') === 'trapezoid_height') {
      const quad = quads.find(q => q.id === tId);
      setLengthModalInfo({ isOpen: true, edgeId: tId, targetType: 'trapezoid_height', initialValue: quad?.height != null ? String(quad.height) : '', x: e.clientX, y: e.clientY });
      return;
    }

    setDragState({ ...Constants.initialDragState, isDragging: true, type: 'wait_for_pan_or_click', startX: e.clientX, startY: e.clientY, logicalStartX: pt.x, logicalStartY: pt.y, targetType: tType, targetId: tId, initCamera: { ...camera } });
  }, [tryCloseModals, camera, svgRef, currentMode, selectedIds, dragState, nodes, lines, texts, edges, quads, faces, abortCurrentOperation, setLengthModalInfo, setTextModalInfo, setDragState]);

  const handlePointerMove = useCallback((e) => {
    const rawPt = Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());

    if (dragState.isDragging) {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      if (dist > 5) {
        if (dragState.type === 'wait_for_pan_or_click' || dragState.type === 'draw_line_start_down' || dragState.type === 'wait_for_pan_or_right_click') {
          setDragState(prev => ({ ...prev, type: 'pan' }));
        } else if (dragState.type === 'draw_line_continue_down') {
          setDragState(prev => ({ ...prev, type: 'pan', returnTo: 'draw_line_active' }));
        } else if (dragState.type === 'node_down') {
          setDragState(prev => ({ ...prev, type: 'move_node' }));
          setNodes(prev => prev.map(n => n.id === dragState.sourceNodeId ? { ...n, x: rawPt.x, y: rawPt.y } : n));
        }
      }
    }

    if (dragState.type === 'pan') { setCamera({ ...camera, x: dragState.initCamera.x + (e.clientX - dragState.startX), y: dragState.initCamera.y + (e.clientY - dragState.startY) }); return; }
    if (dragState.type === 'box_select') { setDragState(prev => ({ ...prev, currentX: rawPt.x, currentY: rawPt.y })); return; }

    if (dragState.type === 'move_selection') {
      const dx = rawPt.x - dragState.logicalStartX, dy = rawPt.y - dragState.logicalStartY;
      const { nodeIds, lineIds, textIds } = dragState.elementsToMove;
      setNodes(dragState.initialNodes.map(n => nodeIds.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n));
      setLines(dragState.initialLines.map(l => lineIds.has(l.id) ? { ...l, points: l.points.map(p => ({ x: p.x + dx, y: p.y + dy })) } : l));
      setTexts(dragState.initialTexts.map(t => textIds.has(t.id) ? { ...t, x: t.x + dx, y: t.y + dy } : t));
      return;
    }

    if (dragState.type === 'rotate_selection') {
      const { centerX, centerY, elementsToMove } = dragState;
      const initialAngle = Math.atan2(dragState.logicalStartY - centerY, dragState.logicalStartX - centerX);
      const currentAngle = Math.atan2(rawPt.y - centerY, rawPt.x - centerX);
      let dAngle = currentAngle - initialAngle;
      if (e.shiftKey) dAngle = Math.round((dAngle * 180 / Math.PI) / 15) * 15 * Math.PI / 180;
      const cos = Math.cos(dAngle), sin = Math.sin(dAngle);
      const rotatePt = (p) => ({ x: centerX + (p.x - centerX) * cos - (p.y - centerY) * sin, y: centerY + (p.x - centerX) * sin + (p.y - centerY) * cos });

      setNodes(dragState.initialNodes.map(n => elementsToMove.nodeIds.has(n.id) ? { ...n, ...rotatePt(n) } : n));
      setLines(dragState.initialLines.map(l => elementsToMove.lineIds.has(l.id) ? { ...l, points: l.points.map(rotatePt) } : l));
      setTexts(dragState.initialTexts.map(t => elementsToMove.textIds.has(t.id) ? { ...t, ...rotatePt(t), rotation: (t.rotation || 0) + (dAngle * 180 / Math.PI) } : t));
      return;
    }

    if (dragState.type?.startsWith('draw_triangle') || dragState.type?.startsWith('draw_rect') || dragState.type?.startsWith('draw_trap') || dragState.type?.startsWith('draw_line_') || dragState.type === 'move_node' || !dragState.type) {
      let pt = { ...rawPt }, currentSnapLine = null, currentHoveredTarget = { id: null, type: null };
      
      const excludeIds = [
        dragState.type === 'move_node' ? dragState.sourceNodeId : null,
        dragState.type?.startsWith('draw_triangle_step1') ? dragState.sourceNodeId : null, 
        dragState.type?.startsWith('draw_triangle_step2') ? dragState.triangleNode1 : null, 
        dragState.type?.startsWith('draw_triangle_step2') ? dragState.triangleNode2 : null,
        ...(dragState.draftPoints || []).map(dp => dp.existingNodeId)
      ].filter(Boolean);

      if (dragState.type === 'draw_trap_step3' && dragState.draftPoints?.length >= 3) {
        const [p1, p2, p3] = dragState.draftPoints;
        const bdx = p2.x - p1.x, bdy = p2.y - p1.y, bLen = Math.hypot(bdx, bdy);
        if (bLen > 1e-6) {
          const ux = bdx / bLen, uy = bdy / bLen;
          const nx = -uy, ny = ux;
          const tRaw = (rawPt.x - p3.x) * ux + (rawPt.y - p3.y) * uy;
          let bestT = tRaw;
          let bestDiff = 12 / camera.zoom;

          nodes.forEach(n => {
            if (excludeIds.includes(n.id)) return;
            const tNode = (n.x - p3.x) * ux + (n.y - p3.y) * uy;
            const perpDist = Math.abs((n.x - p3.x) * nx + (n.y - p3.y) * ny);
            const dt = Math.abs(tNode - tRaw);
            if (perpDist < 12 / camera.zoom && dt < bestDiff) {
              bestDiff = dt;
              bestT = tNode;
              currentHoveredTarget = { id: n.id, type: 'node' };
              currentSnapLine = { x1: n.x - nx * 9999, y1: n.y - ny * 9999, x2: n.x + nx * 9999, y2: n.y + ny * 9999 };
            }
          });

          const tP1 = (p1.x - p3.x) * ux + (p1.y - p3.y) * uy;
          if (Math.abs(tP1 - tRaw) < bestDiff) {
            bestDiff = Math.abs(tP1 - tRaw);
            bestT = tP1;
            currentHoveredTarget = { id: null, type: null };
            currentSnapLine = { x1: p1.x - nx * 9999, y1: p1.y - ny * 9999, x2: p1.x + nx * 9999, y2: p1.y + ny * 9999 };
          }

          const tP2 = (p2.x - p3.x) * ux + (p2.y - p3.y) * uy;
          if (Math.abs(tP2 - tRaw) < bestDiff) {
            bestDiff = Math.abs(tP2 - tRaw);
            bestT = tP2;
            currentHoveredTarget = { id: null, type: null };
            currentSnapLine = { x1: p2.x - nx * 9999, y1: p2.y - ny * 9999, x2: p2.x + nx * 9999, y2: p2.y + ny * 9999 };
          }

          const tIso = tP1 + tP2;
          if (Math.abs(tIso) > 2 && Math.abs(tIso - tRaw) < bestDiff) {
            bestT = tIso;
            currentHoveredTarget = { id: null, type: null };
            const tMid = (tP1 + tP2) / 2;
            const midX = p3.x + ux * tMid, midY = p3.y + uy * tMid;
            currentSnapLine = { x1: midX - nx * 9999, y1: midY - ny * 9999, x2: midX + nx * 9999, y2: midY + ny * 9999 };
          }

          pt = { x: p3.x + ux * bestT, y: p3.y + uy * bestT };
        }
      } else {
        let minDist = 20 / camera.zoom;
        nodes.forEach(n => {
          if (excludeIds.includes(n.id)) return;
          const d = Math.hypot(rawPt.x - n.x, rawPt.y - n.y);
          if (d < minDist) { minDist = d; pt = { x: n.x, y: n.y }; currentHoveredTarget = { id: n.id, type: 'node' }; }
        });
        
        if (!currentHoveredTarget.id && !dragState.type?.startsWith('draw_rect_step2')) {
          edges.forEach(edge => {
            if (dragState.type === 'move_node' && (edge.source === dragState.sourceNodeId || edge.target === dragState.sourceNodeId)) return;
            const n1 = nodes.find(n => n.id === edge.source), n2 = nodes.find(n => n.id === edge.target);
            if (!n1 || !n2) return;
            const dx = n2.x - n1.x, dy = n2.y - n1.y, lenSq = dx * dx + dy * dy;
            if (lenSq === 0) return;
            const t = ((rawPt.x - n1.x) * dx + (rawPt.y - n1.y) * dy) / lenSq;
            if (t >= 0 && t <= 1) {
              const projX = n1.x + t * dx, projY = n1.y + t * dy;
              const d = Math.hypot(rawPt.x - projX, rawPt.y - projY);
              if (d < minDist) { minDist = d; pt = { x: projX, y: projY }; currentHoveredTarget = { id: edge.id, type: 'edge' }; }
            }
          });
        }

        if (!currentHoveredTarget.id && (dragState.type === 'draw_rect_step1' || dragState.type === 'draw_trap_step1') && dragState.draftPoints?.length >= 1) {
          const p1 = dragState.draftPoints[0];
          const snapThresh = 12 / camera.zoom;
          const dx = rawPt.x - p1.x, dy = rawPt.y - p1.y;
          if (e.shiftKey) {
            if (Math.abs(dx) >= Math.abs(dy)) {
              pt = { x: rawPt.x, y: p1.y };
              currentSnapLine = { x1: p1.x - 9999, y1: p1.y, x2: p1.x + 9999, y2: p1.y };
            } else {
              pt = { x: p1.x, y: rawPt.y };
              currentSnapLine = { x1: p1.x, y1: p1.y - 9999, x2: p1.x, y2: p1.y + 9999 };
            }
          } else if (Math.abs(dy) < snapThresh) {
            pt = { x: rawPt.x, y: p1.y };
            currentSnapLine = { x1: p1.x - 9999, y1: p1.y, x2: p1.x + 9999, y2: p1.y };
          } else if (Math.abs(dx) < snapThresh) {
            pt = { x: p1.x, y: rawPt.y };
            currentSnapLine = { x1: p1.x, y1: p1.y - 9999, x2: p1.x, y2: p1.y + 9999 };
          }
        }

        if (dragState.type === 'draw_rect_step2' && currentHoveredTarget.type === 'node' && dragState.draftPoints?.length >= 2) {
          const [p1, p2] = dragState.draftPoints;
          const bdx = p2.x - p1.x, bdy = p2.y - p1.y, bLen = Math.hypot(bdx, bdy);
          if (bLen > 1e-6) {
            const ux = bdx / bLen, uy = bdy / bLen;
            currentSnapLine = { x1: pt.x - ux * 9999, y1: pt.y - uy * 9999, x2: pt.x + ux * 9999, y2: pt.y + uy * 9999 };
          }
        }

        if (!currentHoveredTarget.id && dragState.type === 'draw_trap_step2' && dragState.draftPoints?.length >= 2) {
          const [p1, p2] = dragState.draftPoints;
          const bdx = p2.x - p1.x, bdy = p2.y - p1.y, bLen = Math.hypot(bdx, bdy);
          if (bLen > 1e-6) {
            const ux = bdx / bLen, uy = bdy / bLen;
            const nx = -uy, ny = ux;
            const snapThresh = 12 / camera.zoom;
            const t1 = (rawPt.x - p1.x) * ux + (rawPt.y - p1.y) * uy;
            const t2 = (rawPt.x - p2.x) * ux + (rawPt.y - p2.y) * uy;
            if (Math.abs(t1) < snapThresh) {
              pt = { x: rawPt.x - t1 * ux, y: rawPt.y - t1 * uy };
              currentSnapLine = { x1: p1.x - nx * 9999, y1: p1.y - ny * 9999, x2: p1.x + nx * 9999, y2: p1.y + ny * 9999 };
            } else if (Math.abs(t2) < snapThresh) {
              pt = { x: rawPt.x - t2 * ux, y: rawPt.y - t2 * uy };
              currentSnapLine = { x1: p2.x - nx * 9999, y1: p2.y - ny * 9999, x2: p2.x + nx * 9999, y2: p2.y + ny * 9999 };
            }
          }
        }
      }

      let tType = e.target.getAttribute('data-type'), tId = e.target.getAttribute('data-id');
      let finalHoveredTarget = { id: null, type: null };
      if (tType === 'node' || tType === 'edge_text' || tType === 'trapezoid_height' || tType === 'text' || tType === 'face_label') finalHoveredTarget = { id: tId, type: tType };
      else if (currentHoveredTarget.type === 'node') finalHoveredTarget = currentHoveredTarget;
      else if (tType === 'line') finalHoveredTarget = { id: tId, type: tType };
      else if (currentHoveredTarget.type === 'edge') finalHoveredTarget = currentHoveredTarget;
      else if (tType === 'face') finalHoveredTarget = { id: tId, type: tType };

      setHoveredTarget(finalHoveredTarget);

      if (!currentHoveredTarget.id && !currentSnapLine && dragState.trackingNodeIds?.length > 0 && dragState.type?.startsWith('draw_triangle')) {
        let minDistLine = 15 / camera.zoom;
        const sourceNode = nodes.find(n => n.id === (dragState.type.startsWith('draw_triangle_step1') ? dragState.sourceNodeId : dragState.triangleNode2));
        if (sourceNode) {
          dragState.trackingNodeIds.forEach(nodeId => {
            const n = nodes.find(nd => nd.id === nodeId);
            if (!n) return;
            const dx = n.x - sourceNode.x, dy = n.y - sourceNode.y, len = Math.hypot(dx, dy);
            if (len === 0) return;
            const ux = dx / len, uy = dy / len, wx = rawPt.x - sourceNode.x, wy = rawPt.y - sourceNode.y, dot = wx * ux + wy * uy, projX = sourceNode.x + dot * ux, projY = sourceNode.y + dot * uy, d = Math.hypot(rawPt.x - projX, rawPt.y - projY);
            if (d < minDistLine) {
              minDistLine = d; pt = { x: projX, y: projY };
              currentSnapLine = { x1: sourceNode.x - ux * 9999, y1: sourceNode.y - uy * 9999, x2: sourceNode.x + ux * 9999, y2: sourceNode.y + uy * 9999 };
            }
          });
        }
      }
      setSnapLine(currentSnapLine); 
      setDragState(prev => ({ ...prev, currentX: pt.x, currentY: pt.y }));

      if (dragState.type === 'move_node') setNodes(prev => prev.map(n => n.id === dragState.sourceNodeId ? { ...n, x: pt.x, y: pt.y } : n));
    }
  }, [camera, svgRef, dragState, nodes, edges, setCamera, setDragState, setNodes, setLines, setTexts, setHoveredTarget, setSnapLine]);

  const handlePointerUp = useCallback((e) => {
    if (dragState.type === 'move_selection' || dragState.type === 'rotate_selection') { setShouldSaveHistory(true); setDragState(Constants.initialDragState); return; }

    if (dragState.type === 'wait_for_pan_or_right_click') {
      const { targetType, targetId } = dragState;
      if (['edge', 'edge_text', 'node', 'face', 'face_label', 'trapezoid_height', 'line', 'text'].includes(targetType)) executeDelete(new Set([targetId]));
      setDragState(Constants.initialDragState); setSnapLine(null); setHoveredTarget({ id: null, type: null }); return;
    }

    if (dragState.type === 'box_select') {
      const minX = Math.min(dragState.logicalStartX, dragState.currentX), maxX = Math.max(dragState.logicalStartX, dragState.currentX);
      const minY = Math.min(dragState.logicalStartY, dragState.currentY), maxY = Math.max(dragState.logicalStartY, dragState.currentY);

      const newSelected = new Set(e.shiftKey ? selectedIds : []);
      nodes.forEach(n => { if (n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY) newSelected.add(n.id); });
      lines.forEach(l => {
        const lMinX = Math.min(...l.points.map(p=>p.x)), lMaxX = Math.max(...l.points.map(p=>p.x)), lMinY = Math.min(...l.points.map(p=>p.y)), lMaxY = Math.max(...l.points.map(p=>p.y));
        const cx = (lMinX + lMaxX) / 2, cy = (lMinY + lMaxY) / 2;
        if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) newSelected.add(l.id);
      });
      texts.forEach(t => { if (t.x >= minX && t.x <= maxX && t.y >= minY && t.y <= maxY) newSelected.add(t.id); });

      setSelectedIds(newSelected); setDragState(Constants.initialDragState); return;
    }

    const commitQuad = (shapeType, cornerPts) => {
      const snapThresh = 12 / camera.zoom;
      const newNodesToAdd = [];
      const usedNodeIds = new Set();
      const resolvedNodeIds = cornerPts.map(pt => {
        if (pt.existingNodeId && !usedNodeIds.has(pt.existingNodeId)) {
          usedNodeIds.add(pt.existingNodeId);
          return pt.existingNodeId;
        }
        let found = null;
        let bestD = snapThresh;
        nodes.forEach(n => {
          if (usedNodeIds.has(n.id)) return;
          const d = Math.hypot(n.x - pt.x, n.y - pt.y);
          if (d < bestD) { bestD = d; found = n; }
        });
        if (found) {
          usedNodeIds.add(found.id);
          return found.id;
        }
        const newNode = { id: Constants.generateId(), x: pt.x, y: pt.y };
        newNodesToAdd.push(newNode);
        usedNodeIds.add(newNode.id);
        return newNode.id;
      });

      if (new Set(resolvedNodeIds).size !== 4) return false;

      const [id0, id1, id2, id3] = resolvedNodeIds;
      const perimPairs = [[id0, id1], [id1, id2], [id2, id3], [id3, id0]];
      const newEdgesToAdd = [];
      const perimEdges = perimPairs.map(([a, b]) => {
        const existing = edges.find(ed => (ed.source === a && ed.target === b) || (ed.source === b && ed.target === a));
        if (existing) return existing;
        const created = { id: Constants.generateId(), source: a, target: b, length: null };
        newEdgesToAdd.push(created);
        return created;
      });

      if (shapeType === 'rectangle') {
        const syncPair = (ea, eb) => {
          if (ea.length !== null && eb.length === null && newEdgesToAdd.includes(eb)) eb.length = ea.length;
          else if (eb.length !== null && ea.length === null && newEdgesToAdd.includes(ea)) ea.length = eb.length;
        };
        syncPair(perimEdges[0], perimEdges[2]);
        syncPair(perimEdges[1], perimEdges[3]);
      }

      if (newNodesToAdd.length > 0) setNodes(prev => [...prev, ...newNodesToAdd]);
      if (newEdgesToAdd.length > 0) setEdges(prev => [...prev, ...newEdgesToAdd]);

      const newQuad = shapeType === 'trapezoid'
        ? { id: `quad-${Constants.generateId()}`, shapeType: 'trapezoid', nodeIds: resolvedNodeIds, height: null }
        : { id: `quad-${Constants.generateId()}`, shapeType: 'rectangle', nodeIds: resolvedNodeIds };
      setQuads(prev => [...prev, newQuad]);
      setShouldSaveHistory(true);
      setDragState(Constants.initialDragState);
      setSnapLine(null);
      setHoveredTarget({ id: null, type: null });
      return true;
    };

    if (dragState.type === 'draw_rect_step1_end_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const p1 = dragState.draftPoints[0];
      if (Math.hypot(pt.x - p1.x, pt.y - p1.y) < 2) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_rect_step1' }));
        return;
      }
      const existingNodeId = hoveredTarget.type === 'node' ? hoveredTarget.id : null;
      const p2 = existingNodeId ? (() => { const n = nodes.find(nd => nd.id === existingNodeId); return n ? { x: n.x, y: n.y, existingNodeId } : { x: pt.x, y: pt.y, existingNodeId: null }; })() : { x: pt.x, y: pt.y, existingNodeId: null };
      setDragState(p => ({ ...p, isDragging: false, type: 'draw_rect_step2', draftPoints: [p1, p2], currentX: p2.x, currentY: p2.y }));
      setSnapLine(null); setHoveredTarget({ id: null, type: null });
      return;
    }

    if (dragState.type === 'draw_rect_step2_end_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const [p1, p2] = dragState.draftPoints;
      const rect = Geometry.computeRectanglePoints(p1, p2, pt);
      if (!rect || rect.absH < 2) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_rect_step2' }));
        return;
      }
      if (!commitQuad('rectangle', [p1, p2, rect.p3, rect.p4])) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_rect_step2' }));
      }
      return;
    }

    if (dragState.type === 'draw_trap_step1_end_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const p1 = dragState.draftPoints[0];
      if (Math.hypot(pt.x - p1.x, pt.y - p1.y) < 2) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step1' }));
        return;
      }
      const existingNodeId = hoveredTarget.type === 'node' ? hoveredTarget.id : null;
      const p2 = existingNodeId ? (() => { const n = nodes.find(nd => nd.id === existingNodeId); return n ? { x: n.x, y: n.y, existingNodeId } : { x: pt.x, y: pt.y, existingNodeId: null }; })() : { x: pt.x, y: pt.y, existingNodeId: null };
      setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step2', draftPoints: [p1, p2], currentX: p2.x, currentY: p2.y }));
      setSnapLine(null); setHoveredTarget({ id: null, type: null });
      return;
    }

    if (dragState.type === 'draw_trap_step2_end_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const [p1, p2] = dragState.draftPoints;
      const bdx = p2.x - p1.x, bdy = p2.y - p1.y, bLen = Math.hypot(bdx, bdy);
      const perpDist = bLen > 1e-6 ? Math.abs((pt.x - p1.x) * (-bdy / bLen) + (pt.y - p1.y) * (bdx / bLen)) : 0;
      if (perpDist < 2) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step2' }));
        return;
      }
      const existingNodeId = hoveredTarget.type === 'node' ? hoveredTarget.id : null;
      const p3 = existingNodeId ? (() => { const n = nodes.find(nd => nd.id === existingNodeId); return n ? { x: n.x, y: n.y, existingNodeId } : { x: pt.x, y: pt.y, existingNodeId: null }; })() : { x: pt.x, y: pt.y, existingNodeId: null };
      setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step3', draftPoints: [p1, p2, p3], currentX: p3.x, currentY: p3.y }));
      setSnapLine(null); setHoveredTarget({ id: null, type: null });
      return;
    }

    if (dragState.type === 'draw_trap_step3_end_down') {
      const [p1, p2, p3] = dragState.draftPoints;
      const bdx = p2.x - p1.x, bdy = p2.y - p1.y, bLen = Math.hypot(bdx, bdy);
      if (bLen < 1e-6) { setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step3' })); return; }
      const ux = bdx / bLen, uy = bdy / bLen;
      const tCur = (dragState.currentX - p3.x) * ux + (dragState.currentY - p3.y) * uy;
      const p4 = { x: p3.x + ux * tCur, y: p3.y + uy * tCur, existingNodeId: null };
      if (Math.hypot(p4.x - p3.x, p4.y - p3.y) < 2) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step3' }));
        return;
      }
      const ordered = Geometry.normalizeTrapezoidOrder(p1, p2, p3, p4);
      if (!commitQuad('trapezoid', ordered)) {
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_trap_step3' }));
      }
      return;
    }

    if (dragState.type === 'draw_triangle_step1_end_down' || dragState.type === 'draw_triangle_step2_end_down') {
      const isStep1 = dragState.type === 'draw_triangle_step1_end_down';
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const tId = hoveredTarget.id || e.target.getAttribute('data-id'), tType = hoveredTarget.type || e.target.getAttribute('data-type');
      
      let finalTargetId = null, isNode2New = false;
      const invalidIds = isStep1 ? [dragState.sourceNodeId] : [dragState.triangleNode1, dragState.triangleNode2];

      if (tType === 'node' && !invalidIds.includes(tId)) { finalTargetId = tId; }
      else if (tType === 'edge') {
        const edge = edges.find(ed => ed.id === tId), snapPt = Geometry.getEdgeSnapPoint(pt, edge, nodes), newNode = { id: Constants.generateId(), x: snapPt.x, y: snapPt.y };
        setNodes(prev => [...prev, newNode]); finalTargetId = newNode.id; isNode2New = true;
      } else {
        if (tType === 'node' && invalidIds.includes(tId)) { setDragState(p => ({ ...p, isDragging: false, type: isStep1 ? 'draw_triangle_step1' : 'draw_triangle_step2' })); setHoveredTarget({ id: null, type: null }); return; }
        const newNode = { id: Constants.generateId(), x: pt.x, y: pt.y }; setNodes(prev => [...prev, newNode]); finalTargetId = newNode.id; isNode2New = true;
      }

      let newEdge1Id = null;
      if (isStep1) {
        const exists = edges.find(ed => (ed.source === dragState.sourceNodeId && ed.target === finalTargetId) || (ed.target === dragState.sourceNodeId && ed.source === finalTargetId));
        if (!exists) { const newEdge = { id: Constants.generateId(), source: dragState.sourceNodeId, target: finalTargetId, length: null }; setEdges(prev => [...prev, newEdge]); newEdge1Id = newEdge.id; }
        else newEdge1Id = exists.id;

        if (edges.some(e1 => { const w = e1.source === dragState.sourceNodeId ? e1.target : (e1.target === dragState.sourceNodeId ? e1.source : null); return w && w !== finalTargetId && edges.some(e2 => (e2.source === w && e2.target === finalTargetId) || (e2.target === w && e2.source === finalTargetId)); })) {
          setShouldSaveHistory(true); setDragState(Constants.initialDragState); setSnapLine(null); setHoveredTarget({ id: null, type: null }); return;
        }

        const newTracking = [...dragState.trackingNodeIds];
        edges.forEach(ed => { if (ed.source === finalTargetId && !newTracking.includes(ed.target)) newTracking.push(ed.target); if (ed.target === finalTargetId && !newTracking.includes(ed.source)) newTracking.push(ed.source); });
        if (!newTracking.includes(dragState.sourceNodeId)) newTracking.push(dragState.sourceNodeId);
        
        setDragState(p => ({ ...p, isDragging: false, type: 'draw_triangle_step2', triangleNode1: p.sourceNodeId, triangleNode2: finalTargetId, isNode2New, edge1Id: newEdge1Id, currentX: pt.x, currentY: pt.y, trackingNodeIds: newTracking }));
      } else {
        const newEdges = [];
        if (!edges.some(ed => (ed.source === dragState.triangleNode2 && ed.target === finalTargetId) || (ed.target === dragState.triangleNode2 && ed.source === finalTargetId))) newEdges.push({ id: Constants.generateId(), source: dragState.triangleNode2, target: finalTargetId, length: null });
        if (!edges.some(ed => (ed.source === finalTargetId && ed.target === dragState.triangleNode1) || (ed.target === finalTargetId && ed.source === dragState.triangleNode1))) newEdges.push({ id: Constants.generateId(), source: finalTargetId, target: dragState.triangleNode1, length: null });
        if (newEdges.length > 0) setEdges(prev => [...prev, ...newEdges]);
        setShouldSaveHistory(true); setDragState(Constants.initialDragState);
      }
      setSnapLine(null); setHoveredTarget({ id: null, type: null });

    } else if (dragState.type === 'draw_line_start_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      setDragState(prev => ({ ...Constants.initialDragState, type: 'draw_line_active', activeLinePoints: [{ x: pt.x, y: pt.y }], currentX: pt.x, currentY: pt.y, isCurveMode: prev.isCurveMode }));
    } else if (dragState.type === 'draw_line_continue_down') {
      const pt = (snapLine || hoveredTarget.id) ? { x: dragState.currentX, y: dragState.currentY } : Geometry.getLogicalPoint(e.clientX, e.clientY, camera, svgRef.current?.getBoundingClientRect());
      const lastPt = dragState.activeLinePoints[dragState.activeLinePoints.length - 1];
      if (Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y) > 0.1) setDragState(prev => ({ ...prev, type: 'draw_line_active', activeLinePoints: [...prev.activeLinePoints, { x: pt.x, y: pt.y }], currentX: pt.x, currentY: pt.y }));
      else setDragState(prev => ({ ...prev, type: 'draw_line_active', currentX: pt.x, currentY: pt.y }));
    } else if (dragState.type === 'wait_for_pan_or_click') {
      const { targetType, targetId, logicalStartX, logicalStartY, startX, startY } = dragState, pt = { x: logicalStartX, y: logicalStartY };

      if (targetType === 'face' || targetType === 'face_label') {
        setSelectedIds(new Set([targetId])); setDragState(Constants.initialDragState); setFaceModalInfo({ isOpen: true, faceId: targetId, x: startX, y: startY });
      } else if (currentMode === 'rectangle' || currentMode === 'trapezoid') {
        setSelectedIds(new Set());
        let startPt = { x: pt.x, y: pt.y, existingNodeId: null };
        if (targetType === 'edge') {
          const edge = edges.find(ed => ed.id === targetId);
          const snapPt = Geometry.getEdgeSnapPoint(pt, edge, nodes);
          startPt = { x: snapPt.x, y: snapPt.y, existingNodeId: null };
        }
        setDragState({ ...Constants.initialDragState, type: currentMode === 'rectangle' ? 'draw_rect_step1' : 'draw_trap_step1', draftPoints: [startPt], currentX: startPt.x, currentY: startPt.y });
      } else if (targetType === 'edge') {
        setSelectedIds(new Set());
        const edge = edges.find(ed => ed.id === targetId), snapPt = Geometry.getEdgeSnapPoint(pt, edge, nodes), newNode = { id: Constants.generateId(), x: snapPt.x, y: snapPt.y };
        setNodes(prev => [...prev, newNode]);
        setDragState({ ...Constants.initialDragState, type: 'draw_triangle_step1', sourceNodeId: newNode.id, startX: snapPt.x, startY: snapPt.y, currentX: snapPt.x, currentY: snapPt.y, isNewNode: true, trackingNodeIds: edge ? [edge.source, edge.target] : [] });
        setSelectedIds(new Set([newNode.id]));
      } else {
        setSelectedIds(new Set());
        const newNode = { id: Constants.generateId(), x: pt.x, y: pt.y }; setNodes(prev => [...prev, newNode]);
        setDragState({ ...Constants.initialDragState, type: 'draw_triangle_step1', sourceNodeId: newNode.id, startX: pt.x, startY: pt.y, currentX: pt.x, currentY: pt.y, isNewNode: true });
        setSelectedIds(new Set([newNode.id]));
      }
    } else if (dragState.type === 'node_down') {
      if (currentMode === 'rectangle' || currentMode === 'trapezoid') {
        const n = nodes.find(nd => nd.id === dragState.sourceNodeId);
        const startPt = n ? { x: n.x, y: n.y, existingNodeId: n.id } : { x: dragState.logicalStartX, y: dragState.logicalStartY, existingNodeId: null };
        setDragState({ ...Constants.initialDragState, type: currentMode === 'rectangle' ? 'draw_rect_step1' : 'draw_trap_step1', draftPoints: [startPt], currentX: startPt.x, currentY: startPt.y });
        setHoveredTarget({ id: null, type: null });
      } else {
        setDragState({ ...Constants.initialDragState, type: 'draw_triangle_step1', sourceNodeId: dragState.sourceNodeId, startX: dragState.logicalStartX, startY: dragState.logicalStartY, currentX: dragState.logicalStartX, currentY: dragState.logicalStartY, trackingNodeIds: dragState.trackingNodeIds });
        setHoveredTarget({ id: null, type: null });
      }
    } else if (dragState.type === 'pan') {
      if (dragState.returnTo === 'draw_line_active') setDragState(prev => ({ ...prev, isDragging: false, type: 'draw_line_active' }));
      else { setDragState(Constants.initialDragState); setSnapLine(null); setHoveredTarget({ id: null, type: null }); }
    } else if (dragState.type === 'move_node') {
      setShouldSaveHistory(true); setDragState(Constants.initialDragState); setSnapLine(null); setHoveredTarget({ id: null, type: null });
    }
  }, [dragState, selectedIds, nodes, lines, texts, edges, currentMode, camera, svgRef, snapLine, hoveredTarget, setFaceModalInfo, executeDelete, setShouldSaveHistory, setDragState, setSnapLine, setHoveredTarget, setSelectedIds, setNodes, setEdges, setQuads]);

  const getHintText = useCallback(() => {
    if (currentMode === 'select') {
      if (dragState.type === 'box_select') return "ドラッグで矩形選択しています...";
      if (dragState.type === 'move_selection') return "選択した要素をまとめて移動中...";
      if (dragState.type === 'rotate_selection') return "選択した要素を回転中...";
      return "左ドラッグで矩形選択 / 要素をクリックで選択 (Shiftで追加) / 選択後ドラッグで移動・回転";
    }
    if (dragState.type?.startsWith('draw_triangle')) return "次のポイントをクリックして三角形を作図 (右クリックでキャンセル)";
    if (dragState.type?.startsWith('draw_rect_step1')) return "長方形の1辺目の終点をクリック (Shiftで水平・垂直 / 右クリックでキャンセル)";
    if (dragState.type?.startsWith('draw_rect_step2')) return "長方形の奥行き・高さをクリックして確定 (右クリックでキャンセル)";
    if (dragState.type?.startsWith('draw_trap_step1')) return "台形の1つ目の平行辺の終点をクリック (Shiftで水平・垂直 / 右クリックでキャンセル)";
    if (dragState.type?.startsWith('draw_trap_step2')) return "対辺（平行な辺）の始点をクリック (右クリックでキャンセル)";
    if (dragState.type?.startsWith('draw_trap_step3')) return "平行な対辺上の終点をクリックして台形を確定 (右クリックでキャンセル)";
    if (dragState.type === 'move_node') return "要素を移動中...";
    if (dragState.type?.startsWith('draw_line_')) return "次のポイントをクリックして線を引く (右クリックで確定して終了)";
    if (dragState.type === 'pan' || dragState.type === 'wait_for_pan_or_click') return "キャンバスを移動中...";
    if (currentMode === 'rectangle') return "長方形の1辺目の始点をクリック (既存頂点・辺にもスナップ / 右ドラッグで視点移動)";
    if (currentMode === 'trapezoid') return "台形の上底（または下底）の始点をクリック (既存頂点・辺にもスナップ / 右ドラッグで視点移動)";
    if (currentMode === 'line') return "左クリックで直線の始点を決定 / 要素クリックで選択";
    if (currentMode === 'curve') return "左クリックで曲線の始点を決定 / 要素クリックで選択";
    if (currentMode === 'text') return "クリックした場所にテキストを追加 / 要素クリックで編集";
    if (hoveredTarget.type === 'trapezoid_height') return "高さ：左クリックで台形の高さを入力 / 右クリックで削除";
    if (hoveredTarget.type === 'face') return "面：左クリックで種類を選択 / 右クリックで削除";
    if (hoveredTarget.type === 'edge') return "辺：左クリックでポイント追加・作図開始 / 右クリックで削除";
    if (hoveredTarget.type === 'node') return "頂点：ドラッグで移動 / 左クリックで作図開始 / 右クリックで削除";
    return "何もない場所を左クリックで新しいポイントを追加 / 右ドラッグで視点移動";
  }, [currentMode, dragState.type, hoveredTarget.type]);

  return {
    handlePointerDown, handlePointerMove, handlePointerUp,
    getHintText
  };
}
