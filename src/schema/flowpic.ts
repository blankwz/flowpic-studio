import { z } from 'zod';

export const PortSchema = z.enum(['top', 'bottom', 'left', 'right']);
export type PortSide = z.infer<typeof PortSchema>;

export const NodeTypeSchema = z.enum(['card', 'group', 'grid-group']);
export type NodeType = z.infer<typeof NodeTypeSchema>;

export const NodeVariantSchema = z.enum(['default', 'compact', 'vertical']);
export type NodeVariant = z.infer<typeof NodeVariantSchema>;

export const NodeAccentSchema = z.enum(['neutral', 'sky', 'emerald', 'amber', 'rose', 'violet']);
export type NodeAccent = z.infer<typeof NodeAccentSchema>;

export const NodeVisibilitySchema = z.enum(['focus', 'context', 'dim', 'hidden']);
export type NodeVisibility = z.infer<typeof NodeVisibilitySchema>;

export const GridItemSchema = z.object({
  title: z.string().min(1),
  sub: z.string().optional().default(''),
  icon: z.string().optional().default('layers'),
});
export type GridItem = z.infer<typeof GridItemSchema>;

export const FlowNodeSchema = z.object({
  id: z.string().min(1),
  type: NodeTypeSchema.default('card'),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  icon: z.string().optional().default('layers'),
  accent: NodeAccentSchema.optional().default('neutral'),
  badge: z.string().optional(),
  badgeIcon: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  cols: z.number().int().min(1).max(12).optional(),
  items: z.array(GridItemSchema).optional(),
});
export type FlowNode = z.infer<typeof FlowNodeSchema>;

export const FlowEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  fromPort: PortSchema.optional().default('bottom'),
  toPort: PortSchema.optional().default('top'),
  fromOffset: z.number().min(0.05).max(0.95).optional(),
  toOffset: z.number().min(0.05).max(0.95).optional(),
  label: z.string().optional(),
  labelX: z.number().optional(),
  labelY: z.number().optional(),
  dashed: z.boolean().optional().default(false),
  pulse: z.boolean().optional().default(true),
});
export type FlowEdge = z.infer<typeof FlowEdgeSchema>;

export const NodeOverrideSchema = z.object({
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  variant: NodeVariantSchema.optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  icon: z.string().optional(),
  cols: z.number().int().min(1).max(12).optional(),
});
export type NodeOverride = z.infer<typeof NodeOverrideSchema>;

export const CameraSchema = z.object({
  scale: z.number().min(0.4).max(2.5).default(1),
  tx: z.number().default(0),
  ty: z.number().default(0),
  autoFit: z.boolean().optional(),
});
export type Camera = z.infer<typeof CameraSchema>;

export const FlowSceneSchema = z.object({
  id: z.string().min(1),
  icon: z.string().optional().default('grid'),
  label: z.string().min(1),
  captionZh: z.string().optional().default(''),
  captionEn: z.string().optional().default(''),
  states: z.record(z.string(), NodeVisibilitySchema).default({}),
  overrides: z.record(z.string(), NodeOverrideSchema).optional(),
  extraEdges: z.array(FlowEdgeSchema).optional(),
  camera: CameraSchema.optional(),
});
export type FlowScene = z.infer<typeof FlowSceneSchema>;

export const FlowPicDocumentSchema = z.object({
  version: z.literal('1.0').optional().default('1.0'),
  title: z.string().min(1).default('FlowPic Architecture'),
  subtitle: z.string().optional().default(''),
  logo: z.string().optional().default('layers'),
  autoPlayMs: z.number().int().min(1200).max(20000).optional().default(3600),
  nodes: z.array(FlowNodeSchema).min(1),
  edges: z.array(FlowEdgeSchema).default([]),
  scenes: z.array(FlowSceneSchema).min(1),
});
export type FlowPicDocument = z.infer<typeof FlowPicDocumentSchema>;

export interface EffectiveNode extends Required<Pick<FlowNode, 'id' | 'type' | 'title' | 'x' | 'y' | 'w' | 'h'>> {
  subtitle?: string;
  icon: string;
  accent: NodeAccent;
  badge?: string;
  badgeIcon?: string;
  cols?: number;
  items?: GridItem[];
  variant: NodeVariant;
  vis: NodeVisibility;
}

