import dagre from '@dagrejs/dagre';
import type { Camera, EffectiveNode, FlowEdge, FlowNode, FlowPicDocument, FlowScene, PortSide } from '../schema/flowpic';

export const STAGE_W = 1280;
export const STAGE_H = 620;

export type LayoutPreset = 'tb' | 'lr' | 'grid' | 'selection';

export function getDefaultNodeSize(node: FlowNode): { w: number; h: number } {
  if (node.type === 'group') return { w: node.w ?? 960, h: node.h ?? 380 };
  if (node.type === 'decision') return { w: node.w ?? 232, h: node.h ?? 64 };
  if (node.type === 'database') return { w: node.w ?? 260, h: node.h ?? 66 };
  if (node.type === 'pill') return { w: node.w ?? 188, h: node.h ?? 42 };
  if (node.type === 'note') return { w: node.w ?? 256, h: node.h ?? 84 };
  if (node.type === 'text') return { w: node.w ?? 220, h: node.h ?? 40 };
  if (node.type === 'image') return { w: node.w ?? 280, h: node.h ?? 180 };
  if (node.type === 'subcanvas') return { w: node.w ?? 292, h: node.h ?? 76 };
  if (node.type === 'grid-group') {
    const count = node.items?.length ?? 3;
    const cols = Math.max(1, node.cols ?? Math.min(Math.max(1, count), 4));
    const rows = Math.max(1, Math.ceil(Math.max(1, count) / cols));
    const defaultW = Math.min(1080, Math.max(460, cols * 136 + 48));
    const defaultH = rows === 1 ? 114 : rows * 72 + 46;
    return { w: node.w ?? defaultW, h: node.h ?? defaultH };
  }
  const hasBadge = Boolean(node.badge);
  return { w: node.w ?? (hasBadge ? 286 : 268), h: node.h ?? 64 };
}

function snap8(v: number): number {
  return Math.round(v / 8) * 8;
}

/**
 * Rebinds edge ports and evenly distributes fan-out / fan-in offsets to match layout direction.
 */
function rebindEdgePorts(
  edges: FlowEdge[],
  scopeIds: Set<string>,
  direction: 'tb' | 'lr',
  posMap: Map<string, { x: number; y: number; w: number; h: number }>
): FlowEdge[] {
  const defaultFromPort: PortSide = direction === 'lr' ? 'right' : 'bottom';
  const defaultToPort: PortSide = direction === 'lr' ? 'left' : 'top';

  const outCount = new Map<string, number>();
  const inCount = new Map<string, number>();
  const outIdx = new Map<string, number>();
  const inIdx = new Map<string, number>();

  const isBackEdge = (e: FlowEdge): boolean => {
    const a = posMap.get(e.from);
    const b = posMap.get(e.to);
    if (!a || !b) return false;
    return direction === 'tb' ? a.y > b.y + 8 : a.x > b.x + 8;
  };

  edges.forEach((e) => {
    if (!scopeIds.has(e.from) || !scopeIds.has(e.to) || isBackEdge(e)) return;
    outCount.set(e.from, (outCount.get(e.from) ?? 0) + 1);
    inCount.set(e.to, (inCount.get(e.to) ?? 0) + 1);
  });

  return edges.map((e) => {
    if (!scopeIds.has(e.from) || !scopeIds.has(e.to)) return e;
    if (isBackEdge(e)) {
      // Route feedback/retry loops cleanly along the outer flank instead of cutting through cards
      const side: PortSide = direction === 'tb' ? 'right' : 'bottom';
      return {
        ...e,
        fromPort: side,
        toPort: side,
        fromOffset: 0.5,
        toOffset: 0.5,
        labelX: undefined,
        labelY: undefined,
      };
    }
    const oc = outCount.get(e.from) ?? 1;
    const ic = inCount.get(e.to) ?? 1;
    const oi = outIdx.get(e.from) ?? 0;
    const ii = inIdx.get(e.to) ?? 0;
    outIdx.set(e.from, oi + 1);
    inIdx.set(e.to, ii + 1);

    const fromOffset = oc <= 1 ? 0.5 : Number((0.2 + (0.6 * oi) / (oc - 1)).toFixed(2));
    const toOffset = ic <= 1 ? 0.5 : Number((0.2 + (0.6 * ii) / (ic - 1)).toFixed(2));

    return {
      ...e,
      fromPort: defaultFromPort,
      toPort: defaultToPort,
      fromOffset,
      toOffset,
      labelX: undefined,
      labelY: undefined,
    };
  });
}

