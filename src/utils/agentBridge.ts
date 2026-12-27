import {
  AnimationProject,
  BlendMode,
  BrushSettings,
  BrushStyle,
  DEFAULT_BRUSH_SETTINGS,
  OnionSkinSettings,
  PaperTexture,
  ShapeType,
  StudioMode,
  SymmetryMode,
  ToolType,
} from '../types/animation';
import {
  addFrameAfter,
  addLayer,
  clearAllLayersInFrame,
  clearLayerFrame,
  createProject,
  deleteFrameAt,
  deleteLayer,
  duplicateFrameAt,
  duplicateLayer,
  NewProjectInput,
  renameLayer,
  reorderFrame,
  reorderLayer,
  setFrameHold,
  setFrameNote,
  setLayerFrameData,
  toggleLayerLock,
  toggleLayerVisibility,
  updateLayer,
  updateProjectMeta,
} from './projectOps';
import { clampFps, computeOnionFrameIndices, expandFramesWithHold } from './timecode';
import {
  exportProjectAsGif,
  exportProjectAsSpriteSheet,
  loadImageCached,
  renderFrameToCanvas,
  triggerDownload,
} from './canvasRender';
import {
  applyFloodFillOnContext,
  DrawPathOptions,
  DrawPolygonOptions,
  DrawShapeOptions,
  DrawStrokeOptions,
  DrawTextOptions,
  renderBrushStroke,
  renderPolygonPrimitive,
  renderShapePrimitive,
  renderSvgPath,
  renderTextPrimitive,
  sampleCubicBezier,
  sampleQuadraticBezier,
  StrokePoint,
} from './drawingEngine';
import {
  compareRgbaBuffers,
  computeLayerBounds,
  EasingType,
  FrameComparisonStats,
  interpolateTransform,
  LayerBounds,
  LayerTransformSpec,
} from './frameAnalysis';

export interface AgentTargetOptions {
  frameIndex?: number;
  layerId?: string;
  /** If false, skips pushing to undo stack (default true) */
  pushUndo?: boolean;
}

export interface AgentBatchCommand {
  op:
    | 'stroke'
    | 'curve'
    | 'path'
    | 'shape'
    | 'polygon'
    | 'fill'
    | 'text'
    | 'erase'
    | 'clearLayer'
    | 'clearFrame'
    | 'transformLayer'
    | 'setBrush'
    | 'setSymmetry'
    | 'selectFrame'
    | 'selectLayer'
    | 'addFrame'
    | 'duplicateFrame'
    | 'setFrameMeta'
    | 'copyLayerBetweenFrames';
  [key: string]: unknown;
}

export interface AgentHostAdapter {
  getProjects: () => AnimationProject[];
  getActiveProject: () => AnimationProject | null;
  setActiveProjectId: (id: string | null) => void;
  upsertProject: (project: AnimationProject, options?: { open?: boolean; pushUndo?: boolean }) => void;
  deleteProject: (id: string) => void;
  enterWorkspace: () => void;
  getUndoCount: () => number;
  getRedoCount: () => number;
  undo: () => boolean;
  redo: () => boolean;
  getBrushSettings: () => BrushSettings;
  setBrushSettings: (patch: Partial<BrushSettings>) => void;
  getActiveTool: () => ToolType;
  setActiveTool: (tool: ToolType) => void;
  getSymmetry: () => SymmetryMode;
  setSymmetry: (mode: SymmetryMode) => void;
  getShowGrid: () => boolean;
  setShowGrid: (show: boolean) => void;
  getStudioMode: () => StudioMode;
  setStudioMode: (mode: StudioMode) => void;
  getIsPlaying: () => boolean;
  setPlaying: (playing: boolean, loop?: boolean) => void;
}

export interface RknAgentApi {
  version: string;
  describe: () => typeof AGENT_MANIFEST;
  enterStudio: () => { ok: true; activeProjectId: string | null };
  listProjects: () => Array<{
    id: string;
    name: string;
    width: number;
    height: number;
    fps: number;
    frameCount: number;
    layerCount: number;
    category?: string;
    updatedAt: number;
  }>;
  getState: () => Record<string, unknown>;
  createProject: (input: Partial<NewProjectInput> & { name: string }) => AnimationProject;
  openProject: (idOrName: string) => AnimationProject;
  deleteProject: (idOrName: string) => boolean;
  exitToHome: () => void;
  updateProjectSettings: (
    patch: Partial<Pick<AnimationProject, 'name' | 'fps' | 'backgroundColor' | 'paperTexture' | 'category'>>
  ) => AnimationProject;
  setOnionSkin: (patch: Partial<OnionSkinSettings>) => OnionSkinSettings;
  setFps: (fps: number) => number;
  setPaper: (texture: PaperTexture, backgroundColor?: string) => { paperTexture: PaperTexture; backgroundColor: string };
  setStudioMode: (mode: StudioMode) => StudioMode;
  setGrid: (show: boolean) => boolean;
  setSymmetry: (mode: SymmetryMode) => SymmetryMode;
  setTool: (tool: ToolType) => ToolType;
  setBrush: (patch: Partial<BrushSettings>) => BrushSettings;
  setPlayState: (playing: boolean, loop?: boolean) => boolean;
  undo: () => boolean;
  redo: () => boolean;

  // Layers
  addLayer: (name?: string) => { id: string; name: string };
  selectLayer: (idOrName: string) => { id: string; name: string };
  renameLayer: (idOrName: string, newName: string) => { id: string; name: string };
  duplicateLayer: (idOrName?: string) => { id: string; name: string };
  reorderLayer: (fromIndex: number, toIndex: number) => string[];
  setLayerProps: (
    idOrName: string,
    patch: Partial<{ visible: boolean; locked: boolean; opacity: number; blendMode: BlendMode }>
  ) => void;
  deleteLayer: (idOrName: string) => boolean;
  mergeLayerDown: (idOrName?: string) => Promise<boolean>;

  // Frames
  addFrame: (
    afterIndex?: number,
    options?: { copyPrevious?: boolean; note?: string; hold?: number }
  ) => { index: number; totalFrames: number };
  selectFrame: (index: number) => { index: number; totalFrames: number };
  duplicateFrame: (index?: number) => { index: number; totalFrames: number };
  deleteFrame: (index?: number) => { index: number; totalFrames: number };
  reorderFrame: (fromIndex: number, toIndex: number) => { index: number; totalFrames: number };
  setFrameMeta: (index: number, meta: { note?: string; hold?: number }) => { index: number; note?: string; hold: number };
  getPlaybackOrder: () => number[];

