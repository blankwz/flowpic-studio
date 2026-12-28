import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Cpu, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { AI_SKILLS, buildSkillSystemPrompt, buildSkillUserPrompt } from '../data/aiSkills';
import { PRESET_CATALOG } from '../data/presets';
import { applySmartLayout } from '../engine/layout';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { parseFlowPicJSON } from '../schema/flowpic';
import { loadAIConfig, saveAIConfig, useFlowStore, type AIConfig } from '../store/useFlowStore';

interface AIStudioModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = 'generate' | 'prompt' | 'mermaid' | 'json' | 'presets';

interface MagpieModelItem {
  id: string;
  label: string;
  group: string;
}

const SAMPLE_MERMAID = `graph TD
  Start([用户下单]) --> GW[API 网关]
  GW --> Auth{风控校验?}
  Auth -->|通过| Order[订单服务]
  Auth -.->|拦截| Reject([拒绝请求])
  Order ==> DB[(PostgreSQL)]
  Order --> MQ[Kafka 事件总线]`;

function classifyMagpieModel(id: string, displayName?: string, ownedBy?: string): MagpieModelItem {
  const label = displayName && displayName !== id ? `${displayName} (${id})` : id;
  if (id.startsWith('auto/')) return { id, label, group: '智能路由组 (auto/*)' };
  if (id.startsWith('omlx/')) return { id, label, group: '本地模型 (oMLX)' };
  if (id.startsWith('our-free-model/')) return { id, label, group: '免费模型池' };
  if (ownedBy) return { id, label, group: `直连通道 (${ownedBy})` };
  return { id, label, group: '其他模型' };
}

