import React from 'react';
import { ArrowLeft, ArrowRight, Copy, Eye, Sparkles, Trash2 } from 'lucide-react';
import { useFlowStore } from '../store/useFlowStore';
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
} from '../schema/flowpic';
import { AVAILABLE_ICONS, FlowIcon } from './BrandIcons';

const ACCENT_SWATCHES: { key: NodeAccent; label: string; dot: string }[] = [
  { key: 'neutral', label: '默认白', dot: 'bg-zinc-200' },
  { key: 'sky', label: '天空蓝', dot: 'bg-sky-400' },
  { key: 'emerald', label: '翡翠绿', dot: 'bg-emerald-400' },
  { key: 'amber', label: '琥珀黄', dot: 'bg-amber-400' },
  { key: 'rose', label: '珊瑚红', dot: 'bg-rose-400' },
  { key: 'violet', label: '紫罗兰', dot: 'bg-violet-400' },
];

const BORDER_STYLES: { key: BorderStyle; label: string }[] = [
  { key: 'solid', label: '实线' },
  { key: 'dashed', label: '虚线' },
  { key: 'dotted', label: '点线' },
  { key: 'double', label: '双框' },
  { key: 'glow', label: '霓虹' },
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
  { key: 'decision', label: '判断菱形' },
  { key: 'database', label: '数据库圆柱' },
  { key: 'pill', label: '胶囊起止' },
  { key: 'note', label: '说明批注' },
  { key: 'group', label: '区域分组框' },
  { key: 'grid-group', label: '网格容器' },
];

