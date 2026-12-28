import React, { useId, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Copy,
  Download,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRESET_CATALOG, type PresetKey } from '../data/presets';
import { getDefaultNodeSize, STAGE_H, STAGE_W } from '../engine/layout';
import { exportJSON, exportWorkspaceBackup } from '../engine/exporter';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { parseFlowPicJSON, type FlowPicDocument } from '../schema/flowpic';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { LocaleSwitcher } from './LocaleSwitcher';

const MiniTopologyPreview: React.FC<{ doc: FlowPicDocument }> = ({ doc }) => {
  const patternId = useId();
  const { nodes, edges, bounds, scale } = useMemo(() => {
    const W = 280;
    const H = 136;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const rects = doc.nodes.map((n) => {
      const def = getDefaultNodeSize(n);
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      const w = n.w ?? def.w;
      const h = n.h ?? def.h;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + w);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + h);
      return { id: n.id, type: n.type, x, y, w, h };
    });
    if (!Number.isFinite(minX)) {
      minX = 0; maxX = STAGE_W; minY = 0; maxY = STAGE_H;
    }
    const bw = Math.max(240, maxX - minX + 80);
    const bh = Math.max(140, maxY - minY + 80);
    const s = Math.min((W - 24) / bw, (H - 24) / bh);
    const rectMap = new Map(rects.map((r) => [r.id, r]));
    const ed = doc.edges
      .map((e) => {
        const a = rectMap.get(e.from);
        const b = rectMap.get(e.to);
        if (!a || !b) return null;
        return { id: e.id, x1: a.x + a.w / 2, y1: a.y + a.h / 2, x2: b.x + b.w / 2, y2: b.y + b.h / 2 };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return {
      nodes: rects,
      edges: ed,
      bounds: { minX: minX - 40, minY: minY - 40, bw, bh },
      scale: s,
    };
  }, [doc]);

  const ox = (280 - bounds.bw * scale) / 2;
  const oy = (136 - bounds.bh * scale) / 2;
  const tx = (x: number) => (x - bounds.minX) * scale + ox;
  const ty = (y: number) => (y - bounds.minY) * scale + oy;

  return (
    <svg viewBox="0 0 280 136" className="w-full h-32 block bg-[#0a0a0d] border-b border-white/[0.06]">
      <defs>
        <pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.6" fill="rgba(255,255,255,0.08)" />
        </pattern>
      </defs>
      <rect width="280" height="136" fill={`url(#${patternId})`} />
      {edges.map((e) => (
        <line
          key={e.id}
          x1={tx(e.x1)}
          y1={ty(e.y1)}
          x2={tx(e.x2)}
          y2={ty(e.y2)}
          stroke="rgba(255,255,255,0.20)"
          strokeWidth={1}
        />
      ))}
      {nodes.map((n) => (
        <rect
          key={n.id}
          x={tx(n.x)}
          y={ty(n.y)}
          width={Math.max(8, n.w * scale)}
          height={Math.max(5, n.h * scale)}
          rx={n.type === 'pill' ? 6 : 2.5}
          fill={n.type === 'group' ? 'rgba(255,255,255,0.02)' : n.type === 'subcanvas' ? 'rgba(125,211,252,0.14)' : '#17171d'}
          stroke={n.type === 'group' ? 'rgba(255,255,255,0.18)' : n.type === 'subcanvas' ? 'rgba(125,211,252,0.55)' : 'rgba(255,255,255,0.34)'}
          strokeWidth={0.9}
          strokeDasharray={n.type === 'group' ? '3 2' : undefined}
        />
      ))}
    </svg>
  );
};

function formatRelativeTime(ts: number, isEn: boolean): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return isEn ? 'Just now' : '刚刚';
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} 分钟前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `${hrs} 小时前`;
  const days = Math.floor(hrs / 24);
  return isEn ? `${days}d ago` : `${days} 天前`;
}

