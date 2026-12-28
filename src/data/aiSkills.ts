export interface AISkillPreset {
  id: string;
  name: string;
  tag: string;
  summary: string;
  sampleTopic: string;
  layoutHint: 'tb' | 'lr';
  rules: string[];
}

export const AI_SKILLS: AISkillPreset[] = [
  {
    id: 'system-arch',
    name: '分布式系统架构',
    tag: 'Arch',
    summary: '客户端接入 → 网关鉴权 → 微服务集群 → 缓存/消息/数据库，带安全域分组与请求链路分镜',
    sampleTopic: '高并发电商订单与支付微服务架构',
    layoutHint: 'tb',
    rules: [
      '严格按 4 层纵向拓扑组织：接入层（用户/网关）→ 业务服务层（核心微服务）→ 中间件层（MQ/缓存/调度）→ 存储层（database 节点）。',
      '使用 1~2 个 group 节点划分核心区域（例如「DMZ 接入域」「核心数据域」），非 group 节点数量控制在 9~13 个。',
      '同步调用用 solid + arrow，异步消息/事件推送用 animated-dash 或 dashed，并在每条关键边上写明协议或动作（如 HTTPS、gRPC、Kafka、CDC）。',
      '分镜 scenes 设计 5 镜：第 1 镜为「全景总览」（全员 context），第 2~5 镜按请求全链路逐步 focus 对应节点，其余设为 dim（backdrop: "dim"）。',
    ],
  },
  {
    id: 'agent-workflow',
    name: '多智能体与 LLM 编排',
    tag: 'Agent',
    summary: 'Planner / Orchestrator / MCP 工具矩阵 / RAG 记忆 / 人工审批闭环',
    sampleTopic: '本地多端 AI Agent 与 MCP 工具编排平台',
    layoutHint: 'tb',
    rules: [
      '必须包含：触发入口（pill）、主控编排器（card，accent: "sky"，borderStyle: "glow"）、意图/路由判断（decision）、工具矩阵（grid-group，含 3~6 个具体工具 items）以及记忆/向量存储（database）。',
      '明确标出「工具调用」与「结果回流 / 重试」的闭环边，决策节点出口边必须带清晰 label（如「需工具」「直接回答」「高危需审批」）。',
      '使用 icon 中的 bot、brain、workflow、terminal、database、shield、webhook 精准匹配角色，严禁编造不存在的图标名。',
      '分镜 scenes 设计 4~5 镜：全景 → 任务规划与路由 → MCP 工具执行 → 记忆沉淀与结果输出。',
    ],
  },
  {
    id: 'business-flow',
    name: '核心业务与风控流程',
    tag: 'Flow',
    summary: '起止胶囊 + 条件菱形分支 + 拦截回滚虚线 + 审计落库，清晰呈现状态流转',
    sampleTopic: '金融交易风控审核与异常拦截流程',
    layoutHint: 'lr',
    rules: [
      '入口与终态必须使用 pill 节点，所有条件判断必须使用 decision 节点，落库/审计日志使用 database 节点。',
      '每个 decision 节点至少引出 2 条带明确 label 的边（如「通过」「人工复核」「风控拦截」），异常/拒绝路径使用 accent: "rose" 与 dashed 线型。',
      '节点标题不超过 12 个字，副标题控制在 18 字以内（写清核心规则或 SLA，如「< 50ms 规则引擎」）。',
      '分镜 scenes 设计 4 镜：全局流程 → 正常主路径（focus 正向节点）→ 异常拦截与降级（focus 异常分支）→ 落库审计。',
    ],
  },
  {
    id: 'data-pipeline',
    name: '数据链路与实时数仓',
    tag: 'Data',
    summary: '业务源库 → CDC 采集 → 流批计算 → ODS/DWD/ADS 分层 → 指标与 BI',
    sampleTopic: '实时点击流与交易数仓 Lakehouse 架构',
    layoutHint: 'lr',
    rules: [
      '按「数据源 → 采集接入 → 实时/离线计算 → 数仓分层（database）→ 数据服务与看板」从左到右逐层展开。',
      '实时流通道使用 strokeStyle: "animated-dash" 且 pulse: true；离线 T+1 批处理使用 strokeStyle: "dashed" 且 pulse: false。',
      '用 badge 字段标注关键组件技术栈（如 Flink、Kafka、ClickHouse、Iceberg、StarRocks）。',
      '分镜 scenes 设计 4 镜：全链路总览 → 实时流通道 → 离线数仓分层 → 数据消费与告警。',
    ],
  },
  {
    id: 'state-lifecycle',
    name: '状态机与生命周期',
    tag: 'State',
    summary: '初态 → 中间态 → 终态，边上严格标注触发事件、守卫条件与回滚路径',
    sampleTopic: '工单与审批流完整状态机设计',
    layoutHint: 'lr',
    rules: [
      '初态与终态用 pill，中间状态用 card，分支判定用 decision；全图聚焦单一核心实体的状态变迁。',
      '每一条边都必须有简短的 label 标明触发事件（如「提交」「驳回」「超时关闭」「重新打开」），禁止无标签连线。',
      '用 accent 区分状态语义：neutral 常规态、sky 进行中、emerald 成功终态、amber 待处理、rose 异常/取消。',
      '分镜 scenes 设计 4 镜：完整状态图 → 正向主生命周期 → 驳回与重试环路 → 异常终态。',
    ],
  },
  {
    id: 'subcanvas-deep',
    name: '多层可钻取总览架构',
    tag: 'Nested',
    summary: '顶层 4~6 个 subcanvas 模块盒 + 每个模块内置完整 subDoc 内部拓扑',
    sampleTopic: '企业级云原生 SaaS 平台分层全景（支持双击钻取）',
    layoutHint: 'tb',
    rules: [
      '顶层画布保持极简：只放 4~6 个核心模块，其中至少 2 个为 type: "subcanvas" 的模块盒，并且每个 subcanvas 必须包含完整的 subDoc（内含 3~5 个子节点、edges 与至少 1 个 scene）。',
      '顶层连线清晰表达模块间宏观契约（如「OpenAPI」「EventBus」「SQL/RPC」）。',
      '所有 subDoc 同样严格遵守 FlowPic v1.0 Schema（version, title, nodes, edges, scenes 齐全）。',
      '顶层 scenes 设计 3~4 镜，引导观众先看全局边界，再提示可双击模块盒进入内部子画布。',
    ],
  },
];

