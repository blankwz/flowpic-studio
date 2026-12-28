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

  const menuW = 228;
  const menuH = menu.kind === 'node' ? 580 : menu.kind === 'edge' ? 360 : 480;
  const left = Math.max(12, Math.min(menu.clientX, window.innerWidth - menuW - 12));
  const top = Math.max(12, Math.min(menu.clientY, window.innerHeight - menuH - 12));
  const maxHeight = Math.max(180, window.innerHeight - top - 12);

  const itemCls =
    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer text-left';
  const dangerCls =
    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-500/15 hover:text-red-200 transition-colors cursor-pointer text-left';
  const divider = <div className="h-px bg-white/10 my-1" />;

  const renderNodeMenu = (nodeId: string) => {
    const node = doc.nodes.find((n) => n.id === nodeId);
    const curVis: NodeVisibility = scene?.states?.[nodeId] ?? 'context';
    const isSubCanvas = node?.type === 'subcanvas' || Boolean(node?.subDoc);

    return (
      <>
        {isSubCanvas && (
          <>
            <button type="button" className={itemCls} onClick={() => { enterSubCanvas(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><FolderInput size={13} /> 进入子画布（双击）</span>
            </button>
            <button type="button" className={itemCls} onClick={() => { setMode('edit'); unpackSubCanvas(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2"><PackageOpen size={13} /> 拆包释放到当前画布</span>
            </button>
            {divider}
          </>
        )}

        {node?.type === 'group' && (
          <>
            <button type="button" className={itemCls} onClick={() => { setMode('edit'); fitGroupToChildren(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><SquareDashed size={13} /> 自动贴合内部节点</span>
            </button>
            {divider}
          </>
        )}

        <button type="button" className={itemCls} onClick={() => { setMode('edit'); select('node', nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Pencil size={13} /> 编辑节点属性</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { startConnectFrom(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><GitCommitHorizontal size={13} /> 从此节点连线</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'both'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Sparkles size={13} /> 选中整条关联链路</span>
        </button>
        <div className="grid grid-cols-2 gap-1 px-1 pb-0.5">
          <button type="button" onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'upstream'); onClose(); }} className="rounded-md border border-white/10 bg-white/[0.03] py-1 text-[10.5px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
            仅选上游
          </button>
          <button type="button" onClick={() => { setMode('edit'); selectConnectedNodes(nodeId, 'downstream'); onClose(); }} className="rounded-md border border-white/10 bg-white/[0.03] py-1 text-[10.5px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer">
            仅选下游
          </button>
        </div>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); copySelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Copy size={13} /> 复制（可跨画布粘贴）</span>
          <span className="text-[10px] text-zinc-500">Ctrl+C</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); cutSelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Scissors size={13} /> 剪切（跨层迁移）</span>
          <span className="text-[10px] text-zinc-500">Ctrl+X</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); copyNodeStyle(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> 复制样式</span>
          <span className="text-[10px] text-zinc-500">Ctrl+Alt+C</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); pasteNodeStyle(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> 粘贴样式</span>
          <span className="text-[10px] text-zinc-500">Ctrl+Alt+V</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); if (!selectedNodeIds.includes(nodeId)) select('node', nodeId); toggleLockSelectedNodes(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Lock size={13} /> {node?.locked ? '解锁节点' : '锁定节点（防误拖）'}</span>
          <span className="text-[10px] text-zinc-500">Ctrl+Shift+L</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); duplicateNode(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Copy size={13} /> 原地克隆副本</span>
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
              <span className="inline-flex items-center gap-2"><SquareDashed size={13} /> 套入区域分组框</span>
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
              <span className="inline-flex items-center gap-2"><Box size={13} /> 封装为子画布模块</span>
            </button>
          </>
        )}

        {doc.enableScenes !== false && (
          <>
            {divider}
            <div className="px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-500">导演聚光灯</div>
            <button type="button" className={itemCls} onClick={() => { spotlightWithNeighbors(nodeId); onClose(); }}>
              <span className="inline-flex items-center gap-2 text-sky-300"><Sparkles size={13} /> 点亮此节点及上下游链路</span>
            </button>
            {([
              ['focus', '设为本镜主角 Focus', Sparkles],
              ['context', '常规显示 Context', Eye],
              ['dim', '弱化暗淡 Dim', Eye],
              ['hidden', '本分镜隐藏 Hide', EyeOff],
            ] as const).map(([vis, label, Icon]) => (
              <button key={vis} type="button" className={itemCls} onClick={() => { setSceneNodeState(nodeId, vis); onClose(); }}>
                <span className="inline-flex items-center gap-2">
                  <Icon size={13} className={vis === 'dim' ? 'opacity-45' : ''} />
                  {label}
                </span>
                {curVis === vis && <Check size={13} className="text-sky-400" />}
              </button>
            ))}
          </>
        )}

        {divider}
        <button type="button" className={itemCls} onClick={() => { reorderNode(nodeId, 'front'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowUpToLine size={13} /> 置于顶层</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { reorderNode(nodeId, 'back'); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowDownToLine size={13} /> 置于底层</span>
        </button>

        {divider}
        <button type="button" className={dangerCls} onClick={() => { deleteNode(nodeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Trash2 size={13} /> 删除节点</span>
          <span className="text-[10px] text-red-400/70">Del</span>
        </button>
      </>
    );
  };

  const renderEdgeMenu = (edgeId: string) => {
    const edge = doc.edges.find((e) => e.id === edgeId);
    if (!edge) {
      return <div className="px-2.5 py-2 text-xs text-zinc-400">该连线为当前分镜动态连线，可在 JSON 中编辑。</div>;
    }
    const curCurve: EdgeCurve = edge.curve ?? 'orthogonal';
    return (
      <>
        {onEditEdgeLabel && (
          <button type="button" className={itemCls} onClick={() => { setMode('edit'); onEditEdgeLabel(edgeId); onClose(); }}>
            <span className="inline-flex items-center gap-2 text-sky-300"><Type size={13} /> 原地编辑连线标签</span>
            <span className="text-[10px] text-zinc-500">双击</span>
          </button>
        )}
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); select('edge', edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Pencil size={13} /> 编辑连线属性</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { reverseEdge(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowLeftRight size={13} /> 反转连线方向</span>
        </button>
        {divider}
        <div className="px-2.5 py-0.5 text-[10px] font-medium text-zinc-500">路径线型</div>
        {([['orthogonal', '圆角正交折线'], ['step', '直角硬折线'], ['bezier', '贝塞尔曲线'], ['straight', '直线']] as const).map(([c, label]) => (
          <button key={c} type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { curve: c }); onClose(); }}>
            <span>{label}</span>
            {curCurve === c && <Check size={13} className="text-sky-400" />}
          </button>
        ))}
        {divider}
        <button type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { markerStart: 'arrow', markerEnd: 'arrow' }); onClose(); }}>
          <span className="inline-flex items-center gap-2"><ArrowLeftRight size={13} /> 设为双向箭头</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { pulse: edge.pulse === false }); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Sparkles size={13} /> {edge.pulse === false ? '开启流动光点' : '关闭流动光点'}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { updateEdge(edgeId, { labelX: undefined, labelY: undefined }); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Wand2 size={13} /> 复位标签居中位置</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { applyEdgeStyleToAll(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Paintbrush size={13} /> 同步此样式到全部连线</span>
        </button>
        {divider}
        <button type="button" className={dangerCls} onClick={() => { deleteEdge(edgeId); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Trash2 size={13} /> 删除连线</span>
          <span className="text-[10px] text-red-400/70">Del</span>
        </button>
      </>
    );
  };

  const renderCanvasMenu = (stageX: number, stageY: number) => (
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
              <ClipboardPaste size={13} /> 粘贴到此处（{clipboard.nodes.length} 项）
            </span>
            <span className="text-[10px] text-zinc-500">Ctrl+V</span>
          </button>
          {divider}
        </>
      )}
      <div className="px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-500">在此处新建素材</div>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('card', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><PlusSquare size={13} /> 服务卡片</span><span className="text-[10px] text-zinc-500">1</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('decision', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Diamond size={13} /> 条件分支</span><span className="text-[10px] text-zinc-500">2</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('database', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Database size={13} /> 存储节点</span><span className="text-[10px] text-zinc-500">3</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('pill', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><CircleDot size={13} /> 胶囊起止</span><span className="text-[10px] text-zinc-500">4</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('text', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Type size={13} /> 文字标题</span><span className="text-[10px] text-zinc-500">5</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('note', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><StickyNote size={13} /> 说明批注</span><span className="text-[10px] text-zinc-500">6</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('image', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><ImageIcon size={13} /> 图片节点</span><span className="text-[10px] text-zinc-500">7</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('group', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><SquareDashed size={13} /> 区域分组框</span><span className="text-[10px] text-zinc-500">8</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('grid-group', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><LayoutGrid size={13} /> 网格容器</span><span className="text-[10px] text-zinc-500">9</span>
      </button>
      <button type="button" className={itemCls} onClick={() => { setMode('edit'); addNodeAt('subcanvas', stageX, stageY); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Box size={13} /> 子画布模块盒</span><span className="text-[10px] text-zinc-500">0</span>
      </button>
      {divider}
      <button type="button" className={itemCls} onClick={() => { runAutoLayout('tb'); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Wand2 size={13} /> 智能纵向排版</span>
      </button>
      {doc.enableScenes !== false && (
        <button type="button" className={itemCls} onClick={() => { setMode('edit'); addScene(); onClose(); }}>
          <span className="inline-flex items-center gap-2"><Clapperboard size={13} /> 新增演示分镜</span>
        </button>
      )}
      <button type="button" className={itemCls} onClick={() => { undoDoc(); onClose(); }}>
        <span className="inline-flex items-center gap-2"><Undo2 size={13} /> 撤销</span><span className="text-[10px] text-zinc-500">Ctrl+Z</span>
      </button>
    </>
  );

  return (
    <div
      ref={menuRef}
      style={{ left, top, width: menuW, maxHeight }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed z-50 max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-white/15 bg-[#141418]/96 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl flex flex-col gap-0.5"
    >
      {menu.kind === 'node' && renderNodeMenu(menu.nodeId)}
      {menu.kind === 'edge' && renderEdgeMenu(menu.edgeId)}
      {menu.kind === 'canvas' && renderCanvasMenu(menu.stageX, menu.stageY)}
    </div>
  );
};
