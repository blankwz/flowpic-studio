import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Copy,
  Cpu,
  History,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { AI_SKILLS, buildRefineUserPrompt, buildSkillSystemPrompt, buildSkillUserPrompt } from '../data/aiSkills';
import { PRESET_CATALOG } from '../data/presets';
import { appendAILog, clearAILogs, deleteAILog, loadAILogs, type AIGenLogEntry } from '../engine/aiLogs';
import { applySmartLayout } from '../engine/layout';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { parseFlowPicJSON } from '../schema/flowpic';
import { loadAIConfig, saveAIConfig, useFlowStore, type AIConfig } from '../store/useFlowStore';

interface AIStudioModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = 'generate' | 'logs' | 'prompt' | 'mermaid' | 'json' | 'presets';
type InferStage = 'connect' | 'reasoning' | 'compiling' | 'layout';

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

function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Chunk-boundary-safe extractor for inline <think>...</think> blocks inside streamed content.
 */
function splitThinkFromContent(raw: string): { inlineReasoning: string; visibleContent: string; inThink: boolean } {
  let inlineReasoning = '';
  let visibleContent = '';
  let cursor = 0;
  let inThink = false;
  const lower = raw.toLowerCase();

  while (cursor < raw.length) {
    if (!inThink) {
      const openIdx = lower.indexOf('<think>', cursor);
      if (openIdx === -1) {
        visibleContent += raw.slice(cursor);
        break;
      }
      visibleContent += raw.slice(cursor, openIdx);
      cursor = openIdx + 7;
      inThink = true;
    } else {
      const closeIdx = lower.indexOf('</think>', cursor);
      if (closeIdx === -1) {
        inlineReasoning += raw.slice(cursor);
        break;
      }
      inlineReasoning += raw.slice(cursor, closeIdx);
      cursor = closeIdx + 8;
      inThink = false;
    }
  }
  return { inlineReasoning, visibleContent, inThink };
}

