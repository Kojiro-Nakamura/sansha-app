import Encoding from 'encoding-japanese';
import { defaultSlopeTypes } from '../constants/defaults.js';
import { calculateDisplayBoundingBox, getOptionalEdgeIds, getTrapezoidHeightGeometry } from './geometry.js';

const ACI_PALETTE = [
  { aci: 1, r: 239, g: 68, b: 68 },
  { aci: 2, r: 234, g: 179, b: 8 },
  { aci: 3, r: 34, g: 197, b: 94 },
  { aci: 4, r: 6, g: 182, b: 212 },
  { aci: 5, r: 59, g: 130, b: 246 },
  { aci: 6, r: 236, g: 72, b: 153 },
  { aci: 30, r: 249, g: 115, b: 22 },
  { aci: 140, r: 14, g: 165, b: 233 },
  { aci: 200, r: 139, g: 92, b: 246 },
  { aci: 8, r: 100, g: 116, b: 139 },
  { aci: 9, r: 148, g: 163, b: 184 }
];

export const hexToAci = (hex) => {
  if (!hex || typeof hex !== 'string') return 7;
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) return 7;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return 7;
  if (r < 75 && g < 75 && b < 85) return 7;

  let bestAci = 7;
  let bestDist = Infinity;
  for (const p of ACI_PALETTE) {
    const d = (r - p.r) ** 2 + (g - p.g) ** 2 + (b - p.b) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestAci = p.aci;
    }
  }
  return bestAci;
};

