import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import {
  AnimationProject,
  BrushSettings,
  SymmetryMode,
  ToolType,
} from '../types/animation';
import { computeOnionFrameIndices } from '../utils/timecode';
import { drawPaperBackground, loadImageCached } from '../utils/canvasRender';
import { rgbaToHex } from '../utils/floodFill';
import {
  applyFloodFillOnContext,
  renderBrushSegment,
  renderShapePrimitive,
  renderTextPrimitive,
} from '../utils/drawingEngine';

interface StudioCanvasProps {
  project: AnimationProject;
  activeTool: ToolType;
  brushSettings: BrushSettings;
  symmetry: SymmetryMode;
  showGrid: boolean;
  isPlaying: boolean;
  displayFrameIndex: number;
  onCommitLayerCanvas: (dataUrl: string) => void;
  onPickColor: (hex: string) => void;
  canvasRefExternal?: React.MutableRefObject<{
    flipHorizontal: () => void;
    flipVertical: () => void;
    rotate90: () => void;
    selectAll: () => void;
  } | null>;
  showStatusBar?: boolean;
}

interface Point {
  x: number;
  y: number;
  pressure: number;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  project,
  activeTool,
  brushSettings,
  symmetry,
  showGrid,
  isPlaying,
  displayFrameIndex,
  onCommitLayerCanvas,
  onPickColor,
  canvasRefExternal,
  showStatusBar = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tintCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [textInput, setTextInput] = useState<{ x: number; y: number; value: string } | null>(null);
  const [lassoPath, setLassoPath] = useState<Point[] | null>(null);

  const drawingRef = useRef<{
    active: boolean;
    points: Point[];
    startPoint: Point;
    isPanning: boolean;
    panStart: { x: number; y: number; origX: number; origY: number };
    dragLayerStart: { x: number; y: number } | null;
    dragSnapshot: HTMLCanvasElement | null;
  }>({
    active: false,
    points: [],
    startPoint: { x: 0, y: 0, pressure: 0.5 },
    isPanning: false,
    panStart: { x: 0, y: 0, origX: 0, origY: 0 },
    dragLayerStart: null,
    dragSnapshot: null,
  });

  const spaceHeldRef = useRef(false);

  // Ensure offscreen canvases match project size
  useEffect(() => {
    if (!activeLayerCanvasRef.current) {
      activeLayerCanvasRef.current = document.createElement('canvas');
    }
    if (!previewCanvasRef.current) {
      previewCanvasRef.current = document.createElement('canvas');
    }
    if (!tintCanvasRef.current) {
      tintCanvasRef.current = document.createElement('canvas');
    }
    activeLayerCanvasRef.current.width = project.width;
    activeLayerCanvasRef.current.height = project.height;
    previewCanvasRef.current.width = project.width;
    previewCanvasRef.current.height = project.height;
    tintCanvasRef.current.width = project.width;
    tintCanvasRef.current.height = project.height;
  }, [project.width, project.height]);

