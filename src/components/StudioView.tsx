import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Share2,
  MoreVertical,
  Paintbrush,
  Move,
  Eraser,
  Lasso,
  PaintBucket,
  Type,
  MoreHorizontal,
  GripVertical,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  ImagePlus,
  SquareDashedMousePointer,
  Trash2,
  Layers,
  Music,
  Cloud,
  CopyPlus,
  Presentation,
  FilePlus2,
  LayoutGrid,
  Settings,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  PanelTopClose,
  PanelTopOpen,
  PanelBottomClose,
  PanelBottomOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import {
  AnimationProject,
  BrushSettings,
  DEFAULT_BRUSH_SETTINGS,
  ExportFormat,
  OnionSkinSettings,
  PaperTexture,
  StudioMode,
  SymmetryMode,
  ToolType,
} from '../types/animation';
import {
  addFrameAfter,
  addLayer,
  clearLayerFrame,
  deleteFrameAt,
  deleteLayer,
  duplicateFrameAt,
  duplicateLayer,
  makeId,
  renameLayer,
  reorderFrame,
  reorderLayer,
  setFrameHold,
  setFrameNote,
  setLayerFrameData,
  toggleLayerLock,
  toggleLayerVisibility,
  updateLayer,
  updateProjectMeta,
} from '../utils/projectOps';
import { clampFps, expandFramesWithHold, formatTimecode, getNextFrameIndex, toArabicDigits } from '../utils/timecode';
import { drawAudioWaveform } from '../utils/canvasRender';
import { StudioCanvas } from './StudioCanvas';
import { StudioTimeline } from './StudioTimeline';
import { BrushPopover } from './BrushPopover';
import { MoreToolsPopover } from './MoreToolsPopover';
import { ExportModal } from './ExportModal';
import { DriveModal } from './DriveModal';
import { StoryboardModal } from './StoryboardModal';
import { ProjectSettingsModal } from './ProjectSettingsModal';
import { ConfirmDialog } from './ConfirmDialog';

export interface StudioAgentControls {
  getBrushSettings: () => BrushSettings;
  setBrushSettings: (patch: Partial<BrushSettings>) => void;
  getActiveTool: () => ToolType;
  setActiveTool: (tool: ToolType) => void;
  getSymmetry: () => SymmetryMode;
  setSymmetry: (mode: SymmetryMode) => void;
  getShowGrid: () => boolean;
  setShowGrid: (show: boolean) => void;
  getStudioMode: () => StudioMode;
  setStudioMode: (mode: StudioMode) => void;
  getIsPlaying: () => boolean;
  setPlaying: (playing: boolean, loop?: boolean) => void;
  getUndoCount: () => number;
  getRedoCount: () => number;
  pushUndoSnapshot: (snapshot: AnimationProject) => void;
  undo: () => boolean;
  redo: () => boolean;
}

interface StudioViewProps {
  project: AnimationProject;
  accessToken: string | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onAuthExpired: () => void;
  onProjectChange: (next: AnimationProject) => void;
  onOpenProjectFromDrive: (project: AnimationProject) => void;
  onExit: () => void;
  agentControlsRef?: React.MutableRefObject<StudioAgentControls | null>;
}