export const AIStudioModal: React.FC<AIStudioModalProps> = ({ open, onClose }) => {
  const { doc, setDoc, createProject, notify } = useFlowStore();
  const [tab, setTab] = useState<ModalTab>('generate');
  const [genMode, setGenMode] = useState<'create' | 'refine'>('create');
  const [topic, setTopic] = useState('OpenClaw 开源 AI Agent 平台架构图');
  const [extraNotes, setExtraNotes] = useState('');
  const [mermaidText, setMermaidText] = useState(SAMPLE_MERMAID);
  const [mermaidTitle, setMermaidTitle] = useState('订单风控与交易流程');
  const [jsonText, setJsonText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [aiCfg, setAiCfg] = useState<AIConfig>(loadAIConfig);
  const [generating, setGenerating] = useState(false);
  const [genSeconds, setGenSeconds] = useState(0);
  const [inferStage, setInferStage] = useState<InferStage>('connect');
  const [liveReasoning, setLiveReasoning] = useState('');
  const [liveContent, setLiveContent] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const reasoningBoxRef = useRef<HTMLPreElement | null>(null);
  const contentBoxRef = useRef<HTMLPreElement | null>(null);

  // Persistent AI Conversation / Generation Logs
  const [logs, setLogs] = useState<AIGenLogEntry[]>(loadAILogs);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!generating) {
      setGenSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setGenSeconds((s) => s + 1), 1000);
    // Block global Escape handler in App.tsx from closing the modal while SSE streaming is active
    const onKeyCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKeyCapture, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyCapture, true);
    };
  }, [generating]);

  useEffect(() => {
    if (reasoningBoxRef.current) {
      reasoningBoxRef.current.scrollTop = reasoningBoxRef.current.scrollHeight;
    }
  }, [liveReasoning]);

  useEffect(() => {
    if (contentBoxRef.current) {
      contentBoxRef.current.scrollTop = contentBoxRef.current.scrollHeight;
    }
  }, [liveContent]);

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
      setLogs(loadAILogs());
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

  const liveStats = useMemo(() => {
    const nodeMatches = liveContent.match(/"type"\s*:\s*"(?:card|decision|database|pill|note|text|subcanvas|group|grid-group)"/g);
    const subMatches = liveContent.match(/"subDoc"\s*:/g);
    const sceneMatches = liveContent.match(/"captionZh"\s*:/g);
    return {
      nodes: nodeMatches ? nodeMatches.length : 0,
      subcanvases: subMatches ? subMatches.length : 0,
      scenes: sceneMatches ? sceneMatches.length : 0,
      chars: liveReasoning.length + liveContent.length,
    };
  }, [liveContent, liveReasoning]);

  if (!open) return null;

  const systemPrompt = buildSkillSystemPrompt(activeSkill);
  const fullPrompt =
    genMode === 'refine'
      ? buildRefineUserPrompt(
          extraNotes.trim() ? `${topic}\n补充要求：${extraNotes.trim()}` : topic,
          doc,
          activeSkill
        )
      : buildSkillUserPrompt(topic, activeSkill, extraNotes);

  const handleAbortGenerate = () => {
    abortRef.current?.abort();
  };

  const handleDirectGenerate = async () => {
    const isMagpie = aiCfg.provider === 'magpie';
    if (!isMagpie && !aiCfg.apiKey.trim()) {
      setError('请先填写 API Key，或切换为「本地 Magpie（免 Key）」/「内置 Skill 提示词」。');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setError(null);
    setInferStage('connect');
    setLiveReasoning('');
    setLiveContent('');

    const startedAt = Date.now();
    const modelUsed = aiCfg.model.trim() || (isMagpie ? 'auto/gemini-4-neon' : 'gpt-4o-mini');
    let deltaReasoning = '';
    let rawContentStream = '';
    let accReasoning = '';
    let accContent = '';

    try {
      const cleanMagpie = aiCfg.magpieUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
      const payload: Record<string, unknown> = {
        model: modelUsed,
        temperature: 0.25,
        stream: true,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: fullPrompt },
        ],
      };
      if (isMagpie) {
        payload.reasoning_effort = 'low';
      }
      const bodyStr = JSON.stringify(payload);

      let res: Response | null = null;
      if (isMagpie) {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          'X-Magpie-Target': cleanMagpie,
        };
        if (aiCfg.apiKey.trim()) headers.Authorization = `Bearer ${aiCfg.apiKey.trim()}`;
        try {
          res = await fetch('/__magpie/v1/chat/completions', {
            method: 'POST',
            headers,
            body: bodyStr,
            signal: controller.signal,
          });
          if (res.status === 404) res = null;
        } catch (err) {
          if (controller.signal.aborted) throw err;
          res = null;
        }
        if (!res) {
          const directHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          };
          if (aiCfg.apiKey.trim()) directHeaders.Authorization = `Bearer ${aiCfg.apiKey.trim()}`;
          res = await fetch(`${cleanMagpie}/v1/chat/completions`, {
            method: 'POST',
            headers: directHeaders,
            body: bodyStr,
            signal: controller.signal,
          });
        }
      } else {
        const endpoint = `${aiCfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
        res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            Authorization: `Bearer ${aiCfg.apiKey.trim()}`,
          },
          body: bodyStr,
          signal: controller.signal,
        });
      }

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 220)}`);
      }

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        const processSseLine = (rawLine: string) => {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) return;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') return;
          try {
            const chunk = JSON.parse(payloadStr);
            const delta = chunk?.choices?.[0]?.delta;
            if (!delta) return;
            const rChunk: string = delta.reasoning_content ?? delta.reasoning ?? '';
            if (rChunk) {
              deltaReasoning += rChunk;
              accReasoning = deltaReasoning + splitThinkFromContent(rawContentStream).inlineReasoning;
              setInferStage('reasoning');
              setLiveReasoning(accReasoning);
            }
            const cChunk: string = delta.content ?? '';
            if (cChunk) {
              rawContentStream += cChunk;
              const split = splitThinkFromContent(rawContentStream);
              accReasoning = deltaReasoning + split.inlineReasoning;
              accContent = split.visibleContent;
              if (accReasoning) setLiveReasoning(accReasoning);
              if (split.inThink && !accContent.trim()) {
                setInferStage('reasoning');
              } else if (accContent) {
                setInferStage('compiling');
                setLiveContent(accContent);
              }
            }
          } catch {
            // ignore malformed keepalive chunk
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer.trim()) {
              buffer.split(/\r?\n/).forEach(processSseLine);
            }
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          lines.forEach(processSseLine);
        }
      } else {
        const data = await res.json();
        const msg = data?.choices?.[0]?.message;
        deltaReasoning = msg?.reasoning_content ?? msg?.reasoning ?? '';
        rawContentStream = msg?.content ?? '';
        const split = splitThinkFromContent(rawContentStream);
        accReasoning = deltaReasoning + split.inlineReasoning;
        accContent = split.visibleContent;
        if (accReasoning) setLiveReasoning(accReasoning);
        setLiveContent(accContent);
      }

      setInferStage('layout');
      const parsed = parseFlowPicJSON(accContent);
      const durationMs = Date.now() - startedAt;

      if (!parsed.ok) {
        const updatedLogs = appendAILog({
          id: `log_${Date.now()}`,
          timestamp: Date.now(),
          topic,
          extraNotes,
          skillId: activeSkill.id,
          skillName: activeSkill.name,
          provider: aiCfg.provider,
          model: modelUsed,
          status: 'error',
          durationMs,
          charCount: accReasoning.length + accContent.length,
          nodeCount: 0,
          subcanvasCount: 0,
          systemPrompt,
          userPrompt: fullPrompt,
          reasoningText: accReasoning,
          rawOutput: accContent,
          errorMessage: parsed.error,
        });
        setLogs(updatedLogs);
        setJsonText(accContent);
        setTab('json');
        setError(parsed.error);
        return;
      }

      const finalDoc =
        genMode === 'create' && activeSkill.layoutHint === 'lr' ? applySmartLayout(parsed.data, 'lr') : parsed.data;
      const subCount = finalDoc.nodes.filter((n) => n.type === 'subcanvas' || Boolean(n.subDoc)).length;
      const updatedLogs = appendAILog({
        id: `log_${Date.now()}`,
        timestamp: Date.now(),
        topic: genMode === 'refine' ? `[修改画布] ${topic}` : topic,
        extraNotes,
        skillId: activeSkill.id,
        skillName: activeSkill.name,
        provider: aiCfg.provider,
        model: modelUsed,
        status: 'ok',
        durationMs,
        charCount: accReasoning.length + accContent.length,
        nodeCount: finalDoc.nodes.length,
        subcanvasCount: subCount,
        systemPrompt,
        userPrompt: fullPrompt,
        reasoningText: accReasoning,
        rawOutput: accContent,
      });
      setLogs(updatedLogs);
      if (genMode === 'refine') {
        setDoc(finalDoc, false);
        onClose();
        notify(`已基于当前画布完成 AI 修改（${(durationMs / 1000).toFixed(1)}s，支持 Ctrl+Z 撤销）`);
      } else {
        createProject('blank', finalDoc);
        onClose();
        notify(`已通过「${activeSkill.name}」生成画布（${(durationMs / 1000).toFixed(1)}s，已记入对话日志）`);
      }
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const isAborted = controller.signal.aborted;
      const errMsg = isAborted
        ? '已手动取消推理生成'
        : err instanceof Error
          ? err.message
          : '请求失败，请检查本地 Magpie 是否已启动或 Base URL 配置';
      const updatedLogs = appendAILog({
        id: `log_${Date.now()}`,
        timestamp: Date.now(),
        topic,
        extraNotes,
        skillId: activeSkill.id,
        skillName: activeSkill.name,
        provider: aiCfg.provider,
        model: modelUsed,
        status: isAborted ? 'aborted' : 'error',
        durationMs,
        charCount: accReasoning.length + accContent.length,
        nodeCount: 0,
        subcanvasCount: 0,
        systemPrompt,
        userPrompt: fullPrompt,
        reasoningText: accReasoning,
        rawOutput: accContent,
        errorMessage: errMsg,
      });
      setLogs(updatedLogs);
      setError(errMsg);
    } finally {
      abortRef.current = null;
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

  const handleReuseLog = (entry: AIGenLogEntry) => {
    setTopic(entry.topic);
    setExtraNotes(entry.extraNotes);
    updateCfg({ skillId: entry.skillId, provider: entry.provider, model: entry.model });
    setTab('generate');
    notify('已回填历史推理配置');
  };

  const handleImportFromLog = (entry: AIGenLogEntry) => {
    const parsed = parseFlowPicJSON(entry.rawOutput);
    if (!parsed.ok) {
      setJsonText(entry.rawOutput);
      setTab('json');
      setError(parsed.error);
      return;
    }
    const skill = AI_SKILLS.find((s) => s.id === entry.skillId);
    const finalDoc = skill?.layoutHint === 'lr' ? applySmartLayout(parsed.data, 'lr') : parsed.data;
    createProject('blank', finalDoc);
    onClose();
    notify(`已从日志恢复画布：${finalDoc.title}`);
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

  const renderSciFiInferenceConsole = () => {
    const stages: { key: InferStage; code: string; label: string }[] = [
      { key: 'connect', code: '01', label: 'Skill 注入与链路握手' },
      { key: 'reasoning', code: '02', label: '架构推理思维链' },
      { key: 'compiling', code: '03', label: '拓扑 JSON 实时编译' },
      { key: 'layout', code: '04', label: '复合排版与子画布构建' },
    ];
    const stageOrder: InferStage[] = ['connect', 'reasoning', 'compiling', 'layout'];
    const curIdx = stageOrder.indexOf(inferStage);

    return (
      <div className="relative rounded-2xl border border-sky-400/30 bg-[#07090e] overflow-hidden p-4 flex flex-col gap-3.5 shadow-[0_0_40px_rgba(56,189,248,0.12)]">
        {/* Subtle Tech Grid & Sweeping Scanline */}
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: 'radial-gradient(rgba(125,211,252,0.18) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-sky-400/15 via-sky-400/5 to-transparent fp-scanline" />

        {/* Top Telemetry Header with Orbital Neural Radar */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 64 64" className="w-14 h-14 overflow-visible">
                <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(125,211,252,0.18)" strokeWidth="1.2" />
                <circle
                  cx="32"
                  cy="32"
                  r="24"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  strokeDasharray="24 14 8 14"
                  strokeLinecap="round"
                  className="fp-orbit-cw"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="16"
                  fill="none"
                  stroke="#e0f2fe"
                  strokeOpacity="0.65"
                  strokeWidth="1.4"
                  strokeDasharray="14 10"
                  strokeLinecap="round"
                  className="fp-orbit-ccw"
                />
                <circle cx="32" cy="32" r="5" fill="#38bdf8" className="animate-pulse" />
                <circle cx="32" cy="32" r="2.2" fill="#ffffff" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-sky-300">NEURAL ARCHITECTURE COMPILER</span>
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              </div>
              <div className="text-sm font-semibold text-white truncate mt-0.5">{topic || activeSkill.sampleTopic}</div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 mt-0.5">
                <span>{aiCfg.model}</span>
                <span>·</span>
                <span>{activeSkill.name}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-right font-mono">
              <div className="text-[9.5px] text-sky-300/80 uppercase">ELAPSED</div>
              <div className="text-xs font-semibold text-sky-100 tabular-nums">
                {String(Math.floor(genSeconds / 60)).padStart(2, '0')}:{String(genSeconds % 60).padStart(2, '0')}
              </div>
            </div>
            <button
              type="button"
              onClick={handleAbortGenerate}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-2 text-xs text-rose-200 hover:bg-rose-500/25 cursor-pointer"
            >
              <Square size={11} className="fill-rose-300 text-rose-300" /> 取消
            </button>
          </div>
        </div>

        {/* 4-Stage Pipeline Indicator */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {stages.map((st, idx) => {
            const done = idx < curIdx;
            const active = idx === curIdx;
            return (
              <div
                key={st.key}
                className={`rounded-lg border px-2.5 py-1.5 transition-all ${
                  active
                    ? 'border-sky-400/60 bg-sky-500/12 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                    : done
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/8 bg-white/[0.02] text-zinc-500'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span>{st.code}</span>
                  {done ? <Check size={11} /> : active ? <Loader2 size={11} className="animate-spin" /> : null}
                </div>
                <div className="text-[11px] font-medium truncate mt-0.5">{st.label}</div>
              </div>
            );
          })}
        </div>

        {/* Live Metrics Strip */}
        <div className="relative z-10 grid grid-cols-4 gap-2 rounded-lg border border-white/8 bg-black/50 px-3 py-2 font-mono text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">CHARS</span>
            <span className="text-sky-200 tabular-nums">{liveStats.chars}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">NODES</span>
            <span className="text-emerald-300 tabular-nums">{liveStats.nodes}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">SUBDOC</span>
            <span className="text-violet-300 tabular-nums">{liveStats.subcanvases}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">SCENES</span>
            <span className="text-amber-300 tabular-nums">{liveStats.scenes}</span>
          </div>
        </div>

        {/* Dual Live Stream Terminals: Reasoning Chain + JSON Compiler Output */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-black/65 flex flex-col overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/8 flex items-center justify-between text-[10.5px] font-mono text-sky-300/90">
              <span className="inline-flex items-center gap-1.5"><Activity size={11} /> REASONING STREAM</span>
              <span className="text-zinc-500">{liveReasoning.length} chars</span>
            </div>
            <pre
              ref={reasoningBoxRef}
              className="p-3 h-40 overflow-y-auto text-[11px] font-mono leading-relaxed text-sky-200/80 whitespace-pre-wrap break-all m-0"
            >
              {liveReasoning || '等待模型返回推理思维链...'}
              {inferStage === 'reasoning' && <span className="inline-block w-1.5 h-3 bg-sky-400 ml-0.5 align-middle fp-cursor-blink" />}
            </pre>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/65 flex flex-col overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/8 flex items-center justify-between text-[10.5px] font-mono text-emerald-300/90">
              <span className="inline-flex items-center gap-1.5"><Terminal size={11} /> FLOWPIC JSON STREAM</span>
              <span className="text-zinc-500">{liveContent.length} chars</span>
            </div>
            <pre
              ref={contentBoxRef}
              className="p-3 h-40 overflow-y-auto text-[11px] font-mono leading-relaxed text-zinc-200 whitespace-pre-wrap break-all m-0"
            >
              {liveContent || '等待架构 JSON 实时编译流...'}
              {inferStage === 'compiling' && <span className="inline-block w-1.5 h-3 bg-emerald-400 ml-0.5 align-middle fp-cursor-blink" />}
            </pre>
          </div>
        </div>
      </div>
    );
  };

  const activeLog = logs.find((l) => l.id === selectedLogId) ?? logs[0] ?? null;

  return (
    <div onClick={generating ? undefined : onClose} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-white/15 bg-[#121216] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles size={15} />
            <span>AI 建图 · 本地 Magpie · 内置 Skills · 对话日志</span>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-35 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-1 px-5 pt-2.5 border-b border-white/10 overflow-x-auto no-scrollbar">
          {([
            ['generate', 'AI 直出 (Magpie / API)'],
            ['logs', `对话日志 (${logs.length})`],
            ['prompt', '内置 Skill 提示词'],
            ['mermaid', '导入 Mermaid'],
            ['json', 'JSON 源码'],
            ['presets', `${PRESET_CATALOG.length} 大模板库`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={generating && key !== 'generate'}
              onClick={() => { setTab(key); setError(null); }}
              className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${
                tab === key ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-3.5">
          {tab === 'generate' && (
            generating ? (
              renderSciFiInferenceConsole()
            ) : (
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

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#09090b] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setGenMode('create')}
                      className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                        genMode === 'create' ? 'bg-white text-[#09090b] font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      新建画布
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGenMode('refine');
                        if (AI_SKILLS.some((x) => x.sampleTopic === topic) || topic === 'OpenClaw 开源 AI Agent 平台架构图') {
                          setTopic('增加一个可观测性监控分组（Prometheus + Grafana），并补齐错误告警连线');
                        }
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                        genMode === 'refine' ? 'bg-white text-[#09090b] font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      基于当前画布修改
                    </button>
                  </div>
                  {genMode === 'refine' && (
                    <span className="text-[11px] text-zinc-400 truncate">
                      当前：{doc.title}（{doc.nodes.length} 节点 · 支持 Ctrl+Z 撤销）
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 flex flex-col gap-1">
                    <label className="text-xs text-zinc-400">
                      {genMode === 'refine' ? '修改指令（描述增删节点、分组、连线或配色调整）' : '画布主题（描述核心系统、业务流程或组件）'}
                    </label>
                    <textarea rows={2} className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-zinc-400">补充约束（可选）</label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={extraNotes}
                      onChange={(e) => setExtraNotes(e.target.value)}
                      placeholder={genMode === 'refine' ? '如：尽量保持原有节点位置不变' : '如：增加子画布盒、突出本地安全域'}
                    />
                  </div>
                </div>

                {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
                <div className="flex items-center justify-between pt-1 gap-2">
                  <span className="text-[11px] text-zinc-500">支持 SSE 实时流式推理监视，完整提示词、思维链与输出自动归档至「对话日志」。</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {logs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('logs')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
                      >
                        <History size={13} /> 对话日志 ({logs.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDirectGenerate}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-4 py-2 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
                    >
                      <Sparkles size={14} />
                      <span>{genMode === 'refine' ? '应用 AI 修改到当前画布' : '立即生成画布'}</span>
                    </button>
                  </div>
                </div>
              </>
            )
          )}

          {tab === 'logs' && (
            logs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/12 bg-[#0b0b0e] py-14 text-center flex flex-col items-center gap-2">
                <History size={22} className="text-zinc-500" />
                <div className="text-xs text-zinc-400">暂无 AI 推理对话日志</div>
                <div className="text-[11px] text-zinc-500">使用「AI 直出」生成画布后，提示词、推理思维链与原始 JSON 会自动保存在本机。</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 min-h-[420px]">
                {/* Left: Log History List */}
                <div className="md:col-span-4 flex flex-col gap-1.5 border-r border-white/8 pr-2 overflow-y-auto max-h-[520px]">
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="text-[11px] font-medium text-zinc-400">最近 {logs.length} 次推理记录</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLogs(clearAILogs());
                        setSelectedLogId(null);
                        notify('已清空全部 AI 对话日志');
                      }}
                      className="text-[10.5px] text-zinc-500 hover:text-red-300 cursor-pointer"
                    >
                      清空全部
                    </button>
                  </div>
                  {logs.map((item) => {
                    const isActive = activeLog?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedLogId(item.id)}
                        className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer flex flex-col gap-1 ${
                          isActive
                            ? 'border-sky-400/50 bg-sky-500/10 text-white'
                            : 'border-white/8 bg-[#0b0b0e] text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium truncate">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                item.status === 'ok' ? 'bg-emerald-400' : item.status === 'aborted' ? 'bg-amber-400' : 'bg-rose-400'
                              }`}
                            />
                            <span className="truncate">{item.topic}</span>
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            {(item.durationMs / 1000).toFixed(1)}s
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-zinc-500">
                          <span className="truncate font-mono">{item.model}</span>
                          <span className="shrink-0">{formatTime(item.timestamp)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                          <span className="rounded bg-white/8 px-1.5 py-0.5">{item.skillName}</span>
                          {item.nodeCount > 0 && <span>{item.nodeCount} 节点</span>}
                          {item.subcanvasCount > 0 && <span className="text-sky-300">{item.subcanvasCount} 子画布</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right: Selected Log Detail Inspector */}
                {activeLog && (
                  <div className="md:col-span-8 flex flex-col gap-2.5 overflow-y-auto max-h-[520px] pr-1">
                    <div className="rounded-xl border border-white/10 bg-[#0b0b0e] p-3 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{activeLog.topic}</div>
                        <div className="flex items-center gap-2 text-[10.5px] font-mono text-zinc-400 flex-wrap">
                          <span>{activeLog.model}</span>
                          <span>·</span>
                          <span>{activeLog.skillName}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1"><Clock size={10} /> {(activeLog.durationMs / 1000).toFixed(1)}s</span>
                          <span>·</span>
                          <span>{activeLog.charCount} chars</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReuseLog(activeLog)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                        >
                          <RotateCcw size={11} /> 复用配置
                        </button>
                        {activeLog.rawOutput && (
                          <button
                            type="button"
                            onClick={() => handleImportFromLog(activeLog)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white text-[#09090b] px-2.5 py-1 text-[11px] font-semibold hover:bg-zinc-200 cursor-pointer"
                          >
                            <Play size={11} /> 重新导入画布
                          </button>
                        )}
                        <button
                          type="button"
                          title="删除此条日志"
                          onClick={() => {
                            const next = deleteAILog(activeLog.id);
                            setLogs(next);
                            setSelectedLogId(next[0]?.id ?? null);
                          }}
                          className="p-1.5 rounded-lg border border-red-400/20 bg-red-500/10 text-red-300 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {activeLog.errorMessage && (
                      <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        错误记录：{activeLog.errorMessage}
                      </div>
                    )}

                    {activeLog.reasoningText && (
                      <details open className="rounded-xl border border-sky-400/20 bg-[#080c14] overflow-hidden">
                        <summary className="px-3 py-2 text-[11px] font-mono text-sky-300 cursor-pointer select-none flex items-center justify-between">
                          <span>REASONING 推理思维链 ({activeLog.reasoningText.length} chars)</span>
                        </summary>
                        <pre className="px-3 pb-3 max-h-44 overflow-y-auto text-[11px] font-mono leading-relaxed text-sky-100/80 whitespace-pre-wrap break-all m-0">
                          {activeLog.reasoningText}
                        </pre>
                      </details>
                    )}

                    <details open={!activeLog.reasoningText} className="rounded-xl border border-white/10 bg-[#09090b] overflow-hidden">
                      <summary className="px-3 py-2 text-[11px] font-mono text-emerald-300 cursor-pointer select-none flex items-center justify-between">
                        <span>ASSISTANT 原始 JSON 输出 ({activeLog.rawOutput.length} chars)</span>
                      </summary>
                      <div className="px-3 pb-3 flex flex-col gap-1.5">
                        <pre className="max-h-52 overflow-y-auto text-[11px] font-mono leading-relaxed text-zinc-200 whitespace-pre-wrap break-all m-0">
                          {activeLog.rawOutput || '（无输出内容）'}
                        </pre>
                        {activeLog.rawOutput && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(activeLog.rawOutput);
                                notify('已复制该次原始输出');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-white/12 bg-white/5 px-2 py-1 text-[10.5px] text-zinc-300 hover:bg-white/10 cursor-pointer"
                            >
                              <Copy size={10} /> 复制原始输出
                            </button>
                          </div>
                        )}
                      </div>
                    </details>

                    <details className="rounded-xl border border-white/10 bg-[#09090b] overflow-hidden">
                      <summary className="px-3 py-2 text-[11px] font-mono text-zinc-400 cursor-pointer select-none">
                        PROMPT 发送给模型的完整提示词 ({activeLog.userPrompt.length} chars)
                      </summary>
                      <pre className="px-3 pb-3 max-h-48 overflow-y-auto text-[10.5px] font-mono leading-relaxed text-zinc-400 whitespace-pre-wrap break-all m-0">
                        {activeLog.userPrompt}
                      </pre>
                    </details>
                  </div>
                )}
              </div>
            )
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
