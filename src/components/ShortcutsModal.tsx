import React from 'react';
import { Keyboard, X } from 'lucide-react';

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
      { keys: ['中键按住'], desc: '随时临时切换为抓手拖动画布' },
      { keys: ['Space 按住'], desc: '编辑模式下临时按住抓手拖动' },
      { keys: ['H'], desc: '切换至抓手平移工具' },
      { keys: ['V'], desc: '切换回选择与框选指针' },
      { keys: ['F'], desc: '编辑态重置视角 / 演示态切换全屏' },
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
    title: '框选、连线与子画布钻取',
    items: [
      { keys: ['左键框选'], desc: '多选节点并呼出顶部对齐/封装栏' },
      { keys: ['双击模块盒'], desc: '钻取进入该模块盒的独立子画布' },
      { keys: ['Alt', '←'], desc: '从当前子画布返回上一层画布' },
      { keys: ['Esc'], desc: '退出连线模式 / 关闭弹窗 / 返回上级' },
      { keys: ['C'], desc: '开启或关闭点击连线模式' },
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
      { keys: ['Ctrl', 'Shift', 'Z'], desc: '重做操作' },
      { keys: ['Del'], desc: '删除选中的节点或连线' },
    ],
  },
  {
    title: '演示与全局检索',
    items: [
      { keys: ['Ctrl', 'K'], desc: '打开全局命令面板（跨子画布搜索并定位节点）' },
      { keys: ['Space'], desc: '演示模式下暂停 / 继续自动播放' },
      { keys: ['←', '→'], desc: '切换上一个 / 下一个演示分镜' },
      { keys: ['?'], desc: '打开或关闭快捷键总览面板' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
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
              <h2 className="text-sm font-semibold text-white tracking-tight">快捷键总览</h2>
              <p className="text-[11px] text-zinc-400">按 ? 可随时呼出或关闭此面板</p>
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
