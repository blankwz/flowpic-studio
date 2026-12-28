import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Eye, Hand, Image as ImageIcon, Lock, Maximize2, Minimize2, Minus, MousePointer2, Plus } from 'lucide-react';
import { STAGE_H, STAGE_W, resolveEffectiveNode, resolveSceneCamera } from '../engine/layout';
import { buildEdgePath, getPortCoord, type Point } from '../engine/router';
import { compressImageFile } from '../engine/imageCompress';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { parseFlowPicJSON } from '../schema/flowpic';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import type { BorderStyle, EffectiveNode, FlowEdge, NodeAccent, NodeStatus, NodeType, PortSide } from '../schema/flowpic';
import { FlowIcon } from './BrandIcons';
import { ContextMenu, type ContextMenuTarget } from './ContextMenu';
import { BatchToolbar } from './BatchToolbar';
import { Minimap } from './Minimap';

const MORPH_TRANSITION = {
  duration: 0.65,
  ease: [0.22, 1, 0.36, 1] as const,
};

const ACCENT_HEX: Record<
  NodeAccent,
  { border: string; strongBorder: string; focus: string; glow: string; tint: string; tintGroup: string; edge: string; edgeActive: string; pulse: string }
> = {
  neutral: {
    border: 'rgba(255,255,255,0.16)',
    strongBorder: 'rgba(255,255,255,0.40)',
    focus: 'rgba(255,255,255,0.92)',
    glow: 'rgba(255,255,255,0.28)',
    tint: 'transparent',
    tintGroup: 'rgba(255,255,255,0.015)',
    edge: 'rgba(255,255,255,0.22)',
    edgeActive: 'rgba(255,255,255,0.52)',
    pulse: '#f4f4f5',
  },
  sky: {
    border: 'rgba(56,189,248,0.58)',
    strongBorder: 'rgba(125,211,252,0.82)',
    focus: 'rgba(125,211,252,0.96)',
    glow: 'rgba(56,189,248,0.42)',
    tint: 'rgba(56,189,248,0.14)',
    tintGroup: 'rgba(56,189,248,0.065)',
    edge: 'rgba(125,211,252,0.38)',
    edgeActive: 'rgba(125,211,252,0.82)',
    pulse: '#7dd3fc',
  },
  emerald: {
    border: 'rgba(52,211,153,0.58)',
    strongBorder: 'rgba(110,231,183,0.82)',
    focus: 'rgba(110,231,183,0.96)',
    glow: 'rgba(16,185,129,0.42)',
    tint: 'rgba(16,185,129,0.14)',
    tintGroup: 'rgba(16,185,129,0.065)',
    edge: 'rgba(110,231,183,0.38)',
    edgeActive: 'rgba(110,231,183,0.82)',
    pulse: '#6ee7b7',
  },
  amber: {
    border: 'rgba(251,191,36,0.58)',
    strongBorder: 'rgba(252,211,77,0.82)',
    focus: 'rgba(252,211,77,0.96)',
    glow: 'rgba(245,158,11,0.42)',
    tint: 'rgba(245,158,11,0.14)',
    tintGroup: 'rgba(245,158,11,0.065)',
    edge: 'rgba(252,211,77,0.38)',
    edgeActive: 'rgba(252,211,77,0.82)',
    pulse: '#fcd34d',
  },
  rose: {
    border: 'rgba(251,113,133,0.58)',
    strongBorder: 'rgba(253,164,175,0.82)',
    focus: 'rgba(253,164,175,0.96)',
    glow: 'rgba(244,63,94,0.42)',
    tint: 'rgba(244,63,94,0.14)',
    tintGroup: 'rgba(244,63,94,0.065)',
    edge: 'rgba(253,164,175,0.38)',
    edgeActive: 'rgba(253,164,175,0.82)',
    pulse: '#fda4af',
  },
  violet: {
    border: 'rgba(167,139,250,0.58)',
    strongBorder: 'rgba(196,181,253,0.82)',
    focus: 'rgba(196,181,253,0.96)',
    glow: 'rgba(139,92,246,0.44)',
    tint: 'rgba(139,92,246,0.15)',
    tintGroup: 'rgba(139,92,246,0.07)',
    edge: 'rgba(196,181,253,0.38)',
    edgeActive: 'rgba(196,181,253,0.82)',
    pulse: '#c4b5fd',
  },
};

const STATUS_DOT_CLS: Record<NodeStatus, string> = {
  none: '',
  online: 'bg-emerald-400/90 shadow-[0_0_6px_rgba(52,211,153,0.65)]',
  busy: 'bg-amber-400/90 shadow-[0_0_6px_rgba(251,191,36,0.65)] animate-pulse',
  error: 'bg-rose-400/90 shadow-[0_0_6px_rgba(251,113,133,0.7)] animate-pulse',
  idle: 'bg-zinc-500',
};

function getFrameInlineStyle(accent: NodeAccent, borderStyle: BorderStyle, isFocus: boolean, isGroup = false): React.CSSProperties {
  const pal = ACCENT_HEX[accent] ?? ACCENT_HEX.neutral;
  const isPatterned = borderStyle === 'dashed' || borderStyle === 'dotted' || borderStyle === 'double';
  const color =
    borderStyle === 'glow'
      ? pal.focus
      : isFocus
        ? pal.focus
        : isPatterned
          ? pal.strongBorder
          : pal.border;

  const cssBorderStyle: React.CSSProperties['borderStyle'] =
    borderStyle === 'dashed' ? 'dashed' : borderStyle === 'dotted' ? 'dotted' : 'solid';

  const borderWidth =
    borderStyle === 'dotted'
      ? '2.5px'
      : borderStyle === 'dashed' || borderStyle === 'double'
        ? '2px'
        : '1.5px';

  const baseShadow = isGroup
    ? 'none'
    : 'inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 18px rgba(0,0,0,0.42)';

  let boxShadow = baseShadow;
  if (borderStyle === 'double') {
    const innerColor = isFocus ? pal.focus : pal.strongBorder;
    boxShadow = `inset 0 0 0 3px #09090b, inset 0 0 0 5px ${innerColor}, 0 6px 24px rgba(0,0,0,0.48)`;
  } else if (borderStyle === 'glow') {
    boxShadow = `inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px ${pal.focus}, 0 0 18px ${pal.glow}, 0 0 38px ${pal.glow}, 0 8px 28px rgba(0,0,0,0.55)`;
  } else if (isFocus && !isGroup) {
    boxShadow = `inset 0 1px 0 rgba(255,255,255,0.1), 0 0 0 1px ${pal.glow}, 0 10px 34px rgba(0,0,0,0.62)`;
  }

  const style: React.CSSProperties = {
    borderColor: color,
    borderStyle: cssBorderStyle,
    borderWidth,
    boxShadow,
  };

  if (accent !== 'neutral') {
    if (isGroup) {
      style.backgroundColor = pal.tintGroup;
    } else {
      style.backgroundImage = `linear-gradient(135deg, ${pal.tint} 0%, rgba(19,19,22,0) 76%)`;
    }
  }

  return style;
}

interface StageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  spacePanActive: boolean;
  isNudging?: boolean;
}

interface WireDraft {
  fromId: string;
  fromPort: PortSide;
  startPt: Point;
  curPt: Point;
  hoverTargetId: string | null;
  hoverTargetPort: PortSide;
}

interface ReconnectDraft {
  edgeId: string;
  end: 'from' | 'to';
  anchorPt: Point;
  anchorPort: PortSide;
  curPt: Point;
  hoverTargetId: string | null;
  hoverTargetPort: PortSide;
}

const OPPOSITE_PORT: Record<PortSide, PortSide> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

interface SpacingRuler {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dist: number;
  axis: 'h' | 'v';
}

interface SnapGuides {
  x: number | null;
  y: number | null;
  spacings: SpacingRuler[];
}

