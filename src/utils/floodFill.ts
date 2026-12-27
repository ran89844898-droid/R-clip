export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hexToRgba(hex: string, alpha = 255): RgbaColor {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return { r: r || 0, g: g || 0, b: b || 0, a: Math.round(alpha) };
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return {
    r: Number.isNaN(r) ? 0 : r,
    g: Number.isNaN(g) ? 0 : g,
    b: Number.isNaN(b) ? 0 : b,
    a: Math.max(0, Math.min(255, Math.round(alpha))),
  };
}

export function rgbaToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Pure iterative scanline/stack flood fill on RGBA pixel buffer.
 * Returns number of pixels filled.
 */
export function floodFillPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillColor: RgbaColor,
  tolerance = 28
): number {
  const x0 = Math.floor(startX);
  const y0 = Math.floor(startY);
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return 0;

  const startOffset = (y0 * width + x0) * 4;
  const targetR = data[startOffset];
  const targetG = data[startOffset + 1];
  const targetB = data[startOffset + 2];
  const targetA = data[startOffset + 3];

  // Bail early if target already matches fill closely
  if (
    Math.abs(targetR - fillColor.r) <= 1 &&
    Math.abs(targetG - fillColor.g) <= 1 &&
    Math.abs(targetB - fillColor.b) <= 1 &&
    Math.abs(targetA - fillColor.a) <= 1
  ) {
    return 0;
  }

  const tol = Math.max(0, tolerance);
  const matchesTarget = (offset: number): boolean => {
    const a = data[offset + 3];
    if (Math.abs(a - targetA) > tol) return false;
    if (targetA === 0 && a <= tol) return true;
    return (
      Math.abs(data[offset] - targetR) <= tol &&
      Math.abs(data[offset + 1] - targetG) <= tol &&
      Math.abs(data[offset + 2] - targetB) <= tol
    );
  };

  const visited = new Uint8Array(width * height);
  const stack: number[] = [x0, y0];
  let filled = 0;

  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    const idx = y * width + x;
    if (visited[idx]) continue;

    const offset = idx * 4;
    if (!matchesTarget(offset)) continue;

    // Expand left and right along scanline
    let lx = x;
    while (lx > 0) {
      const lIdx = y * width + (lx - 1);
      if (visited[lIdx] || !matchesTarget(lIdx * 4)) break;
      lx--;
    }

    let rx = x;
    while (rx < width - 1) {
      const rIdx = y * width + (rx + 1);
      if (visited[rIdx] || !matchesTarget(rIdx * 4)) break;
      rx++;
    }

    for (let cx = lx; cx <= rx; cx++) {
      const cIdx = y * width + cx;
      visited[cIdx] = 1;
      const cOff = cIdx * 4;
      data[cOff] = fillColor.r;
      data[cOff + 1] = fillColor.g;
      data[cOff + 2] = fillColor.b;
      data[cOff + 3] = fillColor.a;
      filled++;

      if (y > 0) {
        const upIdx = (y - 1) * width + cx;
        if (!visited[upIdx] && matchesTarget(upIdx * 4)) {
          stack.push(cx, y - 1);
        }
      }
      if (y < height - 1) {
        const dnIdx = (y + 1) * width + cx;
        if (!visited[dnIdx] && matchesTarget(dnIdx * 4)) {
          stack.push(cx, y + 1);
        }
      }
    }
  }

  return filled;
}
