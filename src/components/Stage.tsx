import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { STAGE_H, STAGE_W, resolveEffectiveNode, resolveSceneCamera } from '../engine/layout';
import { buildOrthogonalPath, getPortCoord, type Point } from '../engine/router';
import { useFlowStore } from '../store/useFlowStore';
import type { EffectiveNode, FlowEdge, NodeAccent, PortSide } from '../schema/flowpic';
import { FlowIcon } from './BrandIcons';
import { ContextMenu, type ContextMenuTarget } from './ContextMenu';

const MORPH_TRANSITION = {
  duration: 0.65,
  ease: [0.22, 1, 0.36, 1] as const,
};

const ACCENT_FOCUS_STYLES: Record<NodeAccent, string> = {
  neutral: 'border-white/88 shadow-[0_0_0_1px_rgba(255,255,255,0.14),0_8px_32px_rgba(0,0,0,0.58)]',
  sky: 'border-sky-400/90 shadow-[0_0_0_1px_rgba(56,189,248,0.22),0_8px_32px_rgba(14,165,233,0.18)]',
  emerald: 'border-emerald-400/90 shadow-[0_0_0_1px_rgba(52,211,153,0.22),0_8px_32px_rgba(16,185,129,0.18)]',
  amber: 'border-amber-400/90 shadow-[0_0_0_1px_rgba(251,191,36,0.22),0_8px_32px_rgba(245,158,11,0.18)]',
  rose: 'border-rose-400/90 shadow-[0_0_0_1px_rgba(251,113,133,0.22),0_8px_32px_rgba(244,63,94,0.18)]',
  violet: 'border-violet-400/90 shadow-[0_0_0_1px_rgba(167,139,250,0.22),0_8px_32px_rgba(139,92,246,0.18)]',
};

const ACCENT_NORMAL_STYLES: Record<NodeAccent, string> = {
  neutral: 'border-white/10',
  sky: 'border-sky-400/28',
  emerald: 'border-emerald-400/28',
  amber: 'border-amber-400/28',
  rose: 'border-rose-400/28',
  violet: 'border-violet-400/28',
};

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

