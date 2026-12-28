import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutGroup {
  title: string;
  items: { keys: string[]; desc: string }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: '无限画布与视角导航',
    items: [
      { keys: ['滚轮'], desc: '以光标为中心缩放画布（20% – 300%）' },
      { keys: ['右键拖动'], desc: '按住右键随时平移画布（轻点弹出菜单）' },
      { keys: ['中键 / Space'], desc: '按住临时切换为抓手拖动画布' },
      { keys: ['Shift', '1 / 2'], desc: '缩放适配全图 / 居中聚焦选中节点' },
      { keys: ['H', 'V'], desc: '抓手工具 / 选择与框选指针' },
      { keys: ['Alt', 'Z'], desc: '进入或退出禅模式（隐藏全部面板）' },
      { keys: ['F / Ctrl+0'], desc: '编辑态重置视角 / 演示态切换全屏' },
    ],
  },
  {
    title: '1–9 / 0 快速插入素材（编辑态）',
    items: [
      { keys: ['1'], desc: '插入服务卡片 (Card)' },
      { keys: ['2'], desc: '插入条件分支 (IF)' },
      { keys: ['3'], desc: '插入存储节点 (Storage)' },
      { keys: ['4'], desc: '插入胶囊起止 (Pill)' },
      { keys: ['5'], desc: '插入文字标题 (Text)' },
      { keys: ['6'], desc: '插入说明批注 (Note)' },
      { keys: ['7'], desc: '插入图片节点 (Image)' },
      { keys: ['8'], desc: '插入区域分组框 (Group)' },
      { keys: ['9'], desc: '插入网格容器 (Grid)' },
      { keys: ['0'], desc: '插入子画布模块盒 (Sub-Canvas)' },
    ],
  },
  {
    title: '极速流程图与高级编辑',
    items: [
      { keys: ['Ctrl', '方向键'], desc: '向该方向避障连续生成并连接新节点' },
      { keys: ['Alt', '方向键'], desc: '沿连线图谱跳转到上下游节点 / 返回上级' },
      { keys: ['方向键'], desc: '选中节点 1px 精细微调（Shift 8px 步进）' },
      { keys: ['Alt', '拖拽'], desc: '快速拖出节点克隆副本' },
      { keys: ['Ctrl', '按住拖动'], desc: '临时禁用网格与对齐磁吸' },
      { keys: ['Ctrl+Alt', 'C / V'], desc: '样式刷：复制并粘贴节点配色与边框' },
      { keys: ['Ctrl', 'G'], desc: '将选中节点一键套入区域分组框' },
      { keys: ['Ctrl+Shift', 'L'], desc: '锁定或解锁节点（防误拖、防误删）' },
      { keys: ['双击连线'], desc: '原地编辑连线标签文字（Enter 保存）' },
      { keys: ['拖拽组件/文件'], desc: '从左侧栏拖放组件，或直接拖入图片/JSON/Mermaid' },
    ],
  },
  {
    title: '跨层级剪贴板与编辑',
    items: [
      { keys: ['Ctrl', 'C'], desc: '复制选中节点及内部连线（支持跨子画布）' },
      { keys: ['Ctrl', 'X'], desc: '剪切选中节点（切换层级后粘贴迁移）' },
      { keys: ['Ctrl', 'V'], desc: '粘贴截图为图片节点，或粘贴已复制节点' },
      { keys: ['Ctrl', 'A'], desc: '全选当前画布所有节点' },
      { keys: ['Ctrl', 'Z'], desc: '撤销上一步操作' },
      { keys: ['Ctrl', 'Shift', 'Z / Y'], desc: '重做操作 (Ctrl+Shift+Z / Ctrl+Y)' },
      { keys: ['Del'], desc: '删除选中的节点或连线' },
    ],
  },
  {
    title: '演示与全局检索',
    items: [
      { keys: ['Ctrl', 'K'], desc: '打开全局命令面板（跨子画布搜索与快捷命令）' },
      { keys: ['Ctrl', 'F'], desc: '画布内实时节点查找并逐个居中定位高亮' },
      { keys: ['L'], desc: '演示模式下开启 / 关闭激光笔高亮光圈' },
      { keys: ['Space'], desc: '演示模式下暂停 / 继续自动播放' },
      { keys: ['←', '→'], desc: '切换上一个 / 下一个演示分镜' },
      { keys: ['?'], desc: '打开或关闭快捷键总览面板' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  const { t, bi } = useI18n();
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-white/12 bg-[#101014]/96 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg border border-white/10 bg-white/[0.05] flex items-center justify-center text-zinc-200">
              <Keyboard size={14} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white tracking-tight">{bi('快捷键总览', 'Keyboard Shortcuts')}</h2>
              <p className="text-[11px] text-zinc-400">{t('按 ? 可随时呼出或关闭此面板', 'Press ? anytime to toggle this panel')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {GROUPS.map((g) => (
            <div
              key={g.title}
              className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 flex flex-col gap-2"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {g.title}
              </div>
              <div className="flex flex-col gap-1.5">
                {g.items.map((item) => (
                  <div key={item.desc} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-zinc-300 leading-snug">{item.desc}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-mono text-zinc-100 leading-none"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
