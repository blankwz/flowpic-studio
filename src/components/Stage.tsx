import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { STAGE_H, STAGE_W, resolveEffectiveNode, resolveSceneCamera } from '../engine/layout';
import { buildOrthogonalPath, getPortCoord } from '../engine/router';
import { useFlowStore } from '../store/useFlowStore';
import type { EffectiveNode, FlowEdge } from '../schema/flowpic';
import { FlowIcon } from './BrandIcons';
import { ContextMenu, type ContextMenuTarget } from './ContextMenu';

const MORPH_TRANSITION = {
  duration: 0.65,
  ease: [0.22, 1, 0.36, 1] as const,
};

interface StageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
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
    moveOrResizeNode,
    handleConnectClick,
  } = useFlowStore();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];

  // Responsive stage auto-scaling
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

  // Smooth 60fps glowing pulse animation along active SVG edges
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

  // Convert client pointer coordinates to logical 1280x620 stage coordinates
  const clientToStage = (clientX: number, clientY: number) => {
    const stageEl = stageRef.current;
    if (!stageEl) return { x: 640, y: 280 };
    const rect = stageEl.getBoundingClientRect();
    const x = (clientX - rect.left) / stageScale;
    const y = (clientY - rect.top) / stageScale;
    return {
      x: Math.max(40, Math.min(STAGE_W - 40, Math.round(x))),
      y: Math.max(40, Math.min(STAGE_H - 40, Math.round(y))),
    };
  };

  // Pointer drag / resize handler in Edit mode (left button only, 3px drag threshold)
  const startNodeInteraction = (e: React.PointerEvent, node: EffectiveNode, isResize: boolean) => {
    if (mode !== 'edit' || e.button !== 0) return;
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

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!moved && Math.hypot(rawDx, rawDy) < 3) return;
      if (!moved) {
        moved = true;
        setDraggingId(node.id);
      }
      const dx = rawDx / stageScale;
      const dy = rawDy / stageScale;
      if (isResize) {
        moveOrResizeNode(node.id, {
          w: Math.max(96, Math.round((origW + dx) / 8) * 8),
          h: Math.max(40, Math.round((origH + dy) / 8) * 8),
        });
      } else {
        moveOrResizeNode(node.id, {
          x: Math.round((origX + dx) / 8) * 8,
          y: Math.round((origY + dy) / 8) * 8,
        });
      }
    };

    const onUp = () => {
      if (moved) setDraggingId(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <section
      ref={viewportRef}
      onClick={() => {
        setContextMenu(null);
        if (mode === 'edit') select(null, null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        const pt = clientToStage(e.clientX, e.clientY);
        setContextMenu({
          kind: 'canvas',
          clientX: e.clientX,
          clientY: e.clientY,
          stageX: pt.x,
          stageY: pt.y,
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
        className="relative origin-center transition-transform duration-300"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `translateY(-28px) scale(${stageScale.toFixed(4)})`,
        }}
      >
        <motion.div
          className="absolute inset-0 origin-[640px_280px]"
          animate={{ x: camera.tx, y: camera.ty, scale: camera.scale }}
          transition={MORPH_TRANSITION}
        >
          {/* Orthogonal Rounded SVG Edges */}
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
                      setContextMenu({
                        kind: 'edge',
                        clientX: e.clientX,
                        clientY: e.clientY,
                        edgeId: edge.id,
                      });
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
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={11}
                        fontWeight={500}
                        fill={isFocus ? '#e4e4e7' : '#a1a1aa'}
                      >
                        {edge.label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Morphing Nodes Layer */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            {effectiveNodes.map((node) => {
              const isSelected = selectedType === 'node' && selectedId === node.id;
              const isSource = connectMode && connectSourceId === node.id;
              const isDragging = draggingId === node.id;
              const opacity =
                node.vis === 'hidden' ? 0 : node.vis === 'dim' ? 0.14 : node.vis === 'context' ? 0.75 : 1;

              const baseRing = isSource
                ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#09090b]'
                : isSelected && mode === 'edit'
                  ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#09090b]'
                  : '';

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
                    // Prevent bubbling to viewport onClick which clears selection!
                    e.stopPropagation();
                    setContextMenu(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    select('node', node.id);
                    setContextMenu({
                      kind: 'node',
                      clientX: e.clientX,
                      clientY: e.clientY,
                      nodeId: node.id,
                    });
                  }}
                  className={[
                    'absolute pointer-events-auto',
                    node.vis === 'hidden' ? 'pointer-events-none' : '',
                    mode === 'edit' ? (connectMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing') : '',
                    node.type === 'group' ? 'z-0' : node.type === 'grid-group' ? 'z-10' : 'z-20',
                    baseRing,
                  ].join(' ')}
                >
                  {node.type === 'group' ? (
                    <div
                      className={`w-full h-full rounded-2xl border border-dashed transition-colors duration-300 ${
                        node.vis === 'focus'
                          ? 'border-white/55 bg-white/[0.022]'
                          : 'border-white/16 bg-white/[0.01]'
                      }`}
                    >
                      <div
                        className={`absolute -top-3 left-5 inline-flex items-center gap-1.5 rounded bg-[#09090b] px-2 py-0.5 text-[11.5px] whitespace-nowrap ${
                          node.vis === 'focus' ? 'text-zinc-200' : 'text-zinc-400'
                        }`}
                      >
                        <FlowIcon name={node.icon} size={12} />
                        <span>{node.title}</span>
                      </div>
                    </div>
                  ) : node.type === 'grid-group' ? (
                    <div
                      className={`w-full h-full rounded-[14px] border flex flex-col overflow-hidden transition-all duration-300 ${
                        node.variant === 'compact' ? 'justify-center px-4' : 'p-2.5 gap-2.5'
                      } ${
                        node.vis === 'focus'
                          ? 'border-white/88 bg-[#121216]/95 shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_10px_36px_rgba(0,0,0,0.6)]'
                          : 'border-white/10 bg-[#101014]/88 shadow-[0_6px_24px_rgba(0,0,0,0.4)]'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-zinc-200 shrink-0">
                        <FlowIcon name={node.icon} size={13} />
                        <span>{node.title}</span>
                        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10.5px] text-zinc-400 tabular-nums">
                          {node.items?.length ?? 0}
                        </span>
                      </div>

                      {node.variant !== 'compact' && (
                        <div
                          className="grid gap-2 flex-1 min-h-0"
                          style={{ gridTemplateColumns: `repeat(${node.cols ?? 3}, minmax(0, 1fr))` }}
                        >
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
                          ? 'border-white/88 bg-[#16161b] shadow-[0_0_0_1px_rgba(255,255,255,0.14),0_8px_32px_rgba(0,0,0,0.58)]'
                          : 'border-white/10 shadow-[0_4px_18px_rgba(0,0,0,0.35)]'
                      }`}
                    >
                      <div className={`flex items-center min-w-0 ${node.variant === 'vertical' ? 'flex-col gap-1.5' : 'gap-3'}`}>
                        <FlowIcon name={node.icon} size={node.variant === 'compact' ? 16 : 22} />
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
                      </div>

                      {node.variant === 'default' && node.badge && (
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-white/8 bg-white/[0.045] px-2 py-0.5 text-[11px] text-zinc-400 shrink-0 whitespace-nowrap">
                          {node.badgeIcon && <FlowIcon name={node.badgeIcon} size={12} />}
                          <span>{node.badge}</span>
                        </div>
                      )}
                      {node.variant === 'default' && !node.badge && node.badgeIcon && (
                        <div className="text-zinc-500 shrink-0">
                          <FlowIcon name={node.badgeIcon} size={15} />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Resize handle in edit mode */}
                  {mode === 'edit' && isSelected && (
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

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  );
};
