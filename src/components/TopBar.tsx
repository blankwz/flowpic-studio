import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Circle,
  Clapperboard,
  Copy,
  Download,
  FolderOpen,
  Home,
  Keyboard,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Redo2,
  Search,
  Sparkles,
  Square,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { copyMermaidToClipboard, copyStagePNGToClipboard, exportJSON, exportMarkdownDoc, exportMermaidFile, exportStagePNG, exportStageSVG, exportStandaloneHTML, startPresentationRecording } from '../engine/exporter';
import { FlowIcon } from './BrandIcons';
import { LocaleSwitcher } from './LocaleSwitcher';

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
    zenMode,
    selectedNodeIds,
    isPlaying,
    openHome,
    toggleScenesEnabled,
    toggleZenMode,
    setMode,
    setSceneIdx,
    setPlaying,
    togglePlay,
    runAutoLayout,
    optimizeEdgePorts,
    cleanupDanglingEdges,
    updateDocMeta,
    exitSubCanvas,
    undoDoc,
    redoDoc,
    notify,
  } = useFlowStore();
  const { t, bi } = useI18n();
  const [exportOpen, setExportOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [histCount, setHistCount] = useState<{ past: number; future: number }>(() => {
    const t = useFlowStore.temporal.getState();
    return { past: t.pastStates.length, future: t.futureStates.length };
  });
  useEffect(() => {
    return useFlowStore.temporal.subscribe((state) => {
      setHistCount({ past: state.pastStates.length, future: state.futureStates.length });
    });
  }, []);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [canvasBg, setCanvasBg] = useState<'dots' | 'grid' | 'solid'>(() => {
    try {
      const v = localStorage.getItem('flowpic_canvas_bg');
      if (v === 'grid' || v === 'solid' || v === 'dots') return v;
    } catch {
      // ignore
    }
    return 'dots';
  });

  const cycleCanvasBg = () => {
    const order: ('dots' | 'grid' | 'solid')[] = ['dots', 'grid', 'solid'];
    const next = order[(order.indexOf(canvasBg) + 1) % order.length];
    setCanvasBg(next);
    try {
      localStorage.setItem('flowpic_canvas_bg', next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('flowpic:bg-change', { detail: next }));
    notify(`画布背景已切换为：${next === 'dots' ? '点阵' : next === 'grid' ? '细网格' : '纯黑'}`);
  };

  const commitTitleRename = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== doc.title) {
      updateDocMeta({ title: clean });
      notify(`已重命名画布：${clean}`);
    }
    setEditingTitle(false);
  };
  const exportRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<{ stop: () => void } | null>(null);
  const scenesEnabled = doc.enableScenes !== false;

  useEffect(() => {
    if (!exportOpen && !moreOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (exportOpen && exportRef.current && !exportRef.current.contains(target)) setExportOpen(false);
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportOpen, moreOpen]);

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

  const handlePNG = async (transparent = false) => {
    setExportOpen(false);
    if (!stageRef.current) return;
    try {
      const sc = doc.scenes[sceneIdx];
      await exportStagePNG(stageRef.current, doc.title, sc?.label ?? 'scene', doc, sceneIdx, transparent);
      notify(transparent ? '已导出透明背景高清 PNG' : '已导出完整高清 PNG（自动防裁切）');
    } catch {
      notify('PNG 导出失败，请重试');
    }
  };

  const handleCopyPNG = async () => {
    setExportOpen(false);
    if (!stageRef.current) return;
    try {
      await copyStagePNGToClipboard(stageRef.current, doc, sceneIdx);
      notify('已复制高清 PNG 到剪贴板（可直接 Ctrl+V 粘贴）');
    } catch (err) {
      notify(err instanceof Error ? err.message : '复制 PNG 失败，请改用下载');
    }
  };

  const handleSVG = async () => {
    setExportOpen(false);
    if (!stageRef.current) return;
    try {
      const sc = doc.scenes[sceneIdx];
      await exportStageSVG(stageRef.current, doc.title, sc?.label ?? 'scene', doc, sceneIdx);
      notify('已导出完整矢量 SVG 文件');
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
      if (scenesEnabled && prevMode !== 'present') setMode(prevMode);
      notify(err instanceof Error ? err.message : t('已取消录制', 'Recording cancelled'));
    }
  };

  const menuItemCls =
    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer text-left';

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
              title={t('返回项目主页', 'Back to Home')}
              className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <Home size={13} />
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              title={t('切换或新建画布项目', 'Switch or Create Project')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
            >
              <FolderOpen size={13} />
              <span className="hidden md:inline">{t('项目库', 'Projects')}</span>
              <span className="rounded bg-white/10 px-1 text-[10px] text-zinc-300 tabular-nums">{projects.length}</span>
            </button>
            <div className="h-4 w-px bg-white/10 shrink-0" />
            <div className="w-6 h-6 rounded-md bg-white text-[#09090b] flex items-center justify-center shrink-0">
              <FlowIcon name={doc.logo} size={14} />
            </div>
            {editingTitle ? (
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitleRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitleRename();
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
                className="w-48 rounded-md border border-sky-400 bg-[#121216] px-2 py-0.5 text-[13px] font-semibold text-white outline-none"
              />
            ) : (
              <span
                title="双击原地重命名当前画布"
                onDoubleClick={() => {
                  setTitleDraft(doc.title);
                  setEditingTitle(true);
                }}
                className="text-[13.5px] font-semibold tracking-tight text-zinc-100 whitespace-nowrap truncate cursor-text hover:text-white"
              >
                {doc.title}
              </span>
            )}
            <span className="hidden xl:inline rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 shrink-0">
              v{__APP_VERSION__}
            </span>
          </>
        )}
      </div>

      {/* Streamlined Top-Right Controls: Undo/Redo, Mode, AI Studio, Export, More */}
      <div className="flex items-center gap-2 shrink-0">
        {mode === 'edit' && (
          <div className="hidden md:inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5 gap-0.5">
            <button
              type="button"
              disabled={histCount.past === 0}
              title={t(`撤销 (Ctrl+Z) · 可撤销 ${histCount.past} 步`, `Undo (Ctrl+Z) · ${histCount.past} step(s)`)}
              onClick={undoDoc}
              className="p-1 rounded-md text-zinc-300 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              disabled={histCount.future === 0}
              title={t(`重做 (Ctrl+Shift+Z) · 可重做 ${histCount.future} 步`, `Redo (Ctrl+Shift+Z) · ${histCount.future} step(s)`)}
              onClick={redoDoc}
              className="p-1 rounded-md text-zinc-300 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Redo2 size={13} />
            </button>
          </div>
        )}
        <LocaleSwitcher compact />
        {recording && (
          <button
            type="button"
            onClick={handleRecordVideo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 cursor-pointer"
          >
            <Square size={11} className="fill-rose-400 text-rose-400" />
            <span>{t('停止录制', 'Stop Rec')}</span>
          </button>
        )}

        {scenesEnabled && (
          <div className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
            <button
              type="button"
              onClick={() => setMode('present')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'present' ? 'bg-white/14 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t('演示', 'Present')}
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'edit' ? 'bg-white/14 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t('编辑', 'Edit')}
            </button>
          </div>
        )}

        {scenesEnabled && mode === 'present' && (
          <button
            type="button"
            onClick={togglePlay}
            title={t('空格键切换播放', 'Space to toggle play')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? t('暂停', 'Pause') : t('播放', 'Play')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAI}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#09090b] text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
        >
          <Sparkles size={13} />
          <span>{t('AI 建图', 'AI Studio')}</span>
        </button>

        <div ref={exportRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setExportOpen((v) => !v);
              setMoreOpen(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            <Download size={13} />
            <span className="hidden sm:inline">{t('导出', 'Export')}</span>
          </button>
          {exportOpen && (
            <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-white/15 bg-[#141418] p-1 shadow-2xl z-50 flex flex-col gap-0.5">
              <button type="button" onClick={handleCopyPNG} className="text-left px-3 py-1.5 rounded-lg text-xs text-sky-300 hover:bg-sky-500/15 cursor-pointer inline-flex items-center gap-2">
                <Copy size={12} /> {t('复制高清 PNG 到剪贴板', 'Copy HD PNG to Clipboard')}
              </button>
              <button type="button" onClick={() => void handlePNG(false)} className={menuItemCls}>
                {t('下载完整高清 PNG', 'Download HD PNG')}
              </button>
              <button type="button" onClick={() => void handlePNG(true)} className={menuItemCls}>
                {t('下载透明背景 PNG', 'Download Transparent PNG')}
              </button>
              <button type="button" onClick={handleSVG} className={menuItemCls}>
                {t('下载完整矢量 SVG', 'Download Vector SVG')}
              </button>
              <div className="h-px bg-white/10 my-0.5" />
              <button type="button" onClick={handleRecordVideo} className="text-left px-3 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-500/15 cursor-pointer inline-flex items-center gap-2">
                <Circle size={10} className="fill-rose-400 text-rose-400" /> {t('录制演示视频 (WebM)', 'Record Video (WebM)')}
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportStandaloneHTML(doc); notify(t('已导出独立可播放 HTML', 'Exported standalone HTML')); }} className={menuItemCls}>
                {t('独立演示 HTML', 'Standalone HTML')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void copyMermaidToClipboard(doc)
                    .then(() => notify(t('已复制 Mermaid 流程图源码到剪贴板', 'Copied Mermaid source to clipboard')))
                    .catch(() => notify(t('复制 Mermaid 源码失败', 'Failed to copy Mermaid source')));
                }}
                className={menuItemCls}
              >
                {t('复制 Mermaid 源码', 'Copy Mermaid Source')}
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportMermaidFile(doc); notify(t('已导出 .mmd Mermaid 文件', 'Exported .mmd Mermaid file')); }} className={menuItemCls}>
                {t('下载 Mermaid (.mmd)', 'Download Mermaid (.mmd)')}
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportMarkdownDoc(doc); notify(t('已导出 Markdown 架构说明文档 (.md)', 'Exported Markdown doc (.md)')); }} className={menuItemCls}>
                {t('Markdown 架构文档 (.md)', 'Markdown Doc (.md)')}
              </button>
              <button type="button" onClick={() => { setExportOpen(false); exportJSON(doc); notify(t('已导出 .flowpic.json', 'Exported .flowpic.json')); }} className={menuItemCls}>
                {t('FlowPic JSON 源码', 'FlowPic JSON Source')}
              </button>
            </div>
          )}
        </div>

        <div ref={moreRef} className="relative">
          <button
            type="button"
            title={t('更多画布工具（排版 / 撤销 / 搜索 / 分镜开关 / 快捷键）', 'More tools (Layout / Undo / Search / Scenes / Shortcuts)')}
            onClick={() => {
              setMoreOpen((v) => !v);
              setExportOpen(false);
            }}
            className={`p-1.5 rounded-lg border text-zinc-300 hover:text-white cursor-pointer transition-colors ${
              moreOpen ? 'border-white/25 bg-white/12 text-white' : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
            }`}
          >
            <MoreHorizontal size={15} />
          </button>
          {moreOpen && (
            <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-white/15 bg-[#141418] p-1.5 shadow-2xl z-50 flex flex-col gap-0.5">
              {mode === 'edit' && (
                <>
                  <div className="px-2.5 py-0.5 text-[10px] font-medium text-zinc-500">{bi('智能排版', 'Auto Layout')}</div>
                  <button type="button" onClick={() => { setMoreOpen(false); runAutoLayout('tb'); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><ArrowDown size={12} className="text-zinc-400" /> {t('纵向分层架构', 'Top-Bottom Hierarchy')}</span>
                  </button>
                  <button type="button" onClick={() => { setMoreOpen(false); runAutoLayout('lr'); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><ArrowRight size={12} className="text-zinc-400" /> {t('横向流水线', 'Left-Right Pipeline')}</span>
                  </button>
                  <button type="button" onClick={() => { setMoreOpen(false); runAutoLayout('grid'); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><LayoutGrid size={12} className="text-zinc-400" /> {t('整齐网格矩阵', 'Grid Matrix')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedNodeIds.length < 2}
                    onClick={() => { setMoreOpen(false); runAutoLayout('selection'); }}
                    className={`${menuItemCls} disabled:opacity-40`}
                  >
                    <span className="inline-flex items-center gap-2"><Wand2 size={12} className="text-zinc-400" /> {t(`仅排版选中区域 (${selectedNodeIds.length})`, `Layout Selection (${selectedNodeIds.length})`)}</span>
                  </button>
                  <button type="button" onClick={() => { setMoreOpen(false); optimizeEdgePorts(); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><Wand2 size={12} className="text-zinc-400" /> {t('优化全部连线端口', 'Optimize Edge Ports')}</span>
                  </button>
                  <button type="button" onClick={() => { setMoreOpen(false); cleanupDanglingEdges(); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><Wand2 size={12} className="text-zinc-400" /> {t('拓扑自检与清理', 'Topology Cleanup')}</span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button type="button" onClick={() => { setMoreOpen(false); undoDoc(); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><Undo2 size={12} className="text-zinc-400" /> {bi('撤销', 'Undo')}</span>
                    <span className="text-[10px] text-zinc-500">Ctrl+Z</span>
                  </button>
                  <button type="button" onClick={() => { setMoreOpen(false); redoDoc(); }} className={menuItemCls}>
                    <span className="inline-flex items-center gap-2"><Redo2 size={12} className="text-zinc-400" /> {bi('重做', 'Redo')}</span>
                    <span className="text-[10px] text-zinc-500">Ctrl+Shift+Z</span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                </>
              )}
              <button type="button" onClick={() => { setMoreOpen(false); toggleScenesEnabled(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2"><Clapperboard size={12} className="text-zinc-400" /> {scenesEnabled ? t('关闭分镜（纯画图）', 'Disable Scenes (Pure Canvas)') : t('开启多镜演示模式', 'Enable Scenes Mode')}</span>
              </button>
              <button type="button" onClick={() => { setMoreOpen(false); cycleCanvasBg(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2"><LayoutGrid size={12} className="text-zinc-400" /> {t('画布背景', 'Canvas BG')}: {canvasBg === 'dots' ? t('点阵', 'Dots') : canvasBg === 'grid' ? t('细网格', 'Grid') : t('纯黑', 'Solid')}</span>
              </button>
              <button type="button" onClick={() => { setMoreOpen(false); toggleZenMode(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2"><Minimize2 size={12} className="text-zinc-400" /> {zenMode ? t('退出禅模式', 'Exit Zen Mode') : t('禅模式纯净画布', 'Zen Mode')}</span>
                <span className="text-[10px] text-zinc-500">Alt+Z</span>
              </button>
              <button type="button" onClick={() => { setMoreOpen(false); toggleFullscreen(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2">{isFullscreen ? <Minimize2 size={12} className="text-zinc-400" /> : <Maximize2 size={12} className="text-zinc-400" />} {isFullscreen ? t('退出全屏', 'Exit Fullscreen') : t('全屏演示', 'Fullscreen')}</span>
                <span className="text-[10px] text-zinc-500">F</span>
              </button>
              <div className="h-px bg-white/10 my-1" />
              <button type="button" onClick={() => { setMoreOpen(false); onOpenPalette(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2"><Search size={12} className="text-zinc-400" /> {t('全局搜索与命令', 'Command Palette')}</span>
                <span className="text-[10px] text-zinc-500">Ctrl+K</span>
              </button>
              <button type="button" onClick={() => { setMoreOpen(false); onOpenShortcuts(); }} className={menuItemCls}>
                <span className="inline-flex items-center gap-2"><Keyboard size={12} className="text-zinc-400" /> {t('快捷键总览', 'Keyboard Shortcuts')}</span>
                <span className="text-[10px] text-zinc-500">?</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
