import React, { useRef } from 'react';
import {
  Box,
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
  const imgInputRef = useRef<HTMLInputElement | null>(null);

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

  const btnCls =
    'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.07] hover:text-white transition-colors cursor-pointer whitespace-nowrap';
  const kbdCls = 'text-[10px] text-zinc-500 font-mono bg-white/[0.05] px-1 rounded';

  return (
    <aside className="absolute left-3.5 top-3.5 z-30 flex flex-col gap-0.5 rounded-xl border border-white/10 bg-[#121216]/94 p-2 backdrop-blur-xl shadow-2xl w-[142px]">
      <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleImagePick} />

      {/* Cursor Mode: Select (V) vs Hand Pan (H) */}
      <div className="grid grid-cols-2 gap-1 mb-1">
        <button
          type="button"
          title="选择与框选 (V)"
          onClick={() => setActiveTool('select')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
            activeTool === 'select' && !connectMode
              ? 'bg-white text-[#09090b]'
              : 'bg-white/[0.04] text-zinc-400 hover:text-white'
          }`}
        >
          <MousePointer2 size={13} />
          <span>选择</span>
        </button>
        <button
          type="button"
          title="抓手拖动画布 (H 或按住空格)"
          onClick={() => setActiveTool('hand')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
            activeTool === 'hand'
              ? 'bg-white text-[#09090b]'
              : 'bg-white/[0.04] text-zinc-400 hover:text-white'
          }`}
        >
          <Hand size={13} />
          <span>抓手</span>
        </button>
      </div>

      <div className="h-px bg-white/8 my-0.5" />
      <div className="px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 tracking-wider">素材（点按或拖入画布）</div>

      <button type="button" draggable onDragStart={(e) => startDragType(e, 'card')} onClick={() => addNode('card')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><PlusSquare size={13} /> 服务卡片</span>
        <span className={kbdCls}>1</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'decision')} onClick={() => addNode('decision')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Diamond size={13} /> 条件分支</span>
        <span className={kbdCls}>2</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'database')} onClick={() => addNode('database')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Database size={13} /> 存储节点</span>
        <span className={kbdCls}>3</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'pill')} onClick={() => addNode('pill')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><CircleDot size={13} /> 胶囊起止</span>
        <span className={kbdCls}>4</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'text')} onClick={() => addNode('text')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Type size={13} /> 文字标题</span>
        <span className={kbdCls}>5</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'note')} onClick={() => addNode('note')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><StickyNote size={13} /> 说明批注</span>
        <span className={kbdCls}>6</span>
      </button>
      <button type="button" onClick={() => imgInputRef.current?.click()} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><ImageIcon size={13} /> 插入图片</span>
        <span className={kbdCls}>7</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'group')} onClick={() => addNode('group')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><SquareDashed size={13} /> 区域分组</span>
        <span className={kbdCls}>8</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'grid-group')} onClick={() => addNode('grid-group')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><LayoutGrid size={13} /> 网格容器</span>
        <span className={kbdCls}>9</span>
      </button>
      <button type="button" draggable onDragStart={(e) => startDragType(e, 'subcanvas')} onClick={() => addNode('subcanvas')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Box size={13} /> 子画布盒</span>
        <span className={kbdCls}>0</span>
      </button>

      <div className="h-px bg-white/8 my-1" />
      <button
        type="button"
        onClick={toggleConnectMode}
        className={`${btnCls} ${connectMode ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40' : ''}`}
      >
        <span className="inline-flex items-center gap-1.5"><GitCommitHorizontal size={13} /> 连线模式</span>
        <span className={kbdCls}>C</span>
      </button>
      {scenesEnabled && (
        <>
          <button
            type="button"
            onClick={toggleSpotlightBrush}
            title="开启后直接单击画布节点即可快速切换主角/常规/弱化/隐藏"
            className={`${btnCls} ${spotlightBrush ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40' : ''}`}
          >
            <span className="inline-flex items-center gap-1.5"><Sparkles size={13} /> 聚光笔刷</span>
          </button>
          <button type="button" onClick={addScene} className={btnCls}>
            <span className="inline-flex items-center gap-1.5"><Clapperboard size={13} /> 新增分镜</span>
          </button>
        </>
      )}
      <button type="button" onClick={() => runAutoLayout('tb')} className={btnCls}>
        <span className="inline-flex items-center gap-1.5"><Wand2 size={13} /> 纵向排版</span>
      </button>
      <div className="pt-1 mt-0.5 border-t border-white/[0.06] text-center text-[10px] font-mono text-zinc-600">
        FlowPic v{__APP_VERSION__}
      </div>
    </aside>
  );
};