export const Stage: React.FC<StageProps> = ({ stageRef }) => {
  const {
    doc,
    sceneIdx,
    mode,
    selectedType,
    selectedId,
    connectMode,
    connectSourceId,
    select,
    updateNode,
    moveOrResizeNode,
    addEdge,
    handleConnectClick,
  } = useFlowStore();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [editZoom, setEditZoom] = useState(1);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineSub, setInlineSub] = useState('');
  const [wireDraft, setWireDraft] = useState<WireDraft | null>(null);
  const [guides, setGuides] = useState<SnapGuides>({ x: null, y: null });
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
        const d = buildOrthogonalPath(p1, p2, edge.fromPort ?? 'bottom', edge.toPort ?? 'top');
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

  // Start direct port-to-port drag wiring
  const startPortWire = (e: React.PointerEvent, node: EffectiveNode, port: PortSide) => {
    if (mode !== 'edit' || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);

    const startPt = getPortCoord(node, port, 0.5);
    setWireDraft({ fromId: node.id, fromPort: port, startPt, curPt: startPt, hoverTargetId: null });

    const findTargetNode = (pt: Point): EffectiveNode | null => {
      // Prefer cards over background groups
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
      if (target) {
        const toPort = pickNearestPort(target, curPt);
        addEdge(node.id, target.id, port, toPort);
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

  // Drag / Resize with Magnetic Alignment Guides
  const startNodeInteraction = (e: React.PointerEvent, node: EffectiveNode, isResize: boolean) => {
    if (mode !== 'edit' || e.button !== 0 || editingNodeId === node.id) return;
    e.stopPropagation();
    setContextMenu(null);

    if (connectMode) {
      handleConnectClick(node.id);
      return;
    }

    select('node', node.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = node.x;
    const origY = node.y;
    const origW = node.w;
    const origH = node.h;
    let moved = false;

    const others = effectiveNodes.filter((n) => n.id !== node.id && n.vis !== 'hidden' && n.type !== 'group');

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!moved && Math.hypot(rawDx, rawDy) < 3) return;
      if (!moved) {
        moved = true;
        setDraggingId(node.id);
      }
      const dx = rawDx / effectiveScale;
      const dy = rawDy / effectiveScale;

      if (isResize) {
        moveOrResizeNode(node.id, {
          w: Math.max(96, Math.round((origW + dx) / 8) * 8),
          h: Math.max(40, Math.round((origH + dy) / 8) * 8),
        });
      } else {
        let nx = Math.round((origX + dx) / 8) * 8;
        let ny = Math.round((origY + dy) / 8) * 8;
        let snapX: number | null = null;
        let snapY: number | null = null;
        const myCx = nx + origW / 2;
        const myCy = ny + origH / 2;

        for (const o of others) {
          const oCx = o.x + o.w / 2;
          const oCy = o.y + o.h / 2;
          if (Math.abs(myCx - oCx) <= 7) {
            nx = Math.round(oCx - origW / 2);
            snapX = oCx;
          } else if (Math.abs(nx - o.x) <= 7) {
            nx = o.x;
            snapX = o.x;
          }
          if (Math.abs(myCy - oCy) <= 7) {
            ny = Math.round(oCy - origH / 2);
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
        setDraggingId(null);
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

  return (
    <section
      ref={viewportRef}
      onWheel={(e) => {
        if (mode === 'edit' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          setEditZoom((z) => Math.max(0.55, Math.min(1.75, Number((z + delta).toFixed(2)))));
        }
      }}
      onClick={() => {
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
      {connectMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-4 py-1.5 text-xs text-emerald-300 backdrop-blur-md">
          连线模式：点击起点节点，再点击终点节点完成正交连线（Esc 退出）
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
          {/* Orthogonal Rounded SVG Edges + Alignment Guides + Live Drag Wire */}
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
            </defs>

            {/* Magnetic Snap Guides */}
            {guides.x !== null && (
              <line x1={guides.x} y1={0} x2={guides.x} y2={STAGE_H} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}
            {guides.y !== null && (
              <line x1={0} y1={guides.y} x2={STAGE_W} y2={guides.y} stroke="rgba(56,189,248,0.55)" strokeWidth={1} strokeDasharray="4 4" />
            )}

            {renderedEdges.map(({ edge, idx, p1, p2, d, lx, ly, isDim, isFocus }) => {
              const isSelected = selectedType === 'edge' && selectedId === edge.id;
              const opacity = isDim ? 0.14 : isFocus ? 1 : 0.72;
              const estW = edge.label ? Math.max(54, edge.label.length * 7.2 + 16) : 0;

              return (
                <g key={edge.id} style={{ opacity, transition: 'opacity 0.45s ease' }}>
                  <path
                    id={`fp-edge-path-${idx}`}
                    d={d}
                    fill="none"
                    stroke={isSelected ? '#60a5fa' : isFocus ? 'rgba(255,255,255,0.48)' : 'rgba(255,255,255,0.22)'}
                    strokeWidth={isSelected ? 2 : isFocus ? 1.4 : 1.25}
                    strokeDasharray={edge.dashed ? '4 4' : undefined}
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
                  <circle cx={p1.x} cy={p1.y} r={3.1} fill="#09090b" stroke={isFocus ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.55)'} strokeWidth={1.25} />
                  <circle cx={p2.x} cy={p2.y} r={3.1} fill="#09090b" stroke={isFocus ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.55)'} strokeWidth={1.25} />
                  {!isDim && edge.pulse !== false && (
                    <circle id={`fp-edge-pulse-${idx}`} cx={p1.x} cy={p1.y} r={2.6} fill="#ffffff" filter="url(#fpPulseGlow)" opacity={0.9} />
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

            {/* Live Direct Port-to-Port Drag Preview Wire */}
            {wireDraft && (
              <g>
                <path
                  d={buildOrthogonalPath(wireDraft.startPt, wireDraft.curPt, wireDraft.fromPort, 'top')}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                <circle cx={wireDraft.curPt.x} cy={wireDraft.curPt.y} r={4} fill="#38bdf8" />
              </g>
            )}
          </svg>

          {/* Morphing Nodes Layer */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            {effectiveNodes.map((node) => {
              const isSelected = selectedType === 'node' && selectedId === node.id;
              const isSource = connectMode && connectSourceId === node.id;
              const isWireHover = wireDraft?.hoverTargetId === node.id;
              const isDragging = draggingId === node.id;
              const isInlineEditing = editingNodeId === node.id;
              const opacity =
                node.vis === 'hidden' ? 0 : node.vis === 'dim' ? 0.14 : node.vis === 'context' ? 0.75 : 1;

              const baseRing = isWireHover
                ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#09090b]'
                : isSource
                  ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#09090b]'
                  : isSelected && mode === 'edit'
                    ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#09090b]'
                    : '';

              const focusBorder = ACCENT_FOCUS_STYLES[node.accent] ?? ACCENT_FOCUS_STYLES.neutral;
              const normalBorder = ACCENT_NORMAL_STYLES[node.accent] ?? ACCENT_NORMAL_STYLES.neutral;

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
                  {node.type === 'group' ? (
                    <div
                      className={`w-full h-full rounded-2xl border border-dashed transition-colors duration-300 ${
                        node.vis === 'focus' ? 'border-white/55 bg-white/[0.022]' : 'border-white/16 bg-white/[0.01]'
                      }`}
                    >
                      <div
                        className={`absolute -top-3 left-5 inline-flex items-center gap-1.5 rounded bg-[#09090b] px-2 py-0.5 text-[11.5px] whitespace-nowrap ${
                          node.vis === 'focus' ? 'text-zinc-200' : 'text-zinc-400'
                        }`}
                      >
                        <FlowIcon name={node.icon} size={12} />
                        {isInlineEditing ? (
                          <input
                            autoFocus
                            value={inlineTitle}
                            onChange={(e) => setInlineTitle(e.target.value)}
                            onBlur={commitInlineEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit();
                              if (e.key === 'Escape') setEditingNodeId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-zinc-900 border border-sky-400 rounded px-1.5 py-0 text-xs text-white outline-none w-44"
                          />
                        ) : (
                          <span>{node.title}</span>
                        )}
                      </div>
                    </div>
                  ) : node.type === 'grid-group' ? (
                    <div
                      className={`w-full h-full rounded-[14px] border flex flex-col overflow-hidden transition-all duration-300 ${
                        node.variant === 'compact' ? 'justify-center px-4' : 'p-2.5 gap-2.5'
                      } ${
                        node.vis === 'focus'
                          ? `bg-[#121216]/95 ${focusBorder}`
                          : `bg-[#101014]/88 shadow-[0_6px_24px_rgba(0,0,0,0.4)] ${normalBorder}`
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-zinc-200 shrink-0">
                        <FlowIcon name={node.icon} size={13} />
                        {isInlineEditing ? (
                          <input
                            autoFocus
                            value={inlineTitle}
                            onChange={(e) => setInlineTitle(e.target.value)}
                            onBlur={commitInlineEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit();
                              if (e.key === 'Escape') setEditingNodeId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-zinc-900 border border-sky-400 rounded px-1.5 py-0 text-xs text-white outline-none w-44"
                          />
                        ) : (
                          <span>{node.title}</span>
                        )}
                        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10.5px] text-zinc-400 tabular-nums">
                          {node.items?.length ?? 0}
                        </span>
                      </div>

                      {node.variant !== 'compact' && (
                        <div className="grid gap-2 flex-1 min-h-0" style={{ gridTemplateColumns: `repeat(${node.cols ?? 3}, minmax(0, 1fr))` }}>
                          {(node.items ?? []).map((it, i) => {
                            const spacious = (node.cols ?? 3) <= 4;
                            return (
                              <motion.div
                                layout
                                key={`${it.title}-${i}`}
                                transition={MORPH_TRANSITION}
                                className={`rounded-[10px] border border-white/8 bg-white/[0.03] flex min-w-0 ${
                                  spacious
                                    ? 'flex-row items-center justify-start gap-2.5 px-3.5 py-2 text-left'
                                    : 'flex-col items-center justify-center gap-1 px-1.5 py-2 text-center'
                                }`}
                              >
                                <FlowIcon name={it.icon} size={spacious ? 22 : 20} />
                                <div className="min-w-0 flex flex-col">
                                  <div className={`font-semibold text-zinc-100 truncate ${spacious ? 'text-[12.5px]' : 'text-[11px]'}`}>
                                    {it.title}
                                  </div>
                                  {it.sub && (
                                    <div className={`text-zinc-400 truncate ${spacious ? 'text-[10.5px]' : 'text-[9.5px]'}`}>
                                      {it.sub}
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`w-full h-full border flex overflow-hidden transition-all duration-300 ${
                        node.variant === 'compact'
                          ? 'rounded-[10px] items-center justify-center px-3.5 bg-[#111114]'
                          : node.variant === 'vertical'
                            ? 'rounded-[13px] flex-col items-center justify-center text-center p-2.5 gap-1.5 bg-[#131316]'
                            : 'rounded-[13px] items-center justify-between px-4 gap-3 bg-[#131316]'
                      } ${
                        node.vis === 'focus'
                          ? `bg-[#16161b] ${focusBorder}`
                          : `shadow-[0_4px_18px_rgba(0,0,0,0.35)] ${normalBorder}`
                      }`}
                    >
                      <div className={`flex items-center min-w-0 flex-1 ${node.variant === 'vertical' ? 'flex-col gap-1.5' : 'gap-3'}`}>
                        <FlowIcon name={node.icon} size={node.variant === 'compact' ? 16 : 22} />
                        {isInlineEditing ? (
                          <div className="flex flex-col gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                            <input
                              autoFocus
                              value={inlineTitle}
                              onChange={(e) => setInlineTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit();
                                if (e.key === 'Escape') setEditingNodeId(null);
                              }}
                              className="w-full bg-zinc-900 border border-sky-400 rounded px-1.5 py-0.5 text-xs font-semibold text-white outline-none"
                            />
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
                          </div>
                        ) : (
                          <div className="flex flex-col min-w-0">
                            <div className={`font-semibold text-zinc-100 truncate leading-tight ${node.variant === 'compact' ? 'text-[12.5px] font-medium' : 'text-[13.5px]'}`}>
                              {node.title}
                            </div>
                            {node.subtitle && node.variant !== 'compact' && (
                              <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">
                                {node.subtitle}
                              </div>
                            )}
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
                        <div className="text-zinc-500 shrink-0">
                          <FlowIcon name={node.badgeIcon} size={15} />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactive 4-Side Port Handles for Direct Drag Wiring in Edit Mode */}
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
                          className={`absolute ${posCls} w-3 h-3 rounded-full bg-[#09090b] border-2 border-sky-400 cursor-crosshair z-40 transition-opacity ${
                            isSelected ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-100'
                          } hover:scale-125 hover:bg-sky-400`}
                        />
                      ))}
                    </>
                  )}

                  {/* Resize handle in edit mode */}
                  {mode === 'edit' && isSelected && !isInlineEditing && (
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

      {/* Edit-mode Zoom Controls */}
      {mode === 'edit' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-4 bottom-4 z-30 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#121216]/90 px-1.5 py-1 backdrop-blur-md text-[11px] text-zinc-300"
        >
          <button
            type="button"
            title="缩小"
            onClick={() => setEditZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
          >
            <Minus size={12} />
          </button>
          <span className="w-10 text-center tabular-nums">{Math.round(editZoom * 100)}%</span>
          <button
            type="button"
            title="放大"
            onClick={() => setEditZoom((z) => Math.min(1.75, Number((z + 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
          >
            <Plus size={12} />
          </button>
          <button
            type="button"
            title="重置缩放"
            onClick={() => setEditZoom(1)}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
          >
            <Maximize2 size={12} />
          </button>
        </div>
      )}

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  );
};
