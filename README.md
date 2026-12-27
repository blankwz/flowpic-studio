# FlowPic Studio

基于第一性原理设计的交互式架构流程图与分镜形变演示引擎（Vite + React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + Dagre + Zod + Zustand/Zundo）。

## 第一性原理架构分层

1. **声明式图与分镜中间表示 (`src/schema/flowpic.ts`)**
   - 图与分镜以 `FlowPicDocument v1.0` 作为唯一真相源（Single Source of Truth），由 **Zod** 统一提供运行时校验、TypeScript 类型推导与 AI 结构化提示词规范。
   - 拓扑（`nodes`、`edges`）与叙事分镜（`scenes`）彻底解耦：同一份拓扑可通过 `states`（`focus` / `context` / `dim` / `hidden`）、`overrides`（含 9→3×3 网格列数形变与卡片变体切换）与 `camera` 演化出任意数量的演示分镜。
2. **自动层次排版与正交路由引擎 (`src/engine/layout.ts`, `src/engine/router.ts`)**
   - 引入工业标准 **`@dagrejs/dagre`**（Sugiyama 分层图算法）：AI 生成或手动导入 JSON 时可直接省略 `x/y` 坐标，引擎自动计算无重叠居中排版，并支持一键智能重排与分镜镜头自动聚焦（Auto-Fit）。
   - 确定性 90° 圆角正交路径路由器，附带锚点空心圆与 60fps 沿路径流动的光点脉冲。
3. **状态机与历史栈 (`src/store/useFlowStore.ts`)**
   - **Zustand + Zundo** 提供原生的 `Ctrl+Z` / `Ctrl+Shift+Z` 撤销重做栈与本地自动持久化。
4. **AI 原生工作流与多格式导出 (`src/components/AIStudioModal.tsx`, `src/engine/exporter.ts`)**
   - 支持 **BYOK（OpenAI 兼容接口）一键直出**、**免 Key 一键复制提示词** 与 **Zod 实时校验 JSON 编辑器**。
   - 支持导出**零依赖单文件独立演示 HTML**、**`.flowpic.json` 源码** 与 **2x 高清 PNG**（`html-to-image`）。

## 本地运行

```bash
npm install
npm run dev
```

生产构建与类型检查：

```bash
npm run typecheck
npm run build
```
