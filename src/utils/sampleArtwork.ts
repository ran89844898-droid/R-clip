import { AnimationProject, DEFAULT_ONION_SKIN, Frame } from '../types/animation';
import { makeId } from './projectOps';

/**
 * Generates deterministic, crisp procedural starter animation projects rendered
 * onto real layer PNGs so the Local Studio opens with expressive multi-layer
 * examples matching the FlipaClip RKN aesthetic (Squirrel leap, Flour Sack & Ball, Arabic kinetic title).
 */
function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [c, ctx];
}

function drawSquirrelPose(
  inkCtx: CanvasRenderingContext2D,
  hlCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  phase: number
) {
  // Normalized jumping squirrel silhouette inspired by classic animation exercises
  const stretch = Math.sin(phase * Math.PI);
  const bodyAngle = -0.35 + phase * 1.15;
  const tailCurl = Math.sin(phase * Math.PI * 1.2) * 0.9;

  // Ground shadow / contact line
  inkCtx.save();
  inkCtx.strokeStyle = 'rgba(30, 30, 36, 0.28)';
  inkCtx.lineWidth = 2.5;
  inkCtx.beginPath();
  inkCtx.moveTo(cx - 160, 420);
  inkCtx.lineTo(cx + 160, 420);
  inkCtx.stroke();
  inkCtx.restore();

  const drawBodyParts = (ctx: CanvasRenderingContext2D, fillMode: boolean) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bodyAngle);

    // Bushy tail
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.bezierCurveTo(
      95,
      -55 - tailCurl * 40,
      165,
      -70 + tailCurl * 30,
      190,
      -20 + tailCurl * 50
    );
    ctx.bezierCurveTo(
      200,
      20 + tailCurl * 40,
      145,
      38 + tailCurl * 25,
      85,
      18
    );
    ctx.bezierCurveTo(60, 14, 42, 16, 26, 12);
    ctx.closePath();
    if (fillMode) {
      ctx.fillStyle = '#8FB4C2';
      ctx.fill();
      // Teal highlight along tail spine
      ctx.strokeStyle = '#538699';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(45, -2);
      ctx.quadraticCurveTo(120, -42 - tailCurl * 18, 175, -18 + tailCurl * 35);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Torso
    ctx.beginPath();
    ctx.ellipse(0, 6, 48 + stretch * 14, 24 - stretch * 4, 0.12, 0, Math.PI * 2);
    if (fillMode) {
      ctx.fillStyle = '#A6C7D4';
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Hind leg
    ctx.beginPath();
    ctx.moveTo(22, 14);
    ctx.quadraticCurveTo(45, 50 - stretch * 22, 12, 58 - stretch * 18);
    if (!fillMode) {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#538699';
      ctx.lineWidth = 10;
      ctx.stroke();
    }

    // Front arms
    ctx.beginPath();
    ctx.moveTo(-30, 10);
    ctx.quadraticCurveTo(-56, 36 - stretch * 20, -76, 42 - stretch * 24);
    if (!fillMode) {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#8FB4C2';
      ctx.lineWidth = 9;
      ctx.stroke();
    }

    // Head
    ctx.beginPath();
    ctx.ellipse(-54, -12, 24, 18, -0.25, 0, Math.PI * 2);
    if (fillMode) {
      ctx.fillStyle = '#B4D1DC';
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Ear
    ctx.beginPath();
    ctx.ellipse(-42, -32, 7, 13, 0.25, 0, Math.PI * 2);
    if (fillMode) {
      ctx.fillStyle = '#8FB4C2';
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1E1E24';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Nose & eye
    if (!fillMode) {
      ctx.fillStyle = '#1E1E24';
      ctx.beginPath();
      ctx.arc(-63, -15, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-76, -11, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  drawBodyParts(hlCtx, true);
  drawBodyParts(inkCtx, false);
}

function createSquirrelProject(): AnimationProject {
  const w = 960;
  const h = 540;
  const inkId = makeId('layer');
  const hlId = makeId('layer');
  const frameCount = 12;
  const frames: Frame[] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / (frameCount - 1);
    const arc = Math.sin(t * Math.PI);
    const cx = 310 + t * 320;
    const cy = 355 - arc * 185;
    const [inkC, inkCtx] = makeCanvas(w, h);
    const [hlC, hlCtx] = makeCanvas(w, h);
    drawSquirrelPose(inkCtx, hlCtx, cx, cy, t);
    frames.push({
      id: makeId('frame'),
      layers: {
        [inkId]: inkC.toDataURL('image/png'),
        [hlId]: hlC.toDataURL('image/png'),
      },
      note: i === 0 ? 'وضع البداية والاستعداد' : i === 5 ? 'ذروة القفزة في الهواء' : i === 11 ? 'الهبوط والامتداد' : undefined,
      hold: 1,
    });
  }

  const now = Date.now();
  return {
    id: 'demo_squirrel',
    name: 'تحريك',
    width: w,
    height: h,
    fps: 12,
    backgroundColor: '#F5F6F7',
    paperTexture: 'paper',
    layers: [
      { id: hlId, name: 'highlights', visible: true, locked: false, opacity: 0.92, blendMode: 'source-over' },
      { id: inkId, name: 'ink', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
    ],
    frames,
    activeFrameIndex: 5,
    activeLayerId: inkId,
    onionSkin: { ...DEFAULT_ONION_SKIN, enabled: true, beforeFrames: 1, afterFrames: 1 },
    audioTrack: null,
    category: 'تحريك شخصيات',
    createdAt: now - 3600000,
    updatedAt: now - 120000,
  };
}

function createFlourSackProject(): AnimationProject {
  const w = 960;
  const h = 540;
  const inkId = makeId('layer');
  const hlId = makeId('layer');
  const bgId = makeId('layer');
  const frameCount = 10;
  const frames: Frame[] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / (frameCount - 1);
    const [bgC, bgCtx] = makeCanvas(w, h);
    const [hlC, hlCtx] = makeCanvas(w, h);
    const [inkC, inkCtx] = makeCanvas(w, h);

    // Simple soft backyard background
    bgCtx.fillStyle = '#E8EFE2';
    bgCtx.fillRect(0, 340, w, 200);
    bgCtx.fillStyle = '#F2F4EC';
    bgCtx.fillRect(0, 0, w, 340);
    bgCtx.strokeStyle = 'rgba(130, 145, 118, 0.35)';
    bgCtx.lineWidth = 3;
    bgCtx.strokeRect(40, 60, 170, 200);
    bgCtx.beginPath();
    bgCtx.moveTo(0, 340);
    bgCtx.lineTo(w, 340);
    bgCtx.stroke();

    // Flour sack squash & stretch jump
    const hop = Math.sin(t * Math.PI);
    const sx = 1 - hop * 0.22;
    const sy = 1 + hop * 0.28;
    const sackX = 360;
    const sackY = 390 - hop * 95;

    hlCtx.save();
    hlCtx.translate(sackX, sackY);
    hlCtx.scale(sx, sy);
    hlCtx.fillStyle = '#D5D49B';
    hlCtx.beginPath();
    hlCtx.moveTo(-64, 0);
    hlCtx.quadraticCurveTo(-76, -95, -42, -135);
    hlCtx.lineTo(42, -135);
    hlCtx.quadraticCurveTo(76, -95, 64, 0);
    hlCtx.closePath();
    hlCtx.fill();
    hlCtx.restore();

    inkCtx.save();
    inkCtx.translate(sackX, sackY);
    inkCtx.scale(sx, sy);
    inkCtx.strokeStyle = '#2B2B30';
    inkCtx.lineWidth = 5;
    inkCtx.beginPath();
    inkCtx.moveTo(-64, 0);
    inkCtx.quadraticCurveTo(-76, -95, -42, -135);
    inkCtx.lineTo(42, -135);
    inkCtx.quadraticCurveTo(76, -95, 64, 0);
    inkCtx.closePath();
    inkCtx.stroke();
    // Little ear knots
    inkCtx.beginPath();
    inkCtx.moveTo(-42, -135);
    inkCtx.lineTo(-56, -155);
    inkCtx.moveTo(42, -135);
    inkCtx.lineTo(56, -155);
    inkCtx.stroke();
    inkCtx.restore();

    // Bouncing blue ball
    const ballX = 640 - t * 110;
    const ballBounce = Math.abs(Math.sin(t * Math.PI * 2));
    const ballY = 366 - ballBounce * 130;

    hlCtx.fillStyle = '#5BB3D1';
    hlCtx.beginPath();
    hlCtx.arc(ballX, ballY, 34, 0, Math.PI * 2);
    hlCtx.fill();

    inkCtx.strokeStyle = '#2B2B30';
    inkCtx.lineWidth = 5;
    inkCtx.beginPath();
    inkCtx.arc(ballX, ballY, 34, 0, Math.PI * 2);
    inkCtx.stroke();

    // Contact shadow
    inkCtx.fillStyle = 'rgba(30, 30, 36, 0.14)';
    inkCtx.beginPath();
    inkCtx.ellipse(ballX, 404, 34 * (1 - ballBounce * 0.35), 8, 0, 0, Math.PI * 2);
    inkCtx.fill();

    frames.push({
      id: makeId('frame'),
      layers: {
        [bgId]: bgC.toDataURL('image/png'),
        [hlId]: hlC.toDataURL('image/png'),
        [inkId]: inkC.toDataURL('image/png'),
      },
      note: i === 0 ? 'تفاعل الكيس مع الكرة' : i === 4 ? 'تمدد أثناء القفز' : undefined,
      hold: 1,
    });
  }

  const now = Date.now();
  return {
    id: 'demo_flour_sack',
    name: 'Flour Sack and Ball',
    width: w,
    height: h,
    fps: 12,
    backgroundColor: '#F5F6F7',
    paperTexture: 'paper',
    layers: [
      { id: inkId, name: 'ink', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
      { id: hlId, name: 'color', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
      { id: bgId, name: 'background', visible: true, locked: true, opacity: 1, blendMode: 'source-over' },
    ],
    frames,
    activeFrameIndex: 0,
    activeLayerId: inkId,
    onionSkin: { ...DEFAULT_ONION_SKIN, enabled: true },
    audioTrack: null,
    category: 'مبادئ التحريك',
    createdAt: now - 7200000,
    updatedAt: now - 2400000,
  };
}

function createBouncingStarProject(): AnimationProject {
  const w = 960;
  const h = 540;
  const inkId = makeId('layer');
  const hlId = makeId('layer');
  const frameCount = 12;
  const frames: Frame[] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount;
    const angle = t * Math.PI * 2;
    const x = 480 + Math.cos(angle) * 190;
    const y = 270 + Math.sin(angle * 2) * 90;
    const [inkC, inkCtx] = makeCanvas(w, h);
    const [hlC, hlCtx] = makeCanvas(w, h);

    // Motion path arc
    hlCtx.strokeStyle = 'rgba(255, 75, 114, 0.25)';
    hlCtx.lineWidth = 4;
    hlCtx.setLineDash([10, 10]);
    hlCtx.beginPath();
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const px = 480 + Math.cos(a) * 190;
      const py = 270 + Math.sin(a * 2) * 90;
      if (k === 0) hlCtx.moveTo(px, py);
      else hlCtx.lineTo(px, py);
    }
    hlCtx.stroke();
    hlCtx.setLineDash([]);

    // Rotating 5-point star
    const drawStar = (ctx: CanvasRenderingContext2D, filled: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      for (let p = 0; p < 10; p++) {
        const r = p % 2 === 0 ? 52 : 24;
        const a = (p * Math.PI) / 5 - Math.PI / 2;
        if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      if (filled) {
        ctx.fillStyle = '#FF4B72';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#1E1E24';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.restore();
    };
    drawStar(hlCtx, true);
    drawStar(inkCtx, false);

    frames.push({
      id: makeId('frame'),
      layers: {
        [hlId]: hlC.toDataURL('image/png'),
        [inkId]: inkC.toDataURL('image/png'),
      },
      hold: 1,
    });
  }

  const now = Date.now();
  return {
    id: 'demo_orbit',
    name: 'مسار الحركة',
    width: w,
    height: h,
    fps: 12,
    backgroundColor: '#FFFFFF',
    paperTexture: 'dots',
    layers: [
      { id: inkId, name: 'ink', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
      { id: hlId, name: 'highlights', visible: true, locked: false, opacity: 1, blendMode: 'source-over' },
    ],
    frames,
    activeFrameIndex: 0,
    activeLayerId: inkId,
    onionSkin: { ...DEFAULT_ONION_SKIN, enabled: true },
    audioTrack: null,
    category: 'مؤثرات بصرية',
    createdAt: now - 9600000,
    updatedAt: now - 3600000,
  };
}

export function generateStarterProjects(): AnimationProject[] {
  return [
    createSquirrelProject(),
    createFlourSackProject(),
    createBouncingStarProject(),
  ];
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
