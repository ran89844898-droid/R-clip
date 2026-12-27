import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Repeat,
  Music,
  CopyPlus,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Pencil,
  Clock,
  Check,
  PanelRightClose,
  PanelRightOpen,
  PanelBottomClose,
  PanelBottomOpen,
} from 'lucide-react';
import { AnimationProject, StudioMode } from '../types/animation';
import { formatTimecode, toArabicDigits } from '../utils/timecode';

interface StudioTimelineProps {
  project: AnimationProject;
  mode: StudioMode;
  isPlaying: boolean;
  loop: boolean;
  muted: boolean;
  displayFrameIndex: number;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onToggleMute: () => void;
  onSelectFrame: (index: number) => void;
  onAddFrame: () => void;
  onDuplicateFrame: (index: number) => void;
  onDeleteFrame: (index: number) => void;
  onReorderFrame: (fromIndex: number, toIndex: number) => void;
  onSetFrameHold: (index: number, hold: number) => void;
  onStepFrame: (delta: number) => void;
  onFpsChange: (fps: number) => void;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (layerId: string) => void;
  onReorderLayer: (fromIndex: number, toIndex: number) => void;
  onRenameLayer: (layerId: string, newName: string) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onToggleLayerLock: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onLayerOpacityChange: (layerId: string, opacity: number) => void;
  onRemoveAudio?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  layersCollapsed?: boolean;
  onToggleLayersCollapsed?: () => void;
}

const FPS_PRESETS = [6, 8, 12, 15, 24, 30, 60];
const HOLD_OPTIONS = [1, 2, 3, 4, 6, 8];

