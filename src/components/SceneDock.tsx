import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, Maximize2, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { FlowIcon } from './BrandIcons';

const PLAY_SPEEDS = [2000, 3500, 5500] as const;

export const SceneDock: React.FC = () => {
  const {
    doc,
    sceneIdx,
    mode,
    zenMode,
    isPlaying,
    setSceneIdx,
    nextScene,
    prevScene,
    togglePlay,
    updateDocMeta,
    addScene,
    updateCurrentScene,
    moveScene,
    duplicateScene,
    deleteScene,
  } = useFlowStore();
  const { locale, t } = useI18n();
  const [progress, setProgress] = useState(0);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [idleHidden, setIdleHidden] = useState(false);
  const [dockHovered, setDockHovered] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const progressRef = useRef(0);

  useEffect(() => {
    const onLaser = (e: Event) => {
      setLaserOn(Boolean((e as CustomEvent<boolean>).detail));
    };
    window.addEventListener('flowpic:laser-sync', onLaser);
    return () => window.removeEventListener('flowpic:laser-sync', onLaser);
  }, []);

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

  useEffect(() => {
    if (mode !== 'present') {
      setIdleHidden(false);
      return;
    }
    let timer = window.setTimeout(() => setIdleHidden(true), 2500);
    const wake = () => {
      setIdleHidden(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdleHidden(true), 2500);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [mode]);

  if (!scenesEnabled || zenMode) return null;

  const currentSpeed = doc.autoPlayMs ?? 3500;
  const cycleSpeed = () => {
    const idx = PLAY_SPEEDS.findIndex((s) => Math.abs(s - currentSpeed) < 300);
    const next = PLAY_SPEEDS[(idx + 1) % PLAY_SPEEDS.length];
    updateDocMeta({ autoPlayMs: next });
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const commitRename = () => {
    if (editingIdx !== null && draftLabel.trim()) {
      updateCurrentScene({ label: draftLabel.trim() });
    }
    setEditingIdx(null);
  };

  return (
    <div
      onMouseEnter={() => setDockHovered(true)}
      onMouseLeave={() => setDockHovered(false)}
      className={`fixed bottom-4 z-30 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 transition-all duration-300 ${
        mode === 'edit' ? 'left-[calc(50%-150px)]' : 'left-1/2'
      } ${mode === 'present' && idleHidden && !dockHovered ? 'opacity-20 hover:opacity-100' : 'opacity-100'}`}
    >
      <div className="relative overflow-hidden rounded-[14px] border border-white/10 bg-[#111115]/93 px-3 pt-2 pb-2.5 shadow-[0_16px_48px_rgba(0,0,0,0.68)] backdrop-blur-xl flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-0.5 flex-nowrap overflow-x-auto overscroll-contain max-w-full no-scrollbar">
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
                    title={mode === 'edit' ? t('单击切换分镜，双击原地改名', 'Click to switch, double-click to rename') : sc.label}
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
                      title={t('左移分镜', 'Move Left')}
                      disabled={i === 0}
                      onClick={(e) => { e.stopPropagation(); moveScene(-1); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowLeft size={10} />
                    </button>
                    <button
                      type="button"
                      title={t('右移分镜', 'Move Right')}
                      disabled={i === doc.scenes.length - 1}
                      onClick={(e) => { e.stopPropagation(); moveScene(1); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowRight size={10} />
                    </button>
                    <button
                      type="button"
                      title={t('复制分镜', 'Duplicate Scene')}
                      onClick={(e) => { e.stopPropagation(); duplicateScene(); }}
                      className="p-0.5 rounded text-zinc-400 hover:bg-white/12 hover:text-white cursor-pointer"
                    >
                      <Copy size={10} />
                    </button>
                    {doc.scenes.length > 1 && (
                      <button
                        type="button"
                        title={t('删除分镜', 'Delete Scene')}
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
              title={t('新建演示分镜', 'New Scene')}
              onClick={addScene}
              className="ml-1 inline-flex items-center gap-1 rounded-[7px] border border-dashed border-white/20 px-2 py-1.5 text-[11px] text-zinc-300 hover:border-white/50 hover:text-white hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={12} /> {t('新建分镜', 'Add Scene')}
            </button>
          )}
          {mode === 'present' && (
            <div className="ml-1.5 pl-1.5 border-l border-white/10 inline-flex items-center gap-0.5 shrink-0">
              <span className="px-1.5 text-[10.5px] font-mono text-zinc-400 tabular-nums">
                {sceneIdx + 1}/{doc.scenes.length}
              </span>
              <button
                type="button"
                title="上一镜 (←)"
                onClick={prevScene}
                className="p-1.5 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                title={isPlaying ? '暂停自动播放 (Space)' : '继续自动播放 (Space)'}
                onClick={togglePlay}
                className="p-1.5 rounded-md text-zinc-200 bg-white/10 hover:bg-white/18 cursor-pointer"
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                type="button"
                title="下一镜 (→)"
                onClick={nextScene}
                className="p-1.5 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronRight size={13} />
              </button>
              <button
                type="button"
                title="切换演示自动播放间隔"
                onClick={cycleSpeed}
                className="px-1.5 py-1 rounded-md text-[10.5px] font-mono text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer tabular-nums"
              >
                {(currentSpeed / 1000).toFixed(1)}s
              </button>
              <button
                type="button"
                title={t('切换演示激光笔高亮光圈 (L)', 'Toggle Laser Pointer (L)')}
                onClick={() => window.dispatchEvent(new CustomEvent('flowpic:toggle-laser'))}
                className={`px-1.5 py-1 rounded-md text-[10.5px] cursor-pointer transition-colors ${
                  laserOn ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/50' : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t('激光笔', 'Laser')}
              </button>
              <button
                type="button"
                title={t('全屏演示 (F)', 'Fullscreen (F)')}
                onClick={toggleFullscreen}
                className="p-1.5 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Maximize2 size={12} />
              </button>
            </div>
          )}
        </div>

        {(scene?.captionZh || scene?.captionEn) && (
          <div className="text-center px-2 max-w-[680px] flex flex-col gap-0.5">
            {locale === 'zh' && (
              <div className="text-[12.5px] text-zinc-200 leading-snug">{scene.captionZh || scene.captionEn}</div>
            )}
            {locale === 'en' && (
              <div className="text-[12.5px] text-zinc-200 leading-snug">{scene.captionEn || scene.captionZh}</div>
            )}
            {locale === 'bilingual' && (
              <>
                {scene.captionZh && <div className="text-[12.5px] text-zinc-200 leading-snug">{scene.captionZh}</div>}
                {scene.captionEn && <div className="text-[11px] text-zinc-500 leading-snug">{scene.captionEn}</div>}
              </>
            )}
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
