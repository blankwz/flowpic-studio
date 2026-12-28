import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Sparkles, X } from 'lucide-react';
import { PRESET_CATALOG } from '../data/presets';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { buildAIPrompt, parseFlowPicJSON } from '../schema/flowpic';
import { loadAIConfig, saveAIConfig, useFlowStore, type AIConfig } from '../store/useFlowStore';

interface AIStudioModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = 'generate' | 'prompt' | 'mermaid' | 'json' | 'presets';

const SAMPLE_MERMAID = `graph TD
  Start([用户下单]) --> GW[API 网关]
  GW --> Auth{风控校验?}
  Auth -->|通过| Order[订单服务]
  Auth -.->|拦截| Reject([拒绝请求])
  Order ==> DB[(PostgreSQL)]
  Order --> MQ[Kafka 事件总线]`;

export const AIStudioModal: React.FC<AIStudioModalProps> = ({ open, onClose }) => {
  const { doc, setDoc, createProject, notify } = useFlowStore();
  const [tab, setTab] = useState<ModalTab>('generate');
  const [topic, setTopic] = useState('个人多端 AI 智能体工作流');
  const [mermaidText, setMermaidText] = useState(SAMPLE_MERMAID);
  const [mermaidTitle, setMermaidTitle] = useState('订单风控与交易流程');
  const [jsonText, setJsonText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [aiCfg, setAiCfg] = useState<AIConfig>(loadAIConfig);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (open) {
      setJsonText(JSON.stringify(doc, null, 2));
      setError(null);
    }
  }, [open, doc]);

  if (!open) return null;

  const updateCfg = (patch: Partial<AIConfig>) => {
    const next = { ...aiCfg, ...patch };
    setAiCfg(next);
    saveAIConfig(next);
  };

  const handleDirectGenerate = async () => {
    if (!aiCfg.apiKey.trim()) {
      setError('请先填写 API Key，或切换到「复制 AI 提示词」免 Key 使用任意网页 AI。');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const endpoint = `${aiCfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiCfg.apiKey.trim()}` },
        body: JSON.stringify({
          model: aiCfg.model.trim() || 'gpt-4o-mini',
          temperature: 0.3,
          messages: [
            { role: 'system', content: 'You are a senior systems architect. Output ONLY valid FlowPic v1.0 JSON.' },
            { role: 'user', content: buildAIPrompt(topic) },
          ],
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = await res.json();
      const content: string = data?.choices?.[0]?.message?.content ?? '';
      const parsed = parseFlowPicJSON(content);
      if (!parsed.ok) {
        setJsonText(content);
        setTab('json');
        setError(parsed.error);
        return;
      }
      createProject('blank', parsed.data);
      onClose();
      notify('AI 已新建画布并完成自动排版');
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败，请检查 Base URL 与跨域配置');
    } finally {
      setGenerating(false);
    }
  };

  const handleImportMermaid = () => {
    const res = parseMermaidToFlowPic(mermaidText, mermaidTitle.trim() || 'Mermaid Diagram');
    if (!res.ok) {
      setError(res.error);
      return;
    }
    createProject('blank', res.doc);
    onClose();
    notify('已从 Mermaid 自动转换为多镜动画架构图');
  };

  const handleApplyJson = (asNewProject: boolean) => {
    const parsed = parseFlowPicJSON(jsonText);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (asNewProject) createProject('blank', parsed.data);
    else {
      setDoc(parsed.data, true);
      notify('已通过 Zod 校验并更新当前画布');
    }
    onClose();
  };

  const handleCopyPrompt = () => {
    navigator.clipboard?.writeText(buildAIPrompt(topic));
    setCopied(true);
    notify('已复制 AI 绘图提示词');
    setTimeout(() => setCopied(false), 1800);
  };

  const inputCls =
    'w-full rounded-lg border border-white/10 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400/70';

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl max-h-[88vh] rounded-2xl border border-white/15 bg-[#121216] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles size={15} />
            <span>AI 出图 · Mermaid 转换 · JSON · 模板库</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-1 px-5 pt-2.5 border-b border-white/10 overflow-x-auto no-scrollbar">
          {([
            ['generate', 'AI 直出 (BYOK)'],
            ['prompt', '复制 AI 提示词'],
            ['mermaid', '导入 Mermaid'],
            ['json', 'JSON 源码'],
            ['presets', `${PRESET_CATALOG.length} 大模板库`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setTab(key); setError(null); }}
              className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px whitespace-nowrap transition-colors cursor-pointer ${
                tab === key ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-3.5">
          {tab === 'generate' && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-zinc-400">描述你想画的架构或流程（将自动新建独立画布）</label>
                <textarea rows={3} className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-zinc-400">API Base URL (OpenAI 兼容)</label>
                  <input className={inputCls} value={aiCfg.baseUrl} onChange={(e) => updateCfg({ baseUrl: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-zinc-400">Model 模型名</label>
                  <input className={inputCls} value={aiCfg.model} onChange={(e) => updateCfg({ model: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-zinc-400">API Key（仅存本机浏览器）</label>
                  <input type="password" className={inputCls} value={aiCfg.apiKey} onChange={(e) => updateCfg({ apiKey: e.target.value })} placeholder="sk-..." />
                </div>
              </div>
              {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-zinc-500">生成结果经 Zod 校验，自动调用 Dagre 层次排版。</span>
                <button type="button" disabled={generating} onClick={handleDirectGenerate} className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-4 py-2 text-xs font-semibold hover:bg-zinc-200 disabled:opacity-60 cursor-pointer">
                  {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  <span>{generating ? '生成中...' : '生成并新建画布'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'prompt' && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-zinc-400">想让 AI 画什么主题？</label>
                <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </div>
              <textarea readOnly rows={11} className={`${inputCls} font-mono text-[11.5px] leading-relaxed`} value={buildAIPrompt(topic)} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={handleCopyPrompt} className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-3.5 py-2 text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? '已复制' : '一键复制提示词'}</span>
                </button>
                <button type="button" onClick={() => setTab('json')} className="rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                  去粘贴 JSON
                </button>
              </div>
            </>
          )}

          {tab === 'mermaid' && (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-400">画布标题</label>
                <input className={inputCls} value={mermaidTitle} onChange={(e) => setMermaidTitle(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-400">
                  {'粘贴标准 Mermaid 流程图（自动识别 [卡片]、{判断菱形}、[(数据库)]、([胶囊])、-->、-.->、==>）'}
                </label>
                <textarea rows={10} className={`${inputCls} font-mono text-[12px] leading-relaxed`} value={mermaidText} onChange={(e) => setMermaidText(e.target.value)} />
              </div>
              {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
              <div className="flex justify-end">
                <button type="button" onClick={handleImportMermaid} className="rounded-lg bg-white text-[#09090b] px-4 py-2 text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
                  转换为 FlowPic 并自动排版
                </button>
              </div>
            </>
          )}

          {tab === 'json' && (
            <>
              <textarea rows={14} className={`${inputCls} font-mono text-[11.5px] leading-relaxed`} value={jsonText} onChange={(e) => setJsonText(e.target.value)} />
              {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
              <div className="flex justify-between gap-2 flex-wrap">
                <button type="button" onClick={() => { navigator.clipboard?.writeText(jsonText); notify('已复制 JSON'); }} className="rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                  复制 JSON
                </button>
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleApplyJson(true)} className="rounded-lg border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs text-white hover:bg-white/15 cursor-pointer">
                    另存为新画布
                  </button>
                  <button type="button" onClick={() => handleApplyJson(false)} className="rounded-lg bg-white text-[#09090b] px-4 py-1.5 text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
                    覆盖当前画布
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'presets' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PRESET_CATALOG.map((p) => (
                <button key={p.key} type="button" onClick={() => { createProject(p.key); onClose(); }} className="text-left rounded-xl border border-white/10 bg-[#18181d] p-4 hover:border-white/45 hover:bg-[#1f1f26] transition-all flex flex-col gap-1.5 cursor-pointer">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[13px] font-semibold text-white truncate">{p.title}</span>
                    <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-zinc-300 shrink-0">{p.category}</span>
                  </div>
                  <div className="text-[11.5px] text-zinc-400 leading-relaxed flex-1">{p.desc}</div>
                  <div className="text-[10.5px] text-zinc-500 pt-1">{p.meta} · 点击新建独立画布</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
