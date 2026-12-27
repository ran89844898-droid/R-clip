import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CANVAS_PRESETS, PaperTexture } from '../types/animation';
import { validateNewProject } from '../utils/projectOps';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: {
    name: string;
    width: number;
    height: number;
    fps: number;
    backgroundColor: string;
    paperTexture: PaperTexture;
    initialFrames: number;
  }) => void;
}

const BG_SWATCHES = ['#FBFBFB', '#FFFFFF', '#F5F2EB', '#E8F0F4', '#E9F2EA', '#1E1E24'];
const PAPER_OPTIONS: Array<{ id: PaperTexture; label: string }> = [
  { id: 'paper', label: 'ورق خشن' },
  { id: 'smooth', label: 'أبيض ناعم' },
  { id: 'grid', label: 'شبكة' },
  { id: 'dots', label: 'نقاط' },
  { id: 'transparent', label: 'شفاف' },
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({ open, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [presetId, setPresetId] = useState(CANVAS_PRESETS[0].id);
  const [width, setWidth] = useState(CANVAS_PRESETS[0].width);
  const [height, setHeight] = useState(CANVAS_PRESETS[0].height);
  const [fps, setFps] = useState(12);
  const [initialFrames, setInitialFrames] = useState(4);
  const [backgroundColor, setBackgroundColor] = useState('#FBFBFB');
  const [paperTexture, setPaperTexture] = useState<PaperTexture>('paper');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handlePreset = (id: string) => {
    setPresetId(id);
    const p = CANVAS_PRESETS.find((x) => x.id === id);
    if (p) {
      setWidth(p.width);
      setHeight(p.height);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateNewProject({
      name,
      width,
      height,
      fps,
      backgroundColor,
      paperTexture,
    });
    if (!res.valid) {
      setError(res.error ?? 'يرجى التحقق من بيانات المشروع.');
      return;
    }
    setError(null);
    onCreate({
      name: name.trim(),
      width,
      height,
      fps,
      backgroundColor,
      paperTexture,
      initialFrames,
    });
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl md:p-7"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-100 pb-4">
          <h2 id="new-project-title" className="text-xl font-bold text-[#1E1E24]">
            إنشاء مشروع تحريك جديد
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <label htmlFor="project-name-input" className="block text-sm font-semibold text-[#1E1E24]">
              اسم المشروع
            </label>
            <input
              id="project-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="مثال: قفزة القطة أو مشهد افتتاحي"
              autoFocus
              className="mt-2 h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 text-sm text-[#1E1E24] outline-none transition-colors focus:border-[#FF4B72] focus:bg-white"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-[#1E1E24]">مقاس اللوحة</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {CANVAS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePreset(preset.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    presetId === preset.id
                      ? 'bg-[#FF4B72] text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  {preset.label} · {preset.ratio}
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="canvas-width" className="block text-xs text-zinc-500">
                  العرض (px)
                </label>
                <input
                  id="canvas-width"
                  type="number"
                  min={120}
                  max={2560}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 px-3 font-mono text-sm tabular-nums outline-none focus:border-[#FF4B72]"
                />
              </div>
              <div>
                <label htmlFor="canvas-height" className="block text-xs text-zinc-500">
                  الارتفاع (px)
                </label>
                <input
                  id="canvas-height"
                  type="number"
                  min={120}
                  max={2560}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-xl border border-zinc-200 px-3 font-mono text-sm tabular-nums outline-none focus:border-[#FF4B72]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="fps-range" className="font-semibold text-[#1E1E24]">
                  معدل الإطارات
                </label>
                <span className="font-mono text-sm font-semibold text-[#FF4B72] tabular-nums">
                  {fps} FPS
                </span>
              </div>
              <input
                id="fps-range"
                type="range"
                min={1}
                max={60}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#FF4B72]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="frames-range" className="font-semibold text-[#1E1E24]">
                  عدد الفريمات المبدئية
                </label>
                <span className="font-mono text-sm font-semibold text-[#1E1E24] tabular-nums">
                  {initialFrames}
                </span>
              </div>
              <input
                id="frames-range"
                type="range"
                min={1}
                max={24}
                value={initialFrames}
                onChange={(e) => setInitialFrames(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#FF4B72]"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold text-[#1E1E24]">خلفية الورقة وملمسها</span>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {PAPER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperTexture(opt.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    paperTexture === opt.id
                      ? 'bg-[#1E1E24] text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {paperTexture !== 'transparent' && (
              <div className="mt-3 flex items-center gap-2.5">
                {BG_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`لون الخلفية ${swatch}`}
                    onClick={() => setBackgroundColor(swatch)}
                    className={`h-8 w-8 rounded-full border transition-transform ${
                      backgroundColor.toLowerCase() === swatch.toLowerCase()
                        ? 'scale-110 border-[#FF4B72] ring-2 ring-[#FF4B72]/30'
                        : 'border-zinc-300'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
                <input
                  type="color"
                  value={backgroundColor}
                  aria-label="اختيار لون خلفية مخصص"
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="h-8 w-8 cursor-pointer overflow-hidden rounded-full border border-zinc-200 bg-transparent"
                />
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="mt-7 flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-zinc-200 px-5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[#FF4B72] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#E93860] whitespace-nowrap shrink-0"
          >
            إنشاء وفتح الاستوديو
          </button>
        </div>
      </form>
    </div>
  );
};
