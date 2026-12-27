/**
 * Lightweight pure-TypeScript animated GIF89a encoder with 6-6-6 + grayscale palette
 * (256 colors) and LZW compression. Zero external dependencies.
 */

function buildWebPalette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  let i = 0;
  // 6x6x6 color cube = 216 colors
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[i++] = r * 51;
        palette[i++] = g * 51;
        palette[i++] = b * 51;
      }
    }
  }
  // 40 grayscale shades (covers paper tones, ink, shading cleanly)
  for (let k = 0; k < 40; k++) {
    const v = Math.round((k / 39) * 255);
    palette[i++] = v;
    palette[i++] = v;
    palette[i++] = v;
  }
  return palette;
}

const DEFAULT_PALETTE = buildWebPalette();

function nearestPaletteIndex(r: number, g: number, b: number): number {
  // Fast check for near-neutral grays
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (maxC - minC <= 12) {
    const lum = Math.round((r + g + b) / 3);
    const grayIdx = Math.min(39, Math.max(0, Math.round((lum / 255) * 39)));
    return 216 + grayIdx;
  }
  const ri = Math.round(r / 51);
  const gi = Math.round(g / 51);
  const bi = Math.round(b / 51);
  return ri * 36 + gi * 6 + bi;
}

function lzwEncode(indices: Uint8Array, minCodeSize = 8): number[] {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const maxTableSize = 4096;

  let dict = new Map<number, number>();
  const output: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emit = (code: number, size: number) => {
    bitBuffer |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emit(clearCode, codeSize);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
    } else {
      emit(prefix, codeSize);
      if (nextCode < maxTableSize) {
        dict.set(key, nextCode++);
        if (nextCode === 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) {
    output.push(bitBuffer & 0xff);
  }
  return output;
}

function writeString(bytes: number[], text: string) {
  for (let i = 0; i < text.length; i++) {
    bytes.push(text.charCodeAt(i));
  }
}

function writeU16LE(bytes: number[], val: number) {
  bytes.push(val & 0xff, (val >> 8) & 0xff);
}

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayCs: number; // Delay in hundredths of a second (e.g. 12fps -> 8cs)
}

export function encodeAnimatedGif(
  width: number,
  height: number,
  frames: GifFrameInput[]
): Uint8Array {
  const bytes: number[] = [];

  // Header
  writeString(bytes, 'GIF89a');

  // Logical Screen Descriptor
  writeU16LE(bytes, width);
  writeU16LE(bytes, height);
  // Global color table flag = 1, color res = 7, sort = 0, size = 7 (256 colors)
  bytes.push(0xf7, 0x00, 0x00);

  // Global Color Table (256 * 3 bytes)
  for (let i = 0; i < DEFAULT_PALETTE.length; i++) {
    bytes.push(DEFAULT_PALETTE[i]);
  }

  // Netscape 2.0 Application Extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  writeString(bytes, 'NETSCAPE2.0');
  bytes.push(0x03, 0x01);
  writeU16LE(bytes, 0); // 0 = loop forever
  bytes.push(0x00);

  for (const frame of frames) {
    const delay = Math.max(2, Math.round(frame.delayCs));
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    writeU16LE(bytes, delay);
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    writeU16LE(bytes, 0);
    writeU16LE(bytes, 0);
    writeU16LE(bytes, width);
    writeU16LE(bytes, height);
    bytes.push(0x00); // No local color table

    // Quantize RGBA to palette indices
    const indices = new Uint8Array(width * height);
    const rgba = frame.rgba;
    for (let i = 0, p = 0; i < indices.length; i++, p += 4) {
      const a = rgba[p + 3] / 255;
      const r = Math.round(rgba[p] * a + 255 * (1 - a));
      const g = Math.round(rgba[p + 1] * a + 255 * (1 - a));
      const b = Math.round(rgba[p + 2] * a + 255 * (1 - a));
      indices[i] = nearestPaletteIndex(r, g, b);
    }

    // LZW Image Data
    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const lzwBytes = lzwEncode(indices, minCodeSize);
    for (let i = 0; i < lzwBytes.length; i += 255) {
      const chunk = lzwBytes.slice(i, i + 255);
      bytes.push(chunk.length);
      for (let j = 0; j < chunk.length; j++) {
        bytes.push(chunk[j]);
      }
    }
    bytes.push(0x00); // Block terminator
  }

  // Trailer
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