export function stripMarkdownFence(raw: string): string {
  return raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

export function parseFlowPicJSON(raw: string): { ok: true; data: FlowPicDocument } | { ok: false; error: string } {
  try {
    const cleaned = stripMarkdownFence(raw);
    const parsed = JSON.parse(cleaned);
    const result = FlowPicDocumentSchema.safeParse(parsed);
    if (!result.success) {
      const issues = result.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('；');
      return { ok: false, error: `Schema 校验失败：${issues}` };
    }
    return { ok: true, data: result.data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? `JSON 解析失败：${err.message}` : 'JSON 解析失败' };
  }
}

export function buildAIPrompt(topic: string): string {
  return `请你作为资深系统架构师，为「${topic || '系统架构'}」设计一份 FlowPic v1.0 交互式分镜架构流程图。
严格只输出一个合法 JSON 代码块（不要任何额外解释文字）。

【核心规范（坐标可省略，引擎内置 Dagre 自动层次排版 + 镜头自动聚焦！）】
1. 节点类型 (type)：
   - "card"：标准服务/设备卡片（title, subtitle, icon, badge, accent 可选 neutral|sky|emerald|amber|rose|violet）
   - "group"：底层虚线安全域/网络分组框（title, icon）
   - "grid-group"：工具集/集群网格容器（title, icon, cols, items:[{title, sub, icon}]；在特写分镜可通过 overrides 切换为 cols: 3）
2. 可用图标 (icon)：
   layers, netbird, orca, forcas, linux, apple, codex, claude, gemini, opencode, kimi, mcode, dim, deepseek, pi, memory, cloud, lock, monitor, phone, workflow, server, database, grid, globe, cpu, terminal, zap, shield, box, activity, git-branch, webhook, key
3. 分镜编排 (scenes)：
   - 必须包含 4–6 个渐进式分镜，第 1 个为「全景 Overview」；
   - 每个分镜通过 states ("focus" | "context" | "dim" | "hidden") 控制聚光与弱化；
   - 每个分镜提供简洁精准的中英双语解说 (captionZh, captionEn)；
   - 若不手动指定 x/y 坐标，请直接省略 x/y，系统会自动执行 Dagre 层次排版并计算每个分镜的最佳缩放镜头！

【JSON 结构模板】
{
  "version": "1.0",
  "title": "System Architecture",
  "subtitle": "系统架构全景",
  "logo": "layers",
  "autoPlayMs": 3600,
  "nodes": [
    { "id": "client", "type": "card", "title": "Web Client", "subtitle": "客户端入口 · Entry", "icon": "monitor", "badge": "HTTPS", "accent": "sky" },
    { "id": "api", "type": "card", "title": "API Gateway", "subtitle": "网关鉴权 · Gateway", "icon": "shield", "badge": "Edge", "accent": "emerald" },
    { "id": "workers", "type": "grid-group", "title": "核心引擎 Engines", "icon": "cpu", "cols": 3, "items": [
      { "title": "Engine A", "sub": "模块 A", "icon": "zap" },
      { "title": "Engine B", "sub": "模块 B", "icon": "workflow" },
      { "title": "Engine C", "sub": "模块 C", "icon": "database" }
    ]}
  ],
  "edges": [
    { "id": "e1", "from": "client", "to": "api", "label": "请求 Request", "pulse": true },
    { "id": "e2", "from": "api", "to": "workers", "label": "调度 Dispatch", "pulse": true }
  ],
  "scenes": [
    {
      "id": "overview",
      "icon": "grid",
      "label": "全景 Overview",
      "captionZh": "一句话概括整体架构流向。",
      "captionEn": "One-sentence summary of the full architecture.",
      "states": { "client": "context", "api": "context", "workers": "context" }
    },
    {
      "id": "gateway",
      "icon": "shield",
      "label": "网关 Gateway",
      "captionZh": "聚焦网关层如何承接流量并鉴权。",
      "captionEn": "Spotlight on how the gateway authenticates and routes traffic.",
      "states": { "client": "context", "api": "focus", "workers": "dim" },
      "camera": { "autoFit": true, "scale": 1, "tx": 0, "ty": 0 }
    }
  ]
}`;
}
