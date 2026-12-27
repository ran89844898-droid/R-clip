import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimationProject } from './types/animation';
import { createProject } from './utils/projectOps';
import { generateStarterProjects, AnimationTemplate } from './utils/sampleArtwork';
import { googleSignIn, initAuth, logout } from './services/googleAuth';
import { deleteProjectLocal, loadAllProjects, saveProjectLocal } from './services/storage';
import { SignedOutLanding } from './components/SignedOutLanding';
import { HomeView } from './components/HomeView';
import { StudioView } from './components/StudioView';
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

    let mounted = true;
    loadAllProjects().then(async (saved) => {
      if (!mounted) return;
      if (saved.length > 0) {
        setProjects(saved);
      } else {
        // Seed crisp local starter animation canvases for first-time exploration
        const starters = generateStarterProjects();
        setProjects(starters);
        for (const p of starters) {
          await saveProjectLocal(p);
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