export const HomeView: React.FC = () => {
  const { locale, t, bi } = useI18n();
  const {
    projects,
    openProject,
    createProject,
    importWorkspaceProjects,
    renameProject,
    duplicateProject,
    deleteProject,
    notify,
  } = useFlowStore();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'size'>('updated');
  const [tplFilter, setTplFilter] = useState<'all' | 'diagram' | 'present'>('all');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [fileDragActive, setFileDragActive] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? projects.filter(
          (p) =>
            p.doc.title.toLowerCase().includes(q) ||
            (p.doc.subtitle ?? '').toLowerCase().includes(q)
        )
      : [...projects];
    if (sortBy === 'title') {
      list.sort((a, b) => a.doc.title.localeCompare(b.doc.title, 'zh-CN'));
    } else if (sortBy === 'size') {
      list.sort((a, b) => b.doc.nodes.length - a.doc.nodes.length);
    } else {
      list.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return list;
  }, [projects, query, sortBy]);

  const filteredTemplates = useMemo(() => {
    if (tplFilter === 'diagram') return PRESET_CATALOG.filter((t) => t.key === 'blank');
    if (tplFilter === 'present') return PRESET_CATALOG.filter((t) => t.key !== 'blank');
    return PRESET_CATALOG;
  }, [tplFilter]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      try {
        const rawObj = JSON.parse(text) as { format?: string; projects?: { doc?: unknown }[] };
        if (rawObj?.format === 'flowpic-workspace' && Array.isArray(rawObj.projects)) {
          const validDocs = rawObj.projects
            .map((item) => parseFlowPicJSON(JSON.stringify(item?.doc ?? {})))
            .filter((r): r is { ok: true; data: FlowPicDocument } => r.ok)
            .map((r) => r.data);
          if (validDocs.length > 0) {
            importWorkspaceProjects(validDocs);
            return;
          }
        }
      } catch {
        // fall through
      }
      const parsed = parseFlowPicJSON(text);
      if (!parsed.ok) {
        notify(parsed.error);
        return;
      }
      createProject('blank', parsed.data);
    } catch {
      notify('读取 JSON 文件失败');
    } finally {
      e.target.value = '';
    }
  };

  const commitRename = () => {
    if (renamingId && renameVal.trim()) {
      renameProject(renamingId, renameVal.trim());
    }
    setRenamingId(null);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!fileDragActive) setFileDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (fileDragActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFileDragActive(false);
        }
      }}
      onDrop={(e) => {
        setFileDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        e.preventDefault();
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
          void file.text().then((txt) => {
            const res = parseMermaidToFlowPic(txt, file.name.replace(/\.[^.]+$/, '') || 'Mermaid Diagram');
            if (!res.ok) notify(res.error);
            else createProject('blank', res.doc);
          });
          return;
        }
        if (lower.endsWith('.json')) {
          void file.text().then((txt) => {
            const parsed = parseFlowPicJSON(txt);
            if (!parsed.ok) notify(parsed.error);
            else createProject('blank', parsed.data);
          });
          return;
        }
        notify('主页支持直接拖入 .flowpic.json 或 .mmd Mermaid 文件');
      }}
      className="relative w-full h-full flex flex-col bg-[#09090b] text-zinc-100 overflow-hidden"
      style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Top Studio Header */}
      {fileDragActive && (
        <div className="pointer-events-none fixed inset-5 z-50 rounded-2xl border-2 border-dashed border-sky-400/70 bg-[#09090b]/82 backdrop-blur-sm flex items-center justify-center">
          <div className="rounded-xl border border-white/15 bg-[#121216] px-5 py-3 text-center shadow-2xl">
            <div className="text-sm font-semibold text-white">松手导入为新项目</div>
            <div className="text-xs text-zinc-400 mt-1">支持 .flowpic.json 与 .mmd Mermaid 流程图文件</div>
          </div>
        </div>
      )}
      <header className="h-14 min-h-14 px-6 border-b border-white/[0.07] bg-[#09090b]/88 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="FlowPic Studio" className="w-7 h-7 rounded-lg shrink-0" />
          <span className="text-[15px] font-semibold tracking-tight text-white">FlowPic Studio</span>
          <span className="rounded-md border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[10.5px] font-mono text-zinc-400">
            v{__APP_VERSION__}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <LocaleSwitcher />
          <div className="relative hidden sm:block">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索项目...', 'Search projects...')}
              className="w-52 rounded-lg border border-white/10 bg-[#121216] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-white/30"
            />
          </div>

          <button
            type="button"
            title={t('打包导出全部项目备份', 'Export all projects backup')}
            onClick={() => {
              exportWorkspaceBackup(projects);
              notify(t(`已导出全库备份（共 ${projects.length} 个项目）`, `Exported workspace backup (${projects.length} projects)`));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            <Download size={13} /> {t('导出全库备份', 'Backup All')}
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            <Upload size={13} /> {t('导入 JSON', 'Import JSON')}
          </button>
          <input ref={fileRef} type="file" accept=".json,.flowpic.json" className="hidden" onChange={handleImportFile} />

          <button
            type="button"
            onClick={() => createProject('blank')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
          >
            <Plus size={14} /> {t('新建空白画布', 'New Blank Canvas')}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-6 py-7">
        <div className="max-w-6xl mx-auto flex flex-col gap-9">
          {/* Section 1: My Projects */}
          <section className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-white tracking-tight">{bi('我的画布项目', 'My Projects')}</h1>
                <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[11px] text-zinc-400 tabular-nums">
                  {filteredProjects.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#121216] p-0.5 text-[11px]">
                  {([
                    ['updated', t('最近修改', 'Recent')],
                    ['title', t('按名称', 'Name')],
                    ['size', t('按规模', 'Size')],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSortBy(key)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        sortBy === key ? 'bg-white/14 text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="hidden md:inline text-[11px] text-zinc-500">{t('本地 IndexedDB 自动持久化保存', 'Auto-saved to local IndexedDB')}</span>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-[#101014]/60 py-14 text-center flex flex-col items-center gap-3">
                <p className="text-xs text-zinc-400">{t('没有找到匹配的画布项目', 'No matching projects found')}</p>
                <button
                  type="button"
                  onClick={() => createProject('blank')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090b] px-3 py-1.5 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
                >
                  <Plus size={13} /> {t('立即新建空白画布', 'Create Blank Canvas')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProjects.map((p) => {
                  const scenesOn = p.doc.enableScenes !== false;
                  const subCount = p.doc.nodes.filter((n) => n.type === 'subcanvas' || n.subDoc).length;
                  const isRenaming = renamingId === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => !isRenaming && openProject(p.id)}
                      className="group relative rounded-2xl border border-white/10 bg-[#121216]/92 hover:border-white/30 transition-all overflow-hidden cursor-pointer flex flex-col shadow-lg"
                    >
                      <MiniTopologyPreview doc={p.doc} />

                      {/* Hover Action Bar */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg border border-white/12 bg-[#0b0b0e]/90 p-1 backdrop-blur-md"
                      >
                        <button
                          type="button"
                          title={t('重命名', 'Rename')}
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameVal(p.doc.title);
                          }}
                          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          title={t('复制项目', 'Duplicate')}
                          onClick={() => duplicateProject(p.id)}
                          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          title={t('导出 JSON', 'Export JSON')}
                          onClick={() => {
                            exportJSON(p.doc);
                            notify(t('已导出 .flowpic.json', 'Exported .flowpic.json'));
                          }}
                          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Download size={12} />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            title={t('删除项目', 'Delete')}
                            onClick={() => deleteProject(p.id)}
                            className="p-1 rounded text-zinc-400 hover:text-red-300 hover:bg-red-500/15 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>

                      <div className="p-3.5 flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <input
                              autoFocus
                              value={renameVal}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameVal(e.target.value)}
                              onBlur={commitRename}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="w-full rounded bg-[#09090b] border border-sky-400 px-2 py-0.5 text-xs font-semibold text-white outline-none"
                            />
                          ) : (
                            <div className="text-[13.5px] font-semibold text-zinc-100 truncate">{p.doc.title}</div>
                          )}
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
                            <span>{t(`${p.doc.nodes.length} 节点`, `${p.doc.nodes.length} nodes`)}</span>
                            {subCount > 0 && <span>· {t(`${subCount} 子画布`, `${subCount} sub`)}</span>}
                            <span>· {formatRelativeTime(p.updatedAt, locale === 'en')}</span>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] ${
                            scenesOn
                              ? 'border-white/15 bg-white/[0.06] text-zinc-200'
                              : 'border-white/8 bg-white/[0.02] text-zinc-400'
                          }`}
                        >
                          {scenesOn ? t(`${p.doc.scenes.length} 分镜`, `${p.doc.scenes.length} scenes`) : t('纯画图', 'Diagram')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Templates */}
          <section className="flex flex-col gap-3.5 pb-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-white tracking-tight">{bi('从模板快速创建', 'Quick Start Templates')}</h2>
              </div>
              <div className="inline-flex rounded-lg border border-white/10 bg-[#121216] p-0.5 text-[11px]">
                {([
                  ['all', t('全部模板', 'All')],
                  ['diagram', t('纯画图', 'Diagram')],
                  ['present', t('分镜演示', 'Scenes')],
                ] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTplFilter(k)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      tplFilter === k ? 'bg-white/12 text-white font-medium' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredTemplates.map((tpl) => {
                const isBlank = tpl.key === 'blank';
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => createProject(tpl.key as PresetKey)}
                    className="text-left rounded-xl border border-white/8 bg-[#121216]/80 hover:border-white/28 hover:bg-[#16161c] p-4 transition-all cursor-pointer flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-md border border-white/10 bg-white/[0.04] flex items-center justify-center text-zinc-200 shrink-0">
                          {isBlank ? <Plus size={13} /> : <Clapperboard size={12} />}
                        </div>
                        <span className="text-xs font-semibold text-zinc-100 truncate">{tpl.title}</span>
                      </div>
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-zinc-400 shrink-0">
                        {tpl.category}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-zinc-400 leading-relaxed line-clamp-2">{tpl.desc}</p>
                    <div className="text-[10.5px] text-zinc-500 mt-auto pt-1">
                      {isBlank ? '默认纯画图模式 · 可随时开启分镜' : tpl.meta}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
