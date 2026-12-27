import { AnimationProject, DEFAULT_ONION_SKIN, Frame } from '../types/animation';

/**
 * Provides the default Squirrel starter animation project loaded on first use,
 * referencing the crisp extracted transparent ink + paint PNG frames and audio SFX.
 */

const SQUIRREL_WAVEFORM = [
  0.02, 0.02, 0.06, 0.09, 0.11, 0.17, 1, 0.99, 0.32, 0.12, 0.1, 0.08,
  0.05, 0.03, 0.04, 0.03, 0.01, 0, 0, 0, 0, 0, 0, 0,
  0, 0.03, 0.08, 0.23, 0.62, 0.65, 0.31, 0.29, 0.1, 0.05, 0.05, 0.05,
  0.03, 0.03, 0.02, 0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0, 0, 0,
];

const SQUIRREL_NOTES: Record<number, string> = {
  0: 'وضع البداية والاستعداد للانطلاق',
  2: 'القفز وامتداد الجسم في الهواء',
  4: 'ذروة القفزة والتحليق',
  7: 'بداية الهبوط وتمديد الذيل',
  10: 'ملامسة الأرض والانزلاق',
  12: 'الاستقرار النهائي',
};

export function createSquirrelProject(): AnimationProject {
  const w = 960;
  const h = 540;
  const inkId = 'squirrel_layer_ink';
  const paintId = 'squirrel_layer_paint';
  const frameCount = 13;
  const frames: Frame[] = [];

  for (let i = 0; i < frameCount; i++) {
    const num = String(i + 1).padStart(2, '0');
    frames.push({
      id: `squirrel_frame_${num}`,
      layers: {
        [inkId]: `/assets/squirrel/ink_${num}.png`,
        [paintId]: `/assets/squirrel/paint_${num}.png`,
      },
      note: SQUIRREL_NOTES[i],
      hold: 1,
    });
  }

  const now = Date.now();
  return {
    id: 'demo_squirrel_real',
    name: 'Squirrel',
    width: w,
    height: h,
    fps: 12,
    backgroundColor: '#F5F6F7',
    paperTexture: 'paper',
    layers: [
      { id: inkId, name: 'ink', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
      { id: paintId, name: 'paint', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
    ],
    frames,
    activeFrameIndex: 4,
    activeLayerId: inkId,
    onionSkin: { ...DEFAULT_ONION_SKIN, enabled: true, beforeFrames: 1, afterFrames: 1 },
    audioTrack: {
      id: 'squirrel_audio_1',
      name: 'Squirrel SFX.mp3',
      dataUrl: '/assets/squirrel/audio.mp3',
      durationSec: 1.09,
      volume: 0.85,
      offsetSec: 0,
      waveform: SQUIRREL_WAVEFORM,
    },
    category: 'تحريك شخصيات',
    createdAt: now - 3600000,
    updatedAt: now - 60000,
  };
}

export function generateStarterProjects(): AnimationProject[] {
  return [createSquirrelProject()];
}

export interface AnimationTemplate {
  id: string;
  title: string;
  description: string;
  fps: number;
  width: number;
  height: number;
  paperTexture: 'paper' | 'grid' | 'dots' | 'smooth';
  backgroundColor: string;
  category: string;
  initialFrames: number;
}

export const STUDIO_TEMPLATES: AnimationTemplate[] = [
  {
    id: 'tpl-classic-12',
    title: 'كلاسيكي ١٢ إطار/ثانية',
    description: 'الأنسب للرسوم المتحركة اليدوية وتدريبات القفز والارتداد.',
    fps: 12,
    width: 960,
    height: 540,
    paperTexture: 'paper',
    backgroundColor: '#FBFBFB',
    category: 'تحريك شخصيات',
    initialFrames: 4,
  },
  {
    id: 'tpl-smooth-24',
    title: 'سينمائي ٢٤ إطار/ثانية',
    description: 'حركة فائقة السلاسة للمشاهد القصيرة والفيديوهات الاحترافية.',
    fps: 24,
    width: 1280,
    height: 720,
    paperTexture: 'smooth',
    backgroundColor: '#FFFFFF',
    category: 'سينمائي',
    initialFrames: 6,
  },
  {
    id: 'tpl-reels-vertical',
    title: 'ريلز وتيك توك عمودي',
    description: 'لوحة بنسبة 9:16 جاهزة للمنصات الاجتماعية والمحتوى القصير.',
    fps: 15,
    width: 540,
    height: 960,
    paperTexture: 'paper',
    backgroundColor: '#FAFAFC',
    category: 'محتوى اجتماعي',
    initialFrames: 4,
  },
  {
    id: 'tpl-storyboard-grid',
    title: 'لوحة Storyboard شبكية',
    description: 'مقسمة بشبكة خفيفة لتخطيط المشاهد وتصديرها إلى Google Slides.',
    fps: 8,
    width: 960,
    height: 540,
    paperTexture: 'grid',
    backgroundColor: '#FFFFFF',
    category: 'Storyboard',
    initialFrames: 6,
  },
  {
    id: 'tpl-pixel-sprite',
    title: 'مربع Sprite للألعاب',
    description: 'لوحة مربعة مع شبكة نقاط مثالية لتصدير Sprite Sheet.',
    fps: 10,
    width: 512,
    height: 512,
    paperTexture: 'dots',
    backgroundColor: '#FFFFFF',
    category: 'ألعاب',
    initialFrames: 4,
  },
  {
    id: 'tpl-whiteboard-explainer',
    title: 'شرح سبورة بيضاء',
    description: 'مساحة نظيفة لرسوم الشرح التوضيحية والكتابة السريعة.',
    fps: 12,
    width: 1280,
    height: 720,
    paperTexture: 'smooth',
    backgroundColor: '#FDFDFD',
    category: 'تعليمي',
    initialFrames: 3,
  },
];
