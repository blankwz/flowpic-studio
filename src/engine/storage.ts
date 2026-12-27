import { get, set } from 'idb-keyval';
import type { ProjectEntry } from '../store/useFlowStore';

const IDB_PROJECTS_KEY = 'flowpic_idb_projects_v1';
const IDB_ACTIVE_KEY = 'flowpic_idb_active_id_v1';

/**
 * Persists the full multi-project tree (including embedded image nodes and nested sub-canvases)
 * into IndexedDB via idb-keyval so large diagrams never hit the 5MB localStorage limit.
 */
export async function saveProjectsToIDB(projects: ProjectEntry[], activeId: string): Promise<void> {
  try {
    await Promise.all([
      set(IDB_PROJECTS_KEY, projects),
      set(IDB_ACTIVE_KEY, activeId),
    ]);
  } catch {
    // Fallback silently if IndexedDB is blocked in private mode
  }
}

export async function loadProjectsFromIDB(): Promise<{ projects: ProjectEntry[]; activeId: string } | null> {
  try {
    const [projects, activeId] = await Promise.all([
      get<ProjectEntry[]>(IDB_PROJECTS_KEY),
      get<string>(IDB_ACTIVE_KEY),
    ]);
    if (Array.isArray(projects) && projects.length > 0) {
      const validActive = projects.find((p) => p.id === activeId)?.id ?? projects[0].id;
      return { projects, activeId: validActive };
    }
  } catch {
    // Ignore IDB errors
  }
  return null;
}
