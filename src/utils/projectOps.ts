import {
  AnimationProject,
  DEFAULT_ONION_SKIN,
  Frame,
  Layer,
  PaperTexture,
} from '../types/animation';
import { clampFps } from './timecode';

export function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export interface NewProjectInput {
  name: string;
  width: number;
  height: number;
  fps: number;
  backgroundColor: string;
  paperTexture: PaperTexture;
  initialFrames?: number;
  category?: string;
}

export function validateNewProject(input: NewProjectInput): { valid: boolean; error?: string } {
  if (!input.name || input.name.trim().length === 0) {
    return { valid: false, error: 'يرجى إدخال اسم المشروع.' };
  }
  if (input.name.trim().length > 80) {
    return { valid: false, error: 'اسم المشروع طويل جداً (الحد الأقصى ٨٠ حرفاً).' };
  }
  if (!Number.isFinite(input.width) || input.width < 120 || input.width > 2560) {
    return { valid: false, error: 'عرض اللوحة يجب أن يكون بين ١٢٠ و ٢٥٦٠ بكسل.' };
  }
  if (!Number.isFinite(input.height) || input.height < 120 || input.height > 2560) {
    return { valid: false, error: 'ارتفاع اللوحة يجب أن يكون بين ١٢٠ و ٢٥٦٠ بكسل.' };
  }
  if (!Number.isFinite(input.fps) || input.fps < 1 || input.fps > 60) {
    return { valid: false, error: 'معدل الإطارات يجب أن يكون بين ١ و ٦٠ FPS.' };
  }
  return { valid: true };
}

export function createProject(input: NewProjectInput): AnimationProject {
  const now = Date.now();
  const inkLayerId = makeId('layer');
  const highlightsLayerId = makeId('layer');
  const frameCount = Math.max(1, Math.min(24, Math.floor(input.initialFrames ?? 1)));

  const layers: Layer[] = [
    {
      id: highlightsLayerId,
      name: 'highlights',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    },
    {
      id: inkLayerId,
      name: 'ink',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    },
  ];

  const frames: Frame[] = Array.from({ length: frameCount }, () => ({
    id: makeId('frame'),
    layers: {},
    hold: 1,
  }));

  return {
    id: makeId('proj'),
    name: input.name.trim(),
    width: Math.round(input.width),
    height: Math.round(input.height),
    fps: clampFps(input.fps),
    backgroundColor: input.backgroundColor || '#FBFBFB',
    paperTexture: input.paperTexture || 'paper',
    layers,
    frames,
    activeFrameIndex: 0,
    activeLayerId: inkLayerId,
    onionSkin: { ...DEFAULT_ONION_SKIN },
    audioTrack: null,
    category: input.category ?? 'رسوم متحركة',
    createdAt: now,
    updatedAt: now,
  };
}

export function addFrameAfter(
  project: AnimationProject,
  afterIndex: number,
  initialLayers?: Record<string, string>
): AnimationProject {
  const insertAt = Math.max(0, Math.min(project.frames.length, afterIndex + 1));
  const newFrame: Frame = {
    id: makeId('frame'),
    layers: initialLayers ? { ...initialLayers } : {},
    hold: 1,
  };
  const nextFrames = [...project.frames];
  nextFrames.splice(insertAt, 0, newFrame);

  return {
    ...project,
    frames: nextFrames,
    activeFrameIndex: insertAt,
    updatedAt: Date.now(),
  };
}

export function duplicateFrameAt(project: AnimationProject, index: number): AnimationProject {
  const source = project.frames[index];
  if (!source) return project;
  const copy: Frame = {
    id: makeId('frame'),
    layers: { ...source.layers },
    note: source.note,
    hold: source.hold ?? 1,
  };
  const nextFrames = [...project.frames];
  nextFrames.splice(index + 1, 0, copy);

  return {
    ...project,
    frames: nextFrames,
    activeFrameIndex: index + 1,
    updatedAt: Date.now(),
  };
}

