import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Search,
  Upload,
  FolderOpen,
  Image as ImageIcon,
  FileJson,
  Presentation,
  Trash2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { AnimationProject, DriveFileItem } from '../types/animation';
import {
  deleteDriveFile,
  downloadDriveFileAsDataUrl,
  downloadDriveProjectJson,
  listDriveFiles,
  saveProjectToDrive,
  WorkspaceApiError,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';

interface DriveModalProps {
  open: boolean;
  onClose: () => void;
  accessToken: string | null;
  onSignIn: () => void;
  isSigningIn: boolean;
  onAuthExpired: () => void;
  activeProject?: AnimationProject | null;
  onOpenProject: (project: AnimationProject) => void;
  onImportImage?: (dataUrl: string, fileName: string) => void;
  onProjectSavedToDrive?: (fileId: string, fileName: string) => void;
  initialFilter?: 'all' | 'projects' | 'images' | 'slides';
}

export const DriveModal: React.FC<DriveModalProps> = ({
  open,
  onClose,
  accessToken,
  onSignIn,
  isSigningIn,
  onAuthExpired,
  activeProject,
  onOpenProject,
  onImportImage,
  onProjectSavedToDrive,
  initialFilter = 'all',
}) => {
  const [filter, setFilter] = useState<'all' | 'projects' | 'images' | 'slides'>(initialFilter);
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DriveFileItem | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState(false);

  const loadFiles = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const items = await listDriveFiles(accessToken, { kind: filter, query });
      setFiles(items);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthExpired();
        setError('انتهت صلاحية الجلسة. يرجى إعادة تسجيل الدخول إلى Google.');
      } else {
        setError(err instanceof Error ? err.message : 'تعذر تحميل الملفات من Google Drive.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, filter, query, onAuthExpired]);

  useEffect(() => {
    if (open && accessToken) {
      loadFiles();
    }
  }, [open, accessToken, filter, loadFiles]);

  if (!open) return null;

  const executeSaveToDrive = async (overwrite: boolean) => {
    if (!accessToken || !activeProject) return;
    setSavingProject(true);
    setError(null);
    setStatusMsg(null);
    try {
      const saved = await saveProjectToDrive(accessToken, activeProject, overwrite);
      onProjectSavedToDrive?.(saved.id, saved.name);
      setStatusMsg(`تم حفظ المشروع "${saved.name}" في Google Drive بنجاح.`);
      setPendingOverwrite(false);
      await loadFiles();
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthExpired();
        setError('انتهت صلاحية الجلسة. يرجى إعادة تسجيل الدخول.');
      } else {
        setError(err instanceof Error ? err.message : 'تعذر حفظ المشروع على Google Drive.');
      }
    } finally {
      setSavingProject(false);
    }
  };

  const handleSaveClick = () => {
    if (!activeProject) return;
    if (activeProject.driveFileId) {
      setPendingOverwrite(true);
    } else {
      executeSaveToDrive(false);
    }
  };

  const handleOpenFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setBusyId(file.id);
    setError(null);
    try {
      if (file.mimeType.startsWith('image/')) {
        if (!onImportImage) {
          setError('افتح مشروعاً أولاً لاستيراد الصورة كطبقة أو خلفية.');
          return;
        }
        const dataUrl = await downloadDriveFileAsDataUrl(accessToken, file.id);
        onImportImage(dataUrl, file.name);
        onClose();
      } else if (file.name.endsWith('.json') || file.mimeType === 'application/json') {
        const project = await downloadDriveProjectJson(accessToken, file.id);
        onOpenProject(project);
        onClose();
      } else if (file.webViewLink) {
        const anchor = document.createElement('a');
        anchor.href = file.webViewLink;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthExpired();
      }
      setError(err instanceof Error ? err.message : 'تعذر فتح الملف.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!accessToken || !pendingDelete) return;
    setBusyId(pendingDelete.id);
    setError(null);
    try {
      await deleteDriveFile(accessToken, pendingDelete.id);
      setStatusMsg(`تم حذف "${pendingDelete.name}" من Google Drive.`);
      setPendingDelete(null);
      await loadFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الملف من Google Drive.');
    } finally {
      setBusyId(null);
    }
  };

  const renderIcon = (mime: string, name: string) => {
    if (mime.startsWith('image/')) return <ImageIcon className="h-5 w-5 text-[#0284c7]" />;
    if (mime === 'application/vnd.google-apps.presentation') {
      return <Presentation className="h-5 w-5 text-[#d97706]" />;
    }
    if (name.endsWith('.rkn.json') || mime === 'application/json') {
      return <FileJson className="h-5 w-5 text-[#FF4B72]" />;
    }
    return <FolderOpen className="h-5 w-5 text-zinc-500" />;
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25b8e8]/10 text-[#0284c7]">
              <FolderOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 id="drive-modal-title" className="text-lg font-bold text-[#1E1E24]">
                Google Drive
              </h2>
              <p className="text-xs text-zinc-500">حفظ المشاريع واستيراد الصور المرجعية والعروض</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة Google Drive"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-[#1E1E24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!accessToken ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#25b8e8]/10 text-[#0284c7]">
              <FolderOpen className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-[#1E1E24]">
              سجّل الدخول للاتصال بـ Google Drive
            </h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-600">
              عند ربط حسابك، يمكنك حفظ نسخ احتياطية من مشاريع RKN على Google Drive، وفتحها من أي جهاز، واستيراد الصور والخلفيات إلى طبقاتك مباشرة.
            </p>
            <div className="mt-6">
              <GoogleSignInButton onClick={onSignIn} loading={isSigningIn} />
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-6 py-3">
              <div className="flex items-center gap-1 rounded-xl bg-zinc-100 p-1">
                {([
                  { id: 'all', label: 'الكل' },
                  { id: 'projects', label: 'مشاريع RKN' },
                  { id: 'images', label: 'صور' },
                  { id: 'slides', label: 'عروض Slides' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      filter === tab.id
                        ? 'bg-white text-[#1E1E24] shadow-xs'
                        : 'text-zinc-600 hover:text-[#1E1E24]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {activeProject && (
                  <button
                    type="button"
                    onClick={handleSaveClick}
                    disabled={savingProject}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-[#FF4B72] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#E93860] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{savingProject ? 'جارٍ الحفظ...' : activeProject.driveFileId ? 'تحديث في Drive' : 'حفظ المشروع في Drive'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadFiles}
                  disabled={loading}
                  aria-label="تحديث القائمة"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="px-6 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadFiles();
                  }}
                  placeholder="ابحث بالاسم داخل Google Drive..."
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pr-10 pl-4 text-sm outline-none focus:border-[#FF4B72] focus:bg-white"
                />
              </div>
            </div>

            {statusMsg && (
              <div className="mx-6 mb-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
                {statusMsg}
              </div>
            )}
            {error && (
              <div role="alert" className="mx-6 mb-2 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={loadFiles}
                  className="text-xs font-semibold underline whitespace-nowrap"
                >
                  إعادة المحاولة
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 pb-6">
              {loading ? (
                <div className="space-y-2.5 py-2">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="h-14 animate-pulse rounded-xl bg-zinc-100" />
                  ))}
                </div>
              ) : files.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <FolderOpen className="h-10 w-10 text-zinc-300" />
                  <p className="mt-3 text-sm font-medium text-zinc-600">
                    لا توجد ملفات مطابقة في Google Drive.
                  </p>
                  {activeProject && (
                    <button
                      type="button"
                      onClick={handleSaveClick}
                      className="mt-4 rounded-xl bg-[#1E1E24] px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      احفظ المشروع الحالي الآن
                    </button>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {files.map((file) => {
                    const isProject = file.name.endsWith('.rkn.json') || file.mimeType === 'application/json';
                    const isImage = file.mimeType.startsWith('image/');
                    const isSlides = file.mimeType === 'application/vnd.google-apps.presentation';
                    return (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-zinc-50/70 rounded-xl px-2"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100">
                            {renderIcon(file.mimeType, file.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1E1E24]">
                              {file.name}
                            </p>
                            <p className="text-xs text-zinc-500">
                              {isSlides ? 'Google Slides' : isProject ? 'مشروع RKN' : isImage ? 'صورة' : 'ملف'}
                              {file.modifiedTime && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span>{new Date(file.modifiedTime).toLocaleDateString('ar-EG')}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === file.id}
                            onClick={() => handleOpenFile(file)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-semibold text-[#1E1E24] transition-colors hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
                          >
                            {isSlides ? (
                              <>
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>فتح</span>
                              </>
                            ) : isImage ? (
                              <span>استيراد للوحة</span>
                            ) : (
                              <span>فتح المشروع</span>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === file.id}
                            aria-label={`حذف ${file.name}`}
                            onClick={() => setPendingDelete(file)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="حذف الملف من Google Drive؟"
        description={`هل أنت متأكد من حذف "${pendingDelete?.name ?? ''}" نهائياً من Google Drive؟ لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="حذف نهائياً"
        destructive
        loading={busyId === pendingDelete?.id}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={pendingOverwrite}
        title="تحديث المشروع في Google Drive؟"
        description={`سيتم استبدال النسخة المحفوظة حالياً من "${activeProject?.driveFileName || activeProject?.name || ''}" بأحدث تعديلاتك على Google Drive.`}
        confirmLabel="تحديث النسخة"
        loading={savingProject}
        onConfirm={() => executeSaveToDrive(true)}
        onCancel={() => setPendingOverwrite(false)}
      />
    </div>
  );
};
