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

const ACCENT_HEX: Record<NodeAccent, { border: string; focus: string; glow: string; edge: string; edgeActive: string; pulse: string }> = {
  neutral: { border: 'rgba(255,255,255,0.12)', focus: 'rgba(255,255,255,0.88)', glow: 'rgba(255,255,255,0.22)', edge: 'rgba(255,255,255,0.22)', edgeActive: 'rgba(255,255,255,0.52)', pulse: '#ffffff' },
  sky: { border: 'rgba(56,189,248,0.32)', focus: 'rgba(56,189,248,0.92)', glow: 'rgba(56,189,248,0.34)', edge: 'rgba(56,189,248,0.38)', edgeActive: 'rgba(56,189,248,0.88)', pulse: '#38bdf8' },
  emerald: { border: 'rgba(52,211,153,0.32)', focus: 'rgba(52,211,153,0.92)', glow: 'rgba(52,211,153,0.34)', edge: 'rgba(52,211,153,0.38)', edgeActive: 'rgba(52,211,153,0.88)', pulse: '#34d399' },
  amber: { border: 'rgba(251,191,36,0.32)', focus: 'rgba(251,191,36,0.92)', glow: 'rgba(251,191,36,0.34)', edge: 'rgba(251,191,36,0.38)', edgeActive: 'rgba(251,191,36,0.88)', pulse: '#fbbf24' },
  rose: { border: 'rgba(251,113,133,0.32)', focus: 'rgba(251,113,133,0.92)', glow: 'rgba(251,113,133,0.34)', edge: 'rgba(251,113,133,0.38)', edgeActive: 'rgba(251,113,133,0.88)', pulse: '#fb7185' },
  violet: { border: 'rgba(167,139,250,0.32)', focus: 'rgba(167,139,250,0.92)', glow: 'rgba(167,139,250,0.34)', edge: 'rgba(167,139,250,0.38)', edgeActive: 'rgba(167,139,250,0.88)', pulse: '#a78bfa' },
};

const STATUS_DOT_CLS: Record<NodeStatus, string> = {
  none: '',
  online: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]',
  busy: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)] animate-pulse',
  error: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)] animate-pulse',
  idle: 'bg-zinc-500',
};

