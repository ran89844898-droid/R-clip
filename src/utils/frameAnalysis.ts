export interface LayerBounds {
  empty: boolean;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  /** Center of mass (average position of drawn pixels) */
  cx: number;
  cy: number;
  filledPixels: number;
  totalPixels: number;
  /** Fraction 0..1 of canvas covered by non-transparent pixels */
  coverage: number;
}

export interface FrameComparisonStats {
  boundsA: LayerBounds;
  boundsB: LayerBounds;
  diffPixels: number;
  overlapPixels: number;
  unionPixels: number;
  /** 0 = identical drawings, 1 = completely different */
  diffRatio: number;
  /** Intersection over Union (0..1) */
  overlapRatio: number;
  /** Displacement of centroid from frame A to frame B */
  deltaX: number;
  deltaY: number;
  /** Distance between centroids in pixels */
  distance: number;
}

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

export interface LayerTransformSpec {
  dx?: number;
  dy?: number;
  scaleX?: number;
  scaleY?: number;
  rotateDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  opacity?: number;
}

/**
 * Pure pixel analysis computing tight bounding box and center-of-mass for any RGBA buffer.
 */
export function computeLayerBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 10
): LayerBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let sumX = 0;
  let sumY = 0;
  let filled = 0;
  const totalPixels = Math.max(1, width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const a = rgba[rowOffset + x * 4 + 3];
      if (a >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
        filled++;
      }
    }
  }

  if (filled === 0) {
    return {
      empty: true,
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      width: 0,
      height: 0,
      cx: 0,
      cy: 0,
      filledPixels: 0,
      totalPixels,
      coverage: 0,
    };
  }

  return {
    empty: false,
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    cx: Number((sumX / filled).toFixed(2)),
    cy: Number((sumY / filled).toFixed(2)),
    filledPixels: filled,
    totalPixels,
    coverage: Number((filled / totalPixels).toFixed(5)),
  };
}

/**
 * Pure pixel-level comparison between two equal-sized RGBA buffers.
 * Used by AI agents to coordinate motion, overlap, and spacing across frames.
 */
export function compareRgbaBuffers(
  rgbaA: Uint8ClampedArray,
  rgbaB: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 10,
  colorDeltaThreshold = 20
): FrameComparisonStats {
  const boundsA = computeLayerBounds(rgbaA, width, height, alphaThreshold);
  const boundsB = computeLayerBounds(rgbaB, width, height, alphaThreshold);

  let diffPixels = 0;
  let overlapPixels = 0;
  let unionPixels = 0;
  const totalPixels = Math.max(1, width * height);

  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    const aFilled = rgbaA[o + 3] >= alphaThreshold;
    const bFilled = rgbaB[o + 3] >= alphaThreshold;

    if (aFilled || bFilled) unionPixels++;
    if (aFilled && bFilled) overlapPixels++;

    const dr = Math.abs(rgbaA[o] - rgbaB[o]);
    const dg = Math.abs(rgbaA[o + 1] - rgbaB[o + 1]);
    const db = Math.abs(rgbaA[o + 2] - rgbaB[o + 2]);
    const da = Math.abs(rgbaA[o + 3] - rgbaB[o + 3]);

    if (da > colorDeltaThreshold || dr + dg + db > colorDeltaThreshold * 3) {
      diffPixels++;
    }
  }

  const deltaX = !boundsA.empty && !boundsB.empty ? Number((boundsB.cx - boundsA.cx).toFixed(2)) : 0;
  const deltaY = !boundsA.empty && !boundsB.empty ? Number((boundsB.cy - boundsA.cy).toFixed(2)) : 0;

  return {
    boundsA,
    boundsB,
    diffPixels,
    overlapPixels,
    unionPixels,
    diffRatio: Number((diffPixels / totalPixels).toFixed(5)),
    overlapRatio: unionPixels > 0 ? Number((overlapPixels / unionPixels).toFixed(5)) : 1,
    deltaX,
    deltaY,
    distance: Number(Math.hypot(deltaX, deltaY).toFixed(2)),
  };
}

export function sampleEasing(t: number, ease: EasingType = 'linear'): number {
  const c = Math.max(0, Math.min(1, t));
  switch (ease) {
    case 'easeIn':
      return c * c;
    case 'easeOut':
      return 1 - (1 - c) * (1 - c);
    case 'easeInOut':
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
    case 'linear':
    default:
      return c;
  }
}

export function interpolateTransform(
  from: LayerTransformSpec,
  to: LayerTransformSpec,
  t: number,
  ease: EasingType = 'linear'
): Required<Pick<LayerTransformSpec, 'dx' | 'dy' | 'scaleX' | 'scaleY' | 'rotateDeg' | 'opacity'>> {
  const e = sampleEasing(t, ease);
  const lerp = (a: number, b: number) => Number((a + (b - a) * e).toFixed(4));
  return {
    dx: lerp(from.dx ?? 0, to.dx ?? 0),
    dy: lerp(from.dy ?? 0, to.dy ?? 0),
    scaleX: lerp(from.scaleX ?? 1, to.scaleX ?? 1),
    scaleY: lerp(from.scaleY ?? 1, to.scaleY ?? 1),
    rotateDeg: lerp(from.rotateDeg ?? 0, to.rotateDeg ?? 0),
    opacity: lerp(from.opacity ?? 1, to.opacity ?? 1),
  };
}