export const Inspector: React.FC = () => {
  const {
    doc,
    sceneIdx,
    mode,
    selectedType,
    selectedId,
    inspectorTab,
    setInspectorTab,
    updateDocMeta,
    updateNode,
    deleteNode,
    updateEdge,
    deleteEdge,
    updateCurrentScene,
    setSceneNodeState,
    focusOnlyNodeInScene,
    resetAllNodesVisibleInScene,
    moveScene,
    duplicateScene,
    deleteScene,
    loadPreset,
    notify,
  } = useFlowStore();

  if (mode !== 'edit') return null;
  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const selectedNode = selectedType === 'node' ? doc.nodes.find((n) => n.id === selectedId) : undefined;
  const selectedEdge = selectedType === 'edge' ? doc.edges.find((e) => e.id === selectedId) : undefined;

  const inputCls =
    'w-full rounded-lg border border-white/10 bg-[#0b0b0e] px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-sky-400/70';
  const labelCls = 'text-[11px] font-medium text-zinc-400';

  return (
    <aside className="w-[306px] min-w-[306px] border-l border-white/10 bg-[#0e0e12]/96 flex flex-col z-30 overflow-hidden">
      <div className="flex border-b border-white/10 p-1.5 gap-1">
        {(['element', 'scene', 'meta'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setInspectorTab(tab)}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              inspectorTab === tab ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab === 'element' ? '元素属性' : tab === 'scene' ? '当前分镜' : '画布设置'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {inspectorTab === 'meta' && (
          <>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>主标题 Title</label>
              <input className={inputCls} value={doc.title} onChange={(e) => updateDocMeta({ title: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>副标题 Subtitle</label>
              <input className={inputCls} value={doc.subtitle ?? ''} onChange={(e) => updateDocMeta({ subtitle: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>自动播放间隔（毫秒）</label>
              <input
                type="number"
                min={1200}
                max={20000}
                step={200}
                className={inputCls}
                value={doc.autoPlayMs ?? 3600}
                onChange={(e) => updateDocMeta({ autoPlayMs: Math.max(1200, Number(e.target.value) || 3600) })}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(JSON.stringify(doc, null, 2));
                notify('已复制完整 FlowPic JSON');
              }}
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Copy size={13} /> 复制 JSON 源码
            </button>
            <button
              type="button"
              onClick={() => loadPreset('personal')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              重置当前画布为默认模板
            </button>
          </>
        )}

        {inspectorTab === 'scene' && scene && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-400">
                分镜顺序：{sceneIdx + 1} / {doc.scenes.length}
              </span>
              <div className="inline-flex gap-1">
                <button
                  type="button"
                  disabled={sceneIdx === 0}
                  onClick={() => moveScene(-1)}
                  title="向左移动分镜"
                  className="p-1 rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft size={12} />
                </button>
                <button
                  type="button"
                  disabled={sceneIdx >= doc.scenes.length - 1}
                  onClick={() => moveScene(1)}
                  title="向右移动分镜"
                  className="p-1 rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight size={12} />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>分镜标签名称</label>
              <input className={inputCls} value={scene.label} onChange={(e) => updateCurrentScene({ label: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>中文解说词</label>
              <textarea rows={3} className={inputCls} value={scene.captionZh ?? ''} onChange={(e) => updateCurrentScene({ captionZh: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>英文解说词（可选）</label>
              <textarea rows={2} className={inputCls} value={scene.captionEn ?? ''} onChange={(e) => updateCurrentScene({ captionEn: e.target.value })} />
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(scene.camera?.autoFit)}
                onChange={(e) =>
                  updateCurrentScene({
                    camera: { scale: scene.camera?.scale ?? 1, tx: scene.camera?.tx ?? 0, ty: scene.camera?.ty ?? 0, autoFit: e.target.checked },
                  })
                }
              />
              镜头自动聚焦高亮节点 (Auto-Fit)
            </label>

            {!scene.camera?.autoFit && (
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>缩放</label>
                  <input type="number" step={0.05} className={inputCls} value={scene.camera?.scale ?? 1} onChange={(e) => updateCurrentScene({ camera: { scale: Number(e.target.value) || 1, tx: scene.camera?.tx ?? 0, ty: scene.camera?.ty ?? 0 } })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>X 偏移</label>
                  <input type="number" step={10} className={inputCls} value={scene.camera?.tx ?? 0} onChange={(e) => updateCurrentScene({ camera: { scale: scene.camera?.scale ?? 1, tx: Number(e.target.value) || 0, ty: scene.camera?.ty ?? 0 } })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={labelCls}>Y 偏移</label>
                  <input type="number" step={10} className={inputCls} value={scene.camera?.ty ?? 0} onChange={(e) => updateCurrentScene({ camera: { scale: scene.camera?.scale ?? 1, tx: scene.camera?.tx ?? 0, ty: Number(e.target.value) || 0 } })} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={resetAllNodesVisibleInScene} className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer">
                <Eye size={12} /> 全员常规显示
              </button>
              <button type="button" disabled={!selectedNode} onClick={() => selectedNode && focusOnlyNodeInScene(selectedNode.id)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer">
                <Sparkles size={12} /> 仅高亮选中
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={labelCls}>各节点聚光状态</label>
              {doc.nodes.map((n) => {
                const cur: NodeVisibility = scene.states?.[n.id] ?? 'context';
                return (
                  <div key={n.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-[11px]">
                    <span className="truncate text-zinc-200">{n.title}</span>
                    <div className="inline-flex gap-0.5 rounded-md bg-[#09090b] p-0.5 border border-white/[0.06] shrink-0">
                      {(['focus', 'context', 'dim', 'hidden'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSceneNodeState(n.id, st)}
                          className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                            cur === st
                              ? st === 'focus' ? 'bg-white text-black font-semibold' : st === 'hidden' ? 'bg-red-500/25 text-red-300' : 'bg-zinc-700 text-white'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {st === 'focus' ? '高亮' : st === 'context' ? '常规' : st === 'dim' ? '暗' : '隐'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" onClick={duplicateScene} className="rounded-lg border border-white/10 bg-white/5 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">复制分镜</button>
              <button type="button" onClick={deleteScene} className="rounded-lg border border-red-400/25 bg-red-500/10 py-1.5 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer">删除分镜</button>
            </div>
          </>
        )}

        {inspectorTab === 'element' && selectedNode && (
          <>
            <div className="flex flex-col gap-1">
              <label className={labelCls}>节点形态 Type</label>
              <select
                className={inputCls}
                value={selectedNode.type}
                onChange={(e) => updateNode(selectedNode.id, { type: e.target.value as NodeType })}
              >
                {NODE_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelCls}>标题 Title（双击卡片可直接改字）</label>
              <input className={inputCls} value={selectedNode.title} onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })} />
            </div>

            {selectedNode.type !== 'group' && selectedNode.type !== 'grid-group' && selectedNode.type !== 'pill' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>{selectedNode.type === 'note' ? '批注正文 Content' : '副标题 Subtitle'}</label>
                {selectedNode.type === 'note' ? (
                  <textarea rows={3} className={inputCls} value={selectedNode.subtitle ?? ''} onChange={(e) => updateNode(selectedNode.id, { subtitle: e.target.value })} />
                ) : (
                  <input className={inputCls} value={selectedNode.subtitle ?? ''} onChange={(e) => updateNode(selectedNode.id, { subtitle: e.target.value })} />
                )}
              </div>
            )}

            {selectedNode.type === 'card' && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>右侧徽章 Badge</label>
                <input className={inputCls} value={selectedNode.badge ?? ''} placeholder="如 Linux / 云端 Cloud" onChange={(e) => updateNode(selectedNode.id, { badge: e.target.value })} />
              </div>
            )}

            {/* Border Style Picker */}
            <div className="flex flex-col gap-1">
              <label className={labelCls}>边框材质 Border Style</label>
              <div className="grid grid-cols-5 gap-1">
                {BORDER_STYLES.map((bs) => {
                  const active = (selectedNode.borderStyle ?? (selectedNode.type === 'group' ? 'dashed' : 'solid')) === bs.key;
                  return (
                    <button
                      key={bs.key}
                      type="button"
                      onClick={() => updateNode(selectedNode.id, { borderStyle: bs.key })}
                      className={`py-1 rounded-md border text-[11px] cursor-pointer ${
                        active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {bs.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accent Color Swatches */}
            <div className="flex flex-col gap-1">
              <label className={labelCls}>主题色 Accent</label>
              <div className="grid grid-cols-6 gap-1.5">
                {ACCENT_SWATCHES.map((sw) => {
                  const active = (selectedNode.accent ?? 'neutral') === sw.key;
                  return (
                    <button
                      key={sw.key}
                      type="button"
                      title={sw.label}
                      onClick={() => updateNode(selectedNode.id, { accent: sw.key })}
                      className={`h-7 rounded-md border flex items-center justify-center cursor-pointer ${
                        active ? 'border-white bg-white/12' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-full ${sw.dot}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status Indicator */}
            {(selectedNode.type === 'card' || selectedNode.type === 'database' || selectedNode.type === 'pill') && (
              <div className="flex flex-col gap-1">
                <label className={labelCls}>运行状态灯 Status</label>
                <div className="grid grid-cols-5 gap-1">
                  {NODE_STATUSES.map((st) => {
                    const active = (selectedNode.status ?? 'none') === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => updateNode(selectedNode.id, { status: st.key })}
                        className={`py-1 rounded-md border text-[11px] cursor-pointer ${
                          active ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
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
                  <label className={labelCls}>子卡片（每行：标题 | 副标题 | 图标名）</label>
                  <textarea
                    rows={5}
                    className={inputCls}
                    value={(selectedNode.items ?? []).map((it) => `${it.title} | ${it.sub ?? ''} | ${it.icon ?? 'layers'}`).join('\n')}
                    onChange={(e) => {
                      const items = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
                        const [t, s, ic] = l.split('|').map((x) => x.trim());
                        return { title: t || 'Item', sub: s || '', icon: ic || 'layers' };
                      });
                      updateNode(selectedNode.id, { items });
                    }}
                  />
                </div>
              </>
            )}

            <div className="flex flex-col gap-1">
              <label className={labelCls}>图标库 Icons ({AVAILABLE_ICONS.length})</label>
              <div className="grid grid-cols-6 gap-1 max-h-40 overflow-y-auto pr-0.5">
                {AVAILABLE_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    title={ic}
                    onClick={() => updateNode(selectedNode.id, { icon: ic })}
                    className={`h-8 rounded-md border flex items-center justify-center cursor-pointer ${
                      selectedNode.icon === ic
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/8 bg-[#0b0b0e] text-zinc-400 hover:bg-white/5'
                    }`}
                  >
                    <FlowIcon name={ic} size={15} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <div key={k} className="flex flex-col gap-1">
                  <label className={labelCls}>{k.toUpperCase()}</label>
                  <input type="number" className={inputCls} value={Math.round(selectedNode[k] ?? 0)} onChange={(e) => updateNode(selectedNode.id, { [k]: Number(e.target.value) || 0 })} />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => deleteNode(selectedNode.id)}
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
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
              <label className={labelCls}>路径线型 Curve</label>
              <div className="grid grid-cols-3 gap-1">
                {([['orthogonal', '正交折线'], ['bezier', '贝塞尔曲线'], ['straight', '直线']] as [EdgeCurve, string][]).map(([c, label]) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateEdge(selectedEdge.id, { curve: c })}
                    className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${
                      (selectedEdge.curve ?? 'orthogonal') === c ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'
                    }`}
                  >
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
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { strokeStyle: st, dashed: st === 'dashed' })}
                      className={`py-1.5 rounded-md border text-[11px] cursor-pointer ${
                        cur === st ? 'border-white bg-white/15 text-white font-medium' : 'border-white/10 bg-[#0b0b0e] text-zinc-400'
                      }`}
                    >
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
                {ACCENT_SWATCHES.map((sw) => {
                  const active = (selectedEdge.color ?? 'neutral') === sw.key;
                  return (
                    <button
                      key={sw.key}
                      type="button"
                      title={sw.label}
                      onClick={() => updateEdge(selectedEdge.id, { color: sw.key })}
                      className={`h-7 rounded-md border flex items-center justify-center cursor-pointer ${
                        active ? 'border-white bg-white/12' : 'border-white/10 bg-[#0b0b0e] hover:bg-white/5'
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-full ${sw.dot}`} />
                    </button>
                  );
                })}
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
                <select className={inputCls} value={String(selectedEdge.strokeWidth ?? 1.35)} onChange={(e) => updateEdge(selectedEdge.id, { strokeWidth: Number(e.target.value) })}>
                  <option value="1.35">细</option>
                  <option value="2">中</option>
                  <option value="3">粗</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer pt-1">
              <input type="checkbox" checked={selectedEdge.pulse !== false} onChange={(e) => updateEdge(selectedEdge.id, { pulse: e.target.checked })} />
              沿路径流动光点脉冲
            </label>

            <button
              type="button"
              onClick={() => deleteEdge(selectedEdge.id)}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-500/10 py-2 text-xs text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              <Trash2 size={13} /> 删除该连线
            </button>
          </>
        )}

        {inspectorTab === 'element' && !selectedNode && !selectedEdge && (
          <div className="text-xs text-zinc-400 leading-relaxed space-y-2">
            <div><strong className="text-zinc-100">左侧素材栏</strong>：一键添加卡片、菱形判断、数据库圆柱、胶囊起止、批注与分组。</div>
            <div><strong className="text-zinc-100">双击元素</strong>：直接在画布原地改字。</div>
            <div><strong className="text-zinc-100">悬停边缘圆点拖拽</strong>：直接拖出连线，选中后可切换折线/曲线/箭头/流动虚线。</div>
          </div>
        )}
      </div>
    </aside>
  );
};
