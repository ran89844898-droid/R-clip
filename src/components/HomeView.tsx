import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  Rocket,
  Plus,
  Film,
  Search,
  Trash2,
  FolderOpen,
  Play,
  Pause,
  Cloud,
  LogOut,
  Menu,
  X,
  Upload,
} from 'lucide-react';
import { AnimationProject, HomeTab } from '../types/animation';
import { filterProjects } from '../utils/projectOps';
import { formatDuration } from '../utils/timecode';
import { renderFrameToCanvas } from '../utils/canvasRender';
import { STUDIO_TEMPLATES, AnimationTemplate } from '../utils/sampleArtwork';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';

interface HomeViewProps {
  projects: AnimationProject[];
  userEmail?: string | null;
  userName?: string | null;
  accessToken: string | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onLogout: () => void;
  onOpenProject: (project: AnimationProject) => void;
  onCreateNew: () => void;
  onCreateFromTemplate: (template: AnimationTemplate) => void;
  onDeleteProject: (projectId: string) => void;
  onImportLocalJson: (file: File) => void;
  onOpenDrive: () => void;
}

const ProjectThumbnail: React.FC<{ project: AnimationProject }> = ({ project }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    const render = async () => {
      const c = canvasRef.current;
      if (!c) return;
      const frame = project.frames[project.activeFrameIndex] || project.frames[0];
      if (!frame) return;
      const rendered = await renderFrameToCanvas(project, frame, true, 0.42);
      if (!active) return;
      c.width = rendered.width;
      c.height = rendered.height;
      c.getContext('2d')?.drawImage(rendered, 0, 0);
    };
    render();
    return () => {
      active = false;
    };
  }, [project]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full object-cover"
    />
  );
};