export function deleteFrameAt(project: AnimationProject, index: number): AnimationProject {
  if (project.frames.length <= 1) {
    // Keep at least one blank frame
    return {
      ...project,
      frames: [{ id: makeId('frame'), layers: {}, hold: 1 }],
      activeFrameIndex: 0,
      updatedAt: Date.now(),
    };
  }
  const nextFrames = project.frames.filter((_, i) => i !== index);
  const nextActive = Math.max(0, Math.min(nextFrames.length - 1, index));
  return {
    ...project,
    frames: nextFrames,
    activeFrameIndex: nextActive,
    updatedAt: Date.now(),
  };
}

export function reorderFrame(
  project: AnimationProject,
  fromIndex: number,
  toIndex: number
): AnimationProject {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= project.frames.length ||
    toIndex >= project.frames.length
  ) {
    return project;
  }
  const nextFrames = [...project.frames];
  const [moved] = nextFrames.splice(fromIndex, 1);
  nextFrames.splice(toIndex, 0, moved);
  return {
    ...project,
    frames: nextFrames,
    activeFrameIndex: toIndex,
    updatedAt: Date.now(),
  };
}

export function addLayer(project: AnimationProject, name?: string): AnimationProject {
  const newLayer: Layer = {
    id: makeId('layer'),
    name: name?.trim() || `طبقة ${project.layers.length + 1}`,
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'source-over',
  };
  return {
    ...project,
    layers: [...project.layers, newLayer],
    activeLayerId: newLayer.id,
    updatedAt: Date.now(),
  };
}

export function deleteLayer(project: AnimationProject, layerId: string): AnimationProject {
  if (project.layers.length <= 1) return project;
  const nextLayers = project.layers.filter((l) => l.id !== layerId);
  if (nextLayers.length === project.layers.length) return project;

  const nextFrames = project.frames.map((frame) => {
    if (!(layerId in frame.layers)) return frame;
    const nextLayerMap = { ...frame.layers };
    delete nextLayerMap[layerId];
    return { ...frame, layers: nextLayerMap };
  });

  const nextActiveLayerId =
    project.activeLayerId === layerId ? nextLayers[nextLayers.length - 1].id : project.activeLayerId;

  return {
    ...project,
    layers: nextLayers,
    frames: nextFrames,
    activeLayerId: nextActiveLayerId,
    updatedAt: Date.now(),
  };
}

export function toggleLayerVisibility(project: AnimationProject, layerId: string): AnimationProject {
  return {
    ...project,
    layers: project.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
    updatedAt: Date.now(),
  };
}

export function toggleLayerLock(project: AnimationProject, layerId: string): AnimationProject {
  return {
    ...project,
    layers: project.layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l)),
    updatedAt: Date.now(),
  };
}

export function updateLayer(
  project: AnimationProject,
  layerId: string,
  patch: Partial<Pick<Layer, 'name' | 'opacity' | 'blendMode' | 'visible' | 'locked'>>
): AnimationProject {
  return {
    ...project,
    layers: project.layers.map((l) => {
      if (l.id !== layerId) return l;
      const nextOpacity =
        typeof patch.opacity === 'number'
          ? Math.max(0, Math.min(1, patch.opacity))
          : l.opacity;
      return { ...l, ...patch, opacity: nextOpacity };
    }),
    updatedAt: Date.now(),
  };
}

export function reorderLayer(
  project: AnimationProject,
  fromIndex: number,
  toIndex: number
): AnimationProject {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= project.layers.length ||
    toIndex >= project.layers.length
  ) {
    return project;
  }
  const nextLayers = [...project.layers];
  const [moved] = nextLayers.splice(fromIndex, 1);
  nextLayers.splice(toIndex, 0, moved);
  return {
    ...project,
    layers: nextLayers,
    updatedAt: Date.now(),
  };
}

export function clearLayerFrame(
  project: AnimationProject,
  frameIndex: number,
  layerId: string
): AnimationProject {
  const frame = project.frames[frameIndex];
  if (!frame) return project;
  const nextLayerMap = { ...frame.layers };
  delete nextLayerMap[layerId];
  const nextFrames = [...project.frames];
  nextFrames[frameIndex] = { ...frame, layers: nextLayerMap };
  return {
    ...project,
    frames: nextFrames,
    updatedAt: Date.now(),
  };
}

