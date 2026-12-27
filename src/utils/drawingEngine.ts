import { BrushSettings, ShapeType, SymmetryMode } from '../types/animation';
import { floodFillPixels, hexToRgba } from './floodFill';

export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface DrawStrokeOptions {
  brush?: Partial<BrushSettings>;
  symmetry?: SymmetryMode;
  isEraser?: boolean;
  smoothing?: number;
  /** Optional deterministic seed for spray brush */
  seed?: number;
}

export interface DrawShapeOptions {
  color?: string;
  opacity?: number;
  strokeWidth?: number;
  filled?: boolean;
  strokeAndFill?: boolean;
  fillColor?: string;
  symmetry?: SymmetryMode;
}

export interface DrawPathOptions {
  color?: string;
  opacity?: number;
  strokeWidth?: number;
  filled?: boolean;
  fillColor?: string;
  stroke?: boolean;
  lineCap?: CanvasLineCap;
  lineJoin?: CanvasLineJoin;
  symmetry?: SymmetryMode;
}

export interface DrawPolygonOptions {
  color?: string;
  opacity?: number;
  strokeWidth?: number;
  filled?: boolean;
  fillColor?: string;
  closed?: boolean;
  symmetry?: SymmetryMode;
}

export interface DrawTextOptions {
  color?: string;
  opacity?: number;
  size?: number;
  font?: string;
  bold?: boolean;
  italic?: boolean;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  strokeColor?: string;
  strokeWidth?: number;
  maxWidth?: number;
}

function createSeededRandom(seed?: number): () => number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return () => Math.random();
  }
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getMirroredPoints(
  pt: StrokePoint,
  width: number,
  height: number,
  symmetry: SymmetryMode = 'none'
): StrokePoint[] {
  const pts: StrokePoint[] = [pt];
  if (symmetry === 'vertical' || symmetry === 'quad') {
    pts.push({ x: width - pt.x, y: pt.y, pressure: pt.pressure });
  }
  if (symmetry === 'horizontal' || symmetry === 'quad') {
    pts.push({ x: pt.x, y: height - pt.y, pressure: pt.pressure });
  }
  if (symmetry === 'quad') {
    pts.push({ x: width - pt.x, y: height - pt.y, pressure: pt.pressure });
  }
  return pts;
}

/**
 * Shared brush segment renderer used by both interactive pointer drawing
 * and external AI agent programmatic drawing.
 */
