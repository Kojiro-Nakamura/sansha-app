import React from 'react';
import { getEdgeSnapPoint, getSvgPathFromPoints, computeRectanglePoints, normalizeTrapezoidOrder, getTrapezoidHeightGeometry } from '../../utils/geometry.js';

export const GuidesLayer = React.memo(({ dragState, snapLine, hoveredTarget, nodes, edges, camera }) => {
  const invZoom = 1 / camera.zoom;
  let drawEndX = dragState.currentX, drawEndY = dragState.currentY;
  if (dragState.type?.startsWith('draw_triangle') || dragState.type?.startsWith('draw_line_') || dragState.type?.startsWith('draw_rect_step1') || dragState.type?.startsWith('draw_trap_step1') || dragState.type?.startsWith('draw_trap_step2')) {
    if (hoveredTarget.type === 'node' && hoveredTarget.id !== dragState.sourceNodeId && hoveredTarget.id !== dragState.triangleNode1 && hoveredTarget.id !== dragState.triangleNode2) { const n = nodes.find(n => n.id === hoveredTarget.id); if (n) { drawEndX = n.x; drawEndY = n.y; } }
    else if (hoveredTarget.type === 'edge') { const edge = edges.find(ed => ed.id === hoveredTarget.id); if (edge) { const snapPt = getEdgeSnapPoint({x: dragState.currentX, y: dragState.currentY}, edge, nodes); drawEndX = snapPt.x; drawEndY = snapPt.y; } }
  }

  const draft = dragState.draftPoints || [];
  let rectPreview = null;
  if ((dragState.type === 'draw_rect_step2' || dragState.type === 'draw_rect_step2_end_down') && draft.length >= 2) {
    rectPreview = computeRectanglePoints(draft[0], draft[1], { x: drawEndX, y: drawEndY });
  }

  let trapStep2Line = null;
  if ((dragState.type === 'draw_trap_step2' || dragState.type === 'draw_trap_step2_end_down') && draft.length >= 2) {
    const [p1, p2] = draft;
    const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      const ux = dx / len, uy = dy / len;
      trapStep2Line = { x1: drawEndX - ux * 9999, y1: drawEndY - uy * 9999, x2: drawEndX + ux * 9999, y2: drawEndY + uy * 9999 };
    }
  }

  let trapPreview = null;
  let trapStep3Line = null;
  let trapHeightGeom = null;
  if ((dragState.type === 'draw_trap_step3' || dragState.type === 'draw_trap_step3_end_down') && draft.length >= 3) {
    const [p1, p2, p3] = draft;
    const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      const ux = dx / len, uy = dy / len;
      trapStep3Line = { x1: p3.x - ux * 9999, y1: p3.y - uy * 9999, x2: p3.x + ux * 9999, y2: p3.y + uy * 9999 };
      const tCur = (dragState.currentX - p3.x) * ux + (dragState.currentY - p3.y) * uy;
      const p4 = { x: p3.x + ux * tCur, y: p3.y + uy * tCur };
      trapPreview = normalizeTrapezoidOrder(p1, p2, p3, p4);
      if (Math.hypot(p4.x - p3.x, p4.y - p3.y) >= 2) {
        trapHeightGeom = getTrapezoidHeightGeometry(trapPreview);
      }
    }
  }

  return (
    <>
      {dragState.type === 'box_select' && (
        <rect x={Math.min(dragState.logicalStartX, dragState.currentX)} y={Math.min(dragState.logicalStartY, dragState.currentY)} width={Math.abs(dragState.currentX - dragState.logicalStartX)} height={Math.abs(dragState.currentY - dragState.logicalStartY)} fill="rgba(59, 130, 246, 0.1)" stroke="#3b82f6" strokeWidth={1.5 * invZoom} pointerEvents="none" />
      )}
      {snapLine && dragState.type && (dragState.type.startsWith('draw_triangle') || dragState.type.startsWith('draw_rect') || dragState.type.startsWith('draw_trap') || dragState.type === 'move_node' || dragState.type.startsWith('draw_line_')) && <line x1={snapLine.x1} y1={snapLine.y1} x2={snapLine.x2} y2={snapLine.y2} stroke="#eab308" strokeWidth={1.5 * invZoom} strokeDasharray={`${5 * invZoom} ${5 * invZoom}`} pointerEvents="none" />}
      {(dragState.type === 'draw_triangle_step1' || dragState.type === 'draw_triangle_step1_end_down') && <line x1={nodes.find(n=>n.id===dragState.sourceNodeId)?.x || dragState.startX} y1={nodes.find(n=>n.id===dragState.sourceNodeId)?.y || dragState.startY} x2={drawEndX} y2={drawEndY} stroke="#94a3b8" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} pointerEvents="none" />}
      {(dragState.type === 'draw_triangle_step2' || dragState.type === 'draw_triangle_step2_end_down') && <><line x1={nodes.find(n=>n.id===dragState.triangleNode1)?.x} y1={nodes.find(n=>n.id===dragState.triangleNode1)?.y} x2={drawEndX} y2={drawEndY} stroke="#94a3b8" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} pointerEvents="none" /><line x1={nodes.find(n=>n.id===dragState.triangleNode2)?.x} y1={nodes.find(n=>n.id===dragState.triangleNode2)?.y} x2={drawEndX} y2={drawEndY} stroke="#94a3b8" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} pointerEvents="none" /></>}

      {(dragState.type === 'draw_rect_step1' || dragState.type === 'draw_rect_step1_end_down' || dragState.type === 'draw_trap_step1' || dragState.type === 'draw_trap_step1_end_down') && draft.length >= 1 && (
        <g pointerEvents="none">
          <line x1={draft[0].x} y1={draft[0].y} x2={drawEndX} y2={drawEndY} stroke="#64748b" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} />
          <circle cx={draft[0].x} cy={draft[0].y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
        </g>
      )}

      {(dragState.type === 'draw_rect_step2' || dragState.type === 'draw_rect_step2_end_down') && draft.length >= 2 && (
        <g pointerEvents="none">
          {rectPreview && (
            <polygon points={`${rectPreview.p1.x},${rectPreview.p1.y} ${rectPreview.p2.x},${rectPreview.p2.y} ${rectPreview.p3.x},${rectPreview.p3.y} ${rectPreview.p4.x},${rectPreview.p4.y}`} fill="rgba(59, 130, 246, 0.15)" stroke="#3b82f6" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} strokeLinejoin="round" />
          )}
          <line x1={draft[0].x} y1={draft[0].y} x2={draft[1].x} y2={draft[1].y} stroke="#334155" strokeWidth={2 * invZoom} />
          <circle cx={draft[0].x} cy={draft[0].y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
          <circle cx={draft[1].x} cy={draft[1].y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
          {rectPreview && (
            <>
              <circle cx={rectPreview.p3.x} cy={rectPreview.p3.y} r={4 * invZoom} fill="#60a5fa" stroke="white" strokeWidth={1.5 * invZoom} />
              <circle cx={rectPreview.p4.x} cy={rectPreview.p4.y} r={4 * invZoom} fill="#60a5fa" stroke="white" strokeWidth={1.5 * invZoom} />
            </>
          )}
        </g>
      )}

      {(dragState.type === 'draw_trap_step2' || dragState.type === 'draw_trap_step2_end_down') && draft.length >= 2 && (
        <g pointerEvents="none">
          {trapStep2Line && <line x1={trapStep2Line.x1} y1={trapStep2Line.y1} x2={trapStep2Line.x2} y2={trapStep2Line.y2} stroke="#93c5fd" strokeWidth={1.5 * invZoom} strokeDasharray={`${6 * invZoom} ${4 * invZoom}`} />}
          <line x1={draft[0].x} y1={draft[0].y} x2={draft[1].x} y2={draft[1].y} stroke="#334155" strokeWidth={2 * invZoom} />
          <line x1={draft[1].x} y1={draft[1].y} x2={drawEndX} y2={drawEndY} stroke="#94a3b8" strokeWidth={1.5 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} />
          <circle cx={draft[0].x} cy={draft[0].y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
          <circle cx={draft[1].x} cy={draft[1].y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
        </g>
      )}

      {(dragState.type === 'draw_trap_step3' || dragState.type === 'draw_trap_step3_end_down') && draft.length >= 3 && (
        <g pointerEvents="none">
          {trapStep3Line && <line x1={trapStep3Line.x1} y1={trapStep3Line.y1} x2={trapStep3Line.x2} y2={trapStep3Line.y2} stroke="#93c5fd" strokeWidth={1.5 * invZoom} strokeDasharray={`${6 * invZoom} ${4 * invZoom}`} />}
          {trapPreview && (
            <polygon points={trapPreview.map(p => `${p.x},${p.y}`).join(' ')} fill="rgba(59, 130, 246, 0.15)" stroke="#3b82f6" strokeWidth={2 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} strokeLinejoin="round" />
          )}
          {trapHeightGeom && (
            <line x1={trapHeightGeom.x1} y1={trapHeightGeom.y1} x2={trapHeightGeom.x2} y2={trapHeightGeom.y2} stroke="#0ea5e9" strokeWidth={1.5 * invZoom} strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} />
          )}
          {draft.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={5 * invZoom} fill="#3b82f6" stroke="white" strokeWidth={1.5 * invZoom} />
          ))}
          {trapPreview && (() => {
            const p4 = trapPreview.find(tp => !draft.some(d => Math.hypot(d.x - tp.x, d.y - tp.y) < 1e-3));
            return p4 ? <circle cx={p4.x} cy={p4.y} r={4 * invZoom} fill="#60a5fa" stroke="white" strokeWidth={1.5 * invZoom} /> : null;
          })()}
        </g>
      )}

      {dragState.type?.startsWith('draw_line_') && dragState.activeLinePoints && dragState.activeLinePoints.length > 0 && (
        <path d={getSvgPathFromPoints([...dragState.activeLinePoints, {x: drawEndX, y: drawEndY}], dragState.isCurveMode)} stroke="#94a3b8" strokeWidth={2 * invZoom} fill="none" strokeDasharray={`${4 * invZoom} ${4 * invZoom}`} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
      )}
    </>
  );
});