  // Drawing primitives (all respect target frameIndex/layerId & symmetry)
  drawStroke: (points: StrokePoint[], options?: DrawStrokeOptions & AgentTargetOptions) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  drawCurve: (
    controlPoints: StrokePoint[],
    options?: DrawStrokeOptions & AgentTargetOptions & { type?: 'cubic' | 'quadratic'; segments?: number }
  ) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  drawPath: (svgPathD: string, options?: DrawPathOptions & AgentTargetOptions) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  drawShape: (
    shapeType: ShapeType,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    options?: DrawShapeOptions & AgentTargetOptions
  ) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  drawPolygon: (points: StrokePoint[], options?: DrawPolygonOptions & AgentTargetOptions) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  fill: (
    x: number,
    y: number,
    options?: { color?: string; opacity?: number; tolerance?: number } & AgentTargetOptions
  ) => Promise<{ changedPixels: number; frameIndex: number; layerId: string }>;
  drawText: (text: string, x: number, y: number, options?: DrawTextOptions & AgentTargetOptions) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  erase: (points: StrokePoint[], size?: number, options?: AgentTargetOptions) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  drawImage: (
    dataUrl: string,
    rect?: { x: number; y: number; width?: number; height?: number; opacity?: number },
    options?: AgentTargetOptions
  ) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  transformLayer: (
    transform: LayerTransformSpec & { anchorX?: number; anchorY?: number },
    options?: AgentTargetOptions
  ) => Promise<{ ok: true; frameIndex: number; layerId: string }>;
  clearLayer: (frameIndex?: number, layerId?: string) => void;
  clearFrame: (frameIndex?: number) => void;
  batch: (commands: AgentBatchCommand[]) => Promise<{ executed: number; frameIndex: number; layerId: string; totalFrames: number }>;

  // Frame-to-frame coordination & continuity analysis
  copyLayerBetweenFrames: (params: {
    fromFrame: number;
    toFrame: number;
    layerId?: string;
    mode?: 'replace' | 'over' | 'under';
    offsetX?: number;
    offsetY?: number;
    scaleX?: number;
    scaleY?: number;
    rotateDeg?: number;
    opacity?: number;
  }) => Promise<{ ok: true; fromFrame: number; toFrame: number; layerId: string }>;
  getLayerBounds: (frameIndex?: number, layerId?: string, alphaThreshold?: number) => Promise<LayerBounds>;
  getFrameContext: (frameIndex?: number) => Promise<Record<string, unknown>>;
  compareFrames: (
    frameA: number,
    frameB: number,
    options?: { layerId?: string; includeDiffImage?: boolean; scale?: number }
  ) => Promise<FrameComparisonStats & { diffImageDataUrl?: string }>;
  createTweenFrames: (params: {
    fromFrame: number;
    toFrame: number;
    count: number;
    layerId?: string;
    mode?: 'crossfade' | 'transform';
    ease?: EasingType;
    fromTransform?: LayerTransformSpec;
    toTransform?: LayerTransformSpec;
  }) => Promise<{ insertedCount: number; totalFrames: number }>;
  snapshotFrame: (
    frameIndex?: number,
    options?: { includeBackground?: boolean; includeOnionSkin?: boolean; scale?: number; layerId?: string }
  ) => Promise<string>;
  generateContactSheet: (options?: {
    fromFrame?: number;
    toFrame?: number;
    columns?: number;
    includeBackground?: boolean;
    maxFrameWidth?: number;
  }) => Promise<{ dataUrl: string; width: number; height: number; frameIndices: number[] }>;

  // Export & serialization
  exportProjectJson: () => AnimationProject;
  importProjectJson: (project: AnimationProject) => AnimationProject;
  exportGif: (maxWidth?: number) => Promise<{ dataUrl: string; byteLength: number; mimeType: string }>;
  exportSpriteSheet: (columns?: number, includeBackground?: boolean) => Promise<{ dataUrl: string; width: number; height: number }>;
  download: (format: 'gif' | 'png' | 'spritesheet' | 'json') => Promise<void>;
}

export const AGENT_MANIFEST = {
  name: 'RKN Studio Agent Bridge',
  global: 'window.RKN_AGENT',
  version: '1.0.0',
  autostartUrlParam: '?autostart=1',
  docsPath: '/llms.txt',
  coordinateSystem: {
    origin: 'top-left (0, 0)',
    xAxis: 'increases right (0..width)',
    yAxis: 'increases down (0..height)',
    layerOrder: 'layers[0] is topmost visual layer; layers[length-1] is bottommost layer',
  },
  brushes: ['pen', 'pencil', 'marker', 'calligraphy', 'airbrush', 'spray'] as BrushStyle[],
  shapes: ['line', 'rect', 'ellipse', 'triangle', 'star', 'arrow'] as ShapeType[],
  tools: ['brush', 'transform', 'eraser', 'lasso', 'fill', 'text', 'shape', 'eyedropper'] as ToolType[],
  symmetryModes: ['none', 'vertical', 'horizontal', 'quad'] as SymmetryMode[],
  blendModes: ['source-over', 'multiply', 'screen', 'overlay'] as BlendMode[],
  paperTextures: ['paper', 'smooth', 'grid', 'dots', 'transparent'] as PaperTexture[],
  easingTypes: ['linear', 'easeIn', 'easeOut', 'easeInOut'] as EasingType[],
  recommendedWorkflow: [
    '1. Navigate to /?autostart=1 to bypass sign-in screen into Local Studio.',
    '2. Call window.RKN_AGENT.createProject({ name, width, height, fps, initialFrames }) or openProject(...).',
    '3. Organize artwork into layers (e.g., background, ink, highlights).',
    '4. Draw Frame 0 with batch()/drawStroke()/drawPath()/drawShape()/fill()/drawText().',
    '5. Call getFrameContext(idx) or snapshotFrame(idx, { includeOnionSkin: true }) to align Frame N+1 with Frame N.',
    '6. Use copyLayerBetweenFrames() + transformLayer() or createTweenFrames() for smooth continuity.',
    '7. Inspect the full motion arc with compareFrames(a, b, { includeDiffImage: true }) and generateContactSheet().',
    '8. Export final animation with exportGif(), exportSpriteSheet(), or exportProjectJson().',
  ],
};

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode blob as data URL.'));
    reader.readAsDataURL(blob);
  });
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

async function drawDataUrlIntoCtx(
  ctx: CanvasRenderingContext2D,
  dataUrl: string | undefined,
  w: number,
  h: number
): Promise<void> {
  if (!dataUrl) return;
  try {
    const img = await loadImageCached(dataUrl);
    ctx.drawImage(img, 0, 0, w, h);
  } catch {
    // Blank if image fails
  }
}

