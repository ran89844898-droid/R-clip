import React from 'react';
import {
  X,
  Minus,
  Square,
  Circle,
  Triangle,
  Star,
  MoveRight,
  Pipette,
  FlipHorizontal2,
  FlipVertical2,
  RotateCw,
  Grid,
  Layers,
  StickyNote,
} from 'lucide-react';
import {
  AnimationProject,
  BrushSettings,
  OnionSkinSettings,
  PaperTexture,
  ShapeType,
  SymmetryMode,
  ToolType,
} from '../types/animation';

interface MoreToolsPopoverProps {
  open: boolean;
  onClose: () => void;
  project: AnimationProject;
  brushSettings: BrushSettings;
  symmetry: SymmetryMode;
  showGrid: boolean;
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  onBrushChange: (patch: Partial<BrushSettings>) => void;
  onOnionChange: (patch: Partial<OnionSkinSettings>) => void;
  onSymmetryChange: (mode: SymmetryMode) => void;
  onToggleGrid: () => void;
  onPaperChange: (texture: PaperTexture, color: string) => void;
  onFpsChange: (fps: number) => void;
  onFrameNoteChange: (note: string) => void;
  onFlipFrameHorizontal: () => void;
  onFlipFrameVertical: () => void;
  onRotateFrame90: () => void;
}

const SHAPES: Array<{ id: ShapeType; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'line', label: 'خط', icon: Minus },
  { id: 'rect', label: 'مستطيل', icon: Square },
  { id: 'ellipse', label: 'دائرة', icon: Circle },
  { id: 'triangle', label: 'مثلث', icon: Triangle },
  { id: 'star', label: 'نجمة', icon: Star },
  { id: 'arrow', label: 'سهم', icon: MoveRight },
];

