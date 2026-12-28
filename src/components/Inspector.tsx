import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Copy,
  Eye,
  FolderInput,
  GitFork,
  PackageOpen,
  Play,
  Plus,
  Sparkles,
  SquareDashed,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { compressImageFile } from '../engine/imageCompress';
import type {
  BorderStyle,
  EdgeCurve,
  EdgeMarker,
  EdgeStrokeStyle,
  GridItem,
  NodeAccent,
  NodeStatus,
  NodeType,
  NodeVisibility,
  PortSide,
  SceneBackdrop,
} from '../schema/flowpic';
import { FlowIcon } from './BrandIcons';
import { IconPickerGrid } from './IconPicker';

const ACCENT_SWATCHES: { key: NodeAccent; label: string; en: string; dot: string }[] = [
  { key: 'neutral', label: '默认白', en: 'Neutral', dot: 'bg-zinc-200' },
  { key: 'sky', label: '天空蓝', en: 'Sky', dot: 'bg-sky-300' },
  { key: 'emerald', label: '翡翠绿', en: 'Emerald', dot: 'bg-emerald-300' },
  { key: 'amber', label: '琥珀黄', en: 'Amber', dot: 'bg-amber-300' },
  { key: 'rose', label: '珊瑚红', en: 'Rose', dot: 'bg-rose-300' },
  { key: 'violet', label: '紫罗兰', en: 'Violet', dot: 'bg-violet-300' },
];

const BORDER_STYLES: { key: BorderStyle; label: string; en: string }[] = [
  { key: 'solid', label: '实线', en: 'Solid' },
  { key: 'dashed', label: '虚线', en: 'Dash' },
  { key: 'dotted', label: '点线', en: 'Dot' },
  { key: 'double', label: '双框', en: 'Double' },
  { key: 'glow', label: '微光', en: 'Glow' },
];

const NODE_STATUSES: { key: NodeStatus; label: string; en: string }[] = [
  { key: 'none', label: '无', en: 'None' },
  { key: 'online', label: '在线', en: 'Online' },
  { key: 'busy', label: '忙碌', en: 'Busy' },
  { key: 'error', label: '告警', en: 'Error' },
  { key: 'idle', label: '空闲', en: 'Idle' },
];

const NODE_TYPES: { key: NodeType; label: string; en: string; icon: string }[] = [
  { key: 'card', label: '服务卡片', en: 'Card', icon: 'server' },
  { key: 'decision', label: '条件分支', en: 'Decision', icon: 'git-branch' },
  { key: 'database', label: '存储节点', en: 'Database', icon: 'database' },
  { key: 'pill', label: '胶囊起止', en: 'Pill', icon: 'zap' },
  { key: 'text', label: '文字标题', en: 'Text', icon: 'file-text' },
  { key: 'note', label: '说明批注', en: 'Note', icon: 'file-text' },
  { key: 'image', label: '图片节点', en: 'Image', icon: 'monitor' },
  { key: 'subcanvas', label: '子画布盒', en: 'Sub-Canvas', icon: 'box' },
  { key: 'group', label: '区域分组', en: 'Group', icon: 'layers' },
  { key: 'grid-group', label: '网格容器', en: 'Grid', icon: 'layout-grid' },
];

const BADGE_PRESETS = ['HTTP', 'WS', 'gRPC', 'SQLite', 'Redis', 'Docker', 'MCP'];

const PORT_LABELS: [PortSide, string, string][] = [
  ['top', '上', 'T'],
  ['bottom', '下', 'B'],
  ['left', '左', 'L'],
  ['right', '右', 'R'],
];

const MARKER_LABELS: [EdgeMarker, string, string][] = [
  ['dot', '圆点', 'Dot'],
  ['arrow', '箭头', 'Arrow'],
  ['diamond', '菱形', 'Diam'],
  ['none', '无', 'None'],
];