export function createRknAgentApi(adapter: AgentHostAdapter): RknAgentApi {
  const requireProject = (): AnimationProject => {
    adapter.enterWorkspace();
    const proj = adapter.getActiveProject();
    if (!proj) {
      throw new Error(
        'No active project. Call window.RKN_AGENT.createProject({ name }) or openProject(idOrName) first.'
      );
    }
    return proj;
  };

  const resolveLayerId = (proj: AnimationProject, idOrName?: string): string => {
    if (!idOrName) return proj.activeLayerId;
    const byId = proj.layers.find((l) => l.id === idOrName);
    if (byId) return byId.id;
    const lower = idOrName.toLowerCase();
    const byName = proj.layers.find((l) => l.name.toLowerCase() === lower);
    if (byName) return byName.id;
    throw new Error(`Layer not found: "${idOrName}". Available layers: ${proj.layers.map((l) => l.name).join(', ')}`);
  };

  const resolveFrameIndex = (proj: AnimationProject, frameIndex?: number): number => {
    const idx = typeof frameIndex === 'number' ? Math.round(frameIndex) : proj.activeFrameIndex;
    if (idx < 0 || idx >= proj.frames.length) {
      throw new Error(`Frame index out of range: ${idx} (valid 0..${proj.frames.length - 1}).`);
    }
    return idx;
  };

  const mutateLayerCanvas = async (
    options: AgentTargetOptions | undefined,
    drawFn: (ctx: CanvasRenderingContext2D, proj: AnimationProject, frameIndex: number, layerId: string) => void | Promise<void>
  ): Promise<{ ok: true; frameIndex: number; layerId: string }> => {
    const proj = requireProject();
    const frameIndex = resolveFrameIndex(proj, options?.frameIndex);
    const layerId = resolveLayerId(proj, options?.layerId);
    const [canvas, ctx] = createCanvas(proj.width, proj.height);
    await drawDataUrlIntoCtx(ctx, proj.frames[frameIndex].layers[layerId], proj.width, proj.height);
    await drawFn(ctx, proj, frameIndex, layerId);
    const dataUrl = canvas.toDataURL('image/png');
    const next = setLayerFrameData(proj, frameIndex, layerId, dataUrl);
    adapter.upsertProject(next, { pushUndo: options?.pushUndo ?? true });
    return { ok: true, frameIndex, layerId };
  };

  const applyTransformToCanvas = (
    source: HTMLCanvasElement,
    width: number,
    height: number,
    transform: LayerTransformSpec & { anchorX?: number; anchorY?: number }
  ): HTMLCanvasElement => {
    const [dest, dCtx] = createCanvas(width, height);
    const ax = transform.anchorX ?? width / 2;
    const ay = transform.anchorY ?? height / 2;
    const sx = (transform.scaleX ?? 1) * (transform.flipH ? -1 : 1);
    const sy = (transform.scaleY ?? 1) * (transform.flipV ? -1 : 1);
    const rad = ((transform.rotateDeg ?? 0) * Math.PI) / 180;

    dCtx.save();
    dCtx.globalAlpha = Math.max(0, Math.min(1, transform.opacity ?? 1));
    dCtx.translate(ax + (transform.dx ?? 0), ay + (transform.dy ?? 0));
    if (rad !== 0) dCtx.rotate(rad);
    if (sx !== 1 || sy !== 1) dCtx.scale(sx, sy);
    dCtx.drawImage(source, -ax, -ay);
    dCtx.restore();
    return dest;
  };

  const api: RknAgentApi = {
    version: AGENT_MANIFEST.version,
    describe: () => AGENT_MANIFEST,

    enterStudio: () => {
      adapter.enterWorkspace();
      return { ok: true, activeProjectId: adapter.getActiveProject()?.id ?? null };
    },

    listProjects: () => {
      adapter.enterWorkspace();
      return adapter.getProjects().map((p) => ({
        id: p.id,
        name: p.name,
        width: p.width,
        height: p.height,
        fps: p.fps,
        frameCount: p.frames.length,
        layerCount: p.layers.length,
        category: p.category,
        updatedAt: p.updatedAt,
      }));
    },

    getState: () => {
      const proj = adapter.getActiveProject();
      return {
        version: AGENT_MANIFEST.version,
        studioMode: adapter.getStudioMode(),
        activeTool: adapter.getActiveTool(),
        brushSettings: { ...adapter.getBrushSettings() },
        symmetry: adapter.getSymmetry(),
        showGrid: adapter.getShowGrid(),
        isPlaying: adapter.getIsPlaying(),
        undoDepth: adapter.getUndoCount(),
        redoDepth: adapter.getRedoCount(),
        projectCount: adapter.getProjects().length,
        activeProject: proj
          ? {
              id: proj.id,
              name: proj.name,
              width: proj.width,
              height: proj.height,
              fps: proj.fps,
              backgroundColor: proj.backgroundColor,
              paperTexture: proj.paperTexture,
              category: proj.category,
              activeFrameIndex: proj.activeFrameIndex,
              activeLayerId: proj.activeLayerId,
              onionSkin: { ...proj.onionSkin },
              layers: proj.layers.map((l, index) => ({ ...l, index })),
              frames: proj.frames.map((f, index) => {
                const layersPresent = Object.keys(f.layers).filter((k) => Boolean(f.layers[k]));
                return {
                  index,
                  id: f.id,
                  hold: f.hold ?? 1,
                  note: f.note ?? '',
                  hasDrawing: layersPresent.length > 0,
                  layersPresent,
                };
              }),
            }
          : null,
      };
    },

    createProject: (input) => {
      adapter.enterWorkspace();
      const created = createProject({
        name: input.name?.trim() || 'مشروع جديد',
        width: input.width ?? 960,
        height: input.height ?? 540,
        fps: input.fps ?? 12,
        backgroundColor: input.backgroundColor ?? '#FBFBFB',
        paperTexture: input.paperTexture ?? 'paper',
        initialFrames: input.initialFrames ?? 1,
        category: input.category ?? 'رسوم متحركة',
      });
      adapter.upsertProject(created, { open: true, pushUndo: false });
      return created;
    },

    openProject: (idOrName) => {
      adapter.enterWorkspace();
      const list = adapter.getProjects();
      const lower = idOrName.toLowerCase();
      const found =
        list.find((p) => p.id === idOrName) ??
        list.find((p) => p.name.toLowerCase() === lower) ??
        list.find((p) => p.name.toLowerCase().includes(lower));
      if (!found) {
        throw new Error(`Project not found: "${idOrName}".`);
      }
      adapter.setActiveProjectId(found.id);
      return found;
    },

    deleteProject: (idOrName) => {
      const list = adapter.getProjects();
      const lower = idOrName.toLowerCase();
      const found = list.find((p) => p.id === idOrName || p.name.toLowerCase() === lower);
      if (!found) return false;
      adapter.deleteProject(found.id);
      return true;
    },

    exitToHome: () => {
      adapter.setPlaying(false);
      adapter.setActiveProjectId(null);
    },

    updateProjectSettings: (patch) => {
      const proj = requireProject();
      const next = updateProjectMeta(proj, patch);
      adapter.upsertProject(next, { pushUndo: false });
      return next;
    },

    setOnionSkin: (patch) => {
      const proj = requireProject();
      const nextOnion: OnionSkinSettings = { ...proj.onionSkin, ...patch };
      adapter.upsertProject({ ...proj, onionSkin: nextOnion, updatedAt: Date.now() }, { pushUndo: false });
      return nextOnion;
    },

    setFps: (fps) => {
      const proj = requireProject();
      const nextFps = clampFps(fps);
      adapter.upsertProject({ ...proj, fps: nextFps, updatedAt: Date.now() }, { pushUndo: false });
      return nextFps;
    },

    setPaper: (texture, backgroundColor) => {
      const proj = requireProject();
      const nextBg = backgroundColor ?? proj.backgroundColor;
      adapter.upsertProject(
        { ...proj, paperTexture: texture, backgroundColor: nextBg, updatedAt: Date.now() },
        { pushUndo: false }
      );
      return { paperTexture: texture, backgroundColor: nextBg };
    },

    setStudioMode: (mode) => {
      adapter.setStudioMode(mode);
      return mode;
    },

    setGrid: (show) => {
      adapter.setShowGrid(Boolean(show));
      return Boolean(show);
    },

    setSymmetry: (mode) => {
      adapter.setSymmetry(mode);
      return mode;
    },

    setTool: (tool) => {
      adapter.setActiveTool(tool);
      return tool;
    },

    setBrush: (patch) => {
      adapter.setBrushSettings(patch);
      return { ...adapter.getBrushSettings() };
    },

    setPlayState: (playing, loop) => {
      adapter.setPlaying(Boolean(playing), loop);
      return Boolean(playing);
    },

    undo: () => adapter.undo(),
    redo: () => adapter.redo(),

    // Layers
    addLayer: (name) => {
      const proj = requireProject();
      const next = addLayer(proj, name);
      adapter.upsertProject(next, { pushUndo: true });
      const created = next.layers[next.layers.length - 1];
      return { id: created.id, name: created.name };
    },

    selectLayer: (idOrName) => {
      const proj = requireProject();
      const id = resolveLayerId(proj, idOrName);
      const layer = proj.layers.find((l) => l.id === id)!;
      adapter.upsertProject({ ...proj, activeLayerId: id }, { pushUndo: false });
      return { id: layer.id, name: layer.name };
    },

    renameLayer: (idOrName, newName) => {
      const proj = requireProject();
      const id = resolveLayerId(proj, idOrName);
      const next = renameLayer(proj, id, newName);
      adapter.upsertProject(next, { pushUndo: false });
      const layer = next.layers.find((l) => l.id === id)!;
      return { id: layer.id, name: layer.name };
    },

    duplicateLayer: (idOrName) => {
      const proj = requireProject();
      const id = resolveLayerId(proj, idOrName);
      const next = duplicateLayer(proj, id);
      adapter.upsertProject(next, { pushUndo: true });
      const created = next.layers.find((l) => l.id === next.activeLayerId)!;
      return { id: created.id, name: created.name };
    },

    reorderLayer: (fromIndex, toIndex) => {
      const proj = requireProject();
      const next = reorderLayer(proj, fromIndex, toIndex);
      adapter.upsertProject(next, { pushUndo: true });
      return next.layers.map((l) => l.name);
    },

    setLayerProps: (idOrName, patch) => {
      const proj = requireProject();
      const id = resolveLayerId(proj, idOrName);
      const next = updateLayer(proj, id, patch);
      adapter.upsertProject(next, { pushUndo: false });
    },

    deleteLayer: (idOrName) => {
      const proj = requireProject();
      if (proj.layers.length <= 1) return false;
      const id = resolveLayerId(proj, idOrName);
      const next = deleteLayer(proj, id);
      adapter.upsertProject(next, { pushUndo: true });
      return next.layers.length < proj.layers.length;
    },

    mergeLayerDown: async (idOrName) => {
      const proj = requireProject();
      const id = resolveLayerId(proj, idOrName);
      const idx = proj.layers.findIndex((l) => l.id === id);
      if (idx < 0 || idx >= proj.layers.length - 1) return false;
      const upper = proj.layers[idx];
      const lower = proj.layers[idx + 1];

      const nextFrames = [];
      for (const frame of proj.frames) {
        const upUrl = frame.layers[upper.id];
        const loUrl = frame.layers[lower.id];
        if (!upUrl && !loUrl) {
          nextFrames.push(frame);
          continue;
        }
        const [c, ctx] = createCanvas(proj.width, proj.height);
        if (loUrl) {
          await drawDataUrlIntoCtx(ctx, loUrl, proj.width, proj.height);
        }
        if (upUrl && upper.visible) {
          ctx.save();
          ctx.globalAlpha = upper.opacity;
          ctx.globalCompositeOperation = upper.blendMode;
          await drawDataUrlIntoCtx(ctx, upUrl, proj.width, proj.height);
          ctx.restore();
        }
        const nextMap = { ...frame.layers };
        delete nextMap[upper.id];
        nextMap[lower.id] = c.toDataURL('image/png');
        nextFrames.push({ ...frame, layers: nextMap });
      }
      const nextLayers = proj.layers.filter((l) => l.id !== upper.id);
      adapter.upsertProject(
        {
          ...proj,
          layers: nextLayers,
          frames: nextFrames,
          activeLayerId: lower.id,
          updatedAt: Date.now(),
        },
        { pushUndo: true }
      );
      return true;
    },

    // Frames
    addFrame: (afterIndex, options) => {
      const proj = requireProject();
      const anchor = typeof afterIndex === 'number' ? Math.max(-1, Math.min(proj.frames.length - 1, afterIndex)) : proj.activeFrameIndex;
      const copyLayers = options?.copyPrevious && proj.frames[anchor] ? proj.frames[anchor].layers : undefined;
      let next = addFrameAfter(proj, anchor, copyLayers);
      if (options?.note !== undefined) next = setFrameNote(next, next.activeFrameIndex, options.note);
      if (options?.hold !== undefined) next = setFrameHold(next, next.activeFrameIndex, options.hold);
      adapter.upsertProject(next, { pushUndo: true });
      return { index: next.activeFrameIndex, totalFrames: next.frames.length };
    },

    selectFrame: (index) => {
      const proj = requireProject();
      adapter.setPlaying(false);
      const clamped = resolveFrameIndex(proj, index);
      adapter.upsertProject({ ...proj, activeFrameIndex: clamped }, { pushUndo: false });
      return { index: clamped, totalFrames: proj.frames.length };
    },

    duplicateFrame: (index) => {
      const proj = requireProject();
      const target = resolveFrameIndex(proj, index);
      const next = duplicateFrameAt(proj, target);
      adapter.upsertProject(next, { pushUndo: true });
      return { index: next.activeFrameIndex, totalFrames: next.frames.length };
    },

    deleteFrame: (index) => {
      const proj = requireProject();
      const target = resolveFrameIndex(proj, index);
      const next = deleteFrameAt(proj, target);
      adapter.upsertProject(next, { pushUndo: true });
      return { index: next.activeFrameIndex, totalFrames: next.frames.length };
    },

    reorderFrame: (fromIndex, toIndex) => {
      const proj = requireProject();
      const next = reorderFrame(proj, fromIndex, toIndex);
      adapter.upsertProject(next, { pushUndo: true });
      return { index: next.activeFrameIndex, totalFrames: next.frames.length };
    },

    setFrameMeta: (index, meta) => {
      let proj = requireProject();
      const target = resolveFrameIndex(proj, index);
      if (meta.note !== undefined) proj = setFrameNote(proj, target, meta.note);
      if (meta.hold !== undefined) proj = setFrameHold(proj, target, meta.hold);
      adapter.upsertProject(proj, { pushUndo: false });
      return {
        index: target,
        note: proj.frames[target].note,
        hold: proj.frames[target].hold ?? 1,
      };
    },

    getPlaybackOrder: () => {
      const proj = requireProject();
      return expandFramesWithHold(proj.frames);
    },

    // Drawing primitives
    drawStroke: (points, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        renderBrushStroke(ctx, points, proj.width, proj.height, adapter.getBrushSettings(), {
          ...options,
          symmetry: options?.symmetry ?? adapter.getSymmetry(),
        });
      }),

    drawCurve: (controlPoints, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        if (!controlPoints || controlPoints.length < 3) return;
        const segments = options?.segments ?? 24;
        const curveType = options?.type ?? (controlPoints.length >= 4 ? 'cubic' : 'quadratic');
        const sampled: StrokePoint[] =
          curveType === 'cubic' && controlPoints.length >= 4
            ? sampleCubicBezier(controlPoints[0], controlPoints[1], controlPoints[2], controlPoints[3], segments)
            : sampleQuadraticBezier(controlPoints[0], controlPoints[1], controlPoints[2], segments);
        renderBrushStroke(ctx, sampled, proj.width, proj.height, adapter.getBrushSettings(), {
          ...options,
          symmetry: options?.symmetry ?? adapter.getSymmetry(),
        });
      }),

    drawPath: (svgPathD, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        renderSvgPath(ctx, svgPathD, proj.width, proj.height, adapter.getBrushSettings(), {
          ...options,
          symmetry: options?.symmetry ?? adapter.getSymmetry(),
        });
      }),

    drawShape: (shapeType, x1, y1, x2, y2, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        renderShapePrimitive(
          ctx,
          shapeType,
          { x: x1, y: y1 },
          { x: x2, y: y2 },
          proj.width,
          proj.height,
          adapter.getBrushSettings(),
          {
            ...options,
            symmetry: options?.symmetry ?? adapter.getSymmetry(),
          }
        );
      }),

    drawPolygon: (points, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        renderPolygonPrimitive(ctx, points, proj.width, proj.height, adapter.getBrushSettings(), {
          ...options,
          symmetry: options?.symmetry ?? adapter.getSymmetry(),
        });
      }),

    fill: async (x, y, options) => {
      const proj = requireProject();
      const frameIndex = resolveFrameIndex(proj, options?.frameIndex);
      const layerId = resolveLayerId(proj, options?.layerId);
      const [canvas, ctx] = createCanvas(proj.width, proj.height);
      await drawDataUrlIntoCtx(ctx, proj.frames[frameIndex].layers[layerId], proj.width, proj.height);
      const brush = adapter.getBrushSettings();
      const changedPixels = applyFloodFillOnContext(
        ctx,
        proj.width,
        proj.height,
        x,
        y,
        options?.color ?? brush.color,
        options?.opacity ?? brush.opacity,
        options?.tolerance ?? brush.fillTolerance
      );
      if (changedPixels > 0) {
        const next = setLayerFrameData(proj, frameIndex, layerId, canvas.toDataURL('image/png'));
        adapter.upsertProject(next, { pushUndo: options?.pushUndo ?? true });
      }
      return { changedPixels, frameIndex, layerId };
    },

    drawText: (text, x, y, options) =>
      mutateLayerCanvas(options, (ctx) => {
        renderTextPrimitive(ctx, text, x, y, adapter.getBrushSettings(), options);
      }),

    erase: (points, size, options) =>
      mutateLayerCanvas(options, (ctx, proj) => {
        const brush = adapter.getBrushSettings();
        renderBrushStroke(ctx, points, proj.width, proj.height, brush, {
          isEraser: true,
          brush: { eraserSize: size ?? brush.eraserSize },
          symmetry: adapter.getSymmetry(),
        });
      }),

    drawImage: (dataUrl, rect, options) =>
      mutateLayerCanvas(options, async (ctx, proj) => {
        const img = await loadImageCached(dataUrl);
        const x = rect?.x ?? 0;
        const y = rect?.y ?? 0;
        const w = rect?.width ?? proj.width;
        const h = rect?.height ?? proj.height;
        ctx.save();
        ctx.globalAlpha = rect?.opacity ?? 1;
        ctx.drawImage(img, x, y, w, h);
        ctx.restore();
      }),

    transformLayer: async (transform, options) => {
      const proj = requireProject();
      const frameIndex = resolveFrameIndex(proj, options?.frameIndex);
      const layerId = resolveLayerId(proj, options?.layerId);
      const [src, sCtx] = createCanvas(proj.width, proj.height);
      await drawDataUrlIntoCtx(sCtx, proj.frames[frameIndex].layers[layerId], proj.width, proj.height);
      const transformed = applyTransformToCanvas(src, proj.width, proj.height, transform);
      const next = setLayerFrameData(proj, frameIndex, layerId, transformed.toDataURL('image/png'));
      adapter.upsertProject(next, { pushUndo: options?.pushUndo ?? true });
      return { ok: true, frameIndex, layerId };
    },

    clearLayer: (frameIndex, layerId) => {
      const proj = requireProject();
      const fi = resolveFrameIndex(proj, frameIndex);
      const li = resolveLayerId(proj, layerId);
      adapter.upsertProject(clearLayerFrame(proj, fi, li), { pushUndo: true });
    },

    clearFrame: (frameIndex) => {
      const proj = requireProject();
      const fi = resolveFrameIndex(proj, frameIndex);
      adapter.upsertProject(clearAllLayersInFrame(proj, fi), { pushUndo: true });
    },

    batch: async (commands) => {
      let proj = requireProject();
      const canvasCache = new Map<string, HTMLCanvasElement>();
      const dirtyKeys = new Set<string>();
      const keyOf = (fi: number, li: string) => `${fi}::${li}`;

      const getCanvas = async (fi: number, li: string): Promise<[HTMLCanvasElement, CanvasRenderingContext2D]> => {
        const k = keyOf(fi, li);
        const existing = canvasCache.get(k);
        if (existing) return [existing, existing.getContext('2d')!];
        const [c, ctx] = createCanvas(proj.width, proj.height);
        await drawDataUrlIntoCtx(ctx, proj.frames[fi]?.layers[li], proj.width, proj.height);
        canvasCache.set(k, c);
        return [c, ctx];
      };

      const flushDirty = () => {
        for (const k of dirtyKeys) {
          const [fiStr, li] = k.split('::');
          const fi = Number(fiStr);
          const c = canvasCache.get(k);
          if (c && proj.frames[fi]) {
            proj = setLayerFrameData(proj, fi, li, c.toDataURL('image/png'));
          }
        }
        dirtyKeys.clear();
      };

      let workingBrush: BrushSettings = { ...adapter.getBrushSettings() };
      let workingSymmetry: SymmetryMode = adapter.getSymmetry();
      let executed = 0;

      for (const raw of commands) {
        const fi = typeof raw.frameIndex === 'number' ? resolveFrameIndex(proj, raw.frameIndex) : proj.activeFrameIndex;
        const li = typeof raw.layerId === 'string' ? resolveLayerId(proj, raw.layerId) : proj.activeLayerId;

        switch (raw.op) {
          case 'setBrush': {
            const patch = (raw.brush ?? raw) as Partial<BrushSettings>;
            workingBrush = { ...workingBrush, ...patch };
            adapter.setBrushSettings(patch);
            break;
          }
          case 'setSymmetry': {
            const mode = (raw.mode ?? 'none') as SymmetryMode;
            workingSymmetry = mode;
            adapter.setSymmetry(mode);
            break;
          }
          case 'selectFrame': {
            const target = resolveFrameIndex(proj, raw.index as number);
            proj = { ...proj, activeFrameIndex: target };
            break;
          }
          case 'selectLayer': {
            const targetId = resolveLayerId(proj, (raw.idOrName ?? raw.name ?? raw.layerId) as string);
            proj = { ...proj, activeLayerId: targetId };
            break;
          }
          case 'addFrame': {
            flushDirty();
            canvasCache.clear();
            const anchor = typeof raw.afterIndex === 'number' ? raw.afterIndex : proj.activeFrameIndex;
            const copyLayers = raw.copyPrevious && proj.frames[anchor] ? proj.frames[anchor].layers : undefined;
            proj = addFrameAfter(proj, anchor, copyLayers);
            if (typeof raw.note === 'string') proj = setFrameNote(proj, proj.activeFrameIndex, raw.note);
            if (typeof raw.hold === 'number') proj = setFrameHold(proj, proj.activeFrameIndex, raw.hold);
            break;
          }
          case 'duplicateFrame': {
            flushDirty();
            canvasCache.clear();
            const target = typeof raw.index === 'number' ? resolveFrameIndex(proj, raw.index) : proj.activeFrameIndex;
            proj = duplicateFrameAt(proj, target);
            break;
          }
          case 'setFrameMeta': {
            const target = typeof raw.index === 'number' ? resolveFrameIndex(proj, raw.index) : fi;
            if (typeof raw.note === 'string') proj = setFrameNote(proj, target, raw.note);
            if (typeof raw.hold === 'number') proj = setFrameHold(proj, target, raw.hold);
            break;
          }
          case 'stroke': {
            const [, ctx] = await getCanvas(fi, li);
            renderBrushStroke(ctx, (raw.points as StrokePoint[]) ?? [], proj.width, proj.height, workingBrush, {
              brush: raw.brush as Partial<BrushSettings> | undefined,
              symmetry: (raw.symmetry as SymmetryMode | undefined) ?? workingSymmetry,
              smoothing: raw.smoothing as number | undefined,
              seed: raw.seed as number | undefined,
            });
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'curve': {
            const [, ctx] = await getCanvas(fi, li);
            const cps = (raw.controlPoints as StrokePoint[]) ?? [];
            if (cps.length >= 3) {
              const segs = (raw.segments as number) ?? 24;
              const sampled =
                (raw.type === 'cubic' || cps.length >= 4)
                  ? sampleCubicBezier(cps[0], cps[1], cps[2], cps[3], segs)
                  : sampleQuadraticBezier(cps[0], cps[1], cps[2], segs);
              renderBrushStroke(ctx, sampled, proj.width, proj.height, workingBrush, {
                brush: raw.brush as Partial<BrushSettings> | undefined,
                symmetry: (raw.symmetry as SymmetryMode | undefined) ?? workingSymmetry,
              });
              dirtyKeys.add(keyOf(fi, li));
            }
            break;
          }
          case 'path': {
            const [, ctx] = await getCanvas(fi, li);
            renderSvgPath(ctx, String(raw.d ?? ''), proj.width, proj.height, workingBrush, {
              ...(raw as unknown as DrawPathOptions),
              symmetry: (raw.symmetry as SymmetryMode | undefined) ?? workingSymmetry,
            });
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'shape': {
            const [, ctx] = await getCanvas(fi, li);
            renderShapePrimitive(
              ctx,
              (raw.shapeType as ShapeType) ?? 'ellipse',
              { x: Number(raw.x1 ?? 0), y: Number(raw.y1 ?? 0) },
              { x: Number(raw.x2 ?? 100), y: Number(raw.y2 ?? 100) },
              proj.width,
              proj.height,
              workingBrush,
              {
                ...(raw as unknown as DrawShapeOptions),
                symmetry: (raw.symmetry as SymmetryMode | undefined) ?? workingSymmetry,
              }
            );
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'polygon': {
            const [, ctx] = await getCanvas(fi, li);
            renderPolygonPrimitive(ctx, (raw.points as StrokePoint[]) ?? [], proj.width, proj.height, workingBrush, {
              ...(raw as unknown as DrawPolygonOptions),
              symmetry: (raw.symmetry as SymmetryMode | undefined) ?? workingSymmetry,
            });
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'fill': {
            const [, ctx] = await getCanvas(fi, li);
            applyFloodFillOnContext(
              ctx,
              proj.width,
              proj.height,
              Number(raw.x ?? 0),
              Number(raw.y ?? 0),
              (raw.color as string) ?? workingBrush.color,
              (raw.opacity as number) ?? workingBrush.opacity,
              (raw.tolerance as number) ?? workingBrush.fillTolerance
            );
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'text': {
            const [, ctx] = await getCanvas(fi, li);
            renderTextPrimitive(ctx, String(raw.text ?? ''), Number(raw.x ?? 0), Number(raw.y ?? 0), workingBrush, raw as unknown as DrawTextOptions);
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'erase': {
            const [, ctx] = await getCanvas(fi, li);
            renderBrushStroke(ctx, (raw.points as StrokePoint[]) ?? [], proj.width, proj.height, workingBrush, {
              isEraser: true,
              brush: { eraserSize: (raw.size as number) ?? workingBrush.eraserSize },
              symmetry: workingSymmetry,
            });
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'clearLayer': {
            const [, ctx] = await getCanvas(fi, li);
            ctx.clearRect(0, 0, proj.width, proj.height);
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'clearFrame': {
            for (const layer of proj.layers) {
              const [, ctx] = await getCanvas(fi, layer.id);
              ctx.clearRect(0, 0, proj.width, proj.height);
              dirtyKeys.add(keyOf(fi, layer.id));
            }
            break;
          }
          case 'transformLayer': {
            const [c, ctx] = await getCanvas(fi, li);
            const transformed = applyTransformToCanvas(c, proj.width, proj.height, raw as unknown as LayerTransformSpec & { anchorX?: number; anchorY?: number });
            ctx.clearRect(0, 0, proj.width, proj.height);
            ctx.drawImage(transformed, 0, 0);
            dirtyKeys.add(keyOf(fi, li));
            break;
          }
          case 'copyLayerBetweenFrames': {
            const fromF = resolveFrameIndex(proj, Number(raw.fromFrame ?? 0));
            const toF = resolveFrameIndex(proj, Number(raw.toFrame ?? 0));
            const [srcCanvas] = await getCanvas(fromF, li);
            const transformed = applyTransformToCanvas(srcCanvas, proj.width, proj.height, {
              dx: Number(raw.offsetX ?? 0),
              dy: Number(raw.offsetY ?? 0),
              scaleX: (raw.scaleX as number) ?? 1,
              scaleY: (raw.scaleY as number) ?? 1,
              rotateDeg: (raw.rotateDeg as number) ?? 0,
              opacity: (raw.opacity as number) ?? 1,
            });
            const [, dstCtx] = await getCanvas(toF, li);
            const mode = (raw.mode as 'replace' | 'over' | 'under') ?? 'replace';
            if (mode === 'replace') {
              dstCtx.clearRect(0, 0, proj.width, proj.height);
              dstCtx.drawImage(transformed, 0, 0);
            } else if (mode === 'over') {
              dstCtx.drawImage(transformed, 0, 0);
            } else {
              const [tmp, tCtx] = createCanvas(proj.width, proj.height);
              tCtx.drawImage(transformed, 0, 0);
              tCtx.drawImage(dstCtx.canvas, 0, 0);
              dstCtx.clearRect(0, 0, proj.width, proj.height);
              dstCtx.drawImage(tmp, 0, 0);
            }
            dirtyKeys.add(keyOf(toF, li));
            break;
          }
        }
        executed++;
      }

      flushDirty();
      adapter.upsertProject(proj, { pushUndo: true });
      return {
        executed,
        frameIndex: proj.activeFrameIndex,
        layerId: proj.activeLayerId,
        totalFrames: proj.frames.length,
      };
    },

    // Frame-to-frame coordination
    copyLayerBetweenFrames: async ({
      fromFrame,
      toFrame,
      layerId,
      mode = 'replace',
      offsetX = 0,
      offsetY = 0,
      scaleX = 1,
      scaleY = 1,
      rotateDeg = 0,
      opacity = 1,
    }) => {
      const proj = requireProject();
      const fiFrom = resolveFrameIndex(proj, fromFrame);
      const fiTo = resolveFrameIndex(proj, toFrame);
      const li = resolveLayerId(proj, layerId);

      const [src, sCtx] = createCanvas(proj.width, proj.height);
      await drawDataUrlIntoCtx(sCtx, proj.frames[fiFrom].layers[li], proj.width, proj.height);
      const transformed = applyTransformToCanvas(src, proj.width, proj.height, {
        dx: offsetX,
        dy: offsetY,
        scaleX,
        scaleY,
        rotateDeg,
        opacity,
      });

      const [dst, dCtx] = createCanvas(proj.width, proj.height);
      if (mode === 'replace') {
        dCtx.drawImage(transformed, 0, 0);
      } else if (mode === 'over') {
        await drawDataUrlIntoCtx(dCtx, proj.frames[fiTo].layers[li], proj.width, proj.height);
        dCtx.drawImage(transformed, 0, 0);
      } else {
        dCtx.drawImage(transformed, 0, 0);
        await drawDataUrlIntoCtx(dCtx, proj.frames[fiTo].layers[li], proj.width, proj.height);
      }

      const next = setLayerFrameData(proj, fiTo, li, dst.toDataURL('image/png'));
      adapter.upsertProject(next, { pushUndo: true });
      return { ok: true, fromFrame: fiFrom, toFrame: fiTo, layerId: li };
    },

    getLayerBounds: async (frameIndex, layerId, alphaThreshold = 10) => {
      const proj = requireProject();
      const fi = resolveFrameIndex(proj, frameIndex);
      const li = resolveLayerId(proj, layerId);
      const [, ctx] = createCanvas(proj.width, proj.height);
      await drawDataUrlIntoCtx(ctx, proj.frames[fi].layers[li], proj.width, proj.height);
      const data = ctx.getImageData(0, 0, proj.width, proj.height).data;
      return computeLayerBounds(data, proj.width, proj.height, alphaThreshold);
    },

    getFrameContext: async (frameIndex) => {
      const proj = requireProject();
      const fi = resolveFrameIndex(proj, frameIndex);
      const prevIdx = fi > 0 ? fi - 1 : null;
      const nextIdx = fi < proj.frames.length - 1 ? fi + 1 : null;

      const analyzeFrame = async (idx: number) => {
        const frame = proj.frames[idx];
        const perLayer: Record<string, LayerBounds> = {};
        for (const layer of proj.layers) {
          const [, ctx] = createCanvas(proj.width, proj.height);
          await drawDataUrlIntoCtx(ctx, frame.layers[layer.id], proj.width, proj.height);
          const data = ctx.getImageData(0, 0, proj.width, proj.height).data;
          perLayer[layer.name] = computeLayerBounds(data, proj.width, proj.height, 10);
        }
        return {
          index: idx,
          hold: frame.hold ?? 1,
          note: frame.note ?? '',
          layers: perLayer,
        };
      };

      const activeLayer = proj.layers.find((l) => l.id === proj.activeLayerId)!;
      const current = await analyzeFrame(fi);
      const prev = prevIdx !== null ? await analyzeFrame(prevIdx) : null;
      const next = nextIdx !== null ? await analyzeFrame(nextIdx) : null;

      const motionFromPrev =
        prev && !prev.layers[activeLayer.name].empty && !current.layers[activeLayer.name].empty
          ? {
              deltaX: Number((current.layers[activeLayer.name].cx - prev.layers[activeLayer.name].cx).toFixed(2)),
              deltaY: Number((current.layers[activeLayer.name].cy - prev.layers[activeLayer.name].cy).toFixed(2)),
            }
          : null;

      return {
        canvas: { width: proj.width, height: proj.height, fps: proj.fps },
        activeLayerName: activeLayer.name,
        totalFrames: proj.frames.length,
        previousFrame: prev,
        currentFrame: current,
        nextFrame: next,
        motionFromPrev,
        onionSkin: { ...proj.onionSkin },
      };
    },

    compareFrames: async (frameA, frameB, options) => {
      const proj = requireProject();
      const idxA = resolveFrameIndex(proj, frameA);
      const idxB = resolveFrameIndex(proj, frameB);
      const scale = options?.scale ?? 1;
      const w = Math.max(1, Math.round(proj.width * scale));
      const h = Math.max(1, Math.round(proj.height * scale));

      const renderTarget = async (fi: number) => {
        if (options?.layerId) {
          const li = resolveLayerId(proj, options.layerId);
          const [c, ctx] = createCanvas(w, h);
          await drawDataUrlIntoCtx(ctx, proj.frames[fi].layers[li], w, h);
          return c;
        }
        return renderFrameToCanvas(proj, proj.frames[fi], false, scale);
      };

      const cA = await renderTarget(idxA);
      const cB = await renderTarget(idxB);
      const dA = cA.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dB = cB.getContext('2d')!.getImageData(0, 0, w, h).data;
      const stats = compareRgbaBuffers(dA, dB, w, h);

      let diffImageDataUrl: string | undefined;
      if (options?.includeDiffImage) {
        const [diffC, diffCtx] = createCanvas(w, h);
        const out = diffCtx.createImageData(w, h);
        for (let i = 0; i < w * h; i++) {
          const o = i * 4;
          const aOn = dA[o + 3] >= 10;
          const bOn = dB[o + 3] >= 10;
          if (aOn && bOn) {
            // Overlap = cool blue
            out.data[o] = 59;
            out.data[o + 1] = 130;
            out.data[o + 2] = 246;
            out.data[o + 3] = 180;
          } else if (aOn) {
            // Frame A only = coral red
            out.data[o] = 255;
            out.data[o + 1] = 75;
            out.data[o + 2] = 114;
            out.data[o + 3] = 210;
          } else if (bOn) {
            // Frame B only = emerald green
            out.data[o] = 16;
            out.data[o + 1] = 185;
            out.data[o + 2] = 129;
            out.data[o + 3] = 210;
          }
        }
        diffCtx.putImageData(out, 0, 0);
        diffImageDataUrl = diffC.toDataURL('image/png');
      }

      return { ...stats, diffImageDataUrl };
    },

    createTweenFrames: async ({
      fromFrame,
      toFrame,
      count,
      layerId,
      mode = 'crossfade',
      ease = 'easeInOut',
      fromTransform,
      toTransform,
    }) => {
      let proj = requireProject();
      const idxA = resolveFrameIndex(proj, fromFrame);
      const idxB = resolveFrameIndex(proj, toFrame);
      const safeCount = Math.max(1, Math.min(24, Math.round(count)));
      const li = resolveLayerId(proj, layerId);

      const [cA, ctxA] = createCanvas(proj.width, proj.height);
      const [cB, ctxB] = createCanvas(proj.width, proj.height);
      await drawDataUrlIntoCtx(ctxA, proj.frames[idxA].layers[li], proj.width, proj.height);
      await drawDataUrlIntoCtx(ctxB, proj.frames[idxB].layers[li], proj.width, proj.height);

      let insertCursor = idxA;
      for (let i = 1; i <= safeCount; i++) {
        const t = i / (safeCount + 1);
        const [tweenC, tweenCtx] = createCanvas(proj.width, proj.height);
        if (mode === 'transform') {
          const spec = interpolateTransform(
            fromTransform ?? { dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotateDeg: 0, opacity: 1 },
            toTransform ?? { dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotateDeg: 0, opacity: 1 },
            t,
            ease
          );
          const transformed = applyTransformToCanvas(cA, proj.width, proj.height, spec);
          tweenCtx.drawImage(transformed, 0, 0);
        } else {
          // Smooth crossfade between keyframe A and keyframe B
          const e = interpolateTransform({ opacity: 0 }, { opacity: 1 }, t, ease).opacity;
          tweenCtx.save();
          tweenCtx.globalAlpha = 1 - e;
          tweenCtx.drawImage(cA, 0, 0);
          tweenCtx.globalAlpha = e;
          tweenCtx.drawImage(cB, 0, 0);
          tweenCtx.restore();
        }
        proj = addFrameAfter(proj, insertCursor, { [li]: tweenC.toDataURL('image/png') });
        insertCursor = proj.activeFrameIndex;
      }

      adapter.upsertProject(proj, { pushUndo: true });
      return { insertedCount: safeCount, totalFrames: proj.frames.length };
    },

    snapshotFrame: async (frameIndex, options) => {
      const proj = requireProject();
      const fi = resolveFrameIndex(proj, frameIndex);
      const scale = options?.scale ?? 1;
      const includeBackground = options?.includeBackground ?? true;
      const includeOnionSkin = Boolean(options?.includeOnionSkin);

      if (options?.layerId) {
        const li = resolveLayerId(proj, options.layerId);
        const [c, ctx] = createCanvas(proj.width * scale, proj.height * scale);
        await drawDataUrlIntoCtx(ctx, proj.frames[fi].layers[li], c.width, c.height);
        return c.toDataURL('image/png');
      }

      const base = await renderFrameToCanvas(proj, proj.frames[fi], includeBackground, scale);
      if (!includeOnionSkin) return base.toDataURL('image/png');

      // Re-render onion skins cleanly behind the current frame so vision agents see prev/next alignment
      const [out, outCtx] = createCanvas(base.width, base.height);
      const bgCanvas = await renderFrameToCanvas(
        proj,
        { id: '__bg__', layers: {} },
        includeBackground,
        scale
      );
      outCtx.drawImage(bgCanvas, 0, 0);

      const entries = computeOnionFrameIndices(
        fi,
        proj.frames.length,
        proj.onionSkin.beforeFrames,
        proj.onionSkin.afterFrames,
        proj.onionSkin.beforeOpacity,
        proj.onionSkin.afterOpacity
      );
      for (const entry of entries) {
        const oCanvas = await renderFrameToCanvas(proj, proj.frames[entry.index], false, scale);
        const [tint, tCtx] = createCanvas(base.width, base.height);
        tCtx.drawImage(oCanvas, 0, 0);
        if (proj.onionSkin.tintEnabled) {
          tCtx.save();
          tCtx.globalCompositeOperation = 'source-atop';
          tCtx.fillStyle =
            entry.kind === 'before' ? proj.onionSkin.beforeColor : proj.onionSkin.afterColor;
          tCtx.fillRect(0, 0, tint.width, tint.height);
          tCtx.restore();
        }
        outCtx.save();
        outCtx.globalAlpha = entry.opacity;
        outCtx.drawImage(tint, 0, 0);
        outCtx.restore();
      }

      const fgOnly = await renderFrameToCanvas(proj, proj.frames[fi], false, scale);
      outCtx.drawImage(fgOnly, 0, 0);
      return out.toDataURL('image/png');
    },

    generateContactSheet: async (options) => {
      const proj = requireProject();
      const fromF = Math.max(0, options?.fromFrame ?? 0);
      const toF = Math.min(proj.frames.length - 1, options?.toFrame ?? proj.frames.length - 1);
      const indices: number[] = [];
      for (let i = fromF; i <= toF; i++) indices.push(i);
      const cols = Math.max(1, Math.min(8, options?.columns ?? Math.min(4, indices.length)));
      const rows = Math.ceil(indices.length / cols);
      const maxW = options?.maxFrameWidth ?? 320;
      const scale = Math.min(1, maxW / proj.width);
      const fw = Math.round(proj.width * scale);
      const fh = Math.round(proj.height * scale);
      const pad = 12;
      const labelH = 22;

      const sheetW = cols * fw + (cols + 1) * pad;
      const sheetH = rows * (fh + labelH) + (rows + 1) * pad;
      const [sheet, ctx] = createCanvas(sheetW, sheetH);
      ctx.fillStyle = '#F4F4F5';
      ctx.fillRect(0, 0, sheetW, sheetH);

      for (let idx = 0; idx < indices.length; idx++) {
        const fi = indices[idx];
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = pad + col * (fw + pad);
        const y = pad + row * (fh + labelH + pad);
        const frameCanvas = await renderFrameToCanvas(
          proj,
          proj.frames[fi],
          options?.includeBackground ?? true,
          scale
        );
        ctx.drawImage(frameCanvas, x, y);
        ctx.strokeStyle = '#D4D4D8';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, fw, fh);

        ctx.fillStyle = '#1E1E24';
        ctx.font = '600 12px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const hold = proj.frames[fi].hold ?? 1;
        const label = `F${fi + 1}${hold > 1 ? ` x${hold}` : ''}${proj.frames[fi].note ? ` — ${proj.frames[fi].note!.slice(0, 22)}` : ''}`;
        ctx.fillText(label, x + 4, y + fh + labelH / 2);
      }

      return {
        dataUrl: sheet.toDataURL('image/png'),
        width: sheetW,
        height: sheetH,
        frameIndices: indices,
      };
    },

    exportProjectJson: () => {
      const proj = requireProject();
      return JSON.parse(JSON.stringify(proj)) as AnimationProject;
    },

    importProjectJson: (project) => {
      adapter.enterWorkspace();
      if (!project || !Array.isArray(project.frames) || !Array.isArray(project.layers)) {
        throw new Error('Invalid AnimationProject JSON.');
      }
      adapter.upsertProject(project, { open: true, pushUndo: false });
      return project;
    },

    exportGif: async (maxWidth = 640) => {
      const proj = requireProject();
      const blob = await exportProjectAsGif(proj, maxWidth);
      const dataUrl = await blobToDataUrl(blob);
      return { dataUrl, byteLength: blob.size, mimeType: 'image/gif' };
    },

    exportSpriteSheet: async (columns = 4, includeBackground = false) => {
      const proj = requireProject();
      const blob = await exportProjectAsSpriteSheet(proj, columns, includeBackground);
      const dataUrl = await blobToDataUrl(blob);
      const cols = Math.max(1, columns);
      const rows = Math.ceil(proj.frames.length / cols);
      const maxFrameW = 480;
      const scale = proj.width > maxFrameW ? maxFrameW / proj.width : 1;
      return {
        dataUrl,
        width: Math.round(proj.width * scale) * cols,
        height: Math.round(proj.height * scale) * rows,
      };
    },

    download: async (format) => {
      const proj = requireProject();
      const safeName = proj.name.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'rkn-animation';
      if (format === 'gif') {
        const blob = await exportProjectAsGif(proj, 640);
        triggerDownload(blob, `${safeName}.gif`);
      } else if (format === 'png') {
        const c = await renderFrameToCanvas(proj, proj.frames[proj.activeFrameIndex], true, 1);
        triggerDownload(c.toDataURL('image/png'), `${safeName}-f${proj.activeFrameIndex + 1}.png`);
      } else if (format === 'spritesheet') {
        const blob = await exportProjectAsSpriteSheet(proj, Math.min(4, proj.frames.length), false);
        triggerDownload(blob, `${safeName}-sheet.png`);
      } else if (format === 'json') {
        const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
        triggerDownload(blob, `${safeName}.rkn.json`);
      }
    },
  };

  // Expose helper default so callers can inspect defaults
  void DEFAULT_BRUSH_SETTINGS;
  return api;
}

declare global {
  interface Window {
    RKN_AGENT?: RknAgentApi;
  }
}