export const StudioView: React.FC<StudioViewProps> = ({
  project,
  accessToken,
  isSigningIn,
  onSignIn,
  onAuthExpired,
  onProjectChange,
  onOpenProjectFromDrive,
  onExit,
  agentControlsRef,
}) => {
  const [studioMode, setStudioMode] = useState<StudioMode>('classic');
  const [activeTool, setActiveTool] = useState<ToolType>('brush');
  const [brushSettings, setBrushSettings] = useState<BrushSettings>(DEFAULT_BRUSH_SETTINGS);
  const [recentColors, setRecentColors] = useState<string[]>(['#1E1E24', '#FF4B72', '#2B8EB0']);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [showGrid, setShowGrid] = useState(false);

  const [brushPopoverOpen, setBrushPopoverOpen] = useState(false);
  const [morePopoverOpen, setMorePopoverOpen] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInitialFormat, setExportInitialFormat] = useState<ExportFormat>('gif');
  const [driveOpen, setDriveOpen] = useState(false);
  const [storyboardOpen, setStoryboardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDeleteFrame, setConfirmDeleteFrame] = useState(false);

  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [layersCollapsed, setLayersCollapsed] = useState(false);
  const [actionsCollapsed, setActionsCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [displayFrameIndex, setDisplayFrameIndex] = useState(project.activeFrameIndex);
  const [clipboardLayerUrl, setClipboardLayerUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo stacks storing AnimationProject snapshots
  const [undoStack, setUndoStack] = useState<AnimationProject[]>([]);
  const [redoStack, setRedoStack] = useState<AnimationProject[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const canvasApiRef = useRef<{
    flipHorizontal: () => void;
    flipVertical: () => void;
    rotate90: () => void;
    selectAll: () => void;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Keep displayFrameIndex synced when paused
  useEffect(() => {
    if (!isPlaying) {
      setDisplayFrameIndex(project.activeFrameIndex);
    }
  }, [project.activeFrameIndex, isPlaying]);

  // Keep live refs for external AI agent bridge (prevents stale closures)
  const brushRef = useRef(brushSettings);
  const toolRef = useRef(activeTool);
  const symmetryRef = useRef(symmetry);
  const showGridRef = useRef(showGrid);
  const studioModeRef = useRef(studioMode);
  const isPlayingRef = useRef(isPlaying);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  const projectRef = useRef(project);

  brushRef.current = brushSettings;
  toolRef.current = activeTool;
  symmetryRef.current = symmetry;
  showGridRef.current = showGrid;
  studioModeRef.current = studioMode;
  isPlayingRef.current = isPlaying;
  undoStackRef.current = undoStack;
  redoStackRef.current = redoStack;
  projectRef.current = project;

  useEffect(() => {
    if (!agentControlsRef) return;
    agentControlsRef.current = {
      getBrushSettings: () => brushRef.current,
      setBrushSettings: (patch) => {
        const next = { ...brushRef.current, ...patch };
        brushRef.current = next;
        setBrushSettings(next);
      },
      getActiveTool: () => toolRef.current,
      setActiveTool: (tool) => {
        toolRef.current = tool;
        setActiveTool(tool);
      },
      getSymmetry: () => symmetryRef.current,
      setSymmetry: (mode) => {
        symmetryRef.current = mode;
        setSymmetry(mode);
      },
      getShowGrid: () => showGridRef.current,
      setShowGrid: (show) => {
        showGridRef.current = show;
        setShowGrid(show);
      },
      getStudioMode: () => studioModeRef.current,
      setStudioMode: (mode) => {
        studioModeRef.current = mode;
        setStudioMode(mode);
      },
      getIsPlaying: () => isPlayingRef.current,
      setPlaying: (playing, nextLoop) => {
        isPlayingRef.current = playing;
        setIsPlaying(playing);
        if (typeof nextLoop === 'boolean') setLoop(nextLoop);
      },
      getUndoCount: () => undoStackRef.current.length,
      getRedoCount: () => redoStackRef.current.length,
      pushUndoSnapshot: (snapshot) => {
        const nextUndo = [...undoStackRef.current.slice(-24), snapshot];
        undoStackRef.current = nextUndo;
        redoStackRef.current = [];
        setUndoStack(nextUndo);
        setRedoStack([]);
      },
      undo: () => {
        const stack = undoStackRef.current;
        if (stack.length === 0) return false;
        const previous = stack[stack.length - 1];
        const nextUndo = stack.slice(0, -1);
        const nextRedo = [...redoStackRef.current.slice(-24), projectRef.current];
        undoStackRef.current = nextUndo;
        redoStackRef.current = nextRedo;
        setUndoStack(nextUndo);
        setRedoStack(nextRedo);
        onProjectChange(previous);
        return true;
      },
      redo: () => {
        const stack = redoStackRef.current;
        if (stack.length === 0) return false;
        const nextProj = stack[stack.length - 1];
        const nextRedo = stack.slice(0, -1);
        const nextUndo = [...undoStackRef.current.slice(-24), projectRef.current];
        redoStackRef.current = nextRedo;
        undoStackRef.current = nextUndo;
        setRedoStack(nextRedo);
        setUndoStack(nextUndo);
        onProjectChange(nextProj);
        return true;
      },
    };
    return () => {
      agentControlsRef.current = null;
    };
  }, [agentControlsRef, onProjectChange]);

  const applyWithUndo = useCallback(
    (updater: (p: AnimationProject) => AnimationProject) => {
      setUndoStack((prev) => [...prev.slice(-24), project]);
      setRedoStack([]);
      const next = updater(project);
      onProjectChange(next);
    },
    [project, onProjectChange]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-24), project]);
      onProjectChange(previous);
      showToast('تم التراجع');
      return prev.slice(0, -1);
    });
  }, [project, onProjectChange, showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-24), project]);
      onProjectChange(next);
      showToast('تمت الإعادة');
      return prev.slice(0, -1);
    });
  }, [project, onProjectChange, showToast]);

  // Playback engine synced with hold frames and audio track
  useEffect(() => {
    if (!isPlaying) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      return;
    }

    const expanded = expandFramesWithHold(project.frames);
    let step = Math.max(0, expanded.indexOf(project.activeFrameIndex));
    const intervalMs = Math.max(16, Math.round(1000 / Math.max(1, project.fps)));

    if (project.audioTrack && !muted) {
      if (
        !audioRef.current ||
        audioRef.current.dataset.trackId !== project.audioTrack.id
      ) {
        const audio = new Audio(project.audioTrack.dataUrl);
        audio.dataset.trackId = project.audioTrack.id;
        audioRef.current = audio;
      }
      audioRef.current.volume = project.audioTrack.volume;
      audioRef.current.currentTime = Math.max(0, project.activeFrameIndex / Math.max(1, project.fps));
      audioRef.current.play().catch(() => {});
    }

    const timer = window.setInterval(() => {
      const res = getNextFrameIndex(step, expanded.length, loop);
      if (res.stopped) {
        setIsPlaying(false);
        return;
      }
      step = res.nextIndex;
      setDisplayFrameIndex(expanded[step]);
      if (step === 0 && audioRef.current && !muted) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, project.frames, project.fps, project.activeFrameIndex, project.audioTrack, loop, muted]);

  // Sync mute state immediately
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleSelectFrame = useCallback(
    (idx: number) => {
      setIsPlaying(false);
      onProjectChange({
        ...project,
        activeFrameIndex: Math.max(0, Math.min(project.frames.length - 1, idx)),
      });
    },
    [project, onProjectChange]
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      const total = project.frames.length;
      if (total === 0) return;
      const next = (project.activeFrameIndex + delta + total) % total;
      handleSelectFrame(next);
    },
    [project.frames.length, project.activeFrameIndex, handleSelectFrame]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        handleStepFrame(-1);
      } else if (e.key === 'ArrowLeft') {
        handleStepFrame(1);
      } else if (e.key.toLowerCase() === 'b') {
        setActiveTool('brush');
      } else if (e.key.toLowerCase() === 'e') {
        setActiveTool('eraser');
      } else if (e.key.toLowerCase() === 'g') {
        setActiveTool('fill');
      } else if (e.key.toLowerCase() === 'l') {
        setActiveTool('lasso');
      } else if (e.key.toLowerCase() === 'v') {
        setActiveTool('transform');
      } else if (e.key.toLowerCase() === 't') {
        setActiveTool('text');
      } else if (e.key.toLowerCase() === 'o') {
        onProjectChange({
          ...project,
          onionSkin: { ...project.onionSkin, enabled: !project.onionSkin.enabled },
        });
      } else if (e.key.toLowerCase() === 'f') {
        setBrushPopoverOpen(false);
        setMorePopoverOpen(false);
        setTopMenuOpen(false);
        setFocusMode((v) => !v);
      } else if (e.key === 'Escape' && focusMode && !exportOpen && !driveOpen && !storyboardOpen && !settingsOpen && !confirmDeleteFrame) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleStepFrame, onProjectChange, project, focusMode, exportOpen, driveOpen, storyboardOpen, settingsOpen, confirmDeleteFrame]);

  const handleColorPick = (color: string) => {
    setBrushSettings((s) => ({ ...s, color }));
    setRecentColors((prev) => [color, ...prev.filter((c) => c.toLowerCase() !== color.toLowerCase())].slice(0, 8));
  };

  const handleCommitLayer = (dataUrl: string) => {
    applyWithUndo((p) => setLayerFrameData(p, p.activeFrameIndex, p.activeLayerId, dataUrl));
  };

  const handleCopy = () => {
    const frame = project.frames[project.activeFrameIndex];
    const url = frame?.layers[project.activeLayerId];
    if (url) {
      setClipboardLayerUrl(url);
      showToast('تم نسخ محتوى الإطار');
    } else {
      showToast('الإطار فارغ حالياً');
    }
  };

  const handlePaste = () => {
    if (!clipboardLayerUrl) return;
    applyWithUndo((p) => setLayerFrameData(p, p.activeFrameIndex, p.activeLayerId, clipboardLayerUrl));
    showToast('تم اللصق في الإطار الحالي');
  };

  const handleImportImageDataUrl = (dataUrl: string, label?: string) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = project.width;
      c.height = project.height;
      const ctx = c.getContext('2d')!;
      const scale = Math.min(project.width / img.naturalWidth, project.height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = (project.width - dw) / 2;
      const dy = (project.height - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      handleCommitLayer(c.toDataURL('image/png'));
      showToast(label ? `تم استيراد ${label}` : 'تمت إضافة الصورة للطبقة');
    };
    img.src = dataUrl;
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleImportImageDataUrl(String(reader.result), file.name);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAudioFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { durationSec, waveform } = await drawAudioWaveform(file);
    const reader = new FileReader();
    reader.onload = () => {
      onProjectChange({
        ...project,
        audioTrack: {
          id: makeId('audio'),
          name: file.name,
          dataUrl: String(reader.result),
          durationSec,
          volume: 0.85,
          offsetSec: 0,
          waveform,
        },
        updatedAt: Date.now(),
      });
      showToast(`تمت إضافة الملف الصوتي: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToolClick = (tool: ToolType) => {
    if (tool === 'brush') {
      if (activeTool === 'brush') setBrushPopoverOpen((v) => !v);
      else {
        setActiveTool('brush');
        setBrushPopoverOpen(false);
      }
      setMorePopoverOpen(false);
      return;
    }
    if (tool === 'eraser') {
      if (activeTool === 'eraser') setBrushPopoverOpen((v) => !v);
      else {
        setActiveTool('eraser');
        setBrushPopoverOpen(false);
      }
      setMorePopoverOpen(false);
      return;
    }
    setActiveTool(tool);
    setBrushPopoverOpen(false);
    setMorePopoverOpen(false);
  };

  const toolButtons: Array<{
    id: ToolType;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'brush', label: 'الفرشاة', icon: Paintbrush },
    { id: 'transform', label: 'تحريك الطبقة', icon: Move },
    { id: 'eraser', label: 'الممحاة', icon: Eraser },
    { id: 'lasso', label: 'تحديد حر', icon: Lasso },
    { id: 'fill', label: 'تعبئة لونية', icon: PaintBucket },
    { id: 'text', label: 'إضافة نص', icon: Type },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F6F8] text-[#1E1E24]">
      {/* Hidden inputs for local media */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        onChange={handleAudioFileChange}
        className="hidden"
      />

      {/* Preview-only focus mode slim strip (strictly outside canvas) */}
      {focusMode ? (
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-200/80 bg-white px-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'إيقاف التشغيل' : 'تشغيل الرسوم المتحركة'}
              className="flex h-7 w-8 items-center justify-center rounded-lg bg-[#1E1E24] text-white transition-colors hover:bg-[#FF4B72]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            </button>
            <span
              dir="ltr"
              className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E1E24] tabular-nums"
            >
              {formatTimecode(displayFrameIndex, project.fps)}
            </span>
            <span className="text-[11px] font-semibold text-zinc-500 tabular-nums">
              {toArabicDigits(displayFrameIndex + 1)} / {toArabicDigits(project.frames.length)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFocusMode(false)}
            aria-label="إظهار لوحات الأدوات"
            className="flex h-7 items-center gap-1.5 rounded-lg bg-[#FF4B72] px-3 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-[#e53e63] whitespace-nowrap"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>إظهار الأدوات</span>
          </button>
        </div>
      ) : (
        /* Top Studio Header matching FlipaClip screenshots */
        <header className="relative z-40 flex h-[56px] shrink-0 items-center justify-between border-b border-zinc-200/70 bg-white px-3 md:px-5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExit}
              aria-label="العودة للمشاريع"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#1E1E24] transition-colors hover:bg-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setDriveOpen(true)}
              aria-label="Google Drive"
              title="حفظ وفتح من Google Drive"
              className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#FF4B72] transition-colors hover:bg-[#FF4B72]/8 whitespace-nowrap"
            >
              <Cloud className="h-5 w-5" />
              <span className="hidden sm:inline">Drive</span>
            </button>
          </div>

          {/* Center mode switcher pill (كلاسيكي / استوديو) */}
          <button
            type="button"
            onClick={() => setStudioMode((m) => (m === 'classic' ? 'studio' : 'classic'))}
            aria-label="تبديل نمط الاستوديو"
            className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1E1E24] transition-colors hover:bg-zinc-100"
          >
            <Layers className="h-4 w-4 text-[#1E1E24]" />
            <span className="whitespace-nowrap">{studioMode === 'classic' ? 'كلاسيكي' : 'استوديو'}</span>
          </button>

          {/* Preview-only / Export / More */}
          <div className="relative flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => {
                setBrushPopoverOpen(false);
                setMorePopoverOpen(false);
                setTopMenuOpen(false);
                setFocusMode(true);
              }}
              title="ملء شاشة المعاينة (F)"
              aria-label="ملء شاشة المعاينة"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
            >
              <Maximize2 className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setExportInitialFormat('gif');
                setExportOpen(true);
              }}
              aria-label="تصدير ومشاركة"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#FF4B72] transition-colors hover:bg-[#FF4B72]/10"
            >
              <Share2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setTopMenuOpen((v) => !v)}
              aria-label="قائمة المشروع"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#1E1E24] transition-colors hover:bg-zinc-100"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

          {topMenuOpen && (
            <div className="absolute left-0 top-12 z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  applyWithUndo((p) => addFrameAfter(p, p.activeFrameIndex));
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <FilePlus2 className="h-4 w-4 text-zinc-500" />
                <span>إضافة إطار جديد</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  applyWithUndo((p) => duplicateFrameAt(p, p.activeFrameIndex));
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <CopyPlus className="h-4 w-4 text-zinc-500" />
                <span>مضاعفة الإطار الحالي</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setStoryboardOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <LayoutGrid className="h-4 w-4 text-[#FF4B72]" />
                <span>لوحة القصة (Storyboard)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <Settings className="h-4 w-4 text-zinc-500" />
                <span>إعدادات المشروع</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setExportInitialFormat('slides');
                  setExportOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                <Presentation className="h-4 w-4 text-[#FF4B72]" />
                <span>تصدير إلى Google Slides</span>
              </button>
              <div className="my-1 border-t border-zinc-100" />
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setToolbarCollapsed((v) => !v);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                {toolbarCollapsed ? <PanelTopOpen className="h-4 w-4 text-[#FF4B72]" /> : <PanelTopClose className="h-4 w-4 text-zinc-500" />}
                <span>{toolbarCollapsed ? 'إظهار شريط الأدوات' : 'طي شريط الأدوات'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setLayersCollapsed((v) => !v);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                {layersCollapsed ? <PanelRightOpen className="h-4 w-4 text-[#FF4B72]" /> : <PanelRightClose className="h-4 w-4 text-zinc-500" />}
                <span>{layersCollapsed ? 'إظهار الطبقات' : 'طي الطبقات'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setTimelineCollapsed((v) => !v);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                {timelineCollapsed ? <PanelBottomOpen className="h-4 w-4 text-[#FF4B72]" /> : <PanelBottomClose className="h-4 w-4 text-zinc-500" />}
                <span>{timelineCollapsed ? 'إظهار الخط الزمني' : 'طي الخط الزمني'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setActionsCollapsed((v) => !v);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-[#1E1E24] hover:bg-zinc-100"
              >
                {actionsCollapsed ? <ChevronUp className="h-4 w-4 text-[#FF4B72]" /> : <ChevronDown className="h-4 w-4 text-zinc-500" />}
                <span>{actionsCollapsed ? 'إظهار شريط الإجراءات' : 'طي شريط الإجراءات'}</span>
              </button>
              <div className="my-1 border-t border-zinc-100" />
              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setConfirmDeleteFrame(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>حذف الإطار الحالي</span>
              </button>
            </div>
          )}
        </div>
      </header>
      )}

      {/* Floating Rounded Drawing Toolbar matching FlipaClip screenshots */}
      {!focusMode && (
        toolbarCollapsed ? (
          <div className="flex h-8 shrink-0 items-center justify-center bg-[#F6F6F8] px-3">
            <button
              type="button"
              onClick={() => setToolbarCollapsed(false)}
              aria-label="إظهار شريط الأدوات"
              className="flex h-6 items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 text-[11px] font-semibold text-zinc-600 shadow-xs transition-colors hover:border-[#FF4B72]/50 hover:text-[#FF4B72]"
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-zinc-200"
                style={{ backgroundColor: brushSettings.color }}
              />
              <span>إظهار شريط الأدوات</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative z-30 flex justify-center bg-[#F6F6F8] px-1.5 pt-2 pb-1 sm:px-3 sm:pt-2.5">
            <div
              role="toolbar"
              aria-label="أدوات الرسم"
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[20px] border border-zinc-200/70 bg-white px-1.5 py-1.5 shadow-[0_6px_22px_rgba(30,30,36,0.06)] sm:gap-1 sm:rounded-[22px] sm:px-2"
            >
              <span className="hidden h-9 w-6 shrink-0 items-center justify-center text-zinc-300 sm:flex" aria-hidden="true">
                <GripVertical className="h-4 w-4" />
              </span>

              {toolButtons.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    aria-pressed={active}
                    onClick={() => handleToolClick(tool.id)}
                    className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-150 sm:h-11 sm:w-11 sm:rounded-2xl ${
                      active
                        ? 'bg-[#FF4B72] text-white shadow-sm shadow-[#FF4B72]/35'
                        : 'text-[#1E1E24] hover:bg-zinc-100'
                    }`}
                  >
                    <Icon className="h-[17px] w-[17px] sm:h-5 sm:w-5" />
                    {tool.id === 'brush' && !active && (
                      <span
                        className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border border-white"
                        style={{ backgroundColor: brushSettings.color }}
                      />
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                title="أدوات وإعدادات إضافية"
                aria-label="أدوات وإعدادات إضافية"
                onClick={() => {
                  setMorePopoverOpen((v) => !v);
                  setBrushPopoverOpen(false);
                }}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors sm:h-11 sm:w-11 sm:rounded-2xl ${
                  morePopoverOpen || activeTool === 'shape' || activeTool === 'eyedropper'
                    ? 'bg-zinc-200 text-[#1E1E24]'
                    : 'bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                <MoreHorizontal className="h-[17px] w-[17px] sm:h-5 sm:w-5" />
              </button>

              {/* Compact color swatch quick button */}
              <button
                type="button"
                aria-label="تغيير لون الفرشاة"
                onClick={() => {
                  setActiveTool('brush');
                  setBrushPopoverOpen((v) => !v);
                  setMorePopoverOpen(false);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-zinc-200 p-0.5 transition-transform hover:scale-105 sm:h-9 sm:w-9"
              >
                <span
                  className="h-full w-full rounded-full"
                  style={{ backgroundColor: brushSettings.color }}
                />
              </button>

              <button
                type="button"
                title="طي شريط الأدوات"
                aria-label="طي شريط الأدوات"
                onClick={() => {
                  setBrushPopoverOpen(false);
                  setMorePopoverOpen(false);
                  setToolbarCollapsed(true);
                }}
                className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24] sm:h-9 sm:w-8"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
            </div>
          </div>
        )
      )}

      {/* Main Canvas Stage */}
      <StudioCanvas
        project={project}
        activeTool={activeTool}
        brushSettings={brushSettings}
        symmetry={symmetry}
        showGrid={showGrid}
        isPlaying={isPlaying}
        displayFrameIndex={displayFrameIndex}
        onCommitLayerCanvas={handleCommitLayer}
        onPickColor={(hex) => {
          handleColorPick(hex);
          setActiveTool('brush');
          showToast(`تم التقاط اللون ${hex}`);
        }}
        canvasRefExternal={canvasApiRef}
        showStatusBar={!focusMode}
      />

      {/* Timeline (Classic or Compact Studio) */}
      {!focusMode && (
        <StudioTimeline
          project={project}
          mode={studioMode}
          isPlaying={isPlaying}
          loop={loop}
          muted={muted}
          displayFrameIndex={displayFrameIndex}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onToggleLoop={() => setLoop((l) => !l)}
          onToggleMute={() => setMuted((m) => !m)}
          onSelectFrame={handleSelectFrame}
          onAddFrame={() => applyWithUndo((p) => addFrameAfter(p, p.activeFrameIndex))}
          onDuplicateFrame={(idx) => {
            applyWithUndo((p) => duplicateFrameAt(p, idx));
            showToast('تمت مضاعفة الإطار');
          }}
          onDeleteFrame={(idx) => {
            if (idx === project.activeFrameIndex) {
              setConfirmDeleteFrame(true);
            } else {
              applyWithUndo((p) => deleteFrameAt(p, idx));
            }
          }}
          onReorderFrame={(from, to) => applyWithUndo((p) => reorderFrame(p, from, to))}
          onSetFrameHold={(idx, hold) => onProjectChange(setFrameHold(project, idx, hold))}
          onStepFrame={handleStepFrame}
          onFpsChange={(fps) => onProjectChange({ ...project, fps: clampFps(fps), updatedAt: Date.now() })}
          onSelectLayer={(layerId) => onProjectChange({ ...project, activeLayerId: layerId })}
          onAddLayer={() => applyWithUndo((p) => addLayer(p))}
          onDuplicateLayer={(layerId) => {
            applyWithUndo((p) => duplicateLayer(p, layerId));
            showToast('تمت مضاعفة الطبقة');
          }}
          onReorderLayer={(from, to) => applyWithUndo((p) => reorderLayer(p, from, to))}
          onRenameLayer={(layerId, newName) => onProjectChange(renameLayer(project, layerId, newName))}
          onToggleLayerVisibility={(layerId) => onProjectChange(toggleLayerVisibility(project, layerId))}
          onToggleLayerLock={(layerId) => onProjectChange(toggleLayerLock(project, layerId))}
          onDeleteLayer={(layerId) => applyWithUndo((p) => deleteLayer(p, layerId))}
          onLayerOpacityChange={(layerId, opacity) =>
            onProjectChange(updateLayer(project, layerId, { opacity }))
          }
          onRemoveAudio={() => onProjectChange({ ...project, audioTrack: null, updatedAt: Date.now() })}
          collapsed={timelineCollapsed}
          onToggleCollapsed={() => setTimelineCollapsed((v) => !v)}
          layersCollapsed={layersCollapsed}
          onToggleLayersCollapsed={() => setLayersCollapsed((v) => !v)}
        />
      )}

      {/* Bottom Action Bar matching FlipaClip screenshots */}
      {!focusMode && (
        actionsCollapsed ? (
          <div className="flex h-8 shrink-0 items-center justify-center border-t border-zinc-200/80 bg-white px-3">
            <button
              type="button"
              onClick={() => setActionsCollapsed(false)}
              aria-label="إظهار شريط الإجراءات"
              className="flex h-6 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>إظهار شريط الإجراءات</span>
            </button>
          </div>
        ) : (
      <nav
        aria-label="إجراءات الإطار والتحرير"
        className="flex h-[62px] shrink-0 items-center justify-around border-t border-zinc-200/80 bg-white px-1 sm:px-2 overflow-x-auto"
      >
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="flex min-w-[44px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 disabled:opacity-35 whitespace-nowrap"
        >
          <Undo2 className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>تراجع</span>
        </button>

        <button
          type="button"
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          className="flex min-w-[44px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 disabled:opacity-35 whitespace-nowrap"
        >
          <Redo2 className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>إعادة</span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="flex min-w-[42px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 whitespace-nowrap"
        >
          <Copy className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>نسخ</span>
        </button>

        <button
          type="button"
          onClick={handlePaste}
          disabled={!clipboardLayerUrl}
          className="flex min-w-[42px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 disabled:opacity-35 whitespace-nowrap"
        >
          <ClipboardPaste className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>لصق</span>
        </button>

        <button
          type="button"
          onClick={() => imgInputRef.current?.click()}
          className="flex min-w-[52px] sm:min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 whitespace-nowrap"
        >
          <ImagePlus className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>صورة/فيديو</span>
        </button>

        {studioMode === 'studio' ? (
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="flex min-w-[54px] sm:min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 whitespace-nowrap"
          >
            <Music className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
            <span>ملف صوتي</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              canvasApiRef.current?.selectAll();
              setActiveTool('lasso');
            }}
            className="flex min-w-[44px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 whitespace-nowrap"
          >
            <SquareDashedMousePointer className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
            <span>تحديد</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => applyWithUndo((p) => clearLayerFrame(p, p.activeFrameIndex, p.activeLayerId))}
          className="flex min-w-[42px] sm:min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 sm:px-2 py-1 text-[10px] font-medium text-[#1E1E24] transition-colors hover:bg-zinc-100 whitespace-nowrap"
        >
          <Eraser className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
          <span>مسح</span>
        </button>

        <button
          type="button"
          onClick={() => setActionsCollapsed(true)}
          title="طي شريط الإجراءات"
          aria-label="طي شريط الإجراءات"
          className="flex h-8 w-7 sm:h-9 sm:w-8 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-[#1E1E24]"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </nav>
        )
      )}

      {/* Popovers */}
      <BrushPopover
        open={brushPopoverOpen}
        onClose={() => setBrushPopoverOpen(false)}
        settings={brushSettings}
        recentColors={recentColors}
        mode={activeTool === 'eraser' ? 'eraser' : 'brush'}
        onChange={(patch) => setBrushSettings((s) => ({ ...s, ...patch }))}
        onColorPick={handleColorPick}
      />

      <MoreToolsPopover
        open={morePopoverOpen}
        onClose={() => setMorePopoverOpen(false)}
        project={project}
        brushSettings={brushSettings}
        symmetry={symmetry}
        showGrid={showGrid}
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        onBrushChange={(patch) => setBrushSettings((s) => ({ ...s, ...patch }))}
        onOnionChange={(patch: Partial<OnionSkinSettings>) =>
          onProjectChange({ ...project, onionSkin: { ...project.onionSkin, ...patch } })
        }
        onSymmetryChange={setSymmetry}
        onToggleGrid={() => setShowGrid((g) => !g)}
        onPaperChange={(texture: PaperTexture, color: string) =>
          onProjectChange({ ...project, paperTexture: texture, backgroundColor: color, updatedAt: Date.now() })
        }
        onFpsChange={(fps) => onProjectChange({ ...project, fps: clampFps(fps), updatedAt: Date.now() })}
        onFrameNoteChange={(note) =>
          onProjectChange(setFrameNote(project, project.activeFrameIndex, note))
        }
        onFlipFrameHorizontal={() => canvasApiRef.current?.flipHorizontal()}
        onFlipFrameVertical={() => canvasApiRef.current?.flipVertical()}
        onRotateFrame90={() => canvasApiRef.current?.rotate90()}
      />

      {/* Export / Google Slides Modal */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        accessToken={accessToken}
        onSignIn={onSignIn}
        isSigningIn={isSigningIn}
        onAuthExpired={onAuthExpired}
        initialFormat={exportInitialFormat}
      />

      {/* Google Drive Modal */}
      <DriveModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        accessToken={accessToken}
        onSignIn={onSignIn}
        isSigningIn={isSigningIn}
        onAuthExpired={onAuthExpired}
        activeProject={project}
        onOpenProject={onOpenProjectFromDrive}
        onImportImage={(dataUrl, fileName) => handleImportImageDataUrl(dataUrl, fileName)}
        onProjectSavedToDrive={(fileId, fileName) =>
          onProjectChange({ ...project, driveFileId: fileId, driveFileName: fileName, updatedAt: Date.now() })
        }
      />

      {/* Storyboard Overview Modal */}
      <StoryboardModal
        open={storyboardOpen}
        onClose={() => setStoryboardOpen(false)}
        project={project}
        onJumpToFrame={handleSelectFrame}
        onNoteChange={(idx, note) => onProjectChange(setFrameNote(project, idx, note))}
        onHoldChange={(idx, hold) => onProjectChange(setFrameHold(project, idx, hold))}
        onAddFrameAfter={(idx) => applyWithUndo((p) => addFrameAfter(p, idx))}
        onDuplicateFrame={(idx) => applyWithUndo((p) => duplicateFrameAt(p, idx))}
        onDeleteFrame={(idx) => applyWithUndo((p) => deleteFrameAt(p, idx))}
        onExportToSlides={() => {
          setExportInitialFormat('slides');
          setExportOpen(true);
        }}
      />

      {/* Project Settings Modal */}
      <ProjectSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        project={project}
        onSaveMeta={(patch) => {
          onProjectChange(updateProjectMeta(project, patch));
          showToast('تم حفظ إعدادات المشروع');
        }}
        onOnionChange={(patch) =>
          onProjectChange({ ...project, onionSkin: { ...project.onionSkin, ...patch } })
        }
      />

      <ConfirmDialog
        open={confirmDeleteFrame}
        title="حذف الإطار الحالي؟"
        description={`هل تريد حذف الإطار رقم ${project.activeFrameIndex + 1} من "${project.name}"؟ يمكنك التراجع لاحقاً بزر التراجع.`}
        confirmLabel="حذف الإطار"
        destructive
        onConfirm={() => {
          setConfirmDeleteFrame(false);
          applyWithUndo((p) => deleteFrameAt(p, p.activeFrameIndex));
        }}
        onCancel={() => setConfirmDeleteFrame(false)}
      />

      {/* Subtle transient toast placed outside the preview canvas */}
      {toast && (
        <div
          role="status"
          className={`pointer-events-none fixed left-1/2 z-[90] -translate-x-1/2 rounded-full bg-[#1E1E24] px-4 py-1.5 text-xs font-medium text-white shadow-lg ${
            focusMode || actionsCollapsed ? 'bottom-4' : 'bottom-[70px]'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
