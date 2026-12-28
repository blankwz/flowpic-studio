import { z } from 'zod';

export const PortSchema = z.enum(['top', 'bottom', 'left', 'right']);
export type PortSide = z.infer<typeof PortSchema>;

export const NodeTypeSchema = z.enum([
  'card',
  'group',
  'grid-group',
  'decision',
  'database',
  'note',
  'pill',
  'text',
  'image',
  'subcanvas',
]);
export type NodeType = z.infer<typeof NodeTypeSchema>;

export const NodeVariantSchema = z.enum(['default', 'compact', 'vertical']);
export type NodeVariant = z.infer<typeof NodeVariantSchema>;

export const NodeAccentSchema = z.enum(['neutral', 'sky', 'emerald', 'amber', 'rose', 'violet']);
export type NodeAccent = z.infer<typeof NodeAccentSchema>;

export const BorderStyleSchema = z.enum(['solid', 'dashed', 'dotted', 'double', 'glow']);
export type BorderStyle = z.infer<typeof BorderStyleSchema>;

export const NodeStatusSchema = z.enum(['none', 'online', 'busy', 'error', 'idle']);
export type NodeStatus = z.infer<typeof NodeStatusSchema>;

export const EdgeCurveSchema = z.enum(['orthogonal', 'bezier', 'straight', 'step']);
export type EdgeCurve = z.infer<typeof EdgeCurveSchema>;

export const EdgeStrokeStyleSchema = z.enum(['solid', 'dashed', 'dotted', 'animated-dash']);
export type EdgeStrokeStyle = z.infer<typeof EdgeStrokeStyleSchema>;

export const EdgeMarkerSchema = z.enum(['dot', 'arrow', 'diamond', 'none']);
export type EdgeMarker = z.infer<typeof EdgeMarkerSchema>;

export const NodeVisibilitySchema = z.enum(['focus', 'context', 'dim', 'hidden']);
export type NodeVisibility = z.infer<typeof NodeVisibilitySchema>;

export const GridItemSchema = z.object({
  title: z.string().min(1),
  sub: z.string().optional(),
  icon: z.string().optional(),
});
export type GridItem = z.infer<typeof GridItemSchema>;

export const FlowEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  fromPort: PortSchema.optional(),
  toPort: PortSchema.optional(),
  fromOffset: z.number().min(0.05).max(0.95).optional(),
  toOffset: z.number().min(0.05).max(0.95).optional(),
  label: z.string().optional(),
  labelX: z.number().optional(),
  labelY: z.number().optional(),
  dashed: z.boolean().optional(),
  strokeStyle: EdgeStrokeStyleSchema.optional(),
  curve: EdgeCurveSchema.optional(),
  markerStart: EdgeMarkerSchema.optional(),
  markerEnd: EdgeMarkerSchema.optional(),
  color: NodeAccentSchema.optional(),
  strokeWidth: z.number().min(1).max(4).optional(),
  pulse: z.boolean().optional(),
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

export const SceneBackdropSchema = z.enum(['dim', 'context', 'hidden']);
export type SceneBackdrop = z.infer<typeof SceneBackdropSchema>;

export const FlowSceneSchema = z.object({
  id: z.string().min(1),
  icon: z.string().optional(),
  label: z.string().min(1),
  captionZh: z.string().optional(),
  captionEn: z.string().optional(),
  backdrop: SceneBackdropSchema.optional(),
  states: z.record(z.string(), NodeVisibilitySchema).default({}),
  overrides: z.record(z.string(), NodeOverrideSchema).optional(),
  extraEdges: z.array(FlowEdgeSchema).optional(),
  camera: CameraSchema.optional(),
});
export type FlowScene = z.infer<typeof FlowSceneSchema>;

export interface FlowNode {
  id: string;
  type: NodeType;
  title: string;
  subtitle?: string;
  icon?: string;
  accent?: NodeAccent;
  borderStyle?: BorderStyle;
  status?: NodeStatus;
  badge?: string;
  badgeIcon?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  cols?: number;
  items?: GridItem[];
  imageUrl?: string;
  imageFit?: 'cover' | 'contain';
  fontSize?: number;
  locked?: boolean;
  subDoc?: FlowPicDocument;
}

