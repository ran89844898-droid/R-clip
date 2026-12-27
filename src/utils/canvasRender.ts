import { AnimationProject, Frame, PaperTexture } from '../types/animation';
import { computeSpriteSheetLayout, expandFramesWithHold } from './timecode';
import { encodeAnimatedGif } from './gifEncoder';

const imageCache = new Map<string, HTMLImageElement>();

export function loadImageCached(dataUrl: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (imageCache.size > 160) {
        const firstKey = imageCache.keys().next().value;
        if (firstKey) imageCache.delete(firstKey);
      }
      imageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error('تعذر تحميل صورة الطبقة.'));
    img.src = dataUrl;
  });
}

export function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  texture: PaperTexture
) {
  if (texture === 'transparent') {
    ctx.clearRect(0, 0, width, height);
    return;
  }

  ctx.save();
  ctx.fillStyle = color || '#FBFBFB';
  ctx.fillRect(0, 0, width, height);

  if (texture === 'paper') {
    // Subtle deterministic paper grain
    ctx.fillStyle = 'rgba(30, 30, 36, 0.028)';
    for (let y = 0; y < height; y += 12) {
      for (let x = ((y / 12) % 2) * 6; x < width; x += 12) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.fillStyle = 'rgba(130, 130, 145, 0.022)';
    for (let y = 4; y < height; y += 18) {
      for (let x = 3; x < width; x += 22) {
        ctx.fillRect(x, y, 3, 1);
      }
    }
  } else if (texture === 'grid') {
    ctx.strokeStyle = 'rgba(30, 30, 36, 0.08)';
    ctx.lineWidth = 1;
    const step = 40;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (texture === 'dots') {
    ctx.fillStyle = 'rgba(30, 30, 36, 0.14)';
    const step = 32;
    for (let y = step; y < height; y += step) {
      for (let x = step; x < width; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

export async function renderFrameToCanvas(
  project: AnimationProject,
  frame: Frame,
  includeBackground = true,
  scale = 1
): Promise<HTMLCanvasElement> {
  const w = Math.max(1, Math.round(project.width * scale));
  const h = Math.max(1, Math.round(project.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (includeBackground) {
    drawPaperBackground(ctx, w, h, project.backgroundColor, project.paperTexture);
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  // Layers are stored bottom-to-top in array? Let's draw in reverse or forward consistently.
  // In timeline UI: layers[0] is top row (highlights), layers[1] is below (ink).
  // So we composite from bottom (end of array) to top (index 0).
  for (let i = project.layers.length - 1; i >= 0; i--) {
    const layer = project.layers[i];
    if (!layer.visible) continue;
    const dataUrl = frame.layers[layer.id];
    if (!dataUrl) continue;
    try {
      const img = await loadImageCached(dataUrl);
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    } catch {
      // Skip broken layer image
    }
  }

  return canvas;
}

export async function renderFrameDataUrl(
  project: AnimationProject,
  frameIndex: number,
  includeBackground = true,
  scale = 1
): Promise<string> {
  const frame = project.frames[frameIndex];
  if (!frame) return '';
  const canvas = await renderFrameToCanvas(project, frame, includeBackground, scale);
  return canvas.toDataURL('image/png');
}

export function triggerDownload(blobOrUrl: Blob | string, filename: string) {
  const link = document.createElement('a');
  let objectUrl: string | null = null;
  if (typeof blobOrUrl === 'string') {
    link.href = blobOrUrl;
  } else {
    objectUrl = URL.createObjectURL(blobOrUrl);
    link.href = objectUrl;
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl!), 1500);
  }
}

export async function exportProjectAsGif(
  project: AnimationProject,
  maxWidth = 640,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const scale = project.width > maxWidth ? maxWidth / project.width : 1;
  const targetW = Math.max(1, Math.round(project.width * scale));
  const targetH = Math.max(1, Math.round(project.height * scale));
  const delayCs = Math.max(2, Math.round(100 / Math.max(1, project.fps)));

  const expanded = expandFramesWithHold(project.frames);
  const gifFrames: Array<{ rgba: Uint8ClampedArray; delayCs: number }> = [];

  for (let i = 0; i < expanded.length; i++) {
    const fIdx = expanded[i];
    const canvas = await renderFrameToCanvas(project, project.frames[fIdx], true, scale);
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    gifFrames.push({ rgba: imgData.data, delayCs });
    onProgress?.(Math.round(((i + 1) / expanded.length) * 85));
  }

  onProgress?.(92);
  const bytes = encodeAnimatedGif(targetW, targetH, gifFrames);
  onProgress?.(100);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

export async function exportProjectAsSpriteSheet(
  project: AnimationProject,
  columns: number,
  includeBackground: boolean
): Promise<Blob> {
  const maxFrameW = 480;
  const scale = project.width > maxFrameW ? maxFrameW / project.width : 1;
  const fw = Math.round(project.width * scale);
  const fh = Math.round(project.height * scale);
  const layout = computeSpriteSheetLayout(project.frames.length, fw, fh, columns);

  const sheet = document.createElement('canvas');
  sheet.width = layout.width;
  sheet.height = layout.height;
  const ctx = sheet.getContext('2d')!;

  for (const pos of layout.positions) {
    const fCanvas = await renderFrameToCanvas(
      project,
      project.frames[pos.index],
      includeBackground,
      scale
    );
    ctx.drawImage(fCanvas, pos.x, pos.y);
  }

  return new Promise<Blob>((resolve, reject) => {
    sheet.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('تعذر إنشاء لوحة Spritesheet.'))),
      'image/png'
    );
  });
}

export async function exportProjectAsWebM(
  project: AnimationProject,
  loops = 1,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('متصفحك لا يدعم تسجيل الفيديو WebM مباشرةً. جرب تصدير GIF بدلاً من ذلك.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = project.width;
  canvas.height = project.height;
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(project.fps);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const expanded = expandFramesWithHold(project.frames);
  const totalSteps = expanded.length * Math.max(1, loops);
  const frameMs = Math.max(16, Math.round(1000 / Math.max(1, project.fps)));

  const renderedFrames: HTMLCanvasElement[] = [];
  for (let i = 0; i < project.frames.length; i++) {
    renderedFrames.push(await renderFrameToCanvas(project, project.frames[i], true, 1));
  }

  return new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => reject(new Error('حدث خطأ أثناء تصدير الفيديو.'));
    recorder.start();

    let step = 0;
    const drawNext = () => {
      if (step >= totalSteps) {
        setTimeout(() => recorder.stop(), frameMs);
        return;
      }
      const frameIdx = expanded[step % expanded.length];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(renderedFrames[frameIdx], 0, 0);
      step++;
      onProgress?.(Math.round((step / totalSteps) * 100));
      setTimeout(drawNext, frameMs);
    };
    drawNext();
  });
}

export async function drawAudioWaveform(file: File): Promise<{ durationSec: number; waveform: number[] }> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const buf = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(buf);
    const raw = audioBuffer.getChannelData(0);
    const samples = 64;
    const blockSize = Math.max(1, Math.floor(raw.length / samples));
    const waveform: number[] = [];
    for (let i = 0; i < samples; i++) {
      let sum = 0;
      const start = i * blockSize;
      for (let j = 0; j < blockSize && start + j < raw.length; j++) {
        sum += Math.abs(raw[start + j]);
      }
      waveform.push(Math.min(1, (sum / blockSize) * 3.5));
    }
    const maxPeak = Math.max(0.1, ...waveform);
    await ctx.close();
    return {
      durationSec: audioBuffer.duration,
      waveform: waveform.map((v) => Number((v / maxPeak).toFixed(2))),
    };
  } catch {
    return {
      durationSec: 4,
      waveform: Array.from({ length: 48 }, (_, i) => Number((0.25 + 0.55 * Math.abs(Math.sin(i * 0.45))).toFixed(2))),
    };
  }
}