export const AIStudioModal: React.FC<AIStudioModalProps> = ({ open, onClose }) => {
  const { doc, setDoc, createProject, notify } = useFlowStore();
  const [tab, setTab] = useState<ModalTab>('generate');
  const [topic, setTopic] = useState('个人多端 AI 智能体工作流');
  const [extraNotes, setExtraNotes] = useState('');
  const [mermaidText, setMermaidText] = useState(SAMPLE_MERMAID);
  const [mermaidTitle, setMermaidTitle] = useState('订单风控与交易流程');
  const [jsonText, setJsonText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [aiCfg, setAiCfg] = useState<AIConfig>(loadAIConfig);
  const [generating, setGenerating] = useState(false);
  const [genSeconds, setGenSeconds] = useState(0);

  useEffect(() => {
    if (!generating) {
      setGenSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setGenSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [generating]);

  // Local Magpie live model discovery
  const [magpieModels, setMagpieModels] = useState<MagpieModelItem[]>([]);
  const [magpieStatus, setMagpieStatus] = useState<'idle' | 'loading' | 'online' | 'offline'>('idle');
  const [modelFilter, setModelFilter] = useState('');

  const activeSkill = useMemo(
    () => AI_SKILLS.find((s) => s.id === aiCfg.skillId) ?? AI_SKILLS[0],
    [aiCfg.skillId]
  );

  const updateCfg = useCallback((patch: Partial<AIConfig>) => {
    setAiCfg((prev) => {
      const next = { ...prev, ...patch };
      saveAIConfig(next);
      return next;
    });
  }, []);

  const fetchMagpieModels = useCallback(async (targetUrl: string) => {
    setMagpieStatus('loading');
    const cleanTarget = targetUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
    const endpoints: { url: string; headers?: Record<string, string> }[] = [
      { url: '/__magpie/v1/models', headers: { 'X-Magpie-Target': cleanTarget } },
      { url: `${cleanTarget}/v1/models` },
    ];
    for (const ep of endpoints) {
      try {
        const res = await fetch(ep.url, { headers: ep.headers });
        if (!res.ok) continue;
        const json = await res.json();
        const rawList = Array.isArray(json?.data) ? json.data : [];
        if (rawList.length > 0) {
          const parsed: MagpieModelItem[] = rawList.map((m: { id: string; display_name?: string; name?: string; owned_by?: string }) =>
            classifyMagpieModel(m.id, m.display_name || m.name, m.owned_by)
          );
          setMagpieModels(parsed);
          setMagpieStatus('online');
          setAiCfg((prev) => {
            if (!parsed.some((p) => p.id === prev.model)) {
              const preferred = parsed.find((p) => p.id.startsWith('auto/')) ?? parsed[0];
              const next = { ...prev, model: preferred.id };
              saveAIConfig(next);
              return next;
            }
            return prev;
          });
          return;
        }
      } catch {
        // try next endpoint
      }
    }
    setMagpieStatus('offline');
  }, []);

  useEffect(() => {
    if (open) {
      setJsonText(JSON.stringify(doc, null, 2));
      setError(null);
    }
  }, [open, doc]);

  useEffect(() => {
    if (open && aiCfg.provider === 'magpie') {
      void fetchMagpieModels(aiCfg.magpieUrl);
    }
    // Intentionally only auto-probe on modal open or provider switch, not per keystroke in magpieUrl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, aiCfg.provider, fetchMagpieModels]);

  const groupedModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    const filtered = q
      ? magpieModels.filter((m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q))
      : magpieModels;
    const map = new Map<string, MagpieModelItem[]>();
    filtered.forEach((m) => {
      const list = map.get(m.group) ?? [];
      list.push(m);
      map.set(m.group, list);
    });
    return Array.from(map.entries());
  }, [magpieModels, modelFilter]);

  if (!open) return null;

  const fullPrompt = buildSkillUserPrompt(topic, activeSkill, extraNotes);

  const handleDirectGenerate = async () => {
    const isMagpie = aiCfg.provider === 'magpie';
    if (!isMagpie && !aiCfg.apiKey.trim()) {
      setError('请先填写 API Key，或切换为「本地 Magpie（免 Key）」/「复制 Skill 提示词」。');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const cleanMagpie = aiCfg.magpieUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
      const payload: Record<string, unknown> = {
        model: aiCfg.model.trim() || (isMagpie ? 'auto/gemini-4-neon' : 'gpt-4o-mini'),
        temperature: 0.25,
        messages: [
          { role: 'system', content: buildSkillSystemPrompt(activeSkill) },
          { role: 'user', content: fullPrompt },
        ],
      };
      // Prevent reasoning models on local Magpie (e.g. glm-5.4) from over-thinking for 3+ minutes on JSON compilation
      if (isMagpie) {
        payload.reasoning_effort = 'low';
      }
      const bodyStr = JSON.stringify(payload);

      let res: Response | null = null;
      if (isMagpie) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Magpie-Target': cleanMagpie,
        };
        if (aiCfg.apiKey.trim()) headers.Authorization = `Bearer ${aiCfg.apiKey.trim()}`;
        try {
          res = await fetch('/__magpie/v1/chat/completions', { method: 'POST', headers, body: bodyStr });
          if (res.status === 404) res = null;
        } catch {
          res = null;
        }
        if (!res) {
          const directHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
          if (aiCfg.apiKey.trim()) directHeaders.Authorization = `Bearer ${aiCfg.apiKey.trim()}`;
          res = await fetch(`${cleanMagpie}/v1/chat/completions`, { method: 'POST', headers: directHeaders, body: bodyStr });
        }
      } else {
        const endpoint = `${aiCfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiCfg.apiKey.trim()}` },
          body: bodyStr,
        });
      }

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 220)}`);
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
      const finalDoc = activeSkill.layoutHint === 'lr' ? applySmartLayout(parsed.data, 'lr') : parsed.data;
      createProject('blank', finalDoc);
      onClose();
      notify(`已通过「${activeSkill.name}」生成画布并完成排版`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败，请检查本地 Magpie 是否已启动或 Base URL 配置');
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
    navigator.clipboard?.writeText(fullPrompt);
    setCopied(true);
    notify(`已复制「${activeSkill.name}」完整 Skill 提示词`);
    setTimeout(() => setCopied(false), 1800);
  };

  const inputCls =
    'w-full rounded-lg border border-white/10 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400/70';

  const renderSkillSelector = () => (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-zinc-300">选择内置绘图 Skill（决定拓扑规则与分镜节奏）</label>
        <span className="text-[10.5px] text-zinc-500">当前：{activeSkill.name}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {AI_SKILLS.map((sk) => {
          const active = sk.id === activeSkill.id;
          return (
            <button
              key={sk.id}
              type="button"
              onClick={() => {
                updateCfg({ skillId: sk.id });
                if (!topic.trim() || AI_SKILLS.some((x) => x.sampleTopic === topic)) {
                  setTopic(sk.sampleTopic);
                }
              }}
              className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer flex flex-col gap-1 ${
                active
                  ? 'border-white/65 bg-white/[0.08] text-white'
                  : 'border-white/10 bg-[#0b0b0e] text-zinc-300 hover:border-white/25 hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold truncate">{sk.name}</span>
                <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-mono shrink-0 ${active ? 'bg-white text-[#09090b]' : 'bg-white/8 text-zinc-400'}`}>
                  {sk.tag}
                </span>
              </div>
              <div className="text-[10.5px] text-zinc-400 leading-snug line-clamp-2">{sk.summary}</div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl max-h-[88vh] rounded-2xl border border-white/15 bg-[#121216] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles size={15} />
            <span>AI 建图 · 本地 Magpie · 内置 Skills · Mermaid · 模板库</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-1 px-5 pt-2.5 border-b border-white/10 overflow-x-auto no-scrollbar">
          {([
            ['generate', 'AI 直出 (Magpie / API)'],
            ['prompt', '内置 Skill 提示词'],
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
              {/* Provider Switch: Local Magpie vs Custom OpenAI API */}
              <div className="rounded-xl border border-white/10 bg-[#0b0b0e] p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
                    <button
                      type="button"
                      onClick={() => updateCfg({ provider: 'magpie' })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        aiCfg.provider === 'magpie' ? 'bg-white text-[#09090b]' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Cpu size={12} /> 本地 Magpie 网关
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCfg({ provider: 'custom' })}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        aiCfg.provider === 'custom' ? 'bg-white text-[#09090b]' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      自定义 API (BYOK)
                    </button>
                  </div>

                  {aiCfg.provider === 'magpie' && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            magpieStatus === 'online'
                              ? 'bg-emerald-400'
                              : magpieStatus === 'loading'
                                ? 'bg-amber-400 animate-pulse'
                                : 'bg-zinc-600'
                          }`}
                        />
                        {magpieStatus === 'online'
                          ? `Magpie 已连接 · ${magpieModels.length} 个模型`
                          : magpieStatus === 'loading'
                            ? '正在检测本地 Magpie...'
                            : '未检测到本地 Magpie'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void fetchMagpieModels(aiCfg.magpieUrl)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <RefreshCw size={11} className={magpieStatus === 'loading' ? 'animate-spin' : ''} /> 刷新
                      </button>
                    </div>
                  )}
                </div>

                {aiCfg.provider === 'magpie' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4 flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">Magpie 本地地址</label>
                      <input
                        className={inputCls}
                        value={aiCfg.magpieUrl}
                        onChange={(e) => updateCfg({ magpieUrl: e.target.value })}
                        onBlur={() => void fetchMagpieModels(aiCfg.magpieUrl)}
                        placeholder="http://127.0.0.1:3425"
                      />
                    </div>
                    <div className="sm:col-span-3 flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">筛选模型</label>
                      <input
                        className={inputCls}
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder="如 gemini / glm / qwen"
                      />
                    </div>
                    <div className="sm:col-span-5 flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">选择 Magpie 模型</label>
                      {magpieModels.length > 0 ? (
                        <select
                          className={inputCls}
                          value={aiCfg.model}
                          onChange={(e) => updateCfg({ model: e.target.value })}
                        >
                          {groupedModels.map(([groupName, items]) => (
                            <optgroup key={groupName} label={groupName}>
                              {items.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      ) : (
                        <input
                          className={inputCls}
                          value={aiCfg.model}
                          onChange={(e) => updateCfg({ model: e.target.value })}
                          placeholder="auto/gemini-4-neon"
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">API Base URL (OpenAI 兼容)</label>
                      <input className={inputCls} value={aiCfg.baseUrl} onChange={(e) => updateCfg({ baseUrl: e.target.value })} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">Model 模型名</label>
                      <input className={inputCls} value={aiCfg.model} onChange={(e) => updateCfg({ model: e.target.value })} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10.5px] text-zinc-400">API Key（仅存本机）</label>
                      <input type="password" className={inputCls} value={aiCfg.apiKey} onChange={(e) => updateCfg({ apiKey: e.target.value })} placeholder="sk-..." />
                    </div>
                  </div>
                )}
              </div>

              {renderSkillSelector()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-xs text-zinc-400">画布主题（描述核心系统、业务流程或组件）</label>
                  <textarea rows={2} className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-400">补充约束（可选）</label>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={extraNotes}
                    onChange={(e) => setExtraNotes(e.target.value)}
                    placeholder="如：突出双活容灾、包含 Redis 缓存击穿降级"
                  />
                </div>
              </div>

              {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-zinc-500">自动注入 Skill 强约束与图标白名单，生成后经 Zod 校验并自动层次排版。</span>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleDirectGenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-4 py-2 text-xs font-semibold hover:bg-zinc-200 disabled:opacity-60 cursor-pointer shrink-0"
                >
                  {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  <span>{generating ? `生成中 ${genSeconds}s...` : '立即生成画布'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'prompt' && (
            <>
              {renderSkillSelector()}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-400">主题</label>
                <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </div>
              <textarea readOnly rows={11} className={`${inputCls} font-mono text-[11px] leading-relaxed`} value={fullPrompt} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={handleCopyPrompt} className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-3.5 py-2 text-xs font-semibold hover:bg-zinc-200 cursor-pointer">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? '已复制' : '一键复制完整 Skill 提示词'}</span>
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
