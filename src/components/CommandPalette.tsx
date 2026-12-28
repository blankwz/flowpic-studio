import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Clapperboard,
  CornerDownLeft,
  Download,
  FileCode2,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Maximize,
  Search,
  Wand2,
} from 'lucide-react';
import type { FlowPicDocument } from '../schema/flowpic';
import { useFlowStore, type NavCrumb } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import {
  copyMermaidToClipboard,
  copyStagePNGToClipboard,
  exportJSON,
  exportMarkdownDoc,
  exportStagePNG,
  exportStageSVG,
  exportStandaloneHTML,
} from '../engine/exporter';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenProjects: () => void;
  onOpenShortcuts: () => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
}

interface PaletteItem {
  id: string;
  group: 'nodes' | 'scenes' | 'actions';
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  run: () => void;
}

function collectNodesRecursive(
  doc: FlowPicDocument,
  path: NavCrumb[],
  out: { nodeId: string; title: string; subtitle: string; type: string; path: NavCrumb[]; pathLabel: string }[]
) {
  const pathLabel = path.length === 0 ? '主画布' : path.map((c) => c.title).join(' / ');
  for (const n of doc.nodes) {
    out.push({
      nodeId: n.id,
      title: n.title || '未命名节点',
      subtitle: n.subtitle || '',
      type: n.type,
      path,
      pathLabel,
    });
    if (n.subDoc) {
      collectNodesRecursive(n.subDoc, [...path, { nodeId: n.id, title: n.title || '子画布' }], out);
    }
  }
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onOpenProjects,
  onOpenShortcuts,
  stageRef,
}) => {
  const {
    projects,
    activeProjectId,
    doc,
    sceneIdx,
    mode,
    openHome,
    setMode,
    setSceneIdx,
    navigateToNode,
    runAutoLayout,
    optimizeEdgePorts,
    cleanupDanglingEdges,
    resetViewport,
    fitViewportToNodes,
    toggleZenMode,
    toggleLockSelectedNodes,
    wrapSelectedInGroup,
    copyNodeStyle,
    pasteNodeStyle,
    zenMode,
    notify,
  } = useFlowStore();
  const { t } = useI18n();

  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const rootDoc = useMemo(
    () => projects.find((p) => p.id === activeProjectId)?.doc ?? doc,
    [projects, activeProjectId, doc]
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    // 1. Recursive nodes across main canvas & all nested sub-canvases
    const flatNodes: {
      nodeId: string;
      title: string;
      subtitle: string;
      type: string;
      path: NavCrumb[];
      pathLabel: string;
    }[] = [];
    collectNodesRecursive(rootDoc, [], flatNodes);

    flatNodes.forEach((n) => {
      items.push({
        id: `node:${n.path.map((p) => p.nodeId).join('/')}:${n.nodeId}`,
        group: 'nodes',
        title: n.title,
        subtitle: n.subtitle ? `${n.pathLabel} · ${n.subtitle}` : n.pathLabel,
        badge: n.type === 'subcanvas' ? '模块盒' : n.path.length > 0 ? '子画布' : undefined,
        icon: n.type === 'subcanvas' ? <Box size={13} /> : <Layers size={13} />,
        run: () => {
          navigateToNode(n.path, n.nodeId);
          onClose();
        },
      });
    });

    // 2. Scenes in current canvas
    doc.scenes.forEach((sc, idx) => {
      items.push({
        id: `scene:${sc.id}:${idx}`,
        group: 'scenes',
        title: sc.label,
        subtitle: sc.captionZh || sc.captionEn || `分镜 #${idx + 1}`,
        badge: idx === sceneIdx ? '当前' : `#${idx + 1}`,
        icon: <Clapperboard size={13} />,
        run: () => {
          setSceneIdx(idx);
          onClose();
        },
      });
    });

    // 3. Quick actions
    const actions: Omit<PaletteItem, 'group'>[] = [
      {
        id: 'act:home',
        title: '返回项目主页',
        subtitle: '查看所有画布缩略图与模板库',
        icon: <FolderOpen size={13} />,
        run: () => {
          onClose();
          openHome();
        },
      },
      {
        id: 'act:layout-tb',
        title: '智能纵向分层排版 (Top → Bottom)',
        subtitle: '自动重排节点、包裹分组框并优化上下端口',
        icon: <Wand2 size={13} />,
        run: () => {
          runAutoLayout('tb');
          onClose();
        },
      },
      {
        id: 'act:layout-lr',
        title: '智能横向流水线排版 (Left → Right)',
        subtitle: '自动重排为横向流程图并重绑左右端口',
        icon: <Wand2 size={13} />,
        run: () => {
          runAutoLayout('lr');
          onClose();
        },
      },
      {
        id: 'act:layout-grid',
        title: '整齐网格矩阵排版 (Tidy Grid)',
        subtitle: '按等距行列矩阵整理所有卡片',
        icon: <Wand2 size={13} />,
        run: () => {
          runAutoLayout('grid');
          onClose();
        },
      },
      {
        id: 'act:fit-all',
        title: '缩放适配全图 (Fit All)',
        subtitle: '自动计算画布边界与面板边距并居中显示全部节点',
        badge: 'Shift+1',
        icon: <Maximize size={13} />,
        run: () => {
          fitViewportToNodes(false);
          onClose();
        },
      },
      {
        id: 'act:fit-sel',
        title: '缩放聚焦选中节点 (Fit Selection)',
        subtitle: '将当前选中的节点居中放大至最佳视野',
        badge: 'Shift+2',
        icon: <Maximize size={13} />,
        run: () => {
          fitViewportToNodes(true);
          onClose();
        },
      },
      {
        id: 'act:zen',
        title: zenMode ? '退出禅模式 (显示工具与检查器)' : '开启禅模式 (隐藏四周面板)',
        subtitle: '纯净画布沉浸创作，按 Alt+Z 或 Esc 恢复',
        badge: 'Alt+Z',
        icon: <Maximize size={13} />,
        run: () => {
          toggleZenMode();
          onClose();
        },
      },
      {
        id: 'act:lock',
        title: '锁定 / 解锁选中节点',
        subtitle: '锁定后禁止拖动、缩放、微调与删除，防止误触',
        badge: 'Ctrl+Shift+L',
        icon: <Layers size={13} />,
        run: () => {
          toggleLockSelectedNodes();
          onClose();
        },
      },
      {
        id: 'act:copy-style',
        title: '吸取选中节点样式 (格式刷)',
        subtitle: '复制节点强调色、边框风格、尺寸与字体大小',
        badge: 'Ctrl+Alt+C',
        icon: <Wand2 size={13} />,
        run: () => {
          copyNodeStyle();
          onClose();
        },
      },
      {
        id: 'act:paste-style',
        title: '粘贴样式到选中节点',
        subtitle: '将已吸取的样式一键应用至当前选中的全部节点',
        badge: 'Ctrl+Alt+V',
        icon: <Wand2 size={13} />,
        run: () => {
          pasteNodeStyle();
          onClose();
        },
      },
      {
        id: 'act:reset-vp',
        title: '重置画布视角 (100%)',
        subtitle: '恢复缩放与平移至默认中心',
        badge: 'Ctrl+0',
        icon: <Maximize size={13} />,
        run: () => {
          resetViewport();
          notify('已重置画布视角');
          onClose();
        },
      },
      {
        id: 'act:mode',
        title: mode === 'edit' ? '切换至演示模式' : '切换至编辑画图模式',
        subtitle: '在交互演示与自由画图之间切换',
        icon: <Clapperboard size={13} />,
        run: () => {
          setMode(mode === 'edit' ? 'present' : 'edit');
          onClose();
        },
      },
      {
        id: 'act:wrap-group',
        title: '为选中节点套入分组框',
        subtitle: '按选中节点包围盒一键生成 Group Frame 并置于底层',
        badge: 'Ctrl+G',
        icon: <Box size={13} />,
        run: () => {
          wrapSelectedInGroup();
          onClose();
        },
      },
      {
        id: 'act:copy-png',
        title: '复制全图高清 PNG 到剪贴板',
        subtitle: '按真实节点边界自动外扩留白，直接粘贴到文档或 IM',
        icon: <ImageIcon size={13} />,
        run: () => {
          onClose();
          if (!stageRef.current) return;
          void copyStagePNGToClipboard(stageRef.current, doc, sceneIdx)
            .then(() => notify('已复制高清 PNG 到剪贴板'))
            .catch((err) => notify(err instanceof Error ? err.message : '复制 PNG 失败'));
        },
      },
      {
        id: 'act:copy-mermaid',
        title: '复制 Mermaid 流程图源码',
        subtitle: '自动转换节点、分组框与连线为 Mermaid 代码',
        icon: <FileCode2 size={13} />,
        run: () => {
          onClose();
          void copyMermaidToClipboard(doc)
            .then(() => notify('已复制 Mermaid 源码到剪贴板'))
            .catch(() => notify('复制 Mermaid 源码失败'));
        },
      },
      {
        id: 'act:svg',
        title: '导出完整矢量 SVG',
        subtitle: '无损缩放全图矢量，适合贴入 PPT / Figma / 文档',
        icon: <FileCode2 size={13} />,
        run: () => {
          onClose();
          if (!stageRef.current) return;
          const sc = doc.scenes[sceneIdx];
          void exportStageSVG(stageRef.current, doc.title, sc?.label ?? 'scene', doc, sceneIdx)
            .then(() => notify('已导出矢量 SVG 文件'))
            .catch(() => notify('SVG 导出失败，请重试'));
        },
      },
      {
        id: 'act:opt-edges',
        title: '优化全部连线端口（最短几何路径）',
        subtitle: '按节点当前相对位置自动重绑就近端口，消除绕路折线',
        icon: <Wand2 size={13} />,
        run: () => {
          optimizeEdgePorts();
          onClose();
        },
      },
      {
        id: 'act:cleanup-edges',
        title: '画布拓扑自检与清理悬空连线',
        subtitle: '自动移除指向已删除节点的失效连线并汇报健康度',
        icon: <Wand2 size={13} />,
        run: () => {
          cleanupDanglingEdges();
          onClose();
        },
      },
      {
        id: 'act:md-doc',
        title: '导出 Markdown 架构说明文档 (.md)',
        subtitle: '包含 Mermaid 拓扑图、节点表、流向列表与分镜讲解稿',
        icon: <FileCode2 size={13} />,
        run: () => {
          exportMarkdownDoc(doc);
          notify('已导出 Markdown 架构说明文档');
          onClose();
        },
      },
      {
        id: 'act:png-transparent',
        title: '导出透明背景高清 PNG',
        subtitle: '去除深色背景底板，适合贴入浅色 PPT 或文档',
        icon: <ImageIcon size={13} />,
        run: () => {
          onClose();
          if (!stageRef.current) return;
          const sc = doc.scenes[sceneIdx];
          void exportStagePNG(stageRef.current, doc.title, sc?.label ?? 'scene', doc, sceneIdx, true)
            .then(() => notify('已导出透明背景高清 PNG'))
            .catch(() => notify('PNG 导出失败，请重试'));
        },
      },
      {
        id: 'act:png',
        title: '导出完整高清 PNG',
        subtitle: '2x Retina 无裁剪全图高清截图',
        icon: <ImageIcon size={13} />,
        run: () => {
          onClose();
          if (!stageRef.current) return;
          const sc = doc.scenes[sceneIdx];
          void exportStagePNG(stageRef.current, doc.title, sc?.label ?? 'scene', doc, sceneIdx)
            .then(() => notify('已导出高清 PNG 截图'))
            .catch(() => notify('PNG 导出失败，请重试'));
        },
      },
      {
        id: 'act:html',
        title: '导出独立可播放 HTML',
        subtitle: '零依赖单文件交互式演示页面',
        icon: <Download size={13} />,
        run: () => {
          exportStandaloneHTML(doc);
          notify('已导出独立可播放 HTML');
          onClose();
        },
      },
      {
        id: 'act:json',
        title: '导出 FlowPic JSON 源码',
        subtitle: '完整 Schema 数据备份与版本管理',
        icon: <Download size={13} />,
        run: () => {
          exportJSON(doc);
          notify('已导出 .flowpic.json');
          onClose();
        },
      },
      {
        id: 'act:projects',
        title: '打开项目库与模板中心',
        subtitle: '新建、切换或导入画布项目',
        icon: <FolderOpen size={13} />,
        run: () => {
          onClose();
          onOpenProjects();
        },
      },
      {
        id: 'act:shortcuts',
        title: '查看快捷键总览',
        subtitle: '画布手势、1–9 快捷插入与跨层剪贴板说明',
        badge: '?',
        icon: <Keyboard size={13} />,
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ];

    actions.forEach((a) => items.push({ ...a, group: 'actions' }));
    return items;
  }, [
    rootDoc,
    doc,
    sceneIdx,
    mode,
    openHome,
    navigateToNode,
    setSceneIdx,
    runAutoLayout,
    optimizeEdgePorts,
    cleanupDanglingEdges,
    resetViewport,
    fitViewportToNodes,
    toggleZenMode,
    toggleLockSelectedNodes,
    wrapSelectedInGroup,
    copyNodeStyle,
    pasteNodeStyle,
    zenMode,
    setMode,
    notify,
    onClose,
    onOpenProjects,
    onOpenShortcuts,
    stageRef,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 24);
    return allItems.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        (it.badge && it.badge.toLowerCase().includes(q))
    );
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const safeActiveIdx = filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filtered[safeActiveIdx]?.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const groupLabel = (g: PaletteItem['group']) =>
    g === 'nodes'
      ? t('节点定位（含所有嵌套子画布）', 'Nodes (Across All Sub-Canvases)')
      : g === 'scenes'
        ? t('演示分镜', 'Scenes')
        : t('快捷命令', 'Quick Actions');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-sm pt-[12vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        className="w-full max-w-xl rounded-2xl border border-white/14 bg-[#101014]/96 shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-2.5">
          <Search size={15} className="text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('搜索任意层级的节点、分镜或画布命令...', 'Search nodes, scenes, or commands...')}
            className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          <kbd className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[54vh] overflow-y-auto p-2 flex flex-col gap-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">{t('未找到匹配的节点或命令', 'No matching nodes or commands')}</div>
          ) : (
            filtered.map((item, idx) => {
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              const showHeader = item.group !== prevGroup;
              const active = idx === safeActiveIdx;
              return (
                <React.Fragment key={item.id}>
                  {showHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">
                      {groupLabel(item.group)}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={item.run}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      active ? 'bg-white/10 text-white' : 'text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={active ? 'text-sky-300' : 'text-zinc-400'}>{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{item.title}</div>
                        <div className="text-[11px] text-zinc-500 truncate">{item.subtitle}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge && (
                        <span className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-400">
                          {item.badge}
                        </span>
                      )}
                      {active && <CornerDownLeft size={12} className="text-zinc-400" />}
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.06] bg-white/[0.02] flex items-center justify-between text-[10.5px] text-zinc-500">
          <span>{t('↑↓ 选择 · Enter 跳转执行', '↑↓ Select · Enter Run')}</span>
          <span>{t('支持跨子画布递归搜索', 'Recursive Sub-Canvas Search')}</span>
        </div>
      </div>
    </div>
  );
};