export const MoreToolsPopover: React.FC<MoreToolsPopoverProps> = ({
  open,
  onClose,
  project,
  brushSettings,
  symmetry,
  showGrid,
  activeTool,
  onSelectTool,
  onBrushChange,
  onOnionChange,
  onSymmetryChange,
  onToggleGrid,
  onPaperChange,
  onFpsChange,
  onFrameNoteChange,
  onFlipFrameHorizontal,
  onFlipFrameVertical,
  onRotateFrame90,
}) => {
  if (!open) return null;

  const activeFrame = project.frames[project.activeFrameIndex];

  return (
    <div
      className="fixed top-[128px] left-1/2 z-[70] max-h-[72vh] w-[min(94vw,380px)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xl md:top-[132px]"
      role="dialog"
      aria-label="أدوات إضافية وإعدادات اللوحة"
    >
      <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
        <h3 className="text-sm font-bold text-[#1E1E24]">أدوات وإعدادات متقدمة</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الأدوات المتقدمة"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-[#1E1E24]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-4">
        {/* Shapes */}
        <section>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700">الأشكال الهندسية</span>
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-600">
              <input
                type="checkbox"
                checked={brushSettings.shapeFilled}
                onChange={(e) => onBrushChange({ shapeFilled: e.target.checked })}
                className="accent-[#FF4B72]"
              />
              <span>ممتلئ</span>
            </label>
          </div>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {SHAPES.map((s) => {
              const Icon = s.icon;
              const isSelected = activeTool === 'shape' && brushSettings.shapeType === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  title={s.label}
                  aria-label={`رسم ${s.label}`}
                  onClick={() => {
                    onBrushChange({ shapeType: s.id });
                    onSelectTool('shape');
                    onClose();
                  }}
                  className={`flex h-9 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? 'bg-[#FF4B72] text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick tools row */}
        <section className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectTool('eyedropper');
              onClose();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-colors ${
              activeTool === 'eyedropper'
                ? 'bg-[#FF4B72] text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Pipette className="h-3.5 w-3.5" />
            <span>قطارة لون</span>
          </button>
          <button
            type="button"
            onClick={onToggleGrid}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-colors ${
              showGrid ? 'bg-[#1E1E24] text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            <span>شبكة التوازن</span>
          </button>
        </section>

        {/* Layer Transform actions */}
        <section className="border-t border-zinc-100 pt-3">
          <span className="block text-xs font-semibold text-zinc-700">تحويل الطبقة الحالية</span>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onFlipFrameHorizontal}
              className="flex items-center justify-center gap-1 rounded-xl bg-zinc-100 py-2 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span>عكس أفقي</span>
            </button>
            <button
              type="button"
              onClick={onFlipFrameVertical}
              className="flex items-center justify-center gap-1 rounded-xl bg-zinc-100 py-2 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200"
            >
              <FlipVertical2 className="h-3.5 w-3.5" />
              <span>عكس عمودي</span>
            </button>
            <button
              type="button"
              onClick={onRotateFrame90}
              className="flex items-center justify-center gap-1 rounded-xl bg-zinc-100 py-2 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span dir="ltr">90°</span>
            </button>
          </div>
        </section>

        {/* Symmetry */}
        <section className="border-t border-zinc-100 pt-3">
          <span className="block text-xs font-semibold text-zinc-700">التماثل (المرآة أثناء الرسم)</span>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {([
              { id: 'none', label: 'بدون' },
              { id: 'vertical', label: 'عمودي' },
              { id: 'horizontal', label: 'أفقي' },
              { id: 'quad', label: 'رباعي' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSymmetryChange(m.id)}
                className={`rounded-xl py-1.5 text-xs font-medium transition-colors ${
                  symmetry === m.id
                    ? 'bg-[#FF4B72] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </section>

        {/* Onion Skin */}
        <section className="border-t border-zinc-100 pt-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#FF4B72]" />
              <span className="text-xs font-semibold text-zinc-700">شفافية البصلة (Onion Skin)</span>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={project.onionSkin.enabled}
                onChange={(e) => onOnionChange({ enabled: e.target.checked })}
                className="h-4 w-4 accent-[#FF4B72]"
              />
              <span>مفعّلة</span>
            </label>
          </div>
          {project.onionSkin.enabled && (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">إطارات سابقة</span>
                  <span className="font-mono font-semibold text-[#2B8EB0] tabular-nums">
                    {project.onionSkin.beforeFrames}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={project.onionSkin.beforeFrames}
                  onChange={(e) => onOnionChange({ beforeFrames: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#2B8EB0]"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">إطارات لاحقة</span>
                  <span className="font-mono font-semibold text-[#FF4B72] tabular-nums">
                    {project.onionSkin.afterFrames}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={project.onionSkin.afterFrames}
                  onChange={(e) => onOnionChange({ afterFrames: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#FF4B72]"
                />
              </div>
            </div>
          )}
        </section>

        {/* Fill Tolerance & FPS */}
        <section className="grid grid-cols-2 gap-3 border-t border-zinc-100 pt-3">
          <div>
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-zinc-700">حساسية التعبئة</span>
              <span className="font-mono tabular-nums">{brushSettings.fillTolerance}</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={brushSettings.fillTolerance}
              onChange={(e) => onBrushChange({ fillTolerance: Number(e.target.value) })}
              className="mt-1.5 w-full accent-[#FF4B72]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-zinc-700">السرعة (FPS)</span>
              <span className="font-mono font-semibold text-[#FF4B72] tabular-nums">
                {project.fps}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={60}
              value={project.fps}
              onChange={(e) => onFpsChange(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#FF4B72]"
            />
          </div>
        </section>

        {/* Paper texture */}
        <section className="border-t border-zinc-100 pt-3">
          <span className="block text-xs font-semibold text-zinc-700">ملمس الورقة</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {([
              { id: 'paper', label: 'ورق' },
              { id: 'smooth', label: 'ناعم' },
              { id: 'grid', label: 'شبكة' },
              { id: 'dots', label: 'نقاط' },
              { id: 'transparent', label: 'شفاف' },
            ] as const).map((tex) => (
              <button
                key={tex.id}
                type="button"
                onClick={() => onPaperChange(tex.id, project.backgroundColor)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  project.paperTexture === tex.id
                    ? 'bg-[#1E1E24] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                {tex.label}
              </button>
            ))}
          </div>
        </section>

        {/* Frame note for Google Slides storyboard */}
        <section className="border-t border-zinc-100 pt-3">
          <label
            htmlFor="frame-storyboard-note"
            className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#FF4B72]" />
            <span>ملاحظة الإطار {project.activeFrameIndex + 1} (تُصدّر لـ Google Slides)</span>
          </label>
          <input
            id="frame-storyboard-note"
            type="text"
            value={activeFrame?.note ?? ''}
            onChange={(e) => onFrameNoteChange(e.target.value)}
            placeholder="مثال: بداية حركة الكاميرا أو حوار الشخصية..."
            className="mt-1.5 h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs outline-none focus:border-[#FF4B72] focus:bg-white"
          />
        </section>
      </div>
    </div>
  );
};