export function renderBrushSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  width: number,
  height: number,
  settings: BrushSettings,
  isEraser: boolean,
  symmetry: SymmetryMode = 'none',
  rand: () => number = Math.random
): void {
  const fromMirrors = getMirroredPoints(from, width, height, symmetry);
  const toMirrors = getMirroredPoints(to, width, height, symmetry);
  const pressure = to.pressure && to.pressure > 0 ? to.pressure : 0.5;

  ctx.save();
  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = Math.max(1, settings.eraserSize);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = settings.color;
    ctx.fillStyle = settings.color;
    ctx.globalAlpha =
      settings.style === 'marker'
        ? Math.min(0.55, settings.opacity)
        : settings.style === 'pencil'
          ? Math.min(0.85, settings.opacity)
          : settings.opacity;
    const pressureScale = 0.6 + pressure * 0.8;
    ctx.lineWidth = Math.max(
      1,
      settings.size * (settings.style === 'marker' ? 2.2 : pressureScale)
    );
    ctx.lineCap = settings.style === 'calligraphy' ? 'butt' : 'round';
    ctx.lineJoin = 'round';
  }

  for (let i = 0; i < fromMirrors.length; i++) {
    const p1 = fromMirrors[i];
    const p2 = toMirrors[i];
    if (!isEraser && settings.style === 'spray') {
      const radius = Math.max(4, settings.size * 2.2);
      const count = 14;
      for (let k = 0; k < count; k++) {
        const ang = rand() * Math.PI * 2;
        const r = rand() * radius;
        ctx.fillRect(p2.x + Math.cos(ang) * r, p2.y + Math.sin(ang) * r, 1.8, 1.8);
      }
    } else if (!isEraser && settings.style === 'airbrush') {
      const r = Math.max(6, settings.size * 2.4);
      const grad = ctx.createRadialGradient(p2.x, p2.y, 0, p2.x, p2.y, r);
      const rgba = hexToRgba(settings.color, Math.round(settings.opacity * 70));
      grad.addColorStop(0, `rgba(${rgba.r},${rgba.g},${rgba.b},${rgba.a / 255})`);
      grad.addColorStop(1, `rgba(${rgba.r},${rgba.g},${rgba.b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (!isEraser && settings.style === 'calligraphy') {
      const dx = Math.max(2.5, settings.size * 0.72);
      const dy = Math.max(1.8, settings.size * 0.52);
      ctx.beginPath();
      ctx.moveTo(p1.x - dx, p1.y - dy);
      ctx.lineTo(p1.x + dx, p1.y + dy);
      ctx.lineTo(p2.x + dx, p2.y + dy);
      ctx.lineTo(p2.x - dx, p2.y - dy);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderBrushStroke(
  ctx: CanvasRenderingContext2D,
  points: StrokePoint[],
  width: number,
  height: number,
  baseSettings: BrushSettings,
  options: DrawStrokeOptions = {}
): void {
  if (!points || points.length === 0) return;
  const settings: BrushSettings = { ...baseSettings, ...(options.brush ?? {}) };
  const symmetry = options.symmetry ?? 'none';
  const isEraser = Boolean(options.isEraser);
  const smooth = Math.max(0, Math.min(0.85, (options.smoothing ?? 0) * 0.7));
  const rand = createSeededRandom(options.seed);

  if (points.length === 1) {
    const pt = points[0];
    renderBrushSegment(
      ctx,
      pt,
      { x: pt.x + 0.1, y: pt.y + 0.1, pressure: pt.pressure },
      width,
      height,
      settings,
      isEraser,
      symmetry,
      rand
    );
    return;
  }

  let prevPt = points[0];
  for (let i = 1; i < points.length; i++) {
    const raw = points[i];
    const nextPt: StrokePoint =
      smooth > 0
        ? {
            x: prevPt.x * smooth + raw.x * (1 - smooth),
            y: prevPt.y * smooth + raw.y * (1 - smooth),
            pressure: raw.pressure ?? prevPt.pressure ?? 0.5,
          }
        : raw;

    // Interpolate long jumps for continuous spray/airbrush/calligraphy textures
    const dist = Math.hypot(nextPt.x - prevPt.x, nextPt.y - prevPt.y);
    const stepLen =
      settings.style === 'airbrush' || settings.style === 'spray'
        ? Math.max(3, settings.size * 0.7)
        : Math.max(6, settings.size * 1.4);
    const steps = dist > stepLen ? Math.min(120, Math.ceil(dist / stepLen)) : 1;

    let segStart = prevPt;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const segEnd: StrokePoint = {
        x: prevPt.x + (nextPt.x - prevPt.x) * t,
        y: prevPt.y + (nextPt.y - prevPt.y) * t,
        pressure:
          (prevPt.pressure ?? 0.5) * (1 - t) + (nextPt.pressure ?? 0.5) * t,
      };
      renderBrushSegment(ctx, segStart, segEnd, width, height, settings, isEraser, symmetry, rand);
      segStart = segEnd;
    }

    prevPt = nextPt;
  }
}

export function sampleCubicBezier(
  p0: StrokePoint,
  p1: StrokePoint,
  p2: StrokePoint,
  p3: StrokePoint,
  segments = 24
): StrokePoint[] {
  const out: StrokePoint[] = [];
  const count = Math.max(4, Math.min(200, Math.round(segments)));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * p1.x +
      3 * mt * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * p1.y +
      3 * mt * t * t * p2.y +
      t * t * t * p3.y;
    const pressure = (p0.pressure ?? 0.5) * mt + (p3.pressure ?? 0.5) * t;
    out.push({ x, y, pressure });
  }
  return out;
}

export function sampleQuadraticBezier(
  p0: StrokePoint,
  p1: StrokePoint,
  p2: StrokePoint,
  segments = 20
): StrokePoint[] {
  const out: StrokePoint[] = [];
  const count = Math.max(4, Math.min(200, Math.round(segments)));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const mt = 1 - t;
    const x = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
    const y = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
    const pressure = (p0.pressure ?? 0.5) * mt + (p2.pressure ?? 0.5) * t;
    out.push({ x, y, pressure });
  }
  return out;
}

/**
 * Renders a built-in geometric shape with optional fill, stroke, and symmetry.
 */
export function renderShapePrimitive(
  ctx: CanvasRenderingContext2D,
  shapeType: ShapeType,
  start: StrokePoint,
  end: StrokePoint,
  width: number,
  height: number,
  baseSettings: BrushSettings,
  options: DrawShapeOptions = {}
): void {
  const color = options.color ?? baseSettings.color;
  const fillColor = options.fillColor ?? color;
  const opacity = options.opacity ?? baseSettings.opacity;
  const lineWidth = Math.max(1, options.strokeWidth ?? baseSettings.shapeStrokeWidth ?? baseSettings.size);
  const filled = options.filled ?? baseSettings.shapeFilled;
  const strokeAndFill = Boolean(options.strokeAndFill);
  const symmetry = options.symmetry ?? 'none';

  const starts = getMirroredPoints(start, width, height, symmetry);
  const ends = getMirroredPoints(end, width, height, symmetry);

  for (let m = 0; m < starts.length; m++) {
    const s = starts[m];
    const e = ends[m];
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const cx = s.x + dx / 2;
    const cy = s.y + dy / 2;

    ctx.beginPath();
    if (shapeType === 'line') {
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
    } else if (shapeType === 'rect') {
      ctx.rect(s.x, s.y, dx, dy);
      if (filled || strokeAndFill) ctx.fill();
      if (!filled || strokeAndFill) ctx.stroke();
    } else if (shapeType === 'ellipse') {
      ctx.ellipse(cx, cy, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, Math.PI * 2);
      if (filled || strokeAndFill) ctx.fill();
      if (!filled || strokeAndFill) ctx.stroke();
    } else if (shapeType === 'triangle') {
      ctx.moveTo(cx, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(s.x, e.y);
      ctx.closePath();
      if (filled || strokeAndFill) ctx.fill();
      if (!filled || strokeAndFill) ctx.stroke();
    } else if (shapeType === 'star') {
      const rOuter = Math.hypot(dx, dy) / 2;
      const rInner = rOuter * 0.45;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? rOuter : rInner;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (filled || strokeAndFill) ctx.fill();
      if (!filled || strokeAndFill) ctx.stroke();
    } else if (shapeType === 'arrow') {
      const headLen = Math.max(12, Math.hypot(dx, dy) * 0.22);
      const angle = Math.atan2(dy, dx);
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(
        e.x - headLen * Math.cos(angle - Math.PI / 6),
        e.y - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(
        e.x - headLen * Math.cos(angle + Math.PI / 6),
        e.y - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function renderPolygonPrimitive(
  ctx: CanvasRenderingContext2D,
  points: StrokePoint[],
  width: number,
  height: number,
  baseSettings: BrushSettings,
  options: DrawPolygonOptions = {}
): void {
  if (points.length < 2) return;
  const color = options.color ?? baseSettings.color;
  const fillColor = options.fillColor ?? color;
  const opacity = options.opacity ?? baseSettings.opacity;
  const lineWidth = Math.max(1, options.strokeWidth ?? baseSettings.size);
  const closed = options.closed ?? true;
  const filled = Boolean(options.filled);
  const symmetry = options.symmetry ?? 'none';

  const mirrorCount = symmetry === 'quad' ? 4 : symmetry === 'none' ? 1 : 2;
  for (let m = 0; m < mirrorCount; m++) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const mp = getMirroredPoints(points[i], width, height, symmetry)[m];
      if (i === 0) ctx.moveTo(mp.x, mp.y);
      else ctx.lineTo(mp.x, mp.y);
    }
    if (closed) ctx.closePath();
    if (filled && closed) ctx.fill();
    if (!filled || options.color !== undefined || options.strokeWidth !== undefined) {
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Pure SVG path `d` parser converting M/L/H/V/C/S/Q/T/Z commands into sampled polylines.
 * Works identically in Node.js tests and browser environments.
 */
export function parseSvgPathToSubpaths(d: string): { points: StrokePoint[]; closed: boolean }[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths: { points: StrokePoint[]; closed: boolean }[] = [];
  let current: { points: StrokePoint[]; closed: boolean } | null = null;
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrlX = 0;
  let lastCtrlY = 0;
  let lastCmd = '';

  const nextNum = () => parseFloat(tokens[i++]);
  const isCmd = (tok: string | undefined) => !!tok && /^[a-zA-Z]$/.test(tok);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    }
    if (!cmd) break;

    if (cmd === 'M' || cmd === 'm') {
      const x = nextNum() + (cmd === 'm' ? cx : 0);
      const y = nextNum() + (cmd === 'm' ? cy : 0);
      if (Number.isNaN(x) || Number.isNaN(y)) break;
      current = { points: [{ x, y }], closed: false };
      subpaths.push(current);
      cx = x;
      cy = y;
      sx = x;
      sy = y;
      lastCmd = cmd;
      cmd = cmd === 'M' ? 'L' : 'l';
    } else if (cmd === 'L' || cmd === 'l') {
      const x = nextNum() + (cmd === 'l' ? cx : 0);
      const y = nextNum() + (cmd === 'l' ? cy : 0);
      if (!current) {
        current = { points: [{ x: cx, y: cy }], closed: false };
        subpaths.push(current);
      }
      current.points.push({ x, y });
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'H' || cmd === 'h') {
      const x = nextNum() + (cmd === 'h' ? cx : 0);
      if (!current) continue;
      current.points.push({ x, y: cy });
      cx = x;
      lastCmd = cmd;
    } else if (cmd === 'V' || cmd === 'v') {
      const y = nextNum() + (cmd === 'v' ? cy : 0);
      if (!current) continue;
      current.points.push({ x: cx, y });
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'C' || cmd === 'c') {
      const ox = cmd === 'c' ? cx : 0;
      const oy = cmd === 'c' ? cy : 0;
      const x1 = nextNum() + ox;
      const y1 = nextNum() + oy;
      const x2 = nextNum() + ox;
      const y2 = nextNum() + oy;
      const x = nextNum() + ox;
      const y = nextNum() + oy;
      if (!current) continue;
      const pts = sampleCubicBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }, 18);
      for (let k = 1; k < pts.length; k++) current.points.push(pts[k]);
      lastCtrlX = x2;
      lastCtrlY = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'S' || cmd === 's') {
      const ox = cmd === 's' ? cx : 0;
      const oy = cmd === 's' ? cy : 0;
      const x1 = lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's' ? 2 * cx - lastCtrlX : cx;
      const y1 = lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's' ? 2 * cy - lastCtrlY : cy;
      const x2 = nextNum() + ox;
      const y2 = nextNum() + oy;
      const x = nextNum() + ox;
      const y = nextNum() + oy;
      if (!current) continue;
      const pts = sampleCubicBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }, 18);
      for (let k = 1; k < pts.length; k++) current.points.push(pts[k]);
      lastCtrlX = x2;
      lastCtrlY = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'Q' || cmd === 'q') {
      const ox = cmd === 'q' ? cx : 0;
      const oy = cmd === 'q' ? cy : 0;
      const x1 = nextNum() + ox;
      const y1 = nextNum() + oy;
      const x = nextNum() + ox;
      const y = nextNum() + oy;
      if (!current) continue;
      const pts = sampleQuadraticBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x, y }, 16);
      for (let k = 1; k < pts.length; k++) current.points.push(pts[k]);
      lastCtrlX = x1;
      lastCtrlY = y1;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'T' || cmd === 't') {
      const ox = cmd === 't' ? cx : 0;
      const oy = cmd === 't' ? cy : 0;
      const x1 = lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't' ? 2 * cx - lastCtrlX : cx;
      const y1 = lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't' ? 2 * cy - lastCtrlY : cy;
      const x = nextNum() + ox;
      const y = nextNum() + oy;
      if (!current) continue;
      const pts = sampleQuadraticBezier({ x: cx, y: cy }, { x: x1, y: y1 }, { x, y }, 16);
      for (let k = 1; k < pts.length; k++) current.points.push(pts[k]);
      lastCtrlX = x1;
      lastCtrlY = y1;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'Z' || cmd === 'z') {
      if (current) {
        current.closed = true;
        cx = sx;
        cy = sy;
      }
      lastCmd = cmd;
      cmd = '';
    } else {
      // Unsupported command — consume nothing further to avoid infinite loop
      i++;
      cmd = '';
    }
  }

  return subpaths;
}

export function renderSvgPath(
  ctx: CanvasRenderingContext2D,
  d: string,
  width: number,
  height: number,
  baseSettings: BrushSettings,
  options: DrawPathOptions = {}
): void {
  const color = options.color ?? baseSettings.color;
  const fillColor = options.fillColor ?? color;
  const opacity = options.opacity ?? baseSettings.opacity;
  const lineWidth = Math.max(1, options.strokeWidth ?? baseSettings.size);
  const filled = Boolean(options.filled);
  const doStroke = options.stroke ?? (!filled || options.strokeWidth !== undefined);
  const symmetry = options.symmetry ?? 'none';

  const subpaths = parseSvgPathToSubpaths(d);
  if (subpaths.length === 0) return;

  const mirrorCount = symmetry === 'quad' ? 4 : symmetry === 'none' ? 1 : 2;
  for (let m = 0; m < mirrorCount; m++) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.fillStyle = fillColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = options.lineCap ?? 'round';
    ctx.lineJoin = options.lineJoin ?? 'round';

    if (m === 1 && (symmetry === 'vertical' || symmetry === 'quad')) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    } else if (m === 1 && symmetry === 'horizontal') {
      ctx.translate(0, height);
      ctx.scale(1, -1);
    } else if (m === 2 && symmetry === 'quad') {
      ctx.translate(0, height);
      ctx.scale(1, -1);
    } else if (m === 3 && symmetry === 'quad') {
      ctx.translate(width, height);
      ctx.scale(-1, -1);
    }

    ctx.beginPath();
    for (const sp of subpaths) {
      if (sp.points.length === 0) continue;
      ctx.moveTo(sp.points[0].x, sp.points[0].y);
      for (let k = 1; k < sp.points.length; k++) {
        ctx.lineTo(sp.points[k].x, sp.points[k].y);
      }
      if (sp.closed) ctx.closePath();
    }
    if (filled) ctx.fill();
    if (doStroke) ctx.stroke();
    ctx.restore();
  }
}

export function renderTextPrimitive(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  baseSettings: BrushSettings,
  options: DrawTextOptions = {}
): void {
  const value = text.trim();
  if (!value) return;
  const color = options.color ?? baseSettings.color;
  const opacity = options.opacity ?? baseSettings.opacity;
  const size = Math.max(8, options.size ?? baseSettings.textSize);
  const font = options.font ?? baseSettings.textFont;
  const bold = options.bold ?? baseSettings.textBold;
  const italic = Boolean(options.italic);

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `${italic ? 'italic ' : ''}${bold ? '700' : '500'} ${size}px "${font}", "Readex Pro", sans-serif`;
  ctx.textAlign = options.align ?? 'center';
  ctx.textBaseline = options.baseline ?? 'middle';
  if (options.strokeColor && (options.strokeWidth ?? 0) > 0) {
    ctx.strokeStyle = options.strokeColor;
    ctx.lineWidth = options.strokeWidth!;
    ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y, options.maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, options.maxWidth);
  ctx.restore();
}

export function applyFloodFillOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  x: number,
  y: number,
  colorHex: string,
  opacity = 1,
  tolerance = 28
): number {
  const imgData = ctx.getImageData(0, 0, width, height);
  const fillRgba = hexToRgba(colorHex, Math.round(Math.max(0, Math.min(1, opacity)) * 255));
  const changed = floodFillPixels(imgData.data, width, height, x, y, fillRgba, tolerance);
  if (changed > 0) {
    ctx.putImageData(imgData, 0, 0);
  }
  return changed;
}