export function setLayerFrameData(
  project: AnimationProject,
  frameIndex: number,
  layerId: string,
  dataUrl: string | null
): AnimationProject {
  const frame = project.frames[frameIndex];
  if (!frame) return project;
  const nextLayerMap = { ...frame.layers };
  if (!dataUrl) {
    delete nextLayerMap[layerId];
  } else {
    nextLayerMap[layerId] = dataUrl;
  }
  const nextFrames = [...project.frames];
  nextFrames[frameIndex] = { ...frame, layers: nextLayerMap };
  return {
    ...project,
    frames: nextFrames,
    updatedAt: Date.now(),
  };
}

export function filterProjects(projects: AnimationProject[], query: string): AnimationProject[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return projects;
  return projects.filter(
    (p) =>
      p.name.toLowerCase().includes(normalized) ||
      (p.category ?? '').toLowerCase().includes(normalized)
  );
}

export function duplicateLayer(project: AnimationProject, layerId: string): AnimationProject {
  const idx = project.layers.findIndex((l) => l.id === layerId);
  if (idx === -1) return project;
  const source = project.layers[idx];
  const newLayer: Layer = {
    ...source,
    id: makeId('layer'),
    name: `${source.name} (نسخة)`,
  };
  const nextLayers = [...project.layers];
  nextLayers.splice(idx, 0, newLayer);

  const nextFrames = project.frames.map((frame) => {
    const data = frame.layers[source.id];
    if (!data) return frame;
    return {
      ...frame,
      layers: {
        ...frame.layers,
        [newLayer.id]: data,
      },
    };
  });

  return {
    ...project,
    layers: nextLayers,
    frames: nextFrames,
    activeLayerId: newLayer.id,
    updatedAt: Date.now(),
  };
}

export function renameLayer(
  project: AnimationProject,
  layerId: string,
  newName: string
): AnimationProject {
  const trimmed = newName.trim();
  if (!trimmed) return project;
  return updateLayer(project, layerId, { name: trimmed.slice(0, 32) });
}

export function setFrameHold(
  project: AnimationProject,
  frameIndex: number,
  hold: number
): AnimationProject {
  const frame = project.frames[frameIndex];
  if (!frame) return project;
  const safeHold = Math.max(1, Math.min(24, Math.round(hold)));
  const nextFrames = [...project.frames];
  nextFrames[frameIndex] = { ...frame, hold: safeHold };
  return {
    ...project,
    frames: nextFrames,
    updatedAt: Date.now(),
  };
}

export function setFrameNote(
  project: AnimationProject,
  frameIndex: number,
  note: string
): AnimationProject {
  const frame = project.frames[frameIndex];
  if (!frame) return project;
  const nextFrames = [...project.frames];
  nextFrames[frameIndex] = { ...frame, note };
  return {
    ...project,
    frames: nextFrames,
    updatedAt: Date.now(),
  };
}

export function clearAllLayersInFrame(
  project: AnimationProject,
  frameIndex: number
): AnimationProject {
  const frame = project.frames[frameIndex];
  if (!frame) return project;
  const nextFrames = [...project.frames];
  nextFrames[frameIndex] = { ...frame, layers: {} };
  return {
    ...project,
    frames: nextFrames,
    updatedAt: Date.now(),
  };
}

export function updateProjectMeta(
  project: AnimationProject,
  patch: Partial<Pick<AnimationProject, 'name' | 'fps' | 'backgroundColor' | 'paperTexture' | 'category'>>
): AnimationProject {
  return {
    ...project,
    name: patch.name !== undefined && patch.name.trim() ? patch.name.trim().slice(0, 80) : project.name,
    fps: patch.fps !== undefined ? clampFps(patch.fps) : project.fps,
    backgroundColor: patch.backgroundColor ?? project.backgroundColor,
    paperTexture: patch.paperTexture ?? project.paperTexture,
    category: patch.category ?? project.category,
    updatedAt: Date.now(),
  };
}
