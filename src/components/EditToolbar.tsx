import React, { useRef, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clapperboard,
  Database,
  Diamond,
  GitCommitHorizontal,
  Hand,
  Image as ImageIcon,
  LayoutGrid,
  MousePointer2,
  PlusSquare,
  Sparkles,
  SquareDashed,
  StickyNote,
  Type,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { compressImageFile } from '../engine/imageCompress';

export const EditToolbar: React.FC = () => {
  const {
    doc,
    mode,
    zenMode,
    activeTool,
    connectMode,
    spotlightBrush,
    setActiveTool,
    addNode,
    addImageNode,
    toggleConnectMode,
    toggleSpotlightBrush,
    addScene,
    runAutoLayout,
    notify,
  } = useFlowStore();
  const { t } = useI18n();
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flowpic_toolbar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('flowpic_toolbar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (mode !== 'edit' || zenMode) return null;
  const scenesEnabled = doc.enableScenes !== false;

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file);
      addImageNode(url, file.name.replace(/\.[^.]+$/, ''));
    } catch {
      notify('图片读取失败');
    } finally {
      e.target.value = '';
    }
  };

  const startDragType = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData('application/flowpic-node-type', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const btnCls = collapsed
    ? 'flex items-center justify-center p-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer'
    : 'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.07] hover:text-white transition-colors cursor-pointer whitespace-nowrap';
  const kbdCls = 'text-[10px] text-zinc-500 font-mono bg-white/[0.05] px-1 rounded';

  return (
    <aside
      className={`absolute left-3.5 top-3.5 z-30 flex flex-col gap-0.5 rounded-xl border border-white/10 bg-[#121216]/94 backdrop-blur-xl shadow-2xl transition-[width] duration-200 ${
        collapsed ? 'w-[44px] p-1.5' : 'w-[146px] p-2'
      }`}
    >
      <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />

      {/* Cursor Mode: Select (V) vs Hand Pan (H) */}
      <div className={collapsed ? 'flex flex-col gap-1 mb-0.5' : 'grid grid-cols-2 gap-1 mb-1'}>
        <button
          type="button"
          title={t('选择与框选 (V)', 'Select & Marquee (V)')}
          onClick={() => setActiveTool('select')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
            activeTool === 'select' && !connectMode
              ? 'bg-white text-[#09090b]'
              : 'bg-white/[0.04] text-zinc-400 hover:text-white'
          }`}
        >
          <MousePointer2 size={13} />
          {!collapsed && <span>{t('选择', 'Select')}</span>}
        </button>
        <button
          type="button"
          title={t('抓手拖动画布 (H 或按住空格)', 'Hand Pan (H or Hold Space)')}
          onClick={() => setActiveTool('hand')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
            activeTool === 'hand'
              ? 'bg-white text-[#09090b]'
              : 'bg-white/[0.04] text-zinc-400 hover:text-white'
          }`}
        >
          <Hand size={13} />
          {!collapsed && <span>{t('抓手', 'Hand')}</span>}
        </button>
      </div>

      <div className="h-px bg-white/8 my-0.5" />
      {!collapsed && <div className="px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 tracking-wider">{t('素材（点按或拖入）', 'Elements (Click/Drag)')}</div>}

      <button type="button" title={t('服务卡片 (1) · 可拖入画布', 'Card (1) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'card')} onClick={() => addNode('card')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><PlusSquare size={13} />{!collapsed && t('服务卡片', 'Card')}</span>
        {!collapsed && <span className={kbdCls}>1</span>}
      </button>
      <button type="button" title={t('条件分支 (2) · 可拖入画布', 'Decision (2) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'decision')} onClick={() => addNode('decision')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Diamond size={13} />{!collapsed && t('条件分支', 'Decision')}</span>
        {!collapsed && <span className={kbdCls}>2</span>}
      </button>
      <button type="button" title={t('存储节点 (3) · 可拖入画布', 'Database (3) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'database')} onClick={() => addNode('database')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Database size={13} />{!collapsed && t('存储节点', 'Database')}</span>
        {!collapsed && <span className={kbdCls}>3</span>}
      </button>
      <button type="button" title={t('胶囊起止 (4) · 可拖入画布', 'Pill (4) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'pill')} onClick={() => addNode('pill')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><CircleDot size={13} />{!collapsed && t('胶囊起止', 'Pill')}</span>
        {!collapsed && <span className={kbdCls}>4</span>}
      </button>
      <button type="button" title={t('文字标题 (5) · 可拖入画布', 'Text (5) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'text')} onClick={() => addNode('text')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Type size={13} />{!collapsed && t('文字标题', 'Text')}</span>
        {!collapsed && <span className={kbdCls}>5</span>}
      </button>
      <button type="button" title={t('说明批注 (6) · 可拖入画布', 'Note (6) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'note')} onClick={() => addNode('note')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><StickyNote size={13} />{!collapsed && t('说明批注', 'Note')}</span>
        {!collapsed && <span className={kbdCls}>6</span>}
      </button>
      <button type="button" title={t('插入图片 (7)', 'Insert Image (7)')} onClick={() => imgInputRef.current?.click()} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><ImageIcon size={13} />{!collapsed && t('插入图片', 'Image')}</span>
        {!collapsed && <span className={kbdCls}>7</span>}
      </button>
      <button type="button" title={t('区域分组 (8) · 可拖入画布', 'Group (8) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'group')} onClick={() => addNode('group')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><SquareDashed size={13} />{!collapsed && t('区域分组', 'Group')}</span>
        {!collapsed && <span className={kbdCls}>8</span>}
      </button>
      <button type="button" title={t('网格容器 (9) · 可拖入画布', 'Grid (9) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'grid-group')} onClick={() => addNode('grid-group')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><LayoutGrid size={13} />{!collapsed && t('网格容器', 'Grid')}</span>
        {!collapsed && <span className={kbdCls}>9</span>}
      </button>
      <button type="button" title={t('子画布盒 (0) · 可拖入画布', 'Sub-Canvas (0) · Drag to canvas')} draggable onDragStart={(e) => startDragType(e, 'subcanvas')} onClick={() => addNode('subcanvas')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Box size={13} />{!collapsed && t('子画布盒', 'Sub-Canvas')}</span>
        {!collapsed && <span className={kbdCls}>0</span>}
      </button>

      <div className="h-px bg-white/8 my-1" />
      <button
        type="button"
        title={t('连线模式 (C)', 'Connect Mode (C)')}
        onClick={toggleConnectMode}
        className={`${btnCls} ${connectMode ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40' : ''}`}
      >
        <span className="inline-flex items-center gap-1.5"><GitCommitHorizontal size={13} />{!collapsed && t('连线模式', 'Connect')}</span>
        {!collapsed && <span className={kbdCls}>C</span>}
      </button>
      {scenesEnabled && (
        <>
          <button
            type="button"
            onClick={toggleSpotlightBrush}
            title={t('聚光笔刷：开启后直接单击画布节点即可快速切换主角/常规/弱化/隐藏', 'Spotlight Brush: click nodes to toggle Focus/Normal/Dim/Hide')}
            className={`${btnCls} ${spotlightBrush ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40' : ''}`}
          >
            <span className="inline-flex items-center gap-1.5"><Sparkles size={13} />{!collapsed && t('聚光笔刷', 'Spotlight')}</span>
          </button>
          <button type="button" title={t('新增分镜', 'Add Scene')} onClick={addScene} className={btnCls}>
            <span className="inline-flex items-center gap-1.5"><Clapperboard size={13} />{!collapsed && t('新增分镜', 'Add Scene')}</span>
          </button>
        </>
      )}
      <button type="button" title={t('智能纵向排版', 'Auto Layout (TB)')} onClick={() => runAutoLayout('tb')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Wand2 size={13} />{!collapsed && t('纵向排版', 'Auto Layout')}</span>
      </button>

      <div className="pt-1 mt-0.5 border-t border-white/[0.06] flex items-center justify-between gap-1">
        {!collapsed && <span className="text-[10px] font-mono text-zinc-600 pl-1">v{__APP_VERSION__}</span>}
        <button
          type="button"
          title={collapsed ? t('展开左侧工具栏', 'Expand Toolbar') : t('收起为精简图标条', 'Collapse Toolbar')}
          onClick={toggleCollapsed}
          className={`inline-flex items-center justify-center rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-zinc-200 cursor-pointer ${
            collapsed ? 'w-full' : ''
          }`}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </div>
    </aside>
  );
};