const VALID_ICONS =
  'server, database, cloud, shield, lock, key, cpu, bot, brain, workflow, git-branch, git-merge, globe, network, router, wifi, terminal, code, layers, layout-grid, box, package, hard-drive, activity, gauge, flame, zap, bell, mail, message, monitor, smartphone, user, users, search, file-text, folder, clock, check, alert, webhook, docker, linux, apple';

export function buildSkillSystemPrompt(skill: AISkillPreset): string {
  return [
    'You are a Principal Systems Architect & FlowPic Studio v1.0 JSON compiler.',
    `Active Skill: ${skill.name} (${skill.id}).`,
    'Output ONLY one raw valid JSON object (no markdown fences, no commentary, no <think> block, no emojis).',
    'Follow the FlowPic v1.0 schema strictly so Zod validation passes on the first try.',
  ].join('\n');
}

export function buildSkillUserPrompt(topic: string, skill: AISkillPreset, extraNotes = ''): string {
  const cleanTopic = topic.trim() || skill.sampleTopic;
  const extraBlock = extraNotes.trim() ? `\n【用户补充要求】\n${extraNotes.trim()}\n` : '';
  return `请使用内置技能「${skill.name}」为以下主题生成一份高质量 FlowPic v1.0 交互式架构流程图 JSON：

【主题】
${cleanTopic}
${extraBlock}
【本技能专项规则（必须严格遵守）】
${skill.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

【严格 Schema 与视觉规范】
1. 顶层字段：version ("1.0"), title, subtitle, enableScenes (true), nodes ([]), edges ([]), scenes ([])。
2. 坐标 x/y/w/h 可全部省略，引擎会自动执行智能层次排版与端口优化；严禁使用任何 emoji。
3. 节点 type 仅允许："card" | "decision" | "database" | "pill" | "text" | "note" | "subcanvas" | "group" | "grid-group"。
4. 节点 accent 仅允许："neutral" | "sky" | "emerald" | "amber" | "rose" | "violet"（保持克制，主色以 neutral 为底，仅对关键节点点缀彩色）。
5. 节点 borderStyle 仅允许："solid" | "dashed" | "dotted" | "double" | "glow"；status 仅允许："none" | "online" | "busy" | "error" | "idle"。
6. 节点 icon 仅从以下白名单选取：${VALID_ICONS}。
7. 连线 edges 每条必须包含：id, from, to, curve ("orthogonal"|"bezier"|"straight"|"step"), strokeStyle ("solid"|"dashed"|"dotted"|"animated-dash"), markerEnd ("dot"|"arrow"|"diamond"|"none"), label (可选简短中文), pulse (boolean)。所有 from/to 必须严格匹配已存在的 node.id。
8. 分镜 scenes：每个分镜包含 id, label, captionZh, backdrop ("dim"|"context"|"hidden"), states (Record<nodeId, "focus"|"context"|"dim"|"hidden">), camera: { scale: 1, tx: 0, ty: 0, autoFit: true }。

【最小合法 JSON 结构参考】
{
  "version": "1.0",
  "title": "示例系统架构",
  "subtitle": "核心请求与数据流转",
  "enableScenes": true,
  "nodes": [
    { "id": "entry", "type": "pill", "title": "用户请求", "icon": "globe", "accent": "neutral" },
    { "id": "gw", "type": "card", "title": "API 网关", "subtitle": "限流与鉴权", "icon": "shield", "badge": "HTTPS", "accent": "sky", "status": "online" },
    { "id": "db", "type": "database", "title": "主数据库", "subtitle": "订单持久化", "icon": "database", "badge": "PostgreSQL", "accent": "emerald" }
  ],
  "edges": [
    { "id": "e1", "from": "entry", "to": "gw", "label": "HTTPS", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true },
    { "id": "e2", "from": "gw", "to": "db", "label": "SQL", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true }
  ],
  "scenes": [
    { "id": "s1", "label": "全景总览", "captionZh": "展示请求从网关到主库的完整链路。", "backdrop": "dim", "states": { "entry": "context", "gw": "context", "db": "context" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } },
    { "id": "s2", "label": "网关鉴权", "captionZh": "所有外部流量先经 API 网关统一鉴权与限流。", "backdrop": "dim", "states": { "entry": "focus", "gw": "focus", "db": "dim" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } }
  ]
}

请直接输出最终完整 JSON，不要包含任何多余说明文字。`;
}
