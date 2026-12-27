# FlowPic Studio

FlowPic Studio 是一款面向架构图、流程图与技术演示的交互式无限画布工具。采用黑曜石暗色极简视觉语言，将静态架构图升级为支持**多场景平滑形变演示**、**嵌套子画布模块盒钻取**以及**零依赖单文件离线导出**的可复用画图工作台。

## 界面预览

### 1. 演示模式全景与分镜联动
支持底部悬浮分镜栏、自动轮播进度条、中英双语旁白以及带流动光点的正交折线连线。

![演示模式全景](docs/screenshots/01-present-overview.png)

### 2. 平滑镜头推拉与网格形变
切换分镜时，节点位置、尺寸、透明度、聚光高亮与网格列数（如 9 列单行平滑形变为 3x3 卡片网格）自动完成物理缓动过渡。

![分镜形变与聚光效果](docs/screenshots/02-present-harnesses.png)

### 3. 无限画布编辑工作台
支持自由缩放与抓手漫游、左侧素材库、右侧属性检查器、右下角可拖拽缩略小地图、实时间距标尺与磁吸对齐。

![无限画布编辑模式](docs/screenshots/03-edit-canvas.png)

### 4. 全局跨子画布检索（`Ctrl+K`）
递归索引主画布及所有深层嵌套子画布中的节点、分镜与常用命令，回车即可一键穿透定位并居中聚焦。

![全局命令面板](docs/screenshots/04-command-palette.png)

---

## 核心特性

- **无限画布与流畅手势**：滚轮以光标为中心缩放（20% – 300%）；支持中键按住、空格按住或按 `H` 切换抓手拖动画布；右下角内置可拖拽平移的实时缩略小地图。
- **嵌套子画布模块盒（Drill-Down）**：框选任意一组节点后一键封装为「子画布模块盒」，双击即可钻取进入独立内部画布继续绘图，按 `Alt+←` / `Esc` 或点击顶部面包屑随时返回；支持 `Ctrl+C` / `Ctrl+X` / `Ctrl+V` 跨层级复制剪切粘贴。
- **10 种统一美学素材与 1–9 快捷插入**：涵盖服务卡片、条件分支（IF）、存储节点、胶囊起止、文字标题、说明批注、图片节点（支持 `Ctrl+V` 直接粘贴截图并自动压缩）、区域分组框、网格容器与子画布模块盒。
- **连线与排版**：支持节点四边端口直接拖拽连线、圆角正交折线 / 直角折线 / 贝塞尔曲线 / 直线四种线型、实线 / 虚线 / 点线 / 动态蚂蚁线、开放式箭头与空心端点；内置 Dagre 一键自动排版与拖拽间距标尺。
- **AI 与 Mermaid 导入**：内置 7 套开箱即用的实战模板（含多智能体嵌套子画布模板），支持粘贴 Mermaid 语法一键转换为 FlowPic 画布，或接入兼容 OpenAI 协议的模型自动生成。
- **本地大容量持久化**：基于 IndexedDB（`idb-keyval`）自动保存多项目画布，突破浏览器 `localStorage` 5MB 限制，轻松容纳粘贴截图与多层子画布。
- **全格式导出**：
  - **独立可播放 HTML**：零依赖单文件，完整保留动画、分镜切换与嵌套子画布双击钻取能力。
  - **60fps 演示视频（WebM）**：一键录制演示过程并下载。
  - **矢量 SVG / 高清 2x PNG / JSON 源码**：无损贴入 PPT、Figma、文档或纳入 Git 版本管理。

---

## 快速开始

### 方式一：直接下载绿色单文件 `.exe`（推荐，Windows 免环境）
前往 [GitHub Releases](https://github.com/blankwz/flowpic-studio/releases) 下载 `FlowPicStudio.exe`，双击即可以独立桌面窗口运行，无需安装 Node.js 或任何依赖，关闭窗口自动退出，所有项目通过本地 IndexedDB 持久化保存。

### 方式二：源码启动（开发者）
环境要求：Node.js 18+（如需自行打包 `.exe`，需额外安装 Go 1.24+）。

Windows 双击项目根目录的 `start.cmd` 自动检查依赖并启动，或使用命令行：

```bash
git clone https://github.com/blankwz/flowpic-studio.git
cd flowpic-studio
npm install
npm run dev
```

生产构建与打包单文件 `.exe`：

```bash
npm run build
npm run build:exe   # 输出至 release/FlowPicStudio.exe
```

---

## 常用快捷键

| 快捷键 | 说明 |
| --- | --- |
| `鼠标滚轮` | 以光标为中心缩放无限画布 |
| `中键按住` / `Space 按住` / `H` | 抓手拖动画布（按 `V` 切回选择指针） |
| `1` – `9`, `0` | 编辑态快速插入对应素材（卡片、分支、存储、胶囊、文字、批注、图片、分组、网格、模块盒） |
| `Ctrl+K` | 打开全局命令面板（跨子画布搜索并定位节点） |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | 跨层级复制、剪切、粘贴节点（无内部节点时 `Ctrl+V` 直接粘贴系统截图） |
| `Ctrl+Z` / `Ctrl+Shift+Z` | 撤销 / 重做 |
| `Ctrl+A` | 全选当前画布节点 |
| `双击模块盒` / `Alt+←` | 钻取进入子画布 / 返回上一层画布 |
| `F` | 编辑态重置画布视角 / 演示态切换全屏 |
| `Space` / `←` `→` | 演示态暂停或继续播放 / 切换上一个或下一个分镜 |
| `?` | 打开快捷键总览面板 |

---

## 技术栈

- **前端框架**：React 19 + TypeScript + Vite 6 + Tailwind CSS v4
- **动效与图形**：Framer Motion + `@dagrejs/dagre` + `lucide-react` + `html-to-image`
- **状态与存储**：Zustand + Zundo（撤销/重做）+ Zod（Schema 校验）+ `idb-keyval`（IndexedDB）

## License

MIT