/**
 * Intent-aware layout engine supporting:
 * - 'tb': Hierarchical Top-to-Bottom architecture with group wrapping & port rebinding
 * - 'lr': Left-to-Right pipeline with group wrapping & port rebinding
 * - 'grid': Evenly spaced tidy matrix for cards/modules
 * - 'selection': Local layout only for currently selected nodes while keeping selection centered
 */
export function applySmartLayout(
  doc: FlowPicDocument,
  preset: LayoutPreset = 'tb',
  selectedIds: string[] = []
): FlowPicDocument {
  const isSelectionOnly = preset === 'selection' && selectedIds.length >= 2;
  const selSet = new Set(selectedIds);

  // Detect group -> child membership from BOTH explicit parentId (AI-generated docs) and geometric center containment
  const groupChildren = new Map<string, string[]>();
  const groups = doc.nodes.filter((n) => n.type === 'group');
  const groupIdSet = new Set(groups.map((g) => g.id));
  groups.forEach((grp) => groupChildren.set(grp.id, []));

  // Pass 1: Explicit parentId assignment (works even when x/y are omitted by AI)
  const assignedViaParentId = new Set<string>();
  doc.nodes.forEach((n) => {
    if (n.type === 'group') return;
    if (n.parentId && groupIdSet.has(n.parentId)) {
      groupChildren.get(n.parentId)?.push(n.id);
      assignedViaParentId.add(n.id);
    }
  });

  // Pass 2: Geometric center containment fallback for nodes without explicit parentId
  groups.forEach((grp) => {
    if (typeof grp.x !== 'number' || typeof grp.y !== 'number') return;
    const gx = grp.x;
    const gy = grp.y;
    const gdef = getDefaultNodeSize(grp);
    const gw = grp.w ?? gdef.w;
    const gh = grp.h ?? gdef.h;
    const kids = groupChildren.get(grp.id) ?? [];
    doc.nodes.forEach((n) => {
      if (n.type === 'group' || n.id === grp.id || assignedViaParentId.has(n.id)) return;
      if (typeof n.x !== 'number' || typeof n.y !== 'number') return;
      const ndef = getDefaultNodeSize(n);
      const cx = n.x + (n.w ?? ndef.w) / 2;
      const cy = n.y + (n.h ?? ndef.h) / 2;
      if (cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh) {
        kids.push(n.id);
      }
    });
    groupChildren.set(grp.id, kids);
  });

  // Identify connected node IDs so free-floating text/note annotations are preserved cleanly
  const connectedIds = new Set<string>();
  doc.edges.forEach((e) => {
    connectedIds.add(e.from);
    connectedIds.add(e.to);
  });

  const targetNodes = doc.nodes.filter((n) => {
    if (n.type === 'group') return false;
    if (isSelectionOnly) return selSet.has(n.id);
    if ((n.type === 'text' || n.type === 'note') && !connectedIds.has(n.id) && typeof n.x === 'number') {
      return false;
    }
    return true;
  });

  if (targetNodes.length === 0) return doc;
  const targetIdSet = new Set(targetNodes.map((n) => n.id));

  // Preserve original center & aspect ratio when laying out a local selection
  let origCenterX = STAGE_W / 2;
  let origCenterY = (STAGE_H - 40) / 2;
  let selSpanW = 0;
  let selSpanH = 0;
  if (isSelectionOnly) {
    let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
    targetNodes.forEach((n) => {
      const d = getDefaultNodeSize(n);
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      sMinX = Math.min(sMinX, x);
      sMaxX = Math.max(sMaxX, x + (n.w ?? d.w));
      sMinY = Math.min(sMinY, y);
      sMaxY = Math.max(sMaxY, y + (n.h ?? d.h));
    });
    if (Number.isFinite(sMinX)) {
      origCenterX = (sMinX + sMaxX) / 2;
      origCenterY = (sMinY + sMaxY) / 2;
      selSpanW = sMaxX - sMinX;
      selSpanH = sMaxY - sMinY;
    }
  }

  const laidOut = new Map<string, { x: number; y: number; w: number; h: number }>();

  if (preset === 'grid') {
    const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(targetNodes.length))));
    const gapX = 40;
    const gapY = 36;
    const sizes = targetNodes.map((n) => getDefaultNodeSize(n));
    const colWidths = new Array<number>(cols).fill(0);
    const rows = Math.ceil(targetNodes.length / cols);
    const rowHeights = new Array<number>(rows).fill(0);

    sizes.forEach((sz, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      colWidths[c] = Math.max(colWidths[c], sz.w);
      rowHeights[r] = Math.max(rowHeights[r], sz.h);
    });

    const totalW = colWidths.reduce((a, b) => a + b, 0) + gapX * Math.max(0, cols - 1);
    const totalH = rowHeights.reduce((a, b) => a + b, 0) + gapY * Math.max(0, rows - 1);
    const startX = origCenterX - totalW / 2;
    const startY = Math.max(24, origCenterY - totalH / 2);

    targetNodes.forEach((n, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const sz = sizes[idx];
      let x = startX;
      for (let i = 0; i < c; i++) x += colWidths[i] + gapX;
      let y = startY;
      for (let j = 0; j < r; j++) y += rowHeights[j] + gapY;
      laidOut.set(n.id, {
        x: snap8(x + (colWidths[c] - sz.w) / 2),
        y: snap8(y + (rowHeights[r] - sz.h) / 2),
        w: Math.round(sz.w),
        h: Math.round(sz.h),
      });
    });
  } else {
    // Hierarchical Dagre layout ('tb', 'lr', or 'selection' auto-detecting direction)
    // Enable compound clustering when groups have children so zones never overlap
    const dir: 'tb' | 'lr' =
      preset === 'lr' ? 'lr' : isSelectionOnly && selSpanW > selSpanH * 1.35 ? 'lr' : 'tb';
    const hasCompoundGroups = !isSelectionOnly && Array.from(groupChildren.values()).some((kids) => kids.length > 0);
    const g = new dagre.graphlib.Graph({ compound: hasCompoundGroups });
    g.setGraph({
      rankdir: dir === 'lr' ? 'LR' : 'TB',
      nodesep: dir === 'lr' ? 52 : 64,
      ranksep: dir === 'lr' ? 96 : 92,
      marginx: 36,
      marginy: 32,
    });
    g.setDefaultEdgeLabel(() => ({}));

    targetNodes.forEach((n) => {
      const { w, h } = getDefaultNodeSize(n);
      g.setNode(n.id, { width: w, height: h });
    });

    if (hasCompoundGroups) {
      groupChildren.forEach((kids, grpId) => {
        const validKids = kids.filter((kid) => g.hasNode(kid));
        if (validKids.length === 0) return;
        g.setNode(grpId, { clusterLabelPos: 'top' });
        validKids.forEach((kid) => g.setParent(kid, grpId));
      });
    }

    doc.edges.forEach((e) => {
      if (g.hasNode(e.from) && g.hasNode(e.to) && !groupIdSet.has(e.from) && !groupIdSet.has(e.to)) {
        g.setEdge(e.from, e.to);
      }
    });

    dagre.layout(g);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const rawPos = new Map<string, { x: number; y: number; w: number; h: number }>();
    targetNodes.forEach((n) => {
      const pos = g.node(n.id);
      if (!pos) return;
      const x = pos.x - pos.width / 2;
      const y = pos.y - pos.height / 2;
      rawPos.set(n.id, { x, y, w: pos.width, h: pos.height });
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + pos.width);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + pos.height);
    });

    const cw = maxX - minX;
    const ch = maxY - minY;
    const offsetX = Number.isFinite(cw) ? origCenterX - cw / 2 - minX : 0;
    const offsetY = Number.isFinite(ch)
      ? (isSelectionOnly ? origCenterY - ch / 2 - minY : Math.max(28, (STAGE_H - 60 - ch) / 2 - minY))
      : 28;

    rawPos.forEach((pos, id) => {
      laidOut.set(id, {
        x: snap8(pos.x + offsetX),
        y: snap8(pos.y + offsetY),
        w: Math.round(pos.w),
        h: Math.round(pos.h),
      });
    });
  }

  // First apply non-group node positions and recursively auto-layout nested subDoc canvases
  const intermediateNodes = doc.nodes.map((n) => {
    const pos = laidOut.get(n.id);
    const nextSubDoc = n.subDoc ? applyAutoLayout(n.subDoc) : undefined;
    if (!pos) return nextSubDoc ? { ...n, subDoc: nextSubDoc } : n;
    return { ...n, x: pos.x, y: pos.y, w: pos.w, h: pos.h, ...(nextSubDoc ? { subDoc: nextSubDoc } : {}) };
  });

  // Then tightly wrap each group around its actual children (drop orphan unpositioned empty groups)
  const posById = new Map(intermediateNodes.map((n) => [n.id, n]));
  const updatedNodes: FlowNode[] = intermediateNodes
    .map((n) => {
      if (n.type !== 'group') return n;
      const kids = groupChildren.get(n.id) ?? [];
      const childNodes = kids.map((id) => posById.get(id)).filter((x): x is FlowNode => Boolean(x));
      if (childNodes.length === 0) {
        return typeof n.x === 'number' && typeof n.y === 'number' ? n : null;
      }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      childNodes.forEach((c) => {
        const def = getDefaultNodeSize(c);
        const cx = c.x ?? 0;
        const cy = c.y ?? 0;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx + (c.w ?? def.w));
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy + (c.h ?? def.h));
      });
      if (!Number.isFinite(minX)) return n;
      const padX = 32;
      const padTop = 42;
      const padBottom = 26;
      return {
        ...n,
        x: snap8(minX - padX),
        y: snap8(minY - padTop),
        w: snap8(maxX - minX + padX * 2),
        h: snap8(maxY - minY + padTop + padBottom),
      };
    })
    .filter((n): n is FlowNode => n !== null);

  const updatedEdges =
    preset === 'tb' || preset === 'lr'
      ? rebindEdgePorts(doc.edges, targetIdSet, preset, laidOut)
      : doc.edges;

  return { ...doc, nodes: updatedNodes, edges: updatedEdges };
}

