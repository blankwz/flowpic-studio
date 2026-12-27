import dagre from '@dagrejs/dagre';
import type { Camera, EffectiveNode, FlowNode, FlowPicDocument, FlowScene } from '../schema/flowpic';

export const STAGE_W = 1280;
export const STAGE_H = 620;

export function getDefaultNodeSize(node: FlowNode): { w: number; h: number } {
  if (node.type === 'group') {
    return { w: node.w ?? 960, h: node.h ?? 380 };
  }
  if (node.type === 'grid-group') {
    const count = node.items?.length ?? 3;
    const cols = node.cols ?? Math.min(count, 4);
    const rows = Math.max(1, Math.ceil(count / cols));
    const defaultW = Math.min(1080, Math.max(460, cols * 124 + 48));
    const defaultH = rows === 1 ? 112 : rows * 70 + 46;
    return { w: node.w ?? defaultW, h: node.h ?? defaultH };
  }
  return { w: node.w ?? 272, h: node.h ?? 64 };
}

/**
 * First-Principles Auto-Layout Pass using @dagrejs/dagre (Sugiyama layered layout).
 * Runs automatically when any node lacks x/y, or on demand when user clicks "智能排版".
 */
export function applyAutoLayout(doc: FlowPicDocument, forceAll = false): FlowPicDocument {
  const needsLayout = forceAll || doc.nodes.some((n) => typeof n.x !== 'number' || typeof n.y !== 'number');
  if (!needsLayout) return doc;

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'TB',
    nodesep: 48,
    ranksep: 68,
    marginx: 40,
    marginy: 28,
  });
  g.setDefaultEdgeLabel(() => ({}));

  const nonGroupNodes = doc.nodes.filter((n) => n.type !== 'group');
  const groupNodes = doc.nodes.filter((n) => n.type === 'group');

  nonGroupNodes.forEach((n) => {
    const { w, h } = getDefaultNodeSize(n);
    g.setNode(n.id, { width: w, height: h });
  });

  doc.edges.forEach((e) => {
    if (g.hasNode(e.from) && g.hasNode(e.to)) {
      g.setEdge(e.from, e.to);
    }
  });

  dagre.layout(g);

  // Compute bounding box to center horizontally on the 1280x620 stage
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const laidOutPositions = new Map<string, { x: number; y: number; w: number; h: number }>();
  nonGroupNodes.forEach((n) => {
    const pos = g.node(n.id);
    if (!pos) return;
    const x = pos.x - pos.width / 2;
    const y = pos.y - pos.height / 2;
    laidOutPositions.set(n.id, { x, y, w: pos.width, h: pos.height });
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + pos.width);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y + pos.height);
  });

  const contentW = maxX - minX;
  const contentH = maxY - minY;
  const offsetX = Number.isFinite(contentW) ? (STAGE_W - contentW) / 2 - minX : 0;
  const offsetY = Number.isFinite(contentH) ? Math.max(24, (STAGE_H - 60 - contentH) / 2 - minY) : 24;

  const updatedNodes: FlowNode[] = doc.nodes.map((n) => {
    if (n.type === 'group') {
      if (!forceAll && typeof n.x === 'number' && typeof n.y === 'number') return n;
      // Wrap inner non-group nodes neatly as a dashed overlay
      const padX = 36;
      const padY = 28;
      return {
        ...n,
        x: Math.round(Math.max(40, (Number.isFinite(minX) ? minX + offsetX : 120) - padX)),
        y: Math.round(Math.max(70, (Number.isFinite(minY) ? minY + offsetY : 100) + 60)),
        w: Math.round(Math.min(STAGE_W - 80, (Number.isFinite(contentW) ? contentW : 900) + padX * 2)),
        h: Math.round(Math.min(STAGE_H - 110, (Number.isFinite(contentH) ? contentH : 360) - 20)),
      };
    }

    const pos = laidOutPositions.get(n.id);
    if (!pos) return n;
    if (!forceAll && typeof n.x === 'number' && typeof n.y === 'number') return n;
    return {
      ...n,
      x: Math.round((pos.x + offsetX) / 8) * 8,
      y: Math.round((pos.y + offsetY) / 8) * 8,
      w: Math.round(pos.w),
      h: Math.round(pos.h),
    };
  });

  // Clear stale scene overrides when force-re-laying out
  const updatedScenes = forceAll
    ? doc.scenes.map((sc) => ({ ...sc, overrides: undefined, camera: { scale: 1, tx: 0, ty: 0, autoFit: true } }))
    : doc.scenes;

  return {
    ...doc,
    nodes: updatedNodes,
    scenes: updatedScenes,
  };
}

export function resolveEffectiveNode(node: FlowNode, scene: FlowScene): EffectiveNode {
  const defaults = getDefaultNodeSize(node);
  const ov = scene.overrides?.[node.id];
  const vis = scene.states?.[node.id] ?? 'context';
  return {
    id: node.id,
    type: node.type,
    title: ov?.title ?? node.title,
    subtitle: ov?.subtitle ?? node.subtitle,
    icon: ov?.icon ?? node.icon ?? 'layers',
    badge: node.badge,
    badgeIcon: node.badgeIcon,
    x: ov?.x ?? node.x ?? 500,
    y: ov?.y ?? node.y ?? 200,
    w: ov?.w ?? node.w ?? defaults.w,
    h: ov?.h ?? node.h ?? defaults.h,
    cols: ov?.cols ?? node.cols,
    items: node.items,
    variant: ov?.variant ?? 'default',
    vis,
  };
}

/**
 * Automatic camera framing: computes ideal scale & translation to center focus/context nodes.
 */
export function resolveSceneCamera(nodes: EffectiveNode[], scene: FlowScene): { scale: number; tx: number; ty: number } {
  const cam: Camera | undefined = scene.camera;
  if (cam && !cam.autoFit) {
    return { scale: cam.scale ?? 1, tx: cam.tx ?? 0, ty: cam.ty ?? 0 };
  }

  const relevant = nodes.filter((n) => n.vis === 'focus' || n.vis === 'context');
  const pool = relevant.length > 0 ? relevant : nodes.filter((n) => n.vis !== 'hidden');
  if (pool.length === 0) return { scale: 1, tx: 0, ty: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  pool.forEach((n) => {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x + n.w);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y + n.h);
  });

  const boxW = Math.max(200, maxX - minX);
  const boxH = Math.max(120, maxY - minY);
  const scale = Math.min(1.22, Math.max(0.75, Math.min((STAGE_W - 140) / boxW, (STAGE_H - 120) / boxH)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const tx = (STAGE_W / 2 - cx) * scale;
  const ty = ((STAGE_H - 40) / 2 - cy) * scale;
  return { scale, tx, ty };
}
