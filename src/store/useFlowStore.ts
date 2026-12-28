import { create } from 'zustand';
import { temporal } from 'zundo';
import type { FlowEdge, FlowNode, FlowPicDocument, FlowScene, NodeVisibility, PortSide, SceneBackdrop } from '../schema/flowpic';
import { applyAutoLayout, applySmartLayout, getDefaultNodeSize, resolveEffectiveNode, STAGE_H, STAGE_W, type LayoutPreset } from '../engine/layout';
import { loadProjectsFromIDB, saveProjectsToIDB } from '../engine/storage';
import { createPersonalAgentStackPreset, createPresetByKey, type PresetKey } from '../data/presets';
import { loadInitialLocale, pickText, saveLocale, type AppLocale } from '../i18n/core';

const PROJECTS_KEY = 'flowpic_studio_v3_projects';
const ACTIVE_ID_KEY = 'flowpic_studio_v3_active_id';
const LEGACY_DOC_KEY = 'flowpic_studio_v2_doc';
const AI_CFG_KEY = 'flowpic_studio_v2_ai';

export interface ProjectEntry {
  id: string;
  updatedAt: number;
  doc: FlowPicDocument;
}

export interface NavCrumb {
  nodeId: string;
  title: string;
}

export interface AIConfig {
  provider: 'magpie' | 'custom';
  magpieUrl: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  skillId: string;
}

