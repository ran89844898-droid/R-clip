import React, { useEffect, useRef } from 'react';
import { X, Presentation, Plus, CopyPlus, Trash2, Clock } from 'lucide-react';
import { AnimationProject } from '../types/animation';
import { formatTimecode, toArabicDigits } from '../utils/timecode';
import { renderFrameToCanvas } from '../utils/canvasRender';

interface StoryboardModalProps {
  open: boolean;
  onClose: () => void;
  project: AnimationProject;
  onJumpToFrame: (index: number) => void;
  onNoteChange: (index: number, note: string) => void;
  onHoldChange: (index: number, hold: number) => void;
  onAddFrameAfter: (index: number) => void;
  onDuplicateFrame: (index: number) => void;
  onDeleteFrame: (index: number) => void;
  onExportToSlides: () => void;
}

const StoryboardThumb: React.FC<{ project: AnimationProject; frameIndex: number }> = ({
  project,
  frameIndex,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    const frame = project.frames[frameIndex];
    if (!frame) return;
    renderFrameToCanvas(project, frame, true, 0.34).then((rendered) => {
      if (!active || !ref.current) return;
      ref.current.width = rendered.width;
      ref.current.height = rendered.height;
      ref.current.getContext('2d')?.drawImage(rendered, 0, 0);
    });
    return () => {
      active = false;
    };
  }, [project, frameIndex]);

  return <canvas ref={ref} className="h-full w-full object-contain bg-white" />;
};

export const StoryboardModal: React.FC<StoryboardModalProps> = ({
  open,
  onClose,
  project,
  onJumpToFrame,
  onNoteChange,
  onHoldChange,
  onAddFrameAfter,
  onDuplicateFrame,
  onDeleteFrame,
  onExportToSlides,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storyboard-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-6 py-4">
          <div>
            <h2 id="storyboard-title" className="text-lg font-bold text-[#1E1E24]">
              لوحة القصة (Storyboard)
            </h2>
            <p className="text-xs text-zinc-500">
              {project.name} · {project.frames.length} {project.frames.length <= 10 ? 'إطارات' : 'إطاراً'} · أضف ملاحظات كل مشهد وصدّرها مباشرة إلى Google Slides
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onExportToSlides();
              }}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-[#FF4B72] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#E93860] whitespace-nowrap"
            >
              <Presentation className="h-4 w-4" />
              <span>تصدير إلى Google Slides</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق لوحة القصة"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F6F6F8] p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {project.frames.map((frame, idx) => {
              const isCurrent = idx === project.activeFrameIndex;
              return (
                <article
                  key={frame.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs ${
                    isCurrent ? 'border-[#FF4B72]' : 'border-zinc-200/80'
                  }`}
                >
                  {/* Unobstructed frame preview */}
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToFrame(idx);
                      onClose();
                    }}
                    className="block aspect-video w-full overflow-hidden border-b border-zinc-100 bg-zinc-50"
                  >
                    <StoryboardThumb project={project} frameIndex={idx} />
                  </button>

                  {/* Controls & note cleanly BELOW the preview */}
                  <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#1E1E24]">
                        إطار {toArabicDigits(idx + 1)}
                        <span className="mx-1.5 font-normal text-zinc-300">·</span>
                        <span dir="ltr" className="font-mono font-medium text-zinc-500 tabular-nums">
                          {formatTimecode(idx, project.fps)}
                        </span>
                      </span>

                      <label className="flex items-center gap-1 text-[11px] text-zinc-600">
                        <Clock className="h-3 w-3 text-zinc-400" />
                        <span>تكرار</span>
                        <select
                          aria-label={`مدة عرض إطار ${idx + 1}`}
                          value={frame.hold ?? 1}
                          onChange={(e) => onHoldChange(idx, Number(e.target.value))}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] outline-none"
                        >
                          {[1, 2, 3, 4, 6, 8, 12].map((h) => (
                            <option key={h} value={h}>
                              ×{h}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <textarea
                      rows={2}
                      value={frame.note ?? ''}
                      onChange={(e) => onNoteChange(idx, e.target.value)}
                      placeholder="اكتب ملاحظة المشهد أو الحوار..."
                      className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs text-[#1E1E24] outline-none focus:border-[#FF4B72] focus:bg-white"
                    />

                    <div className="mt-auto flex items-center justify-between gap-1 border-t border-zinc-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToFrame(idx);
                          onClose();
                        }}
                        className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#1E1E24] hover:bg-zinc-200"
                      >
                        فتح للرسم
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onAddFrameAfter(idx)}
                          title="إضافة إطار بعد هذا"
                          aria-label={`إضافة إطار بعد ${idx + 1}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateFrame(idx)}
                          title="مضاعفة الإطار"
                          aria-label={`مضاعفة إطار ${idx + 1}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                        </button>
                        {project.frames.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteFrame(idx)}
                            title="حذف الإطار"
                            aria-label={`حذف إطار ${idx + 1}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
