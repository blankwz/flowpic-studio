import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { STAGE_H, STAGE_W, resolveEffectiveNode, resolveSceneCamera } from '../engine/layout';
import { buildEdgePath, getPortCoord, type Point } from '../engine/router';
import { useFlowStore } from '../store/useFlowStore';
import type { BorderStyle, EffectiveNode, FlowEdge, NodeAccent, NodeStatus, PortSide } from '../schema/flowpic';
import { FlowIcon } from './BrandIcons';
import { ContextMenu, type ContextMenuTarget } from './ContextMenu';
import { BatchToolbar } from './BatchToolbar';

const MORPH_TRANSITION = {
  duration: 0.65,
  ease: [0.22, 1, 0.36, 1] as const,
};

// Restrained, architectural obsidian palette matching Personal Agent Stack
const ACCENT_HEX: Record<NodeAccent, { border: string; focus: string; glow: string; edge: string; edgeActive: string; pulse: string }> = {
  neutral: { border: 'rgba(255,255,255,0.10)', focus: 'rgba(255,255,255,0.88)', glow: 'rgba(255,255,255,0.14)', edge: 'rgba(255,255,255,0.20)', edgeActive: 'rgba(255,255,255,0.48)', pulse: '#f4f4f5' },
  sky: { border: 'rgba(125,211,252,0.20)', focus: 'rgba(125,211,252,0.78)', glow: 'rgba(56,189,248,0.18)', edge: 'rgba(125,211,252,0.28)', edgeActive: 'rgba(125,211,252,0.72)', pulse: '#7dd3fc' },
  emerald: { border: 'rgba(110,231,183,0.20)', focus: 'rgba(110,231,183,0.78)', glow: 'rgba(52,211,153,0.18)', edge: 'rgba(110,231,183,0.28)', edgeActive: 'rgba(110,231,183,0.72)', pulse: '#6ee7b7' },
  amber: { border: 'rgba(252,211,77,0.20)', focus: 'rgba(252,211,77,0.78)', glow: 'rgba(251,191,36,0.18)', edge: 'rgba(252,211,77,0.28)', edgeActive: 'rgba(252,211,77,0.72)', pulse: '#fcd34d' },
  rose: { border: 'rgba(253,164,175,0.20)', focus: 'rgba(253,164,175,0.78)', glow: 'rgba(251,113,133,0.18)', edge: 'rgba(253,164,175,0.28)', edgeActive: 'rgba(253,164,175,0.72)', pulse: '#fda4af' },
  violet: { border: 'rgba(196,181,253,0.20)', focus: 'rgba(196,181,253,0.78)', glow: 'rgba(167,139,250,0.18)', edge: 'rgba(196,181,253,0.28)', edgeActive: 'rgba(196,181,253,0.72)', pulse: '#c4b5fd' },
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
  const color = isFocus ? pal.focus : pal.border;
  const cssBorderStyle: React.CSSProperties['borderStyle'] =
    borderStyle === 'dashed' ? 'dashed' : borderStyle === 'dotted' ? 'dotted' : 'solid';

  const baseShadow = isGroup
    ? 'none'
    : 'inset 0 1px 0 rgba(255,255,255,0.045), 0 4px 18px rgba(0,0,0,0.38)';

  let boxShadow = baseShadow;
  if (borderStyle === 'double') {
    boxShadow = `inset 0 0 0 3px #09090b, inset 0 0 0 4px ${isFocus ? pal.focus : 'rgba(255,255,255,0.14)'}, 0 6px 24px rgba(0,0,0,0.45)`;
  } else if (borderStyle === 'glow') {
    boxShadow = `inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px ${pal.glow}, 0 0 22px ${pal.glow}, 0 8px 28px rgba(0,0,0,0.52)`;
  } else if (isFocus && !isGroup) {
    boxShadow = `inset 0 1px 0 rgba(255,255,255,0.07), 0 0 0 1px ${pal.glow}, 0 10px 34px rgba(0,0,0,0.62)`;
  }

  return { borderColor: color, borderStyle: cssBorderStyle, borderWidth: '1px', boxShadow };
}

interface StageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
}

interface WireDraft {
  fromId: string;
  fromPort: PortSide;
  startPt: Point;
  curPt: Point;
  hoverTargetId: string | null;
}

