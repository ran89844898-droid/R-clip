import { AnimationProject } from '../types/animation';

const DB_NAME = 'rkn_animation_studio_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const LS_FALLBACK_KEY = 'rkn_studio_projects_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadAllProjects(): Promise<AnimationProject[]> {
  try {
    const db = await openDb();
    return await new Promise<AnimationProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as AnimationProject[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw) as AnimationProject[];
      return Array.isArray(list) ? list.sort((a, b) => b.updatedAt - a.updatedAt) : [];
    } catch {
      return [];
    }
  }
}

export async function saveProjectLocal(project: AnimationProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.put(project);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const existing = await loadAllProjects();
      const filtered = existing.filter((p) => p.id !== project.id);
      filtered.unshift(project);
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(filtered));
    } catch {
      // Silently ignore quota errors on fallback
    }
  }
}

export async function deleteProjectLocal(projectId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.delete(projectId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const existing = await loadAllProjects();
      const filtered = existing.filter((p) => p.id !== projectId);
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(filtered));
    } catch {
      // Ignore
    }
  }
}
