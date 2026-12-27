import React, { useState } from 'react';
import {
  X,
  Film,
  Image as ImageIcon,
  Grid,
  FileJson,
  Presentation,
  Download,
  ExternalLink,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { AnimationProject, ExportFormat } from '../types/animation';
import {
  exportProjectAsGif,
  exportProjectAsSpriteSheet,
  exportProjectAsWebM,
  renderFrameDataUrl,
  triggerDownload,
} from '../utils/canvasRender';
import {
  exportStoryboardToGoogleSlides,
  SlidesExportResult,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: AnimationProject;
  accessToken: string | null;
  onSignIn: () => void;
  isSigningIn: boolean;
  onAuthExpired: () => void;
  initialFormat?: ExportFormat;
}

const FORMATS: Array<{
  id: ExportFormat;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'gif', label: 'GIF متحرك', desc: 'صورة متحركة متكررة مثالية للمشاركة السريعة', icon: Film },
  { id: 'webm', label: 'فيديو WebM', desc: 'فيديو عالي الجودة بمعدل الإطارات الكامل', icon: Film },
  { id: 'png', label: 'صورة الإطار الحالي PNG', desc: 'دقة كاملة مع خيار شفافية الخلفية', icon: ImageIcon },
  { id: 'spritesheet', label: 'Sprite Sheet للألعاب', desc: 'شبكة منظمة لجميع الفريمات في صورة واحدة', icon: Grid },
  { id: 'slides', label: 'Google Slides (Storyboard)', desc: 'إنشاء عرض شرائح منظم لفريماتك وملاحظاتك', icon: Presentation },
  { id: 'json', label: 'ملف مشروع (.rkn.json)', desc: 'نسخة كاملة بالطبقات لفتحها لاحقاً', icon: FileJson },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  accessToken,
  onSignIn,
  isSigningIn,
  onAuthExpired,
  initialFormat = 'gif',
}) => {
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [includeBg, setIncludeBg] = useState(true);
  const [spriteCols, setSpriteCols] = useState(Math.min(4, Math.max(1, project.frames.length)));
  const [gifWidth, setGifWidth] = useState(Math.min(640, project.width));
  const [webmLoops, setWebmLoops] = useState(1);
  const [deckTitle, setDeckTitle] = useState(`${project.name} — Storyboard`);
  const [everyNth, setEveryNth] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [slidesResult, setSlidesResult] = useState<SlidesExportResult | null>(null);
  const [confirmSlides, setConfirmSlides] = useState(false);

  if (!open) return null;

  const safeBaseName = project.name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'rkn_animation';

  const runLocalExport = async () => {
    setExporting(true);
    setProgress(5);
    setError(null);
    setSlidesResult(null);
    try {
      if (format === 'png') {
        const dataUrl = await renderFrameDataUrl(project, project.activeFrameIndex, includeBg, 1);
        triggerDownload(dataUrl, `${safeBaseName}_frame_${project.activeFrameIndex + 1}.png`);
        setProgress(100);
        setProgressText('تم تنزيل صورة PNG بنجاح.');
      } else if (format === 'json') {
        const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
        triggerDownload(blob, `${safeBaseName}.rkn.json`);
        setProgress(100);
        setProgressText('تم تنزيل ملف المشروع بنجاح.');
      } else if (format === 'spritesheet') {
        setProgressText('جارٍ تجميع لوحة Sprite Sheet...');
        const blob = await exportProjectAsSpriteSheet(project, spriteCols, includeBg);
        triggerDownload(blob, `${safeBaseName}_spritesheet.png`);
        setProgress(100);
        setProgressText('تم تنزيل Sprite Sheet بنجاح.');
      } else if (format === 'gif') {
        setProgressText('جارٍ ترميز الصورة المتحركة GIF...');
        const blob = await exportProjectAsGif(project, gifWidth, (pct) => setProgress(pct));
        triggerDownload(blob, `${safeBaseName}.gif`);
        setProgress(100);
        setProgressText('تم تنزيل ملف GIF المتحرك بنجاح.');
      } else if (format === 'webm') {
        setProgressText('جارٍ تسجيل الفيديو WebM...');
        const blob = await exportProjectAsWebM(project, webmLoops, (pct) => setProgress(pct));
        triggerDownload(blob, `${safeBaseName}.webm`);
        setProgress(100);
        setProgressText('تم تنزيل الفيديو WebM بنجاح.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء التصدير.');
    } finally {
      setExporting(false);
    }
  };

  const runSlidesExport = async () => {
    if (!accessToken) return;
    setConfirmSlides(false);
    setExporting(true);
    setError(null);
    setSlidesResult(null);
    setProgress(2);

    try {
      const selected = project.frames
        .map((frame, index) => ({ frame, index }))
        .filter((_, idx) => idx % Math.max(1, everyNth) === 0);

      const rendered = [];
      for (let i = 0; i < selected.length; i++) {
        setProgressText(`جارٍ تجهيز صورة الفريم ${selected[i].index + 1}...`);
        const pngDataUrl = await renderFrameDataUrl(project, selected[i].index, true, 0.75);
        rendered.push({
          frameNumber: selected[i].index + 1,
          frameIndex: selected[i].index,
          pngDataUrl,
          note: selected[i].frame.note,
        });
      }

      const result = await exportStoryboardToGoogleSlides(
        accessToken,
        project,
        rendered,
        deckTitle.trim() || `${project.name} — Storyboard`,
        (cur, total, msg) => {
          setProgress(Math.round((cur / Math.max(1, total)) * 100));
          setProgressText(msg);
        }
      );
      setSlidesResult(result);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthExpired();
        setError('انتهت صلاحية جلسة Google. يرجى إعادة تسجيل الدخول.');
      } else {
        setError(err instanceof Error ? err.message : 'تعذر إنشاء عرض Google Slides.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handlePrimaryAction = () => {
    if (format === 'slides') {
      if (!accessToken) return;
      setConfirmSlides(true);
    } else {
      runLocalExport();
    }
  };

  const slidesCountPreview = project.frames.filter((_, i) => i % Math.max(1, everyNth) === 0).length;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-100 px-6 py-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-bold text-[#1E1E24]">
              تصدير ومشاركة المشروع
            </h2>
            <p className="text-xs text-zinc-500">
              {project.name} · {project.frames.length} إطار · {project.fps} FPS
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التصدير"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {FORMATS.map((item) => {
              const Icon = item.icon;
              const active = format === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFormat(item.id);
                    setError(null);
                    setSlidesResult(null);
                    setProgressText('');
                  }}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 text-right transition-colors ${
                    active
                      ? 'border-[#FF4B72] bg-[#FF4B72]/5'
                      : 'border-zinc-200 bg-white hover:bg-zinc-50'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      active ? 'bg-[#FF4B72] text-white' : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1E1E24]">{item.label}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl bg-zinc-50/90 p-4 space-y-3.5">
            {format === 'gif' && (
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="gif-width" className="text-sm font-medium text-[#1E1E24]">
                  دقة العرض (px)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="gif-width"
                    type="range"
                    min={240}
                    max={960}
                    step={40}
                    value={gifWidth}
                    onChange={(e) => setGifWidth(Number(e.target.value))}
                    className="w-36 accent-[#FF4B72]"
                  />
                  <span className="font-mono text-xs font-semibold tabular-nums">{gifWidth}px</span>
                </div>
              </div>
            )}

            {format === 'webm' && (
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="webm-loops" className="text-sm font-medium text-[#1E1E24]">
                  عدد التكرارات في الفيديو
                </label>
                <select
                  id="webm-loops"
                  value={webmLoops}
                  onChange={(e) => setWebmLoops(Number(e.target.value))}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#FF4B72]"
                >
                  <option value={1}>مرة واحدة</option>
                  <option value={2}>مرتان</option>
                  <option value={3}>3 مرات</option>
                  <option value={5}>5 مرات</option>
                </select>
              </div>
            )}

            {(format === 'png' || format === 'spritesheet') && (
              <label className="flex items-center justify-between gap-3 text-sm font-medium text-[#1E1E24]">
                <span>تضمين لون وملمس الخلفية</span>
                <input
                  type="checkbox"
                  checked={includeBg}
                  onChange={(e) => setIncludeBg(e.target.checked)}
                  className="h-4.5 w-4.5 accent-[#FF4B72]"
                />
              </label>
            )}

            {format === 'spritesheet' && (
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="sprite-cols" className="text-sm font-medium text-[#1E1E24]">
                  عدد الأعمدة في الشبكة
                </label>
                <input
                  id="sprite-cols"
                  type="number"
                  min={1}
                  max={Math.max(1, project.frames.length)}
                  value={spriteCols}
                  onChange={(e) => setSpriteCols(Math.max(1, Number(e.target.value)))}
                  className="w-20 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-center font-mono text-sm tabular-nums"
                />
              </div>
            )}

            {format === 'slides' && (
              <div className="space-y-3">
                {!accessToken ? (
                  <div className="flex flex-col items-center gap-3 py-3 text-center">
                    <Sparkles className="h-6 w-6 text-[#FF4B72]" />
                    <p className="text-sm text-zinc-600">
                      سجّل الدخول بحساب Google لإنشاء عرض <strong>Google Slides</strong> حقيقي وإضافة صور الفريمات تلقائياً.
                    </p>
                    <GoogleSignInButton onClick={onSignIn} loading={isSigningIn} />
                  </div>
                ) : (
                  <>
                    <div>
                      <label htmlFor="deck-title" className="block text-xs font-semibold text-zinc-700">
                        عنوان عرض Google Slides
                      </label>
                      <input
                        id="deck-title"
                        type="text"
                        value={deckTitle}
                        onChange={(e) => setDeckTitle(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-[#FF4B72]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <label htmlFor="every-nth" className="text-sm font-medium text-[#1E1E24]">
                        تصدير إطار كل
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          id="every-nth"
                          value={everyNth}
                          onChange={(e) => setEveryNth(Number(e.target.value))}
                          className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm outline-none"
                        >
                          <option value={1}>كل الفريمات</option>
                          <option value={2}>فريم من كل ٢</option>
                          <option value={3}>فريم من كل ٣</option>
                          <option value={4}>فريم من كل ٤</option>
                        </select>
                        <span className="text-xs text-zinc-500">
                          ({slidesCountPreview} شريحة)
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {format === 'json' && (
              <p className="text-xs leading-relaxed text-zinc-600">
                يحتفظ ملف <span className="font-mono">.rkn.json</span> بجميع الطبقات والفريمات وملاحظات المشاهد، ويمكنك إعادة فتحه محلياً أو رفعه إلى Google Drive.
              </p>
            )}
          </div>

          {exporting && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-600">
                <span>{progressText || 'جارٍ التصدير...'}</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full bg-[#FF4B72] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {!exporting && progressText && !error && !slidesResult && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
              <span>{progressText}</span>
            </div>
          )}

          {slidesResult && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-emerald-900">تم إنشاء عرض Google Slides!</p>
                  <p className="text-xs text-emerald-700">
                    {slidesResult.title} · {slidesResult.slideCount} شريحة
                  </p>
                </div>
              </div>
              <a
                href={slidesResult.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <span>فتح العرض</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-zinc-200 px-5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
          >
            إغلاق
          </button>
          {(format !== 'slides' || accessToken) && (
            <button
              type="button"
              disabled={exporting}
              onClick={handlePrimaryAction}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#FF4B72] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#E93860] disabled:opacity-60 whitespace-nowrap"
            >
              {format === 'slides' ? (
                <>
                  <Presentation className="h-4 w-4" />
                  <span>إنشاء Storyboard</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>تصدير الآن</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmSlides}
        title="إنشاء عرض Google Slides؟"
        description={`سيتم رفع ${slidesCountPreview} صورة إطار إلى Google Drive وإنشاء عرض Google Slides جديد بعنوان "${deckTitle}".`}
        confirmLabel="موافق وإنشاء العرض"
        onConfirm={runSlidesExport}
        onCancel={() => setConfirmSlides(false)}
      />
    </div>
  );
};
