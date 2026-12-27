import { create } from 'zustand';
import { temporal } from 'zundo';
import type { FlowEdge, FlowNode, FlowPicDocument, FlowScene, NodeVisibility, PortSide } from '../schema/flowpic';
import { applyAutoLayout, getDefaultNodeSize } from '../engine/layout';
import { createPersonalAgentStackPreset, createPresetByKey, type PresetKey } from '../data/presets';

const PROJECTS_KEY = 'flowpic_studio_v3_projects';
const ACTIVE_ID_KEY = 'flowpic_studio_v3_active_id';
const LEGACY_DOC_KEY = 'flowpic_studio_v2_doc';
const AI_CFG_KEY = 'flowpic_studio_v2_ai';

export interface ProjectEntry {
  id: string;
  updatedAt: number;
  doc: FlowPicDocument;
}

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

function loadInitialProjects(): { projects: ProjectEntry[]; activeId: string } {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as ProjectEntry[];
      if (Array.isArray(list) && list.length > 0) {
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

function persistProjects(projects: ProjectEntry[], activeId: string) {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_ID_KEY, activeId);
  } catch {
    // ignore storage errors
  }
}

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(AI_CFG_KEY);
    if (raw) return JSON.parse(raw) as AIConfig;
  } catch {
    // ignore
  }
  return { baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' };
}

