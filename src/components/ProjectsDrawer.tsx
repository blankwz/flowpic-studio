import React, { useMemo, useRef, useState } from 'react';
import { Copy, Download, FolderOpen, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { PRESET_CATALOG } from '../data/presets';
import { exportJSON, exportWorkspaceBackup } from '../engine/exporter';
import { parseMermaidToFlowPic } from '../engine/mermaid';
import { parseFlowPicJSON } from '../schema/flowpic';
import { useFlowStore } from '../store/useFlowStore';
import { useI18n } from '../i18n';
import { FlowIcon } from './BrandIcons';

interface ProjectsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const ProjectsDrawer: React.FC<ProjectsDrawerProps> = ({ open, onClose }) => {
  const {
    projects,
    activeProjectId,
    createProject,
    importWorkspaceProjects,
    switchProject,
    duplicateProject,
    deleteProject,
    notify,
  } = useFlowStore();
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.doc.title.toLowerCase().includes(q) || (p.doc.subtitle ?? '').toLowerCase().includes(q)
    );
  }, [projects, query]);

  if (!open) return null;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
        const res = parseMermaidToFlowPic(text, file.name.replace(/\.[^.]+$/, '') || 'Mermaid Diagram');
        if (!res.ok) {
          notify(res.error);
          return;
        }
        createProject('blank', res.doc);
        onClose();
        return;
      }
      try {
        const rawObj = JSON.parse(text) as { format?: string; projects?: { doc?: unknown }[] };
        if (rawObj?.format === 'flowpic-workspace' && Array.isArray(rawObj.projects)) {
          const validDocs = rawObj.projects
            .map((item) => parseFlowPicJSON(JSON.stringify(item?.doc ?? {})))
            .filter((r): r is { ok: true; data: ReturnType<typeof parseFlowPicJSON> extends { ok: true; data: infer D } ? D : never } => r.ok)
            .map((r) => r.data);
          if (validDocs.length === 0) {
            notify('备份文件中未找到有效画布');
            return;
          }
          importWorkspaceProjects(validDocs);
          return;
        }
      } catch {
        // fall through to single-doc parser
      }
      const parsed = parseFlowPicJSON(text);
      if (!parsed.ok) {
        notify(parsed.error);
        return;
      }
      createProject('blank', parsed.data);
      onClose();
    } catch {
      notify('读取文件失败');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] h-full bg-[#111115] border-r border-white/12 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderOpen size={15} />
            <span>{t('我的画布项目库', 'My Projects')}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-zinc-300 tabular-nums">
              {projects.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title={t('将当前项目库全部画布打包导出为一个备份文件', 'Export all projects as a backup file')}
              onClick={() => {
                exportWorkspaceBackup(projects);
                notify(t(`已导出全库备份（共 ${projects.length} 个项目）`, `Exported backup (${projects.length} projects)`));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2 py-1 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Download size={12} /> {t('全库备份', 'Backup')}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Upload size={12} /> {t('导入', 'Import')}
            </button>
            <input ref={fileRef} type="file" accept=".json,.flowpic.json,.mmd,.mermaid" className="hidden" onChange={handleImportFile} />
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {/* Saved Projects */}
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('搜索已保存的项目...', 'Search saved projects...')}
                className="w-full rounded-lg border border-white/10 bg-[#0b0b0e] pl-7 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-white/30"
              />
            </div>
            <div className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
              {t(`已保存的画布 (${filteredProjects.length})`, `Saved Projects (${filteredProjects.length})`)}
            </div>
            <div className="flex flex-col gap-1.5">
              {filteredProjects.map((p) => {
                const active = p.id === activeProjectId;
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      switchProject(p.id);
                      onClose();
                    }}
                    className={`group rounded-xl border p-3 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'border-white/55 bg-white/[0.07]'
                        : 'border-white/8 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white/10 text-zinc-100 flex items-center justify-center shrink-0">
                        <FlowIcon name={p.doc.logo} size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-100 truncate">{p.doc.title}</div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {p.doc.nodes.length} 节点 · {p.doc.enableScenes === false ? '纯画图' : `${p.doc.scenes.length} 分镜`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 shrink-0">
                      <button
                        type="button"
                        title="导出 JSON 备份"
                        onClick={(e) => {
                          e.stopPropagation();
                          exportJSON(p.doc);
                          notify(`已导出：${p.doc.title}.flowpic.json`);
                        }}
                        className="p-1.5 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        title="复制画布"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateProject(p.id);
                        }}
                        className="p-1.5 rounded-md text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <Copy size={13} />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          title={t('删除画布', 'Delete Project')}
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject(p.id);
                          }}
                          className="p-1.5 rounded-md text-zinc-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Create New From Reusable Templates */}
          <div className="flex flex-col gap-2">
            <div className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">新建独立画布（多场景模板）</div>
            <div className="grid grid-cols-1 gap-2">
              {PRESET_CATALOG.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    createProject(preset.key);
                    onClose();
                  }}
                  className="text-left rounded-xl border border-white/10 bg-[#16161b] p-3 hover:border-white/45 hover:bg-[#1c1c23] transition-all cursor-pointer flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <Plus size={12} className="text-sky-400" />
                      {preset.title}
                    </span>
                    <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-zinc-300">
                      {preset.category}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400 leading-relaxed">{preset.desc}</div>
                  <div className="text-[10px] text-zinc-500">{preset.meta}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
