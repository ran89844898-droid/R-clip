const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export function clampFps(fps: number): number {
  if (!Number.isFinite(fps)) return 12;
  return Math.max(1, Math.min(60, Math.round(fps)));
}

/** Formats frame position as MM:SS.FF where FF is 0..fps-1 frame counter */
export function formatTimecode(frameIndex: number, fps: number): string {
  const safeFps = clampFps(fps);
  const safeIndex = Math.max(0, Math.floor(frameIndex));
  const totalSeconds = Math.floor(safeIndex / safeFps);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const framePart = safeIndex % safeFps;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(framePart).padStart(2, '0')}`;
}

/** Formats total animation duration as M:SS */
export function formatDuration(frameCount: number, fps: number): string {
  const safeFps = clampFps(fps);
  const safeFrames = Math.max(0, Math.floor(frameCount));
  const totalSeconds = Math.floor(safeFrames / safeFps);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function expandFramesWithHold(frames: Array<{ id: string; hold?: number }>): number[] {
  const expanded: number[] = [];
  frames.forEach((f, idx) => {
    const hold = Math.max(1, Math.min(24, Math.floor(f.hold ?? 1)));
    for (let i = 0; i < hold; i++) {
      expanded.push(idx);
    }
  });
  return expanded;
}

export function getNextFrameIndex(
  currentIndex: number,
  totalFrames: number,
  loop: boolean
): { nextIndex: number; stopped: boolean } {
  if (totalFrames <= 0) return { nextIndex: 0, stopped: true };
  if (currentIndex + 1 < totalFrames) {
    return { nextIndex: currentIndex + 1, stopped: false };
  }
  if (loop) {
    return { nextIndex: 0, stopped: false };
  }
  return { nextIndex: totalFrames - 1, stopped: true };
}

export interface OnionFrameEntry {
  index: number;
  kind: 'before' | 'after';
  distance: number;
  opacity: number;
}

export function computeOnionFrameIndices(
  activeIndex: number,
  totalFrames: number,
  beforeFrames: number,
  afterFrames: number,
  beforeOpacity: number,
  afterOpacity: number
): OnionFrameEntry[] {
  const entries: OnionFrameEntry[] = [];
  const maxBefore = Math.max(0, Math.min(5, Math.floor(beforeFrames)));
  const maxAfter = Math.max(0, Math.min(5, Math.floor(afterFrames)));

  for (let d = maxBefore; d >= 1; d--) {
    const idx = activeIndex - d;
    if (idx >= 0 && idx < totalFrames) {
      const falloff = 1 - (d - 1) / Math.max(1, maxBefore);
      entries.push({
        index: idx,
        kind: 'before',
        distance: d,
        opacity: Math.max(0.05, Number((beforeOpacity * (0.45 + 0.55 * falloff)).toFixed(3))),
      });
    }
  }

  for (let d = 1; d <= maxAfter; d++) {
    const idx = activeIndex + d;
    if (idx >= 0 && idx < totalFrames) {
      const falloff = 1 - (d - 1) / Math.max(1, maxAfter);
      entries.push({
        index: idx,
        kind: 'after',
        distance: d,
        opacity: Math.max(0.05, Number((afterOpacity * (0.45 + 0.55 * falloff)).toFixed(3))),
      });
    }
  }

  return entries;
}

export interface SpriteSheetLayout {
  columns: number;
  rows: number;
  width: number;
  height: number;
  positions: Array<{ x: number; y: number; index: number }>;
}

export function computeSpriteSheetLayout(
  frameCount: number,
  frameWidth: number,
  frameHeight: number,
  requestedColumns: number
): SpriteSheetLayout {
  const count = Math.max(1, Math.floor(frameCount));
  const columns = Math.max(1, Math.min(count, Math.floor(requestedColumns) || 1));
  const rows = Math.ceil(count / columns);
  const positions: Array<{ x: number; y: number; index: number }> = [];

  for (let i = 0; i < count; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    positions.push({
      x: col * frameWidth,
      y: row * frameHeight,
      index: i,
    });
  }

  return {
    columns,
    rows,
    width: columns * frameWidth,
    height: rows * frameHeight,
    positions,
  };
}