function getFrameInlineStyle(accent: NodeAccent, borderStyle: BorderStyle, isFocus: boolean, isGroup = false): React.CSSProperties {
  const pal = ACCENT_HEX[accent] ?? ACCENT_HEX.neutral;
  const color = isFocus ? pal.focus : pal.border;
  const cssBorderStyle: React.CSSProperties['borderStyle'] =
    borderStyle === 'dashed' ? 'dashed' : borderStyle === 'dotted' ? 'dotted' : borderStyle === 'double' ? 'double' : 'solid';
  const borderWidth = borderStyle === 'double' ? '3px' : '1px';

  let boxShadow = isGroup ? 'none' : '0 4px 18px rgba(0,0,0,0.35)';
  if (borderStyle === 'glow') {
    boxShadow = `0 0 0 1px ${pal.glow}, 0 0 24px ${pal.glow}, 0 8px 28px rgba(0,0,0,0.5)`;
  } else if (isFocus && !isGroup) {
    boxShadow = `0 0 0 1px ${pal.glow}, 0 8px 32px rgba(0,0,0,0.58)`;
  }

  return { borderColor: color, borderStyle: cssBorderStyle, borderWidth, boxShadow };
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

  // Marquee box-selection on empty canvas drag in Edit mode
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
          .filter(
            (n) =>
              n.vis !== 'hidden' &&
              n.type !== 'group' &&
              n.x + n.w >= minX &&
              n.x <= maxX &&
              n.y + n.h >= minY &&
              n.y <= maxY
          )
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

    // Shift+Click toggles multi-selection
    if (e.shiftKey && !isResize) {
      toggleSelectNode(node.id);
      return;
    }

    // Determine whether we are dragging a multi-selection batch or a single node
    const isPartOfBatch = !isResize && selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id);
    if (!isPartOfBatch) {
      select('node', node.id);
    }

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

              {(Object.keys(ACCENT_HEX) as NodeAccent[]).map((colorKey) => {
                const fill = ACCENT_HEX[colorKey].pulse;
                return (
                  <React.Fragment key={colorKey}>
                    <marker id={`arrow-${colorKey}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill={fill} />
                    </marker>
                    <marker id={`diamond-${colorKey}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M 5 1 L 9 5 L 5 9 L 1 5 z" fill="#09090b" stroke={fill} strokeWidth="1.4" />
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
              const strokeWidth = isSelected ? Math.max(2.2, (edge.strokeWidth ?? 1.35) + 0.6) : (edge.strokeWidth ?? 1.35);

              const stStyle = edge.strokeStyle ?? (edge.dashed ? 'dashed' : 'solid');
              const dashArray =
                stStyle === 'dashed' ? '6 4' : stStyle === 'dotted' ? '2 4' : stStyle === 'animated-dash' ? '6 6' : undefined;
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
                    <circle cx={p1.x} cy={p1.y} r={3.1} fill="#09090b" stroke={isFocus ? pal.pulse : 'rgba(255,255,255,0.55)'} strokeWidth={1.25} />
                  )}
                  {markerEnd === 'dot' && (
                    <circle cx={p2.x} cy={p2.y} r={3.1} fill="#09090b" stroke={isFocus ? pal.pulse : 'rgba(255,255,255,0.55)'} strokeWidth={1.25} />
                  )}
                  {!isDim && edge.pulse !== false && (
                    <circle id={`fp-edge-pulse-${idx}`} cx={p1.x} cy={p1.y} r={2.6} fill={pal.pulse} filter="url(#fpPulseGlow)" opacity={0.9} />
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
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                <circle cx={wireDraft.curPt.x} cy={wireDraft.curPt.y} r={4} fill="#38bdf8" />
              </g>
            )}

            {marquee && (
              <rect
                x={Math.min(marquee.x1, marquee.x2)}
                y={Math.min(marquee.y1, marquee.y2)}
                width={Math.abs(marquee.x2 - marquee.x1)}
                height={Math.abs(marquee.y2 - marquee.y1)}
                fill="rgba(56,189,248,0.12)"
                stroke="rgba(56,189,248,0.85)"
                strokeWidth={1.2}
                strokeDasharray="4 3"
                rx={4}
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
                ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#09090b]'
                : isSource
                  ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#09090b]'
                  : isSelected && mode === 'edit'
                    ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#09090b]'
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
                  {node.type === 'group' && (
                    <div style={frameStyle} className={`w-full h-full rounded-2xl transition-colors duration-300 ${isFocus ? 'bg-white/[0.024]' : 'bg-white/[0.01]'}`}>
                      <div className={`absolute -top-3 left-5 inline-flex items-center gap-1.5 rounded bg-[#09090b] px-2 py-0.5 text-[11.5px] whitespace-nowrap ${isFocus ? 'text-zinc-200' : 'text-zinc-400'}`}>
                        <FlowIcon name={node.icon} size={12} />
                        {isInlineEditing ? renderInlineInputs(true) : <span>{node.title}</span>}
                      </div>
                    </div>
                  )}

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

                  {node.type === 'decision' && (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
                        <polygon points="50,2 98,50 50,98 2,50" fill={isFocus ? '#18181f' : '#131317'} stroke={isFocus ? pal.focus : pal.border} strokeWidth={node.borderStyle === 'double' ? 2.6 : 1.5} strokeDasharray={node.borderStyle === 'dashed' ? '4 3' : node.borderStyle === 'dotted' ? '1.5 2.5' : undefined} vectorEffect="non-scaling-stroke" />
                      </svg>
                      <div className="relative z-10 px-6 text-center flex flex-col items-center justify-center gap-0.5 max-w-full">
                        {isInlineEditing ? renderInlineInputs(false) : (
                          <>
                            <div className="text-[12.5px] font-semibold text-zinc-100 leading-tight truncate max-w-full">{node.title}</div>
                            {node.subtitle && <div className="text-[10px] text-zinc-400 leading-tight truncate max-w-full">{node.subtitle}</div>}
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {node.type === 'database' && (
                    <div className="relative w-full h-full flex flex-col justify-center">
                      <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
                        <path d="M 4 18 L 4 82 C 4 92 48 98 100 98 C 152 98 196 92 196 82 L 196 18 Z" fill={isFocus ? '#17171d' : '#131317'} stroke={isFocus ? pal.focus : pal.border} strokeWidth="1.5" strokeDasharray={node.borderStyle === 'dashed' ? '5 4' : node.borderStyle === 'dotted' ? '2 3' : undefined} vectorEffect="non-scaling-stroke" />
                        <ellipse cx="100" cy="18" rx="96" ry="13" fill={isFocus ? '#1f1f27' : '#18181e'} stroke={isFocus ? pal.focus : pal.border} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                      </svg>
                      <div className="relative z-10 pt-4 px-4 flex items-center gap-2.5 min-w-0">
                        <FlowIcon name={node.icon || 'database'} size={18} />
                        {isInlineEditing ? renderInlineInputs(false) : (
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold text-zinc-100 truncate">{node.title}</div>
                            {node.subtitle && <div className="text-[10.5px] text-zinc-400 truncate">{node.subtitle}</div>}
                          </div>
                        )}
                        {node.status !== 'none' && <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT_CLS[node.status]}`} />}
                      </div>
                    </div>
                  )}

                  {node.type === 'pill' && (
                    <div style={frameStyle} className={`w-full h-full rounded-full px-4 flex items-center justify-center gap-2 transition-all duration-300 ${isFocus ? 'bg-[#17171d]' : 'bg-[#121216]'}`}>
                      <FlowIcon name={node.icon || 'zap'} size={15} />
                      {isInlineEditing ? renderInlineInputs(true) : <span className="text-[12.5px] font-semibold text-zinc-100 truncate">{node.title}</span>}
                      {node.status !== 'none' && <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT_CLS[node.status]}`} />}
                    </div>
                  )}

                  {node.type === 'note' && (
                    <div style={{ ...frameStyle, borderLeftWidth: '3px', borderLeftColor: pal.pulse }} className="w-full h-full rounded-xl bg-[#141418]/92 px-3.5 py-2.5 flex flex-col gap-1 overflow-hidden">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-100">
                        <FlowIcon name={node.icon || 'file-text'} size={13} />
                        {isInlineEditing ? renderInlineInputs(false) : <span className="truncate">{node.title}</span>}
                      </div>
                      {!isInlineEditing && node.subtitle && <div className="text-[11px] text-zinc-400 leading-relaxed overflow-hidden">{node.subtitle}</div>}
                    </div>
                  )}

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
                          className={`absolute ${posCls} w-3 h-3 rounded-full bg-[#09090b] border-2 border-sky-400 cursor-crosshair z-40 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-100'} hover:scale-125 hover:bg-sky-400`}
                        />
                      ))}
                    </>
                  )}

                  {mode === 'edit' && isSelected && selectedNodeIds.length <= 1 && !isInlineEditing && (
                    <div
                      onPointerDown={(e) => startNodeInteraction(e, node, true)}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-sm bg-sky-400 border-2 border-[#09090b] cursor-nwse-resize z-40"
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