export const Inspector: React.FC = () => {
  const {
    doc,
    sceneIdx,
    mode,
    zenMode,
    spotlightBrush,
    selectedType,
    selectedId,
    selectedNodeIds,
    inspectorTab,
    setMode,
    setInspectorTab,
    toggleScenesEnabled,
    toggleSpotlightBrush,
    setSceneBackdrop,
    spotlightSelectedNodes,
    spotlightWithNeighbors,
    autoGenerateScenes,
    fitGroupToChildren,
    updateDocMeta,
    updateNode,
    updateSelectedNodes,
    toggleLockSelectedNodes,
    wrapSelectedInGroup,
    deleteNode,
    deleteSelectedNodes,
    enterSubCanvas,
    unpackSubCanvas,
    updateEdge,
    applyEdgeStyleToAll,
    deleteEdge,
    updateCurrentScene,
    setSceneNodeState,
    resetAllNodesVisibleInScene,
    moveScene,
    duplicateScene,
    deleteScene,
    loadPreset,
    notify,
  } = useFlowStore();
  const { t, bi } = useI18n();
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const [gridEditMode, setGridEditMode] = useState<'visual' | 'text'>('visual');
  const [pickingGridItemIdx, setPickingGridItemIdx] = useState<number | null>(null);
  const [nodeTypePickerOpen, setNodeTypePickerOpen] = useState(false);
  const [nodeIconPickerOpen, setNodeIconPickerOpen] = useState(false);

  useEffect(() => {
    setPickingGridItemIdx(null);
    setNodeTypePickerOpen(false);
    setNodeIconPickerOpen(false);
  }, [selectedId]);

  if (mode !== 'edit' || zenMode) return null;
  const scenesEnabled = doc.enableScenes !== false;
  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const selectedNode = selectedType === 'node' ? doc.nodes.find((n) => n.id === selectedId) : undefined;
  const selectedEdge = selectedType === 'edge' ? doc.edges.find((e) => e.id === selectedId) : undefined;

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedNode) return;
    try {
      const url = await compressImageFile(file);
      updateNode(selectedNode.id, { imageUrl: url });
      notify('已更新节点图片（已自动压缩优化）');
    } catch {
      notify('图片读取失败');
    } finally {
      e.target.value = '';
    }
  };

  const inputCls =
    'w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-sky-400/70';
  const labelCls = 'text-[11px] font-medium text-zinc-400';

  return (
    <aside className="w-[306px] min-w-[306px] border-l border-white/10 bg-[#0e0e12]/96 flex flex-col z-30 overflow-hidden">
      <div className="flex border-b border-white/10 p-1.5 gap-1">
        {(scenesEnabled ? (['element', 'scene', 'meta'] as const) : (['element', 'meta'] as const)).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setInspectorTab(tab)}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              inspectorTab === tab ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab === 'element' ? t('元素属性', 'Element') : tab === 'scene' ? t('导演聚光', 'Spotlight') : t('画布设置', 'Canvas')}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {inspectorTab === 'meta' && (
          <>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-zinc-100">{t('分镜演示模式', 'Scene Presentation Mode')}</div>
                <div className="text-[10.5px] text-zinc-400 mt-0.5">{t('关闭后专注纯画图，数据不会丢失', 'Turn off for pure diagramming; scene data is kept')}</div>
              </div>
              <button
                type="button"
                onClick={() => toggleScenesEnabled()}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer border ${
                  scenesEnabled
                    ? 'border-white/25 bg-white text-[#09090b]'
                    : 'border-white/12 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {scenesEnabled ? t('已开启', 'On') : t('已关闭', 'Off')}
              </button>
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('主标题', 'Title')}</label>
              <input className={inputCls} value={doc.title} onChange={(e) => updateDocMeta({ title: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('副标题', 'Subtitle')}</label>
              <input className={inputCls} value={doc.subtitle ?? ''} onChange={(e) => updateDocMeta({ subtitle: e.target.value })} />
            </div>
            {scenesEnabled && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('自动播放间隔（毫秒）', 'Auto-Play Interval (ms)')}</label>
                <input type="number" min={1200} max={20000} step={200} className={inputCls} value={doc.autoPlayMs ?? 3600} onChange={(e) => updateDocMeta({ autoPlayMs: Math.max(1200, Number(e.target.value) || 3600) })} />
              </div>
            )}
            <button type="button" onClick={() => { navigator.clipboard?.writeText(JSON.stringify(doc, null, 2)); notify(t('已复制完整 FlowPic JSON', 'Copied FlowPic JSON')); }} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
              <Copy size={13} /> {t('复制 JSON 源码', 'Copy JSON Source')}
            </button>
            <button type="button" onClick={() => loadPreset('personal')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
              {t('重置当前画布为默认模板', 'Reset Canvas to Default')}
            </button>
          </>
        )}

        {scenesEnabled && inspectorTab === 'scene' && scene && (() => {
          const counts = { focus: 0, context: 0, dim: 0, hidden: 0 };
          doc.nodes.forEach((n) => {
            const v: NodeVisibility = scene.states?.[n.id] ?? 'context';
            counts[v] += 1;
          });
          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400">分镜 {sceneIdx + 1} / {doc.scenes.length}</span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setMode('present')}
                    title="切换到演示态预览当前分镜的聚光与镜头过渡"
                    className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/8 px-2 py-1 text-[10.5px] text-zinc-100 hover:bg-white hover:text-[#09090b] transition-colors cursor-pointer"
                  >
                    <Play size={10} /> 预览本镜
                  </button>
                  <button type="button" disabled={sceneIdx === 0} onClick={() => moveScene(-1)} className="p-1 rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"><ArrowLeft size={12} /></button>
                  <button type="button" disabled={sceneIdx >= doc.scenes.length - 1} onClick={() => moveScene(1)} className="p-1 rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"><ArrowRight size={12} /></button>
                </div>
              </div>

              {/* Live Role Summary Strip */}
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/10 bg-[#0b0b0e] p-1.5 text-center">
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-white tabular-nums">{counts.focus}</span>
                  <span className="text-[9.5px] text-zinc-500">{t('主角', 'Focus')}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-zinc-300 tabular-nums">{counts.context}</span>
                  <span className="text-[9.5px] text-zinc-500">{t('常规', 'Normal')}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-zinc-500 tabular-nums">{counts.dim}</span>
                  <span className="text-[9.5px] text-zinc-500">{t('弱化', 'Dim')}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-red-300/80 tabular-nums">{counts.hidden}</span>
                  <span className="text-[9.5px] text-zinc-500">{t('隐藏', 'Hide')}</span>
                </div>
              </div>

              {/* Director Spotlight Action Card */}
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-semibold text-zinc-100">{bi('聚光快捷导演', 'Spotlight Director')}</span>
                  <button
                    type="button"
                    onClick={toggleSpotlightBrush}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                      spotlightBrush
                        ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                        : 'border border-white/12 bg-white/5 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <Sparkles size={11} /> {spotlightBrush ? t('笔刷进行中', 'Brush Active') : t('开启画布笔刷', 'Canvas Brush')}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={selectedNodeIds.length === 0 && !selectedNode}
                    onClick={() => spotlightSelectedNodes()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white text-[#09090b] py-1.5 text-[11px] font-semibold hover:bg-zinc-200 disabled:opacity-35 cursor-pointer"
                  >
                    <Sparkles size={11} /> {t('选中设为主角', 'Focus Selected')}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedNode}
                    onClick={() => selectedNode && spotlightWithNeighbors(selectedNode.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                  >
                    <GitFork size={11} /> {t('点亮上下游', 'Focus Neighbors')}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['dim', t('背景弱化', 'Dim BG')],
                    ['context', t('背景常规', 'Normal BG')],
                    ['hidden', t('背景隐藏', 'Hide BG')],
                  ] as [SceneBackdrop, string][]).map(([bg, label]) => {
                    const active = (scene.backdrop ?? 'dim') === bg;
                    return (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setSceneBackdrop(bg)}
                        className={`py-1 rounded-md border text-[10.5px] cursor-pointer ${
                          active ? 'border-white/75 bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={autoGenerateScenes}
                    title={t('按当前画布分组或层级自动生成 3~5 个渐进分镜', 'Auto-generate 3-5 progressive scenes from layout/groups')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] py-1 text-[10.5px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Wand2 size={11} /> {t('智能生成分镜', 'Auto Scenes')}
                  </button>
                  <button
                    type="button"
                    onClick={resetAllNodesVisibleInScene}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] py-1 text-[10.5px] text-zinc-400 hover:text-zinc-200 hover:bg-white/8 cursor-pointer"
                  >
                    <Eye size={11} /> {t('全员常规', 'Reset All')}
                  </button>
                </div>
              </div>

              {/* Per-Node 4-State Matrix */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className={labelCls}>节点显隐矩阵（主 / 常 / 弱 / 隐）</label>
                  <span className="text-[10px] text-zinc-500">{doc.nodes.length} 项</span>
                </div>
                <div className="flex flex-col gap-1 max-h-52 overflow-y-auto pr-0.5">
                  {doc.nodes.map((n) => {
                    const cur: NodeVisibility = scene.states?.[n.id] ?? 'context';
                    return (
                      <div
                        key={n.id}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-white/[0.07] bg-[#0b0b0e] px-2 py-1"
                      >
                        <span className={`text-[11px] truncate flex-1 ${cur === 'hidden' ? 'text-zinc-600 line-through' : cur === 'focus' ? 'text-white font-medium' : 'text-zinc-300'}`}>
                          {n.title}
                        </span>
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          {([
                            ['focus', '主'],
                            ['context', '常'],
                            ['dim', '弱'],
                            ['hidden', '隐'],
                          ] as [NodeVisibility, string][]).map(([v, txt]) => {
                            const on = cur === v;
                            return (
                              <button
                                key={v}
                                type="button"
                                onClick={() => setSceneNodeState(n.id, v)}
                                className={`w-5 h-5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                                  on
                                    ? v === 'focus'
                                      ? 'bg-white text-[#09090b]'
                                      : v === 'hidden'
                                        ? 'bg-red-500/30 text-red-200'
                                        : 'bg-white/18 text-white'
                                    : 'text-zinc-500 hover:bg-white/8 hover:text-zinc-200'
                                }`}
                              >
                                {txt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className={labelCls}>分镜名称</label>
                <input className={inputCls} value={scene.label} onChange={(e) => updateCurrentScene({ label: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>解说词</label>
                <textarea rows={2} className={inputCls} value={scene.captionZh ?? ''} onChange={(e) => updateCurrentScene({ captionZh: e.target.value })} />
              </div>
              <details className="text-xs text-zinc-400">
                <summary className="cursor-pointer hover:text-zinc-200 text-[11px]">英文副字幕（可选）</summary>
                <textarea rows={2} className={`${inputCls} mt-1.5`} value={scene.captionEn ?? ''} onChange={(e) => updateCurrentScene({ captionEn: e.target.value })} />
              </details>
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={Boolean(scene.camera?.autoFit)} onChange={(e) => updateCurrentScene({ camera: { scale: scene.camera?.scale ?? 1, tx: scene.camera?.tx ?? 0, ty: scene.camera?.ty ?? 0, autoFit: e.target.checked } })} />
                镜头自动聚焦主角节点 (Auto-Fit)
              </label>
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button type="button" onClick={duplicateScene} className="rounded-lg border border-white/10 bg-white/5 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">复制分镜</button>
                <button type="button" onClick={deleteScene} className="rounded-lg border border-red-400/25 bg-red-500/10 py-1.5 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">删除分镜</button>
              </div>
            </>
          );
        })()}

        {inspectorTab === 'element' && selectedNodeIds.length > 1 && (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/8 p-3">
              <div className="text-xs font-semibold text-sky-200">批量编辑已选 {selectedNodeIds.length} 个节点</div>
              <div className="text-[10.5px] text-zinc-400 mt-0.5">以下样式修改将一次应用到全部选中节点，支持 Ctrl+Z 整体撤销。</div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>统一主题配色</label>
              <div className="grid grid-cols-3 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.key}
                    type="button"
                    onClick={() => {
                      updateSelectedNodes({ accent: sw.key });
                      notify(t(`已批量设为「${sw.label}」`, `Set accent to ${sw.en}`));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b0b0e] px-2 py-1.5 text-[11px] text-zinc-200 hover:border-white/35 hover:bg-white/[0.06] cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full ${sw.dot}`} />
                    <span>{t(sw.label, sw.en)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{bi('统一边框风格', 'Batch Border Style')}</label>
              <div className="grid grid-cols-5 gap-1">
                {BORDER_STYLES.map((bs) => (
                  <button
                    key={bs.key}
                    type="button"
                    onClick={() => {
                      updateSelectedNodes({ borderStyle: bs.key });
                      notify(t(`已批量设为「${bs.label}」边框`, `Set border to ${bs.en}`));
                    }}
                    className="rounded-lg border border-white/10 bg-[#0b0b0e] py-1.5 text-[10.5px] text-zinc-300 hover:border-white/35 hover:text-white cursor-pointer"
                  >
                    {t(bs.label, bs.en)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{bi('统一状态圆点', 'Batch Status')}</label>
              <div className="grid grid-cols-5 gap-1">
                {NODE_STATUSES.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      updateSelectedNodes({ status: st.key });
                      notify(t(`已批量更新状态为「${st.label}」`, `Set status to ${st.en}`));
                    }}
                    className="rounded-lg border border-white/10 bg-[#0b0b0e] py-1.5 text-[10.5px] text-zinc-300 hover:border-white/35 hover:text-white cursor-pointer"
                  >
                    {t(st.label, st.en)}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-px bg-white/10 my-0.5" />
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => wrapSelectedInGroup()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] py-1.5 text-xs text-zinc-100 hover:bg-white/12 cursor-pointer"
              >
                <SquareDashed size={12} /> 套入分组框
              </button>
              <button
                type="button"
                onClick={() => toggleLockSelectedNodes()}
                className="rounded-lg border border-white/12 bg-white/[0.04] py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                锁定 / 解锁
              </button>
            </div>
            <button
              type="button"
              onClick={() => deleteSelectedNodes()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-1.5 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              <Trash2 size={12} /> 批量删除已选节点
            </button>
          </div>
        )}

        {inspectorTab === 'element' && selectedNode && selectedNodeIds.length <= 1 && (
          <>
            {selectedNode.type === 'group' && (
              <button
                type="button"
                onClick={() => fitGroupToChildren(selectedNode.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/10 py-1.5 text-xs text-sky-200 hover:bg-sky-500/20 cursor-pointer"
              >
                <SquareDashed size={13} /> 自动贴合内部节点边界
              </button>
            )}

            {selectedNode.type === 'subcanvas' && (
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => enterSubCanvas(selectedNode.id)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white text-[#09090b] py-1.5 text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
                  <FolderInput size={13} /> 进入子画布
                </button>
                <button type="button" onClick={() => unpackSubCanvas(selectedNode.id)} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                  <PackageOpen size={13} /> 拆包释放
                </button>
              </div>
            )}

            {/* Visual Node Type Selector (Compact pill + expandable icon grid) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className={labelCls}>{bi('节点形态', 'Node Type')}</label>
                <button
                  type="button"
                  onClick={() => setNodeTypePickerOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                >
                  <FlowIcon name={NODE_TYPES.find((nt) => nt.key === selectedNode.type)?.icon} size={11} />
                  <span>{(() => { const nt = NODE_TYPES.find((x) => x.key === selectedNode.type); return nt ? t(nt.label, nt.en) : ''; })()}</span>
                  <ChevronDown size={11} className={`text-zinc-400 transition-transform ${nodeTypePickerOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
              {nodeTypePickerOpen && (
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#0b0b0e] p-1.5">
                  {NODE_TYPES.map((nt) => {
                    const active = selectedNode.type === nt.key;
                    return (
                      <button
                        key={nt.key}
                        type="button"
                        onClick={() => {
                          updateNode(selectedNode.id, { type: nt.key });
                          setNodeTypePickerOpen(false);
                        }}
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
                          active ? 'bg-white text-[#09090b] font-semibold' : 'text-zinc-300 hover:bg-white/8'
                        }`}
                      >
                        <FlowIcon name={nt.icon} size={12} />
                        <span className="truncate">{t(nt.label, nt.en)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Title + Quick Icon Button on the same clean row */}
            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{bi('标题与图标', 'Title & Icon')}</label>
              <div className="flex items-center gap-1.5">
                {selectedNode.type !== 'text' && selectedNode.type !== 'image' && (
                  <button
                    type="button"
                    title="点击切换节点图标"
                    onClick={() => setNodeIconPickerOpen((v) => !v)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      nodeIconPickerOpen
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/12 bg-[#0b0b0e] text-zinc-200 hover:border-white/30'
                    }`}
                  >
                    <FlowIcon name={selectedNode.icon} size={15} />
                  </button>
                )}
                <input
                  className={inputCls}
                  value={selectedNode.title}
                  onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })}
                />
              </div>
              {nodeIconPickerOpen && selectedNode.type !== 'text' && selectedNode.type !== 'image' && (
                <IconPickerGrid
                  value={selectedNode.icon}
                  onSelect={(ic) => {
                    updateNode(selectedNode.id, { icon: ic });
                    setNodeIconPickerOpen(false);
                  }}
                  onClose={() => setNodeIconPickerOpen(false)}
                />
              )}
            </div>

            {selectedNode.type === 'text' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>字号 Font Size</label>
                <div className="grid grid-cols-4 gap-1">
                  {([13, 18, 26, 36] as const).map((fs) => (
                    <button key={fs} type="button" onClick={() => updateNode(selectedNode.id, { fontSize: fs })} className={`py-1 rounded-md border text-[11px] cursor-pointer ${(selectedNode.fontSize ?? 18) === fs ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                      {fs}px
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type === 'image' && (
              <>
                <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
                <button type="button" onClick={() => imgInputRef.current?.click()} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 py-2 text-xs text-white hover:bg-white/15 cursor-pointer">
                  <Upload size={13} /> 上传本地图片（或 Ctrl+V 粘贴）
                </button>
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>图片 URL（支持 https 或 Base64）</label>
                  <input className={inputCls} value={selectedNode.imageUrl?.startsWith('data:') ? '[已嵌入本地图片]' : (selectedNode.imageUrl ?? '')} placeholder="https://..." onChange={(e) => updateNode(selectedNode.id, { imageUrl: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['cover', 'contain'] as const).map((fit) => (
                    <button key={fit} type="button" onClick={() => updateNode(selectedNode.id, { imageFit: fit })} className={`py-1 rounded-md border text-[11px] cursor-pointer ${(selectedNode.imageFit ?? 'cover') === fit ? 'border-white bg-white/15 text-white' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                      {fit === 'cover' ? '铺满裁剪' : '完整适应'}
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedNode.type !== 'group' && selectedNode.type !== 'grid-group' && selectedNode.type !== 'pill' && selectedNode.type !== 'text' && selectedNode.type !== 'image' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{selectedNode.type === 'note' ? '批注正文' : '副标题 Subtitle'}</label>
                {selectedNode.type === 'note' ? (
                  <textarea rows={3} className={inputCls} value={selectedNode.subtitle ?? ''} onChange={(e) => updateNode(selectedNode.id, { subtitle: e.target.value })} />
                ) : (
                  <input className={inputCls} value={selectedNode.subtitle ?? ''} onChange={(e) => updateNode(selectedNode.id, { subtitle: e.target.value })} />
                )}
              </div>
            )}

            {(selectedNode.type === 'card' || selectedNode.type === 'database') && (
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>右侧徽章 Badge</label>
                <input className={inputCls} value={selectedNode.badge ?? ''} placeholder="如 HTTP / SQLite / Docker" onChange={(e) => updateNode(selectedNode.id, { badge: e.target.value })} />
                <div className="flex flex-wrap gap-1">
                  {BADGE_PRESETS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => updateNode(selectedNode.id, { badge: selectedNode.badge === b ? '' : b })}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer transition-colors ${
                        selectedNode.badge === b
                          ? 'border-white/70 bg-white text-[#09090b] font-semibold'
                          : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type !== 'text' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{bi('边框材质', 'Border Style')}</label>
                <div className="grid grid-cols-5 gap-1">
                  {BORDER_STYLES.map((bs) => {
                    const active = (selectedNode.borderStyle ?? (selectedNode.type === 'group' || selectedNode.type === 'note' ? 'dashed' : 'solid')) === bs.key;
                    return (
                      <button
                        key={bs.key}
                        type="button"
                        onClick={() => updateNode(selectedNode.id, { borderStyle: bs.key })}
                        className={`py-1 rounded-md border text-[10.5px] cursor-pointer transition-colors ${active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'}`}
                      >
                        {t(bs.label, bs.en)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('主题色', 'Accent')}</label>
              <div className="grid grid-cols-6 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.key}
                    type="button"
                    title={bi(sw.label, sw.en)}
                    onClick={() => updateNode(selectedNode.id, { accent: sw.key })}
                    className={`h-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${(selectedNode.accent ?? 'neutral') === sw.key ? 'border-white bg-white/15 ring-1 ring-white/40' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'}`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${sw.dot}`} />
                  </button>
                ))}
              </div>
            </div>

            {(selectedNode.type === 'card' || selectedNode.type === 'database' || selectedNode.type === 'pill') && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{bi('运行状态灯', 'Status')}</label>
                <div className="grid grid-cols-5 gap-1">
                  {NODE_STATUSES.map((st) => (
                    <button key={st.key} type="button" onClick={() => updateNode(selectedNode.id, { status: st.key })} className={`py-1 rounded-md border text-[10.5px] cursor-pointer ${(selectedNode.status ?? 'none') === st.key ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'}`}>
                      {t(st.label, st.en)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type === 'grid-group' && (() => {
              const items: GridItem[] = selectedNode.items ?? [];
              const updateGridItems = (nextItems: GridItem[]) => updateNode(selectedNode.id, { items: nextItems });
              const updateOneItem = (idx: number, patch: Partial<GridItem>) => {
                updateGridItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
              };
              const moveItem = (idx: number, dir: -1 | 1) => {
                const target = idx + dir;
                if (target < 0 || target >= items.length) return;
                const copy = [...items];
                const [moved] = copy.splice(idx, 1);
                copy.splice(target, 0, moved);
                updateGridItems(copy);
                setPickingGridItemIdx(null);
              };
              const addItem = () => {
                updateGridItems([...items, { title: `新子项 ${items.length + 1}`, sub: '点击修改', icon: 'layers' }]);
              };
              const removeItem = (idx: number) => {
                updateGridItems(items.filter((_, i) => i !== idx));
                if (pickingGridItemIdx === idx) setPickingGridItemIdx(null);
              };

              return (
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5 flex flex-col gap-2.5">
                  {/* Visual Column Picker */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <label className={labelCls}>每行列数</label>
                      <span className="text-[10px] text-zinc-500 tabular-nums">{selectedNode.cols ?? 3} 列</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[2, 3, 4, 5, 6].map((c) => {
                        const active = (selectedNode.cols ?? 3) === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateNode(selectedNode.id, { cols: c })}
                            className={`py-1 rounded-md border text-[11px] cursor-pointer ${
                              active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {c} 列
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mode Switch: Visual Builder vs Text Bulk Edit */}
                  <div className="flex items-center justify-between gap-2">
                    <label className={labelCls}>子卡片 ({items.length})</label>
                    <div className="inline-flex rounded-md border border-white/10 bg-[#0b0b0e] p-0.5 text-[10.5px]">
                      <button
                        type="button"
                        onClick={() => setGridEditMode('visual')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          gridEditMode === 'visual' ? 'bg-white/15 text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        可视化
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGridEditMode('text');
                          setPickingGridItemIdx(null);
                        }}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          gridEditMode === 'text' ? 'bg-white/15 text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        文本批量
                      </button>
                    </div>
                  </div>

                  {gridEditMode === 'visual' ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-0.5">
                        {items.map((it, idx) => (
                          <div key={idx} className="rounded-lg border border-white/10 bg-[#0b0b0e] p-1.5 flex flex-col gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                title="点击选择该子卡片图标"
                                onClick={() => setPickingGridItemIdx(pickingGridItemIdx === idx ? null : idx)}
                                className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                  pickingGridItemIdx === idx
                                    ? 'border-sky-400 bg-sky-500/20 text-white'
                                    : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/30'
                                }`}
                              >
                                <FlowIcon name={it.icon || 'layers'} size={15} />
                              </button>

                              <div className="flex-1 min-w-0 flex flex-col gap-1">
                                <input
                                  value={it.title}
                                  onChange={(e) => updateOneItem(idx, { title: e.target.value })}
                                  placeholder="子卡片标题"
                                  className="w-full rounded border border-white/8 bg-[#121216] px-2 py-0.5 text-[11.5px] font-medium text-zinc-100 outline-none focus:border-sky-400/70"
                                />
                                <input
                                  value={it.sub ?? ''}
                                  onChange={(e) => updateOneItem(idx, { sub: e.target.value })}
                                  placeholder="副标题（可选）"
                                  className="w-full rounded border border-white/6 bg-[#121216] px-2 py-0.5 text-[10.5px] text-zinc-400 outline-none focus:border-sky-400/70"
                                />
                              </div>

                              <div className="flex flex-col gap-0.5 shrink-0">
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    title="上移"
                                    disabled={idx === 0}
                                    onClick={() => moveItem(idx, -1)}
                                    className="p-0.5 rounded text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-25 cursor-pointer"
                                  >
                                    <ArrowUp size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    title="下移"
                                    disabled={idx === items.length - 1}
                                    onClick={() => moveItem(idx, 1)}
                                    className="p-0.5 rounded text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-25 cursor-pointer"
                                  >
                                    <ArrowDown size={11} />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  title="删除该子卡片"
                                  onClick={() => removeItem(idx)}
                                  className="p-0.5 rounded text-zinc-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer flex items-center justify-center"
                                >
                                  <X size={11} />
                                </button>
                              </div>
                            </div>

                            {pickingGridItemIdx === idx && (
                              <IconPickerGrid
                                compact
                                value={it.icon || 'layers'}
                                onSelect={(ic) => {
                                  updateOneItem(idx, { icon: ic });
                                  setPickingGridItemIdx(null);
                                }}
                                onClose={() => setPickingGridItemIdx(null)}
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={addItem}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/20 bg-white/[0.03] py-1.5 text-xs text-zinc-200 hover:border-white/45 hover:bg-white/[0.08] cursor-pointer transition-colors"
                      >
                        <Plus size={13} /> 添加子卡片
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-zinc-500">每行一项：标题 | 副标题 | 图标名</span>
                      <textarea
                        rows={5}
                        className={inputCls}
                        value={items.map((it) => `${it.title} | ${it.sub ?? ''} | ${it.icon ?? 'layers'}`).join('\n')}
                        onChange={(e) => {
                          const next = e.target.value
                            .split('\n')
                            .map((l) => l.trim())
                            .filter(Boolean)
                            .map((l) => {
                              const [t, s, ic] = l.split('|').map((x) => x.trim());
                              return { title: t || 'Item', sub: s || '', icon: ic || 'layers' };
                            });
                          updateGridItems(next);
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            <details className="rounded-lg border border-white/8 bg-[#0b0b0e] px-2.5 py-2">
              <summary className="text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer select-none">
                {t('精确坐标与尺寸', 'Position & Size')}（X:{Math.round(selectedNode.x ?? 0)} Y:{Math.round(selectedNode.y ?? 0)} · {Math.round(selectedNode.w ?? 0)}×{Math.round(selectedNode.h ?? 0)}）
              </summary>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <div key={k} className="flex flex-col gap-1">
                    <label className={labelCls}>{k.toUpperCase()}</label>
                    <input
                      type="number"
                      min={k === 'w' ? 40 : k === 'h' ? 24 : undefined}
                      className={inputCls}
                      value={Math.round(selectedNode[k] ?? 0)}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        const val = k === 'w' ? Math.max(40, raw) : k === 'h' ? Math.max(24, raw) : raw;
                        updateNode(selectedNode.id, { [k]: val });
                      }}
                    />
                  </div>
                ))}
              </div>
            </details>

            <button type="button" onClick={() => deleteNode(selectedNode.id)} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
              <Trash2 size={13} /> {t('删除该节点', 'Delete Node')}
            </button>
          </>
        )}

        {inspectorTab === 'element' && selectedEdge && (
          <>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('连线标签', 'Label')}</label>
              <input className={inputCls} value={selectedEdge.label ?? ''} placeholder={t('如 指令 Commands', 'e.g. Commands')} onChange={(e) => updateEdge(selectedEdge.id, { label: e.target.value, labelX: undefined, labelY: undefined })} />
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('快捷连线预设', 'Edge Presets')}</label>
              <div className="grid grid-cols-2 gap-1">
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'solid', dashed: false, markerStart: 'dot', markerEnd: 'dot', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">{t('原版光点流', 'Pulse Dots')}</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'solid', dashed: false, markerStart: 'dot', markerEnd: 'arrow', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">{t('单向箭头', 'Single Arrow')}</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'bezier', strokeStyle: 'solid', dashed: false, markerStart: 'arrow', markerEnd: 'arrow', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">{t('双向曲线', 'Bi-Curve')}</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'animated-dash', dashed: true, markerStart: 'none', markerEnd: 'arrow', pulse: false })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">{t('流动虚线依赖', 'Animated Dash')}</button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('路径线型', 'Curve')}</label>
              <div className="grid grid-cols-4 gap-1">
                {([
                  ['orthogonal', t('圆角', 'Ortho')],
                  ['step', t('直角', 'Step')],
                  ['bezier', t('曲线', 'Bezier')],
                  ['straight', t('直线', 'Line')],
                ] as [EdgeCurve, string][]).map(([c, label]) => (
                  <button key={c} type="button" onClick={() => updateEdge(selectedEdge.id, { curve: c })} className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${(selectedEdge.curve ?? 'orthogonal') === c ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('线条样式', 'Stroke')}</label>
              <div className="grid grid-cols-4 gap-1">
                {([
                  ['solid', t('实线', 'Solid')],
                  ['dashed', t('虚线', 'Dash')],
                  ['dotted', t('点线', 'Dot')],
                  ['animated-dash', t('流动', 'Flow')],
                ] as [EdgeStrokeStyle, string][]).map(([st, label]) => {
                  const cur = selectedEdge.strokeStyle ?? (selectedEdge.dashed ? 'dashed' : 'solid');
                  return (
                    <button key={st} type="button" onClick={() => updateEdge(selectedEdge.id, { strokeStyle: st, dashed: st === 'dashed' })} className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${cur === st ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>{bi('起点 / 终点样式', 'Markers')}</label>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500">{t('起点', 'Start')}</span>
                  <div className="grid grid-cols-2 gap-1">
                    {MARKER_LABELS.map(([m, zh, en]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateEdge(selectedEdge.id, { markerStart: m })}
                        className={`py-1 rounded border text-[10.5px] cursor-pointer ${(selectedEdge.markerStart ?? 'dot') === m ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}
                      >
                        {t(zh, en)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500">{t('终点', 'End')}</span>
                  <div className="grid grid-cols-2 gap-1">
                    {MARKER_LABELS.map(([m, zh, en]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateEdge(selectedEdge.id, { markerEnd: m })}
                        className={`py-1 rounded border text-[10.5px] cursor-pointer ${(selectedEdge.markerEnd ?? 'dot') === m ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}
                      >
                        {t(zh, en)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>{bi('连线与光点颜色', 'Edge Color')}</label>
              <div className="grid grid-cols-6 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => (
                  <button key={sw.key} type="button" title={bi(sw.label, sw.en)} onClick={() => updateEdge(selectedEdge.id, { color: sw.key })} className={`h-7 rounded-md border flex items-center justify-center cursor-pointer ${(selectedEdge.color ?? 'neutral') === sw.key ? 'border-white bg-white/12' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'}`}>
                    <span className={`w-3 h-3 rounded-full ${sw.dot}`} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('起点锚点', 'From Port')}</label>
                <div className="grid grid-cols-4 gap-1">
                  {PORT_LABELS.map(([p, zh, en]) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { fromPort: p })}
                      className={`py-1 rounded border text-[10.5px] cursor-pointer ${(selectedEdge.fromPort ?? 'bottom') === p ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}
                    >
                      {t(zh, en)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{t('终点锚点', 'To Port')}</label>
                <div className="grid grid-cols-4 gap-1">
                  {PORT_LABELS.map(([p, zh, en]) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { toPort: p })}
                      className={`py-1 rounded border text-[10.5px] cursor-pointer ${(selectedEdge.toPort ?? 'top') === p ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}
                    >
                      {t(zh, en)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>线条粗细</label>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  [1.3, '细', 'h-[1.5px]'],
                  [2, '中', 'h-[2.5px]'],
                  [3, '粗', 'h-[3.5px]'],
                ] as const).map(([w, label, barCls]) => {
                  const active = Math.abs((selectedEdge.strokeWidth ?? 1.3) - w) < 0.35;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { strokeWidth: w })}
                      className={`py-1.5 px-2 rounded-md border flex items-center justify-center gap-1.5 text-[11px] cursor-pointer ${active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}
                    >
                      <span className={`w-5 rounded-full bg-current ${barCls}`} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer pt-1">
              <input type="checkbox" checked={selectedEdge.pulse !== false} onChange={(e) => updateEdge(selectedEdge.id, { pulse: e.target.checked })} />
              沿路径流动光点脉冲
            </label>

            <button
              type="button"
              onClick={() => applyEdgeStyleToAll(selectedEdge.id)}
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] py-1.5 text-xs text-zinc-100 hover:bg-white/12 cursor-pointer"
            >
              <Wand2 size={12} /> 将此样式应用到全部连线
            </button>

            <button type="button" onClick={() => deleteEdge(selectedEdge.id)} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
              <Trash2 size={13} /> 删除该连线
            </button>
          </>
        )}

        {inspectorTab === 'element' && !selectedNode && !selectedEdge && (
          <div className="text-xs text-zinc-400 leading-relaxed space-y-2">
            <div><strong className="text-zinc-100">H / 按住空格</strong>：切换抓手拖动无限画布；<strong className="text-zinc-100">V</strong> 切回选择。</div>
            <div><strong className="text-zinc-100">鼠标滚轮</strong>：直接以指针为中心无级缩放；<strong className="text-zinc-100">F</strong> 重置视角。</div>
            <div><strong className="text-zinc-100">数字键 1–9 / 0</strong>：一键插入对应素材节点。</div>
            <div><strong className="text-zinc-100">框选 → 封装为子画布</strong>：装入模块盒，双击钻取进入，<strong className="text-zinc-100">Alt+←</strong> 返回上级。</div>
            <div><strong className="text-zinc-100">Ctrl + V</strong>：直接粘贴剪贴板截图作为图片节点。</div>
          </div>
        )}
      </div>
    </aside>
  );
};
