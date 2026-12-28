import React, { useMemo, useRef, useState } from 'react';
import { Map as MapIcon, X } from 'lucide-react';
import { STAGE_H, STAGE_W, resolveEffectiveNode } from '../engine/layout';
import { useFlowStore } from '../store/useFlowStore';

const MINI_W = 168;
const MINI_H = 104;

export const Minimap: React.FC = () => {
  const { doc, sceneIdx, mode, zenMode, panX, panY, zoom, setViewport } = useFlowStore();
  const [open, setOpen] = useState(true);
  const draggingRef = useRef(false);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const scenesEnabled = doc.enableScenes !== false;

  const { nodes, bounds, scale } = useMemo(() => {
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
    return { nodes: eff, bounds: { minX, minY, w, h }, scale: s };
  }, [doc.nodes, scene]);

  if (mode !== 'edit' || zenMode) return null;

  if (!open) {
    return (
      <button
        type="button"
        title="展开无限画布小地图"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="absolute right-4 bottom-14 z-30 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#121216]/90 px-2 py-1 text-[11px] text-zinc-400 hover:text-white backdrop-blur-md cursor-pointer"
      >
        <MapIcon size={12} /> 小地图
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
      className="absolute right-4 bottom-14 z-30 rounded-xl border border-white/12 bg-[#101014]/92 shadow-2xl backdrop-blur-xl overflow-hidden"
    >
      <div className="px-2 py-1 border-b border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-400">
        <span className="inline-flex items-center gap-1"><MapIcon size={10} /> 缩略导航 · {Math.round(zoom * 100)}%</span>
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
        {nodes.map((n) => {
          const x = (n.x - bounds.minX) * scale + offsetX;
          const y = (n.y - bounds.minY) * scale + offsetY;
          const w = Math.max(4, n.w * scale);
          const h = Math.max(3, n.h * scale);
          return (
            <rect
              key={n.id}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={n.type === 'pill' ? 4 : 1.5}
              fill={n.type === 'group' ? 'rgba(255,255,255,0.03)' : n.vis === 'focus' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.22)'}
              stroke={n.type === 'group' ? 'rgba(255,255,255,0.18)' : 'none'}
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