interface MarqueeBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const Stage: React.FC<StageProps> = ({ stageRef, spacePanActive, isNudging = false }) => {
  const {
    doc,
    sceneIdx,
    mode,
    activeTool,
    spotlightBrush,
    spotlightBrushTarget,
    zenMode,
    inspectorTab,
    panX,
    panY,
    zoom,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    connectSourceId,
    setViewport,
    resetViewport,
    setActiveTool,
    toggleSpotlightBrush,
    setSpotlightBrushTarget,
    toggleZenMode,
    cycleNodeSpotlight,
    enterSubCanvas,
    select,
    toggleSelectNode,
    setSelectedNodeIds,
    updateNode,
    updateEdge,
    addNodeAt,
    addImageNode,
    createProject,
    moveOrResizeNode,
    moveNodesBatch,
    addEdge,
    addNodeAndConnect,
    reconnectEdge,
    cloneNodesAtOffsets,
    handleConnectClick,
    showAllHiddenNodesInScene,
    notify,
  } = useFlowStore();
  const { t } = useI18n();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const justFinishedDragRef = useRef(false);
  const suppressNextContextMenuRef = useRef(false);
  const [baseScale, setBaseScale] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [draggingIds, setDraggingIds] = useState<Set<string>>(new Set());
  const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineSub, setInlineSub] = useState('');
  const [editingEdge, setEditingEdge] = useState<{ id: string; x: number; y: number } | null>(null);
  const [inlineEdgeLabel, setInlineEdgeLabel] = useState('');
  const [fileDragActive, setFileDragActive] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIdx, setFindIdx] = useState(0);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const [laserOn, setLaserOn] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [canvasBg, setCanvasBg] = useState<'dots' | 'grid' | 'solid'>(() => {
    try {
      const v = localStorage.getItem('flowpic_canvas_bg');
      if (v === 'grid' || v === 'solid' || v === 'dots') return v;
    } catch {
      // ignore
    }
    return 'dots';
  });

  useEffect(() => {
    const onBg = (e: Event) => {
      const val = (e as CustomEvent<'dots' | 'grid' | 'solid'>).detail;
      if (val === 'dots' || val === 'grid' || val === 'solid') setCanvasBg(val);
    };
    window.addEventListener('flowpic:bg-change', onBg);
    return () => window.removeEventListener('flowpic:bg-change', onBg);
  }, []);

  // Ctrl+F in-canvas node finder & L present-mode laser pointer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        requestAnimationFrame(() => {
          findInputRef.current?.focus();
          findInputRef.current?.select();
        });
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mode === 'present' && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setLaserOn((prev) => {
          const next = !prev;
          window.dispatchEvent(new CustomEvent('flowpic:laser-sync', { detail: next }));
          return next;
        });
      }
    };
    const onToggleLaser = () => {
      setLaserOn((prev) => {
        const next = !prev;
        window.dispatchEvent(new CustomEvent('flowpic:laser-sync', { detail: next }));
        return next;
      });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('flowpic:toggle-laser', onToggleLaser);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('flowpic:toggle-laser', onToggleLaser);
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'present' && laserOn) {
      setLaserOn(false);
      setLaserPos(null);
      window.dispatchEvent(new CustomEvent('flowpic:laser-sync', { detail: false }));
    }
  }, [mode, laserOn]);
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null);
  const [reconnectDraft, setReconnectDraft] = useState<ReconnectDraft | null>(null);
  const [guides, setGuides] = useState<SnapGuides>({ x: null, y: null, spacings: [] });
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const scenesEnabled = doc.enableScenes !== false;
  const isHandMode = activeTool === 'hand' || spacePanActive;

  useEffect(() => {
    const update = () => {
      const el = viewportRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const availW = Math.max(320, r.width - 28);
      const availH = Math.max(260, r.height - 120);
      setBaseScale(Math.min(availW / STAGE_W, availH / STAGE_H, 1.18));
    };
    update();
    const ro = new ResizeObserver(update);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [mode]);

  const effectiveScale = baseScale * zoom;

  const effectiveNodes = useMemo(
    () => doc.nodes.map((n) => resolveEffectiveNode(n, scene, scenesEnabled)),
    [doc.nodes, scene, scenesEnabled]
  );

  const effMap = useMemo(() => {
    const m = new Map<string, EffectiveNode>();
    effectiveNodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [effectiveNodes]);

  const findMatches = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!findOpen || !q) return [] as EffectiveNode[];
    return effectiveNodes.filter(
      (n) =>
        n.vis !== 'hidden' &&
        (n.title.toLowerCase().includes(q) ||
          (n.subtitle ?? '').toLowerCase().includes(q) ||
          (n.badge ?? '').toLowerCase().includes(q))
    );
  }, [findOpen, findQuery, effectiveNodes]);

  const findMatchIds = useMemo(() => new Set(findMatches.map((n) => n.id)), [findMatches]);

  const jumpToFindMatch = (idx: number) => {
    if (findMatches.length === 0) return;
    const safeIdx = ((idx % findMatches.length) + findMatches.length) % findMatches.length;
    setFindIdx(safeIdx);
    const target = findMatches[safeIdx];
    const nextZoom = Math.max(zoom, 1);
    const cx = target.x + target.w / 2;
    const cy = target.y + target.h / 2;
    setViewport((STAGE_W / 2 - cx) * nextZoom, (STAGE_H / 2 - cy) * nextZoom, nextZoom);
    if (mode === 'edit') select('node', target.id);
  };

  const camera = useMemo(() => {
    if (mode === 'edit' || !scenesEnabled) return { scale: 1, tx: 0, ty: 0 };
    return resolveSceneCamera(effectiveNodes, scene);
  }, [effectiveNodes, scene, mode, scenesEnabled]);

  const renderedEdges = useMemo(() => {
    const allEdges: FlowEdge[] = scenesEnabled ? [...doc.edges, ...(scene.extraEdges ?? [])] : doc.edges;
    // Detect parallel / bidirectional edges between the same pair of nodes so ports & labels don't overlap
    const pairGroups = new Map<string, number[]>();
    allEdges.forEach((edge, idx) => {
      const pairKey = [edge.from, edge.to].sort().join('::');
      const list = pairGroups.get(pairKey) ?? [];
      list.push(idx);
      pairGroups.set(pairKey, list);
    });

    return allEdges
      .map((edge, idx) => {
        const nFrom = effMap.get(edge.from);
        const nTo = effMap.get(edge.to);
        if (!nFrom || !nTo || nFrom.vis === 'hidden' || nTo.vis === 'hidden') return null;
        const isDim = nFrom.vis === 'dim' || nTo.vis === 'dim';
        const isFocus = (nFrom.vis === 'focus' || nTo.vis === 'focus') && !isDim;

        const pairKey = [edge.from, edge.to].sort().join('::');
        const siblings = pairGroups.get(pairKey) ?? [idx];
        const slot = siblings.indexOf(idx);
        const count = siblings.length;
        const step = count === 2 ? 0.3 : 0.22;
        const autoOffset = count > 1 ? Math.max(0.2, Math.min(0.8, 0.5 + (slot - (count - 1) / 2) * step)) : 0.5;
        const fromOff = typeof edge.fromOffset === 'number' ? edge.fromOffset : autoOffset;
        const toOff = typeof edge.toOffset === 'number' ? edge.toOffset : autoOffset;

        const p1 = getPortCoord(nFrom, edge.fromPort ?? 'bottom', fromOff);
        const p2 = getPortCoord(nTo, edge.toPort ?? 'top', toOff);
        const d = buildEdgePath(p1, p2, edge.fromPort ?? 'bottom', edge.toPort ?? 'top', edge.curve ?? 'orthogonal');
        const hasOverrides = Boolean(scene.overrides && Object.keys(scene.overrides).length > 0);
        const labelNudge = count > 1 ? (slot - (count - 1) / 2) * 18 : 0;
        const isMostlyHoriz = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
        const lx =
          typeof edge.labelX === 'number' && !hasOverrides
            ? edge.labelX
            : (p1.x + p2.x) / 2 + (isMostlyHoriz ? 0 : labelNudge);
        const ly =
          typeof edge.labelY === 'number' && !hasOverrides
            ? edge.labelY
            : (p1.y + p2.y) / 2 + (isMostlyHoriz ? labelNudge : 0);
        return { edge, idx, p1, p2, d, lx, ly, isDim, isFocus };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [doc.edges, scene, effMap, scenesEnabled]);

  useEffect(() => {
    let rafId = 0;
    const tick = (ts: number) => {
      const svg = svgRef.current;
      if (svg) {
        const cycle = (ts % 2200) / 2200;
        renderedEdges.forEach(({ edge, idx, isDim }) => {
          if (isDim || edge.pulse === false) return;
          const pathEl = svg.querySelector<SVGPathElement>(`#fp-edge-path-${idx}`);
          const dotEl = svg.querySelector<SVGCircleElement>(`#fp-edge-pulse-${idx}`);
          if (pathEl && dotEl) {
            const len = pathEl.getTotalLength();
            if (len > 4) {
              const t = (cycle + ((idx * 0.23) % 1)) % 1;
              const pt = pathEl.getPointAtLength(t * len);
              dotEl.setAttribute('cx', pt.x.toFixed(1));
              dotEl.setAttribute('cy', pt.y.toFixed(1));
              const fade = t < 0.12 ? t / 0.12 : t > 0.88 ? (1 - t) / 0.12 : 1;
              dotEl.setAttribute('opacity', (fade * 0.92).toFixed(2));
            }
          }
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [renderedEdges]);

  const clientToStage = (clientX: number, clientY: number): Point => {
    const stageEl = stageRef.current;
    if (!stageEl) return { x: 640, y: 280 };
    const rect = stageEl.getBoundingClientRect();
    return {
      x: Math.round((clientX - rect.left) / effectiveScale),
      y: Math.round((clientY - rect.top) / effectiveScale),
    };
  };

  // Infinite Canvas Wheel Zoom (centered around cursor, accounting for -24px vertical stage offset)
  const handleWheel = (e: React.WheelEvent) => {
    const vp = viewportRef.current;
    if (!vp) return;
    if (e.deltaY === 0) {
      if (e.deltaX !== 0) {
        setViewport(panX - e.deltaX, panY, zoom);
      }
      return;
    }
    const rect = vp.getBoundingClientRect();
    const cursorX = e.clientX - rect.left - rect.width / 2;
    const cursorY = e.clientY - rect.top - (rect.height / 2 - 24);

    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Math.max(0.2, Math.min(3.0, Number((zoom * factor).toFixed(3))));
    const ratio = nextZoom / zoom;
    const nextPanX = cursorX - (cursorX - panX) * ratio;
    const nextPanY = cursorY - (cursorY - panY) * ratio;
    setViewport(nextPanX, nextPanY, nextZoom);
  };

  // Infinite Canvas Panning (Hand tool, Spacebar hold, or Middle-Mouse button hold) OR Marquee Selection
  const handleViewportPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);

    // Middle mouse button hold OR Hand mode => pan infinite canvas with grabbing hand cursor!
    if (e.button === 1 || (e.button === 0 && isHandMode)) {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origPanX = panX;
      const origPanY = panY;
      setIsPanning(true);
      document.body.style.cursor = 'grabbing';

      const onMove = (ev: PointerEvent) => {
        setViewport(origPanX + (ev.clientX - startX), origPanY + (ev.clientY - startY), zoom);
      };

      const onUp = () => {
        setIsPanning(false);
        document.body.style.cursor = '';
        justFinishedDragRef.current = true;
        setTimeout(() => { justFinishedDragRef.current = false; }, 50);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }

    // Right-click drag panning (tldraw / Excalidraw style): static right-click still opens context menu
    if (e.button === 2) {
      const startX = e.clientX;
      const startY = e.clientY;
      const origPanX = panX;
      const origPanY = panY;
      let dragged = false;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragged && Math.hypot(dx, dy) < 5) return;
        if (!dragged) {
          dragged = true;
          suppressNextContextMenuRef.current = true;
          setIsPanning(true);
          document.body.style.cursor = 'grabbing';
        }
        setViewport(origPanX + dx, origPanY + dy, zoom);
      };

      const onUp = () => {
        if (dragged) {
          setIsPanning(false);
          document.body.style.cursor = '';
          justFinishedDragRef.current = true;
          setTimeout(() => { justFinishedDragRef.current = false; }, 60);
          setTimeout(() => { suppressNextContextMenuRef.current = false; }, 120);
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }

    // Marquee selection on empty canvas in Edit + Select mode
    if (mode !== 'edit' || e.button !== 0 || connectMode || spotlightBrush) return;
    const startPt = clientToStage(e.clientX, e.clientY);
    let active = false;

    const onMove = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      if (!active && Math.hypot(curPt.x - startPt.x, curPt.y - startPt.y) < 6) return;
      active = true;
      setMarquee({ x1: startPt.x, y1: startPt.y, x2: curPt.x, y2: curPt.y });
    };

    const onUp = (ev: PointerEvent) => {
      if (active) {
        const endPt = clientToStage(ev.clientX, ev.clientY);
        const minX = Math.min(startPt.x, endPt.x);
        const maxX = Math.max(startPt.x, endPt.x);
        const minY = Math.min(startPt.y, endPt.y);
        const maxY = Math.max(startPt.y, endPt.y);
        const hitIds = effectiveNodes
          .filter((n) => n.vis !== 'hidden' && n.type !== 'group' && n.x + n.w >= minX && n.x <= maxX && n.y + n.h >= minY && n.y <= maxY)
          .map((n) => n.id);
        setSelectedNodeIds(hitIds);
        justFinishedDragRef.current = true;
        setTimeout(() => { justFinishedDragRef.current = false; }, 50);
      }
      setMarquee(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const findMagneticTarget = (pt: Point, excludeId: string): EffectiveNode | null => {
    const margin = 20 / Math.max(0.25, zoom);
    const exact = effectiveNodes.filter(
      (n) => n.id !== excludeId && n.vis !== 'hidden' && pt.x >= n.x && pt.x <= n.x + n.w && pt.y >= n.y && pt.y <= n.y + n.h
    );
    if (exact.length > 0) return exact.find((c) => c.type !== 'group') ?? exact[0];
    const magnetic = effectiveNodes.filter(
      (n) =>
        n.id !== excludeId &&
        n.vis !== 'hidden' &&
        n.type !== 'group' &&
        pt.x >= n.x - margin &&
        pt.x <= n.x + n.w + margin &&
        pt.y >= n.y - margin &&
        pt.y <= n.y + n.h + margin
    );
    return magnetic[0] ?? null;
  };

  const pickNearestPort = (target: EffectiveNode, pt: Point): PortSide => {
    const dists: [PortSide, number][] = [
      ['top', Math.abs(pt.y - target.y)],
      ['bottom', Math.abs(pt.y - (target.y + target.h))],
      ['left', Math.abs(pt.x - target.x)],
      ['right', Math.abs(pt.x - (target.x + target.w))],
    ];
    dists.sort((a, b) => a[1] - b[1]);
    return dists[0][0];
  };

  const startPortWire = (e: React.PointerEvent, node: EffectiveNode, port: PortSide) => {
    if (mode !== 'edit' || isHandMode || spotlightBrush || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);

    const startPt = getPortCoord(node, port, 0.5);
    setWireDraft({ fromId: node.id, fromPort: port, startPt, curPt: startPt, hoverTargetId: null, hoverTargetPort: OPPOSITE_PORT[port] });

    const onMove = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findMagneticTarget(curPt, node.id);
      const targetPort = target ? pickNearestPort(target, curPt) : OPPOSITE_PORT[port];
      setWireDraft({ fromId: node.id, fromPort: port, startPt, curPt, hoverTargetId: target?.id ?? null, hoverTargetPort: targetPort });
    };

    const onUp = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findMagneticTarget(curPt, node.id);
      if (target) {
        addEdge(node.id, target.id, port, pickNearestPort(target, curPt));
      } else if (Math.hypot(curPt.x - startPt.x, curPt.y - startPt.y) > 40) {
        // React Flow style: drop edge on empty canvas to spawn and connect a new node
        addNodeAndConnect(node.id, port, curPt.x, curPt.y);
      }
      setWireDraft(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startEdgeReconnect = (
    e: React.PointerEvent,
    edge: FlowEdge,
    end: 'from' | 'to',
    anchorPt: Point,
    anchorPort: PortSide
  ) => {
    if (mode !== 'edit' || isHandMode || spotlightBrush || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);

    const excludeId = end === 'from' ? edge.to : edge.from;
    const initPt = clientToStage(e.clientX, e.clientY);
    setReconnectDraft({ edgeId: edge.id, end, anchorPt, anchorPort, curPt: initPt, hoverTargetId: null, hoverTargetPort: OPPOSITE_PORT[anchorPort] });

    const onMove = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findMagneticTarget(curPt, excludeId);
      const targetPort = target ? pickNearestPort(target, curPt) : OPPOSITE_PORT[anchorPort];
      setReconnectDraft({ edgeId: edge.id, end, anchorPt, anchorPort, curPt, hoverTargetId: target?.id ?? null, hoverTargetPort: targetPort });
    };

    const onUp = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findMagneticTarget(curPt, excludeId);
      if (target) {
        reconnectEdge(edge.id, end, target.id, pickNearestPort(target, curPt));
      }
      setReconnectDraft(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startNodeInteraction = (e: React.PointerEvent, node: EffectiveNode, isResize: boolean) => {
    if (isHandMode) return; // Let Hand tool pan the infinite canvas even when pointer starts on a node!
    if (mode !== 'edit' || e.button !== 0 || editingNodeId === node.id) return;
    e.stopPropagation();
    setContextMenu(null);

    if (connectMode) {
      handleConnectClick(node.id);
      return;
    }

    if (spotlightBrush && scenesEnabled) {
      cycleNodeSpotlight(node.id);
      return;
    }

    if (e.shiftKey && !isResize) {
      toggleSelectNode(node.id);
      return;
    }

    const isPartOfBatch = !isResize && selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id);
    if (!isPartOfBatch) select('node', node.id);

    const isAltClone = e.altKey && !isResize;
    let activeIds = isPartOfBatch ? selectedNodeIds : [node.id];

    // Figma / tldraw Group Frame rule: dragging a group frame co-moves all enclosed non-locked children
    // (hold Ctrl/Cmd while starting drag to move only the group frame itself)
    if (!isResize && !isAltClone && node.type === 'group' && !(e.ctrlKey || e.metaKey)) {
      const enclosed = effectiveNodes
        .filter((n) => {
          if (n.id === node.id || n.type === 'group' || n.vis === 'hidden' || n.locked) return false;
          const cx = n.x + n.w / 2;
          const cy = n.y + n.h / 2;
          return cx >= node.x && cx <= node.x + node.w && cy >= node.y && cy <= node.y + node.h;
        })
        .map((n) => n.id);
      activeIds = Array.from(new Set([...activeIds, ...enclosed]));
    }

    if (!isAltClone) {
      activeIds = activeIds.filter((id) => !effMap.get(id)?.locked);
      if (activeIds.length === 0) {
        if (isResize || node.locked) notify(t('节点已锁定（Ctrl+Shift+L 解锁）', 'Node is locked (Ctrl+Shift+L to unlock)'));
        return;
      }
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const origRects = new Map<string, { x: number; y: number; w: number; h: number }>();
    activeIds.forEach((id) => {
      const n = effMap.get(id);
      if (n) origRects.set(id, { x: n.x, y: n.y, w: n.w, h: n.h });
    });

    let moved = false;
    let pausedHistory = false;
    let activeSet = new Set(activeIds);
    let others = effectiveNodes.filter((n) => !activeSet.has(n.id) && n.vis !== 'hidden' && n.type !== 'group');
    let primaryNodeId = activeIds[0];

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!moved && Math.hypot(rawDx, rawDy) < 3) return;
      const isFirstMove = !moved;
      if (isFirstMove) {
        moved = true;
        if (isAltClone) {
          const clonedIds = cloneNodesAtOffsets(activeIds, 0, 0);
          // Pause zundo right after the clone snapshot so cloning + dragging collapses into 1 Undo step
          if (!pausedHistory) {
            useFlowStore.temporal.getState().pause();
            pausedHistory = true;
          }
          if (clonedIds.length === activeIds.length) {
            const nextRects = new Map<string, { x: number; y: number; w: number; h: number }>();
            clonedIds.forEach((cid, i) => {
              const prev = origRects.get(activeIds[i]);
              if (prev) nextRects.set(cid, prev);
            });
            origRects.clear();
            nextRects.forEach((v, k) => origRects.set(k, v));
            activeIds = clonedIds;
            primaryNodeId = clonedIds[0];
            activeSet = new Set(clonedIds);
            others = effectiveNodes.filter((n) => n.vis !== 'hidden' && n.type !== 'group');
          }
        }
        setDraggingIds(new Set(activeIds));
      }
      const dx = rawDx / effectiveScale;
      const dy = rawDy / effectiveScale;
      const bypassSnap = ev.ctrlKey || ev.metaKey;
      const snapThreshold = 8 / Math.max(0.25, zoom);

      if (isResize) {
        const orig = origRects.get(primaryNodeId);
        if (!orig) return;
        moveOrResizeNode(primaryNodeId, {
          w: Math.max(80, bypassSnap ? Math.round(orig.w + dx) : Math.round((orig.w + dx) / 8) * 8),
          h: Math.max(32, bypassSnap ? Math.round(orig.h + dy) : Math.round((orig.h + dy) / 8) * 8),
        });
      } else if (activeIds.length > 1) {
        const snapDx = bypassSnap ? Math.round(dx) : Math.round(dx / 8) * 8;
        const snapDy = bypassSnap ? Math.round(dy) : Math.round(dy / 8) * 8;
        const moves: Record<string, { x: number; y: number }> = {};
        activeIds.forEach((id) => {
          const orig = origRects.get(id);
          if (orig) moves[id] = { x: orig.x + snapDx, y: orig.y + snapDy };
        });
        moveNodesBatch(moves);
      } else {
        const orig = origRects.get(primaryNodeId);
        if (!orig) return;
        let nx = bypassSnap ? Math.round(orig.x + dx) : Math.round((orig.x + dx) / 8) * 8;
        let ny = bypassSnap ? Math.round(orig.y + dy) : Math.round((orig.y + dy) / 8) * 8;
        let snapX: number | null = null;
        let snapY: number | null = null;
        const myCx = nx + orig.w / 2;
        const myCy = ny + orig.h / 2;

        if (!bypassSnap) {
          for (const o of others) {
            const oCx = o.x + o.w / 2;
            const oCy = o.y + o.h / 2;
            if (Math.abs(myCx - oCx) <= snapThreshold) { nx = Math.round(oCx - orig.w / 2); snapX = oCx; }
            else if (Math.abs(nx - o.x) <= snapThreshold) { nx = o.x; snapX = o.x; }
            else if (Math.abs(nx + orig.w - (o.x + o.w)) <= snapThreshold) { nx = o.x + o.w - orig.w; snapX = o.x + o.w; }
            if (Math.abs(myCy - oCy) <= snapThreshold) { ny = Math.round(oCy - orig.h / 2); snapY = oCy; }
            else if (Math.abs(ny - o.y) <= snapThreshold) { ny = o.y; snapY = o.y; }
            else if (Math.abs(ny + orig.h - (o.y + o.h)) <= snapThreshold) { ny = o.y + o.h - orig.h; snapY = o.y + o.h; }
          }
        }

        // Compute nearest horizontal & vertical spacing rulers (Figma-style px indicators)
        const spacings: SpacingRuler[] = [];
        let bestH: SpacingRuler | null = null;
        let bestV: SpacingRuler | null = null;
        for (const o of others) {
          const yOverlap = Math.min(ny + orig.h, o.y + o.h) - Math.max(ny, o.y);
          if (yOverlap > 8) {
            const midY = (Math.max(ny, o.y) + Math.min(ny + orig.h, o.y + o.h)) / 2;
            const gapR = o.x - (nx + orig.w);
            const gapL = nx - (o.x + o.w);
            if (gapR > 4 && gapR <= 240 && (!bestH || gapR < bestH.dist)) {
              bestH = { x1: nx + orig.w, y1: midY, x2: o.x, y2: midY, dist: Math.round(gapR), axis: 'h' };
            } else if (gapL > 4 && gapL <= 240 && (!bestH || gapL < bestH.dist)) {
              bestH = { x1: o.x + o.w, y1: midY, x2: nx, y2: midY, dist: Math.round(gapL), axis: 'h' };
            }
          }
          const xOverlap = Math.min(nx + orig.w, o.x + o.w) - Math.max(nx, o.x);
          if (xOverlap > 8) {
            const midX = (Math.max(nx, o.x) + Math.min(nx + orig.w, o.x + o.w)) / 2;
            const gapB = o.y - (ny + orig.h);
            const gapT = ny - (o.y + o.h);
            if (gapB > 4 && gapB <= 240 && (!bestV || gapB < bestV.dist)) {
              bestV = { x1: midX, y1: ny + orig.h, x2: midX, y2: o.y, dist: Math.round(gapB), axis: 'v' };
            } else if (gapT > 4 && gapT <= 240 && (!bestV || gapT < bestV.dist)) {
              bestV = { x1: midX, y1: o.y + o.h, x2: midX, y2: ny, dist: Math.round(gapT), axis: 'v' };
            }
          }
        }
        if (bestH) spacings.push(bestH);
        if (bestV) spacings.push(bestV);

        setGuides({ x: snapX, y: snapY, spacings });
        moveOrResizeNode(primaryNodeId, { x: nx, y: ny });

        // Highlight target group frame when dragging a non-group node into it
        if (node.type !== 'group') {
          const hitGroup = effectiveNodes.find(
            (g) =>
              g.type === 'group' &&
              g.vis !== 'hidden' &&
              myCx >= g.x &&
              myCx <= g.x + g.w &&
              myCy >= g.y &&
              myCy <= g.y + g.h
          );
          setDropTargetGroupId(hitGroup?.id ?? null);
        }
      }

      // Pause zundo after recording the initial pre-drag snapshot so the whole drag collapses to 1 undo step
      if (isFirstMove && !pausedHistory) {
        useFlowStore.temporal.getState().pause();
        pausedHistory = true;
      }
    };

    const onUp = () => {
      if (pausedHistory) {
        useFlowStore.temporal.getState().resume();
        pausedHistory = false;
      }
      if (moved) {
        setDraggingIds(new Set());
        setDropTargetGroupId(null);
        setGuides({ x: null, y: null, spacings: [] });
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const commitInlineEdit = () => {
    if (!editingNodeId) return;
    if (inlineTitle.trim()) {
      updateNode(editingNodeId, { title: inlineTitle.trim(), subtitle: inlineSub.trim() || undefined });
    }
    setEditingNodeId(null);
  };

  const commitInlineEdgeEdit = () => {
    if (!editingEdge) return;
    updateEdge(editingEdge.id, { label: inlineEdgeLabel.trim() || undefined });
    setEditingEdge(null);
  };

  const renderInlineInputs = (compact = false) => (
    <div className="flex flex-col gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
      <input
        autoFocus
        value={inlineTitle}
        onChange={(e) => setInlineTitle(e.target.value)}
        onBlur={compact ? commitInlineEdit : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitInlineEdit();
          if (e.key === 'Escape') setEditingNodeId(null);
        }}
        className="w-full bg-zinc-900 border border-sky-400 rounded px-1.5 py-0.5 text-xs font-semibold text-white outline-none"
      />
      {!compact && (
        <input
          value={inlineSub}
          onChange={(e) => setInlineSub(e.target.value)}
          onBlur={commitInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitInlineEdit();
            if (e.key === 'Escape') setEditingNodeId(null);
          }}
          placeholder="副标题（可选）"
          className="w-full bg-zinc-900 border border-white/15 rounded px-1.5 py-0.5 text-[10.5px] text-zinc-300 outline-none"
        />
      )}
    </div>
  );

  // Seamless infinite background tied to panX, panY, zoom & canvasBg preference
  const dotSpacing = Math.max(10, 24 * zoom);
  const gridStyle: React.CSSProperties =
    canvasBg === 'solid'
      ? { backgroundColor: '#09090b' }
      : canvasBg === 'grid'
        ? {
            backgroundColor: '#09090b',
            backgroundImage:
              'linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px)',
            backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
            backgroundPosition: `${panX}px ${panY}px`,
          }
        : {
            backgroundColor: '#09090b',
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.085) 1px, transparent 1px)',
            backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
            backgroundPosition: `${panX}px ${panY}px`,
          };

  return (
    <section
      ref={viewportRef}
      style={gridStyle}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault(); // Block browser native middle-click autoscroll
      }}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={(e) => {
        if (mode === 'present' && laserOn) {
          const rect = e.currentTarget.getBoundingClientRect();
          setLaserPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }
      }}
      onPointerLeave={() => {
        if (laserPos) setLaserPos(null);
      }}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (mode === 'edit' && e.dataTransfer.types.includes('application/flowpic-node-type')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          return;
        }
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!fileDragActive) setFileDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (fileDragActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFileDragActive(false);
        }
      }}
      onDrop={(e) => {
        setFileDragActive(false);
        const type = e.dataTransfer.getData('application/flowpic-node-type') as NodeType;
        if (type && mode === 'edit') {
          e.preventDefault();
          const pt = clientToStage(e.clientX, e.clientY);
          addNodeAt(type, pt.x, pt.y);
          return;
        }
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length === 0) return;
        e.preventDefault();
        const file = files[0];
        const lower = file.name.toLowerCase();
        if (file.type.startsWith('image/')) {
          compressImageFile(file)
            .then((url) => addImageNode(url, file.name.replace(/\.[^.]+$/, '') || '导入图片'))
            .catch(() => notify('读取拖入图片失败'));
          return;
        }
        if (lower.endsWith('.json')) {
          void file.text().then((txt) => {
            const parsed = parseFlowPicJSON(txt);
            if (!parsed.ok) notify(parsed.error);
            else {
              createProject('blank', parsed.data);
              notify(`已导入项目：${parsed.data.title}`);
            }
          });
          return;
        }
        if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
          void file.text().then((txt) => {
            const res = parseMermaidToFlowPic(txt, file.name.replace(/\.[^.]+$/, '') || 'Mermaid Diagram');
            if (!res.ok) notify(res.error);
            else {
              createProject('blank', res.doc);
              notify(`已从 ${file.name} 导入 Mermaid 架构图`);
            }
          });
          return;
        }
        notify('支持拖入图片 (PNG/JPG/WebP)、.flowpic.json 或 .mmd 文件');
      }}
      onClick={() => {
        if (justFinishedDragRef.current) return;
        setContextMenu(null);
        if (editingNodeId) commitInlineEdit();
        if (editingEdge) commitInlineEdgeEdit();
        if (mode === 'edit' && !isHandMode) select(null, null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (suppressNextContextMenuRef.current) {
          suppressNextContextMenuRef.current = false;
          return;
        }
        const pt = clientToStage(e.clientX, e.clientY);
        setContextMenu({ kind: 'canvas', clientX: e.clientX, clientY: e.clientY, stageX: pt.x, stageY: pt.y });
      }}
      className={`relative flex-1 overflow-hidden flex items-center justify-center select-none ${
        isPanning ? 'cursor-grabbing' : isHandMode ? 'cursor-grab' : 'cursor-default'
      }`}
    >
      <BatchToolbar />
      {scenesEnabled && mode === 'edit' && !spotlightBrush && !zenMode && !findOpen && (() => {
        const hiddenCount = effectiveNodes.filter((n) => n.vis === 'hidden').length;
        if (hiddenCount === 0) return null;
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="absolute top-3.5 right-4 z-35 inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-[#1a1510]/95 px-3 py-1.5 text-xs text-amber-100 shadow-2xl backdrop-blur-xl"
          >
            <Eye size={13} className="text-amber-300" />
            <span className="text-[11px] tabular-nums">
              {t(`本镜已隐藏 ${hiddenCount} 个节点`, `${hiddenCount} hidden node(s) in scene`)}
            </span>
            <button
              type="button"
              onClick={showAllHiddenNodesInScene}
              className="rounded-full bg-amber-300/20 border border-amber-300/40 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-100 hover:bg-amber-300 hover:text-[#09090b] transition-colors cursor-pointer"
            >
              {t('全部取消隐藏', 'Unhide All')}
            </button>
          </div>
        );
      })()}
      {spotlightBrush && scenesEnabled && mode === 'edit' && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="absolute top-3.5 left-1/2 -translate-x-1/2 z-35 inline-flex items-center gap-2 rounded-full border border-sky-400/45 bg-[#101826]/95 px-3 py-1.5 text-xs text-sky-100 shadow-2xl backdrop-blur-xl"
        >
          <span className="text-[11px] text-sky-300 font-medium pl-1">{t('聚光笔刷', 'Spotlight Brush')}</span>
          <div className="inline-flex items-center rounded-full border border-white/10 bg-black/40 p-0.5 gap-0.5">
            {([
              ['toggle', t('切换主角', 'Toggle')],
              ['focus', t('刷为主角', 'Focus')],
              ['context', t('刷为常规', 'Normal')],
              ['dim', t('刷为弱化', 'Dim')],
              ['hidden', t('刷为隐藏', 'Hide')],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSpotlightBrushTarget(val)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] transition-colors cursor-pointer ${
                  spotlightBrushTarget === val ? 'bg-white text-[#09090b] font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleSpotlightBrush}
            className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] text-white hover:bg-white/20 cursor-pointer"
          >
            {t('完成 (Esc)', 'Done (Esc)')}
          </button>
        </div>
      )}

      {zenMode && mode === 'edit' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleZenMode();
          }}
          className="absolute top-3.5 right-4 z-35 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#121216]/92 px-3 py-1.5 text-[11.5px] text-zinc-200 hover:bg-white hover:text-[#09090b] shadow-xl backdrop-blur-xl transition-colors cursor-pointer"
        >
          <Minimize2 size={12} /> {t('退出禅模式 (Alt+Z)', 'Exit Zen (Alt+Z)')}
        </button>
      )}

      {connectMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-4 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
          连线模式：点击起点节点，再点击终点节点完成连线（Esc 退出）
        </div>
      )}

      <div
        ref={stageRef}
        className="relative origin-center"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `translate(${panX.toFixed(1)}px, ${(panY - 24).toFixed(1)}px) scale(${effectiveScale.toFixed(4)})`,
        }}
      >
        <motion.div
          className="absolute inset-0 origin-[640px_280px]"
          animate={{ x: camera.tx, y: camera.ty, scale: camera.scale }}
          transition={MORPH_TRANSITION}
        >
          {/* Infinite SVG Layer (overflow-visible allows coordinates anywhere in -inf..+inf) */}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
            className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-10"
          >
            <defs>
              <filter id="fpPulseGlow" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {(Object.keys(ACCENT_HEX) as NodeAccent[]).map((colorKey) => {
                const stroke = ACCENT_HEX[colorKey].pulse;
                return (
                  <React.Fragment key={colorKey}>
                    <marker id={`arrow-${colorKey}`} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 2 2 L 7.5 5 L 2 8" fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </marker>
                    <marker id={`diamond-${colorKey}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                      <path d="M 5 1.5 L 8.5 5 L 5 8.5 L 1.5 5 z" fill="#09090b" stroke={stroke} strokeWidth="1.35" />
                    </marker>
                  </React.Fragment>
                );
              })}
            </defs>

            {guides.x !== null && (
              <line x1={guides.x} y1={-4000} x2={guides.x} y2={4000} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}
            {guides.y !== null && (
              <line x1={-4000} y1={guides.y} x2={4000} y2={guides.y} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}
            {guides.spacings.map((sp, i) => {
              const mx = (sp.x1 + sp.x2) / 2;
              const my = (sp.y1 + sp.y2) / 2;
              return (
                <g key={`sp-${i}`}>
                  <line x1={sp.x1} y1={sp.y1} x2={sp.x2} y2={sp.y2} stroke="rgba(56,189,248,0.75)" strokeWidth={1} />
                  {sp.axis === 'h' ? (
                    <>
                      <line x1={sp.x1} y1={sp.y1 - 4} x2={sp.x1} y2={sp.y1 + 4} stroke="rgba(56,189,248,0.75)" strokeWidth={1} />
                      <line x1={sp.x2} y1={sp.y2 - 4} x2={sp.x2} y2={sp.y2 + 4} stroke="rgba(56,189,248,0.75)" strokeWidth={1} />
                    </>
                  ) : (
                    <>
                      <line x1={sp.x1 - 4} y1={sp.y1} x2={sp.x1 + 4} y2={sp.y1} stroke="rgba(56,189,248,0.75)" strokeWidth={1} />
                      <line x1={sp.x2 - 4} y1={sp.y2} x2={sp.x2 + 4} y2={sp.y2} stroke="rgba(56,189,248,0.75)" strokeWidth={1} />
                    </>
                  )}
                  <rect x={mx - 19} y={my - 8} width={38} height={16} rx={4} fill="#0c4a6e" stroke="rgba(56,189,248,0.7)" strokeWidth={0.8} />
                  <text x={mx} y={my} textAnchor="middle" dominantBaseline="central" fontSize={9.5} fontWeight={600} fill="#e0f2fe">
                    {sp.dist}px
                  </text>
                </g>
              );
            })}

            {renderedEdges.map(({ edge, idx, p1, p2, d, lx, ly, isDim, isFocus }) => {
              const isSelected = selectedType === 'edge' && selectedId === edge.id;
              const opacity = isDim ? 0.14 : isFocus ? 1 : 0.78;
              const colorKey: NodeAccent = edge.color ?? 'neutral';
              const pal = ACCENT_HEX[colorKey];
              const strokeColor = isSelected ? '#60a5fa' : isFocus ? pal.edgeActive : pal.edge;
              const strokeWidth = isSelected ? Math.max(2.1, (edge.strokeWidth ?? 1.3) + 0.55) : (edge.strokeWidth ?? 1.3);

              const stStyle = edge.strokeStyle ?? (edge.dashed ? 'dashed' : 'solid');
              const dashArray =
                stStyle === 'dashed' ? '5 4' : stStyle === 'dotted' ? '1.8 4' : stStyle === 'animated-dash' ? '6 6' : undefined;
              const markerStart = edge.markerStart ?? 'dot';
              const markerEnd = edge.markerEnd ?? 'dot';
              const estW = edge.label ? Math.max(54, edge.label.length * 7.2 + 16) : 0;

              return (
                <g key={edge.id} style={{ opacity, transition: 'opacity 0.45s ease' }}>
                  <path
                    id={`fp-edge-path-${idx}`}
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap={stStyle === 'dotted' ? 'round' : 'butt'}
                    strokeDasharray={dashArray}
                    className={stStyle === 'animated-dash' ? 'edge-animated-dash' : undefined}
                    markerStart={markerStart === 'arrow' ? `url(#arrow-${colorKey})` : markerStart === 'diamond' ? `url(#diamond-${colorKey})` : undefined}
                    markerEnd={markerEnd === 'arrow' ? `url(#arrow-${colorKey})` : markerEnd === 'diamond' ? `url(#diamond-${colorKey})` : undefined}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className={isHandMode ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setContextMenu(null);
                      if (mode === 'edit') select('edge', edge.id);
                    }}
                    onDoubleClick={(e) => {
                      if (mode !== 'edit' || isHandMode) return;
                      e.stopPropagation();
                      select('edge', edge.id);
                      setEditingEdge({ id: edge.id, x: lx, y: ly });
                      setInlineEdgeLabel(edge.label ?? '');
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      select('edge', edge.id);
                      setContextMenu({ kind: 'edge', clientX: e.clientX, clientY: e.clientY, edgeId: edge.id });
                    }}
                  />
                  {markerStart === 'dot' && (
                    <circle cx={p1.x} cy={p1.y} r={3.0} fill="#09090b" stroke={isFocus ? pal.pulse : 'rgba(255,255,255,0.52)'} strokeWidth={1.25} />
                  )}
                  {markerEnd === 'dot' && (
                    <circle cx={p2.x} cy={p2.y} r={3.0} fill="#09090b" stroke={isFocus ? pal.pulse : 'rgba(255,255,255,0.52)'} strokeWidth={1.25} />
                  )}
                  {!isDim && edge.pulse !== false && (
                    <circle id={`fp-edge-pulse-${idx}`} cx={p1.x} cy={p1.y} r={2.5} fill={pal.pulse} filter="url(#fpPulseGlow)" opacity={0.9} />
                  )}
                  {edge.label && editingEdge?.id !== edge.id && (
                    <g
                      className={isHandMode ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextMenu(null);
                        if (mode === 'edit') select('edge', edge.id);
                      }}
                      onDoubleClick={(e) => {
                        if (mode !== 'edit' || isHandMode) return;
                        e.stopPropagation();
                        select('edge', edge.id);
                        setEditingEdge({ id: edge.id, x: lx, y: ly });
                        setInlineEdgeLabel(edge.label ?? '');
                      }}
                    >
                      <rect x={lx - estW / 2} y={ly - 10} width={estW} height={20} rx={5} fill="rgba(9,9,11,0.88)" />
                      <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={500} fill={isFocus ? '#e4e4e7' : '#a1a1aa'}>
                        {edge.label}
                      </text>
                    </g>
                  )}
                  {isSelected && mode === 'edit' && !isHandMode && !spotlightBrush && (
                    <>
                      <circle
                        cx={p1.x}
                        cy={p1.y}
                        r={5.5}
                        fill="#09090b"
                        stroke="#7dd3fc"
                        strokeWidth={2}
                        className="pointer-events-auto cursor-grab"
                        onPointerDown={(ev) => startEdgeReconnect(ev, edge, 'from', p2, edge.toPort ?? 'top')}
                      />
                      <circle
                        cx={p2.x}
                        cy={p2.y}
                        r={5.5}
                        fill="#09090b"
                        stroke="#7dd3fc"
                        strokeWidth={2}
                        className="pointer-events-auto cursor-grab"
                        onPointerDown={(ev) => startEdgeReconnect(ev, edge, 'to', p1, edge.fromPort ?? 'bottom')}
                      />
                    </>
                  )}
                </g>
              );
            })}

            {wireDraft && (
              <g>
                <path d={buildEdgePath(wireDraft.startPt, wireDraft.curPt, wireDraft.fromPort, wireDraft.hoverTargetPort, 'orthogonal')} fill="none" stroke="#7dd3fc" strokeWidth={1.6} strokeDasharray="5 4" />
                <circle cx={wireDraft.curPt.x} cy={wireDraft.curPt.y} r={3.5} fill="#7dd3fc" />
              </g>
            )}

            {reconnectDraft && (
              <g>
                <path
                  d={
                    reconnectDraft.end === 'to'
                      ? buildEdgePath(reconnectDraft.anchorPt, reconnectDraft.curPt, reconnectDraft.anchorPort, reconnectDraft.hoverTargetPort, 'orthogonal')
                      : buildEdgePath(reconnectDraft.curPt, reconnectDraft.anchorPt, reconnectDraft.hoverTargetPort, reconnectDraft.anchorPort, 'orthogonal')
                  }
                  fill="none"
                  stroke="#7dd3fc"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
                <circle cx={reconnectDraft.curPt.x} cy={reconnectDraft.curPt.y} r={4} fill="#7dd3fc" />
              </g>
            )}

            {marquee && (
              <rect
                x={Math.min(marquee.x1, marquee.x2)}
                y={Math.min(marquee.y1, marquee.y2)}
                width={Math.abs(marquee.x2 - marquee.x1)}
                height={Math.abs(marquee.y2 - marquee.y1)}
                fill="rgba(125,211,252,0.08)"
                stroke="rgba(125,211,252,0.75)"
                strokeWidth={1.2}
                strokeDasharray="4 3"
                rx={6}
              />
            )}
          </svg>

          {/* Nodes Layer */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            {effectiveNodes.map((node) => {
              const isSelected = selectedNodeIds.includes(node.id) || (selectedType === 'node' && selectedId === node.id);
              const isFindMatch = findMatchIds.has(node.id);
              const isSource = connectMode && connectSourceId === node.id;
              const isWireHover = wireDraft?.hoverTargetId === node.id || reconnectDraft?.hoverTargetId === node.id;
              const isDragging = draggingIds.has(node.id);
              const isInlineEditing = editingNodeId === node.id;
              const isFocus = node.vis === 'focus';
              const showHiddenGhost = scenesEnabled && mode === 'edit' && (inspectorTab === 'scene' || spotlightBrush);
              const opacity =
                node.vis === 'hidden'
                  ? showHiddenGhost
                    ? 0.24
                    : 0
                  : node.vis === 'dim'
                    ? 0.14
                    : node.vis === 'context'
                      ? 0.78
                      : 1;

              const isDropTargetGroup = node.type === 'group' && dropTargetGroupId === node.id;
              const groupChildCount =
                node.type === 'group'
                  ? effectiveNodes.filter(
                      (c) =>
                        c.id !== node.id &&
                        c.type !== 'group' &&
                        c.vis !== 'hidden' &&
                        c.x + c.w / 2 >= node.x &&
                        c.x + c.w / 2 <= node.x + node.w &&
                        c.y + c.h / 2 >= node.y &&
                        c.y + c.h / 2 <= node.y + node.h
                    ).length
                  : 0;

              const baseRing = isWireHover || isDropTargetGroup
                ? 'ring-2 ring-sky-400/80 ring-offset-[3px] ring-offset-[#09090b]'
                : isSource
                  ? 'ring-2 ring-emerald-400/80 ring-offset-[3px] ring-offset-[#09090b]'
                  : isSelected && mode === 'edit' && !isNudging
                    ? 'ring-2 ring-sky-400/70 ring-offset-[3px] ring-offset-[#09090b]'
                    : isFindMatch
                      ? 'ring-2 ring-amber-400/90 ring-offset-[3px] ring-offset-[#09090b]'
                      : '';

              const frameStyle = getFrameInlineStyle(node.accent, node.borderStyle, isFocus, node.type === 'group');
              const pal = ACCENT_HEX[node.accent] ?? ACCENT_HEX.neutral;
              const isGroup = node.type === 'group';

              const handleNodeContextMenu = (e: React.MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                if (suppressNextContextMenuRef.current) {
                  suppressNextContextMenuRef.current = false;
                  return;
                }
                select('node', node.id);
                setContextMenu({ kind: 'node', clientX: e.clientX, clientY: e.clientY, nodeId: node.id });
              };

              return (
                <motion.div
                  key={node.id}
                  initial={false}
                  animate={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                    height: node.h,
                    opacity,
                    scale: node.vis === 'hidden' ? 0.96 : 1,
                  }}
                  transition={isDragging ? { duration: 0 } : MORPH_TRANSITION}
                  onPointerDown={isGroup ? undefined : (e) => startNodeInteraction(e, node, false)}
                  onClick={
                    isGroup
                      ? undefined
                      : (e) => {
                          if (isHandMode) return;
                          e.stopPropagation();
                          setContextMenu(null);
                        }
                  }
                  onDoubleClick={
                    isGroup
                      ? undefined
                      : (e) => {
                          if (isHandMode) return;
                          e.stopPropagation();
                          if (node.type === 'subcanvas' || node.subDoc) {
                            enterSubCanvas(node.id);
                            return;
                          }
                          if (mode !== 'edit') return;
                          setEditingNodeId(node.id);
                          setInlineTitle(node.title);
                          setInlineSub(node.subtitle ?? '');
                        }
                  }
                  onContextMenu={isGroup ? undefined : handleNodeContextMenu}
                  className={[
                    'group/node absolute',
                    isGroup || (node.vis === 'hidden' && !showHiddenGhost) ? 'pointer-events-none' : 'pointer-events-auto',
                    isGroup
                      ? ''
                      : isHandMode
                        ? 'cursor-grab'
                        : node.type === 'subcanvas'
                          ? 'cursor-pointer'
                          : mode === 'edit'
                            ? connectMode
                              ? 'cursor-crosshair'
                              : 'cursor-grab active:cursor-grabbing'
                            : '',
                    isGroup ? 'z-0 rounded-2xl' : node.type === 'grid-group' ? 'z-10' : 'z-20',
                    baseRing,
                  ].join(' ')}
                >
                  {node.locked && mode === 'edit' && (
                    <span
                      title="节点已锁定（Ctrl+Shift+L 解锁）"
                      className="pointer-events-none absolute -top-2.5 left-2 z-30 inline-flex items-center gap-0.5 rounded border border-white/15 bg-[#121216]/95 px-1.5 py-0.5 text-[9.5px] text-zinc-300 shadow"
                    >
                      <Lock size={9} />
                    </span>
                  )}

                  {scenesEnabled && mode === 'edit' && (inspectorTab === 'scene' || spotlightBrush) && (node.vis === 'focus' || node.vis === 'hidden') && (
                    <span
                      className={`pointer-events-none absolute -top-2.5 right-2 z-30 rounded px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide ${
                        node.vis === 'focus'
                          ? 'bg-white text-[#09090b] shadow'
                          : 'border border-red-400/40 bg-[#1a1012] text-red-300'
                      }`}
                    >
                      {node.vis === 'focus' ? t('主角', 'Focus') : t('本镜隐藏', 'Hidden')}
                    </span>
                  )}

                  {/* 1. Group Frame (Figma/tldraw click-through interior; drag via header pill or 8px border strips) */}
                  {node.type === 'group' && (
                    <div
                      style={frameStyle}
                      className={`relative w-full h-full rounded-2xl pointer-events-none transition-colors duration-300 ${
                        isDropTargetGroup ? 'bg-sky-400/[0.05]' : isFocus ? 'bg-white/[0.022]' : 'bg-white/[0.01]'
                      }`}
                    >
                      {/* 4 thin border hit-strips for selecting/dragging the frame without blocking interior */}
                      {mode === 'edit' && !isHandMode && (
                        <>
                          <div
                            onPointerDown={(e) => startNodeInteraction(e, node, false)}
                            onClick={(e) => { e.stopPropagation(); setContextMenu(null); }}
                            onContextMenu={handleNodeContextMenu}
                            className="pointer-events-auto absolute -top-1 left-0 right-0 h-2.5 cursor-grab active:cursor-grabbing"
                          />
                          <div
                            onPointerDown={(e) => startNodeInteraction(e, node, false)}
                            onClick={(e) => { e.stopPropagation(); setContextMenu(null); }}
                            onContextMenu={handleNodeContextMenu}
                            className="pointer-events-auto absolute -bottom-1 left-0 right-0 h-2.5 cursor-grab active:cursor-grabbing"
                          />
                          <div
                            onPointerDown={(e) => startNodeInteraction(e, node, false)}
                            onClick={(e) => { e.stopPropagation(); setContextMenu(null); }}
                            onContextMenu={handleNodeContextMenu}
                            className="pointer-events-auto absolute top-0 bottom-0 -left-1 w-2.5 cursor-grab active:cursor-grabbing"
                          />
                          <div
                            onPointerDown={(e) => startNodeInteraction(e, node, false)}
                            onClick={(e) => { e.stopPropagation(); setContextMenu(null); }}
                            onContextMenu={handleNodeContextMenu}
                            className="pointer-events-auto absolute top-0 bottom-0 -right-1 w-2.5 cursor-grab active:cursor-grabbing"
                          />
                        </>
                      )}
                      {/* Group Header Pill (Primary Drag Handle + Double-Click Rename) */}
                      <div
                        title="拖动标题可连同内部节点整体移动（按住 Ctrl 仅移动分组框）"
                        onPointerDown={(e) => startNodeInteraction(e, node, false)}
                        onClick={(e) => { if (!isHandMode) { e.stopPropagation(); setContextMenu(null); } }}
                        onDoubleClick={(e) => {
                          if (isHandMode || mode !== 'edit') return;
                          e.stopPropagation();
                          setEditingNodeId(node.id);
                          setInlineTitle(node.title);
                          setInlineSub(node.subtitle ?? '');
                        }}
                        onContextMenu={handleNodeContextMenu}
                        className={`pointer-events-auto absolute -top-3.5 left-4 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] whitespace-nowrap transition-colors ${
                          isHandMode ? 'cursor-grab' : mode === 'edit' ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${
                          isSelected || isDropTargetGroup
                            ? 'border-sky-400/50 bg-[#12161f] text-white'
                            : isFocus
                              ? 'border-white/15 bg-[#0e0e12] text-zinc-200'
                              : 'border-white/10 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <FlowIcon name={node.icon} size={12} />
                        {isInlineEditing ? renderInlineInputs(true) : <span>{node.title}</span>}
                        {groupChildCount > 0 && (
                          <span className="rounded bg-white/8 px-1 text-[9.5px] text-zinc-400 tabular-nums">
                            {groupChildCount}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2. Grid Group */}
                  {node.type === 'grid-group' && (
                    <div style={frameStyle} className={`w-full h-full rounded-[14px] flex flex-col overflow-hidden transition-all duration-300 ${node.variant === 'compact' ? 'justify-center px-4' : 'p-2.5 gap-2.5'} ${isFocus ? 'bg-[#121216]/95' : 'bg-[#101014]/88'}`}>
                      <div className="flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-zinc-200 shrink-0">
                        <FlowIcon name={node.icon} size={13} />
                        {isInlineEditing ? renderInlineInputs(true) : <span>{node.title}</span>}
                        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10.5px] text-zinc-400 tabular-nums">{node.items?.length ?? 0}</span>
                        {mode === 'edit' && isSelected && !isHandMode && !spotlightBrush && (
                          <button
                            type="button"
                            title="直接添加一张子卡片"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              const cur = node.items ?? [];
                              updateNode(node.id, {
                                items: [...cur, { title: `新子项 ${cur.length + 1}`, sub: '点击修改', icon: 'layers' }],
                              });
                            }}
                            className="inline-flex items-center justify-center w-4 h-4 rounded bg-white/12 text-zinc-100 hover:bg-white hover:text-[#09090b] transition-colors cursor-pointer"
                          >
                            <Plus size={10} />
                          </button>
                        )}
                      </div>
                      {node.variant !== 'compact' && (
                        <div className="grid gap-2 flex-1 min-h-0" style={{ gridTemplateColumns: `repeat(${node.cols ?? 3}, minmax(0, 1fr))` }}>
                          {(node.items ?? []).map((it, i) => {
                            const spacious = (node.cols ?? 3) <= 4;
                            return (
                              <motion.div layout key={`${it.title}-${i}`} transition={MORPH_TRANSITION} className={`rounded-[10px] border border-white/8 bg-white/[0.03] flex min-w-0 ${spacious ? 'flex-row items-center justify-start gap-2.5 px-3.5 py-2 text-left' : 'flex-col items-center justify-center gap-1 px-1.5 py-2 text-center'}`}>
                                <FlowIcon name={it.icon} size={spacious ? 22 : 20} />
                                <div className="min-w-0 flex flex-col">
                                  <div className={`font-semibold text-zinc-100 truncate ${spacious ? 'text-[12.5px]' : 'text-[11px]'}`}>{it.title}</div>
                                  {it.sub && <div className={`text-zinc-400 truncate ${spacious ? 'text-[10.5px]' : 'text-[9.5px]'}`}>{it.sub}</div>}
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Decision / Branch */}
                  {node.type === 'decision' && (
                    <div style={frameStyle} className={`w-full h-full rounded-[13px] px-4 flex items-center justify-between gap-3 transition-all duration-300 ${isFocus ? 'bg-[#17171d]' : 'bg-[#131316]'}`}>
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-md border border-white/15 bg-white/[0.04] rotate-45 flex items-center justify-center shrink-0 ml-0.5">
                          <div className="-rotate-45"><FlowIcon name={node.icon || 'git-branch'} size={13} /></div>
                        </div>
                        {isInlineEditing ? renderInlineInputs(false) : (
                          <div className="flex flex-col min-w-0">
                            <div className="text-[13px] font-semibold text-zinc-100 truncate leading-tight">{node.title}</div>
                            {node.subtitle && <div className="text-[10.5px] text-zinc-400 truncate mt-0.5 leading-tight">{node.subtitle}</div>}
                          </div>
                        )}
                      </div>
                      {!isInlineEditing && <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium tracking-wider uppercase text-zinc-400 shrink-0">IF</span>}
                    </div>
                  )}

                  {/* 4. Database / Storage */}
                  {node.type === 'database' && (
                    <div className="relative w-full h-full">
                      <div className="absolute inset-x-2 -bottom-1.5 h-3 rounded-b-[11px] border border-t-0 bg-[#0e0e11]" style={{ borderColor: isFocus ? pal.focus : pal.border }} />
                      <div style={frameStyle} className={`relative z-10 w-full h-full rounded-[13px] px-4 flex items-center justify-between gap-3 transition-all duration-300 ${isFocus ? 'bg-[#17171d]' : 'bg-[#131316]'}`}>
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="relative w-8 h-8 rounded-lg border border-white/10 bg-white/[0.035] flex items-center justify-center shrink-0">
                            <FlowIcon name={node.icon || 'database'} size={17} />
                            {node.status !== 'none' && <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#131316] ${STATUS_DOT_CLS[node.status]}`} />}
                          </div>
                          {isInlineEditing ? renderInlineInputs(false) : (
                            <div className="flex flex-col min-w-0">
                              <div className="text-[13.5px] font-semibold text-zinc-100 truncate leading-tight">{node.title}</div>
                              {node.subtitle && <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">{node.subtitle}</div>}
                            </div>
                          )}
                        </div>
                        {!isInlineEditing && <span className="rounded-md border border-white/8 bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-zinc-400 shrink-0">{node.badge || 'Storage'}</span>}
                      </div>
                    </div>
                  )}

                  {/* 5. Pill */}
                  {node.type === 'pill' && (
                    <div style={frameStyle} className={`w-full h-full rounded-full px-4 flex items-center justify-center gap-2 transition-all duration-300 ${isFocus ? 'bg-[#17171d]' : 'bg-[#111115]'}`}>
                      <FlowIcon name={node.icon || 'zap'} size={14} />
                      {isInlineEditing ? renderInlineInputs(true) : <span className="text-[12.5px] font-medium text-zinc-100 truncate">{node.title}</span>}
                      {node.status !== 'none' && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT_CLS[node.status]}`} />}
                    </div>
                  )}

                  {/* 6. Note */}
                  {node.type === 'note' && (
                    <div style={frameStyle} className={`w-full h-full rounded-[12px] px-3.5 py-2.5 flex flex-col gap-1 overflow-hidden transition-all duration-300 ${isFocus ? 'bg-[#15151a]/95' : 'bg-[#101014]/88'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-200 min-w-0">
                          <FlowIcon name={node.icon || 'file-text'} size={12} className="text-zinc-400" />
                          {isInlineEditing ? renderInlineInputs(false) : <span className="truncate">{node.title}</span>}
                        </div>
                        <span className="text-[9.5px] uppercase tracking-widest text-zinc-500 shrink-0">NOTE</span>
                      </div>
                      {!isInlineEditing && node.subtitle && <div className="text-[11px] text-zinc-400 leading-relaxed overflow-hidden">{node.subtitle}</div>}
                    </div>
                  )}

                  {/* 7. Pure Text Heading / Label */}
                  {node.type === 'text' && (
                    <div className={`w-full h-full px-2 flex items-center ${mode === 'edit' && isSelected ? 'rounded-lg bg-white/[0.03]' : ''}`}>
                      {isInlineEditing ? (
                        renderInlineInputs(true)
                      ) : (
                        <div
                          style={{ fontSize: `${node.fontSize ?? 18}px`, color: pal.pulse }}
                          className="font-semibold tracking-tight leading-snug truncate w-full"
                        >
                          {node.title}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 8. Image Node */}
                  {node.type === 'image' && (
                    <div style={frameStyle} className="w-full h-full rounded-[13px] bg-[#121216] overflow-hidden flex flex-col">
                      <div className="flex-1 min-h-0 relative flex items-center justify-center bg-[#0c0c0f]">
                        {node.imageUrl ? (
                          <img
                            src={node.imageUrl}
                            alt={node.title}
                            draggable={false}
                            className={`w-full h-full ${node.imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 text-zinc-500 px-4 text-center">
                            <ImageIcon size={22} />
                            <span className="text-[11px]">右侧上传图片或 Ctrl+V 粘贴截图</span>
                          </div>
                        )}
                      </div>
                      <div className="px-3 py-1.5 border-t border-white/[0.06] bg-[#131316] flex items-center justify-between gap-2 shrink-0">
                        {isInlineEditing ? renderInlineInputs(true) : <span className="text-[11.5px] font-medium text-zinc-200 truncate">{node.title}</span>}
                        <span className="text-[9.5px] uppercase tracking-wider text-zinc-500 shrink-0">IMG</span>
                      </div>
                    </div>
                  )}

                  {/* 9. Sub-Canvas Drill-Down Module Box (Double-click to Enter!) */}
                  {node.type === 'subcanvas' && (
                    <div className="relative w-full h-full">
                      <div className="absolute inset-x-3 -top-1.5 h-2 rounded-t-[10px] border border-b-0 bg-[#111116]" style={{ borderColor: isFocus ? pal.focus : pal.border }} />
                      <div
                        style={frameStyle}
                        className={`relative z-10 w-full h-full rounded-[13px] px-4 flex items-center justify-between gap-3 transition-all duration-300 ${
                          isFocus ? 'bg-[#18181f]' : 'bg-[#131318]'
                        } hover:bg-[#1a1a22]`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] flex items-center justify-center shrink-0">
                            <FlowIcon name={node.icon || 'box'} size={17} />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="text-[13.5px] font-semibold text-zinc-100 truncate leading-tight">{node.title}</div>
                            <div className="text-[10.5px] text-zinc-400 truncate mt-0.5 leading-tight">
                              {node.subDoc ? `${node.subDoc.nodes.length} 节点 · 双击进入子画布` : (node.subtitle || '双击进入子画布')}
                            </div>
                          </div>
                        </div>
                        <div className="w-6 h-6 rounded-md border border-white/10 bg-white/[0.05] flex items-center justify-center text-zinc-300 shrink-0 group-hover/node:bg-white group-hover/node:text-[#09090b] transition-colors">
                          <ArrowUpRight size={13} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 10. Standard Card */}
                  {node.type === 'card' && (
                    <div style={frameStyle} className={`w-full h-full flex overflow-hidden transition-all duration-300 ${node.variant === 'compact' ? 'rounded-[10px] items-center justify-center px-3.5 bg-[#111114]' : node.variant === 'vertical' ? 'rounded-[13px] flex-col items-center justify-center text-center p-2.5 gap-1.5 bg-[#131316]' : 'rounded-[13px] items-center justify-between px-4 gap-3 bg-[#131316]'} ${isFocus ? 'bg-[#16161b]' : ''}`}>
                      <div className={`flex items-center min-w-0 flex-1 ${node.variant === 'vertical' ? 'flex-col gap-1.5' : 'gap-3'}`}>
                        <div className="relative shrink-0">
                          <FlowIcon name={node.icon} size={node.variant === 'compact' ? 16 : 22} />
                          {node.status !== 'none' && <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#131316] ${STATUS_DOT_CLS[node.status]}`} />}
                        </div>
                        {isInlineEditing ? renderInlineInputs(false) : (
                          <div className="flex flex-col min-w-0">
                            <div className={`font-semibold text-zinc-100 truncate leading-tight ${node.variant === 'compact' ? 'text-[12.5px] font-medium' : 'text-[13.5px]'}`}>{node.title}</div>
                            {node.subtitle && node.variant !== 'compact' && <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">{node.subtitle}</div>}
                          </div>
                        )}
                      </div>
                      {!isInlineEditing && node.variant === 'default' && node.badge && (
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-white/8 bg-white/[0.045] px-2 py-0.5 text-[11px] text-zinc-400 shrink-0 whitespace-nowrap">
                          {node.badgeIcon && <FlowIcon name={node.badgeIcon} size={12} />}
                          <span>{node.badge}</span>
                        </div>
                      )}
                      {!isInlineEditing && node.variant === 'default' && !node.badge && node.badgeIcon && (
                        <div className="text-zinc-500 shrink-0"><FlowIcon name={node.badgeIcon} size={15} /></div>
                      )}
                    </div>
                  )}

                  {/* Port Handles */}
                  {mode === 'edit' && !isHandMode && !spotlightBrush && !isInlineEditing && node.type !== 'group' && node.type !== 'text' && (
                    <>
                      {([
                        ['top', 'left-1/2 -top-1.5 -translate-x-1/2'],
                        ['bottom', 'left-1/2 -bottom-1.5 -translate-x-1/2'],
                        ['left', '-left-1.5 top-1/2 -translate-y-1/2'],
                        ['right', '-right-1.5 top-1/2 -translate-y-1/2'],
                      ] as const).map(([port, posCls]) => (
                        <div
                          key={port}
                          title="按住拖拽到其他节点即可连线"
                          onPointerDown={(e) => startPortWire(e, node, port)}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute ${posCls} w-2.5 h-2.5 rounded-full bg-[#09090b] border-[1.5px] border-white/80 cursor-crosshair z-40 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-100'} hover:scale-125 hover:bg-white`}
                        />
                      ))}
                    </>
                  )}

                  {/* Resize Handle */}
                  {mode === 'edit' && !isHandMode && !spotlightBrush && isSelected && selectedNodeIds.length <= 1 && !isInlineEditing && !node.locked && (
                    <div
                      onPointerDown={(e) => startNodeInteraction(e, node, true)}
                      onClick={(e) => e.stopPropagation()}
                      className="pointer-events-auto absolute -right-1.5 -bottom-1.5 w-2.5 h-2.5 rounded-sm bg-white border-2 border-[#09090b] cursor-nwse-resize z-40"
                    />
                  )}
                </motion.div>
              );
            })}
            {editingEdge && mode === 'edit' && (
              <div
                style={{ left: editingEdge.x, top: editingEdge.y, transform: 'translate(-50%, -50%)' }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto absolute z-50"
              >
                <input
                  autoFocus
                  value={inlineEdgeLabel}
                  onChange={(e) => setInlineEdgeLabel(e.target.value)}
                  onBlur={commitInlineEdgeEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitInlineEdgeEdit();
                    if (e.key === 'Escape') setEditingEdge(null);
                  }}
                  placeholder="输入连线标签..."
                  className="w-36 rounded-md border border-sky-400 bg-[#09090b]/95 px-2 py-1 text-center text-[11px] font-medium text-white shadow-xl outline-none"
                />
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Infinite Canvas Minimap */}
      <Minimap />

      {/* Bottom-Left Compact Status Pill (Edit mode) */}
      {mode === 'edit' && !zenMode && (() => {
        const singleNode = selectedNodeIds.length <= 1 && selectedType === 'node' && selectedId ? effMap.get(selectedId) : null;
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-4 bottom-4 z-30 hidden sm:inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#121216]/90 px-2.5 py-1.5 backdrop-blur-md text-[11px] text-zinc-400 shadow-lg tabular-nums"
          >
            <span>{doc.nodes.length} 节点</span>
            <span className="text-zinc-600">·</span>
            <span>{doc.edges.length} 连线</span>
            {selectedNodeIds.length > 1 && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-sky-300">已选 {selectedNodeIds.length} 项</span>
              </>
            )}
            {singleNode && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-300 font-mono">
                  {Math.round(singleNode.x)}, {Math.round(singleNode.y)} · {Math.round(singleNode.w)}×{Math.round(singleNode.h)}
                </span>
              </>
            )}
          </div>
        );
      })()}

      {/* Bottom-Right Infinite Canvas Zoom & Hand/Select HUD */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute right-4 bottom-4 z-30 inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#121216]/92 px-2 py-1 backdrop-blur-md text-[11px] text-zinc-300 shadow-lg"
      >
        <button
          type="button"
          title="选择工具 (V)"
          onClick={() => setActiveTool('select')}
          className={`p-1 rounded cursor-pointer ${!isHandMode ? 'bg-white/15 text-white' : 'hover:bg-white/10 text-zinc-400'}`}
        >
          <MousePointer2 size={12} />
        </button>
        <button
          type="button"
          title="抓手拖动画布 (H 或按住空格)"
          onClick={() => setActiveTool(activeTool === 'hand' ? 'select' : 'hand')}
          className={`p-1 rounded cursor-pointer ${isHandMode ? 'bg-white text-[#09090b]' : 'hover:bg-white/10 text-zinc-400'}`}
        >
          <Hand size={12} />
        </button>
        <div className="h-3.5 w-px bg-white/10 mx-0.5" />
        <button type="button" title="缩小" onClick={() => setViewport(panX, panY, Number((zoom * 0.85).toFixed(2)))} className="p-1 rounded hover:bg-white/10 cursor-pointer">
          <Minus size={12} />
        </button>
        <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" title="放大" onClick={() => setViewport(panX, panY, Number((zoom * 1.18).toFixed(2)))} className="p-1 rounded hover:bg-white/10 cursor-pointer">
          <Plus size={12} />
        </button>
        <button type="button" title="重置无限画布视角 (F)" onClick={resetViewport} className="p-1 rounded hover:bg-white/10 cursor-pointer">
          <Maximize2 size={12} />
        </button>
      </div>

      {/* Ctrl+F In-Canvas Node Finder */}
      {findOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="absolute top-3.5 right-4 z-45 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#121216]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl text-xs"
        >
          <input
            ref={findInputRef}
            value={findQuery}
            onChange={(e) => {
              setFindQuery(e.target.value);
              setFindIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                jumpToFindMatch(e.shiftKey ? findIdx - 1 : findIdx + 1);
              } else if (e.key === 'Escape') {
                setFindOpen(false);
                setFindQuery('');
              }
            }}
            placeholder={t('查找画布节点 (Enter 跳转)...', 'Find nodes (Enter to jump)...')}
            className="w-44 bg-transparent text-xs text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <span className="text-[10.5px] font-mono text-zinc-400 tabular-nums min-w-[34px] text-center">
            {findMatches.length > 0 ? `${(findIdx % findMatches.length) + 1}/${findMatches.length}` : findQuery.trim() ? '0/0' : ''}
          </span>
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={() => jumpToFindMatch(findIdx - 1)}
            className="px-1.5 py-0.5 rounded bg-white/5 text-zinc-300 hover:bg-white/12 disabled:opacity-30 cursor-pointer"
          >
            {t('上一个', 'Prev')}
          </button>
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={() => jumpToFindMatch(findIdx + 1)}
            className="px-1.5 py-0.5 rounded bg-white/5 text-zinc-300 hover:bg-white/12 disabled:opacity-30 cursor-pointer"
          >
            {t('下一个', 'Next')}
          </button>
          <button
            type="button"
            onClick={() => {
              setFindOpen(false);
              setFindQuery('');
            }}
            className="px-1.5 py-0.5 rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {t('关闭', 'Close')}
          </button>
        </div>
      )}

      {/* Present-mode Laser Pointer Aura */}
      {mode === 'present' && laserOn && laserPos && (
        <div
          style={{
            left: laserPos.x,
            top: laserPos.y,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none absolute z-50 w-9 h-9 rounded-full border border-rose-400/75 bg-rose-500/20 shadow-[0_0_24px_rgba(251,113,133,0.75)] flex items-center justify-center"
        >
          <span className="w-2 h-2 rounded-full bg-rose-300 shadow-[0_0_10px_rgba(253,164,175,0.95)]" />
        </div>
      )}

      {fileDragActive && (
        <div className="pointer-events-none absolute inset-4 z-50 rounded-2xl border-2 border-dashed border-sky-400/70 bg-[#09090b]/80 backdrop-blur-sm flex items-center justify-center">
          <div className="rounded-xl border border-white/15 bg-[#121216] px-5 py-3 text-center shadow-2xl">
            <div className="text-sm font-semibold text-white">松手即可导入画布</div>
            <div className="text-xs text-zinc-400 mt-1">支持图片截图 (PNG / JPG / WebP)、.flowpic.json 与 .mmd Mermaid 文件</div>
          </div>
        </div>
      )}

      <ContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onEditEdgeLabel={(edgeId) => {
          const hit = renderedEdges.find((r) => r.edge.id === edgeId);
          if (!hit) return;
          select('edge', edgeId);
          setEditingEdge({ id: edgeId, x: hit.lx, y: hit.ly });
          setInlineEdgeLabel(hit.edge.label ?? '');
        }}
      />
    </section>
  );
};
