import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AnimationProject, OnionSkinSettings, PaperTexture } from '../types/animation';

interface ProjectSettingsModalProps {
  open: boolean;
  onClose: () => void;
  project: AnimationProject;
  onSaveMeta: (patch: {
    name: string;
    fps: number;
    backgroundColor: string;
    paperTexture: PaperTexture;
    category?: string;
  }) => void;
  onOnionChange: (patch: Partial<OnionSkinSettings>) => void;
}

const BG_SWATCHES = ['#FBFBFB', '#FFFFFF', '#F5F2EB', '#E8F0F4', '#E9F2EA', '#1E1E24'];
const PAPER_OPTIONS: Array<{ id: PaperTexture; label: string }> = [
  { id: 'paper', label: 'ورق خشن' },
  { id: 'smooth', label: 'أبيض ناعم' },
  { id: 'grid', label: 'شبكة' },
  { id: 'dots', label: 'نقاط' },
  { id: 'transparent', label: 'شفاف' },
];

export const ProjectSettingsModal: React.FC<ProjectSettingsModalProps> = ({
  open,
  onClose,
  project,
  onSaveMeta,
  onOnionChange,
}) => {
  const [name, setName] = useState(project.name);
  const [fps, setFps] = useState(project.fps);
  const [backgroundColor, setBackgroundColor] = useState(project.backgroundColor);
  const [paperTexture, setPaperTexture] = useState<PaperTexture>(project.paperTexture);
  const [category, setCategory] = useState(project.category ?? 'رسوم متحركة');

  useEffect(() => {
    if (open) {
      setName(project.name);
      setFps(project.fps);
      setBackgroundColor(project.backgroundColor);
      setPaperTexture(project.paperTexture);
      setCategory(project.category ?? 'رسوم متحركة');
    }
  }, [open, project]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMeta({
      name: name.trim() || project.name,
      fps,
      backgroundColor,
      paperTexture,
      category: category.trim() || 'رسوم متحركة',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proj-settings-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
          <div>
            <h2 id="proj-settings-title" className="text-lg font-bold text-[#1E1E24]">
              إعدادات المشروع
            </h2>
            <p className="text-xs text-zinc-500">
              <span dir="ltr" className="font-mono tabular-nums">
                {project.width}×{project.height}
              </span>{' '}
              · {project.frames.length} {project.frames.length <= 10 ? 'إطارات' : 'إطاراً'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إعدادات المشروع"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-proj-name" className="block text-xs font-semibold text-zinc-700">
                اسم المشروع
              </label>
              <input
                id="edit-proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-[#FF4B72] focus:bg-white"
              />
            </div>
            <div>
              <label htmlFor="edit-proj-category" className="block text-xs font-semibold text-zinc-700">
                التصنيف
              </label>
              <input
                id="edit-proj-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-[#FF4B72] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="edit-proj-fps" className="font-semibold text-zinc-700">
                معدل الإطارات (FPS)
              </label>
              <span dir="ltr" className="font-mono font-semibold text-[#FF4B72] tabular-nums">
                {fps} fps
              </span>
            </div>
            <input
              id="edit-proj-fps"
              type="range"
              min={1}
              max={60}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              className="mt-2 w-full accent-[#FF4B72]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-zinc-700">خلفية الورقة</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PAPER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperTexture(opt.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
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
              <div className="mt-3 flex items-center gap-2">
                {BG_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`لون ${swatch}`}
                    onClick={() => setBackgroundColor(swatch)}
                    className={`h-7 w-7 rounded-full border ${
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
                  aria-label="لون خلفية مخصص"
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-zinc-200"
                />
              </div>
            )}
          </div>

          <div className="border-t border-zinc-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">ألوان وشفافية البصلة (Onion Skin)</span>
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={project.onionSkin.tintEnabled}
                  onChange={(e) => onOnionChange({ tintEnabled: e.target.checked })}
                  className="accent-[#FF4B72]"
                />
                <span>تلوين الإطارات</span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">السابق</span>
                  <input
                    type="color"
                    aria-label="لون الإطار السابق"
                    value={project.onionSkin.beforeColor}
                    onChange={(e) => onOnionChange({ beforeColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded border border-zinc-200"
                  />
                </div>
                <input
                  type="range"
                  min={5}
                  max={70}
                  value={Math.round(project.onionSkin.beforeOpacity * 100)}
                  onChange={(e) => onOnionChange({ beforeOpacity: Number(e.target.value) / 100 })}
                  className="w-full accent-[#2B8EB0]"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">اللاحق</span>
                  <input
                    type="color"
                    aria-label="لون الإطار اللاحق"
                    value={project.onionSkin.afterColor}
                    onChange={(e) => onOnionChange({ afterColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded border border-zinc-200"
                  />
                </div>
                <input
                  type="range"
                  min={5}
                  max={70}
                  value={Math.round(project.onionSkin.afterOpacity * 100)}
                  onChange={(e) => onOnionChange({ afterOpacity: Number(e.target.value) / 100 })}
                  className="w-full accent-[#FF4B72]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="min-h-[40px] rounded-xl bg-[#FF4B72] px-5 text-sm font-semibold text-white hover:bg-[#E93860]"
          >
            حفظ التغييرات
          </button>
        </div>
      </form>
    </div>
  );
};