export interface FlowPicDocument {
  version?: '1.0';
  title: string;
  subtitle?: string;
  logo?: string;
  autoPlayMs?: number;
  enableScenes?: boolean;
  nodes: FlowNode[];
  edges: FlowEdge[];
  scenes: FlowScene[];
}

export const FlowNodeSchema: z.ZodType<FlowNode, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    type: NodeTypeSchema.default('card'),
    title: z.string().min(1),
    subtitle: z.string().optional(),
    icon: z.string().optional(),
    accent: NodeAccentSchema.optional(),
    borderStyle: BorderStyleSchema.optional(),
    status: NodeStatusSchema.optional(),
    badge: z.string().optional(),
    badgeIcon: z.string().optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    w: z.number().positive().optional(),
    h: z.number().positive().optional(),
    cols: z.number().int().min(1).max(12).optional(),
    items: z.array(GridItemSchema).optional(),
    imageUrl: z.string().optional(),
    imageFit: z.enum(['cover', 'contain']).optional(),
    fontSize: z.number().min(10).max(72).optional(),
    locked: z.boolean().optional(),
    subDoc: FlowPicDocumentSchema.optional(),
  })
);

export const FlowPicDocumentSchema: z.ZodType<FlowPicDocument, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.object({
    version: z.literal('1.0').optional().default('1.0'),
    title: z.string().min(1).default('FlowPic Architecture'),
    subtitle: z.string().optional(),
    logo: z.string().optional(),
    autoPlayMs: z.number().int().min(1200).max(20000).optional(),
    enableScenes: z.boolean().optional(),
    nodes: z.array(FlowNodeSchema).min(1),
    edges: z.array(FlowEdgeSchema).default([]),
    scenes: z.array(FlowSceneSchema).min(1),
  })
);

export interface EffectiveNode extends Required<Pick<FlowNode, 'id' | 'type' | 'title' | 'x' | 'y' | 'w' | 'h'>> {
  subtitle?: string;
  icon: string;
  accent: NodeAccent;
  borderStyle: BorderStyle;
  status: NodeStatus;
  badge?: string;
  badgeIcon?: string;
  cols?: number;
  items?: GridItem[];
  imageUrl?: string;
  imageFit?: 'cover' | 'contain';
  fontSize?: number;
  locked?: boolean;
  subDoc?: FlowPicDocument;
  variant: NodeVariant;
  vis: NodeVisibility;
}

export function stripMarkdownFence(raw: string): string {
  let s = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  return s;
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
   - "card"：标准服务/设备卡片（title, subtitle, icon, badge, accent, borderStyle, status）
   - "decision"：条件分支节点
   - "database"：存储/数据库叠层卡片
   - "pill"：胶囊起止/事件触发节点
   - "text"：纯文字标题/说明（fontSize 可选 13/18/26/36）
   - "note"：说明批注卡片
   - "image"：图片节点（imageUrl）
   - "subcanvas"：可双击钻取进入的子画布模块盒（含嵌套 subDoc）
   - "group"：底层区域/安全域分组框
   - "grid-group"：工具集/集群网格容器（cols, items:[{title, sub, icon}]）
2. 颜色 accent 默认 neutral（极简暗黑），可选 sky, emerald, amber, rose, violet；边框 borderStyle 可选 solid, dashed, dotted, double, glow。
3. 连线 edges 支持：curve (orthogonal|bezier|straight|step), strokeStyle (solid|dashed|dotted|animated-dash), markerEnd (dot|arrow|diamond|none), label, pulse。
4. 分镜编排 (scenes)：设计 4–6 个渐进式分镜，第 1 个为「全景 Overview」，通过 states ("focus"|"context"|"dim"|"hidden") 与双语解说 (captionZh, captionEn) 讲清逻辑。`;
}