export function applyAutoLayout(doc: FlowPicDocument, forceAll = false): FlowPicDocument {
  const needsLayout = forceAll || doc.nodes.some((n) => typeof n.x !== 'number' || typeof n.y !== 'number');
  if (!needsLayout) {
    // Even if top-level nodes have coords, ensure any nested subDoc missing coords is auto-laid out
    const hasUnpositionedSub = doc.nodes.some(
      (n) => n.subDoc && n.subDoc.nodes.some((sn) => typeof sn.x !== 'number' || typeof sn.y !== 'number')
    );
    if (!hasUnpositionedSub) return doc;
    return {
      ...doc,
      nodes: doc.nodes.map((n) => (n.subDoc ? { ...n, subDoc: applyAutoLayout(n.subDoc) } : n)),
    };
  }
  return applySmartLayout(doc, 'tb');
}

export function resolveEffectiveNode(node: FlowNode, scene: FlowScene | undefined, enableScenes = true): EffectiveNode {
  const defaults = getDefaultNodeSize(node);
  const ov = enableScenes ? scene?.overrides?.[node.id] : undefined;

  let vis: EffectiveNode['vis'] = 'context';
  if (enableScenes && scene) {
    const explicit = scene.states?.[node.id];
    if (explicit) {
      vis = explicit;
    } else if (scene.backdrop) {
      const hasAnyFocus = Object.values(scene.states ?? {}).some((v) => v === 'focus');
      vis = hasAnyFocus ? scene.backdrop : 'context';
    } else {
      vis = 'context';
    }
  }

  return {
    id: node.id,
    type: node.type,
    title: ov?.title ?? node.title,
    subtitle: ov?.subtitle ?? node.subtitle,
    icon: ov?.icon ?? node.icon ?? 'layers',
    accent: node.accent ?? 'neutral',
    borderStyle: node.borderStyle ?? (node.type === 'group' || node.type === 'note' ? 'dashed' : 'solid'),
    status: node.status ?? 'none',
    badge: node.badge,
    badgeIcon: node.badgeIcon,
    x: ov?.x ?? node.x ?? 500,
    y: ov?.y ?? node.y ?? 200,
    w: ov?.w ?? node.w ?? defaults.w,
    h: ov?.h ?? node.h ?? defaults.h,
    cols: ov?.cols ?? node.cols,
    items: node.items,
    imageUrl: node.imageUrl,
    imageFit: node.imageFit ?? 'cover',
    fontSize: node.fontSize ?? 18,
    locked: Boolean(node.locked),
    subDoc: node.subDoc,
    variant: ov?.variant ?? 'default',
    vis,
  };
}

export function resolveSceneCamera(nodes: EffectiveNode[], scene: FlowScene): { scale: number; tx: number; ty: number } {
  const cam: Camera | undefined = scene.camera;
  if (cam && !cam.autoFit) {
    return { scale: cam.scale ?? 1, tx: cam.tx ?? 0, ty: cam.ty ?? 0 };
  }

  const focusNodes = nodes.filter((n) => n.vis === 'focus');
  const relevant = focusNodes.length > 0 ? focusNodes : nodes.filter((n) => n.vis === 'context');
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

  const bw = Math.max(240, maxX - minX + 120);
  const bh = Math.max(180, maxY - minY + 120);
  const scale = Math.min(1.25, Math.max(0.42, Math.min(STAGE_W / bw, (STAGE_H - 60) / bh)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const tx = (STAGE_W / 2 - cx) * scale;
  const ty = ((STAGE_H - 70) / 2 - cy) * scale;
  return { scale, tx, ty };
}