interface SnapGuides {
  x: number | null;
  y: number | null;
}

interface MarqueeBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const Stage: React.FC<StageProps> = ({ stageRef }) => {
  const {
    doc,
    sceneIdx,
    mode,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    connectSourceId,
    select,
    toggleSelectNode,
    setSelectedNodeIds,
    updateNode,
    moveOrResizeNode,
    moveNodesBatch,
    addEdge,
    handleConnectClick,
  } = useFlowStore();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const justFinishedMarqueeRef = useRef(false);
  const [stageScale, setStageScale] = useState(1);
  const [editZoom, setEditZoom] = useState(1);
  const [draggingIds, setDraggingIds] = useState<Set<string>>(new Set());
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineSub, setInlineSub] = useState('');
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null);
  const [guides, setGuides] = useState<SnapGuides>({ x: null, y: null });
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];

  useEffect(() => {
    const update = () => {
      const el = viewportRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const availW = Math.max(320, r.width - 28);
      const availH = Math.max(260, r.height - 120);
      setStageScale(Math.min(availW / STAGE_W, availH / STAGE_H, 1.18));
    };
    update();
    const ro = new ResizeObserver(update);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [mode]);

  const effectiveScale = mode === 'edit' ? stageScale * editZoom : stageScale;

  const effectiveNodes = useMemo(
    () => doc.nodes.map((n) => resolveEffectiveNode(n, scene)),
    [doc.nodes, scene]
  );

  const effMap = useMemo(() => {
    const m = new Map<string, EffectiveNode>();
    effectiveNodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [effectiveNodes]);

  const camera = useMemo(() => {
    if (mode === 'edit') return { scale: 1, tx: 0, ty: 0 };
    return resolveSceneCamera(effectiveNodes, scene);
  }, [effectiveNodes, scene, mode]);

  const renderedEdges = useMemo(() => {
    const allEdges: FlowEdge[] = [...doc.edges, ...(scene.extraEdges ?? [])];
    return allEdges
      .map((edge, idx) => {
        const nFrom = effMap.get(edge.from);
        const nTo = effMap.get(edge.to);
        if (!nFrom || !nTo || nFrom.vis === 'hidden' || nTo.vis === 'hidden') return null;
        const isDim = nFrom.vis === 'dim' || nTo.vis === 'dim';
        const isFocus = (nFrom.vis === 'focus' || nTo.vis === 'focus') && !isDim;
        const p1 = getPortCoord(nFrom, edge.fromPort ?? 'bottom', edge.fromOffset ?? 0.5);
        const p2 = getPortCoord(nTo, edge.toPort ?? 'top', edge.toOffset ?? 0.5);
        const d = buildEdgePath(p1, p2, edge.fromPort ?? 'bottom', edge.toPort ?? 'top', edge.curve ?? 'orthogonal');
        const hasOverrides = Boolean(scene.overrides && Object.keys(scene.overrides).length > 0);
        const lx = typeof edge.labelX === 'number' && !hasOverrides ? edge.labelX : (p1.x + p2.x) / 2;
        const ly = typeof edge.labelY === 'number' && !hasOverrides ? edge.labelY : (p1.y + p2.y) / 2;
        return { edge, idx, p1, p2, d, lx, ly, isDim, isFocus };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [doc.edges, scene, effMap]);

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

  const startMarquee = (e: React.PointerEvent) => {
    if (mode !== 'edit' || e.button !== 0 || connectMode) return;
    setContextMenu(null);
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
        justFinishedMarqueeRef.current = true;
        setTimeout(() => { justFinishedMarqueeRef.current = false; }, 50);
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

  const startPortWire = (e: React.PointerEvent, node: EffectiveNode, port: PortSide) => {
    if (mode !== 'edit' || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);

    const startPt = getPortCoord(node, port, 0.5);
    setWireDraft({ fromId: node.id, fromPort: port, startPt, curPt: startPt, hoverTargetId: null });

    const findTargetNode = (pt: Point): EffectiveNode | null => {
      const candidates = effectiveNodes.filter(
        (n) => n.id !== node.id && n.vis !== 'hidden' && pt.x >= n.x && pt.x <= n.x + n.w && pt.y >= n.y && pt.y <= n.y + n.h
      );
      if (candidates.length === 0) return null;
      return candidates.find((c) => c.type !== 'group') ?? candidates[0];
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

    const onMove = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findTargetNode(curPt);
      setWireDraft({ fromId: node.id, fromPort: port, startPt, curPt, hoverTargetId: target?.id ?? null });
    };

    const onUp = (ev: PointerEvent) => {
      const curPt = clientToStage(ev.clientX, ev.clientY);
      const target = findTargetNode(curPt);
      if (target) addEdge(node.id, target.id, port, pickNearestPort(target, curPt));
      setWireDraft(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startNodeInteraction = (e: React.PointerEvent, node: EffectiveNode, isResize: boolean) => {
    if (mode !== 'edit' || e.button !== 0 || editingNodeId === node.id) return;
    e.stopPropagation();
    setContextMenu(null);

    if (connectMode) {
      handleConnectClick(node.id);
      return;
    }

    if (e.shiftKey && !isResize) {
      toggleSelectNode(node.id);
      return;
    }

    const isPartOfBatch = !isResize && selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id);
    if (!isPartOfBatch) select('node', node.id);

    const activeIds = isPartOfBatch ? selectedNodeIds : [node.id];
    const startX = e.clientX;
    const startY = e.clientY;
    const origRects = new Map<string, { x: number; y: number; w: number; h: number }>();
    activeIds.forEach((id) => {
      const n = effMap.get(id);
      if (n) origRects.set(id, { x: n.x, y: n.y, w: n.w, h: n.h });
    });

    let moved = false;
    const activeSet = new Set(activeIds);
    const others = effectiveNodes.filter((n) => !activeSet.has(n.id) && n.vis !== 'hidden' && n.type !== 'group');

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!moved && Math.hypot(rawDx, rawDy) < 3) return;
      if (!moved) {
        moved = true;
        setDraggingIds(new Set(activeIds));
      }
      const dx = rawDx / effectiveScale;
      const dy = rawDy / effectiveScale;

      if (isResize) {
        const orig = origRects.get(node.id);
        if (!orig) return;
        moveOrResizeNode(node.id, {
          w: Math.max(96, Math.round((orig.w + dx) / 8) * 8),
          h: Math.max(40, Math.round((orig.h + dy) / 8) * 8),
        });
      } else if (activeIds.length > 1) {
        const snapDx = Math.round(dx / 8) * 8;
        const snapDy = Math.round(dy / 8) * 8;
        const moves: Record<string, { x: number; y: number }> = {};
        activeIds.forEach((id) => {
          const orig = origRects.get(id);
          if (orig) moves[id] = { x: orig.x + snapDx, y: orig.y + snapDy };
        });
        moveNodesBatch(moves);
      } else {
        const orig = origRects.get(node.id);
        if (!orig) return;
        let nx = Math.round((orig.x + dx) / 8) * 8;
        let ny = Math.round((orig.y + dy) / 8) * 8;
        let snapX: number | null = null;
        let snapY: number | null = null;
        const myCx = nx + orig.w / 2;
        const myCy = ny + orig.h / 2;

        for (const o of others) {
          const oCx = o.x + o.w / 2;
          const oCy = o.y + o.h / 2;
          if (Math.abs(myCx - oCx) <= 7) {
            nx = Math.round(oCx - orig.w / 2);
            snapX = oCx;
          } else if (Math.abs(nx - o.x) <= 7) {
            nx = o.x;
            snapX = o.x;
          }
          if (Math.abs(myCy - oCy) <= 7) {
            ny = Math.round(oCy - orig.h / 2);
            snapY = oCy;
          } else if (Math.abs(ny - o.y) <= 7) {
            ny = o.y;
            snapY = o.y;
          }
        }

        setGuides({ x: snapX, y: snapY });
        moveOrResizeNode(node.id, { x: nx, y: ny });
      }
    };

    const onUp = () => {
      if (moved) {
        setDraggingIds(new Set());
        setGuides({ x: null, y: null });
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

  return (
    <section
      ref={viewportRef}
      onPointerDown={startMarquee}
      onWheel={(e) => {
        if (mode === 'edit' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          setEditZoom((z) => Math.max(0.55, Math.min(1.75, Number((z + delta).toFixed(2)))));
        }
      }}
      onClick={() => {
        if (justFinishedMarqueeRef.current) return;
        setContextMenu(null);
        if (editingNodeId) commitInlineEdit();
        if (mode === 'edit') select(null, null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        const pt = clientToStage(e.clientX, e.clientY);
        setContextMenu({
          kind: 'canvas',
          clientX: e.clientX,
          clientY: e.clientY,
          stageX: Math.max(40, Math.min(STAGE_W - 40, pt.x)),
          stageY: Math.max(40, Math.min(STAGE_H - 40, pt.y)),
        });
      }}
      className="relative flex-1 overflow-hidden flex items-center justify-center select-none"
    >
      <BatchToolbar />

      {connectMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-4 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
          连线模式：点击起点节点，再点击终点节点完成连线（Esc 退出）
        </div>
      )}

      <div
        ref={stageRef}
        className="relative origin-center transition-transform duration-200"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `translateY(-28px) scale(${effectiveScale.toFixed(4)})`,
        }}
      >
        <motion.div
          className="absolute inset-0 origin-[640px_280px]"
          animate={{ x: camera.tx, y: camera.ty, scale: camera.scale }}
          transition={MORPH_TRANSITION}
        >
          {/* SVG Edges + Snap Guides + Marquee Box + Live Wire */}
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

              {/* Refined Linear-style thin open-chevron arrows & crisp diamonds */}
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
              <line x1={guides.x} y1={0} x2={guides.x} y2={STAGE_H} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}
            {guides.y !== null && (
              <line x1={0} y1={guides.y} x2={STAGE_W} y2={guides.y} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}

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
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setContextMenu(null);
                      if (mode === 'edit') select('edge', edge.id);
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
                  {edge.label && (
                    <>
                      <rect x={lx - estW / 2} y={ly - 10} width={estW} height={20} rx={5} fill="rgba(9,9,11,0.88)" />
                      <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={500} fill={isFocus ? '#e4e4e7' : '#a1a1aa'}>
                        {edge.label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {wireDraft && (
              <g>
                <path
                  d={buildEdgePath(wireDraft.startPt, wireDraft.curPt, wireDraft.fromPort, 'top', 'orthogonal')}
                  fill="none"
                  stroke="#7dd3fc"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <circle cx={wireDraft.curPt.x} cy={wireDraft.curPt.y} r={3.5} fill="#7dd3fc" />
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
              const isSource = connectMode && connectSourceId === node.id;
              const isWireHover = wireDraft?.hoverTargetId === node.id;
              const isDragging = draggingIds.has(node.id);
              const isInlineEditing = editingNodeId === node.id;
              const isFocus = node.vis === 'focus';
              const opacity =
                node.vis === 'hidden' ? 0 : node.vis === 'dim' ? 0.14 : node.vis === 'context' ? 0.78 : 1;

              const baseRing = isWireHover
                ? 'ring-2 ring-sky-400/80 ring-offset-2 ring-offset-[#09090b]'
                : isSource
                  ? 'ring-2 ring-emerald-400/80 ring-offset-2 ring-offset-[#09090b]'
                  : isSelected && mode === 'edit'
                    ? 'ring-2 ring-sky-400/80 ring-offset-2 ring-offset-[#09090b]'
                    : '';

              const frameStyle = getFrameInlineStyle(node.accent, node.borderStyle, isFocus, node.type === 'group');
              const pal = ACCENT_HEX[node.accent] ?? ACCENT_HEX.neutral;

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
                  onPointerDown={(e) => startNodeInteraction(e, node, false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setContextMenu(null);
                  }}
                  onDoubleClick={(e) => {
                    if (mode !== 'edit') return;
                    e.stopPropagation();
                    setEditingNodeId(node.id);
                    setInlineTitle(node.title);
                    setInlineSub(node.subtitle ?? '');
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    select('node', node.id);
                    setContextMenu({ kind: 'node', clientX: e.clientX, clientY: e.clientY, nodeId: node.id });
                  }}
                  className={[
                    'group/node absolute pointer-events-auto',
                    node.vis === 'hidden' ? 'pointer-events-none' : '',
                    mode === 'edit' ? (connectMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing') : '',
                    node.type === 'group' ? 'z-0' : node.type === 'grid-group' ? 'z-10' : 'z-20',
                    baseRing,
                  ].join(' ')}
                >
                  {/* 1. Group Container */}
                  {node.type === 'group' && (
                    <div style={frameStyle} className={`w-full h-full rounded-2xl transition-colors duration-300 ${isFocus ? 'bg-white/[0.022]' : 'bg-white/[0.01]'}`}>
                      <div className={`absolute -top-3 left-5 inline-flex items-center gap-1.5 rounded bg-[#09090b] px-2 py-0.5 text-[11.5px] whitespace-nowrap ${isFocus ? 'text-zinc-200' : 'text-zinc-400'}`}>
                        <FlowIcon name={node.icon} size={12} />
                        {isInlineEditing ? renderInlineInputs(true) : <span>{node.title}</span>}
                      </div>
                    </div>
                  )}

                  {/* 2. Grid Container */}
                  {node.type === 'grid-group' && (
                    <div style={frameStyle} className={`w-full h-full rounded-[14px] flex flex-col overflow-hidden transition-all duration-300 ${node.variant === 'compact' ? 'justify-center px-4' : 'p-2.5 gap-2.5'} ${isFocus ? 'bg-[#121216]/95' : 'bg-[#101014]/88'}`}>
                      <div className="flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-zinc-200 shrink-0">
                        <FlowIcon name={node.icon} size={13} />
                        {isInlineEditing ? renderInlineInputs(true) : <span>{node.title}</span>}
                        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10.5px] text-zinc-400 tabular-nums">{node.items?.length ?? 0}</span>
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

                  {/* 3. Decision / Branch Node — Unified Obsidian Architectural Card with Rotated Diamond Badge */}
                  {node.type === 'decision' && (
                    <div
                      style={frameStyle}
                      className={`w-full h-full rounded-[13px] px-4 flex items-center justify-between gap-3 transition-all duration-300 ${
                        isFocus ? 'bg-[#17171d]' : 'bg-[#131316]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-md border border-white/15 bg-white/[0.04] rotate-45 flex items-center justify-center shrink-0 ml-0.5">
                          <div className="-rotate-45">
                            <FlowIcon name={node.icon || 'git-branch'} size={13} />
                          </div>
                        </div>
                        {isInlineEditing ? (
                          renderInlineInputs(false)
                        ) : (
                          <div className="flex flex-col min-w-0">
                            <div className="text-[13px] font-semibold text-zinc-100 truncate leading-tight">{node.title}</div>
                            {node.subtitle && (
                              <div className="text-[10.5px] text-zinc-400 truncate mt-0.5 leading-tight">{node.subtitle}</div>
                            )}
                          </div>
                        )}
                      </div>
                      {!isInlineEditing && (
                        <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium tracking-wider uppercase text-zinc-400 shrink-0">
                          IF
                        </span>
                      )}
                    </div>
                  )}

                  {/* 4. Database / Storage Node — Sleek Stacked-Plate Obsidian Card (Zero Clunky Visio Ellipses!) */}
                  {node.type === 'database' && (
                    <div className="relative w-full h-full">
                      {/* Subtle stacked bottom plate suggesting persistent storage */}
                      <div
                        className="absolute inset-x-2 -bottom-1.5 h-3 rounded-b-[11px] border border-t-0 bg-[#0e0e11]"
                        style={{ borderColor: isFocus ? pal.focus : pal.border }}
                      />
                      <div
                        style={frameStyle}
                        className={`relative z-10 w-full h-full rounded-[13px] px-4 flex items-center justify-between gap-3 transition-all duration-300 ${
                          isFocus ? 'bg-[#17171d]' : 'bg-[#131316]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="relative w-8 h-8 rounded-lg border border-white/10 bg-white/[0.035] flex items-center justify-center shrink-0">
                            <FlowIcon name={node.icon || 'database'} size={17} />
                            {node.status !== 'none' && (
                              <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#131316] ${STATUS_DOT_CLS[node.status]}`} />
                            )}
                          </div>
                          {isInlineEditing ? (
                            renderInlineInputs(false)
                          ) : (
                            <div className="flex flex-col min-w-0">
                              <div className="text-[13.5px] font-semibold text-zinc-100 truncate leading-tight">{node.title}</div>
                              {node.subtitle && (
                                <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">{node.subtitle}</div>
                              )}
                            </div>
                          )}
                        </div>
                        {!isInlineEditing && (
                          <span className="rounded-md border border-white/8 bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-zinc-400 shrink-0">
                            {node.badge || 'Storage'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 5. Pill Start/End/Trigger Node — Exact match to Video's Compact Pills */}
                  {node.type === 'pill' && (
                    <div
                      style={frameStyle}
                      className={`w-full h-full rounded-full px-4 flex items-center justify-center gap-2 transition-all duration-300 ${
                        isFocus ? 'bg-[#17171d]' : 'bg-[#111115]'
                      }`}
                    >
                      <FlowIcon name={node.icon || 'zap'} size={14} />
                      {isInlineEditing ? (
                        renderInlineInputs(true)
                      ) : (
                        <span className="text-[12.5px] font-medium text-zinc-100 truncate">{node.title}</span>
                      )}
                      {node.status !== 'none' && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT_CLS[node.status]}`} />}
                    </div>
                  )}

                  {/* 6. Editorial Annotation Note Card — Subtle Frosted Obsidian Callout */}
                  {node.type === 'note' && (
                    <div
                      style={frameStyle}
                      className={`w-full h-full rounded-[12px] px-3.5 py-2.5 flex flex-col gap-1 overflow-hidden transition-all duration-300 ${
                        isFocus ? 'bg-[#15151a]/95' : 'bg-[#101014]/88'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-200 min-w-0">
                          <FlowIcon name={node.icon || 'file-text'} size={12} className="text-zinc-400" />
                          {isInlineEditing ? renderInlineInputs(false) : <span className="truncate">{node.title}</span>}
                        </div>
                        <span className="text-[9.5px] uppercase tracking-widest text-zinc-500 shrink-0">NOTE</span>
                      </div>
                      {!isInlineEditing && node.subtitle && (
                        <div className="text-[11px] text-zinc-400 leading-relaxed overflow-hidden">{node.subtitle}</div>
                      )}
                    </div>
                  )}

                  {/* 7. Standard Card Node */}
                  {node.type === 'card' && (
                    <div
                      style={frameStyle}
                      className={`w-full h-full flex overflow-hidden transition-all duration-300 ${
                        node.variant === 'compact'
                          ? 'rounded-[10px] items-center justify-center px-3.5 bg-[#111114]'
                          : node.variant === 'vertical'
                            ? 'rounded-[13px] flex-col items-center justify-center text-center p-2.5 gap-1.5 bg-[#131316]'
                            : 'rounded-[13px] items-center justify-between px-4 gap-3 bg-[#131316]'
                      } ${isFocus ? 'bg-[#16161b]' : ''}`}
                    >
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

                  {mode === 'edit' && !isInlineEditing && node.type !== 'group' && (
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

                  {mode === 'edit' && isSelected && selectedNodeIds.length <= 1 && !isInlineEditing && (
                    <div
                      onPointerDown={(e) => startNodeInteraction(e, node, true)}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute -right-1.5 -bottom-1.5 w-2.5 h-2.5 rounded-sm bg-white border-2 border-[#09090b] cursor-nwse-resize z-40"
                    />
                  )}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {mode === 'edit' && (
        <div onClick={(e) => e.stopPropagation()} className="absolute right-4 bottom-4 z-30 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#121216]/90 px-1.5 py-1 backdrop-blur-md text-[11px] text-zinc-300">
          <button type="button" title="缩小" onClick={() => setEditZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))} className="p-1 rounded hover:bg-white/10 cursor-pointer"><Minus size={12} /></button>
          <span className="w-10 text-center tabular-nums">{Math.round(editZoom * 100)}%</span>
          <button type="button" title="放大" onClick={() => setEditZoom((z) => Math.min(1.75, Number((z + 0.1).toFixed(2))))} className="p-1 rounded hover:bg-white/10 cursor-pointer"><Plus size={12} /></button>
          <button type="button" title="重置缩放" onClick={() => setEditZoom(1)} className="p-1 rounded hover:bg-white/10 cursor-pointer"><Maximize2 size={12} /></button>
        </div>
      )}

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  );
};
