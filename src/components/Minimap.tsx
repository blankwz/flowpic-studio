import React, { useMemo, useRef, useState } from 'react';
import { Map as MapIcon, X } from 'lucide-react';
import { STAGE_H, STAGE_W, resolveEffectiveNode } from '../engine/layout';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';

const MINI_W = 168;
const MINI_H = 104;

const MINI_ACCENT: Record<string, string> = {
  neutral: 'rgba(255,255,255,0.28)',
  sky: 'rgba(125,211,252,0.65)',
  emerald: 'rgba(110,231,183,0.65)',
  amber: 'rgba(252,211,77,0.65)',
  rose: 'rgba(253,164,175,0.65)',
  violet: 'rgba(196,181,253,0.65)',
};

export const Minimap: React.FC = () => {
  const { doc, sceneIdx, mode, zenMode, panX, panY, zoom, setViewport } = useFlowStore();
  const { t } = useI18n();
  const [open, setOpen] = useState(true);
  const draggingRef = useRef(false);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const scenesEnabled = doc.enableScenes !== false;

  const { nodes, edges, bounds, scale } = useMemo(() => {
    const eff = doc.nodes
      .map((n) => resolveEffectiveNode(n, scene, scenesEnabled))
      .filter((n) => n.vis !== 'hidden');

    let minX = 0;
    let maxX = STAGE_W;
    let minY = 0;
    let maxY = STAGE_H;

    eff.forEach((n) => {
      minX = Math.min(minX, n.x - 80);
      maxX = Math.max(maxX, n.x + n.w + 80);
      minY = Math.min(minY, n.y - 80);
      maxY = Math.max(maxY, n.y + n.h + 80);
    });

    const w = Math.max(STAGE_W, maxX - minX);
    const h = Math.max(STAGE_H, maxY - minY);
    const s = Math.min((MINI_W - 12) / w, (MINI_H - 12) / h);
    const nodeMap = new Map(eff.map((n) => [n.id, n]));
    const mappedEdges = doc.edges
      .map((e) => {
        const a = nodeMap.get(e.from);
        const b = nodeMap.get(e.to);
        if (!a || !b) return null;
        return {
          id: e.id,
          x1: a.x + a.w / 2,
          y1: a.y + a.h / 2,
          x2: b.x + b.w / 2,
          y2: b.y + b.h / 2,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return { nodes: eff, edges: mappedEdges, bounds: { minX, minY, w, h }, scale: s };
  }, [doc.nodes, doc.edges, scene, scenesEnabled]);

  if (mode !== 'edit' || zenMode) return null;

  if (!open) {
    return (
      <button
        type="button"
        title={t('展开无限画布小地图', 'Show Canvas Minimap')}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        onWheel={(e) => e.stopPropagation()}
        className="absolute right-4 bottom-14 z-30 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#121216]/90 px-2 py-1 text-[11px] text-zinc-400 hover:text-white backdrop-blur-md cursor-pointer"
      >
        <MapIcon size={12} /> {t('小地图', 'Minimap')}
      </button>
    );
  }

  const offsetX = (MINI_W - bounds.w * scale) / 2;
  const offsetY = (MINI_H - bounds.h * scale) / 2;

  // Approximate current viewport rect in world coordinates
  const vpW = STAGE_W / zoom;
  const vpH = STAGE_H / zoom;
  const vpCenterX = STAGE_W / 2 - panX / zoom;
  const vpCenterY = STAGE_H / 2 - panY / zoom;
  const vpLeft = (vpCenterX - vpW / 2 - bounds.minX) * scale + offsetX;
  const vpTop = (vpCenterY - vpH / 2 - bounds.minY) * scale + offsetY;
  const vpRectW = vpW * scale;
  const vpRectH = vpH * scale;

  const panToPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const worldX = (mx - offsetX) / scale + bounds.minX;
    const worldY = (my - offsetY) / scale + bounds.minY;
    const nextPanX = (STAGE_W / 2 - worldX) * zoom;
    const nextPanY = (STAGE_H / 2 - worldY) * zoom;
    setViewport(nextPanX, nextPanY, zoom);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    panToPointer(e);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    panToPointer(e);
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute right-4 bottom-14 z-30 rounded-xl border border-white/12 bg-[#101014]/92 shadow-2xl backdrop-blur-xl overflow-hidden"
    >
      <div className="px-2 py-1 border-b border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-400">
        <span className="inline-flex items-center gap-1"><MapIcon size={10} /> {t('缩略导航', 'Minimap')} · {Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setOpen(false)} className="text-zinc-500 hover:text-white cursor-pointer">
          <X size={11} />
        </button>
      </div>
      <svg
        width={MINI_W}
        height={MINI_H}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="block cursor-grab active:cursor-grabbing select-none"
      >
        {edges.map((e) => (
          <line
            key={e.id}
            x1={(e.x1 - bounds.minX) * scale + offsetX}
            y1={(e.y1 - bounds.minY) * scale + offsetY}
            x2={(e.x2 - bounds.minX) * scale + offsetX}
            y2={(e.y2 - bounds.minY) * scale + offsetY}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={0.8}
          />
        ))}
        {nodes.map((n) => {
          const x = (n.x - bounds.minX) * scale + offsetX;
          const y = (n.y - bounds.minY) * scale + offsetY;
          const w = Math.max(4, n.w * scale);
          const h = Math.max(3, n.h * scale);
          const accentColor = MINI_ACCENT[n.accent ?? 'neutral'] ?? MINI_ACCENT.neutral;
          return (
            <rect
              key={n.id}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={n.type === 'pill' ? 4 : 1.5}
              fill={n.type === 'group' ? 'rgba(255,255,255,0.03)' : n.vis === 'focus' ? 'rgba(255,255,255,0.68)' : accentColor}
              stroke={n.type === 'group' ? 'rgba(255,255,255,0.22)' : 'none'}
              strokeDasharray={n.type === 'group' ? '2 2' : undefined}
            />
          );
        })}

        {/* Active Viewport Indicator */}
        <rect
          x={vpLeft}
          y={vpTop}
          width={Math.max(12, vpRectW)}
          height={Math.max(8, vpRectH)}
          rx={2}
          fill="rgba(125,211,252,0.08)"
          stroke="rgba(125,211,252,0.8)"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
};
