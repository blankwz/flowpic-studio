import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Circle, Clapperboard, Download, FolderOpen, Home, Keyboard, LayoutGrid, Maximize2, Minimize2, Pause, Play, Redo2, Search, Sparkles, Square, Undo2, Wand2 } from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { exportJSON, exportStagePNG, exportStageSVG, exportStandaloneHTML, startPresentationRecording } from '../engine/exporter';
import { FlowIcon } from './BrandIcons';

interface TopBarProps {
  onOpenAI: () => void;
  onOpenProjects: () => void;
  onOpenShortcuts: () => void;
  onOpenPalette: () => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenAI, onOpenProjects, onOpenShortcuts, onOpenPalette, stageRef }) => {
  const {
    projects,
    activeProjectId,
    navPath,
    doc,
    sceneIdx,
    mode,
    selectedNodeIds,
    isPlaying,
    openHome,
    toggleScenesEnabled,
    setMode,
    setSceneIdx,
    setPlaying,
    togglePlay,
    runAutoLayout,
    exitSubCanvas,
    undoDoc,
    redoDoc,
    notify,
  } = useFlowStore();
  const [exportOpen, setExportOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const recorderRef = useRef<{ stop: () => void } | null>(null);
  const scenesEnabled = doc.enableScenes !== false;

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      notify('当前浏览器环境不支持全屏切换');
    }
  };

  const rootTitle = projects.find((p) => p.id === activeProjectId)?.doc.title ?? doc.title;

  const handleUndo = () => undoDoc();
  const handleRedo = () => redoDoc();

  const handlePNG = async () => {
    setExportOpen(false);
    if (!stageRef.current) return;
    try {
      const sc = doc.scenes[sceneIdx];
      await exportStagePNG(stageRef.current, doc.title, sc?.label ?? 'scene');
      notify('已导出高清 PNG 截图');
    } catch {
      notify('PNG 导出失败，请重试');
    }
  };

  const handleSVG = async () => {
    setExportOpen(false);
    if (!stageRef.current) return;
    try {
      const sc = doc.scenes[sceneIdx];
      await exportStageSVG(stageRef.current, doc.title, sc?.label ?? 'scene');
      notify('已导出矢量 SVG 文件');
    } catch {
      notify('SVG 导出失败，请重试');
    }
  };

  const handleRecordVideo = async () => {
    setExportOpen(false);
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    const prevMode = mode;
    try {
      if (scenesEnabled) {
        setMode('present');
        setSceneIdx(0);
      }
      const ctrl = await startPresentationRecording(doc.title, () => {
        setRecording(false);
        recorderRef.current = null;
        if (!scenesEnabled) setMode(prevMode);
        notify('演示视频已保存为 .webm');
      });
      if (ctrl) {
        recorderRef.current = ctrl;
        setRecording(true);
        if (scenesEnabled) setPlaying(true);
        notify('已开始 60fps 录制，点击顶部「停止录制」即可下载');
      }
    } catch (err) {
      if (!scenesEnabled) setMode(prevMode);
      notify(err instanceof Error ? err.message : '已取消录制');
    }
  };

  return (
    <header className="h-12 min-h-12 px-4 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#09090b]/88 backdrop-blur-md z-40">
      <div className="flex items-center gap-2 min-w-0">
        {navPath.length > 0 ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => exitSubCanvas()}
              title="返回上一层画布 (Alt+←)"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15 cursor-pointer shrink-0"
            >
              <ArrowLeft size={13} />
              <span>返回上级</span>
            </button>
            <button
              type="button"
              onClick={() => exitSubCanvas(0)}
              className="text-xs text-zinc-400 hover:text-white truncate max-w-[140px] cursor-pointer"
            >
              {rootTitle}
            </button>
            {navPath.map((crumb, idx) => (
              <React.Fragment key={crumb.nodeId}>
                <ChevronRight size={13} className="text-zinc-600 shrink-0" />
                <button
                  type="button"
                  onClick={() => idx < navPath.length - 1 && exitSubCanvas(idx + 1)}
                  className={`text-xs truncate max-w-[160px] ${
                    idx === navPath.length - 1 ? 'text-white font-semibold' : 'text-zinc-400 hover:text-white cursor-pointer'
                  }`}
                >
                  {crumb.title}
                </button>
              </React.Fragment>
            ))}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={openHome}
              title="返回项目主页"
              className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <Home size={13} />
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              title="切换或新建画布项目"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <FolderOpen size={13} />
              <span className="hidden md:inline">项目库</span>
              <span className="rounded bg-white/10 px-1 text-[10px] text-zinc-300 tabular-nums">{projects.length}</span>
            </button>
            <div className="h-4 w-px bg-white/10 shrink-0" />
            <div className="w-6 h-6 rounded-md bg-white text-[#09090b] flex items-center justify-center shrink-0">
              <FlowIcon name={doc.logo} size={14} />
            </div>
            <span className="text-[13.5px] font-semibold tracking-tight text-zinc-100 whitespace-nowrap truncate">
              {doc.title}
            </span>
            <span className="hidden xl:inline rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 shrink-0">
              v{__APP_VERSION__}
            </span>
            {doc.subtitle && (
              <span className="text-[12.5px] text-zinc-400 truncate hidden lg:inline">{doc.subtitle}</span>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {recording && (
          <button
            type="button"
            onClick={handleRecordVideo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 cursor-pointer"
          >
            <Square size={11} className="fill-rose-400 text-rose-400" />
            <span>停止录制并下载</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => toggleScenesEnabled()}
          title={scenesEnabled ? '当前已开启多镜演示，点击可切换为纯画图模式' : '当前为纯画图模式，点击可开启多镜演示'}
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
            scenesEnabled
              ? 'border-white/18 bg-white/10 text-white'
              : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-zinc-200 hover:bg-white/10'
          }`}
        >
          <Clapperboard size={13} />
          <span className="hidden xl:inline">{scenesEnabled ? '分镜已开' : '开启分镜'}</span>
        </button>

        {scenesEnabled && (
          <div className="inline-flex rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
            <button type="button" onClick={() => setMode('present')} className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${mode === 'present' ? 'bg-white/12 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}>
              演示
            </button>
            <button type="button" onClick={() => setMode('edit')} className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${mode === 'edit' ? 'bg-white/12 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}>
              编辑画图
            </button>
          </div>
        )}

        {mode === 'edit' && (
          <>
            <button type="button" onClick={handleUndo} title="撤销 (Ctrl+Z)" className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
              <Undo2 size={14} />
            </button>
            <button type="button" onClick={handleRedo} title="重做 (Ctrl+Shift+Z)" className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
              <Redo2 size={14} />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setLayoutOpen((v) => !v)}
                title="智能排版策略（纵向 / 横向 / 网格 / 局部选区）"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                <Wand2 size={13} />
                <span className="hidden md:inline">智能排版</span>
                <ChevronDown size={11} className="text-zinc-400" />
              </button>
              {layoutOpen && (
                <div onMouseLeave={() => setLayoutOpen(false)} className="absolute right-0 mt-1.5 w-52 rounded-xl border border-white/15 bg-[#141418] p-1 shadow-2xl z-50 flex flex-col gap-0.5">
                  <button type="button" onClick={() => { setLayoutOpen(false); runAutoLayout('tb'); }} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer inline-flex items-center gap-2">
                    <ArrowDown size={12} className="text-zinc-400" /> 纵向分层架构 (Top → Bottom)
                  </button>
                  <button type="button" onClick={() => { setLayoutOpen(false); runAutoLayout('lr'); }} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer inline-flex items-center gap-2">
                    <ArrowRight size={12} className="text-zinc-400" /> 横向流水线 (Left → Right)
                  </button>
                  <button type="button" onClick={() => { setLayoutOpen(false); runAutoLayout('grid'); }} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer inline-flex items-center gap-2">
                    <LayoutGrid size={12} className="text-zinc-400" /> 整齐网格矩阵 (Tidy Grid)
                  </button>
                  <button
                    type="button"
                    disabled={selectedNodeIds.length < 2}
                    onClick={() => { setLayoutOpen(false); runAutoLayout('selection'); }}
                    className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer inline-flex items-center gap-2"
                  >
                    <Wand2 size={12} className="text-zinc-400" /> 仅排版选中区域 ({selectedNodeIds.length})
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {scenesEnabled && (
          <button type="button" onClick={togglePlay} title="空格键（演示态）切换播放" className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? '暂停' : '播放'}</span>
          </button>
        )}

        {scenesEnabled && mode === 'present' && (
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? '退出全屏 (F)' : '全屏演示 (F)'}
            className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenPalette}
          title="全局搜索节点与命令 (Ctrl+K)"
          className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Search size={13} />
          <span className="hidden lg:inline text-[11px] text-zinc-400">搜索</span>
          <kbd className="hidden lg:inline rounded border border-white/12 bg-white/[0.05] px-1 text-[9.5px] font-mono text-zinc-400">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="快捷键总览 (?)"
          className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Keyboard size={14} />
        </button>

        <button type="button" onClick={onOpenAI} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-[#09090b] text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
          <Sparkles size={13} />
          <span>AI / Mermaid</span>
        </button>

        <div className="relative">
          <button type="button" onClick={() => setExportOpen((v) => !v)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
            <Download size={13} />
            <span className="hidden sm:inline">导出</span>
          </button>
          {exportOpen && (
            <div onMouseLeave={() => setExportOpen(false)} className="absolute right-0 mt-1.5 w-48 rounded-xl border border-white/15 bg-[#141418] p-1 shadow-2xl z-50 flex flex-col gap-0.5">
              <button type="button" onClick={handleRecordVideo} className="text-left px-3 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-500/15 cursor-pointer inline-flex items-center gap-2">
                <Circle size={10} className="fill-rose-400 text-rose-400" /> 录制演示视频 (WebM)
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportStandaloneHTML(doc); notify('已导出独立可播放 HTML'); }} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                独立演示 HTML
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportJSON(doc); notify('已导出 .flowpic.json'); }} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                FlowPic JSON 源码
              </button>
              <button type="button" onClick={handleSVG} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                当前分镜矢量 SVG
              </button>
              <button type="button" onClick={handlePNG} className="text-left px-3 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                当前分镜高清 PNG
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
