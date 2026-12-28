import React, { useEffect, useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpToLine,
  Box,
  Check,
  CircleDot,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Database,
  Diamond,
  Eye,
  EyeOff,
  FolderInput,
  GitCommitHorizontal,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  PackageOpen,
  Paintbrush,
  Pencil,
  PlusSquare,
  RotateCcw,
  Scissors,
  Sparkles,
  SquareDashed,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import type { EdgeCurve, NodeVisibility } from '../schema/flowpic';

export type ContextMenuTarget =
  | { kind: 'canvas'; clientX: number; clientY: number; stageX: number; stageY: number }
  | { kind: 'node'; clientX: number; clientY: number; nodeId: string }
  | { kind: 'edge'; clientX: number; clientY: number; edgeId: string };

interface ContextMenuProps {
  menu: ContextMenuTarget | null;
  onClose: () => void;
  onEditEdgeLabel?: (edgeId: string) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ menu, onClose, onEditEdgeLabel }) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { locale, t, bi } = useI18n();
  const {
    doc,
    sceneIdx,
    selectedNodeIds,
    clipboard,
    setMode,
    select,
    addNodeAt,
    duplicateNode,
    copySelectedNodes,
    cutSelectedNodes,
    pasteClipboardNodes,
    copyNodeStyle,
    pasteNodeStyle,
    toggleLockSelectedNodes,
    reorderNode,
    deleteNode,
    enterSubCanvas,
    packSelectedIntoSubCanvas,
    wrapSelectedInGroup,
    unpackSubCanvas,
    startConnectFrom,
    setSceneNodeState,
    resetAllNodesVisibleInScene,
    showAllHiddenNodesInScene,
    spotlightWithNeighbors,
    updateEdge,
    reverseEdge,
    applyEdgeStyleToAll,
    selectConnectedNodes,
    deleteEdge,
    addScene,
    runAutoLayout,
    fitGroupToChildren,
    undoDoc,
  } = useFlowStore();

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;
  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];

  const menuW = locale === 'bilingual' ? 248 : 228;
  const menuH = menu.kind === 'node' ? 580 : menu.kind === 'edge' ? 380 : 500;
  const left = Math.max(12, Math.min(menu.clientX, window.innerWidth - menuW - 12));
  const top = Math.max(12, Math.min(menu.clientY, window.innerHeight - menuH - 12));
  const maxHeight = Math.max(180, window.innerHeight - top - 12);

  const itemCls =
    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer text-left';
  const dangerCls =
    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-500/15 hover:text-red-200 transition-colors cursor-pointer text-left';
  const divider = <div className="h-px bg-white/10 my-1 shrink-0" />;

  const renderNodeMenu = (nodeId: string) => {
    const node = doc.nodes.find((n) => n.id === nodeId);
    const curVis: NodeVisibility = scene?.states?.[nodeId] ?? 'context';
    const isSubCanvas = node?.type === 'subcanvas' || Boolean(node?.subDoc);

    const handleToggleSceneState = (vis: NodeVisibility) => {
      // Clicking an already-checked non-default state (focus / dim / hidden) toggles it back to normal ('context')
      const nextVis: NodeVisibility = vis !== 'context' && curVis === vis ? 'context' : vis;
      setSceneNodeState(nodeId, nextVis);
      onClose();
    };

    return (
      <>
        {isSubCanvas && (
          <>
            <button type="button" className={itemCls} onClick={() => { enterSubCanvas(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><FolderInput size={13} /> {t('进入子画布（双击）', 'Enter Sub-Canvas (Dbl-Click)')}</span>
            </button>
            <button type="button" className={itemCls} onClick={() => { setMode('edit'); unpackSubCanvas(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2"><PackageOpen size={13} /> {t('拆包释放到当前画布', 'Unpack to Current Canvas')}</span>
            </button>
            {divider}
          </>
        )}

        {node?.type === 'group' && (
          <>
            <button type="button" className={itemCls} onClick={() => { setMode('edit'); fitGroupToChildren(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><SquareDashed size={13} /> {t('自动贴合内部节点', 'Fit to Inner Nodes')}</span>
            </button>
            {divider}
          </>
        )}

        <button type="button" className={itemCls} onClick={() => { setMode('edit'); select('node', nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Pencil size={13} /> {t('编辑节点属性', 'Edit Properties')}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { startConnectFrom(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><GitCommitHorizontal size={13} /> {t('从此节点连线', 'Connect From Here')}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'both'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Sparkles size={13} /> {t('选中整条关联链路', 'Select Connected Chain')}</span>
        </button>
        <div className="grid grid-cols-2 gap-1 px-1 pb-0.5">
          <button type="button" onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'upstream'); onClose(); }} className="rounded-md border border-white/10 bg-white/[0.03] py-1 text-[10.5px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
            {t('仅选上游', 'Upstream Only')}
          </button>
          <button type="button" onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'downstream'); onClose(); }} className="rounded-md border border-white/10 bg-white/[0.03] py-1 text-[10.5px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
            {t('仅选下游', 'Downstream Only')}
          </button>
        </div>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); copySelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Copy size={13} /> {t('复制（可跨画布）', 'Copy (Cross-Canvas)')}</span>
          <span className="text-[10px] text-zinc-500">Ctrl+C</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); cutSelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Scissors size={13} /> {t('剪切（跨层迁移）', 'Cut')}</span>
          <span className="text-[10px] text-zinc-500">Ctrl+X</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); copyNodeStyle(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> {t('复制样式', 'Copy Style')}</span>
          <span className="text-[10px] text-zinc-500">Ctrl+Alt+C</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); pasteNodeStyle(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> {t('粘贴样式', 'Paste Style')}</span>
          <span className="text-[10px] text-zinc-500">Ctrl+Alt+V</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); toggleLockSelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2">
            <Lock size={13} />
            {node?.locked ? t('解锁节点', 'Unlock Node') : t('锁定节点（防误拖）', 'Lock Node')}
          </span>
          <span className="text-[10px] text-zinc-500">Ctrl+Shift+L</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); duplicateNode(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Copy size={13} /> {t('原地克隆副本', 'Duplicate')}</span>
        </button>
        {!isSubCanvas && (
          <>
            <button
              type="button"
              className={itemCls}
              onClick={() => {
                setMode('edit');
                if (!selectedNodeIds.includes(nodeId)) select('node', nodeId);
                wrapSelectedInGroup();
                onClose();
              }}
            >
              <span className="inline-flex items-center gap-2"><SquareDashed size={13} /> {t('套入区域分组框', 'Wrap in Group')}</span>
              <span className="text-[10px] text-zinc-500">Ctrl+G</span>
            </button>
            <button
              type="button"
              className={itemCls}
              onClick={() => {
                setMode('edit');
                if (!selectedNodeIds.includes(nodeId)) select('node', nodeId);
                packSelectedIntoSubCanvas();
                onClose();
              }}
            >
              <span className="inline-flex items-center gap-2"><Box size={13} /> {t('封装为子画布模块', 'Pack into Sub-Canvas')}</span>
            </button>
          </>
        )}

        {doc.enableScenes !== false && (
          <>
            {divider}
            <div className="px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-500">
              {bi('导演聚光灯', 'Director Spotlight')}
            </div>
            <button type="button" className={itemCls} onClick={() => { spotlightWithNeighbors(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><Sparkles size={13} /> {t('点亮此节点及上下游', 'Spotlight Node & Neighbors')}</span>
            </button>
            {([
              ['focus', bi('设为本镜主角', 'Focus'), Sparkles],
              ['context', bi('常规显示', 'Normal'), Eye],
              ['dim', bi('弱化暗淡', 'Dim'), Eye],
              ['hidden', bi('本分镜隐藏', 'Hide'), EyeOff],
            ] as const).map(([vis, label, Icon]) => {
              const checked = curVis === vis;
              const canUncheck = checked && vis !== 'context';
              return (
                <button
                  key={vis}
                  type="button"
                  title={canUncheck ? t('再次点击取消勾选并恢复常规显示', 'Click again to uncheck and restore normal') : undefined}
                  className={itemCls}
                  onClick={() => handleToggleSceneState(vis)}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <Icon size={13} className={`shrink-0 ${vis === 'dim' ? 'opacity-45' : ''}`} />
                    <span className="truncate">{label}</span>
                  </span>
                  {checked && (
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {canUncheck && (
                        <span className="text-[9.5px] text-zinc-500">{t('点击取消', 'toggle')}</span>
                      )}
                      <Check size={13} className="text-sky-400" />
                    </span>
                  )}
                </button>
              );
            })}
          </>
        )}

        {divider}
        <button type="button" className={itemCls} onClick={() => { reorderNode(nodeId, 'front'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowUpToLine size={13} /> {t('置于顶层', 'Bring to Front')}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { reorderNode(nodeId, 'back'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowDownToLine size={13} /> {t('置于底层', 'Send to Back')}</span>
        </button>

        {divider}
        <button type="button" className={dangerCls} onClick={() => { deleteNode(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Trash2 size={13} /> {t('删除节点', 'Delete Node')}</span>
          <span className="text-[10px] text-red-400/70">Del</span>
        </button>
      </>
    );
  };

  const renderEdgeMenu = (edgeId: string) => {
    const edge = doc.edges.find((e) => e.id === edgeId);
    if (!edge) {
      return (
        <div className="px-2.5 py-2 text-xs text-zinc-400">
          {t('该连线为当前分镜动态连线，可在 JSON 中编辑。', 'This is a dynamic scene edge; edit it in JSON.')}
        </div>
      );
    }
    const curCurve: EdgeCurve = edge.curve ?? 'orthogonal';
    const isBidirectional = edge.markerStart === 'arrow' && (edge.markerEnd ?? 'arrow') === 'arrow';
    return (
      <>
        {onEditEdgeLabel && (
          <button type="button" className={itemCls} onClick={() => { setMode('edit'); onEditEdgeLabel(edgeId); onClose(); }}>
            <span className="inline-flex items-center gap-2 text-sky-300"><Type size={13} /> {t('原地编辑连线标签', 'Edit Edge Label')}</span>
            <span className="text-[10px] text-zinc-500">{t('双击', 'Dbl-Click')}</span>
          </button>
        )}
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); select('edge', edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Pencil size={13} /> {t('编辑连线属性', 'Edit Properties')}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { reverseEdge(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowLeftRight size={13} /> {t('反转连线方向', 'Reverse Direction')}</span>
        </button>
        {divider}
        <div className="px-2.5 py-0.5 text-[10px] font-medium text-zinc-500">{bi('路径线型', 'Curve Style')}</div>
        {([
          ['orthogonal', bi('圆角正交折线', 'Orthogonal')],
          ['step', bi('直角硬折线', 'Step')],
          ['bezier', bi('贝塞尔曲线', 'Bezier')],
          ['straight', bi('直线', 'Straight')],
        ] as const).map(([c, label]) => (
          <button key={c} type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { curve: c }); onClose(); }}>
            <span>{label}</span>
            {curCurve === c && <Check size={13} className="text-sky-400" />}
          </button>
        ))}
        {divider}
        <button
          type="button"
          className={itemCls}
          onClick={() => {
            updateEdge(
              edgeId,
              isBidirectional
                ? { markerStart: 'none', markerEnd: 'arrow' }
                : { markerStart: 'arrow', markerEnd: 'arrow' }
            );
            onClose();
          }}
        >
          <span className="inline-flex items-center gap-2">
            <ArrowLeftRight size={13} />
            {isBidirectional ? t('恢复单向箭头', 'Restore Single Arrow') : t('设为双向箭头', 'Set Bidirectional Arrow')}
          </span>
          {isBidirectional && <Check size={13} className="text-sky-400" />}
        </button>
        <button type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { pulse: edge.pulse === false }); onClose(); }}>
          <span className="inline-flex items-center gap-2">
            <Sparkles size={13} />
            {edge.pulse === false ? t('开启流动光点', 'Enable Flow Pulse') : t('关闭流动光点', 'Disable Flow Pulse')}
          </span>
        </button>
        <button type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { labelX: undefined, labelY: undefined }); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Wand2 size={13} /> {t('复位标签居中位置', 'Reset Label Position')}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { applyEdgeStyleToAll(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> {t('同步此样式到全部连线', 'Apply Style to All Edges')}</span>
        </button>
        {divider}
        <button type="button" className={dangerCls} onClick={() => { deleteEdge(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Trash2 size={13} /> {t('删除连线', 'Delete Edge')}</span>
          <span className="text-[10px] text-red-400/70">Del</span>
        </button>
      </>
    );
  };

  const renderCanvasMenu = (stageX: number, stageY: number) => {
    const scenesEnabled = doc.enableScenes !== false;
    const hiddenNodes = scenesEnabled && scene
      ? doc.nodes.filter((n) => scene.states?.[n.id] === 'hidden')
      : [];
    const hasNonNormalStates = scenesEnabled && scene
      ? doc.nodes.some((n) => {
          const st = scene.states?.[n.id];
          return st && st !== 'context';
        })
      : false;

    return (
      <>
        {clipboard && clipboard.nodes.length > 0 && (
          <>
            <button
              type="button"
              className={itemCls}
              onClick={() => {
                setMode('edit');
                pasteClipboardNodes(stageX, stageY);
                onClose();
              }}
            >
              <span className="inline-flex items-center gap-2 text-sky-300">
                <ClipboardPaste size={13} /> {t(`粘贴到此处（${clipboard.nodes.length} 项）`, `Paste Here (${clipboard.nodes.length})`)}
              </span>
              <span className="text-[10px] text-zinc-500">Ctrl+V</span>
            </button>
            {divider}
          </>
        )}

        {scenesEnabled && (hiddenNodes.length > 0 || hasNonNormalStates) && (
          <>
            <div className="px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-500">
              {bi('本分镜显隐恢复', 'Scene Visibility')}
            </div>
            {hiddenNodes.length > 0 && (
              <>
                <button
                  type="button"
                  className={itemCls}
                  onClick={() => {
                    showAllHiddenNodesInScene();
                    onClose();
                  }}
                >
                  <span className="inline-flex items-center gap-2 text-emerald-300">
                    <Eye size={13} /> {t(`取消隐藏全部（${hiddenNodes.length}）`, `Unhide All (${hiddenNodes.length})`)}
                  </span>
                </button>
                {hiddenNodes.slice(0, 6).map((hn) => (
                  <button
                    key={hn.id}
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      setSceneNodeState(hn.id, 'context');
                      onClose();
                    }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 text-zinc-300">
                      <Eye size={12} className="text-zinc-500 shrink-0" />
                      <span className="truncate">{t(`显示「${hn.title}」`, `Show "${hn.title}"`)}</span>
                    </span>
                  </button>
                ))}
                {hiddenNodes.length > 6 && (
                  <div className="px-2.5 py-0.5 text-[10px] text-zinc-500">
                    {t(`另有 ${hiddenNodes.length - 6} 个隐藏节点…`, `+${hiddenNodes.length - 6} more hidden…`)}
                  </div>
                )}
              </>
            )}
            {hasNonNormalStates && (
              <button
                type="button"
                className={itemCls}
                onClick={() => {
                  resetAllNodesVisibleInScene();
                  onClose();
                }}
              >
                <span className="inline-flex items-center gap-2 text-sky-300">
                  <RotateCcw size={13} /> {t('恢复本镜全员常规显示', 'Reset All to Normal')}
                </span>
              </button>
            )}
            {divider}
          </>
        )}

        <div className="px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-500">{bi('在此处新建素材', 'Add Element')}</div>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('card', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><PlusSquare size={13} /> {bi('服务卡片', 'Card')}</span><span className="text-[10px] text-zinc-500">1</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('decision', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Diamond size={13} /> {bi('条件分支', 'Decision')}</span><span className="text-[10px] text-zinc-500">2</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('database', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Database size={13} /> {bi('存储节点', 'Database')}</span><span className="text-[10px] text-zinc-500">3</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('pill', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><CircleDot size={13} /> {bi('胶囊起止', 'Pill')}</span><span className="text-[10px] text-zinc-500">4</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('text', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Type size={13} /> {bi('文字标题', 'Text')}</span><span className="text-[10px] text-zinc-500">5</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('note', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><StickyNote size={13} /> {bi('说明批注', 'Note')}</span><span className="text-[10px] text-zinc-500">6</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('image', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ImageIcon size={13} /> {bi('图片节点', 'Image')}</span><span className="text-[10px] text-zinc-500">7</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('group', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><SquareDashed size={13} /> {bi('区域分组框', 'Group')}</span><span className="text-[10px] text-zinc-500">8</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('grid-group', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><LayoutGrid size={13} /> {bi('网格容器', 'Grid')}</span><span className="text-[10px] text-zinc-500">9</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('subcanvas', stageX, stageY); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Box size={13} /> {bi('子画布模块盒', 'Sub-Canvas')}</span><span className="text-[10px] text-zinc-500">0</span>
        </button>
        {divider}
        <button type="button" className={itemCls} onClick={() => { runAutoLayout('tb'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Wand2 size={13} /> {bi('智能纵向排版', 'Auto Layout')}</span>
        </button>
        {scenesEnabled && (
          <button type="button" className={itemCls} onClick={() => { setMode('edit'); addScene(); onClose(); }}>
            <span className="inline-flex items-center gap-2"><Clapperboard size={13} /> {bi('新增演示分镜', 'Add Scene')}</span>
          </button>
        )}
        <button type="button" className={itemCls} onClick={() => { undoDoc(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Undo2 size={13} /> {bi('撤销', 'Undo')}</span><span className="text-[10px] text-zinc-500">Ctrl+Z</span>
        </button>
      </>
    );
  };

  return (
    <div
      ref={menuRef}
      style={{ left, top, width: menuW, maxHeight }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed z-50 max-h-[calc(100vh-24px)] overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#141418]/96 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl flex flex-col gap-0.5"
    >
      {menu.kind === 'node' && renderNodeMenu(menu.nodeId)}
      {menu.kind === 'edge' && renderEdgeMenu(menu.edgeId)}
      {menu.kind === 'canvas' && renderCanvasMenu(menu.stageX, menu.stageY)}
    </div>
  );
};