function loadInitialProjects(): { projects: ProjectEntry[]; activeId: string } {
  try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      if (raw) {
        const parsedList = JSON.parse(raw) as unknown;
        const list = Array.isArray(parsedList)
          ? parsedList.filter(
              (p): p is ProjectEntry =>
                Boolean(
                  p &&
                    typeof p === 'object' &&
                    typeof (p as ProjectEntry).id === 'string' &&
                    (p as ProjectEntry).doc &&
                    Array.isArray((p as ProjectEntry).doc.nodes) &&
                    Array.isArray((p as ProjectEntry).doc.scenes)
                )
            )
          : [];
        if (list.length > 0) {
          const savedActive = localStorage.getItem(ACTIVE_ID_KEY);
          const active = list.find((p) => p.id === savedActive) ?? list[0];
          return { projects: list, activeId: active.id };
        }
      }
    const legacy = localStorage.getItem(LEGACY_DOC_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as FlowPicDocument;
      if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.scenes)) {
        const entry: ProjectEntry = { id: 'proj_default', updatedAt: Date.now(), doc: parsed };
        return { projects: [entry], activeId: entry.id };
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial: ProjectEntry = {
    id: 'proj_personal_agent',
    updatedAt: Date.now(),
    doc: createPersonalAgentStackPreset(),
  };
  return { projects: [initial], activeId: initial.id };
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPersist: { projects: ProjectEntry[]; activeId: string } | null = null;
let uidSeq = 1;

function nextId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now()}_${uidSeq}`;
}

function flushPersistNow() {
  if (!pendingPersist) return;
  const { projects, activeId } = pendingPersist;
  pendingPersist = null;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  void saveProjectsToIDB(projects, activeId);
  try {
    localStorage.setItem(ACTIVE_ID_KEY, activeId);
    const json = JSON.stringify(projects);
    if (json.length < 3_500_000) {
      localStorage.setItem(PROJECTS_KEY, json);
    }
  } catch {
    // ignore quota errors since IndexedDB is primary
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushPersistNow);
  window.addEventListener('pagehide', flushPersistNow);
}

function persistProjects(projects: ProjectEntry[], activeId: string) {
  pendingPersist = { projects, activeId };
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(flushPersistNow, 300);
}

export function loadAIConfig(): AIConfig {
  const fallback: AIConfig = {
    provider: 'magpie',
    magpieUrl: 'http://127.0.0.1:3425',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'auto/gemini-4-neon',
    skillId: 'studio-panorama',
  };
  try {
    const raw = localStorage.getItem(AI_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AIConfig>;
      return {
        provider: parsed.provider === 'custom' ? 'custom' : 'magpie',
        magpieUrl: parsed.magpieUrl || fallback.magpieUrl,
        baseUrl: parsed.baseUrl || fallback.baseUrl,
        apiKey: parsed.apiKey ?? '',
        model: parsed.model || fallback.model,
        skillId: parsed.skillId || fallback.skillId,
      };
    }
  } catch {
    // ignore
  }
  return fallback;
}

export function saveAIConfig(cfg: AIConfig) {
  try {
    localStorage.setItem(AI_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function getNestedDoc(root: FlowPicDocument, path: NavCrumb[]): FlowPicDocument {
  let cur = root;
  for (const crumb of path) {
    const found = cur.nodes.find((n) => n.id === crumb.nodeId);
    if (found?.subDoc) cur = found.subDoc;
    else break;
  }
  return cur;
}

function setNestedDoc(root: FlowPicDocument, path: NavCrumb[], nextDoc: FlowPicDocument): FlowPicDocument {
  if (path.length === 0) return nextDoc;
  const [head, ...rest] = path;
  return {
    ...root,
    nodes: root.nodes.map((n) => {
      if (n.id !== head.nodeId) return n;
      const child = n.subDoc ?? createStarterSubDoc(n.title);
      return {
        ...n,
        title: rest.length === 0 ? nextDoc.title : n.title,
        subDoc: setNestedDoc(child, rest, nextDoc),
      };
    }),
  };
}

function createStarterSubDoc(title: string, enableScenes?: boolean): FlowPicDocument {
  return {
    version: '1.0',
    title,
    subtitle: '子画布模块 · Sub-Canvas',
    logo: 'layers',
    autoPlayMs: 3600,
    enableScenes,
    nodes: [
      { id: `sn_${Date.now()}_1`, type: 'card', title: '子模块入口', subtitle: '按 Esc 或点击顶部面包屑返回上级', icon: 'layers', accent: 'neutral', borderStyle: 'solid', status: 'none', x: 504, y: 220, w: 272, h: 64 },
    ],
    edges: [],
    scenes: [
      {
        id: 'overview',
        icon: 'grid',
        label: '全景 Overview',
        captionZh: `${title} 内部结构视图。`,
        captionEn: `Internal view of ${title}.`,
        states: {},
        camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
      },
    ],
  };
}

export type AppView = 'home' | 'studio';
export type AppMode = 'present' | 'edit';
export type CanvasTool = 'select' | 'hand';
export type InspectorTab = 'element' | 'scene' | 'meta';
export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

const boot = loadInitialProjects();
const bootDoc = boot.projects.find((p) => p.id === boot.activeId)?.doc ?? boot.projects[0].doc;

interface FlowState {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  cycleLocale: () => void;
  view: AppView;
  projects: ProjectEntry[];
  activeProjectId: string;
  navPath: NavCrumb[];
  doc: FlowPicDocument;
  sceneIdx: number;
  mode: AppMode;
  activeTool: CanvasTool;
  spotlightBrush: boolean;
  zenMode: boolean;
  isPlaying: boolean;
  selectedType: 'node' | 'edge' | null;
  selectedId: string | null;
  selectedNodeIds: string[];
  inspectorTab: InspectorTab;
  connectMode: boolean;
  connectSourceId: string | null;
  clipboard: { nodes: FlowNode[]; edges: FlowEdge[]; pasteCount: number } | null;
  styleClipboard: Pick<FlowNode, 'accent' | 'borderStyle' | 'status' | 'fontSize'> | null;
  toast: string | null;

  // Power-User v1.2 Actions (Excalidraw / tldraw / React Flow)
  toggleZenMode: () => void;
  copyNodeStyle: () => void;
  pasteNodeStyle: () => void;
  toggleLockSelectedNodes: () => void;
  nudgeSelectedNodes: (dx: number, dy: number) => void;
  spawnConnectedNode: (dir: 'up' | 'down' | 'left' | 'right') => void;
  navigateConnectedNode: (dir: 'up' | 'down' | 'left' | 'right') => void;
  fitViewportToNodes: (onlySelected?: boolean) => void;
  addNodeAndConnect: (fromId: string, fromPort: PortSide, targetX: number, targetY: number) => void;
  reconnectEdge: (edgeId: string, end: 'from' | 'to', targetNodeId: string, targetPort: PortSide) => void;
  cloneNodesAtOffsets: (ids: string[], dx: number, dy: number) => string[];

  // Cross-canvas Clipboard & Selection
  copySelectedNodes: () => void;
  cutSelectedNodes: () => void;
  pasteClipboardNodes: (targetX?: number, targetY?: number) => boolean;
  selectAllNodes: () => void;

  // Hydration from IndexedDB
  hydrateFromIDB: () => Promise<void>;

  // Undo/Redo with localStorage project-tree sync
  undoDoc: () => void;
  redoDoc: () => void;

  // Infinite Canvas Viewport
  panX: number;
  panY: number;
  zoom: number;
  setViewport: (panX: number, panY: number, zoom: number) => void;
  resetViewport: () => void;
  setActiveTool: (tool: CanvasTool) => void;

  // Sub-Canvas Drill-Down (Encapsulate & Open Module Box)
  enterSubCanvas: (nodeId: string) => void;
  exitSubCanvas: (toDepth?: number) => void;
  navigateToNode: (path: NavCrumb[], nodeId: string) => void;
  packSelectedIntoSubCanvas: (boxTitle?: string) => void;
  unpackSubCanvas: (nodeId: string) => void;

  // Home & Project Library
  openHome: () => void;
  openProject: (projectId: string) => void;
  renameProject: (projectId: string, title: string) => void;
  createProject: (presetKey: PresetKey, customDoc?: FlowPicDocument) => void;
  importWorkspaceProjects: (docs: FlowPicDocument[]) => void;
  switchProject: (projectId: string) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;

  // Optional Scenes & Director Spotlight
  spotlightBrushTarget: NodeVisibility | 'toggle';
  toggleScenesEnabled: (enabled?: boolean) => void;
  toggleSpotlightBrush: () => void;
  setSpotlightBrushTarget: (target: NodeVisibility | 'toggle') => void;
  setSceneBackdrop: (backdrop: SceneBackdrop) => void;
  spotlightSelectedNodes: (backdrop?: SceneBackdrop) => void;
  spotlightWithNeighbors: (nodeId: string, backdrop?: SceneBackdrop) => void;
  cycleNodeSpotlight: (nodeId: string) => void;
  autoGenerateScenes: () => void;
  fitGroupToChildren: (groupId: string) => void;
  wrapSelectedInGroup: (title?: string) => void;

  // Document mutations
  setDoc: (next: FlowPicDocument, resetScene?: boolean) => void;
  updateDocMeta: (patch: Partial<Pick<FlowPicDocument, 'title' | 'subtitle' | 'autoPlayMs' | 'logo'>>) => void;
  addNode: (type: FlowNode['type']) => void;
  addNodeAt: (type: FlowNode['type'], cx: number, cy: number) => void;
  addImageNode: (imageUrl: string, title?: string, cx?: number, cy?: number) => void;
  duplicateNode: (id: string) => void;
  reorderNode: (id: string, position: 'front' | 'back') => void;
  updateNode: (id: string, patch: Partial<FlowNode>) => void;
  updateSelectedNodes: (patch: Partial<FlowNode>) => void;
  moveOrResizeNode: (id: string, rect: { x?: number; y?: number; w?: number; h?: number }) => void;
  moveNodesBatch: (moves: Record<string, { x: number; y: number }>) => void;
  alignSelectedNodes: (mode: AlignMode) => void;
  distributeSelectedNodes: (axis: 'h' | 'v') => void;
  matchSelectedNodesSize: (axis: 'w' | 'h' | 'both') => void;
  deleteNode: (id: string) => void;
  deleteSelectedNodes: () => void;
  setBatchSceneState: (vis: NodeVisibility) => void;
  addEdge: (from: string, to: string, fromPort?: PortSide, toPort?: PortSide) => void;
  updateEdge: (id: string, patch: Partial<FlowEdge>) => void;
  reverseEdge: (id: string) => void;
  optimizeEdgePorts: () => void;
  applyEdgeStyleToAll: (edgeId: string) => void;
  cleanupDanglingEdges: () => void;
  selectConnectedNodes: (nodeId: string, dir?: 'upstream' | 'downstream' | 'both') => void;
  deleteEdge: (id: string) => void;
  addScene: () => void;
  duplicateScene: () => void;
  deleteScene: () => void;
  moveScene: (dir: -1 | 1) => void;
  updateCurrentScene: (patch: Partial<FlowScene>) => void;
  setSceneNodeState: (nodeId: string, vis: NodeVisibility) => void;
  focusOnlyNodeInScene: (nodeId: string) => void;
  resetAllNodesVisibleInScene: () => void;
  showAllHiddenNodesInScene: () => void;
  runAutoLayout: (preset?: LayoutPreset) => void;
  loadPreset: (name: PresetKey) => void;

  setSceneIdx: (idx: number) => void;
  nextScene: () => void;
  prevScene: () => void;
  setMode: (mode: AppMode) => void;
  togglePlay: () => void;
  setPlaying: (v: boolean) => void;
  select: (type: 'node' | 'edge' | null, id: string | null) => void;
  toggleSelectNode: (id: string) => void;
  setSelectedNodeIds: (ids: string[]) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  toggleConnectMode: () => void;
  startConnectFrom: (nodeId: string) => void;
  handleConnectClick: (nodeId: string) => void;
  notify: (msg: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

function cleanScenesForDroppedNodes(scenes: FlowScene[], drop: Set<string>): FlowScene[] {
  return scenes.map((sc) => {
    const states = { ...sc.states };
    drop.forEach((id) => { delete states[id]; });
    let overrides = sc.overrides;
    if (overrides) {
      const nextOv = { ...overrides };
      let changed = false;
      drop.forEach((id) => {
        if (id in nextOv) {
          delete nextOv[id];
          changed = true;
        }
      });
      if (changed) overrides = nextOv;
    }
    const extraEdges = sc.extraEdges?.filter((e) => !drop.has(e.from) && !drop.has(e.to));
    return { ...sc, states, overrides, extraEdges };
  });
}

function commitDocUpdate(
  projects: ProjectEntry[],
  activeId: string,
  navPath: NavCrumb[],
  updatedCurrentDoc: FlowPicDocument
): ProjectEntry[] {
  const next = projects.map((p) => {
    if (p.id !== activeId) return p;
    const updatedRoot = setNestedDoc(p.doc, navPath, updatedCurrentDoc);
    return { ...p, updatedAt: Date.now(), doc: updatedRoot };
  });
  persistProjects(next, activeId);
  return next;
}

export const useFlowStore = create<FlowState>()(
  temporal(
    (set, get) => ({
      locale: loadInitialLocale(),
      setLocale: (locale) => {
        saveLocale(locale);
        set({ locale });
        const label = locale === 'zh' ? '简体中文' : locale === 'en' ? 'English' : '中英双语 Bilingual';
        get().notify(pickText(locale, `已切换语言：${label}`, `Language switched to: ${label}`));
      },
      cycleLocale: () => {
        const order: AppLocale[] = ['bilingual', 'zh', 'en'];
        const cur = get().locale;
        const next = order[(order.indexOf(cur) + 1) % order.length];
        get().setLocale(next);
      },
      view: 'home',
      projects: boot.projects,
      activeProjectId: boot.activeId,
      navPath: [],
      doc: bootDoc,
      sceneIdx: 0,
      mode: bootDoc.enableScenes === false ? 'edit' : 'present',
      activeTool: 'select',
      spotlightBrush: false,
      spotlightBrushTarget: 'toggle',
      zenMode: false,
      isPlaying: bootDoc.enableScenes !== false,
      selectedType: null,
      selectedId: null,
      selectedNodeIds: [],
      inspectorTab: 'element',
      connectMode: false,
      connectSourceId: null,
      clipboard: null,
      styleClipboard: null,
      toast: null,
      panX: 0,
      panY: 0,
      zoom: 1,

      toggleZenMode: () => {
        const next = !get().zenMode;
        set({ zenMode: next });
        get().notify(next ? '已进入禅模式（按 Alt+Z 或 Esc 恢复面板）' : '已退出禅模式');
      },

      copyNodeStyle: () => {
        const { doc, selectedType, selectedId, selectedNodeIds } = get();
        const id = selectedNodeIds[0] ?? (selectedType === 'node' ? selectedId : null);
        const node = id ? doc.nodes.find((n) => n.id === id) : undefined;
        if (!node) {
          get().notify('请先选中一个节点再复制样式');
          return;
        }
        set({
          styleClipboard: {
            accent: node.accent ?? 'neutral',
            borderStyle: node.borderStyle ?? 'solid',
            status: node.status ?? 'none',
            fontSize: node.fontSize,
          },
        });
        get().notify('已复制节点样式（Ctrl+Alt+V 粘贴到其他节点）');
      },

      pasteNodeStyle: () => {
        const { styleClipboard, doc, selectedNodeIds, selectedType, selectedId, projects, activeProjectId, navPath } = get();
        if (!styleClipboard) {
          get().notify('样式剪贴板为空，请先按 Ctrl+Alt+C 复制样式');
          return;
        }
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) return;
        const idSet = new Set(ids);
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.map((n) =>
            idSet.has(n.id)
              ? {
                  ...n,
                  accent: styleClipboard.accent,
                  borderStyle: styleClipboard.borderStyle,
                  status: styleClipboard.status,
                  ...(n.type === 'text' && styleClipboard.fontSize ? { fontSize: styleClipboard.fontSize } : {}),
                }
              : n
          ),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({ projects: nextProjects, doc: nextDoc });
        get().notify(`已将样式应用到 ${ids.length} 个节点`);
      },

      toggleLockSelectedNodes: () => {
        const { doc, selectedNodeIds, selectedType, selectedId, projects, activeProjectId, navPath } = get();
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) return;
        const idSet = new Set(ids);
        const picked = doc.nodes.filter((n) => idSet.has(n.id));
        const shouldLock = picked.some((n) => !n.locked);
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.map((n) => (idSet.has(n.id) ? { ...n, locked: shouldLock } : n)),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({ projects: nextProjects, doc: nextDoc });
        get().notify(shouldLock ? `已锁定 ${ids.length} 个节点（防误拖/误删）` : `已解锁 ${ids.length} 个节点`);
      },

      nudgeSelectedNodes: (dx, dy) => {
        const { doc, selectedNodeIds, selectedType, selectedId } = get();
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) return;
        const moves: Record<string, { x: number; y: number }> = {};
        let movedCount = 0;
        ids.forEach((id) => {
          const n = doc.nodes.find((x) => x.id === id);
          if (!n || n.locked) return;
          moves[id] = { x: (n.x ?? 0) + dx, y: (n.y ?? 0) + dy };
          movedCount += 1;
        });
        if (movedCount > 0) get().moveNodesBatch(moves);
      },

      spawnConnectedNode: (dir) => {
        const { doc, sceneIdx, selectedType, selectedId, selectedNodeIds, projects, activeProjectId, navPath } = get();
        const srcId = selectedNodeIds[selectedNodeIds.length - 1] ?? (selectedType === 'node' ? selectedId : null);
        const src = srcId ? doc.nodes.find((n) => n.id === srcId) : undefined;
        if (!src) {
          get().notify('请先选中一个节点再按 Ctrl+方向键 连续生图');
          return;
        }
        const def = getDefaultNodeSize(src);
        const sw = src.w ?? def.w;
        const sh = src.h ?? def.h;
        const sx = src.x ?? 500;
        const sy = src.y ?? 200;
        const nw = 272;
        const nh = 64;
        const gap = 88;

        let nx = sx;
        let ny = sy;
        let fromPort: PortSide = 'bottom';
        let toPort: PortSide = 'top';
        if (dir === 'right') { nx = sx + sw + gap; ny = sy + (sh - nh) / 2; fromPort = 'right'; toPort = 'left'; }
        else if (dir === 'left') { nx = sx - nw - gap; ny = sy + (sh - nh) / 2; fromPort = 'left'; toPort = 'right'; }
        else if (dir === 'down') { nx = sx + (sw - nw) / 2; ny = sy + sh + gap; fromPort = 'bottom'; toPort = 'top'; }
        else { nx = sx + (sw - nw) / 2; ny = sy - nh - gap; fromPort = 'top'; toPort = 'bottom'; }

        // Excalidraw-inspired obstacle avoidance: shift along perpendicular axis until free slot found
        const collides = (tx: number, ty: number) =>
          doc.nodes.some((o) => {
            if (o.type === 'group') return false;
            const od = getDefaultNodeSize(o);
            const ox = o.x ?? 0, oy = o.y ?? 0, ow = o.w ?? od.w, oh = o.h ?? od.h;
            return tx < ox + ow + 16 && tx + nw + 16 > ox && ty < oy + oh + 16 && ty + nh + 16 > oy;
          });

        let step = 0;
        while (collides(nx, ny) && step < 12) {
          step += 1;
          const sign = step % 2 === 1 ? 1 : -1;
          const mag = Math.ceil(step / 2);
          if (dir === 'left' || dir === 'right') ny += sign * mag * (nh + 28);
          else nx += sign * mag * (nw + 32);
        }

        const newId = nextId('node');
        const newNode: FlowNode = {
          id: newId,
          type: 'card',
          title: '新步骤 Node',
          subtitle: '双击直接改字',
          icon: 'server',
          accent: src.accent ?? 'neutral',
          borderStyle: src.borderStyle ?? 'solid',
          status: 'none',
          x: Math.round(nx / 8) * 8,
          y: Math.round(ny / 8) * 8,
          w: nw,
          h: nh,
        };
        const newEdge: FlowEdge = {
          id: nextId('edge'),
          from: src.id,
          to: newId,
          fromPort,
          toPort,
          curve: 'orthogonal',
          strokeStyle: 'solid',
          markerStart: 'dot',
          markerEnd: 'dot',
          color: 'neutral',
          strokeWidth: 1.35,
          pulse: true,
        };
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [newId]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...doc.nodes, newNode],
          edges: [...doc.edges, newEdge],
          scenes,
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: newId,
          selectedNodeIds: [newId],
          inspectorTab: 'element',
        });
        get().notify('已连续生成关联节点');
      },

      navigateConnectedNode: (dir) => {
        const { doc, selectedType, selectedId, selectedNodeIds } = get();
        const curId = selectedNodeIds[selectedNodeIds.length - 1] ?? (selectedType === 'node' ? selectedId : null);
        const cur = curId ? doc.nodes.find((n) => n.id === curId) : undefined;
        if (!cur) return;
        const cdef = getDefaultNodeSize(cur);
        const cx = (cur.x ?? 0) + (cur.w ?? cdef.w) / 2;
        const cy = (cur.y ?? 0) + (cur.h ?? cdef.h) / 2;

        const neighborIds = new Set<string>();
        doc.edges.forEach((e) => {
          if (e.from === cur.id) neighborIds.add(e.to);
          if (e.to === cur.id) neighborIds.add(e.from);
        });
        const candidates = doc.nodes.filter((n) => neighborIds.has(n.id));
        let best: FlowNode | null = null;
        let bestDist = Infinity;
        for (const n of candidates) {
          const d = getDefaultNodeSize(n);
          const nx = (n.x ?? 0) + (n.w ?? d.w) / 2;
          const ny = (n.y ?? 0) + (n.h ?? d.h) / 2;
          const dx = nx - cx;
          const dy = ny - cy;
          const matchesDir =
            (dir === 'right' && dx > 12) ||
            (dir === 'left' && dx < -12) ||
            (dir === 'down' && dy > 12) ||
            (dir === 'up' && dy < -12);
          if (!matchesDir) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < bestDist) {
            bestDist = dist;
            best = n;
          }
        }
        if (best) {
          get().select('node', best.id);
          get().notify(`已跳转至：${best.title}`);
        }
      },

      fitViewportToNodes: (onlySelected = false) => {
        const { doc, selectedNodeIds, mode, zenMode } = get();
        const pool =
          onlySelected && selectedNodeIds.length > 0
            ? doc.nodes.filter((n) => selectedNodeIds.includes(n.id))
            : doc.nodes;
        if (pool.length === 0) return;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        pool.forEach((n) => {
          const d = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x + (n.w ?? d.w));
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y + (n.h ?? d.h));
        });
        if (!Number.isFinite(minX)) return;

        // Excalidraw Island chrome padding awareness
        const padLeft = mode === 'edit' && !zenMode ? 120 : 40;
        const padRight = mode === 'edit' && !zenMode ? 40 : 40;
        const bw = Math.max(220, maxX - minX + padLeft + padRight);
        const bh = Math.max(160, maxY - minY + 140);
        const nextZoom = Math.min(1.6, Math.max(0.3, Number(Math.min(STAGE_W / bw, STAGE_H / bh).toFixed(2))));
        const cx = (minX + maxX) / 2 - (padLeft - padRight) / 4;
        const cy = (minY + maxY) / 2;
        const nextPanX = (STAGE_W / 2 - cx) * nextZoom;
        const nextPanY = (STAGE_H / 2 - cy) * nextZoom;
        set({ panX: nextPanX, panY: nextPanY, zoom: nextZoom });
        get().notify(onlySelected ? '已居中聚焦选中节点' : '已缩放适配全图');
      },

      addNodeAndConnect: (fromId, fromPort, targetX, targetY) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const src = doc.nodes.find((n) => n.id === fromId);
        if (!src) return;
        const nw = 264;
        const nh = 64;
        const newId = nextId('node');
        const opposite: Record<PortSide, PortSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
        const newNode: FlowNode = {
          id: newId,
          type: 'card',
          title: '新节点 Node',
          subtitle: '双击直接改字',
          icon: 'server',
          accent: src.accent ?? 'neutral',
          borderStyle: 'solid',
          status: 'none',
          x: Math.round((targetX - nw / 2) / 8) * 8,
          y: Math.round((targetY - nh / 2) / 8) * 8,
          w: nw,
          h: nh,
        };
        const newEdge: FlowEdge = {
          id: nextId('edge'),
          from: fromId,
          to: newId,
          fromPort,
          toPort: opposite[fromPort],
          curve: 'orthogonal',
          strokeStyle: 'solid',
          markerStart: 'dot',
          markerEnd: 'dot',
          color: 'neutral',
          strokeWidth: 1.35,
          pulse: true,
        };
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [newId]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...doc.nodes, newNode],
          edges: [...doc.edges, newEdge],
          scenes,
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: newId,
          selectedNodeIds: [newId],
          inspectorTab: 'element',
        });
        get().notify('已在落点新建并连接节点');
      },

      reconnectEdge: (edgeId, end, targetNodeId, targetPort) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const edge = doc.edges.find((e) => e.id === edgeId);
        if (!edge) return;
        if ((end === 'from' && edge.to === targetNodeId) || (end === 'to' && edge.from === targetNodeId)) return;
        const nextEdges = doc.edges.map((e) =>
          e.id === edgeId
            ? end === 'from'
              ? { ...e, from: targetNodeId, fromPort: targetPort, fromOffset: 0.5 }
              : { ...e, to: targetNodeId, toPort: targetPort, toOffset: 0.5 }
            : e
        );
        const nextDoc = { ...doc, edges: nextEdges };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({ projects: nextProjects, doc: nextDoc });
        get().notify('已重新连接端点');
      },

      cloneNodesAtOffsets: (ids, dx, dy) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const idSet = new Set(ids);
        const picked = doc.nodes.filter((n) => idSet.has(n.id));
        if (picked.length === 0) return [];
        const idMap = new Map<string, string>();
        const clonedNodes: FlowNode[] = picked.map((n) => {
          const nid = nextId('node');
          idMap.set(n.id, nid);
          const copy = JSON.parse(JSON.stringify(n)) as FlowNode;
          return { ...copy, id: nid, locked: false, x: Math.round(((copy.x ?? 0) + dx) / 8) * 8, y: Math.round(((copy.y ?? 0) + dy) / 8) * 8 };
        });
        const clonedEdges: FlowEdge[] = doc.edges
          .filter((e) => idSet.has(e.from) && idSet.has(e.to))
          .map((e) => {
            const copy = JSON.parse(JSON.stringify(e)) as FlowEdge;
            return { ...copy, id: nextId('edge'), from: idMap.get(e.from)!, to: idMap.get(e.to)! };
          });
        const newIds = clonedNodes.map((n) => n.id);
        const scenes = doc.scenes.map((sc, i) => {
          const st = { ...sc.states };
          newIds.forEach((id) => { st[id] = i === sceneIdx ? 'focus' : 'context'; });
          return { ...sc, states: st };
        });
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...doc.nodes, ...clonedNodes],
          edges: [...doc.edges, ...clonedEdges],
          scenes,
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: newIds[0] ?? null,
          selectedNodeIds: newIds,
        });
        get().notify(`已快速克隆 ${newIds.length} 个节点`);
        return newIds;
      },

      copySelectedNodes: () => {
        const { doc, selectedNodeIds, selectedType, selectedId } = get();
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) return;
        const idSet = new Set(ids);
        const pickedNodes = doc.nodes.filter((n) => idSet.has(n.id));
        if (pickedNodes.length === 0) return;
        const pickedEdges = doc.edges.filter((e) => idSet.has(e.from) && idSet.has(e.to));
        set({
          clipboard: {
            nodes: JSON.parse(JSON.stringify(pickedNodes)) as FlowNode[],
            edges: JSON.parse(JSON.stringify(pickedEdges)) as FlowEdge[],
            pasteCount: 0,
          },
        });
        get().notify(`已复制 ${pickedNodes.length} 个节点（可跨子画布 Ctrl+V 粘贴）`);
      },

      cutSelectedNodes: () => {
        const { doc, selectedNodeIds, selectedType, selectedId, projects, activeProjectId, navPath } = get();
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) return;
        const lockedIds = new Set(doc.nodes.filter((n) => n.locked).map((n) => n.id));
        const unlocked = ids.filter((id) => !lockedIds.has(id));
        if (unlocked.length === 0) {
          get().notify('选中节点已锁定，请先按 Ctrl+Shift+L 解锁');
          return;
        }
        const idSet = new Set(unlocked);
        const skipped = ids.length - unlocked.length;
        const pickedNodes = doc.nodes.filter((n) => idSet.has(n.id));
        if (pickedNodes.length === 0) return;
        const pickedEdges = doc.edges.filter((e) => idSet.has(e.from) && idSet.has(e.to));
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.filter((n) => !idSet.has(n.id)),
          edges: doc.edges.filter((e) => !idSet.has(e.from) && !idSet.has(e.to)),
          scenes: cleanScenesForDroppedNodes(doc.scenes, idSet),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          clipboard: {
            nodes: JSON.parse(JSON.stringify(pickedNodes)) as FlowNode[],
            edges: JSON.parse(JSON.stringify(pickedEdges)) as FlowEdge[],
            pasteCount: 0,
          },
        });
        get().notify(
          skipped > 0
            ? `已剪切 ${pickedNodes.length} 个节点（跳过 ${skipped} 个锁定节点）`
            : `已剪切 ${pickedNodes.length} 个节点（切换画布后 Ctrl+V 粘贴）`
        );
      },

      pasteClipboardNodes: (targetX, targetY) => {
        const { clipboard, doc, sceneIdx, panX, panY, zoom, projects, activeProjectId, navPath } = get();
        if (!clipboard || clipboard.nodes.length === 0) return false;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        clipboard.nodes.forEach((n) => {
          const def = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x + (n.w ?? def.w));
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y + (n.h ?? def.h));
        });
        const srcCx = Number.isFinite(minX) ? (minX + maxX) / 2 : 640;
        const srcCy = Number.isFinite(minY) ? (minY + maxY) / 2 : 310;

        const cascade = clipboard.pasteCount * 24;
        const dstCx = targetX !== undefined ? targetX : 640 - panX / zoom + cascade;
        const dstCy = targetY !== undefined ? targetY : 310 - panY / zoom + cascade;
        const dx = Math.round((dstCx - srcCx) / 8) * 8;
        const dy = Math.round((dstCy - srcCy) / 8) * 8;

        const stamp = Date.now();
        const idMap = new Map<string, string>();
        const pastedNodes: FlowNode[] = clipboard.nodes.map((n, i) => {
          const newId = `n_${stamp}_${i}`;
          idMap.set(n.id, newId);
          const cloned = JSON.parse(JSON.stringify(n)) as FlowNode;
          return {
            ...cloned,
            id: newId,
            x: (cloned.x ?? 0) + dx,
            y: (cloned.y ?? 0) + dy,
          };
        });

        const pastedEdges: FlowEdge[] = clipboard.edges
          .map((e, i) => {
            const nf = idMap.get(e.from);
            const nt = idMap.get(e.to);
            if (!nf || !nt) return null;
            const cloned = JSON.parse(JSON.stringify(e)) as FlowEdge;
            return { ...cloned, id: `e_${stamp}_${i}`, from: nf, to: nt };
          })
          .filter((e): e is FlowEdge => e !== null);

        const newIds = pastedNodes.map((n) => n.id);
        const nextScenes = doc.scenes.map((sc, i) => {
          const st = { ...sc.states };
          newIds.forEach((id) => {
            st[id] = i === sceneIdx ? 'focus' : 'context';
          });
          return { ...sc, states: st };
        });

        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...doc.nodes, ...pastedNodes],
          edges: [...doc.edges, ...pastedEdges],
          scenes: nextScenes,
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: newIds[0] ?? null,
          selectedNodeIds: newIds,
          inspectorTab: 'element',
          clipboard: { ...clipboard, pasteCount: clipboard.pasteCount + 1 },
        });
        get().notify(`已粘贴 ${pastedNodes.length} 个节点`);
        return true;
      },

      selectAllNodes: () => {
        const { doc } = get();
        const ids = doc.nodes.map((n) => n.id);
        set({
          selectedNodeIds: ids,
          selectedType: ids.length > 0 ? 'node' : null,
          selectedId: ids[0] ?? null,
        });
        if (ids.length > 0) get().notify(`已全选 ${ids.length} 个节点`);
      },

      hydrateFromIDB: async () => {
        const stored = await loadProjectsFromIDB();
        if (stored && stored.projects.length > 0) {
          const active = stored.projects.find((p) => p.id === stored.activeId) ?? stored.projects[0];
          const scenesOn = active.doc.enableScenes !== false;
          set({
            projects: stored.projects,
            activeProjectId: active.id,
            navPath: [],
            doc: active.doc,
            sceneIdx: 0,
            mode: scenesOn ? 'present' : 'edit',
            isPlaying: scenesOn,
          });
          useFlowStore.temporal.getState().clear();
        } else {
          // Seed IndexedDB with current initial/migrated projects
          void saveProjectsToIDB(get().projects, get().activeProjectId);
        }
      },

      undoDoc: () => {
        const temporalState = useFlowStore.temporal.getState();
        const loc = get().locale;
        if (temporalState.pastStates.length === 0) {
          get().notify(pickText(loc, '没有可撤销的操作', 'Nothing to undo'));
          return;
        }
        temporalState.undo();
        const { projects, activeProjectId, navPath, doc, sceneIdx, selectedType, selectedId, selectedNodeIds } = get();
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, doc);
        const safeSceneIdx = Math.max(0, Math.min(sceneIdx, Math.max(0, doc.scenes.length - 1)));
        const nodeIdSet = new Set(doc.nodes.map((n) => n.id));
        const edgeIdSet = new Set(doc.edges.map((e) => e.id));
        const validNodeIds = selectedNodeIds.filter((id) => nodeIdSet.has(id));
        const validSelected =
          selectedType === 'node'
            ? selectedId && nodeIdSet.has(selectedId)
            : selectedType === 'edge'
              ? selectedId && edgeIdSet.has(selectedId)
              : false;
        set({
          projects: nextProjects,
          sceneIdx: safeSceneIdx,
          selectedNodeIds: validNodeIds,
          selectedType: validSelected ? selectedType : validNodeIds.length > 0 ? 'node' : null,
          selectedId: validSelected ? selectedId : validNodeIds[0] ?? null,
        });
        get().notify(pickText(loc, '已撤销上一步', 'Undid last action'));
      },

      redoDoc: () => {
        const temporalState = useFlowStore.temporal.getState();
        const loc = get().locale;
        if (temporalState.futureStates.length === 0) {
          get().notify(pickText(loc, '没有可重做的操作', 'Nothing to redo'));
          return;
        }
        temporalState.redo();
        const { projects, activeProjectId, navPath, doc, sceneIdx, selectedType, selectedId, selectedNodeIds } = get();
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, doc);
        const safeSceneIdx = Math.max(0, Math.min(sceneIdx, Math.max(0, doc.scenes.length - 1)));
        const nodeIdSet = new Set(doc.nodes.map((n) => n.id));
        const edgeIdSet = new Set(doc.edges.map((e) => e.id));
        const validNodeIds = selectedNodeIds.filter((id) => nodeIdSet.has(id));
        const validSelected =
          selectedType === 'node'
            ? selectedId && nodeIdSet.has(selectedId)
            : selectedType === 'edge'
              ? selectedId && edgeIdSet.has(selectedId)
              : false;
        set({
          projects: nextProjects,
          sceneIdx: safeSceneIdx,
          selectedNodeIds: validNodeIds,
          selectedType: validSelected ? selectedType : validNodeIds.length > 0 ? 'node' : null,
          selectedId: validSelected ? selectedId : validNodeIds[0] ?? null,
        });
        get().notify(pickText(loc, '已重做', 'Redid action'));
      },

      setViewport: (panX, panY, zoom) => set({ panX, panY, zoom: Math.max(0.2, Math.min(3, zoom)) }),
      resetViewport: () => set({ panX: 0, panY: 0, zoom: 1 }),
      setActiveTool: (activeTool) => set({ activeTool, connectMode: false, connectSourceId: null }),

      enterSubCanvas: (nodeId) => {
        const { doc, navPath, projects, activeProjectId } = get();
        const node = doc.nodes.find((n) => n.id === nodeId);
        if (!node) return;
        let subDoc = node.subDoc;
        let nextProjects = projects;
        if (!subDoc) {
          subDoc = createStarterSubDoc(node.title, doc.enableScenes);
          const updatedCur = {
            ...doc,
            nodes: doc.nodes.map((n) => (n.id === nodeId ? { ...n, type: 'subcanvas' as const, subDoc } : n)),
          };
          nextProjects = commitDocUpdate(projects, activeProjectId, navPath, updatedCur);
        }
        const nextPath = [...navPath, { nodeId, title: node.title }];
        set({
          projects: nextProjects,
          navPath: nextPath,
          doc: subDoc,
          sceneIdx: 0,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
        });
        useFlowStore.temporal.getState().clear();
        get().notify(`已进入子画布：${node.title}（按 Alt+← 或顶部面包屑返回）`);
      },

      exitSubCanvas: (toDepth) => {
        const { navPath, projects, activeProjectId } = get();
        if (navPath.length === 0) return;
        const targetDepth = typeof toDepth === 'number' ? Math.max(0, Math.min(navPath.length - 1, toDepth)) : navPath.length - 1;
        const nextPath = navPath.slice(0, targetDepth);
        const root = projects.find((p) => p.id === activeProjectId)?.doc;
        if (!root) return;
        const targetDoc = getNestedDoc(root, nextPath);
        set({
          navPath: nextPath,
          doc: targetDoc,
          sceneIdx: 0,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
        });
        useFlowStore.temporal.getState().clear();
        get().notify(nextPath.length === 0 ? `已返回主画布：${targetDoc.title}` : `已返回：${targetDoc.title}`);
      },

      navigateToNode: (path, nodeId) => {
        const { projects, activeProjectId, zoom } = get();
        const root = projects.find((p) => p.id === activeProjectId)?.doc;
        if (!root) return;
        const targetDoc = getNestedDoc(root, path);
        const node = targetDoc.nodes.find((n) => n.id === nodeId);
        if (!node) return;
        const def = getDefaultNodeSize(node);
        const cx = (node.x ?? 0) + (node.w ?? def.w) / 2;
        const cy = (node.y ?? 0) + (node.h ?? def.h) / 2;
        const targetZoom = Math.max(1, Math.min(1.5, zoom));
        const nextPanX = (STAGE_W / 2 - cx) * targetZoom;
        const nextPanY = (STAGE_H / 2 - cy) * targetZoom;
        set({
          navPath: path,
          doc: targetDoc,
          sceneIdx: 0,
          mode: 'edit',
          isPlaying: false,
          selectedType: 'node',
          selectedId: nodeId,
          selectedNodeIds: [nodeId],
          inspectorTab: 'element',
          panX: nextPanX,
          panY: nextPanY,
          zoom: targetZoom,
        });
        useFlowStore.temporal.getState().clear();
        get().notify(`已定位至：${node.title}`);
      },

      packSelectedIntoSubCanvas: (boxTitle) => {
        const { doc, selectedNodeIds, sceneIdx, projects, activeProjectId, navPath } = get();
        if (selectedNodeIds.length === 0) return;
        const selSet = new Set(selectedNodeIds);
        const pickedNodes = doc.nodes.filter((n) => selSet.has(n.id));
        if (pickedNodes.length === 0) return;

        // Compute bounding box center of selected nodes
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        pickedNodes.forEach((n) => {
          const def = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0, w = n.w ?? def.w, h = n.h ?? def.h;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x + w);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y + h);
        });
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;

        // Normalize inner nodes centered on 1280x620 stage inside subDoc
        const innerOffsetX = Math.round((640 - centerX) / 8) * 8;
        const innerOffsetY = Math.round((290 - centerY) / 8) * 8;
        const innerNodes = pickedNodes.map((n) => ({
          ...JSON.parse(JSON.stringify(n)),
          x: (n.x ?? 0) + innerOffsetX,
          y: (n.y ?? 0) + innerOffsetY,
        }));

        const internalEdges = doc.edges.filter((e) => selSet.has(e.from) && selSet.has(e.to));
        const subId = `sub_${Date.now()}`;
        const label = boxTitle?.trim() || `${pickedNodes[0].title} 模块盒`;

        const innerStates: Record<string, NodeVisibility> = {};
        innerNodes.forEach((n) => { innerStates[n.id] = 'context'; });

        const subDoc: FlowPicDocument = {
          version: '1.0',
          title: label,
          subtitle: `封装自 ${pickedNodes.length} 个节点的子画布`,
          logo: 'box',
          autoPlayMs: 3600,
          enableScenes: doc.enableScenes,
          nodes: innerNodes,
          edges: JSON.parse(JSON.stringify(internalEdges)),
          scenes: [
            {
              id: 'overview',
              icon: 'grid',
              label: '全景 Overview',
              captionZh: `${label} 内部包含 ${innerNodes.length} 个节点与 ${internalEdges.length} 条连线。`,
              captionEn: `${label} encapsulates ${innerNodes.length} nodes and ${internalEdges.length} edges.`,
              states: innerStates,
              camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
            },
          ],
        };

        const boxW = 276, boxH = 74;
        const subNode: FlowNode = {
          id: subId,
          type: 'subcanvas',
          title: label,
          subtitle: `${innerNodes.length} 节点 · 双击进入子画布`,
          icon: 'box',
          accent: 'neutral',
          borderStyle: 'double',
          status: 'none',
          badge: `${innerNodes.length} 项`,
          x: Math.round((centerX - boxW / 2) / 8) * 8,
          y: Math.round((centerY - boxH / 2) / 8) * 8,
          w: boxW,
          h: boxH,
          subDoc,
        };

        // Rewire external edges to point to/from the new subcanvas node (deduplicated)
        const rewiredEdges: FlowEdge[] = [];
        const seenPairs = new Set<string>();
        doc.edges.forEach((e) => {
          const fromIn = selSet.has(e.from);
          const toIn = selSet.has(e.to);
          if (fromIn && toIn) return; // moved inside subDoc
          const nf = fromIn ? subId : e.from;
          const nt = toIn ? subId : e.to;
          const pairKey = `${nf}->${nt}:${e.label ?? ''}`;
          if (seenPairs.has(pairKey)) return;
          seenPairs.add(pairKey);
          rewiredEdges.push({ ...e, from: nf, to: nt });
        });

        const remainingNodes = doc.nodes.filter((n) => !selSet.has(n.id));
        const nextScenes = cleanScenesForDroppedNodes(doc.scenes, selSet).map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [subId]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));

        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...remainingNodes, subNode],
          edges: rewiredEdges,
          scenes: nextScenes,
        };

        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: subId,
          selectedNodeIds: [subId],
          inspectorTab: 'element',
        });
        get().notify(`已封装为子画布「${label}」，双击即可钻取进入`);
      },

      unpackSubCanvas: (nodeId) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const subNode = doc.nodes.find((n) => n.id === nodeId && n.subDoc);
        if (!subNode || !subNode.subDoc) return;
        const inner = subNode.subDoc;
        const sx = subNode.x ?? 500;
        const sy = subNode.y ?? 250;

        // Place unpacked nodes centered around the subNode position
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        inner.nodes.forEach((n) => {
          const def = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x + (n.w ?? def.w));
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y + (n.h ?? def.h));
        });
        const icx = Number.isFinite(minX) ? (minX + maxX) / 2 : 640;
        const icy = Number.isFinite(minY) ? (minY + maxY) / 2 : 300;
        const dx = Math.round((sx + (subNode.w ?? 276) / 2 - icx) / 8) * 8;
        const dy = Math.round((sy + (subNode.h ?? 74) / 2 - icy) / 8) * 8;

        const existingNodeIds = new Set(doc.nodes.filter((n) => n.id !== nodeId).map((n) => n.id));
        const existingEdgeIds = new Set(doc.edges.filter((e) => e.from !== nodeId && e.to !== nodeId).map((e) => e.id));
        const idMap = new Map<string, string>();
        const unpackedNodes: FlowNode[] = inner.nodes.map((n) => {
          const copy = JSON.parse(JSON.stringify(n)) as FlowNode;
          let nextNodeId = copy.id;
          while (existingNodeIds.has(nextNodeId)) {
            nextNodeId = nextId('node');
          }
          existingNodeIds.add(nextNodeId);
          idMap.set(n.id, nextNodeId);
          return {
            ...copy,
            id: nextNodeId,
            x: (n.x ?? 0) + dx,
            y: (n.y ?? 0) + dy,
          };
        });
        // Remap parentId if inner nodes referenced an inner group whose ID was deduplicated
        unpackedNodes.forEach((n) => {
          if (n.parentId && idMap.has(n.parentId)) {
            n.parentId = idMap.get(n.parentId);
          }
        });
        const unpackedEdges: FlowEdge[] = inner.edges.map((e) => {
          const copy = JSON.parse(JSON.stringify(e)) as FlowEdge;
          let nextEdgeId = copy.id;
          while (existingEdgeIds.has(nextEdgeId)) {
            nextEdgeId = nextId('edge');
          }
          existingEdgeIds.add(nextEdgeId);
          return {
            ...copy,
            id: nextEdgeId,
            from: idMap.get(e.from) ?? e.from,
            to: idMap.get(e.to) ?? e.to,
          };
        });
        const unpackedIds = unpackedNodes.map((n) => n.id);

        const nextScenes = cleanScenesForDroppedNodes(doc.scenes, new Set([nodeId])).map((sc, idx) => {
          const origVis = doc.scenes[idx]?.states?.[nodeId] ?? 'context';
          const st = { ...sc.states };
          unpackedIds.forEach((id) => { st[id] = origVis; });
          return { ...sc, states: st };
        });

        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: [...doc.nodes.filter((n) => n.id !== nodeId), ...unpackedNodes],
          edges: [...doc.edges.filter((e) => e.from !== nodeId && e.to !== nodeId), ...unpackedEdges],
          scenes: nextScenes,
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: unpackedIds[0] ?? null,
          selectedNodeIds: unpackedIds,
        });
        get().notify(`已拆包释放 ${unpackedNodes.length} 个节点到当前画布`);
      },

      openHome: () =>
        set({
          view: 'home',
          isPlaying: false,
          spotlightBrush: false,
          connectMode: false,
          connectSourceId: null,
        }),

      openProject: (projectId) => {
        const target = get().projects.find((p) => p.id === projectId);
        if (!target) return;
        const scenesOn = target.doc.enableScenes !== false;
        persistProjects(get().projects, projectId);
        set({
          view: 'studio',
          activeProjectId: projectId,
          navPath: [],
          doc: target.doc,
          sceneIdx: 0,
          mode: scenesOn ? 'present' : 'edit',
          isPlaying: scenesOn,
          spotlightBrush: false,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
        });
        useFlowStore.temporal.getState().clear();
      },

      renameProject: (projectId, title) => {
        const clean = title.trim();
        if (!clean) return;
        const next = get().projects.map((p) =>
          p.id === projectId ? { ...p, updatedAt: Date.now(), doc: { ...p.doc, title: clean } } : p
        );
        persistProjects(next, get().activeProjectId);
        const isCurrent = get().activeProjectId === projectId && get().navPath.length === 0;
        set({
          projects: next,
          doc: isCurrent ? { ...get().doc, title: clean } : get().doc,
        });
        get().notify(`已重命名为：${clean}`);
      },

      createProject: (presetKey, customDoc) => {
        const rawDoc = customDoc ? applyAutoLayout(customDoc, false) : createPresetByKey(presetKey);
        const scenesOn = rawDoc.enableScenes !== false;
        const entry: ProjectEntry = { id: `proj_${Date.now()}`, updatedAt: Date.now(), doc: rawDoc };
        const projects = [entry, ...get().projects];
        persistProjects(projects, entry.id);
        set({
          view: 'studio',
          projects,
          activeProjectId: entry.id,
          navPath: [],
          doc: rawDoc,
          sceneIdx: 0,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
          mode: scenesOn ? 'present' : 'edit',
          isPlaying: scenesOn,
          spotlightBrush: false,
        });
        useFlowStore.temporal.getState().clear();
        get().notify(`已新建画布：${rawDoc.title}`);
      },

      importWorkspaceProjects: (docs) => {
        if (!docs.length) return;
        const now = Date.now();
        const incoming: ProjectEntry[] = docs.map((d, idx) => ({
          id: `proj_${now}_${idx}`,
          updatedAt: now - idx * 1000,
          doc: applyAutoLayout(d, false),
        }));
        const nextProjects = [...incoming, ...get().projects];
        persistProjects(nextProjects, get().activeProjectId);
        set({ projects: nextProjects });
        get().notify(`已从备份恢复 ${incoming.length} 个画布项目`);
      },

      switchProject: (projectId) => {
        get().openProject(projectId);
        const target = get().projects.find((p) => p.id === projectId);
        if (target) get().notify(`已切换到：${target.doc.title}`);
      },

      toggleScenesEnabled: (enabled) => {
        const { doc, projects, activeProjectId, navPath, inspectorTab } = get();
        const curEnabled = doc.enableScenes !== false;
        const nextEnabled = typeof enabled === 'boolean' ? enabled : !curEnabled;
        const scenes =
          doc.scenes.length > 0
            ? doc.scenes
            : [
                {
                  id: 'overview',
                  icon: 'grid',
                  label: '全景 Overview',
                  captionZh: `${doc.title} 架构全景。`,
                  states: {},
                  camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
                },
              ];
        const nextDoc: FlowPicDocument = { ...doc, enableScenes: nextEnabled, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          sceneIdx: 0,
          mode: nextEnabled ? get().mode : 'edit',
          isPlaying: nextEnabled ? get().isPlaying : false,
          spotlightBrush: nextEnabled ? get().spotlightBrush : false,
          inspectorTab: !nextEnabled && inspectorTab === 'scene' ? 'element' : inspectorTab,
        });
        get().notify(nextEnabled ? '已开启分镜演示模式' : '已切换为纯画图模式（分镜数据已保留）');
      },

      toggleSpotlightBrush: () => {
        const { doc, spotlightBrush } = get();
        if (doc.enableScenes === false) {
          get().notify('请先开启分镜模式再使用聚光笔刷');
          return;
        }
        const next = !spotlightBrush;
        set({
          spotlightBrush: next,
          mode: 'edit',
          activeTool: 'select',
          connectMode: false,
          connectSourceId: null,
          inspectorTab: next ? 'scene' : get().inspectorTab,
        });
        get().notify(next ? '已开启聚光笔刷：单击画布节点即可快速切换主角/弱化/隐藏' : '已退出聚光笔刷');
      },

      setSceneBackdrop: (backdrop) => {
        const { doc, sceneIdx } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const nextStates: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => {
          const prev = cur.states?.[n.id];
          nextStates[n.id] = prev === 'focus' ? 'focus' : backdrop;
        });
        get().updateCurrentScene({ backdrop, states: nextStates });
        get().notify(
          backdrop === 'dim'
            ? '背景策略：非主角自动弱化'
            : backdrop === 'hidden'
              ? '背景策略：非主角自动隐藏'
              : '背景策略：非主角保持常规'
        );
      },

      spotlightSelectedNodes: (backdrop) => {
        const { doc, sceneIdx, selectedNodeIds, selectedType, selectedId } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const ids =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        if (ids.length === 0) {
          get().notify('请先选中 1 个或多个节点');
          return;
        }
        const idSet = new Set(ids);
        const bg: SceneBackdrop = backdrop ?? cur.backdrop ?? 'dim';
        const nextStates: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => {
          nextStates[n.id] = idSet.has(n.id) ? 'focus' : bg;
        });
        get().updateCurrentScene({
          backdrop: bg,
          states: nextStates,
          camera: { scale: cur.camera?.scale ?? 1, tx: cur.camera?.tx ?? 0, ty: cur.camera?.ty ?? 0, autoFit: true },
        });
        get().notify(`已将 ${ids.length} 个节点设为本镜主角`);
      },

      spotlightWithNeighbors: (nodeId, backdrop) => {
        const { doc, sceneIdx } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const focusSet = new Set<string>([nodeId]);
        doc.edges.forEach((e) => {
          if (e.from === nodeId) focusSet.add(e.to);
          if (e.to === nodeId) focusSet.add(e.from);
        });
        const bg: SceneBackdrop = backdrop ?? cur.backdrop ?? 'dim';
        const nextStates: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => {
          nextStates[n.id] = focusSet.has(n.id) ? 'focus' : bg;
        });
        get().updateCurrentScene({
          backdrop: bg,
          states: nextStates,
          camera: { scale: cur.camera?.scale ?? 1, tx: cur.camera?.tx ?? 0, ty: cur.camera?.ty ?? 0, autoFit: true },
        });
        get().notify(`已点亮核心节点及 ${focusSet.size - 1} 个上下游关联节点`);
      },

      setSpotlightBrushTarget: (target) => set({ spotlightBrushTarget: target }),

      cycleNodeSpotlight: (nodeId) => {
        const { doc, sceneIdx, spotlightBrushTarget } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        if (spotlightBrushTarget !== 'toggle') {
          get().setSceneNodeState(nodeId, spotlightBrushTarget);
          return;
        }
        const curVis: NodeVisibility = cur.states?.[nodeId] ?? 'context';
        const bg: NodeVisibility = cur.backdrop ?? 'dim';
        const nextVis: NodeVisibility = curVis === 'focus' ? bg : 'focus';
        get().setSceneNodeState(nodeId, nextVis);
      },

      autoGenerateScenes: () => {
        const { doc, projects, activeProjectId, navPath } = get();
        const nonGroups = doc.nodes.filter((n) => n.type !== 'group');
        if (nonGroups.length === 0) {
          get().notify('画布中还没有可编排的节点');
          return;
        }
        const groups = doc.nodes.filter((n) => n.type === 'group');
        const allContext: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => { allContext[n.id] = 'context'; });

        const generated: FlowScene[] = [
          {
            id: nextId('scene'),
            label: '1. 全景总览',
            captionZh: `${doc.title} 整体架构与节点关系一览。`,
            backdrop: 'dim',
            states: allContext,
            camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
          },
        ];

        const makeFocusScene = (idx: number, title: string, focusIds: Set<string>, caption: string): FlowScene => {
          const st: Record<string, NodeVisibility> = {};
          doc.nodes.forEach((n) => {
            st[n.id] = focusIds.has(n.id) ? 'focus' : 'dim';
          });
          return {
            id: nextId('scene'),
            label: `${idx}. ${title}`,
            captionZh: caption,
            backdrop: 'dim',
            states: st,
            camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
          };
        };

        if (groups.length >= 2) {
          groups.slice(0, 5).forEach((g, idx) => {
            const gd = getDefaultNodeSize(g);
            const gx = g.x ?? 0, gy = g.y ?? 0, gw = g.w ?? gd.w, gh = g.h ?? gd.h;
            const focusSet = new Set<string>([g.id]);
            nonGroups.forEach((n) => {
              const nd = getDefaultNodeSize(n);
              const cx = (n.x ?? 0) + (n.w ?? nd.w) / 2;
              const cy = (n.y ?? 0) + (n.h ?? nd.h) / 2;
              if (cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh) focusSet.add(n.id);
            });
            generated.push(
              makeFocusScene(idx + 2, g.title.slice(0, 12), focusSet, `聚焦「${g.title}」区域内的 ${Math.max(1, focusSet.size - 1)} 个核心组件。`)
            );
          });
        } else {
          // Cluster non-group nodes into 3~4 clean progression bands by Y (or X if horizontal)
          const xs = nonGroups.map((n) => n.x ?? 0);
          const ys = nonGroups.map((n) => n.y ?? 0);
          const spanX = Math.max(...xs) - Math.min(...xs);
          const spanY = Math.max(...ys) - Math.min(...ys);
          const horizontal = spanX > spanY * 1.35;
          const sorted = [...nonGroups].sort((a, b) => (horizontal ? (a.x ?? 0) - (b.x ?? 0) : (a.y ?? 0) - (b.y ?? 0)));
          const bandCount = Math.min(4, Math.max(2, Math.ceil(sorted.length / 3)));
          const perBand = Math.ceil(sorted.length / bandCount);
          for (let i = 0; i < bandCount; i++) {
            const chunk = sorted.slice(i * perBand, (i + 1) * perBand);
            if (chunk.length === 0) continue;
            const focusSet = new Set<string>(chunk.map((n) => n.id));
            const head = chunk[0].title.slice(0, 10);
            generated.push(
              makeFocusScene(
                i + 2,
                chunk.length === 1 ? head : `${head} 等 ${chunk.length} 项`,
                focusSet,
                `聚焦第 ${i + 1} 阶段：${chunk.map((c) => c.title).join('、')}。`
              )
            );
          }
        }

        const nextDoc: FlowPicDocument = { ...doc, enableScenes: true, scenes: generated };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({ projects: nextProjects, doc: nextDoc, sceneIdx: 0 });
        get().notify(`已智能生成 ${generated.length} 个导演分镜`);
      },

      fitGroupToChildren: (groupId) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const group = doc.nodes.find((n) => n.id === groupId && n.type === 'group');
        if (!group) return;
        const gd = getDefaultNodeSize(group);
        const gx = group.x ?? 0, gy = group.y ?? 0, gw = group.w ?? gd.w, gh = group.h ?? gd.h;
        const children = doc.nodes.filter((n) => {
          if (n.id === groupId || n.type === 'group') return false;
          const nd = getDefaultNodeSize(n);
          const cx = (n.x ?? 0) + (n.w ?? nd.w) / 2;
          const cy = (n.y ?? 0) + (n.h ?? nd.h) / 2;
          return cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh;
        });
        if (children.length === 0) {
          get().notify('该分组框内暂无可包裹的节点');
          return;
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        children.forEach((n) => {
          const nd = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0, w = n.w ?? nd.w, h = n.h ?? nd.h;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + w);
          maxY = Math.max(maxY, y + h);
        });
        const padX = 28;
        const padTop = 36;
        const padBottom = 24;
        const nx = Math.round((minX - padX) / 8) * 8;
        const ny = Math.round((minY - padTop) / 8) * 8;
        const nw = Math.max(200, Math.round((maxX - minX + padX * 2) / 8) * 8);
        const nh = Math.max(120, Math.round((maxY - minY + padTop + padBottom) / 8) * 8);
        const nextDoc: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.map((n) => (n.id === groupId ? { ...n, x: nx, y: ny, w: nw, h: nh } : n)),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({ projects: nextProjects, doc: nextDoc });
        get().notify(`已按内部 ${children.length} 个节点自动贴合分组框`);
      },

      wrapSelectedInGroup: (title) => {
        const { doc, sceneIdx, selectedNodeIds, selectedType, selectedId, projects, activeProjectId, navPath } = get();
        const rawIds =
          selectedNodeIds.length > 0
            ? selectedNodeIds
            : selectedType === 'node' && selectedId
              ? [selectedId]
              : [];
        const idSet = new Set(rawIds);
        const targets = doc.nodes.filter((n) => idSet.has(n.id) && n.type !== 'group');
        if (targets.length === 0) {
          get().notify('请先选中 1 个或多个非分组节点');
          return;
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        targets.forEach((n) => {
          const d = getDefaultNodeSize(n);
          const x = n.x ?? 0, y = n.y ?? 0, w = n.w ?? d.w, h = n.h ?? d.h;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + w);
          maxY = Math.max(maxY, y + h);
        });
        const padX = 32;
        const padTop = 42;
        const padBottom = 26;
        const groupId = nextId('group');
        const targetSet = new Set(targets.map((t) => t.id));
        const newGroup: FlowNode = {
          id: groupId,
          type: 'group',
          title: title?.trim() || `功能域 (${targets.length})`,
          icon: 'layers',
          accent: 'neutral',
          borderStyle: 'dashed',
          x: Math.round((minX - padX) / 8) * 8,
          y: Math.round((minY - padTop) / 8) * 8,
          w: Math.max(220, Math.round((maxX - minX + padX * 2) / 8) * 8),
          h: Math.max(130, Math.round((maxY - minY + padTop + padBottom) / 8) * 8),
        };
        const updatedNodes = [
          newGroup,
          ...doc.nodes.map((n) => (targetSet.has(n.id) ? { ...n, parentId: groupId } : n)),
        ];
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [groupId]: i === sceneIdx ? ('context' as const) : ('context' as const) },
        }));
        const nextDoc: FlowPicDocument = { ...doc, nodes: updatedNodes, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, nextDoc);
        set({
          projects: nextProjects,
          doc: nextDoc,
          selectedType: 'node',
          selectedId: groupId,
          selectedNodeIds: [groupId],
          inspectorTab: 'element',
        });
        get().notify(`已将 ${targets.length} 个节点套入区域分组框`);
      },

      duplicateProject: (projectId) => {
        const orig = get().projects.find((p) => p.id === projectId);
        if (!orig) return;
        const copyDoc: FlowPicDocument = JSON.parse(JSON.stringify(orig.doc));
        copyDoc.title = `${copyDoc.title} 副本`;
        const scenesOn = copyDoc.enableScenes !== false;
        const entry: ProjectEntry = { id: nextId('proj'), updatedAt: Date.now(), doc: copyDoc };
        const projects = [entry, ...get().projects];
        persistProjects(projects, entry.id);
        set({
          projects,
          activeProjectId: entry.id,
          navPath: [],
          doc: copyDoc,
          sceneIdx: 0,
          mode: scenesOn ? get().mode : 'edit',
          isPlaying: scenesOn ? get().isPlaying : false,
          spotlightBrush: false,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
        });
        useFlowStore.temporal.getState().clear();
        get().notify(`已复制画布：${copyDoc.title}`);
      },

      deleteProject: (projectId) => {
        const { projects, activeProjectId } = get();
        if (projects.length <= 1) {
          get().notify('至少保留一个画布项目');
          return;
        }
        const remaining = projects.filter((p) => p.id !== projectId);
        const nextActive = projectId === activeProjectId ? remaining[0] : remaining.find((p) => p.id === activeProjectId) ?? remaining[0];
        const scenesOn = nextActive.doc.enableScenes !== false;
        persistProjects(remaining, nextActive.id);
        set({
          projects: remaining,
          activeProjectId: nextActive.id,
          navPath: [],
          doc: nextActive.doc,
          sceneIdx: 0,
          mode: scenesOn ? get().mode : 'edit',
          isPlaying: scenesOn ? get().isPlaying : false,
          spotlightBrush: false,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          panX: 0,
          panY: 0,
          zoom: 1,
        });
        useFlowStore.temporal.getState().clear();
        get().notify('已删除画布项目');
      },

      setDoc: (next, resetScene = true) => {
        const laid = applyAutoLayout(next, false);
        const projects = commitDocUpdate(get().projects, get().activeProjectId, get().navPath, laid);
        set({
          projects,
          doc: laid,
          sceneIdx: resetScene ? 0 : Math.min(get().sceneIdx, laid.scenes.length - 1),
          selectedId: null,
          selectedType: null,
          selectedNodeIds: [],
        });
      },

      updateDocMeta: (patch) => {
        const next = { ...get().doc, ...patch };
        const projects = commitDocUpdate(get().projects, get().activeProjectId, get().navPath, next);
        set({ projects, doc: next });
      },

      addNode: (type) => {
        const { panX, panY, zoom } = get();
        // Place new node near the center of the current infinite viewport
        const cx = Math.round((640 - panX / zoom) / 8) * 8;
        const cy = Math.round((280 - panY / zoom) / 8) * 8;
        get().addNodeAt(type, cx, cy);
      },

      addNodeAt: (type, cx, cy) => {
        const id = nextId('node');
        const snap = (v: number) => Math.round(v / 8) * 8;
        let node: FlowNode;

        if (type === 'group') {
          const w = 640, h = 280;
          node = { id, type: 'group', title: '安全区域 Zone', icon: 'lock', accent: 'neutral', borderStyle: 'dashed', status: 'none', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'grid-group') {
          const w = 640, h = 120;
          node = {
            id, type: 'grid-group', title: '工具集合 Tools', icon: 'terminal', accent: 'neutral', borderStyle: 'solid', status: 'none',
            x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, cols: 3,
            items: [
              { title: 'Module A', sub: '模块 A', icon: 'codex' },
              { title: 'Module B', sub: '模块 B', icon: 'claude' },
              { title: 'Module C', sub: '模块 C', icon: 'gemini' },
            ],
          };
        } else if (type === 'decision') {
          const w = 232, h = 64;
          node = { id, type: 'decision', title: '条件判断?', subtitle: '分支路由 · Branch', icon: 'git-branch', accent: 'neutral', borderStyle: 'solid', status: 'none', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'database') {
          const w = 260, h = 66;
          node = { id, type: 'database', title: 'PostgreSQL', subtitle: '持久化存储 · Storage', icon: 'database', accent: 'neutral', borderStyle: 'solid', status: 'none', badge: 'Storage', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'pill') {
          const w = 188, h = 42;
          node = { id, type: 'pill', title: 'Trigger · Event', icon: 'zap', accent: 'neutral', borderStyle: 'solid', status: 'none', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'note') {
          const w = 256, h = 84;
          node = { id, type: 'note', title: '架构批注', subtitle: '记录关键设计权衡、SLA 指标或注意事项。', icon: 'file-text', accent: 'neutral', borderStyle: 'dashed', status: 'none', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'text') {
          const w = 220, h = 40;
          node = { id, type: 'text', title: '双击编辑文字标题', fontSize: 18, icon: 'layers', accent: 'neutral', borderStyle: 'solid', status: 'none', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'image') {
          const w = 280, h = 180;
          node = { id, type: 'image', title: '图片节点', subtitle: '右侧上传或直接 Ctrl+V 粘贴截图', icon: 'layers', accent: 'neutral', borderStyle: 'solid', status: 'none', imageFit: 'cover', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        } else if (type === 'subcanvas') {
          const w = 276, h = 74;
          const title = '新子画布模块';
          node = { id, type: 'subcanvas', title, subtitle: '1 节点 · 双击进入子画布', icon: 'box', accent: 'neutral', borderStyle: 'double', status: 'none', badge: '1 项', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, subDoc: createStarterSubDoc(title, get().doc.enableScenes) };
        } else {
          const w = 272, h = 64;
          node = { id, type: 'card', title: '新节点 Node', subtitle: '双击可直接改字', icon: 'server', accent: 'neutral', borderStyle: 'solid', status: 'none', badge: 'Service', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        }

        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [id]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));
        const next = { ...doc, nodes: [...doc.nodes, node], scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedType: 'node', selectedId: id, selectedNodeIds: [id], inspectorTab: 'element' });
        get().notify('已添加节点');
      },

      addImageNode: (imageUrl, title = '图片节点', cx, cy) => {
        const { panX, panY, zoom, doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const id = nextId('img');
        const w = 300, h = 190;
        const x = Math.round(((cx ?? (640 - panX / zoom)) - w / 2) / 8) * 8;
        const y = Math.round(((cy ?? (280 - panY / zoom)) - h / 2) / 8) * 8;
        const node: FlowNode = {
          id,
          type: 'image',
          title,
          icon: 'layers',
          accent: 'neutral',
          borderStyle: 'solid',
          status: 'none',
          imageUrl,
          imageFit: 'cover',
          x,
          y,
          w,
          h,
        };
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [id]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));
        const next = { ...doc, nodes: [...doc.nodes, node], scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedType: 'node', selectedId: id, selectedNodeIds: [id], inspectorTab: 'element' });
        get().notify('已插入图片节点');
      },

      duplicateNode: (id) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const orig = doc.nodes.find((n) => n.id === id);
        if (!orig) return;
        const newId = nextId('node');
        const copy: FlowNode = {
          ...JSON.parse(JSON.stringify(orig)),
          id: newId,
          locked: false,
          title: `${orig.title} 副本`,
          x: (orig.x ?? 400) + 32,
          y: (orig.y ?? 200) + 32,
        };
        const scenes = doc.scenes.map((sc) => ({
          ...sc,
          states: { ...sc.states, [newId]: sc.states?.[id] ?? 'context' },
        }));
        const next = { ...doc, nodes: [...doc.nodes, copy], scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedType: 'node', selectedId: newId, selectedNodeIds: [newId], inspectorTab: 'element' });
        get().notify('已复制节点');
      },

      reorderNode: (id, position) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const target = doc.nodes.find((n) => n.id === id);
        if (!target) return;
        const rest = doc.nodes.filter((n) => n.id !== id);
        const nodes = position === 'front' ? [...rest, target] : [target, ...rest];
        const next = { ...doc, nodes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify(position === 'front' ? '已置于顶层' : '已置于底层');
      },

      updateSelectedNodes: (patch) => {
        const { doc, selectedNodeIds, projects, activeProjectId, navPath } = get();
        if (selectedNodeIds.length === 0) return;
        const idSet = new Set(selectedNodeIds);
        const next: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.map((n) => (idSet.has(n.id) ? { ...n, ...patch } : n)),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
      },

      matchSelectedNodesSize: (axis) => {
        const { doc, sceneIdx, selectedNodeIds, projects, activeProjectId, navPath } = get();
        if (selectedNodeIds.length < 2) return;
        const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
        const scenesEnabled = doc.enableScenes !== false;
        const primary = doc.nodes.find((n) => n.id === selectedNodeIds[0]);
        if (!primary) return;
        const refEff = resolveEffectiveNode(primary, scene, scenesEnabled);
        const targetW = refEff.w;
        const targetH = refEff.h;
        const idSet = new Set(selectedNodeIds);
        const next: FlowPicDocument = {
          ...doc,
          nodes: doc.nodes.map((n) => {
            if (!idSet.has(n.id) || n.locked) return n;
            return {
              ...n,
              ...(axis === 'w' || axis === 'both' ? { w: targetW } : {}),
              ...(axis === 'h' || axis === 'both' ? { h: targetH } : {}),
            };
          }),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify(axis === 'w' ? `已统一宽度为 ${targetW}px` : axis === 'h' ? `已统一高度为 ${targetH}px` : `已统一尺寸为 ${targetW}×${targetH}`);
      },

      optimizeEdgePorts: () => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        if (doc.edges.length === 0) {
          get().notify('当前画布暂无连线');
          return;
        }
        const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
        const scenesEnabled = doc.enableScenes !== false;
        const effMap = new Map(doc.nodes.map((n) => [n.id, resolveEffectiveNode(n, scene, scenesEnabled)]));
        const nextEdges = doc.edges.map((e) => {
          const a = effMap.get(e.from);
          const b = effMap.get(e.to);
          if (!a || !b) return e;
          const dx = b.x + b.w / 2 - (a.x + a.w / 2);
          const dy = b.y + b.h / 2 - (a.y + a.h / 2);
          let fromPort: PortSide;
          let toPort: PortSide;
          if (Math.abs(dy) >= Math.abs(dx)) {
            fromPort = dy >= 0 ? 'bottom' : 'top';
            toPort = dy >= 0 ? 'top' : 'bottom';
          } else {
            fromPort = dx >= 0 ? 'right' : 'left';
            toPort = dx >= 0 ? 'left' : 'right';
          }
          return {
            ...e,
            fromPort,
            toPort,
            fromOffset: undefined,
            toOffset: undefined,
            labelX: undefined,
            labelY: undefined,
          };
        });
        const next: FlowPicDocument = { ...doc, edges: nextEdges };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify(`已按最短几何路径重绑 ${nextEdges.length} 条连线端口`);
      },

      applyEdgeStyleToAll: (edgeId) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const src = doc.edges.find((e) => e.id === edgeId);
        if (!src || doc.edges.length <= 1) return;
        const stylePatch: Partial<FlowEdge> = {
          curve: src.curve,
          strokeStyle: src.strokeStyle,
          dashed: src.dashed,
          markerStart: src.markerStart,
          markerEnd: src.markerEnd,
          color: src.color,
          strokeWidth: src.strokeWidth,
          pulse: src.pulse,
        };
        const next: FlowPicDocument = {
          ...doc,
          edges: doc.edges.map((e) => ({ ...e, ...stylePatch })),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify(`已将当前连线样式同步至全部 ${next.edges.length} 条连线`);
      },

      cleanupDanglingEdges: () => {
        const { doc, projects, activeProjectId, navPath } = get();
        const nodeIds = new Set(doc.nodes.map((n) => n.id));
        const validEdges = doc.edges.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));
        const removed = doc.edges.length - validEdges.length;
        if (removed === 0) {
          get().notify(`画布拓扑健康：${doc.nodes.length} 节点 · ${doc.edges.length} 连线，无悬空连线`);
          return;
        }
        const next: FlowPicDocument = { ...doc, edges: validEdges };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify(`已清理 ${removed} 条悬空失效连线`);
      },

      selectConnectedNodes: (nodeId, dir = 'both') => {
        const { doc } = get();
        const visited = new Set<string>([nodeId]);
        const queue: string[] = [nodeId];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          for (const e of doc.edges) {
            if ((dir === 'downstream' || dir === 'both') && e.from === cur && !visited.has(e.to)) {
              visited.add(e.to);
              queue.push(e.to);
            }
            if ((dir === 'upstream' || dir === 'both') && e.to === cur && !visited.has(e.from)) {
              visited.add(e.from);
              queue.push(e.from);
            }
          }
        }
        const ids = Array.from(visited);
        set({
          selectedType: 'node',
          selectedId: nodeId,
          selectedNodeIds: ids,
          inspectorTab: 'element',
        });
        const dirLabel = dir === 'upstream' ? '上游' : dir === 'downstream' ? '下游' : '上下游关联';
        get().notify(`已选中 ${ids.length} 个${dirLabel}链路节点`);
      },

      updateNode: (id, patch) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const next = { ...doc, nodes: doc.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
      },

      moveOrResizeNode: (id, rect) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const scene = doc.scenes[sceneIdx];
        if (scene?.overrides?.[id]) {
          const nextScenes = doc.scenes.map((sc, i) =>
            i === sceneIdx ? { ...sc, overrides: { ...sc.overrides, [id]: { ...sc.overrides?.[id], ...rect } } } : sc
          );
          const next = { ...doc, scenes: nextScenes };
          const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
          set({ projects: nextProjects, doc: next });
        } else {
          get().updateNode(id, rect);
        }
      },

      moveNodesBatch: (moves) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const scene = doc.scenes[sceneIdx];
        const nextNodes = doc.nodes.map((n) => {
          const mv = moves[n.id];
          if (!mv || scene?.overrides?.[n.id]) return n;
          return { ...n, x: mv.x, y: mv.y };
        });
        const nextScenes = doc.scenes.map((sc, i) => {
          if (i !== sceneIdx || !sc.overrides) return sc;
          const nextOv = { ...sc.overrides };
          Object.entries(moves).forEach(([id, mv]) => {
            if (nextOv[id]) nextOv[id] = { ...nextOv[id], x: mv.x, y: mv.y };
          });
          return { ...sc, overrides: nextOv };
        });
        const next = { ...doc, nodes: nextNodes, scenes: nextScenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
      },

      alignSelectedNodes: (alignMode) => {
        const { doc, selectedNodeIds } = get();
        const nodes = doc.nodes.filter((n) => selectedNodeIds.includes(n.id));
        if (nodes.length < 2) return;
        const rects = nodes.map((n) => {
          const def = getDefaultNodeSize(n);
          return { id: n.id, x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? def.w, h: n.h ?? def.h };
        });
        const minX = Math.min(...rects.map((r) => r.x));
        const maxX = Math.max(...rects.map((r) => r.x + r.w));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxY = Math.max(...rects.map((r) => r.y + r.h));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;

        const moves: Record<string, { x: number; y: number }> = {};
        rects.forEach((r) => {
          let x = r.x, y = r.y;
          if (alignMode === 'left') x = minX;
          else if (alignMode === 'right') x = maxX - r.w;
          else if (alignMode === 'centerX') x = Math.round(cx - r.w / 2);
          else if (alignMode === 'top') y = minY;
          else if (alignMode === 'bottom') y = maxY - r.h;
          else if (alignMode === 'centerY') y = Math.round(cy - r.h / 2);
          moves[r.id] = { x, y };
        });
        get().moveNodesBatch(moves);
        get().notify('已完成批量对齐');
      },

      distributeSelectedNodes: (axis) => {
        const { doc, selectedNodeIds } = get();
        const nodes = doc.nodes.filter((n) => selectedNodeIds.includes(n.id));
        if (nodes.length < 3) return;
        const rects = nodes.map((n) => {
          const def = getDefaultNodeSize(n);
          return { id: n.id, x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? def.w, h: n.h ?? def.h };
        });
        const moves: Record<string, { x: number; y: number }> = {};
        if (axis === 'h') {
          rects.sort((a, b) => a.x - b.x);
          const first = rects[0], last = rects[rects.length - 1];
          const totalW = rects.reduce((acc, r) => acc + r.w, 0);
          const gap = (last.x + last.w - first.x - totalW) / (rects.length - 1);
          let cursor = first.x;
          rects.forEach((r) => { moves[r.id] = { x: Math.round(cursor), y: r.y }; cursor += r.w + gap; });
        } else {
          rects.sort((a, b) => a.y - b.y);
          const first = rects[0], last = rects[rects.length - 1];
          const totalH = rects.reduce((acc, r) => acc + r.h, 0);
          const gap = (last.y + last.h - first.y - totalH) / (rects.length - 1);
          let cursor = first.y;
          rects.forEach((r) => { moves[r.id] = { x: r.x, y: Math.round(cursor) }; cursor += r.h + gap; });
        }
        get().moveNodesBatch(moves);
        get().notify(axis === 'h' ? '已完成水平等距分布' : '已完成垂直等距分布');
      },

      deleteNode: (id) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const target = doc.nodes.find((n) => n.id === id);
        if (target?.locked) {
          get().notify('节点已锁定，请先按 Ctrl+Shift+L 解锁');
          return;
        }
        const next = {
          ...doc,
          nodes: doc.nodes.filter((n) => n.id !== id),
          edges: doc.edges.filter((e) => e.from !== id && e.to !== id),
          scenes: cleanScenesForDroppedNodes(doc.scenes, new Set([id])),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedId: null, selectedType: null, selectedNodeIds: [] });
        get().notify('已删除节点');
      },

      deleteSelectedNodes: () => {
        const { doc, selectedNodeIds, projects, activeProjectId, navPath } = get();
        if (selectedNodeIds.length === 0) return;
        const lockedIds = new Set(doc.nodes.filter((n) => n.locked).map((n) => n.id));
        const unlocked = selectedNodeIds.filter((id) => !lockedIds.has(id));
        if (unlocked.length === 0) {
          get().notify('选中节点已锁定，请先按 Ctrl+Shift+L 解锁');
          return;
        }
        const drop = new Set(unlocked);
        const skipped = selectedNodeIds.length - unlocked.length;
        const next = {
          ...doc,
          nodes: doc.nodes.filter((n) => !drop.has(n.id)),
          edges: doc.edges.filter((e) => !drop.has(e.from) && !drop.has(e.to)),
          scenes: cleanScenesForDroppedNodes(doc.scenes, drop),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedId: null, selectedType: null, selectedNodeIds: [] });
        get().notify(skipped > 0 ? `已删除 ${drop.size} 个节点（跳过 ${skipped} 个锁定节点）` : `已删除 ${drop.size} 个节点`);
      },

      setBatchSceneState: (vis) => {
        const { doc, sceneIdx, selectedNodeIds } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur || selectedNodeIds.length === 0) return;
        const nextStates = { ...cur.states };
        selectedNodeIds.forEach((id) => { nextStates[id] = vis; });
        get().updateCurrentScene({ states: nextStates });
        get().notify(`已批量更新 ${selectedNodeIds.length} 个节点的分镜状态`);
      },

      addEdge: (from, to, fromPort = 'bottom', toPort = 'top') => {
        if (from === to) return;
        const edge: FlowEdge = {
          id: `e_${Date.now()}`,
          from,
          to,
          fromPort,
          toPort,
          label: '',
          dashed: false,
          strokeStyle: 'solid',
          curve: 'orthogonal',
          markerStart: 'dot',
          markerEnd: 'dot',
          color: 'neutral',
          strokeWidth: 1.3,
          pulse: true,
        };
        const { doc, projects, activeProjectId, navPath } = get();
        const next = { ...doc, edges: [...doc.edges, edge] };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({
          projects: nextProjects,
          doc: next,
          connectMode: false,
          connectSourceId: null,
          selectedType: 'edge',
          selectedId: edge.id,
          selectedNodeIds: [],
          inspectorTab: 'element',
        });
        get().notify('已创建连线');
      },

      updateEdge: (id, patch) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const next = { ...doc, edges: doc.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
      },

      reverseEdge: (id) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const next = {
          ...doc,
          edges: doc.edges.map((e) =>
            e.id === id
              ? { ...e, from: e.to, to: e.from, fromPort: e.toPort, toPort: e.fromPort, fromOffset: e.toOffset, toOffset: e.fromOffset }
              : e
          ),
        };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
        get().notify('已反转连线方向');
      },

      deleteEdge: (id) => {
        const { doc, projects, activeProjectId, navPath } = get();
        const next = { ...doc, edges: doc.edges.filter((e) => e.id !== id) };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, selectedId: null, selectedType: null });
        get().notify('已删除连线');
      },

      addScene: () => {
        const { doc, projects, activeProjectId, navPath } = get();
        const states: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => { states[n.id] = 'context'; });
        const newScene: FlowScene = {
          id: `scene_${Date.now()}`,
          icon: 'layers',
          label: `场景 ${doc.scenes.length + 1}`,
          captionZh: '在此输入该分镜的中文说明。',
          captionEn: 'Enter bilingual narration here.',
          states,
          camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
        };
        const next = { ...doc, scenes: [...doc.scenes, newScene] };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, sceneIdx: next.scenes.length - 1, inspectorTab: 'scene' });
        get().notify('已新建演示分镜');
      },

      duplicateScene: () => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const copy: FlowScene = JSON.parse(JSON.stringify(cur));
        copy.id = `scene_${Date.now()}`;
        copy.label = `${cur.label} 副本`;
        const scenes = [...doc.scenes];
        scenes.splice(sceneIdx + 1, 0, copy);
        const next = { ...doc, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, sceneIdx: sceneIdx + 1 });
        get().notify('已复制当前分镜');
      },

      deleteScene: () => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        if (doc.scenes.length <= 1) {
          get().notify('至少保留一个分镜');
          return;
        }
        const scenes = doc.scenes.filter((_, i) => i !== sceneIdx);
        const next = { ...doc, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, sceneIdx: Math.max(0, sceneIdx - 1) });
        get().notify('已删除分镜');
      },

      moveScene: (dir) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const targetIdx = sceneIdx + dir;
        if (targetIdx < 0 || targetIdx >= doc.scenes.length) return;
        const scenes = [...doc.scenes];
        const [item] = scenes.splice(sceneIdx, 1);
        scenes.splice(targetIdx, 0, item);
        const next = { ...doc, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next, sceneIdx: targetIdx });
      },

      updateCurrentScene: (patch) => {
        const { doc, sceneIdx, projects, activeProjectId, navPath } = get();
        const scenes = doc.scenes.map((sc, i) => (i === sceneIdx ? { ...sc, ...patch } : sc));
        const next = { ...doc, scenes };
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, next);
        set({ projects: nextProjects, doc: next });
      },

      setSceneNodeState: (nodeId, vis) => {
        const { doc, sceneIdx } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        get().updateCurrentScene({ states: { ...cur.states, [nodeId]: vis } });
      },

      focusOnlyNodeInScene: (nodeId) => {
        const { doc } = get();
        const states: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => { states[n.id] = n.id === nodeId ? 'focus' : 'dim'; });
        get().updateCurrentScene({ states });
        get().notify('已设为仅高亮当前节点');
      },

      resetAllNodesVisibleInScene: () => {
        const { doc, locale } = get();
        const states: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => { states[n.id] = 'context'; });
        get().updateCurrentScene({ states });
        get().notify(pickText(locale, '已恢复全员常规显示', 'Reset all nodes to normal'));
      },

      showAllHiddenNodesInScene: () => {
        const { doc, sceneIdx, locale } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const nextStates: Record<string, NodeVisibility> = { ...cur.states };
        let restored = 0;
        doc.nodes.forEach((n) => {
          if (nextStates[n.id] === 'hidden') {
            nextStates[n.id] = 'context';
            restored += 1;
          }
        });
        if (restored === 0) return;
        get().updateCurrentScene({ states: nextStates });
        get().notify(
          pickText(locale, `已取消隐藏 ${restored} 个节点`, `Unhid ${restored} node(s) in current scene`)
        );
      },

      runAutoLayout: (preset = 'tb') => {
        const { doc, selectedNodeIds, projects, activeProjectId, navPath } = get();
        if (preset === 'selection' && selectedNodeIds.length < 2) {
          get().notify('请先框选至少 2 个节点后再执行局部排版');
          return;
        }
        const laid = applySmartLayout(doc, preset, selectedNodeIds);
        const nextProjects = commitDocUpdate(projects, activeProjectId, navPath, laid);
        set({ projects: nextProjects, doc: laid });
        const labels: Record<LayoutPreset, string> = {
          tb: '已完成纵向分层排版（已自动优化端口与分组包裹）',
          lr: '已完成横向流水线排版（已自动重绑左右端口）',
          grid: '已完成整齐网格矩阵排版',
          selection: `已完成选中 ${selectedNodeIds.length} 个节点的局部排版`,
        };
        get().notify(labels[preset]);
      },

      loadPreset: (name) => {
        const preset = createPresetByKey(name);
        const nextProjects = commitDocUpdate(get().projects, get().activeProjectId, [], preset);
        set({ projects: nextProjects, navPath: [], doc: preset, sceneIdx: 0, selectedId: null, selectedType: null, selectedNodeIds: [], panX: 0, panY: 0, zoom: 1 });
        get().notify(`已加载模板：${preset.title}`);
      },

      setSceneIdx: (idx) => set({ sceneIdx: idx }),
      nextScene: () => {
        const len = get().doc.scenes.length;
        set({ sceneIdx: (get().sceneIdx + 1) % Math.max(1, len) });
      },
      prevScene: () => {
        const len = get().doc.scenes.length;
        set({ sceneIdx: (get().sceneIdx - 1 + len) % Math.max(1, len) });
      },
      setMode: (mode) =>
        set({
          mode,
          isPlaying: mode === 'edit' ? false : get().isPlaying,
          connectMode: false,
          connectSourceId: null,
          selectedNodeIds: mode === 'present' ? [] : get().selectedNodeIds,
        }),
      togglePlay: () => {
        const { mode, isPlaying } = get();
        set({ mode: mode === 'edit' ? 'present' : mode, isPlaying: !isPlaying });
      },
      setPlaying: (v) => set({ isPlaying: v }),
      select: (selectedType, selectedId) =>
        set({
          selectedType,
          selectedId,
          selectedNodeIds: selectedType === 'node' && selectedId ? [selectedId] : [],
          inspectorTab: selectedId ? 'element' : get().inspectorTab,
        }),
      toggleSelectNode: (id) => {
        const cur = get().selectedNodeIds;
        const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        set({
          selectedNodeIds: next,
          selectedType: next.length > 0 ? 'node' : null,
          selectedId: next.length > 0 ? next[next.length - 1] : null,
        });
      },
      setSelectedNodeIds: (ids) =>
        set({
          selectedNodeIds: ids,
          selectedType: ids.length > 0 ? 'node' : null,
          selectedId: ids.length > 0 ? ids[ids.length - 1] : null,
        }),
      setInspectorTab: (inspectorTab) => set({ inspectorTab }),
      toggleConnectMode: () => set({ connectMode: !get().connectMode, connectSourceId: null }),
      startConnectFrom: (nodeId) => {
        set({ mode: 'edit', activeTool: 'select', isPlaying: false, connectMode: true, connectSourceId: nodeId });
        get().notify('已选起点，请点击目标节点完成连线');
      },
      handleConnectClick: (nodeId) => {
        const src = get().connectSourceId;
        if (!src) {
          set({ connectSourceId: nodeId });
          get().notify('已选起点，请点击终点节点');
        } else if (src === nodeId) {
          set({ connectSourceId: null });
        } else {
          get().addEdge(src, nodeId);
        }
      },
      notify: (msg) => {
        if (toastTimer) clearTimeout(toastTimer);
        set({ toast: msg });
        toastTimer = setTimeout(() => set({ toast: null }), 2200);
      },
    }),
    {
      partialize: (state) => ({ doc: state.doc }),
      equality: (pastState, currentState) => pastState.doc === currentState.doc,
      limit: 50,
    }
  )
);
