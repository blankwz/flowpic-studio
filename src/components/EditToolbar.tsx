import React from 'react';
import {
  CircleDot,
  Clapperboard,
  Database,
  Diamond,
  GitCommitHorizontal,
  LayoutGrid,
  PlusSquare,
  SquareDashed,
  StickyNote,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';

export const EditToolbar: React.FC = () => {
  const { mode, connectMode, addNode, toggleConnectMode, addScene, runAutoLayout } = useFlowStore();
  if (mode !== 'edit') return null;

  const btnCls =
    'flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.07] hover:text-white transition-colors cursor-pointer whitespace-nowrap';

  return (
    <aside className="absolute left-3.5 top-3.5 z-30 flex flex-col gap-0.5 rounded-xl border border-white/10 bg-[#121216]/94 p-2 backdrop-blur-xl shadow-2xl">
      <div className="px-2 py-0.5 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">节点素材</div>
      <button type="button" onClick={() => addNode('card')} className={btnCls}>
        <PlusSquare size={14} /> 服务卡片
      </button>
      <button type="button" onClick={() => addNode('decision')} className={btnCls}>
        <Diamond size={14} /> 判断菱形
      </button>
      <button type="button" onClick={() => addNode('database')} className={btnCls}>
        <Database size={14} /> 数据库圆柱
      </button>
      <button type="button" onClick={() => addNode('pill')} className={btnCls}>
        <CircleDot size={14} /> 胶囊起止
      </button>
      <button type="button" onClick={() => addNode('note')} className={btnCls}>
        <StickyNote size={14} /> 说明批注
      </button>
      <div className="h-px bg-white/8 my-1" />
      <div className="px-2 py-0.5 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">容器分组</div>
      <button type="button" onClick={() => addNode('group')} className={btnCls}>
        <SquareDashed size={14} /> 区域分组框
      </button>
      <button type="button" onClick={() => addNode('grid-group')} className={btnCls}>
        <LayoutGrid size={14} /> 网格容器
      </button>
      <div className="h-px bg-white/8 my-1" />
      <button
        type="button"
        onClick={toggleConnectMode}
        className={`${btnCls} ${connectMode ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40' : ''}`}
      >
        <GitCommitHorizontal size={14} /> 连线模式
      </button>
      <button type="button" onClick={addScene} className={btnCls}>
        <Clapperboard size={14} /> 新增分镜
      </button>
      <button type="button" onClick={runAutoLayout} className={btnCls}>
        <Wand2 size={14} /> Dagre 排版
      </button>
    </aside>
  );
};
