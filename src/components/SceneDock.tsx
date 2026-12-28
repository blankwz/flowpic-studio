import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, Plus, Trash2 } from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { FlowIcon } from './BrandIcons';

export const SceneDock: React.FC = () => {
  const {
    doc,
    sceneIdx,
    mode,
    zenMode,
    isPlaying,
    setSceneIdx,
    nextScene,
    addScene,
    updateCurrentScene,
    moveScene,
    duplicateScene,
    deleteScene,
  } = useFlowStore();
  const [progress, setProgress] = useState(0);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const progressRef = useRef(0);

  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const scenesEnabled = doc.enableScenes !== false;

  useEffect(() => {
    progressRef.current = 0;
    setProgress(0);
    setEditingIdx(null);
  }, [sceneIdx, doc]);

  useEffect(() => {
    if (!scenesEnabled || !isPlaying || mode !== 'present' || doc.scenes.length <= 1) return;
    let rafId = 0;
    let last = performance.now();
    const dur = doc.autoPlayMs ?? 3600;

    const tick = (ts: number) => {
      const dt = Math.min(100, ts - last);
      last = ts;
      const next = progressRef.current + dt / dur;
      if (next >= 1) {
        progressRef.current = 0;
        setProgress(0);
        nextScene();
      } else {
        progressRef.current = next;
        setProgress(next);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [scenesEnabled, isPlaying, mode, doc.scenes.length, doc.autoPlayMs, nextScene]);

  if (!scenesEnabled || zenMode) return null;

  const commitRename = () => {
    if (editingIdx !== null && draftLabel.trim()) {
      updateCurrentScene({ label: draftLabel.trim() });
    }
    setEditingIdx(null);
  };

  return (
    <div
      className={`fixed bottom-4 z-30 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 transition-all duration-300 ${
        mode === 'edit' ? 'left-[calc(50%-150px)]' : 'left-1/2'
      }`}
    >
      <div className="relative overflow-hidden rounded-[14px] border border-white/10 bg-[#111115]/93 px-3 pt-2 pb-2.5 shadow-[0_16px_48px_rgba(0,0,0,0.68)] backdrop-blur-xl flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-0.5 flex-nowrap overflow-x-auto max-w-full no-scrollbar">
          {doc.scenes.map((sc, i) => {
            const active = i === sceneIdx;
            const isRenaming = mode === 'edit' && editingIdx === i;
            return (
              <div
                key={sc.id}
                className={`inline-flex items-center rounded-[7px] transition-colors ${
                  active ? 'bg-white/12 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                {isRenaming ? (
                  <input
                    autoFocus
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingIdx(null);
                    }}
                    className="w-28 bg-zinc-900 border border-sky-400 rounded px-2 py-1 text-[11.5px] text-white outline-none mx-0.5"
                  />
                ) : (
                  <button
                    type="button"
                    title={mode === 'edit' ? '单击切换分镜，双击原地改名' : sc.label}
                    onClick={() => setSceneIdx(i)}
                    onDoubleClick={() => {
                      if (mode !== 'edit') return;
                      setSceneIdx(i);
                      setEditingIdx(i);
                      setDraftLabel(sc.label);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium whitespace-nowrap cursor-pointer"
                  >
                    <FlowIcon name={sc.icon} size={13} />
                    <span>{sc.label}</span>
                  </button>
                )}

                {mode === 'edit' && active && !isRenaming && (
                  <div className="inline-flex items-center gap-0.5 pr-1.5 border-l border-white/10 pl-1">
                    <button
                      type="button"
                      title="左移分镜"
                      disabled={i === 0}
                      onClick={(e) => { e.stopPropagation(); moveScene(-1); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowLeft size={10} />
                    </button>
                    <button
                      type="button"
                      title="右移分镜"
                      disabled={i === doc.scenes.length - 1}
                      onClick={(e) => { e.stopPropagation(); moveScene(1); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowRight size={10} />
                    </button>
                    <button
                      type="button"
                      title="复制分镜"
                      onClick={(e) => { e.stopPropagation(); duplicateScene(); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white cursor-pointer"
                    >
                      <Copy size={10} />
                    </button>
                    {doc.scenes.length > 1 && (
                      <button
                        type="button"
                        title="删除分镜"
                        onClick={(e) => { e.stopPropagation(); deleteScene(); }}
                        className="p-0.5 rounded text-zinc-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {mode === 'edit' && (
            <button
              type="button"
              title="新建演示分镜"
              onClick={addScene}
              className="ml-1 inline-flex items-center gap-1 rounded-[7px] border border-dashed border-white/20 px-2 py-1.5 text-[11px] text-zinc-300 hover:border-white/50 hover:text-white hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={12} /> 新建分镜
            </button>
          )}
        </div>

        {(scene?.captionZh || scene?.captionEn) && (
          <div className="text-center px-2 max-w-[680px] flex flex-col gap-0.5">
            {scene.captionZh && <div className="text-[12.5px] text-zinc-200 leading-snug">{scene.captionZh}</div>}
            {scene.captionEn && <div className="text-[11px] text-zinc-500 leading-snug">{scene.captionEn}</div>}
          </div>
        )}

        <div className="absolute left-0 right-0 bottom-0 h-[2px] bg-white/5">
          <div
            className="h-full bg-white/85 transition-[width] duration-75 ease-linear"
            style={{ width: mode === 'present' ? `${Math.min(100, progress * 100).toFixed(2)}%` : '0%' }}
          />
        </div>
      </div>
    </div>
  );
};
