import React, { useRef } from 'react';
import { ArrowLeft, ArrowRight, Copy, Eye, FolderInput, GitFork, PackageOpen, Play, Sparkles, SquareDashed, Trash2, Upload, Wand2 } from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
import { compressImageFile } from '../engine/imageCompress';
import type {
  BorderStyle,
  EdgeCurve,
  EdgeMarker,
  EdgeStrokeStyle,
  NodeAccent,
  NodeStatus,
  NodeType,
  NodeVisibility,
  PortSide,
  SceneBackdrop,
} from '../schema/flowpic';
import { AVAILABLE_ICONS, FlowIcon } from './BrandIcons';

const ACCENT_SWATCHES: { key: NodeAccent; label: string; dot: string }[] = [
  { key: 'neutral', label: '默认白', dot: 'bg-zinc-200' },
  { key: 'sky', label: '天空蓝', dot: 'bg-sky-300' },
  { key: 'emerald', label: '翡翠绿', dot: 'bg-emerald-300' },
  { key: 'amber', label: '琥珀黄', dot: 'bg-amber-300' },
  { key: 'rose', label: '珊瑚红', dot: 'bg-rose-300' },
  { key: 'violet', label: '紫罗兰', dot: 'bg-violet-300' },
];

const BORDER_STYLES: { key: BorderStyle; label: string }[] = [
  { key: 'solid', label: '实线' },
  { key: 'dashed', label: '虚线' },
  { key: 'dotted', label: '点线' },
  { key: 'double', label: '双框' },
  { key: 'glow', label: '微光' },
];

const NODE_STATUSES: { key: NodeStatus; label: string }[] = [
  { key: 'none', label: '无' },
  { key: 'online', label: '在线' },
  { key: 'busy', label: '忙碌' },
  { key: 'error', label: '告警' },
  { key: 'idle', label: '空闲' },
];