  // Fit canvas to container size on mount / project resize
  const resetView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const pad = showStatusBar ? 28 : 16;
    const availW = Math.max(200, el.clientWidth - pad * 2);
    const availH = Math.max(160, el.clientHeight - pad * 2);
    const scale = Math.min(availW / project.width, availH / project.height, 2.0);
    setZoom(Number(Math.max(0.2, scale).toFixed(2)));
    setPan({ x: 0, y: 0 });
  }, [project.width, project.height, showStatusBar]);

  useEffect(() => {
    resetView();
    const el = containerRef.current;
    const onResize = () => resetView();
    window.addEventListener('resize', onResize);

    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        resetView();
      });
      observer.observe(el);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [resetView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spaceHeldRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const renderComposite = useCallback(async () => {
    const disp = displayCanvasRef.current;
    if (!disp) return;
    const ctx = disp.getContext('2d');
    if (!ctx) return;

    const w = project.width;
    const h = project.height;
    if (disp.width !== w || disp.height !== h) {
      disp.width = w;
      disp.height = h;
    }

    // 1. Background / paper texture
    drawPaperBackground(ctx, w, h, project.backgroundColor, project.paperTexture);

    // 2. Onion skinning (only when paused / editing)
    if (!isPlaying && project.onionSkin.enabled) {
      const entries = computeOnionFrameIndices(
        displayFrameIndex,
        project.frames.length,
        project.onionSkin.beforeFrames,
        project.onionSkin.afterFrames,
        project.onionSkin.beforeOpacity,
        project.onionSkin.afterOpacity
      );
      const tintCanvas = tintCanvasRef.current;
      const tintCtx = tintCanvas?.getContext('2d');

      for (const entry of entries) {
        const onionFrame = project.frames[entry.index];
        if (!onionFrame || !tintCanvas || !tintCtx) continue;
        tintCtx.clearRect(0, 0, w, h);

        for (let i = project.layers.length - 1; i >= 0; i--) {
          const layer = project.layers[i];
          if (!layer.visible) continue;
          const url = onionFrame.layers[layer.id];
          if (!url) continue;
          try {
            const img = await loadImageCached(url);
            tintCtx.save();
            tintCtx.globalAlpha = layer.opacity;
            tintCtx.drawImage(img, 0, 0, w, h);
            tintCtx.restore();
          } catch {
            // Skip
          }
        }

        if (project.onionSkin.tintEnabled) {
          tintCtx.save();
          tintCtx.globalCompositeOperation = 'source-atop';
          tintCtx.fillStyle =
            entry.kind === 'before' ? project.onionSkin.beforeColor : project.onionSkin.afterColor;
          tintCtx.fillRect(0, 0, w, h);
          tintCtx.restore();
        }

        ctx.save();
        ctx.globalAlpha = entry.opacity;
        ctx.drawImage(tintCanvas, 0, 0);
        ctx.restore();
      }
    }

    // 3. Current frame layers (bottom to top)
    const frame = project.frames[displayFrameIndex];
    if (frame) {
      for (let i = project.layers.length - 1; i >= 0; i--) {
        const layer = project.layers[i];
        if (!layer.visible) continue;

        ctx.save();
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blendMode;

        if (!isPlaying && layer.id === project.activeLayerId && drawingRef.current.active && previewCanvasRef.current) {
          // Draw live active canvas (already holds in-progress stroke)
          ctx.drawImage(previewCanvasRef.current, 0, 0);
        } else {
          const url = frame.layers[layer.id];
          if (url) {
            try {
              const img = await loadImageCached(url);
              ctx.drawImage(img, 0, 0, w, h);
            } catch {
              // Skip
            }
          }
        }
        ctx.restore();
      }
    }

    // 4. Guides (Grid & Symmetry lines)
    if (!isPlaying) {
      if (showGrid) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 75, 114, 0.28)';
        ctx.lineWidth = Math.max(1, 1 / zoom);
        ctx.setLineDash([8, 8]);
        // Rule of thirds
        ctx.beginPath();
        ctx.moveTo(w / 3, 0);
        ctx.lineTo(w / 3, h);
        ctx.moveTo((2 * w) / 3, 0);
        ctx.lineTo((2 * w) / 3, h);
        ctx.moveTo(0, h / 3);
        ctx.lineTo(w, h / 3);
        ctx.moveTo(0, (2 * h) / 3);
        ctx.lineTo(w, (2 * h) / 3);
        ctx.stroke();
        ctx.restore();
      }

      if (symmetry !== 'none') {
        ctx.save();
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
        ctx.lineWidth = Math.max(1.5, 1.5 / zoom);
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        if (symmetry === 'vertical' || symmetry === 'quad') {
          ctx.moveTo(w / 2, 0);
          ctx.lineTo(w / 2, h);
        }
        if (symmetry === 'horizontal' || symmetry === 'quad') {
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (lassoPath && lassoPath.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#FF4B72';
        ctx.lineWidth = Math.max(2, 2 / zoom);
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(lassoPath[0].x, lassoPath[0].y);
        for (let i = 1; i < lassoPath.length; i++) {
          ctx.lineTo(lassoPath[i].x, lassoPath[i].y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [project, isPlaying, displayFrameIndex, showGrid, symmetry, lassoPath, zoom]);

  useEffect(() => {
    renderComposite();
  }, [renderComposite]);

  const loadActiveLayerIntoBuffer = useCallback(async () => {
    const buf = activeLayerCanvasRef.current;
    const prev = previewCanvasRef.current;
    if (!buf || !prev) return;
    const bCtx = buf.getContext('2d')!;
    const pCtx = prev.getContext('2d')!;
    bCtx.clearRect(0, 0, project.width, project.height);
    const frame = project.frames[project.activeFrameIndex];
    const url = frame?.layers[project.activeLayerId];
    if (url) {
      try {
        const img = await loadImageCached(url);
        bCtx.drawImage(img, 0, 0, project.width, project.height);
      } catch {
        // Blank
      }
    }
    pCtx.clearRect(0, 0, project.width, project.height);
    pCtx.drawImage(buf, 0, 0);
  }, [project.activeFrameIndex, project.activeLayerId, project.frames, project.height, project.width]);

  // Expose transform / selection methods to parent toolbar
  useEffect(() => {
    if (!canvasRefExternal) return;
    canvasRefExternal.current = {
      flipHorizontal: async () => {
        await loadActiveLayerIntoBuffer();
        const buf = activeLayerCanvasRef.current;
        if (!buf) return;
        const temp = document.createElement('canvas');
        temp.width = project.width;
        temp.height = project.height;
        const tCtx = temp.getContext('2d')!;
        tCtx.translate(project.width, 0);
        tCtx.scale(-1, 1);
        tCtx.drawImage(buf, 0, 0);
        onCommitLayerCanvas(temp.toDataURL('image/png'));
      },
      flipVertical: async () => {
        await loadActiveLayerIntoBuffer();
        const buf = activeLayerCanvasRef.current;
        if (!buf) return;
        const temp = document.createElement('canvas');
        temp.width = project.width;
        temp.height = project.height;
        const tCtx = temp.getContext('2d')!;
        tCtx.translate(0, project.height);
        tCtx.scale(1, -1);
        tCtx.drawImage(buf, 0, 0);
        onCommitLayerCanvas(temp.toDataURL('image/png'));
      },
      rotate90: async () => {
        await loadActiveLayerIntoBuffer();
        const buf = activeLayerCanvasRef.current;
        if (!buf) return;
        const temp = document.createElement('canvas');
        temp.width = project.width;
        temp.height = project.height;
        const tCtx = temp.getContext('2d')!;
        tCtx.translate(project.width / 2, project.height / 2);
        tCtx.rotate(Math.PI / 2);
        const scale = Math.min(project.width / project.height, project.height / project.width, 1);
        tCtx.scale(scale, scale);
        tCtx.drawImage(buf, -project.width / 2, -project.height / 2);
        onCommitLayerCanvas(temp.toDataURL('image/png'));
      },
      selectAll: () => {
        setLassoPath([
          { x: 12, y: 12, pressure: 0.5 },
          { x: project.width - 12, y: 12, pressure: 0.5 },
          { x: project.width - 12, y: project.height - 12, pressure: 0.5 },
          { x: 12, y: project.height - 12, pressure: 0.5 },
        ]);
      },
    };
  }, [canvasRefExternal, loadActiveLayerIntoBuffer, onCommitLayerCanvas, project.width, project.height]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * project.width;
    const y = ((e.clientY - rect.top) / rect.height) * project.height;
    return {
      x: Math.max(0, Math.min(project.width, x)),
      y: Math.max(0, Math.min(project.height, y)),
      pressure: e.pressure && e.pressure > 0 ? e.pressure : 0.5,
    };
  };

  const strokeSegment = (ctx: CanvasRenderingContext2D, from: Point, to: Point, isEraser: boolean) => {
    renderBrushSegment(
      ctx,
      from,
      to,
      project.width,
      project.height,
      brushSettings,
      isEraser,
      symmetry
    );
  };

  const drawShape = (ctx: CanvasRenderingContext2D, start: Point, end: Point) => {
    renderShapePrimitive(
      ctx,
      brushSettings.shapeType,
      start,
      end,
      project.width,
      project.height,
      brushSettings,
      { symmetry }
    );
  };

  const activeLayer = project.layers.find((l) => l.id === project.activeLayerId);

  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPlaying) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    // Panning with middle button or Space + drag
    if (e.button === 1 || spaceHeldRef.current) {
      drawingRef.current.isPanning = true;
      drawingRef.current.panStart = {
        x: e.clientX,
        y: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      return;
    }

    if (activeLayer?.locked) return;

    const pt = getCanvasPoint(e);

    if (activeTool === 'eyedropper') {
      const disp = displayCanvasRef.current;
      if (disp) {
        const ctx = disp.getContext('2d');
        const px = ctx?.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
        if (px) onPickColor(rgbaToHex(px[0], px[1], px[2]));
      }
      return;
    }

    if (activeTool === 'text') {
      setTextInput({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    await loadActiveLayerIntoBuffer();

    if (activeTool === 'fill') {
      const buf = activeLayerCanvasRef.current;
      if (!buf) return;
      const ctx = buf.getContext('2d')!;
      const changed = applyFloodFillOnContext(
        ctx,
        project.width,
        project.height,
        pt.x,
        pt.y,
        brushSettings.color,
        brushSettings.opacity,
        brushSettings.fillTolerance
      );
      if (changed > 0) {
        onCommitLayerCanvas(buf.toDataURL('image/png'));
      }
      return;
    }

    if (activeTool === 'transform') {
      const snap = document.createElement('canvas');
      snap.width = project.width;
      snap.height = project.height;
      if (activeLayerCanvasRef.current) {
        snap.getContext('2d')!.drawImage(activeLayerCanvasRef.current, 0, 0);
      }
      drawingRef.current.active = true;
      drawingRef.current.dragLayerStart = { x: pt.x, y: pt.y };
      drawingRef.current.dragSnapshot = snap;
      return;
    }

    if (activeTool === 'lasso') {
      drawingRef.current.active = true;
      drawingRef.current.points = [pt];
      setLassoPath([pt]);
      return;
    }

    drawingRef.current.active = true;
    drawingRef.current.startPoint = pt;
    drawingRef.current.points = [pt];

    if (activeTool === 'brush' || activeTool === 'eraser') {
      const pCtx = previewCanvasRef.current?.getContext('2d');
      if (pCtx) {
        strokeSegment(pCtx, pt, { ...pt, x: pt.x + 0.1, y: pt.y + 0.1 }, activeTool === 'eraser');
        renderComposite();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current.isPanning) {
      setPan({
        x: drawingRef.current.panStart.origX + (e.clientX - drawingRef.current.panStart.x),
        y: drawingRef.current.panStart.origY + (e.clientY - drawingRef.current.panStart.y),
      });
      return;
    }
    if (!drawingRef.current.active) return;

    const pt = getCanvasPoint(e);

    if (activeTool === 'transform' && drawingRef.current.dragLayerStart && drawingRef.current.dragSnapshot) {
      const dx = pt.x - drawingRef.current.dragLayerStart.x;
      const dy = pt.y - drawingRef.current.dragLayerStart.y;
      const pCtx = previewCanvasRef.current?.getContext('2d');
      if (pCtx) {
        pCtx.clearRect(0, 0, project.width, project.height);
        pCtx.drawImage(drawingRef.current.dragSnapshot, dx, dy);
        renderComposite();
      }
      return;
    }

    if (activeTool === 'lasso') {
      drawingRef.current.points.push(pt);
      setLassoPath([...drawingRef.current.points]);
      return;
    }

    if (activeTool === 'shape') {
      const pCtx = previewCanvasRef.current?.getContext('2d');
      if (pCtx && activeLayerCanvasRef.current) {
        pCtx.clearRect(0, 0, project.width, project.height);
        pCtx.drawImage(activeLayerCanvasRef.current, 0, 0);
        drawShape(pCtx, drawingRef.current.startPoint, pt);
        renderComposite();
      }
      return;
    }

    if (activeTool === 'brush' || activeTool === 'eraser') {
      const pts = drawingRef.current.points;
      const prevPt = pts[pts.length - 1];
      const smooth = Math.max(0, Math.min(0.85, brushSettings.smoothing * 0.7));
      const smoothedPt: Point = {
        x: prevPt.x * smooth + pt.x * (1 - smooth),
        y: prevPt.y * smooth + pt.y * (1 - smooth),
        pressure: pt.pressure,
      };
      pts.push(smoothedPt);
      const pCtx = previewCanvasRef.current?.getContext('2d');
      if (pCtx) {
        strokeSegment(pCtx, prevPt, smoothedPt, activeTool === 'eraser');
        renderComposite();
      }
    }
  };

  const handlePointerUp = () => {
    if (drawingRef.current.isPanning) {
      drawingRef.current.isPanning = false;
      return;
    }
    if (!drawingRef.current.active) return;
    drawingRef.current.active = false;

    if (activeTool === 'lasso') {
      return;
    }

    const prev = previewCanvasRef.current;
    if (prev) {
      onCommitLayerCanvas(prev.toDataURL('image/png'));
    }
    drawingRef.current.dragLayerStart = null;
    drawingRef.current.dragSnapshot = null;
  };

  const handleCommitText = async () => {
    if (!textInput || !textInput.value.trim()) {
      setTextInput(null);
      return;
    }
    await loadActiveLayerIntoBuffer();
    const buf = activeLayerCanvasRef.current;
    if (!buf) return;
    const ctx = buf.getContext('2d')!;
    renderTextPrimitive(ctx, textInput.value, textInput.x, textInput.y, brushSettings);
    onCommitLayerCanvas(buf.toDataURL('image/png'));
    setTextInput(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      setZoom((z) => Number(Math.max(0.25, Math.min(3.5, z + delta)).toFixed(2)));
    }
  };

  const cursorClass =
    activeTool === 'transform'
      ? 'cursor-move'
      : activeTool === 'eyedropper'
        ? 'cursor-crosshair'
        : activeTool === 'text'
          ? 'cursor-text'
          : activeTool === 'fill'
            ? 'cursor-cell'
            : 'cursor-crosshair';

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#F6F6F8] select-none">
      {/* 100% unobstructed canvas preview stage */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3"
      >
        <div
          className="relative shadow-[0_6px_30px_rgba(30,30,36,0.08)] border border-zinc-300/80 transition-transform duration-75"
          style={{
            width: project.width * zoom,
            height: project.height * zoom,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
          }}
        >
          <canvas
            ref={displayCanvasRef}
            data-testid="animation-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`block h-full w-full touch-none ${
              project.paperTexture === 'transparent' ? 'checkerboard-bg' : ''
            } ${isPlaying ? 'cursor-default' : cursorClass}`}
          />

          {textInput && (
            <div
              className="absolute z-20 flex items-center gap-1.5 rounded-xl border border-[#FF4B72] bg-white p-1.5 shadow-lg"
              style={{
                left: `${(textInput.x / project.width) * 100}%`,
                top: `${(textInput.y / project.height) * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <input
                type="text"
                autoFocus
                value={textInput.value}
                onChange={(e) => setTextInput({ ...textInput, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCommitText();
                  if (e.key === 'Escape') setTextInput(null);
                }}
                placeholder="اكتب النص..."
                className="h-8 w-44 rounded-lg bg-zinc-50 px-2.5 text-sm outline-none"
              />
              <button
                type="button"
                onClick={handleCommitText}
                className="h-8 rounded-lg bg-[#FF4B72] px-3 text-xs font-semibold text-white"
              >
                إضافة
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Slim inline canvas status & zoom bar seated BELOW the preview surface (never covering it) */}
      {showStatusBar && (
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 px-3 pb-1 text-xs">
          <div className="min-w-0 truncate">
            {activeLayer?.locked && !isPlaying ? (
              <span className="font-medium text-amber-700">
                الطبقة الحالية ({activeLayer.name}) مقفلة — افتح القفل للرسم عليها
              </span>
            ) : (
              <span className="text-zinc-500">
                {activeLayer?.name ?? 'ink'} · إطار {displayFrameIndex + 1} من {project.frames.length}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-white/90 px-1 py-0.5 border border-zinc-200/80">
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.max(0.25, z - 0.15).toFixed(2)))}
              aria-label="تصغير اللوحة"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span
              dir="ltr"
              className="min-w-[40px] text-center font-mono text-[11px] font-medium text-zinc-600 tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.min(3.5, z + 0.15).toFixed(2)))}
              aria-label="تكبير اللوحة"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="إعادة ضبط العرض"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
