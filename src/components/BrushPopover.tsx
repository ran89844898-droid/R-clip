import React from 'react';
import { BrushSettings, BrushStyle, DEFAULT_SWATCHES } from '../types/animation';
import { PenTool, Pencil, Highlighter, Feather, Wind, Sparkles, X } from 'lucide-react';

interface BrushPopoverProps {
  open: boolean;
  onClose: () => void;
  settings: BrushSettings;
  recentColors: string[];
  mode: 'brush' | 'eraser';
  onChange: (patch: Partial<BrushSettings>) => void;
  onColorPick: (color: string) => void;
}

const BRUSH_STYLES: Array<{ id: BrushStyle; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'pen', label: 'قلم حبر', icon: PenTool },
  { id: 'pencil', label: 'رصاص', icon: Pencil },
  { id: 'marker', label: 'ماركر', icon: Highlighter },
  { id: 'calligraphy', label: 'خط عربي', icon: Feather },
  { id: 'airbrush', label: 'إيربرش', icon: Wind },
  { id: 'spray', label: 'بخاخ', icon: Sparkles },
];

export const BrushPopover: React.FC<BrushPopoverProps> = ({
  open,
  onClose,
  settings,
  recentColors,
  mode,
  onChange,
  onColorPick,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed top-[128px] left-1/2 z-[70] w-[min(92vw,340px)] -translate-x-1/2 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xl md:top-[132px]"
      role="dialog"
      aria-label={mode === 'eraser' ? 'إعدادات الممحاة' : 'إعدادات الفرشاة واللون'}
    >
      <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
        <h3 className="text-sm font-bold text-[#1E1E24]">
          {mode === 'eraser' ? 'إعدادات الممحاة' : 'إعدادات الفرشاة والألوان'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق إعدادات الفرشاة"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-[#1E1E24]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mode === 'eraser' ? (
        <div className="mt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-700">حجم الممحاة</span>
              <span className="font-mono font-semibold text-[#FF4B72] tabular-nums">
                {settings.eraserSize}px
              </span>
            </div>
            <input
              type="range"
              min={4}
              max={120}
              value={settings.eraserSize}
              onChange={(e) => onChange({ eraserSize: Number(e.target.value) })}
              className="mt-2 w-full accent-[#FF4B72]"
            />
          </div>
          <div className="flex items-center justify-center rounded-xl bg-zinc-50 py-5">
            <div
              className="rounded-full border-2 border-[#1E1E24]/70 bg-white"
              style={{
                width: Math.min(72, Math.max(8, settings.eraserSize)),
                height: Math.min(72, Math.max(8, settings.eraserSize)),
              }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {BRUSH_STYLES.map((style) => {
              const Icon = style.icon;
              const active = settings.style === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onChange({ style: style.id })}
                  className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#FF4B72] text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="whitespace-nowrap">{style.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700">حجم الخط</span>
                <span className="font-mono font-semibold text-[#FF4B72] tabular-nums">
                  {settings.size}px
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={80}
                value={settings.size}
                onChange={(e) => onChange({ size: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[#FF4B72]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700">الشفافية</span>
                <span className="font-mono font-semibold text-[#1E1E24] tabular-nums">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(settings.opacity * 100)}
                onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
                className="mt-1.5 w-full accent-[#FF4B72]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700">تنعيم المسار</span>
                <span className="font-mono font-semibold text-[#1E1E24] tabular-nums">
                  {Math.round(settings.smoothing * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={95}
                value={Math.round(settings.smoothing * 100)}
                onChange={(e) => onChange({ smoothing: Number(e.target.value) / 100 })}
                className="mt-1.5 w-full accent-[#FF4B72]"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-zinc-100 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">الألوان</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-500 uppercase">
                  {settings.color}
                </span>
                <input
                  type="color"
                  aria-label="اختيار لون مخصص"
                  value={settings.color}
                  onChange={(e) => onColorPick(e.target.value)}
                  className="h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-zinc-300 bg-transparent"
                />
              </div>
            </div>

            <div className="grid grid-cols-8 gap-1.5">
              {DEFAULT_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`اختيار اللون ${swatch}`}
                  onClick={() => onColorPick(swatch)}
                  className={`h-7 w-7 rounded-full border transition-transform ${
                    settings.color.toLowerCase() === swatch.toLowerCase()
                      ? 'scale-110 border-[#FF4B72] ring-2 ring-[#FF4B72]/35'
                      : 'border-zinc-200 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>

            {recentColors.length > 0 && (
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[11px] text-zinc-400">الأخيرة:</span>
                {recentColors.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`لون حديث ${c}`}
                    onClick={() => onColorPick(c)}
                    className="h-5 w-5 rounded-full border border-zinc-200"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