const WatchPlayerCard: React.FC<{ project: AnimationProject; onOpen: () => void }> = ({
  project,
  onOpen,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    if (!playing || project.frames.length <= 1) return;
    const ms = Math.max(40, Math.round(1000 / Math.max(1, project.fps)));
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % project.frames.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, project.frames.length, project.fps]);

  useEffect(() => {
    let active = true;
    const frame = project.frames[frameIdx];
    if (!frame) return;
    renderFrameToCanvas(project, frame, true, 0.55).then((rendered) => {
      if (!active || !canvasRef.current) return;
      canvasRef.current.width = rendered.width;
      canvasRef.current.height = rendered.height;
      canvasRef.current.getContext('2d')?.drawImage(rendered, 0, 0);
    });
    return () => {
      active = false;
    };
  }, [project, frameIdx]);

  return (
    <div className="overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-xs">
      <div className="aspect-video bg-[#F6F6F8]">
        <canvas ref={canvasRef} className="h-full w-full object-contain" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-5 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? `إيقاف ${project.name}` : `تشغيل ${project.name}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E1E24] text-white transition-colors hover:bg-[#FF4B72]"
          >
            {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-[#1E1E24]">{project.name}</h3>
            <p className="text-xs text-zinc-500">
              <span dir="ltr" className="font-mono tabular-nums">
                {project.fps} fps · {formatDuration(project.frames.length, project.fps)}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{project.frames.length} إطاراً</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="rounded-xl bg-[#FF4B72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E93860] whitespace-nowrap"
        >
          تعديل في الاستوديو
        </button>
      </div>
    </div>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  projects,
  userEmail,
  userName,
  accessToken,
  isSigningIn,
  onSignIn,
  onLogout,
  onOpenProject,
  onCreateNew,
  onCreateFromTemplate,
  onDeleteProject,
  onImportLocalJson,
  onOpenDrive,
}) => {
  const [activeTab, setActiveTab] = useState<HomeTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AnimationProject | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = filterProjects(projects, searchQuery);

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFD] text-[#1E1E24]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportLocalJson(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top RKN Brand Header matching FlipaClip screenshot #1 */}
      <header className="sticky top-0 z-30 border-b border-zinc-100 bg-white/95 px-4 py-3 backdrop-blur-md md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="القائمة الجانبية"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#1E1E24] transition-colors hover:bg-zinc-100"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Signature RKN Gradient Banner */}
          <div className="rkn-brand-pill flex h-11 flex-1 max-w-md items-center justify-center rounded-full px-8 shadow-md shadow-[#5b4fe9]/15">
            <span
              className="text-2xl font-bold tracking-wider text-white select-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              RKN
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenDrive}
            aria-label="Google Drive"
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-[#1E1E24] transition-colors hover:bg-zinc-50 whitespace-nowrap"
          >
            <Cloud className="h-4 w-4 text-[#FF4B72]" />
            <span className="hidden sm:inline">{accessToken ? 'Drive متصل' : 'ربط Drive'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8">
        {activeTab === 'home' && (
          <section>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#1E1E24] md:text-2xl">مشاريعي</h1>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {projects.length === 1
                    ? 'مشروع واحد'
                    : projects.length === 2
                      ? 'مشروعان'
                      : `${projects.length} ${projects.length <= 10 ? 'مشاريع' : 'مشروعاً'}`}{' '}
                  · اضغط على أي مشروع لفتحه ومتابعة الرسم
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">استيراد مشروع</span>
                </button>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF4B72] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#E93860] whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>مشروع جديد</span>
                </button>
              </div>
            </div>

            {projects.length === 0 ? (
              <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white py-16 text-center px-6">
                <Film className="h-10 w-10 text-zinc-300" />
                <h2 className="mt-3 text-base font-bold text-[#1E1E24]">لا توجد مشاريع بعد</h2>
                <p className="mt-1 max-w-sm text-sm text-zinc-500">
                  ابدأ أول رسم متحرك لك إطاراً بإطار أو افتح مشروعاً محفوظاً من Google Drive.
                </p>
                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="rounded-xl bg-[#FF4B72] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E93860]"
                  >
                    إنشاء أول مشروع
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDrive}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    فتح من Drive
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 md:gap-6">
                {projects.map((proj) => (
                  <article key={proj.id} className="group flex flex-col">
                    <div className="overflow-hidden rounded-[22px] border border-zinc-200/80 bg-white shadow-[0_3px_14px_rgba(30,30,36,0.05)] transition-transform duration-150 group-hover:-translate-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj)}
                        aria-label={`فتح مشروع ${proj.name}`}
                        className="block aspect-[4/3] w-full overflow-hidden paper-texture"
                      >
                        <ProjectThumbnail project={proj} />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-start justify-between gap-2 px-1">
                      <div className="min-w-0 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj)}
                          className="block max-w-full truncate text-sm font-bold text-[#1E1E24] hover:text-[#FF4B72]"
                        >
                          {proj.name}
                        </button>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          <span dir="ltr" className="font-mono tabular-nums">
                            {proj.fps} fps · {formatDuration(proj.frames.length, proj.fps)}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            {proj.frames.length} {proj.frames.length <= 10 ? 'إطارات' : 'إطاراً'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(proj)}
                        aria-label={`حذف مشروع ${proj.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}

                {/* Balanced New Project tile inside grid */}
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="group flex flex-col items-center justify-center aspect-[4/3] rounded-[22px] border-2 border-dashed border-zinc-200 bg-white/70 p-4 text-zinc-500 transition-colors hover:border-[#FF4B72] hover:bg-[#FF4B72]/[0.03] hover:text-[#FF4B72]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 transition-colors group-hover:bg-[#FF4B72] group-hover:text-white">
                    <Plus className="h-6 w-6" />
                  </div>
                  <span className="mt-2.5 text-sm font-semibold">مشروع جديد</span>
                </button>
              </div>
            )}
          </section>
        )}

        {activeTab === 'explore' && (
          <section>
            <h1 className="text-xl font-bold text-[#1E1E24] md:text-2xl">قوالب جاهزة للبدء</h1>
            <p className="mt-1 text-sm text-zinc-500">
              اختر إعداداً جاهزاً للوحة ومعدل الإطارات لبدء التحريك فوراً.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {STUDIO_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 transition-colors hover:border-[#FF4B72]/50"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-zinc-500">
                      <span>{tpl.category}</span>
                      <span className="font-mono tabular-nums">
                        {tpl.fps} FPS · {tpl.width}×{tpl.height}
                      </span>
                    </div>
                    <h2 className="mt-2.5 text-base font-bold text-[#1E1E24]">{tpl.title}</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                      {tpl.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateFromTemplate(tpl)}
                    className="mt-5 min-h-[40px] w-full rounded-xl bg-zinc-100 text-xs font-semibold text-[#1E1E24] transition-colors hover:bg-[#FF4B72] hover:text-white"
                  >
                    استخدام القالب
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'watch' && (
          <section>
            <h1 className="text-xl font-bold text-[#1E1E24] md:text-2xl">عرض وتشغيل الرسوم</h1>
            <p className="mt-1 text-sm text-zinc-500">
              شاهد جميع مشاريعك تعمل بتكرار مباشر بنفس معدل الإطارات.
            </p>
            {projects.length === 0 ? (
              <p className="mt-10 text-center text-sm text-zinc-500">لا توجد رسوم متحركة لعرضها بعد.</p>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
                {projects.map((proj) => (
                  <WatchPlayerCard
                    key={proj.id}
                    project={proj}
                    onOpen={() => onOpenProject(proj)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'search' && (
          <section className="mx-auto max-w-3xl">
            <h1 className="text-xl font-bold text-[#1E1E24] md:text-2xl">بحث في المشاريع</h1>
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم المشروع أو التصنيف..."
                autoFocus
                className="h-12 w-full rounded-2xl border border-zinc-200 bg-white pr-12 pl-4 text-sm outline-none shadow-xs focus:border-[#FF4B72]"
              />
            </div>

            <div className="mt-6 space-y-2.5">
              {filtered.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  لم يتم العثور على مشاريع تطابق "{searchQuery}".
                </p>
              ) : (
                filtered.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl border border-zinc-200/80 bg-white p-3 text-right transition-colors hover:border-[#FF4B72]/50"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200 paper-texture">
                        <ProjectThumbnail project={proj} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#1E1E24]">{proj.name}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {proj.category || 'رسوم متحركة'} · {proj.frames.length} إطار · {proj.fps} FPS
                        </p>
                      </div>
                    </div>
                    <FolderOpen className="h-4 w-4 shrink-0 text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      {/* Bottom Navigation Bar with prominent centered Coral-Pink + button matching Screenshot #1 */}
      <nav
        aria-label="التنقل الرئيسي"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-zinc-200/80 bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto grid h-[68px] max-w-xl grid-cols-5 items-center px-2">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
              activeTab === 'home' ? 'text-[#FF4B72]' : 'text-zinc-600 hover:text-[#1E1E24]'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
              activeTab === 'explore' ? 'text-[#FF4B72]' : 'text-zinc-600 hover:text-[#1E1E24]'
            }`}
          >
            <Rocket className="h-5 w-5" />
            <span>اكتشف</span>
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onCreateNew}
              aria-label="إنشاء مشروع جديد"
              className="flex h-13 w-13 items-center justify-center rounded-full bg-[#FF4B72] text-white shadow-lg shadow-[#FF4B72]/35 transition-transform hover:scale-105 active:scale-95"
            >
              <Plus className="h-7 w-7 stroke-[2.5]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('watch')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
              activeTab === 'watch' ? 'text-[#FF4B72]' : 'text-zinc-600 hover:text-[#1E1E24]'
            }`}
          >
            <Film className="h-5 w-5" />
            <span>مشاهدة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
              activeTab === 'search' ? 'text-[#FF4B72]' : 'text-zinc-600 hover:text-[#1E1E24]'
            }`}
          >
            <Search className="h-5 w-5" />
            <span>بحث</span>
          </button>
        </div>
      </nav>

      {/* Slide-out drawer menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="w-80 max-w-[85vw] bg-white p-6 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div className="rkn-brand-pill inline-flex h-9 items-center rounded-full px-5">
                <span className="font-bold text-white tracking-wider" style={{ fontFamily: 'var(--font-display)' }}>
                  RKN
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-2">
              {accessToken ? (
                <div className="rounded-2xl bg-zinc-50 p-4">
                  <p className="text-sm font-bold text-[#1E1E24]">{userName || 'حساب Google'}</p>
                  {userEmail && <p className="mt-0.5 text-xs text-zinc-500">{userEmail}</p>}
                  <p className="mt-2 text-xs text-emerald-700 font-medium">
                    Google Drive و Slides متصلان
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-zinc-50 p-4 space-y-3">
                  <p className="text-xs leading-relaxed text-zinc-600">
                    اربط حساب Google لحفظ المشاريع على Drive وتصدير Storyboards إلى Slides.
                  </p>
                  <GoogleSignInButton
                    onClick={() => {
                      setMenuOpen(false);
                      onSignIn();
                    }}
                    loading={isSigningIn}
                    className="w-full !h-10 !text-xs !px-3"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenDrive();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <Cloud className="h-4.5 w-4.5 text-[#FF4B72]" />
                <span>تصفح ملفات Google Drive</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <Upload className="h-4.5 w-4.5 text-zinc-500" />
                <span>استيراد ملف .rkn.json محلي</span>
              </button>
            </div>

            {accessToken && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج</span>
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="إغلاق الخلفية"
            onClick={() => setMenuOpen(false)}
            className="flex-1 bg-black/35 backdrop-blur-xs"
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="حذف المشروع محلياً؟"
        description={`هل أنت متأكد من حذف المشروع "${pendingDelete?.name ?? ''}"؟ سيتم إزالته من هذا الجهاز (لن تتأثر النسخ المحفوظة على Google Drive).`}
        confirmLabel="حذف المشروع"
        destructive
        onConfirm={() => {
          if (pendingDelete) onDeleteProject(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