export function saveAIConfig(cfg: AIConfig) {
  try {
    localStorage.setItem(AI_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export type AppMode = 'present' | 'edit';
export type InspectorTab = 'element' | 'scene' | 'meta';
export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

const boot = loadInitialProjects();
const bootDoc = boot.projects.find((p) => p.id === boot.activeId)?.doc ?? boot.projects[0].doc;

interface FlowState {
  projects: ProjectEntry[];
  activeProjectId: string;
  doc: FlowPicDocument;
  sceneIdx: number;
  mode: AppMode;
  isPlaying: boolean;
  selectedType: 'node' | 'edge' | null;
  selectedId: string | null;
  selectedNodeIds: string[];
  inspectorTab: InspectorTab;
  connectMode: boolean;
  connectSourceId: string | null;
  toast: string | null;

  createProject: (presetKey: PresetKey, customDoc?: FlowPicDocument) => void;
  switchProject: (projectId: string) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;

  setDoc: (next: FlowPicDocument, resetScene?: boolean) => void;
  updateDocMeta: (patch: Partial<Pick<FlowPicDocument, 'title' | 'subtitle' | 'autoPlayMs' | 'logo'>>) => void;
  addNode: (type: FlowNode['type']) => void;
  addNodeAt: (type: FlowNode['type'], cx: number, cy: number) => void;
  duplicateNode: (id: string) => void;
  reorderNode: (id: string, position: 'front' | 'back') => void;
  updateNode: (id: string, patch: Partial<FlowNode>) => void;
  moveOrResizeNode: (id: string, rect: { x?: number; y?: number; w?: number; h?: number }) => void;
  moveNodesBatch: (moves: Record<string, { x: number; y: number }>) => void;
  alignSelectedNodes: (mode: AlignMode) => void;
  distributeSelectedNodes: (axis: 'h' | 'v') => void;
  deleteNode: (id: string) => void;
  deleteSelectedNodes: () => void;
  setBatchSceneState: (vis: NodeVisibility) => void;
  addEdge: (from: string, to: string, fromPort?: PortSide, toPort?: PortSide) => void;
  updateEdge: (id: string, patch: Partial<FlowEdge>) => void;
  reverseEdge: (id: string) => void;
  deleteEdge: (id: string) => void;
  addScene: () => void;
  duplicateScene: () => void;
  deleteScene: () => void;
  moveScene: (dir: -1 | 1) => void;
  updateCurrentScene: (patch: Partial<FlowScene>) => void;
  setSceneNodeState: (nodeId: string, vis: NodeVisibility) => void;
  focusOnlyNodeInScene: (nodeId: string) => void;
  resetAllNodesVisibleInScene: () => void;
  runAutoLayout: () => void;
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

function syncActiveDoc(projects: ProjectEntry[], activeId: string, doc: FlowPicDocument): ProjectEntry[] {
  const next = projects.map((p) => (p.id === activeId ? { ...p, updatedAt: Date.now(), doc } : p));
  persistProjects(next, activeId);
  return next;
}

export const useFlowStore = create<FlowState>()(
  temporal(
    (set, get) => ({
      projects: boot.projects,
      activeProjectId: boot.activeId,
      doc: bootDoc,
      sceneIdx: 0,
      mode: 'present',
      isPlaying: true,
      selectedType: null,
      selectedId: null,
      selectedNodeIds: [],
      inspectorTab: 'element',
      connectMode: false,
      connectSourceId: null,
      toast: null,

      createProject: (presetKey, customDoc) => {
        const rawDoc = customDoc ? applyAutoLayout(customDoc, false) : createPresetByKey(presetKey);
        const entry: ProjectEntry = { id: `proj_${Date.now()}`, updatedAt: Date.now(), doc: rawDoc };
        const projects = [entry, ...get().projects];
        persistProjects(projects, entry.id);
        set({
          projects,
          activeProjectId: entry.id,
          doc: rawDoc,
          sceneIdx: 0,
          selectedType: null,
          selectedId: null,
          selectedNodeIds: [],
          mode: presetKey === 'blank' ? 'edit' : 'present',
          isPlaying: presetKey !== 'blank',
        });
        get().notify(`已新建画布：${rawDoc.title}`);
      },

      switchProject: (projectId) => {
        const target = get().projects.find((p) => p.id === projectId);
        if (!target) return;
        persistProjects(get().projects, projectId);
        set({ activeProjectId: projectId, doc: target.doc, sceneIdx: 0, selectedType: null, selectedId: null, selectedNodeIds: [] });
        get().notify(`已切换到：${target.doc.title}`);
      },

      duplicateProject: (projectId) => {
        const orig = get().projects.find((p) => p.id === projectId);
        if (!orig) return;
        const copyDoc: FlowPicDocument = JSON.parse(JSON.stringify(orig.doc));
        copyDoc.title = `${copyDoc.title} 副本`;
        const entry: ProjectEntry = { id: `proj_${Date.now()}`, updatedAt: Date.now(), doc: copyDoc };
        const projects = [entry, ...get().projects];
        persistProjects(projects, entry.id);
        set({ projects, activeProjectId: entry.id, doc: copyDoc, sceneIdx: 0, selectedType: null, selectedId: null, selectedNodeIds: [] });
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
        persistProjects(remaining, nextActive.id);
        set({ projects: remaining, activeProjectId: nextActive.id, doc: nextActive.doc, sceneIdx: 0, selectedType: null, selectedId: null, selectedNodeIds: [] });
        get().notify('已删除画布项目');
      },

      setDoc: (next, resetScene = true) => {
        const laid = applyAutoLayout(next, false);
        const projects = syncActiveDoc(get().projects, get().activeProjectId, laid);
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
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
      },

      addNode: (type) => {
        if (type === 'group') get().addNodeAt(type, 560, 290);
        else if (type === 'grid-group') get().addNodeAt(type, 640, 410);
        else get().addNodeAt(type, 640, 252);
      },

      addNodeAt: (type, cx, cy) => {
        const id = `node_${Date.now()}`;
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
        } else {
          const w = 272, h = 64;
          node = { id, type: 'card', title: '新节点 Node', subtitle: '双击可直接改字', icon: 'server', accent: 'neutral', borderStyle: 'solid', status: 'none', badge: 'Service', x: snap(cx - w / 2), y: snap(cy - h / 2), w, h };
        }

        const { doc, sceneIdx } = get();
        const scenes = doc.scenes.map((sc, i) => ({
          ...sc,
          states: { ...sc.states, [id]: i === sceneIdx ? ('focus' as const) : ('context' as const) },
        }));
        const next = { ...doc, nodes: [...doc.nodes, node], scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, selectedType: 'node', selectedId: id, selectedNodeIds: [id], inspectorTab: 'element' });
        get().notify('已添加素材节点');
      },

      duplicateNode: (id) => {
        const { doc } = get();
        const orig = doc.nodes.find((n) => n.id === id);
        if (!orig) return;
        const newId = `node_${Date.now()}`;
        const copy: FlowNode = {
          ...JSON.parse(JSON.stringify(orig)),
          id: newId,
          title: `${orig.title} 副本`,
          x: (orig.x ?? 400) + 32,
          y: (orig.y ?? 200) + 32,
        };
        const scenes = doc.scenes.map((sc) => ({
          ...sc,
          states: { ...sc.states, [newId]: sc.states?.[id] ?? 'context' },
        }));
        const next = { ...doc, nodes: [...doc.nodes, copy], scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, selectedType: 'node', selectedId: newId, selectedNodeIds: [newId], inspectorTab: 'element' });
        get().notify('已复制节点');
      },

      reorderNode: (id, position) => {
        const { doc } = get();
        const target = doc.nodes.find((n) => n.id === id);
        if (!target) return;
        const rest = doc.nodes.filter((n) => n.id !== id);
        const nodes = position === 'front' ? [...rest, target] : [target, ...rest];
        const next = { ...doc, nodes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
        get().notify(position === 'front' ? '已置于顶层' : '已置于底层');
      },

      updateNode: (id, patch) => {
        const doc = get().doc;
        const next = { ...doc, nodes: doc.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
      },

      moveOrResizeNode: (id, rect) => {
        const { doc, sceneIdx } = get();
        const scene = doc.scenes[sceneIdx];
        if (scene?.overrides?.[id]) {
          const nextScenes = doc.scenes.map((sc, i) =>
            i === sceneIdx
              ? { ...sc, overrides: { ...sc.overrides, [id]: { ...sc.overrides?.[id], ...rect } } }
              : sc
          );
          const next = { ...doc, scenes: nextScenes };
          const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
          set({ projects, doc: next });
        } else {
          get().updateNode(id, rect);
        }
      },

      moveNodesBatch: (moves) => {
        const { doc, sceneIdx } = get();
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
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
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
          let x = r.x;
          let y = r.y;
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
          const first = rects[0];
          const last = rects[rects.length - 1];
          const totalNodeW = rects.reduce((acc, r) => acc + r.w, 0);
          const gap = (last.x + last.w - first.x - totalNodeW) / (rects.length - 1);
          let cursor = first.x;
          rects.forEach((r) => {
            moves[r.id] = { x: Math.round(cursor), y: r.y };
            cursor += r.w + gap;
          });
        } else {
          rects.sort((a, b) => a.y - b.y);
          const first = rects[0];
          const last = rects[rects.length - 1];
          const totalNodeH = rects.reduce((acc, r) => acc + r.h, 0);
          const gap = (last.y + last.h - first.y - totalNodeH) / (rects.length - 1);
          let cursor = first.y;
          rects.forEach((r) => {
            moves[r.id] = { x: r.x, y: Math.round(cursor) };
            cursor += r.h + gap;
          });
        }
        get().moveNodesBatch(moves);
        get().notify(axis === 'h' ? '已完成水平等距分布' : '已完成垂直等距分布');
      },

      deleteNode: (id) => {
        const doc = get().doc;
        const next = {
          ...doc,
          nodes: doc.nodes.filter((n) => n.id !== id),
          edges: doc.edges.filter((e) => e.from !== id && e.to !== id),
        };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, selectedId: null, selectedType: null, selectedNodeIds: [] });
        get().notify('已删除节点');
      },

      deleteSelectedNodes: () => {
        const { doc, selectedNodeIds } = get();
        if (selectedNodeIds.length === 0) return;
        const drop = new Set(selectedNodeIds);
        const next = {
          ...doc,
          nodes: doc.nodes.filter((n) => !drop.has(n.id)),
          edges: doc.edges.filter((e) => !drop.has(e.from) && !drop.has(e.to)),
        };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, selectedId: null, selectedType: null, selectedNodeIds: [] });
        get().notify(`已删除 ${drop.size} 个节点`);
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
        const doc = get().doc;
        const next = { ...doc, edges: [...doc.edges, edge] };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({
          projects,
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
        const doc = get().doc;
        const next = { ...doc, edges: doc.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
      },

      reverseEdge: (id) => {
        const doc = get().doc;
        const next = {
          ...doc,
          edges: doc.edges.map((e) =>
            e.id === id
              ? { ...e, from: e.to, to: e.from, fromPort: e.toPort, toPort: e.fromPort, fromOffset: e.toOffset, toOffset: e.fromOffset }
              : e
          ),
        };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
        get().notify('已反转连线方向');
      },

      deleteEdge: (id) => {
        const doc = get().doc;
        const next = { ...doc, edges: doc.edges.filter((e) => e.id !== id) };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, selectedId: null, selectedType: null });
        get().notify('已删除连线');
      },

      addScene: () => {
        const doc = get().doc;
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
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, sceneIdx: next.scenes.length - 1, inspectorTab: 'scene' });
        get().notify('已新建演示分镜');
      },

      duplicateScene: () => {
        const { doc, sceneIdx } = get();
        const cur = doc.scenes[sceneIdx];
        if (!cur) return;
        const copy: FlowScene = JSON.parse(JSON.stringify(cur));
        copy.id = `scene_${Date.now()}`;
        copy.label = `${cur.label} 副本`;
        const scenes = [...doc.scenes];
        scenes.splice(sceneIdx + 1, 0, copy);
        const next = { ...doc, scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, sceneIdx: sceneIdx + 1 });
        get().notify('已复制当前分镜');
      },

      deleteScene: () => {
        const { doc, sceneIdx } = get();
        if (doc.scenes.length <= 1) {
          get().notify('至少保留一个分镜');
          return;
        }
        const scenes = doc.scenes.filter((_, i) => i !== sceneIdx);
        const next = { ...doc, scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, sceneIdx: Math.max(0, sceneIdx - 1) });
        get().notify('已删除分镜');
      },

      moveScene: (dir) => {
        const { doc, sceneIdx } = get();
        const targetIdx = sceneIdx + dir;
        if (targetIdx < 0 || targetIdx >= doc.scenes.length) return;
        const scenes = [...doc.scenes];
        const [item] = scenes.splice(sceneIdx, 1);
        scenes.splice(targetIdx, 0, item);
        const next = { ...doc, scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next, sceneIdx: targetIdx });
      },

      updateCurrentScene: (patch) => {
        const { doc, sceneIdx } = get();
        const scenes = doc.scenes.map((sc, i) => (i === sceneIdx ? { ...sc, ...patch } : sc));
        const next = { ...doc, scenes };
        const projects = syncActiveDoc(get().projects, get().activeProjectId, next);
        set({ projects, doc: next });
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
        const { doc } = get();
        const states: Record<string, NodeVisibility> = {};
        doc.nodes.forEach((n) => { states[n.id] = 'context'; });
        get().updateCurrentScene({ states });
        get().notify('已恢复全员常规显示');
      },

      runAutoLayout: () => {
        const laid = applyAutoLayout(get().doc, true);
        const projects = syncActiveDoc(get().projects, get().activeProjectId, laid);
        set({ projects, doc: laid });
        get().notify('已完成 Dagre 自动层次排版');
      },

      loadPreset: (name) => {
        const preset = createPresetByKey(name);
        const projects = syncActiveDoc(get().projects, get().activeProjectId, preset);
        set({ projects, doc: preset, sceneIdx: 0, selectedId: null, selectedType: null, selectedNodeIds: [] });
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
        set({ mode: 'edit', isPlaying: false, connectMode: true, connectSourceId: nodeId });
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
      limit: 50,
    }
  )
);
