export type ToolType =
  | 'brush'
  | 'transform'
  | 'eraser'
  | 'lasso'
  | 'fill'
  | 'text'
  | 'shape'
  | 'eyedropper';

export type BrushStyle =
  | 'pen'
  | 'pencil'
  | 'marker'
  | 'calligraphy'
  | 'airbrush'
  | 'spray';

export type ShapeType = 'line' | 'rect' | 'ellipse' | 'triangle' | 'star' | 'arrow';

export type StudioMode = 'classic' | 'studio';

export type HomeTab = 'home' | 'explore' | 'watch' | 'search';

export type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay';

export type PaperTexture = 'paper' | 'smooth' | 'grid' | 'dots' | 'transparent';

export type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quad';

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
}

export interface Frame {
  id: string;
  /** Map from layerId to PNG dataURL */
  layers: Record<string, string>;
  /** Optional scene/storyboard note (used in timeline & Google Slides export) */
  note?: string;
  /** Optional hold multiplier (1 = standard single frame) */
  hold?: number;
}

export interface AudioTrack {
  id: string;
  name: string;
  dataUrl: string;
  durationSec: number;
  volume: number; // 0..1
  offsetSec: number;
  waveform: number[]; // Normalized 0..1 peaks
}

export interface OnionSkinSettings {
  enabled: boolean;
  beforeFrames: number; // 0..5
  afterFrames: number; // 0..5
  beforeOpacity: number; // 0.05..0.7
  afterOpacity: number; // 0.05..0.7
  beforeColor: string;
  afterColor: string;
  tintEnabled: boolean;
}

export interface BrushSettings {
  style: BrushStyle;
  color: string;
  size: number;
  opacity: number; // 0.05..1
  smoothing: number; // 0..1
  eraserSize: number;
  fillTolerance: number; // 0..120
  shapeType: ShapeType;
  shapeFilled: boolean;
  shapeStrokeWidth: number;
  textSize: number;
  textFont: string;
  textBold: boolean;
}

export interface AnimationProject {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  backgroundColor: string;
  paperTexture: PaperTexture;
  layers: Layer[];
  frames: Frame[];
  activeFrameIndex: number;
  activeLayerId: string;
  onionSkin: OnionSkinSettings;
  audioTrack?: AudioTrack | null;
  category?: string;
  createdAt: number;
  updatedAt: number;
  /** Optional Drive file ID when synced to Google Drive */
  driveFileId?: string;
  driveFileName?: string;
}

export interface CanvasPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  ratio: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  iconLink?: string;
}

export type ExportFormat = 'gif' | 'webm' | 'png' | 'spritesheet' | 'json' | 'slides';

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: 'youtube-720', label: 'YouTube 720p', width: 960, height: 540, ratio: '16:9' },
  { id: 'youtube-1080', label: 'Full HD 1080p', width: 1280, height: 720, ratio: '16:9' },
  { id: 'square', label: 'مربع Instagram', width: 720, height: 720, ratio: '1:1' },
  { id: 'vertical', label: 'عمودي Reels / TikTok', width: 540, height: 960, ratio: '9:16' },
  { id: 'classic-4-3', label: 'كلاسيكي 4:3', width: 800, height: 600, ratio: '4:3' },
];

export const DEFAULT_SWATCHES = [
  '#1E1E24',
  '#4B5563',
  '#FFFFFF',
  '#FF4B72',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#14B8A6',
  '#3B82F6',
  '#6366F1',
  '#A855F7',
  '#EC4899',
  '#8B5E3C',
  '#8FAFB8',
  '#D4B895',
];

export const DEFAULT_ONION_SKIN: OnionSkinSettings = {
  enabled: true,
  beforeFrames: 1,
  afterFrames: 1,
  beforeOpacity: 0.34,
  afterOpacity: 0.22,
  beforeColor: '#2B8EB0',
  afterColor: '#FF4B72',
  tintEnabled: true,
};

export const DEFAULT_BRUSH_SETTINGS: BrushSettings = {
  style: 'pen',
  color: '#1E1E24',
  size: 5,
  opacity: 1,
  smoothing: 0.45,
  eraserSize: 22,
  fillTolerance: 28,
  shapeType: 'ellipse',
  shapeFilled: false,
  shapeStrokeWidth: 4,
  textSize: 42,
  textFont: 'Readex Pro',
  textBold: true,
};