export const sanitizeLayerName = (name) => {
  const cleaned = String(name || '未設定')
    .replace(/[<>/\\";?*|,=\s]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || '未設定';
};

const sanitizeText = (text, encoding) => {
  const normalized = String(text ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (!normalized) return '';
  if (encoding !== 'SJIS') return normalized;
  let out = '';
  for (const ch of normalized) {
    const sjis = Encoding.convert(Encoding.stringToCode(ch), { to: 'SJIS', from: 'UNICODE', type: 'array' });
    const roundTrip = Encoding.codeToString(Encoding.convert(sjis, { to: 'UNICODE', from: 'SJIS', type: 'array' }));
    if (roundTrip === ch) {
      out += ch;
    } else if (ch === '㎡') {
      out += 'm2';
    } else {
      out += '?';
    }
  }
  return out;
};

const mapStrokeDasharrayToLinetype = (dash) => {
  if (!dash || dash === 'none') return 'CONTINUOUS';
  if (dash.startsWith('4')) return 'DOTTED';
  if (dash.startsWith('12')) return 'DASHDOT';
  return 'DASHED';
};

const estimateDisplayWidth = (str, textHeight) => {
  let units = 0;
  for (const ch of String(str || '')) {
    units += ch.charCodeAt(0) <= 0x7f ? 0.62 : 1.05;
  }
  return units * textHeight;
};

const fmt = (n) => (Number.isFinite(n) ? n : 0).toFixed(4);

export const generateDXF = (dxfOptions = {}, drawData = {}) => {
  const {
    unit = 'mm',
    scale = 100,
    paperTextHeightMm = 3.0,
    encoding = 'SJIS',
    showAreaInPolygon = true,
    includeTables = true,
    includeAnnotations = true
  } = dxfOptions;

  const {
    nodes = [],
    edges = [],
    lines = [],
    texts = [],
    faceTypes = {},
    faceDeductions = {},
    slopeTypes = defaultSlopeTypes,
    fractionDigits = 2,
    attributes = [],
    facesWithNumbers = [],
    totalArea = 0
  } = drawData;

  let realLenSum = 0;
  let svgLenSum = 0;
  edges.forEach((e) => {
    if (e.length > 0) {
      const n1 = nodes.find((n) => n.id === e.source);
      const n2 = nodes.find((n) => n.id === e.target);
      if (n1 && n2) {
        realLenSum += e.length;
        svgLenSum += Math.hypot(n1.x - n2.x, n1.y - n2.y);
      }
    }
  });
  const pxPerMeter = realLenSum > 0 ? svgLenSum / realLenSum : 20;
  const numericScale = Number(scale) > 0 ? Number(scale) : 100;
  const numericPaperTextMm = Number(paperTextHeightMm) > 0 ? Number(paperTextHeightMm) : 3.0;
  const unitPerMeter = unit === 'm' ? 1 : 1000;
  const unitPerPx = unitPerMeter / pxPerMeter;
  const textHeight = numericPaperTextMm * numericScale * (unit === 'm' ? 0.001 : 1);

  const bbox = calculateDisplayBoundingBox(nodes, lines, texts, edges, facesWithNumbers);
  const minX = bbox ? bbox.minX : 0;
  const maxY = bbox ? bbox.maxY : 100;
  const drawingW = (bbox ? bbox.w : 100) * unitPerPx;
  const drawingH = (bbox ? bbox.h : 100) * unitPerPx;

  const svgToDxf = (x, y) => ({
    x: (x - minX) * unitPerPx,
    y: (maxY - y) * unitPerPx
  });
  const svgAngleToDxf = (deg) => (((-deg) % 360) + 360) % 360;

  let extMinX = Infinity;
  let extMinY = Infinity;
  let extMaxX = -Infinity;
  let extMaxY = -Infinity;
  const trackPoint = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < extMinX) extMinX = x;
    if (y < extMinY) extMinY = y;
    if (x > extMaxX) extMaxX = x;
    if (y > extMaxY) extMaxY = y;
  };

  const entityLines = [];
  const pushPair = (code, val) => {
    entityLines.push(String(code), String(val));
  };

  const addLine = (layer, x1, y1, x2, y2, { color = null, linetype = null } = {}) => {
    trackPoint(x1, y1);
    trackPoint(x2, y2);
    pushPair(0, 'LINE');
    pushPair(8, layer);
    if (color !== null) pushPair(62, color);
    if (linetype) pushPair(6, linetype);
    pushPair(10, fmt(x1));
    pushPair(20, fmt(y1));
    pushPair(30, '0.0');
    pushPair(11, fmt(x2));
    pushPair(21, fmt(y2));
    pushPair(31, '0.0');
  };

  const addText = (layer, x, y, rawText, height, { rotation = 0, hAlign = 1, vAlign = 2, color = null } = {}) => {
    const text = sanitizeText(rawText, encoding);
    if (!text) return;
    trackPoint(x, y);
    pushPair(0, 'TEXT');
    pushPair(8, layer);
    if (color !== null) pushPair(62, color);
    pushPair(10, fmt(x));
    pushPair(20, fmt(y));
    pushPair(30, '0.0');
    pushPair(40, fmt(height));
    pushPair(1, text);
    if (rotation !== 0) pushPair(50, fmt(rotation));
    pushPair(7, 'STANDARD');
    if (hAlign !== 0 || vAlign !== 0) {
      pushPair(72, hAlign);
      pushPair(73, vAlign);
      pushPair(11, fmt(x));
      pushPair(21, fmt(y));
      pushPair(31, '0.0');
    }
  };

  const usedSlopeTypes = new Map();
  facesWithNumbers.forEach((face) => {
    const typeId = faceTypes[face.id] || 't1';
    const sType = slopeTypes.find((t) => t.id === typeId) || slopeTypes[0] || defaultSlopeTypes[0];
    usedSlopeTypes.set(sType.id, sType);
  });

  // 1. Edges & edge dimension texts
  const optionalEdgeIds = getOptionalEdgeIds(edges, facesWithNumbers);
  edges.forEach((edge) => {
    const n1 = nodes.find((n) => n.id === edge.source);
    const n2 = nodes.find((n) => n.id === edge.target);
    if (!n1 || !n2) return;

    const p1 = svgToDxf(n1.x, n1.y);
    const p2 = svgToDxf(n2.x, n2.y);
    const hasLength = edge.length !== null;
    const isOptionalUnset = !hasLength && optionalEdgeIds.has(edge.id);

    addLine('展開図_辺', p1.x, p1.y, p2.x, p2.y, {
      color: hasLength || isOptionalUnset ? null : 1,
      linetype: hasLength || isOptionalUnset ? 'CONTINUOUS' : 'DASHED'
    });

    if (!isOptionalUnset) {
      const cx = (n1.x + n2.x) / 2;
      const cy = (n1.y + n2.y) / 2;
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const len = Math.hypot(dx, dy);
      let nx = 0;
      let ny = -1;
      let hasTarget = false;
      let targetX = cx;
      let targetY = cy;
      const adjFace = facesWithNumbers.find((f) => f.edges.some((e) => e?.id === edge.id));
      if (adjFace) {
        targetX = adjFace.nodes.reduce((s, n) => s + n.x, 0) / adjFace.nodes.length;
        targetY = adjFace.nodes.reduce((s, n) => s + n.y, 0) / adjFace.nodes.length;
        hasTarget = true;
      }
      if (len > 0) {
        nx = -dy / len;
        ny = dx / len;
        if (hasTarget && nx * (targetX - cx) + ny * (targetY - cy) < 0) {
          nx = -nx;
          ny = -ny;
        } else if (!hasTarget && ny > 0) {
          nx = -nx;
          ny = -ny;
        }
      }
      const dxfCenter = svgToDxf(cx, cy);
      const offsetDist = textHeight * 0.95;
      const textX = dxfCenter.x + nx * offsetDist;
      const textY = dxfCenter.y - ny * offsetDist;
      let svgAngle = Math.atan2(dy, dx) * (180 / Math.PI);
      if (svgAngle > 90 || svgAngle < -90) svgAngle += 180;
      const dxfRot = svgAngleToDxf(svgAngle);
      const lengthText = hasLength ? Number(edge.length).toFixed(fractionDigits) : '?';
      addText('展開図_寸法', textX, textY, lengthText, textHeight, {
        rotation: dxfRot,
        hAlign: 1,
        vAlign: 2,
        color: hasLength ? null : 1
      });
    }
  });

  // 2. Faces (labels, areas, deduction hatch, trapezoid height)
  facesWithNumbers.forEach((face) => {
    const typeId = faceTypes[face.id] || 't1';
    const sType = slopeTypes.find((t) => t.id === typeId) || slopeTypes[0] || defaultSlopeTypes[0];
    const slopeLayer = `工種_${sanitizeLayerName(sType.name)}`;
    const isDeduct = !!faceDeductions[face.id];

    if (isDeduct && face.status === 'valid' && face.nodes.length >= 3) {
      const dxfPoly = face.nodes.map((n) => svgToDxf(n.x, n.y));
      const invSqrt2 = 1 / Math.SQRT2;
      const rotated = dxfPoly.map((p) => ({
        u: (p.x + p.y) * invSqrt2,
        v: (p.y - p.x) * invSqrt2
      }));
      const minV = Math.min(...rotated.map((p) => p.v));
      const maxV = Math.max(...rotated.map((p) => p.v));
      const spacing = textHeight * 1.4;
      for (let v = minV + spacing; v < maxV - 1e-4; v += spacing) {
        const xs = [];
        for (let i = 0; i < rotated.length; i++) {
          const a = rotated[i];
          const b = rotated[(i + 1) % rotated.length];
          if ((a.v <= v && b.v > v) || (b.v <= v && a.v > v)) {
            const t = (v - a.v) / (b.v - a.v);
            xs.push(a.u + t * (b.u - a.u));
          }
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const u0 = xs[i];
          const u1 = xs[i + 1];
          if (u1 - u0 > 1e-4) {
            const hx1 = (u0 - v) * invSqrt2;
            const hy1 = (u0 + v) * invSqrt2;
            const hx2 = (u1 - v) * invSqrt2;
            const hy2 = (u1 + v) * invSqrt2;
            addLine('展開図_控除', hx1, hy1, hx2, hy2, { color: 1, linetype: 'CONTINUOUS' });
          }
        }
      }
    }

    if (face.shapeType === 'trapezoid') {
      const hg = getTrapezoidHeightGeometry(face.nodes);
      if (hg) {
        const hasHeight = face.height !== null && face.height !== undefined;
        const hColor = hasHeight ? 4 : 1;
        const p1 = svgToDxf(hg.x1, hg.y1);
        const p2 = svgToDxf(hg.x2, hg.y2);
        addLine('展開図_台形高さ', p1.x, p1.y, p2.x, p2.y, { color: hColor, linetype: 'DASHED' });

        const s = Math.min(8 * unitPerPx, hg.pixelHeight * unitPerPx * 0.25);
        if (s > 1e-3) {
          const uDx = hg.ux * hg.dirU;
          const uDy = -hg.uy * hg.dirU;
          const pDx = hg.px;
          const pDy = -hg.py;
          const ax = p2.x + uDx * s;
          const ay = p2.y + uDy * s;
          const bx = ax - pDx * s;
          const by = ay - pDy * s;
          const cxR = p2.x - pDx * s;
          const cyR = p2.y - pDy * s;
          addLine('展開図_台形高さ', ax, ay, bx, by, { color: hColor, linetype: 'CONTINUOUS' });
          addLine('展開図_台形高さ', bx, by, cxR, cyR, { color: hColor, linetype: 'CONTINUOUS' });
        }

        const lblSvgX = hg.mx - hg.ux * hg.dirU * 16;
        const lblSvgY = hg.my - hg.uy * hg.dirU * 16;
        const lblDxf = svgToDxf(lblSvgX, lblSvgY);
        const hText = hasHeight ? `H=${Number(face.height).toFixed(fractionDigits)}` : 'H=?';
        addText('展開図_台形高さ', lblDxf.x, lblDxf.y, hText, textHeight * 0.85, {
          rotation: svgAngleToDxf(hg.angle),
          hAlign: 1,
          vAlign: 2,
          color: hColor
        });
      }
    }

    const svgCx = face.nodes.reduce((s, n) => s + n.x, 0) / face.nodes.length;
    const svgCy = face.nodes.reduce((s, n) => s + n.y, 0) / face.nodes.length;
    const dxfC = svgToDxf(svgCx, svgCy);
    const shortName = sType.shortName || sType.name.charAt(0);
    const displayName = `${shortName}${face.number ?? ''}`;

    if (face.status === 'valid') {
      const unitLabel = encoding === 'SJIS' ? 'm2' : '㎡';
      const areaStr = `${isDeduct ? '-' : ''}${face.area.toFixed(fractionDigits)}${unitLabel}`;
      if (showAreaInPolygon) {
        addText(slopeLayer, dxfC.x, dxfC.y + textHeight * 0.7, displayName, textHeight * 0.9, { hAlign: 1, vAlign: 2 });
        addText(slopeLayer, dxfC.x, dxfC.y - textHeight * 0.7, areaStr, textHeight, {
          hAlign: 1,
          vAlign: 2,
          color: isDeduct ? 1 : null
        });
      } else {
        addText(slopeLayer, dxfC.x, dxfC.y, displayName, textHeight * 0.95, { hAlign: 1, vAlign: 2 });
      }
    } else if (face.status === 'missing_length') {
      addText('展開図_面番号', dxfC.x, dxfC.y + textHeight * 0.7, displayName, textHeight * 0.9, { hAlign: 1, vAlign: 2, color: 9 });
      if (showAreaInPolygon) {
        addText('展開図_面番号', dxfC.x, dxfC.y - textHeight * 0.7, '? m2', textHeight, { hAlign: 1, vAlign: 2, color: 9 });
      }
    } else {
      addText('展開図_面番号', dxfC.x, dxfC.y, '!', textHeight * 1.2, { hAlign: 1, vAlign: 2, color: 1 });
    }
  });

  // 3. Auxiliary lines & custom texts
  if (includeAnnotations) {
    lines.forEach((line) => {
      const pts = line.points || [];
      if (pts.length < 2) return;
      const color = hexToAci(line.color);
      const linetype = mapStrokeDasharrayToLinetype(line.strokeDasharray);

      if (!line.isCurve || pts.length === 2) {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = svgToDxf(pts[i].x, pts[i].y);
          const b = svgToDxf(pts[i + 1].x, pts[i + 1].y);
          addLine('展開図_補助線', a.x, a.y, b.x, b.y, { color, linetype });
        }
      } else {
        const segSteps = 12;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i === 0 ? 0 : i - 1];
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const p3 = pts[i + 2 === pts.length ? i + 1 : i + 2];
          const cp1x = p1.x + (p2.x - p0.x) / 6;
          const cp1y = p1.y + (p2.y - p0.y) / 6;
          const cp2x = p2.x - (p3.x - p1.x) / 6;
          const cp2y = p2.y - (p3.y - p1.y) / 6;
          let prev = svgToDxf(p1.x, p1.y);
          for (let s = 1; s <= segSteps; s++) {
            const t = s / segSteps;
            const mt = 1 - t;
            const sx = mt ** 3 * p1.x + 3 * mt ** 2 * t * cp1x + 3 * mt * t ** 2 * cp2x + t ** 3 * p2.x;
            const sy = mt ** 3 * p1.y + 3 * mt ** 2 * t * cp1y + 3 * mt * t ** 2 * cp2y + t ** 3 * p2.y;
            const curr = svgToDxf(sx, sy);
            addLine('展開図_補助線', prev.x, prev.y, curr.x, curr.y, { color, linetype });
            prev = curr;
          }
        }
      }
    });

    texts.forEach((t) => {
      const pos = svgToDxf(t.x, t.y);
      const h = textHeight * ((t.fontSize || 8) / 8);
      addText('展開図_注釈', pos.x, pos.y, t.text, h, {
        rotation: svgAngleToDxf(t.rotation || 0),
        hAlign: 1,
        vAlign: 2,
        color: hexToAci(t.color)
      });
    });
  }

  // 4. Calculation tables & attributes table
  if (includeTables) {
    const tableX = (Number.isFinite(extMaxX) ? extMaxX : drawingW) + textHeight * 6;
    let curY = Number.isFinite(extMaxY) ? extMaxY : drawingH;
    const rowH = textHeight * 2.2;
    const tableGap = textHeight * 3.0;
    const cellTextH = textHeight * 0.85;

    const drawGridRow = (x0, yTop, widths, cells, alignments, colors) => {
      const totalW = widths.reduce((s, w) => s + w, 0);
      const yBottom = yTop - rowH;
      addLine('展開図_計算書', x0, yBottom, x0 + totalW, yBottom);
      let xCur = x0;
      widths.forEach((w, idx) => {
        if (idx > 0) addLine('展開図_計算書', xCur, yTop, xCur, yBottom);
        const val = cells[idx];
        if (val !== undefined && val !== '') {
          const align = alignments ? alignments[idx] : 1;
          let tx = xCur + w / 2;
          if (align === 0) tx = xCur + textHeight * 0.5;
          else if (align === 2) tx = xCur + w - textHeight * 0.5;
          addText('展開図_計算書', tx, (yTop + yBottom) / 2, val, cellTextH, {
            hAlign: align,
            vAlign: 2,
            color: colors ? colors[idx] : null
          });
        }
        xCur += w;
      });
      return yBottom;
    };

    const attrRows = attributes.filter((a) => a.key || a.value);
    if (attrRows.length > 0) {
      const kW = Math.max(textHeight * 10, ...attrRows.map((a) => estimateDisplayWidth(a.key, cellTextH) + textHeight * 1.5));
      const vW = Math.max(textHeight * 16, ...attrRows.map((a) => estimateDisplayWidth(a.value, cellTextH) + textHeight * 1.5));
      const widths = [kW, vW];
      const totalW = kW + vW;
      const topY = curY;
      addLine('展開図_計算書', tableX, topY, tableX + totalW, topY);
      attrRows.forEach((a) => {
        curY = drawGridRow(tableX, curY, widths, [a.key, a.value], [0, 0]);
      });
      addLine('展開図_計算書', tableX, topY, tableX, curY);
      addLine('展開図_計算書', tableX + totalW, topY, tableX + totalW, curY);
      curY -= tableGap;
    }

    const areaUnit = encoding === 'SJIS' ? 'm2' : '㎡';
    const rawTableData = slopeTypes
      .map((type) => {
        const typeFaces = facesWithNumbers.filter((f) => f.status === 'valid' && (faceTypes[f.id] || 't1') === type.id);
        if (typeFaces.length === 0) return null;
        const parentFaces = typeFaces.filter((f) => !faceDeductions[f.id]);
        const deductFaces = typeFaces.filter((f) => faceDeductions[f.id]);
        const hasNonTriangle = typeFaces.some((f) => f.shapeType && f.shapeType !== 'triangle');
        return {
          id: type.id,
          name: type.name,
          hasNonTriangle,
          faces: typeFaces.map((f) => {
            const isDeduct = !!faceDeductions[f.id];
            const shapeType = f.shapeType || 'triangle';
            let dims = {};
            if (shapeType === 'rectangle') dims = { a: f.dimA ?? 0, b: f.dimB ?? 0 };
            else if (shapeType === 'trapezoid') dims = { top: f.topLength ?? 0, bottom: f.bottomLength ?? 0, height: f.height ?? 0 };
            else dims = { a: f.edges[0]?.length || 0, b: f.edges[1]?.length || 0, c: f.edges[2]?.length || 0 };
            return {
              displayName: isDeduct ? `(控除)${type.shortName || type.name.charAt(0)}${f.number}` : `${type.shortName || type.name.charAt(0)}${f.number}`,
              shapeType,
              dims,
              area: f.area,
              isDeduct
            };
          }),
          parentTotal: parentFaces.reduce((sum, f) => sum + f.area, 0),
          deductTotal: deductFaces.reduce((sum, f) => sum + f.area, 0),
          netTotal: parentFaces.reduce((sum, f) => sum + f.area, 0) - deductFaces.reduce((sum, f) => sum + f.area, 0)
        };
      })
      .filter(Boolean);

    rawTableData.forEach((type) => {
      addText('展開図_計算書', tableX, curY + textHeight * 0.9, `${type.name} 計算書`, textHeight, { hAlign: 0, vAlign: 2 });
      const deductCount = type.faces.filter((f) => f.isDeduct).length;
      const widths = type.hasNonTriangle
        ? [textHeight * 9, textHeight * 7, textHeight * 24, textHeight * 9]
        : [textHeight * 9, textHeight * 8, textHeight * 8, textHeight * 8, textHeight * 9];
      const totalW = widths.reduce((s, w) => s + w, 0);
      const topY = curY;

      addLine('展開図_計算書', tableX, topY, tableX + totalW, topY);
      const headers = type.hasNonTriangle
        ? ['番号', '形状', '寸法・計算式 (m)', `面積(${areaUnit})`]
        : ['番号', '辺a (m)', '辺b (m)', '辺c (m)', `面積(${areaUnit})`];
      curY = drawGridRow(tableX, curY, widths, headers, headers.map(() => 1));

      type.faces.forEach((f) => {
        const areaStr = f.isDeduct ? `-${f.area.toFixed(fractionDigits)}` : f.area.toFixed(fractionDigits);
        const rowColor = f.isDeduct ? 1 : null;
        if (type.hasNonTriangle) {
          let shapeLabel = '三角形';
          let formulaStr = '';
          if (f.shapeType === 'rectangle') {
            shapeLabel = '長方形';
            formulaStr = `${f.dims.a.toFixed(fractionDigits)} × ${f.dims.b.toFixed(fractionDigits)}`;
          } else if (f.shapeType === 'trapezoid') {
            shapeLabel = '台形';
            formulaStr = `(${f.dims.top.toFixed(fractionDigits)} + ${f.dims.bottom.toFixed(fractionDigits)}) × ${f.dims.height.toFixed(fractionDigits)} ÷ 2`;
          } else {
            formulaStr = `a=${f.dims.a.toFixed(fractionDigits)}, b=${f.dims.b.toFixed(fractionDigits)}, c=${f.dims.c.toFixed(fractionDigits)}`;
          }
          curY = drawGridRow(tableX, curY, widths, [f.displayName, shapeLabel, formulaStr, areaStr], [1, 1, 0, 2], [null, null, null, rowColor]);
        } else {
          curY = drawGridRow(
            tableX,
            curY,
            widths,
            [f.displayName, f.dims.a.toFixed(fractionDigits), f.dims.b.toFixed(fractionDigits), f.dims.c.toFixed(fractionDigits), areaStr],
            [1, 2, 2, 2, 2],
            [null, null, null, null, rowColor]
          );
        }
      });

      const drawSummaryRow = (label, valueStr, color = null) => {
        const yBottom = curY - rowH;
        const labelW = totalW - widths[widths.length - 1];
        addLine('展開図_計算書', tableX, yBottom, tableX + totalW, yBottom);
        addLine('展開図_計算書', tableX + labelW, curY, tableX + labelW, yBottom);
        addText('展開図_計算書', tableX + labelW - textHeight * 0.5, (curY + yBottom) / 2, label, cellTextH, { hAlign: 2, vAlign: 2, color });
        addText('展開図_計算書', tableX + totalW - textHeight * 0.5, (curY + yBottom) / 2, valueStr, cellTextH, { hAlign: 2, vAlign: 2, color });
        curY = yBottom;
      };

      if (deductCount > 0) {
        drawSummaryRow('小計', type.parentTotal.toFixed(fractionDigits));
        drawSummaryRow('控除合計', `-${type.deductTotal.toFixed(fractionDigits)}`, 1);
      }
      drawSummaryRow(deductCount > 0 ? '差引合計' : '合計', type.netTotal.toFixed(fractionDigits));

      addLine('展開図_計算書', tableX, topY, tableX, curY);
      addLine('展開図_計算書', tableX + totalW, topY, tableX + totalW, curY);
      curY -= tableGap;
    });

    if (facesWithNumbers.some((f) => f.status === 'valid')) {
      const totalWidths = [textHeight * 18, textHeight * 12];
      const totalW = totalWidths[0] + totalWidths[1];
      const topY = curY;
      addLine('展開図_計算書', tableX, topY, tableX + totalW, topY);
      curY = drawGridRow(tableX, curY, totalWidths, ['総面積', `${totalArea.toFixed(fractionDigits)} ${areaUnit}`], [2, 2]);
      addLine('展開図_計算書', tableX, topY, tableX, curY);
      addLine('展開図_計算書', tableX + totalW, topY, tableX + totalW, curY);
    }
  }

  if (!Number.isFinite(extMinX)) {
    extMinX = 0;
    extMinY = 0;
    extMaxX = 100;
    extMaxY = 100;
  }

  const ltScale = numericScale * (unit === 'm' ? 0.001 : 1);
  const dxf = [];
  const p = (code, val) => {
    dxf.push(String(code), String(val));
  };

  // HEADER
  p(0, 'SECTION');
  p(2, 'HEADER');
  p(9, '$ACADVER'); p(1, 'AC1009');
  p(9, '$INSBASE'); p(10, '0.0'); p(20, '0.0'); p(30, '0.0');
  p(9, '$EXTMIN'); p(10, fmt(extMinX)); p(20, fmt(extMinY)); p(30, '0.0');
  p(9, '$EXTMAX'); p(10, fmt(extMaxX)); p(20, fmt(extMaxY)); p(30, '0.0');
  p(9, '$LIMMIN'); p(10, fmt(extMinX)); p(20, fmt(extMinY));
  p(9, '$LIMMAX'); p(10, fmt(extMaxX)); p(20, fmt(extMaxY));
  p(9, '$MEASUREMENT'); p(70, 1);
  p(9, '$INSUNITS'); p(70, unit === 'm' ? 6 : 4);
  p(9, '$LTSCALE'); p(40, fmt(ltScale));
  p(9, '$TEXTSIZE'); p(40, fmt(textHeight));
  p(9, '$DWGCODEPAGE'); p(3, encoding === 'UTF8' ? 'UTF-8' : 'ANSI_932');
  p(0, 'ENDSEC');

  // TABLES
  p(0, 'SECTION');
  p(2, 'TABLES');

  // LTYPE
  const ltypes = [
    { name: 'CONTINUOUS', desc: 'Solid line', elems: [] },
    { name: 'DASHED', desc: '__ __ __ __', elems: [5.0, -3.0] },
    { name: 'DOTTED', desc: '. . . . . .', elems: [1.5, -2.5] },
    { name: 'DASHDOT', desc: '__ . __ . __', elems: [8.0, -2.5, 1.5, -2.5] }
  ];
  p(0, 'TABLE'); p(2, 'LTYPE'); p(70, ltypes.length);
  ltypes.forEach((lt) => {
    p(0, 'LTYPE');
    p(2, lt.name);
    p(70, 0);
    p(3, lt.desc);
    p(72, 65);
    p(73, lt.elems.length);
    const totalLen = lt.elems.reduce((s, v) => s + Math.abs(v), 0);
    p(40, fmt(totalLen));
    lt.elems.forEach((v) => p(49, fmt(v)));
  });
  p(0, 'ENDTAB');

  // LAYER
  const layers = [
    { name: '0', color: 7, linetype: 'CONTINUOUS' },
    { name: '展開図_辺', color: 7, linetype: 'CONTINUOUS' },
    { name: '展開図_寸法', color: 7, linetype: 'CONTINUOUS' },
    { name: '展開図_面番号', color: 7, linetype: 'CONTINUOUS' },
    { name: '展開図_台形高さ', color: 4, linetype: 'DASHED' },
    { name: '展開図_控除', color: 1, linetype: 'DASHED' },
    { name: '展開図_補助線', color: 8, linetype: 'CONTINUOUS' },
    { name: '展開図_注釈', color: 7, linetype: 'CONTINUOUS' },
    { name: '展開図_計算書', color: 7, linetype: 'CONTINUOUS' }
  ];
  const seenLayerNames = new Set(layers.map((l) => l.name));
  usedSlopeTypes.forEach((st) => {
    const lName = `工種_${sanitizeLayerName(st.name)}`;
    if (!seenLayerNames.has(lName)) {
      seenLayerNames.add(lName);
      layers.push({ name: lName, color: hexToAci(st.color), linetype: 'CONTINUOUS' });
    }
  });

  p(0, 'TABLE'); p(2, 'LAYER'); p(70, layers.length);
  layers.forEach((layer) => {
    p(0, 'LAYER');
    p(2, layer.name);
    p(70, 0);
    p(62, layer.color);
    p(6, layer.linetype);
  });
  p(0, 'ENDTAB');

  // STYLE
  p(0, 'TABLE'); p(2, 'STYLE'); p(70, 1);
  p(0, 'STYLE');
  p(2, 'STANDARD');
  p(70, 0);
  p(40, '0.0');
  p(41, '1.0');
  p(50, '0.0');
  p(71, 0);
  p(42, fmt(textHeight));
  p(3, 'txt');
  p(4, '');
  p(0, 'ENDTAB');

  p(0, 'ENDSEC');

  // BLOCKS
  p(0, 'SECTION');
  p(2, 'BLOCKS');
  p(0, 'ENDSEC');

  // ENTITIES
  p(0, 'SECTION');
  p(2, 'ENTITIES');
  dxf.push(...entityLines);
  p(0, 'ENDSEC');

  p(0, 'EOF');
  return dxf.join('\r\n') + '\r\n';
};

export const exportToDXF = (dxfOptions, drawData) => {
  const { fileName = '展開図.dxf', encoding = 'SJIS' } = dxfOptions || {};
  const trimmed = fileName.trim() || '展開図.dxf';
  const finalFileName = trimmed.toLowerCase().endsWith('.dxf') ? trimmed : `${trimmed}.dxf`;

  const dxfString = generateDXF(dxfOptions, drawData);
  let blob;
  if (encoding === 'UTF8') {
    blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
  } else {
    const sjisArray = Encoding.convert(Encoding.stringToCode(dxfString), {
      to: 'SJIS',
      from: 'UNICODE',
      type: 'array'
    });
    blob = new Blob([new Uint8Array(sjisArray)], { type: 'application/dxf' });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = finalFileName;
  a.click();
  URL.revokeObjectURL(url);
};
