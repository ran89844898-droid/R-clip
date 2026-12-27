import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AnimationProject,
  BrushSettings,
  DEFAULT_BRUSH_SETTINGS,
  StudioMode,
  SymmetryMode,
  ToolType,
} from './types/animation';
import { createProject } from './utils/projectOps';
import { createRknAgentApi } from './utils/agentBridge';
import {
  AnimationTemplate,
  createSquirrelProject,
  generateStarterProjects,
} from './utils/sampleArtwork';
import { googleSignIn, initAuth, logout } from './services/googleAuth';
import { deleteProjectLocal, loadAllProjects, saveProjectLocal } from './services/storage';
import { SignedOutLanding } from './components/SignedOutLanding';
import { HomeView } from './components/HomeView';
import { StudioAgentControls, StudioView } from './components/StudioView';
import { NewProjectModal } from './components/NewProjectModal';
import { DriveModal } from './components/DriveModal';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [localStudioBypass, setLocalStudioBypass] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') === '1';
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [projects, setProjects] = useState<AnimationProject[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [homeDriveOpen, setHomeDriveOpen] = useState(false);

  // Live synchronous refs for external AI agent automation bridge
  const projectsRef = useRef<AnimationProject[]>(projects);
  const activeProjectIdRef = useRef<string | null>(activeProjectId);
  const studioControlsRef = useRef<StudioAgentControls | null>(null);
  const fallbackBrushRef = useRef<BrushSettings>({ ...DEFAULT_BRUSH_SETTINGS });
  const fallbackToolRef = useRef<ToolType>('brush');
  const fallbackSymmetryRef = useRef<SymmetryMode>('none');
  const fallbackGridRef = useRef<boolean>(false);
  const fallbackModeRef = useRef<StudioMode>('classic');
  const fallbackPlayingRef = useRef<boolean>(false);
  const fallbackUndoRef = useRef<AnimationProject[]>([]);
  const fallbackRedoRef = useRef<AnimationProject[]>([]);

  projectsRef.current = projects;
  activeProjectIdRef.current = activeProjectId;

  // Initialize Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Load local IndexedDB projects when user enters workspace (either signed-in or local studio mode)
  useEffect(() => {
    if (needsAuth && !localStudioBypass) return;
    if (projectsLoaded) return;

    const LEGACY_DEMO_IDS = new Set(['demo_squirrel', 'demo_flour_sack', 'demo_orbit']);
    const SEED_FLAG_KEY = 'rkn_squirrel_seeded_v2';
    let alreadySeeded = false;
    try {
      alreadySeeded = window.localStorage.getItem(SEED_FLAG_KEY) === '1';
    } catch {
      alreadySeeded = false;
    }

    let mounted = true;
    loadAllProjects().then(async (saved) => {
      if (!mounted) return;
      const inMemory = projectsRef.current;
      if (saved.length > 0) {
        let normalized = saved;
        if (!alreadySeeded) {
          // One-time migration: drop legacy demo projects so Squirrel is the sole starter project
          const removedIds = saved
            .filter((sp) => LEGACY_DEMO_IDS.has(sp.id))
            .map((sp) => sp.id);
          normalized = saved.filter((sp) => !LEGACY_DEMO_IDS.has(sp.id));
          for (const rid of removedIds) {
            await deleteProjectLocal(rid);
          }
          if (!normalized.some((sp) => sp.id === 'demo_squirrel_real')) {
            const squirrel = createSquirrelProject();
            normalized = [squirrel, ...normalized];
            await saveProjectLocal(squirrel);
          }
          try {
            window.localStorage.setItem(SEED_FLAG_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }
        const merged = [
          ...inMemory,
          ...normalized.filter((sp) => !inMemory.some((mp) => mp.id === sp.id)),
        ];
        projectsRef.current = merged;
        setProjects(merged);
      } else if (inMemory.length === 0 && !alreadySeeded) {
        // First time using the app: seed only the Squirrel project
        const starters = generateStarterProjects();
        projectsRef.current = starters;
        setProjects(starters);
        for (const p of starters) {
          await saveProjectLocal(p);
        }
        try {
          window.localStorage.setItem(SEED_FLAG_KEY, '1');
        } catch {
          // Ignore storage errors
        }
      }
      setProjectsLoaded(true);
    });

    return () => {
      mounted = false;
    };
  }, [needsAuth, localStudioBypass, projectsLoaded]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      setAuthNotice('تم إلغاء تسجيل الدخول أو حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة والمحاولة مجدداً.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setLocalStudioBypass(false);
    setActiveProjectId(null);
  };

  const handleAuthExpired = useCallback(() => {
    setToken(null);
  }, []);

  const handleUpdateProject = useCallback((next: AnimationProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === next.id);
      if (exists) {
        return prev.map((p) => (p.id === next.id ? next : p));
      }
      return [next, ...prev];
    });
    saveProjectLocal(next);
  }, []);

  const handleCreateProject = useCallback(
    (input: {
      name: string;
      width: number;
      height: number;
      fps: number;
      backgroundColor: string;
      paperTexture: AnimationProject['paperTexture'];
      initialFrames: number;
    }) => {
      const created = createProject(input);
      setProjects((prev) => [created, ...prev]);
      saveProjectLocal(created);
      setActiveProjectId(created.id);
    },
    []
  );

  const handleCreateFromTemplate = useCallback((tpl: AnimationTemplate) => {
    const created = createProject({
      name: tpl.title,
      width: tpl.width,
      height: tpl.height,
      fps: tpl.fps,
      backgroundColor: tpl.backgroundColor,
      paperTexture: tpl.paperTexture,
      initialFrames: tpl.initialFrames,
      category: tpl.category,
    });
    setProjects((prev) => [created, ...prev]);
    saveProjectLocal(created);
    setActiveProjectId(created.id);
  }, []);

  const handleDeleteProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    deleteProjectLocal(projectId);
    setActiveProjectId((curr) => (curr === projectId ? null : curr));
  }, []);

  const handleOpenProjectFromDrive = useCallback((proj: AnimationProject) => {
    setProjects((prev) => {
      const without = prev.filter((p) => p.id !== proj.id);
      return [proj, ...without];
    });
    saveProjectLocal(proj);
    setActiveProjectId(proj.id);
  }, []);

  const handleImportLocalJson = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AnimationProject;
        if (parsed && Array.isArray(parsed.frames) && Array.isArray(parsed.layers)) {
          handleOpenProjectFromDrive(parsed);
        }
      } catch {
        // Ignore malformed file
      }
    };
    reader.readAsText(file);
  }, [handleOpenProjectFromDrive]);

  // Expose global window.RKN_AGENT API for external AI agents (Playwright / browser agents / scripts)
  useEffect(() => {
    const api = createRknAgentApi({
      getProjects: () => projectsRef.current,
      getActiveProject: () => {
        const id = activeProjectIdRef.current;
        if (!id) return null;
        return projectsRef.current.find((p) => p.id === id) ?? null;
      },
      setActiveProjectId: (id) => {
        activeProjectIdRef.current = id;
        setActiveProjectId(id);
      },
      upsertProject: (next, options) => {
        const currentActiveId = activeProjectIdRef.current;
        if (options?.pushUndo && currentActiveId === next.id) {
          const prevSnap = projectsRef.current.find((p) => p.id === next.id);
          if (prevSnap) {
            if (studioControlsRef.current) {
              studioControlsRef.current.pushUndoSnapshot(prevSnap);
            } else {
              fallbackUndoRef.current = [...fallbackUndoRef.current.slice(-24), prevSnap];
              fallbackRedoRef.current = [];
            }
          }
        }
        const exists = projectsRef.current.some((p) => p.id === next.id);
        const updatedList = exists
          ? projectsRef.current.map((p) => (p.id === next.id ? next : p))
          : [next, ...projectsRef.current];
        projectsRef.current = updatedList;
        setProjects(updatedList);
        saveProjectLocal(next);
        if (options?.open) {
          activeProjectIdRef.current = next.id;
          setActiveProjectId(next.id);
        }
      },
      deleteProject: (id) => {
        const updatedList = projectsRef.current.filter((p) => p.id !== id);
        projectsRef.current = updatedList;
        setProjects(updatedList);
        deleteProjectLocal(id);
        if (activeProjectIdRef.current === id) {
          activeProjectIdRef.current = null;
          setActiveProjectId(null);
        }
      },
      enterWorkspace: () => {
        setLocalStudioBypass(true);
      },
      getUndoCount: () => studioControlsRef.current?.getUndoCount() ?? fallbackUndoRef.current.length,
      getRedoCount: () => studioControlsRef.current?.getRedoCount() ?? fallbackRedoRef.current.length,
      undo: () => {
        if (studioControlsRef.current) return studioControlsRef.current.undo();
        if (fallbackUndoRef.current.length === 0) return false;
        const prev = fallbackUndoRef.current.pop()!;
        const curr = projectsRef.current.find((p) => p.id === prev.id);
        if (curr) fallbackRedoRef.current.push(curr);
        const updatedList = projectsRef.current.map((p) => (p.id === prev.id ? prev : p));
        projectsRef.current = updatedList;
        setProjects(updatedList);
        saveProjectLocal(prev);
        return true;
      },
      redo: () => {
        if (studioControlsRef.current) return studioControlsRef.current.redo();
        if (fallbackRedoRef.current.length === 0) return false;
        const nextProj = fallbackRedoRef.current.pop()!;
        const curr = projectsRef.current.find((p) => p.id === nextProj.id);
        if (curr) fallbackUndoRef.current.push(curr);
        const updatedList = projectsRef.current.map((p) => (p.id === nextProj.id ? nextProj : p));
        projectsRef.current = updatedList;
        setProjects(updatedList);
        saveProjectLocal(nextProj);
        return true;
      },
      getBrushSettings: () => studioControlsRef.current?.getBrushSettings() ?? fallbackBrushRef.current,
      setBrushSettings: (patch) => {
        fallbackBrushRef.current = { ...fallbackBrushRef.current, ...patch };
        studioControlsRef.current?.setBrushSettings(patch);
      },
      getActiveTool: () => studioControlsRef.current?.getActiveTool() ?? fallbackToolRef.current,
      setActiveTool: (tool) => {
        fallbackToolRef.current = tool;
        studioControlsRef.current?.setActiveTool(tool);
      },
      getSymmetry: () => studioControlsRef.current?.getSymmetry() ?? fallbackSymmetryRef.current,
      setSymmetry: (mode) => {
        fallbackSymmetryRef.current = mode;
        studioControlsRef.current?.setSymmetry(mode);
      },
      getShowGrid: () => studioControlsRef.current?.getShowGrid() ?? fallbackGridRef.current,
      setShowGrid: (show) => {
        fallbackGridRef.current = show;
        studioControlsRef.current?.setShowGrid(show);
      },
      getStudioMode: () => studioControlsRef.current?.getStudioMode() ?? fallbackModeRef.current,
      setStudioMode: (mode) => {
        fallbackModeRef.current = mode;
        studioControlsRef.current?.setStudioMode(mode);
      },
      getIsPlaying: () => studioControlsRef.current?.getIsPlaying() ?? fallbackPlayingRef.current,
      setPlaying: (playing, loop) => {
        fallbackPlayingRef.current = playing;
        studioControlsRef.current?.setPlaying(playing, loop);
      },
    });
    window.RKN_AGENT = api;
    return () => {
      if (window.RKN_AGENT === api) {
        delete window.RKN_AGENT;
      }
    };
  }, []);

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F8]">
        <div className="flex flex-col items-center gap-4">
          <div className="rkn-brand-pill flex h-12 items-center justify-center rounded-full px-8 shadow-md">
            <span className="text-2xl font-bold text-white tracking-wider" style={{ fontFamily: 'var(--font-display)' }}>
              RKN
            </span>
          </div>
          <p className="text-sm text-zinc-500">جارٍ تجهيز الاستوديو...</p>
        </div>
      </div>
    );
  }

  if (needsAuth && !localStudioBypass) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        onContinueLocal={() => setLocalStudioBypass(true)}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const activeProject = activeProjectId
    ? projects.find((p) => p.id === activeProjectId) ?? null
    : null;

  if (activeProject) {
    return (
      <StudioView
        project={activeProject}
        accessToken={token}
        isSigningIn={isLoggingIn}
        onSignIn={handleLogin}
        onAuthExpired={handleAuthExpired}
        onProjectChange={handleUpdateProject}
        onOpenProjectFromDrive={handleOpenProjectFromDrive}
        onExit={() => setActiveProjectId(null)}
        agentControlsRef={studioControlsRef}
      />
    );
  }

  return (
    <>
      <HomeView
        projects={projects}
        userEmail={user?.email}
        userName={user?.displayName}
        accessToken={token}
        isSigningIn={isLoggingIn}
        onSignIn={handleLogin}
        onLogout={handleLogout}
        onOpenProject={(proj) => setActiveProjectId(proj.id)}
        onCreateNew={() => setNewProjectOpen(true)}
        onCreateFromTemplate={handleCreateFromTemplate}
        onDeleteProject={handleDeleteProject}
        onImportLocalJson={handleImportLocalJson}
        onOpenDrive={() => setHomeDriveOpen(true)}
      />

      <NewProjectModal
        open={newProjectOpen}
        onClose={() => setNewProjectOpen(false)}
        onCreate={handleCreateProject}
      />

      <DriveModal
        open={homeDriveOpen}
        onClose={() => setHomeDriveOpen(false)}
        accessToken={token}
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        onAuthExpired={handleAuthExpired}
        onOpenProject={handleOpenProjectFromDrive}
      />
    </>
  );
}