const NODE_TYPES: { key: NodeType; label: string }[] = [
  { key: 'card', label: '服务卡片' },
  { key: 'decision', label: '条件分支' },
  { key: 'database', label: '存储节点' },
  { key: 'pill', label: '胶囊起止' },
  { key: 'text', label: '文字标题' },
  { key: 'note', label: '说明批注' },
  { key: 'image', label: '图片节点' },
  { key: 'subcanvas', label: '子画布模块盒' },
  { key: 'group', label: '区域分组框' },
  { key: 'grid-group', label: '网格容器' },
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
    deleteNode,
    enterSubCanvas,
    unpackSubCanvas,
    updateEdge,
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
  const imgInputRef = useRef<HTMLInputElement | null>(null);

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
            {tab === 'element' ? '元素属性' : tab === 'scene' ? '导演聚光' : '画布设置'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {inspectorTab === 'meta' && (
          <>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-zinc-100">分镜演示模式</div>
                <div className="text-[10.5px] text-zinc-400 mt-0.5">关闭后专注纯画图，数据不会丢失</div>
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
                {scenesEnabled ? '已开启' : '已关闭'}
              </button>
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>主标题 Title</label>
              <input className={inputCls} value={doc.title} onChange={(e) => updateDocMeta({ title: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>副标题 Subtitle</label>
              <input className={inputCls} value={doc.subtitle ?? ''} onChange={(e) => updateDocMeta({ subtitle: e.target.value })} />
            </div>
            {scenesEnabled && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>自动播放间隔（毫秒）</label>
                <input type="number" min={1200} max={20000} step={200} className={inputCls} value={doc.autoPlayMs ?? 3600} onChange={(e) => updateDocMeta({ autoPlayMs: Math.max(1200, Number(e.target.value) || 3600) })} />
              </div>
            )}
            <button type="button" onClick={() => { navigator.clipboard?.writeText(JSON.stringify(doc, null, 2)); notify('已复制完整 FlowPic JSON'); }} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
              <Copy size={13} /> 复制 JSON 源码
            </button>
            <button type="button" onClick={() => loadPreset('personal')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
              重置当前画布为默认模板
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
                  <span className="text-[9.5px] text-zinc-500">主角</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-zinc-300 tabular-nums">{counts.context}</span>
                  <span className="text-[9.5px] text-zinc-500">常规</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-zinc-500 tabular-nums">{counts.dim}</span>
                  <span className="text-[9.5px] text-zinc-500">弱化</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11.5px] font-semibold text-red-300/80 tabular-nums">{counts.hidden}</span>
                  <span className="text-[9.5px] text-zinc-500">隐藏</span>
                </div>
              </div>

              {/* Director Spotlight Action Card */}
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-semibold text-zinc-100">聚光快捷导演</span>
                  <button
                    type="button"
                    onClick={toggleSpotlightBrush}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                      spotlightBrush
                        ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                        : 'border border-white/12 bg-white/5 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <Sparkles size={11} /> {spotlightBrush ? '笔刷进行中' : '开启画布笔刷'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={selectedNodeIds.length === 0 && !selectedNode}
                    onClick={() => spotlightSelectedNodes()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white text-[#09090b] py-1.5 text-[11px] font-semibold hover:bg-zinc-200 disabled:opacity-35 cursor-pointer"
                  >
                    <Sparkles size={11} /> 选中设为主角
                  </button>
                  <button
                    type="button"
                    disabled={!selectedNode}
                    onClick={() => selectedNode && spotlightWithNeighbors(selectedNode.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                  >
                    <GitFork size={11} /> 点亮上下游
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['dim', '背景弱化'],
                    ['context', '背景常规'],
                    ['hidden', '背景隐藏'],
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
                    title="按当前画布分组或层级自动生成 3~5 个渐进分镜"
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] py-1 text-[10.5px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Wand2 size={11} /> 智能生成分镜
                  </button>
                  <button
                    type="button"
                    onClick={resetAllNodesVisibleInScene}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] py-1 text-[10.5px] text-zinc-400 hover:text-zinc-200 hover:bg-white/8 cursor-pointer"
                  >
                    <Eye size={11} /> 全员常规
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

        {inspectorTab === 'element' && selectedNode && (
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

            <div className="flex flex-col gap-1">
              <label className={labelCls}>节点形态 Type</label>
              <select className={inputCls} value={selectedNode.type} onChange={(e) => updateNode(selectedNode.id, { type: e.target.value as NodeType })}>
                {NODE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>标题 Title</label>
              <input className={inputCls} value={selectedNode.title} onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })} />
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
              <div className="flex flex-col gap-1">
                <label className={labelCls}>右侧徽章 Badge</label>
                <input className={inputCls} value={selectedNode.badge ?? ''} placeholder="如 Linux / Storage" onChange={(e) => updateNode(selectedNode.id, { badge: e.target.value })} />
              </div>
            )}

            {selectedNode.type !== 'text' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>边框材质 Border Style</label>
                <div className="grid grid-cols-5 gap-1">
                  {BORDER_STYLES.map((bs) => {
                    const active = (selectedNode.borderStyle ?? (selectedNode.type === 'group' || selectedNode.type === 'note' ? 'dashed' : 'solid')) === bs.key;
                    return (
                      <button key={bs.key} type="button" onClick={() => updateNode(selectedNode.id, { borderStyle: bs.key })} className={`py-1 rounded-md border text-[11px] cursor-pointer ${active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                        {bs.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className={labelCls}>主题色 Accent</label>
              <div className="grid grid-cols-6 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => (
                  <button key={sw.key} type="button" title={sw.label} onClick={() => updateNode(selectedNode.id, { accent: sw.key })} className={`h-7 rounded-md border flex items-center justify-center cursor-pointer ${(selectedNode.accent ?? 'neutral') === sw.key ? 'border-white bg-white/12' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'}`}>
                    <span className={`w-3 h-3 rounded-full ${sw.dot}`} />
                  </button>
                ))}
              </div>
            </div>

            {(selectedNode.type === 'card' || selectedNode.type === 'database' || selectedNode.type === 'pill') && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>运行状态灯 Status</label>
                <div className="grid grid-cols-5 gap-1">
                  {NODE_STATUSES.map((st) => (
                    <button key={st.key} type="button" onClick={() => updateNode(selectedNode.id, { status: st.key })} className={`py-1 rounded-md border text-[11px] cursor-pointer ${(selectedNode.status ?? 'none') === st.key ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type === 'grid-group' && (
              <>
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>列数 Columns</label>
                  <input type="number" min={1} max={12} className={inputCls} value={selectedNode.cols ?? 3} onChange={(e) => updateNode(selectedNode.id, { cols: Math.max(1, Math.min(12, Number(e.target.value) || 3)) })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>子卡片（标题 | 副标题 | 图标名）</label>
                  <textarea rows={5} className={inputCls} value={(selectedNode.items ?? []).map((it) => `${it.title} | ${it.sub ?? ''} | ${it.icon ?? 'layers'}`).join('\n')} onChange={(e) => {
                    const items = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
                      const [t, s, ic] = l.split('|').map((x) => x.trim());
                      return { title: t || 'Item', sub: s || '', icon: ic || 'layers' };
                    });
                    updateNode(selectedNode.id, { items });
                  }} />
                </div>
              </>
            )}

            {selectedNode.type !== 'text' && selectedNode.type !== 'image' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>图标库 Icons ({AVAILABLE_ICONS.length})</label>
                <div className="grid grid-cols-6 gap-1 max-h-36 overflow-y-auto pr-0.5">
                  {AVAILABLE_ICONS.map((ic) => (
                    <button key={ic} type="button" title={ic} onClick={() => updateNode(selectedNode.id, { icon: ic })} className={`h-8 rounded-md border flex items-center justify-center cursor-pointer ${selectedNode.icon === ic ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/8 bg-[#0b0b0e] text-zinc-400 hover:bg-white/5'}`}>
                      <FlowIcon name={ic} size={15} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5">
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

            <button type="button" onClick={() => deleteNode(selectedNode.id)} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
              <Trash2 size={13} /> 删除该节点
            </button>
          </>
        )}

        {inspectorTab === 'element' && selectedEdge && (
          <>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>连线标签 Label</label>
              <input className={inputCls} value={selectedEdge.label ?? ''} placeholder="如 指令 Commands" onChange={(e) => updateEdge(selectedEdge.id, { label: e.target.value, labelX: undefined, labelY: undefined })} />
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>快捷连线预设</label>
              <div className="grid grid-cols-2 gap-1">
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'solid', dashed: false, markerStart: 'dot', markerEnd: 'dot', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">原版光点流</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'solid', dashed: false, markerStart: 'dot', markerEnd: 'arrow', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">单向箭头</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'bezier', strokeStyle: 'solid', dashed: false, markerStart: 'arrow', markerEnd: 'arrow', pulse: true })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">双向曲线</button>
                <button type="button" onClick={() => updateEdge(selectedEdge.id, { curve: 'orthogonal', strokeStyle: 'animated-dash', dashed: true, markerStart: 'none', markerEnd: 'arrow', pulse: false })} className="py-1 rounded-md border border-white/10 bg-white/5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">流动虚线依赖</button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>路径线型 Curve</label>
              <div className="grid grid-cols-4 gap-1">
                {([['orthogonal', '圆角'], ['step', '直角'], ['bezier', '曲线'], ['straight', '直线']] as [EdgeCurve, string][]).map(([c, label]) => (
                  <button key={c} type="button" onClick={() => updateEdge(selectedEdge.id, { curve: c })} className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${(selectedEdge.curve ?? 'orthogonal') === c ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>线条样式 Stroke</label>
              <div className="grid grid-cols-4 gap-1">
                {([['solid', '实线'], ['dashed', '虚线'], ['dotted', '点线'], ['animated-dash', '流动']] as [EdgeStrokeStyle, string][]).map(([st, label]) => {
                  const cur = selectedEdge.strokeStyle ?? (selectedEdge.dashed ? 'dashed' : 'solid');
                  return (
                    <button key={st} type="button" onClick={() => updateEdge(selectedEdge.id, { strokeStyle: st, dashed: st === 'dashed' })} className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${cur === st ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'}`}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className={labelCls}>起点标记</label>
                <select className={inputCls} value={selectedEdge.markerStart ?? 'dot'} onChange={(e) => updateEdge(selectedEdge.id, { markerStart: e.target.value as EdgeMarker })}>
                  <option value="dot">空心圆</option>
                  <option value="arrow">箭头</option>
                  <option value="diamond">菱形</option>
                  <option value="none">无</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>终点标记</label>
                <select className={inputCls} value={selectedEdge.markerEnd ?? 'dot'} onChange={(e) => updateEdge(selectedEdge.id, { markerEnd: e.target.value as EdgeMarker })}>
                  <option value="dot">空心圆</option>
                  <option value="arrow">箭头</option>
                  <option value="diamond">菱形</option>
                  <option value="none">无</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>连线与光点颜色</label>
              <div className="grid grid-cols-6 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => (
                  <button key={sw.key} type="button" title={sw.label} onClick={() => updateEdge(selectedEdge.id, { color: sw.key })} className={`h-7 rounded-md border flex items-center justify-center cursor-pointer ${(selectedEdge.color ?? 'neutral') === sw.key ? 'border-white bg-white/12' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'}`}>
                    <span className={`w-3 h-3 rounded-full ${sw.dot}`} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="flex flex-col gap-1">
                <label className={labelCls}>起点锚点</label>
                <select className={inputCls} value={selectedEdge.fromPort ?? 'bottom'} onChange={(e) => updateEdge(selectedEdge.id, { fromPort: e.target.value as PortSide })}>
                  {(['top', 'bottom', 'left', 'right'] as const).map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>终点锚点</label>
                <select className={inputCls} value={selectedEdge.toPort ?? 'top'} onChange={(e) => updateEdge(selectedEdge.id, { toPort: e.target.value as PortSide })}>
                  {(['top', 'bottom', 'left', 'right'] as const).map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className={labelCls}>线宽</label>
                <select className={inputCls} value={String(selectedEdge.strokeWidth ?? 1.3)} onChange={(e) => updateEdge(selectedEdge.id, { strokeWidth: Number(e.target.value) })}>
                  <option value="1.3">细</option>
                  <option value="2">中</option>
                  <option value="3">粗</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer pt-1">
              <input type="checkbox" checked={selectedEdge.pulse !== false} onChange={(e) => updateEdge(selectedEdge.id, { pulse: e.target.checked })} />
              沿路径流动光点脉冲
            </label>

            <button type="button" onClick={() => deleteEdge(selectedEdge.id)} className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">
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