export const StudioTimeline: React.FC<StudioTimelineProps> = ({
  project,
  mode,
  isPlaying,
  loop,
  muted,
  displayFrameIndex,
  onTogglePlay,
  onToggleLoop,
  onToggleMute,
  onSelectFrame,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onReorderFrame,
  onSetFrameHold,
  onStepFrame,
  onFpsChange,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onReorderLayer,
  onRenameLayer,
  onToggleLayerVisibility,
  onToggleLayerLock,
  onDeleteLayer,
  onLayerOpacityChange,
  onRemoveAudio,
  collapsed,
  onToggleCollapsed,
  layersCollapsed,
  onToggleLayersCollapsed,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [internalLayersCollapsed, setInternalLayersCollapsed] = useState(false);
  const isTimelineCollapsed = collapsed ?? internalCollapsed;
  const isLayersCollapsed = layersCollapsed ?? internalLayersCollapsed;
  const toggleTimeline = onToggleCollapsed ?? (() => setInternalCollapsed((v) => !v));
  const toggleLayers = onToggleLayersCollapsed ?? (() => setInternalLayersCollapsed((v) => !v));

  const activeLayer = project.layers.find((l) => l.id === project.activeLayerId);
  const activeFrame = project.frames[displayFrameIndex];
  const activeFrameBtnRef = useRef<HTMLButtonElement>(null);
  const [dragFrameIdx, setDragFrameIdx] = useState<number | null>(null);
  const [dropFrameIdx, setDropFrameIdx] = useState<number | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerName, setEditingLayerName] = useState('');

  useEffect(() => {
    activeFrameBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [displayFrameIndex, mode]);

  const startRename = (layerId: string, currentName: string) => {
    setEditingLayerId(layerId);
    setEditingLayerName(currentName);
  };

  const commitRename = () => {
    if (editingLayerId && editingLayerName.trim()) {
      onRenameLayer(editingLayerId, editingLayerName.trim());
    }
    setEditingLayerId(null);
  };

  const fpsOptions = FPS_PRESETS.includes(project.fps)
    ? FPS_PRESETS
    : [...FPS_PRESETS, project.fps].sort((a, b) => a - b);

  if (isTimelineCollapsed) {
    return (
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-t border-zinc-200/80 bg-white px-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف التشغيل' : 'تشغيل الرسوم المتحركة'}
            className="flex h-7 w-8 items-center justify-center rounded-lg bg-[#1E1E24] text-white transition-colors hover:bg-[#FF4B72]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label="الإطار السابق"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <SkipBack className="h-3.5 w-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label="الإطار التالي"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <SkipForward className="h-3.5 w-3.5 fill-current" />
          </button>
          <span
            dir="ltr"
            className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E1E24] tabular-nums"
          >
            {formatTimecode(displayFrameIndex, project.fps)}
          </span>
          <span className="text-[11px] font-semibold text-zinc-500 tabular-nums">
            إطار {toArabicDigits(displayFrameIndex + 1)} / {toArabicDigits(project.frames.length)}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTimeline}
          aria-label="إظهار الخط الزمني"
          className="flex h-7 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-semibold text-[#1E1E24] transition-colors hover:border-[#FF4B72]/50 hover:bg-[#FF4B72]/5 hover:text-[#FF4B72] whitespace-nowrap"
        >
          <PanelBottomOpen className="h-3.5 w-3.5" />
          <span>إظهار الخط الزمني</span>
        </button>
      </div>
    );
  }

  if (mode === 'studio') {
    // Compact Studio single-row timeline matching FlipaClip screenshot #3
    return (
      <div className="mx-auto w-full max-w-4xl px-3 pb-2">
        <div className="flex items-center gap-2 rounded-3xl border border-zinc-200/80 bg-white px-2.5 py-2 shadow-sm">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              const curIdx = project.layers.findIndex((l) => l.id === project.activeLayerId);
              const nextLayer = project.layers[(curIdx + 1) % project.layers.length];
              if (nextLayer) onSelectLayer(nextLayer.id);
            }}
            title="اضغط للتبديل بين الطبقات"
            className="flex h-12 min-w-[74px] shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-white px-3 text-xs font-bold italic text-[#1E1E24] shadow-xs hover:bg-zinc-50 whitespace-nowrap"
          >
            {activeLayer?.name ?? 'ink'}
          </button>

          <div className="timeline-scroll flex flex-1 items-center gap-2 overflow-x-auto px-1 py-0.5">
            {project.frames.map((frame, idx) => {
              const isActive = idx === displayFrameIndex;
              const hold = frame.hold ?? 1;
              const thumbUrl = activeLayer ? frame.layers[activeLayer.id] : undefined;
              return (
                <button
                  key={frame.id}
                  ref={isActive ? activeFrameBtnRef : undefined}
                  type="button"
                  draggable
                  onDragStart={() => setDragFrameIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropFrameIdx(idx);
                  }}
                  onDragLeave={() => setDropFrameIdx(null)}
                  onDrop={() => {
                    if (dragFrameIdx !== null && dragFrameIdx !== idx) {
                      onReorderFrame(dragFrameIdx, idx);
                    }
                    setDragFrameIdx(null);
                    setDropFrameIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragFrameIdx(null);
                    setDropFrameIdx(null);
                  }}
                  onClick={() => onSelectFrame(idx)}
                  aria-label={`الإطار ${idx + 1}`}
                  className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-transform ${
                    dropFrameIdx === idx && dragFrameIdx !== idx
                      ? 'border-sky-500 ring-2 ring-sky-400/40'
                      : isActive
                        ? 'border-[#FF4B72] scale-[1.03]'
                        : 'border-zinc-200 hover:border-zinc-300'
                  } checkerboard-bg`}
                >
                  {thumbUrl && (
                    <img
                      src={thumbUrl}
                      alt=""
                      className="h-full w-full object-contain pointer-events-none"
                    />
                  )}
                  <span
                    className={`absolute top-1 left-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                      isActive ? 'bg-[#FF4B72] text-white' : 'bg-black/60 text-white'
                    }`}
                  >
                    {toArabicDigits(idx + 1)}
                    {hold > 1 ? ` ×${hold}` : ''}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onAddFrame}
              aria-label="إضافة إطار جديد"
              className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 text-zinc-500 transition-colors hover:border-[#FF4B72] hover:bg-[#FF4B72]/5 hover:text-[#FF4B72]"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف التشغيل' : 'تشغيل الرسوم المتحركة'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#1E1E24] transition-colors hover:bg-zinc-100"
          >
            {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
          </button>

          <button
            type="button"
            onClick={toggleTimeline}
            title="طي الخط الزمني"
            aria-label="طي الخط الزمني"
            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
          >
            <PanelBottomClose className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Classic Multi-Layer Timeline matching FlipaClip screenshots #2, #4, #5
  return (
    <div className="bg-white border-t border-zinc-200/80">
      {/* Transport & Active Frame Quick Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2 pb-1.5">
        {/* Playback transport controls */}
        <div className="mx-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-zinc-200/70 bg-white px-2 py-1 shadow-xs sm:mx-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label="الإطار التالي"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-700 hover:bg-zinc-100"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف التشغيل' : 'تشغيل الرسوم المتحركة'}
            className="flex h-8 w-9 items-center justify-center rounded-lg bg-[#1E1E24] text-white transition-colors hover:bg-[#FF4B72]"
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label="الإطار السابق"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-700 hover:bg-zinc-100"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label={loop ? 'إيقاف التكرار' : 'تفعيل التكرار'}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              loop ? 'text-[#FF4B72] bg-[#FF4B72]/10' : 'text-zinc-500 hover:bg-zinc-100'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <span
            data-testid="timecode-display"
            dir="ltr"
            className="rounded-lg bg-zinc-100 px-2 py-1 font-mono text-xs font-semibold text-[#1E1E24] tabular-nums"
          >
            {formatTimecode(displayFrameIndex, project.fps)}
          </span>

          <select
            aria-label="سرعة الإطارات (FPS)"
            dir="ltr"
            value={project.fps}
            onChange={(e) => onFpsChange(Number(e.target.value))}
            className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 font-mono text-[11px] font-semibold text-zinc-700 outline-none focus:border-[#FF4B72]"
          >
            {fpsOptions.map((fpsVal) => (
              <option key={fpsVal} value={fpsVal}>
                {fpsVal} fps
              </option>
            ))}
          </select>
        </div>

        {/* Active frame quick actions (move, hold duration, duplicate, delete) */}
        <div className="mx-auto flex items-center gap-1 rounded-xl border border-zinc-200/70 bg-zinc-50 px-1.5 py-1 text-[11px] sm:mx-0">
          <button
            type="button"
            disabled={displayFrameIndex <= 0}
            onClick={() => onReorderFrame(displayFrameIndex, displayFrameIndex - 1)}
            title="نقل الإطار لليمين"
            aria-label="نقل الإطار لليمين"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 hover:bg-white disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={displayFrameIndex >= project.frames.length - 1}
            onClick={() => onReorderFrame(displayFrameIndex, displayFrameIndex + 1)}
            title="نقل الإطار لليسار"
            aria-label="نقل الإطار لليسار"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 hover:bg-white disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <label className="mx-0.5 flex items-center gap-1 rounded-lg bg-white px-1.5 py-0.5 border border-zinc-200/80 text-zinc-600">
            <Clock className="h-3 w-3 text-zinc-400" />
            <span className="hidden sm:inline text-[10px]">مدة</span>
            <select
              aria-label="مدة عرض الإطار الحالي"
              dir="ltr"
              value={activeFrame?.hold ?? 1}
              onChange={(e) => onSetFrameHold(displayFrameIndex, Number(e.target.value))}
              className="bg-transparent font-mono text-[11px] font-semibold text-[#1E1E24] outline-none"
            >
              {HOLD_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  ×{h}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => onDuplicateFrame(displayFrameIndex)}
            title="مضاعفة الإطار الحالي"
            aria-label="مضاعفة الإطار الحالي"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 hover:bg-white hover:text-[#1E1E24]"
          >
            <CopyPlus className="h-3.5 w-3.5" />
          </button>

          {project.frames.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteFrame(displayFrameIndex)}
              title="حذف الإطار الحالي"
              aria-label="حذف الإطار الحالي"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <span className="mx-0.5 h-4 w-px bg-zinc-200" aria-hidden="true" />

          <button
            type="button"
            onClick={toggleLayers}
            title={isLayersCollapsed ? 'إظهار لوحة الطبقات' : 'طي لوحة الطبقات'}
            aria-label={isLayersCollapsed ? 'إظهار لوحة الطبقات' : 'طي لوحة الطبقات'}
            aria-pressed={isLayersCollapsed}
            className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isLayersCollapsed
                ? 'bg-[#FF4B72]/10 text-[#FF4B72]'
                : 'text-zinc-600 hover:bg-white hover:text-[#1E1E24]'
            }`}
          >
            {isLayersCollapsed ? (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">طبقات</span>
              </>
            ) : (
              <PanelRightClose className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTimeline}
            title="طي الخط الزمني"
            aria-label="طي الخط الزمني"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white hover:text-[#1E1E24]"
          >
            <PanelBottomClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Multi-layer grid */}
      <div className="flex max-h-[214px] overflow-hidden border-t border-zinc-100">
        {/* Pinned layer headers (start side in RTL) */}
        {!isLayersCollapsed && (
          <div className="flex w-[138px] shrink-0 flex-col border-l border-zinc-200/80 bg-zinc-50/70 sm:w-[186px]">
            <div className="flex h-8 items-center border-b border-zinc-200/70">
              <button
                type="button"
                onClick={onAddLayer}
                aria-label="إضافة طبقة جديدة"
                className="flex h-full flex-1 items-center justify-center gap-1 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100"
              >
                <Plus className="h-4 w-4" />
                <span>طبقة</span>
              </button>
              <button
                type="button"
                onClick={toggleLayers}
                title="طي لوحة الطبقات"
                aria-label="طي الطبقات"
                className="flex h-full w-8 shrink-0 items-center justify-center border-r border-zinc-200/70 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
              </button>
            </div>

          <div className="timeline-scroll flex-1 overflow-y-auto">
            {project.layers.map((layer, layerIdx) => {
              const isSelected = layer.id === project.activeLayerId;
              const isEditing = editingLayerId === layer.id;
              return (
                <div
                  key={layer.id}
                  className={`flex h-[60px] flex-col justify-between border-b border-zinc-100 px-2 py-1.5 transition-colors ${
                    isSelected ? 'bg-white ring-1 ring-inset ring-[#FF4B72]/40' : 'hover:bg-white/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editingLayerName}
                          onChange={(e) => setEditingLayerName(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingLayerId(null);
                          }}
                          className="h-5 min-w-0 flex-1 rounded border border-[#FF4B72] bg-white px-1 text-[11px] font-semibold outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="حفظ اسم الطبقة"
                          className="shrink-0 text-[#FF4B72]"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectLayer(layer.id)}
                        onDoubleClick={() => startRename(layer.id, layer.name)}
                        title="اضغط للتحديد · ضغطتين لإعادة التسمية"
                        className="min-w-0 flex-1 truncate text-right text-xs font-bold italic text-[#1E1E24]"
                      >
                        {layer.name}
                      </button>
                    )}

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startRename(layer.id, layer.name)}
                        aria-label={`إعادة تسمية ${layer.name}`}
                        className="hidden shrink-0 text-zinc-400 hover:text-[#1E1E24] sm:block"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleLayerVisibility(layer.id)}
                      aria-label={layer.visible ? `إخفاء ${layer.name}` : `إظهار ${layer.name}`}
                      className="shrink-0 text-zinc-500 hover:text-[#1E1E24]"
                    >
                      {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-zinc-300" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLayerLock(layer.id)}
                      aria-label={layer.locked ? `فتح قفل ${layer.name}` : `قفل ${layer.name}`}
                      className="shrink-0 text-zinc-500 hover:text-[#1E1E24]"
                    >
                      {layer.locked ? <Lock className="h-3 w-3 text-[#FF4B72]" /> : <Unlock className="h-3 w-3 text-zinc-400" />}
                    </button>
                  </div>

                  <div className="flex min-w-0 items-center gap-1">
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(layer.opacity * 100)}
                      aria-label={`شفافية طبقة ${layer.name}`}
                      onChange={(e) => onLayerOpacityChange(layer.id, Number(e.target.value) / 100)}
                      className="h-1.5 w-full min-w-0 flex-1 accent-[#FF4B72]"
                    />
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layerIdx, layerIdx - 1)}
                      disabled={layerIdx <= 0}
                      aria-label={`رفع طبقة ${layer.name}`}
                      className="hidden shrink-0 p-0.5 text-zinc-400 hover:text-[#1E1E24] disabled:opacity-25 sm:block"
                    >
                      <ChevronUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layerIdx, layerIdx + 1)}
                      disabled={layerIdx >= project.layers.length - 1}
                      aria-label={`خفض طبقة ${layer.name}`}
                      className="hidden shrink-0 p-0.5 text-zinc-400 hover:text-[#1E1E24] disabled:opacity-25 sm:block"
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateLayer(layer.id)}
                      title="مضاعفة الطبقة"
                      aria-label={`مضاعفة طبقة ${layer.name}`}
                      className="shrink-0 p-0.5 text-zinc-400 hover:text-[#1E1E24]"
                    >
                      <CopyPlus className="h-3 w-3" />
                    </button>
                    {project.layers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteLayer(layer.id)}
                        aria-label={`حذف طبقة ${layer.name}`}
                        className="shrink-0 p-0.5 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {project.audioTrack && (
              <div className="flex h-[36px] items-center justify-between border-b border-zinc-100 bg-sky-50/70 px-2">
                <div className="flex min-w-0 items-center gap-1 text-[11px] font-semibold text-sky-800">
                  <Music className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{project.audioTrack.name}</span>
                </div>
                {onRemoveAudio && (
                  <button
                    type="button"
                    onClick={onRemoveAudio}
                    aria-label="حذف المسار الصوتي"
                    className="text-sky-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
          </div>
        )}

        {/* Scrollable frame tracks */}
        <div className="timeline-scroll flex-1 overflow-x-auto overflow-y-auto">
          <div className="inline-flex min-w-full flex-col">
            {/* Frame number ruler */}
            <div className="flex h-8 items-center gap-1.5 border-b border-zinc-200/70 bg-white px-2">
              {project.frames.map((frame, idx) => {
                const isActive = idx === displayFrameIndex;
                const hold = frame.hold ?? 1;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    draggable
                    onDragStart={() => setDragFrameIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropFrameIdx(idx);
                    }}
                    onDragLeave={() => setDropFrameIdx(null)}
                    onDrop={() => {
                      if (dragFrameIdx !== null && dragFrameIdx !== idx) {
                        onReorderFrame(dragFrameIdx, idx);
                      }
                      setDragFrameIdx(null);
                      setDropFrameIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragFrameIdx(null);
                      setDropFrameIdx(null);
                    }}
                    onClick={() => onSelectFrame(idx)}
                    title={frame.note ? `ملاحظة: ${frame.note}` : 'اسحب لإعادة الترتيب'}
                    className={`flex h-6 w-[76px] shrink-0 items-center justify-center gap-1 rounded-md text-xs font-bold transition-colors tabular-nums cursor-grab active:cursor-grabbing ${
                      dropFrameIdx === idx && dragFrameIdx !== idx
                        ? 'bg-sky-500 text-white'
                        : isActive
                          ? 'bg-[#1E1E24] text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    <span>{toArabicDigits(idx + 1)}</span>
                    {hold > 1 && (
                      <span
                        dir="ltr"
                        className={`font-mono text-[9px] font-bold ${
                          isActive ? 'text-[#FF8DA6]' : 'text-[#FF4B72]'
                        }`}
                      >
                        ×{hold}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onAddFrame}
                aria-label="إضافة إطار جديد في الخط الزمني"
                className="flex h-6 w-12 shrink-0 items-center justify-center rounded-md border border-dashed border-zinc-300 text-zinc-500 hover:border-[#FF4B72] hover:text-[#FF4B72]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Layer thumbnail rows */}
            {project.layers.map((layer) => {
              const isLayerActive = layer.id === project.activeLayerId;
              return (
                <div
                  key={layer.id}
                  className={`flex h-[60px] items-center gap-1.5 border-b border-zinc-100 px-2 ${
                    isLayerActive ? 'bg-[#FF4B72]/[0.03]' : ''
                  }`}
                >
                  {project.frames.map((frame, idx) => {
                    const isFrameActive = idx === displayFrameIndex;
                    const cellActive = isFrameActive && isLayerActive;
                    const thumbUrl = frame.layers[layer.id];
                    return (
                      <button
                        key={frame.id}
                        ref={cellActive ? activeFrameBtnRef : undefined}
                        type="button"
                        onClick={() => {
                          onSelectLayer(layer.id);
                          onSelectFrame(idx);
                        }}
                        aria-label={`${layer.name} إطار ${idx + 1}`}
                        className={`relative h-[46px] w-[76px] shrink-0 overflow-hidden rounded-lg border-2 transition-colors checkerboard-bg ${
                          cellActive
                            ? 'border-[#FF4B72] ring-1 ring-[#FF4B72]/30'
                            : isFrameActive
                              ? 'border-zinc-400'
                              : 'border-zinc-200/80 hover:border-zinc-300'
                        } ${layer.visible ? '' : 'opacity-40'}`}
                      >
                        {thumbUrl && (
                          <img
                            src={thumbUrl}
                            alt=""
                            className="h-full w-full object-contain pointer-events-none"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* Optional Audio waveform track */}
            {project.audioTrack && (
              <div className="flex h-[36px] items-center gap-0.5 border-b border-zinc-100 bg-sky-50/40 px-2">
                {project.audioTrack.waveform.map((amp, i) => (
                  <div
                    key={i}
                    className="w-1.5 rounded-full bg-sky-500/70"
                    style={{ height: `${Math.max(4, Math.round(amp * 26))}px` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
