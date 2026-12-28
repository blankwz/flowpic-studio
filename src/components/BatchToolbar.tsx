import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Box,
  Copy,
  EyeOff,
  Scissors,
  Sparkles,
  SquareDashed,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';

export const BatchToolbar: React.FC = () => {
  const {
    doc,
    mode,
    selectedNodeIds,
    setSelectedNodeIds,
    alignSelectedNodes,
    distributeSelectedNodes,
    matchSelectedNodesSize,
    packSelectedIntoSubCanvas,
    wrapSelectedInGroup,
    copySelectedNodes,
    cutSelectedNodes,
    runAutoLayout,
    spotlightSelectedNodes,
    deleteSelectedNodes,
    notify,
  } = useFlowStore();
  const { t } = useI18n();

  if (mode !== 'edit' || selectedNodeIds.length < 2) return null;
  const scenesEnabled = doc.enableScenes !== false;
  const firstSelected = doc.nodes.find((n) => n.id === selectedNodeIds[0]);

  const selectSameType = () => {
    if (!firstSelected) return;
    const ids = doc.nodes.filter((n) => n.type === firstSelected.type).map((n) => n.id);
    setSelectedNodeIds(ids);
    notify(`已选中全部 ${ids.length} 个同类型节点`);
  };

  const selectSameAccent = () => {
    if (!firstSelected) return;
    const targetAccent = firstSelected.accent ?? 'neutral';
    const ids = doc.nodes.filter((n) => (n.accent ?? 'neutral') === targetAccent).map((n) => n.id);
    setSelectedNodeIds(ids);
    notify(`已选中全部 ${ids.length} 个同配色节点`);
  };

  const btnCls =
    'p-1.5 rounded-md text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-30';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute top-3.5 left-1/2 -translate-x-1/2 z-35 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#141419]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl"
    >
      <span className="text-[11px] font-medium text-sky-300 px-1.5 tabular-nums whitespace-nowrap">
        {t(`已选 ${selectedNodeIds.length} 项`, `${selectedNodeIds.length} selected`)}
      </span>

      <button
        type="button"
        title={t('将选中素材封装为一个可双击进入的子画布模块盒', 'Pack selected into a Sub-Canvas')}
        onClick={() => packSelectedIntoSubCanvas()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-2.5 py-1 text-[11px] font-semibold hover:bg-zinc-200 cursor-pointer whitespace-nowrap"
      >
        <Box size={12} /> {t('封装为子画布', 'Pack Sub-Canvas')}
      </button>

      <button
        type="button"
        title={t('为选中节点一键套上区域分组框 (Ctrl+G)', 'Wrap selected in Group (Ctrl+G)')}
        onClick={() => wrapSelectedInGroup()}
        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 text-[11px] text-zinc-100 hover:bg-white/15 cursor-pointer whitespace-nowrap"
      >
        <SquareDashed size={12} /> {t('套入分组框', 'Wrap Group')}
      </button>

      <button type="button" title="复制选中节点 (Ctrl+C，可跨子画布粘贴)" onClick={copySelectedNodes} className={btnCls}>
        <Copy size={13} />
      </button>
      <button type="button" title="剪切选中节点 (Ctrl+X，可跨子画布迁移)" onClick={cutSelectedNodes} className={btnCls}>
        <Scissors size={13} />
      </button>

      <div className="h-4 w-px bg-white/10 mx-0.5" />

      <button type="button" title="左对齐" onClick={() => alignSelectedNodes('left')} className={btnCls}>
        <AlignStartVertical size={14} />
      </button>
      <button type="button" title="水平居中对齐" onClick={() => alignSelectedNodes('centerX')} className={btnCls}>
        <AlignCenterVertical size={14} />
      </button>
      <button type="button" title="右对齐" onClick={() => alignSelectedNodes('right')} className={btnCls}>
        <AlignEndVertical size={14} />
      </button>

      <div className="h-4 w-px bg-white/10 mx-0.5" />

      <button type="button" title="顶对齐" onClick={() => alignSelectedNodes('top')} className={btnCls}>
        <AlignStartHorizontal size={14} />
      </button>
      <button type="button" title="垂直居中对齐" onClick={() => alignSelectedNodes('centerY')} className={btnCls}>
        <AlignCenterHorizontal size={14} />
      </button>
      <button type="button" title="底对齐" onClick={() => alignSelectedNodes('bottom')} className={btnCls}>
        <AlignEndHorizontal size={14} />
      </button>

      <div className="h-4 w-px bg-white/10 mx-0.5" />

      <button type="button" title="水平等距分布" disabled={selectedNodeIds.length < 3} onClick={() => distributeSelectedNodes('h')} className={btnCls}>
        <AlignHorizontalSpaceAround size={14} />
      </button>
      <button type="button" title="垂直等距分布" disabled={selectedNodeIds.length < 3} onClick={() => distributeSelectedNodes('v')} className={btnCls}>
        <AlignVerticalSpaceAround size={14} />
      </button>
      <button
        type="button"
        title="以首选项为准统一选中节点宽度"
        onClick={() => matchSelectedNodesSize('w')}
        className="px-1.5 py-1 rounded-md text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
      >
        等宽
      </button>
      <button
        type="button"
        title="以首选项为准统一选中节点高度"
        onClick={() => matchSelectedNodesSize('h')}
        className="px-1.5 py-1 rounded-md text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
      >
        等高
      </button>

      <div className="h-4 w-px bg-white/10 mx-0.5" />

      <button
        type="button"
        title="仅对当前选中的节点执行局部自动排版"
        onClick={() => runAutoLayout('selection')}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
      >
        <Wand2 size={12} /> 局部排版
      </button>
      <button
        type="button"
        title="按首选项快速选中画布中所有同类型节点"
        onClick={selectSameType}
        className="px-2 py-1 rounded-md text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
      >
        选同类型
      </button>
      <button
        type="button"
        title="按首选项快速选中画布中所有同配色节点"
        onClick={selectSameAccent}
        className="px-2 py-1 rounded-md text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
      >
        选同配色
      </button>

      {scenesEnabled && (
        <>
          <div className="h-4 w-px bg-white/10 mx-0.5" />
          <button
            type="button"
            title="将选中节点设为本分镜主角，其余自动弱化并自动聚焦镜头"
            onClick={() => spotlightSelectedNodes('dim')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Sparkles size={12} /> 设为主角
          </button>
          <button
            type="button"
            title="本分镜仅展示选中节点，其余节点自动隐藏"
            onClick={() => spotlightSelectedNodes('hidden')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <EyeOff size={12} /> 仅看选中
          </button>
        </>
      )}

      <div className="h-4 w-px bg-white/10 mx-0.5" />

      <button type="button" title="批量删除选中节点" onClick={deleteSelectedNodes} className="p-1.5 rounded-md text-red-300 hover:bg-red-500/20 cursor-pointer">
        <Trash2 size={14} />
      </button>
    </div>
  );
};
