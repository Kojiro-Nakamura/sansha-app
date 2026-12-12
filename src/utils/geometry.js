// 3. Pure Logic & Geometry Utilities
// ==========================================
export const getSvgPathFromPoints = (points, isCurve) => {
  if (!points || points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (!isCurve || points.length === 2) return `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');

  let d = `M ${points[0].x} ${points[0].y}`;
  const tension = 1;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2 === points.length ? i + 1 : i + 2];
    const cp1x = p1.x + (p2.x - p0.x) / 6 * tension, cp1y = p1.y + (p2.y - p0.y) / 6 * tension;
    const cp2x = p2.x - (p3.x - p1.x) / 6 * tension, cp2y = p2.y - (p3.y - p1.y) / 6 * tension;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
};

export const getLogicalPoint = (cx, cy, camera, svgRect) => {
  if (!svgRect) return { x: 0, y: 0 };
  return { x: (cx - svgRect.left - camera.x) / camera.zoom, y: (cy - svgRect.top - camera.y) / camera.zoom };
};

export const getEdgeSnapPoint = (pt, edge, currentNodes) => {
  let snapX = pt.x, snapY = pt.y;
  if (edge) {
    const n1 = currentNodes.find(n => n.id === edge.source), n2 = currentNodes.find(n => n.id === edge.target);
    if (n1 && n2) {
      const dx = n2.x - n1.x, dy = n2.y - n1.y, lenSq = dx * dx + dy * dy;
      if (lenSq > 0) {
        const t = Math.max(0, Math.min(1, ((pt.x - n1.x) * dx + (pt.y - n1.y) * dy) / lenSq));
        snapX = n1.x + t * dx; snapY = n1.y + t * dy;
      }
    }
  }
  return { x: snapX, y: snapY };
};

export const computeRectanglePoints = (p1, p2, cursorPt) => {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const nx = -dy / len;
  const ny = dx / len;
  const signedH = (cursorPt.x - p2.x) * nx + (cursorPt.y - p2.y) * ny;
  const p3 = { x: p2.x + nx * signedH, y: p2.y + ny * signedH };
  const p4 = { x: p1.x + nx * signedH, y: p1.y + ny * signedH };
  return { p1, p2, p3, p4, signedH, absH: Math.abs(signedH) };
};

export const normalizeTrapezoidOrder = (p1, p2, p3, p4) => {
  const avgY1 = (p1.y + p2.y) / 2;
  const avgY2 = (p3.y + p4.y) / 2;
  const avgX1 = (p1.x + p2.x) / 2;
  const avgX2 = (p3.x + p4.x) / 2;

  let tA, tB, bA, bB;
  if (Math.abs(avgY1 - avgY2) < 1 ? avgX1 <= avgX2 : avgY1 <= avgY2) {
    tA = p1; tB = p2; bA = p3; bB = p4;
  } else {
    tA = p3; tB = p4; bA = p1; bB = p2;
  }

  const dot = (tB.x - tA.x) * (bB.x - bA.x) + (tB.y - tA.y) * (bB.y - bA.y);
  if (dot < 0) {
    const tmp = bA;
    bA = bB;
    bB = tmp;
  }
  return [tA, tB, bB, bA];
};

export const getTrapezoidHeightGeometry = (faceNodes) => {
  if (!faceNodes || faceNodes.length < 4) return null;
  const [n0, n1, n2, n3] = faceNodes;
  let bdx = n2.x - n3.x;
  let bdy = n2.y - n3.y;
  let bLen = Math.hypot(bdx, bdy);
  let ux, uy;
  if (bLen > 1e-6) {
    ux = bdx / bLen;
    uy = bdy / bLen;
  } else {
    const tdx = n1.x - n0.x;
    const tdy = n1.y - n0.y;
    const tLen = Math.hypot(tdx, tdy);
    if (tLen < 1e-6) return null;
    ux = tdx / tLen;
    uy = tdy / tLen;
    bLen = 0;
  }

  let px = -uy;
  let py = ux;
  const tMidX = (n0.x + n1.x) / 2;
  const tMidY = (n0.y + n1.y) / 2;
  const bMidX = (n2.x + n3.x) / 2;
  const bMidY = (n2.y + n3.y) / 2;
  if ((bMidX - tMidX) * px + (bMidY - tMidY) * py < 0) {
    px = -px;
    py = -py;
  }

  const t0 = (n0.x - n3.x) * ux + (n0.y - n3.y) * uy;
  const t1 = (n1.x - n3.x) * ux + (n1.y - n3.y) * uy;
  const ovLo = Math.max(0, Math.min(t0, t1));
  const ovHi = Math.min(bLen, Math.max(t0, t1));

  let tH;
  if (ovHi > ovLo + 1e-3) {
    tH = ovLo + (ovHi - ovLo) * 0.25;
  } else if (bLen > 1e-6) {
    tH = Math.abs(t0 - bLen / 2) <= Math.abs(t1 - bLen / 2) ? t0 : t1;
  } else {
    tH = t0 + (t1 - t0) * 0.25;
  }

  const x2 = n3.x + ux * tH;
  const y2 = n3.y + uy * tH;
  let x1, y1;
  if (Math.abs(t1 - t0) > 1e-6) {
    const alpha = (tH - t0) / (t1 - t0);
    x1 = n0.x + alpha * (n1.x - n0.x);
    y1 = n0.y + alpha * (n1.y - n0.y);
  } else {
    x1 = tMidX;
    y1 = tMidY;
  }

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const pixelHeight = Math.hypot(x2 - x1, y2 - y1);
  const dirU = tH < bLen / 2 ? 1 : -1;
  let angle = Math.atan2(uy, ux) * (180 / Math.PI);
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;

  return { x1, y1, x2, y2, mx, my, ux, uy, px, py, dirU, angle, pixelHeight };
};

export const getOptionalEdgeIds = (edges, faces) => {
  const faceUseCounts = new Map();
  const trapLegCounts = new Map();
  faces.forEach(face => {
    face.edges.forEach((edge, idx) => {
      if (!edge) return;
      faceUseCounts.set(edge.id, (faceUseCounts.get(edge.id) || 0) + 1);
      if (face.shapeType === 'trapezoid' && (idx === 1 || idx === 3)) {
        trapLegCounts.set(edge.id, (trapLegCounts.get(edge.id) || 0) + 1);
      }
    });
  });
  const optionalIds = new Set();
  edges.forEach(edge => {
    const total = faceUseCounts.get(edge.id) || 0;
    const trapLeg = trapLegCounts.get(edge.id) || 0;
    if (total > 0 && total === trapLeg) {
      optionalIds.add(edge.id);
    }
  });
  return optionalIds;
};

export const computeFaces = (nodes, edges, fractionDigits, quads = []) => {
  const newFaces = [];
  const edgeMap = new Map();
  const nodeMap = new Map();
  nodes.forEach(n => nodeMap.set(n.id, n));
  edges.forEach(e => { edgeMap.set(`${e.source}-${e.target}`, e); edgeMap.set(`${e.target}-${e.source}`, e); });
  const multiplier = Math.pow(10, fractionDigits);

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      for (let k = j + 1; k < nodes.length; k++) {
        const u = nodes[i].id, v = nodes[j].id, w = nodes[k].id;
        const e1 = edgeMap.get(`${u}-${v}`), e2 = edgeMap.get(`${v}-${w}`), e3 = edgeMap.get(`${w}-${u}`);
        if (e1 && e2 && e3) {
          let area = null, status = 'missing_length';
          const a = e1.length, b = e2.length, c = e3.length;
          
          if (a !== null && b !== null && c !== null) {
            const epsilon = 1e-4; 
            if (a + b > c + epsilon && b + c > a + epsilon && c + a > b + epsilon) {
              const s = (a + b + c) / 2;
              const rawArea = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
              area = Math.round(rawArea * multiplier) / multiplier;
              status = 'valid';
            } else if (Math.abs(a + b - c) <= epsilon || Math.abs(b + c - a) <= epsilon || Math.abs(c + a - b) <= epsilon) {
              continue; 
            } else {
              status = 'invalid_triangle';
            }
          }
          const sortedIds = [u, v, w].sort();
          newFaces.push({ id: `face-${sortedIds[0]}-${sortedIds[1]}-${sortedIds[2]}`, shapeType: 'triangle', nodes: [nodes[i], nodes[j], nodes[k]], edges: [e1, e2, e3], area, status });
        }
      }
    }
  }

  quads.forEach(quad => {
    if (!quad || !Array.isArray(quad.nodeIds) || quad.nodeIds.length !== 4) return;
    const nodeObjs = quad.nodeIds.map(id => nodeMap.get(id));
    if (nodeObjs.some(n => !n)) return;
    const [n0, n1, n2, n3] = quad.nodeIds;
    const e0 = edgeMap.get(`${n0}-${n1}`);
    const e1 = edgeMap.get(`${n1}-${n2}`);
    const e2 = edgeMap.get(`${n2}-${n3}`);
    const e3 = edgeMap.get(`${n3}-${n0}`);
    if (!e0 || !e1 || !e2 || !e3) return;

    if (quad.shapeType === 'rectangle') {
      const a = e0.length ?? e2.length;
      const b = e1.length ?? e3.length;
      let area = null;
      let status = 'missing_length';
      const epsilon = 1e-4;
      if (a !== null && b !== null) {
        const oppAMismatch = e0.length !== null && e2.length !== null && Math.abs(e0.length - e2.length) > epsilon;
        const oppBMismatch = e1.length !== null && e3.length !== null && Math.abs(e1.length - e3.length) > epsilon;
        if (a <= 0 || b <= 0 || oppAMismatch || oppBMismatch) {
          status = 'invalid_quad';
        } else {
          area = Math.round((a * b) * multiplier) / multiplier;
          status = 'valid';
        }
      }
      newFaces.push({
        id: quad.id,
        shapeType: 'rectangle',
        nodes: nodeObjs,
        edges: [e0, e1, e2, e3],
        dimA: a,
        dimB: b,
        area,
        status
      });
    } else if (quad.shapeType === 'trapezoid') {
      const topLen = e0.length;
      const bottomLen = e2.length;
      const h = quad.height ?? null;
      let area = null;
      let status = 'missing_length';
      if (topLen !== null && bottomLen !== null && h !== null) {
        if (topLen <= 0 || bottomLen <= 0 || h <= 0) {
          status = 'invalid_quad';
        } else {
          area = Math.round((((topLen + bottomLen) * h) / 2) * multiplier) / multiplier;
          status = 'valid';
        }
      }
      newFaces.push({
        id: quad.id,
        shapeType: 'trapezoid',
        nodes: nodeObjs,
        edges: [e0, e1, e2, e3],
        topLength: topLen,
        bottomLength: bottomLen,
        height: h,
        area,
        status
      });
    }
  });

  return newFaces;
};

export const computeFacesWithNumbers = (faces, faceTypes) => {
  const counters = {};
  return faces.map(face => {
    let number = null;
    if (face.status === 'valid') {
      const typeId = faceTypes[face.id] || 't1';
      counters[typeId] = (counters[typeId] || 0) + 1;
      number = counters[typeId];
    }
    return { ...face, number };
  });
};

export const getActiveMovableElements = (selectedIds, nodes, lines, texts, edges, faces) => {
  const nodeIds = new Set(), lineIds = new Set(), textIds = new Set();
  selectedIds.forEach(id => {
    if (nodes.find(n => n.id === id)) nodeIds.add(id);
    else if (lines.find(l => l.id === id)) lineIds.add(id);
    else if (texts.find(t => t.id === id)) textIds.add(id);
    else if (edges.find(e => e.id === id)) {
      const eObj = edges.find(e => e.id === id);
      nodeIds.add(eObj.source); nodeIds.add(eObj.target);
    }
    else if (faces.find(f => f.id === id)) {
      const fObj = faces.find(f => f.id === id);
      fObj.nodes.forEach(n => nodeIds.add(n.id));
    }
  });
  return { nodeIds, lineIds, textIds };
};

export const getSelectionBoundingBox = (nodes, lines, texts, elementsToMove) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let hasItem = false;
  const updateBBox = (x, y) => { minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); hasItem = true; };

  nodes.forEach(n => { if (elementsToMove.nodeIds.has(n.id)) updateBBox(n.x, n.y); });
  lines.forEach(l => { if (elementsToMove.lineIds.has(l.id)) l.points.forEach(p => updateBBox(p.x, p.y)); });
  texts.forEach(t => { if (elementsToMove.textIds.has(t.id)) updateBBox(t.x, t.y); });

  if (!hasItem) return null;
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX)/2, cy: (minY + maxY)/2 };
};

export const calculateDisplayBoundingBox = (nodes, lines, texts, edges, facesWithNumbers) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let hasItem = false;
  const updateBBox = (x, y) => { minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); hasItem = true; };

  nodes.forEach(n => {
    updateBBox(n.x, n.y);
    updateBBox(n.x - 15, n.y - 15); 
    updateBBox(n.x + 15, n.y + 15);
  });
  
  lines.forEach(l => {
    l.points.forEach(p => {
      updateBBox(p.x, p.y);
      if (l.isCurve) {
        updateBBox(p.x - 50, p.y - 50);
        updateBBox(p.x + 50, p.y + 50);
      }
    });
  });
  
  texts.forEach(t => {
    updateBBox(t.x, t.y);
    updateBBox(t.x - 60, t.y - 30);
    updateBBox(t.x + 60, t.y + 30);
  });
  
  if (edges && facesWithNumbers) {
    edges.forEach(edge => {
      const n1 = nodes.find(n => n.id === edge.source), n2 = nodes.find(n => n.id === edge.target);
      if (!n1 || !n2) return;
      const cx = (n1.x + n2.x) / 2, cy = (n1.y + n2.y) / 2, dx = n2.x - n1.x, dy = n2.y - n1.y, len = Math.hypot(dx, dy);
      let targetX = cx, targetY = cy, hasTarget = false, offsetX = 0, offsetY = -14;
      const adjFace = facesWithNumbers.find(f => f.edges.some(e => e?.id === edge.id));
      if (adjFace) { targetX = adjFace.nodes.reduce((s, n) => s + n.x, 0) / adjFace.nodes.length; targetY = adjFace.nodes.reduce((s, n) => s + n.y, 0) / adjFace.nodes.length; hasTarget = true; }
      if (len > 0) {
        let nx = -dy / len, ny = dx / len;
        if (hasTarget && nx * (targetX - cx) + ny * (targetY - cy) < 0) { nx = -nx; ny = -ny; } else if (!hasTarget && ny > 0) { nx = -nx; ny = -ny; }
        offsetX = nx * 14; offsetY = ny * 14;
      }
      updateBBox(cx + offsetX - 40, cy + offsetY - 25);
      updateBBox(cx + offsetX + 40, cy + offsetY + 25);
    });
  }

  if (!hasItem) return null;
  return { minX, minY, maxX, maxY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
};

// ==========================================