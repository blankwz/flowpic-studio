import type { FlowPicDocument } from '../schema/flowpic';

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
    id: 'studio-panorama',
    name: '全景生动架构 (推荐)',
    tag: 'Studio',
    summary: '忠于真实技术架构，自动融合区域分组框 + 网格矩阵 + 可双击钻取子画布盒 + 导演分镜',
    sampleTopic: 'OpenClaw 开源 AI Agent 平台架构图',
    layoutHint: 'tb',
    rules: [
      '【忠于事实原则】严格还原目标系统的真实架构、协议端口与核心概念，严禁套用无关的通用微服务模板（例如本地单进程架构不要凭空编造 Kafka/S3/Debezium）。',
      '【高表现力组件混搭（禁止全篇普通 card）】必须同时运用至少 4 种原生组件：1) 1~2 个 group 区域分组框，并通过子节点上的 "parentId": "<groupId>" 明确归属；2) 1~2 个 grid-group 多列矩阵，将同类入口渠道或工具生态（3~6 项 items）收拢成整洁矩阵；3) 1~2 个 type: "subcanvas" 的可双击钻取子画布模块盒，且每个 subcanvas 必须内置完整的 subDoc（含 4~6 个内部节点、edges 与 2~3 个子分镜，展现内部运行机制）；4) 使用 database 表示存储、decision 表示核心路由/审批、pill 表示触发入口或终态。',
      '【视觉焦点与克制配色】全图核心枢纽节点设 accent: "sky"、borderStyle: "glow"、status: "online"；其余节点以 neutral 为基底，仅按职能点缀 emerald（执行/运行）、violet（记忆/存储）、amber（渠道/工具）、rose（安全/审批）；关键节点填写精炼 badge（如 :18789 WS、SQLite+Vec、SKILL.md）。',
      '【生动连线】同步调用用 solid + arrow，长连接/事件流/异步回调使用 animated-dash 且 pulse: true；关键连线写明简短协议或动作 label（不超过 10 字）。',
      '【电影级 5 镜导演剧本】第 1 镜为「全景总览」（全员 context），第 2~5 镜按真实请求/数据流向逐步 focus 核心链路（其余 dim，backdrop: "dim"），每镜配一句精炼专业中文解说 captionZh。',
    ],
  },
  {
    id: 'system-arch',
    name: '分布式系统架构',
    tag: 'Arch',
    summary: '接入层 → 核心服务 → 中间件 → 存储层，带安全域 group (parentId) 与可钻取核心模块',
    sampleTopic: '高并发电商订单与支付微服务架构',
    layoutHint: 'tb',
    rules: [
      '忠于主题实际技术栈，按接入层 → 业务核心层 → 中间件/异步层 → 存储层组织清晰纵向拓扑，非 group 节点控制在 8~12 个。',
      '使用 1~2 个 group 划分核心域（如「接入与网关域」「核心数据域」），域内子节点必须声明 "parentId": "<groupId>"；将 1 个最复杂的核心服务做成 type: "subcanvas" 并填充完整 subDoc（4~5 个内部节点）。',
      '同步调用用 solid + arrow，异步消息/事件流用 animated-dash + pulse: true，并在每条关键边上标注协议或动作（如 HTTPS、gRPC、MQ）。',
      '分镜 scenes 设计 5 镜：第 1 镜「全景总览」（全员 context），第 2~5 镜按请求链路逐步 focus，其余 dim（backdrop: "dim"）。',
    ],
  },
  {
    id: 'agent-workflow',
    name: '多智能体与 LLM 编排',
    tag: 'Agent',
    summary: '多端渠道矩阵 + 主控网关/编排器 + 工具/MCP 网格 + 可钻取 Agent Loop 子画布 + 记忆库',
    sampleTopic: 'OpenClaw 本地多端 AI Agent 与工具编排架构',
    layoutHint: 'tb',
    rules: [
      '必须包含：多端入口 grid-group（3~5 个具体渠道 items）、核心网关/编排器（card，accent: "sky"，borderStyle: "glow"，status: "online"）、意图/权限路由（decision）、工具与技能矩阵（grid-group，3~6 个具体工具 items）、至少 1 个 type: "subcanvas" 子画布盒（内置 Agent Loop 或 Memory 内部机制 subDoc）以及记忆/状态存储（database）。',
      '用 1~2 个 group 区分「外部接入」与「本地运行核」，子节点通过 "parentId" 归属对应分组。',
      '明确标出「工具调用」与「结果回流 / 审批门禁」的流向边，决策节点出口边必须带清晰 label（如「需工具」「直接回复」「人工审批」）。',
      '分镜 scenes 设计 5 镜：全景 → 多端接入与路由 → Agent 推理与子画布循环 → 工具/MCP 执行 → 记忆沉淀与回传。',
    ],
  },
  {
    id: 'business-flow',
    name: '核心业务与风控流程',
    tag: 'Flow',
    summary: '起止胶囊 + 条件菱形分支 + 拦截回滚虚线 + 审计落库，横向清晰推进',
    sampleTopic: '金融交易风控审核与异常拦截流程',
    layoutHint: 'lr',
    rules: [
      '入口与终态必须使用 pill 节点，所有条件判断必须使用 decision 节点，落库/审计日志使用 database 节点；复杂风控引擎可做成 subcanvas 并内置规则流水线 subDoc。',
      '每个 decision 节点至少引出 2 条带明确 label 的边（如「通过」「人工复核」「风控拦截」），异常/拒绝路径使用 accent: "rose" 与 dashed 线型。',
      '节点标题不超过 12 个字，副标题控制在 18 字以内（写清核心规则或 SLA，如「< 50ms 规则引擎」）。',
      '分镜 scenes 设计 4 镜：全局流程 → 正常主路径 → 异常拦截与降级 → 落库审计。',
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
      '按「数据源 → 采集接入 → 实时/离线计算 → 数仓分层（database）→ 数据服务与看板」从左到右逐层展开，使用 group + parentId 框出「数仓分层域」。',
      '实时流通道使用 strokeStyle: "animated-dash" 且 pulse: true；离线 T+1 批处理使用 strokeStyle: "dashed" 且 pulse: false。',
      '用 badge 字段标注关键组件技术栈（如 Flink、Kafka、ClickHouse、Iceberg、StarRocks），并用 grid-group 聚合下游 BI/告警/API 消费端。',
      '分镜 scenes 设计 4 镜：全链路总览 → 实时流通道 → 离线数仓分层 → 数据消费与告警。',
    ],
  },
  {
    id: 'subcanvas-deep',
    name: '多层可钻取总览架构',
    tag: 'Nested',
    summary: '顶层 5~7 个核心节点（含 2~3 个 subcanvas 模块盒），每个模块内置完整 subDoc 拓扑',
    sampleTopic: '企业级云原生 SaaS 平台分层全景（支持双击钻取）',
    layoutHint: 'tb',
    rules: [
      '顶层画布保持极简清晰：放置 5~7 个宏观模块，其中至少 2~3 个为 type: "subcanvas" 的模块盒，且每个 subcanvas 必须包含完整的 subDoc（内含 4~6 个子节点、edges 与至少 2 个 scenes）。',
      '顶层连线清晰表达模块间宏观契约（如「OpenAPI」「EventBus」「WebSocket」）。',
      '所有 subDoc 同样严格遵守 FlowPic v1.0 Schema（version, title, nodes, edges, scenes 齐全），坐标 x/y 可省略由引擎递归自动排版。',
      '顶层 scenes 设计 4 镜，引导观众先看全局边界，再逐个聚焦核心模块盒并提示可双击进入子画布。',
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
    'Be faithful to the real architecture of the requested subject; never invent unrelated generic components.',
    'Use FlowPic native high-impact primitives: group (with parentId on children), grid-group (items matrix), subcanvas (with rich nested subDoc), database, decision, pill, glow borders, badges, and animated-dash edges.',
  ].join('\n');
}

export function buildSkillUserPrompt(topic: string, skill: AISkillPreset, extraNotes = ''): string {
  const cleanTopic = topic.trim() || skill.sampleTopic;
  const extraBlock = extraNotes.trim() ? `\n【用户补充要求】\n${extraNotes.trim()}\n` : '';
  return `请使用内置技能「${skill.name}」为以下主题生成一份生动、专业、可直接用于技术演讲的 FlowPic v1.0 交互式架构流程图 JSON：

【主题】
${cleanTopic}
${extraBlock}
【本技能专项规则（必须严格遵守）】
${skill.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

【严格 Schema 与视觉规范】
1. 顶层字段：version ("1.0"), title, subtitle, enableScenes (true), nodes ([]), edges ([]), scenes ([])。
2. 坐标 x/y/w/h 全部省略，引擎会自动执行复合分组排版与子画布递归排版；严禁使用任何 emoji。
3. 节点 type 仅允许："card" | "decision" | "database" | "pill" | "text" | "note" | "subcanvas" | "group" | "grid-group"。
4. 分组归属：若某节点属于某个 group 分组框，务必在该节点上添加 "parentId": "<group节点的id>"；严禁在 group 节点上连线（edges 的 from/to 只连非 group 节点）。
5. 网格矩阵（grid-group）：必须包含 cols (3~5) 和 items: [{ title, sub, icon }]，用于把同类渠道/工具/客户端聚合成整洁卡片网格。
6. 子画布模块盒（subcanvas）：必须包含完整 subDoc: { version: "1.0", title, subtitle, enableScenes: true, nodes: [...], edges: [...], scenes: [...] }，让用户双击即可钻取查看内部架构。
7. 节点 accent 仅允许："neutral" | "sky" | "emerald" | "amber" | "rose" | "violet"；borderStyle 仅允许："solid" | "dashed" | "dotted" | "double" | "glow"；status 仅允许："none" | "online" | "busy" | "error" | "idle"。
8. 节点 icon 仅从以下白名单选取：${VALID_ICONS}。
9. 连线 edges 每条必须包含：id, from, to, curve ("orthogonal"|"bezier"|"straight"|"step"), strokeStyle ("solid"|"dashed"|"dotted"|"animated-dash"), markerEnd ("dot"|"arrow"|"diamond"|"none"), label (简短中文/协议), pulse (boolean)。所有 from/to 必须严格匹配非 group 的 node.id。
10. 分镜 scenes：每个分镜包含 id, label, captionZh, backdrop ("dim"|"context"|"hidden"), states (Record<nodeId, "focus"|"context"|"dim"|"hidden">), camera: { scale: 1, tx: 0, ty: 0, autoFit: true }。

【生动多形态 JSON 结构参考（含 group+parentId / grid-group / subcanvas+subDoc / database）】
{
  "version": "1.0",
  "title": "示例 AI Agent 平台架构",
  "subtitle": "本地网关 · 多端渠道 · 可钻取执行引擎",
  "enableScenes": true,
  "nodes": [
    {
      "id": "channels",
      "type": "grid-group",
      "title": "多端消息渠道",
      "icon": "message",
      "accent": "amber",
      "cols": 4,
      "items": [
        { "title": "Telegram", "sub": "Bot API", "icon": "message" },
        { "title": "Discord", "sub": "Gateway", "icon": "globe" },
        { "title": "Slack", "sub": "Socket", "icon": "webhook" },
        { "title": "WebChat", "sub": "Control UI", "icon": "monitor" }
      ]
    },
    { "id": "grp_core", "type": "group", "title": "本地主机运行核 (127.0.0.1)", "icon": "shield", "accent": "sky", "borderStyle": "dashed" },
    { "id": "gw", "type": "card", "parentId": "grp_core", "title": "统一接入网关", "subtitle": "会话路由 · 鉴权与配对", "icon": "router", "badge": "WS :18789", "accent": "sky", "borderStyle": "glow", "status": "online" },
    {
      "id": "agent_core",
      "type": "subcanvas",
      "parentId": "grp_core",
      "title": "Agent 运行时内核",
      "subtitle": "双击查看 Prompt / 推理 / 工具循环",
      "icon": "brain",
      "accent": "emerald",
      "subDoc": {
        "version": "1.0",
        "title": "Agent 运行时内部循环",
        "subtitle": "上下文装配 → 模型推理 → 工具执行",
        "enableScenes": true,
        "nodes": [
          { "id": "ctx", "type": "card", "title": "上下文装配", "subtitle": "AGENTS.md + 历史会话", "icon": "file-text", "accent": "neutral" },
          { "id": "llm", "type": "card", "title": "模型推理调用", "subtitle": "流式响应与工具决策", "icon": "cpu", "accent": "sky", "borderStyle": "glow", "status": "online" },
          { "id": "branch", "type": "decision", "title": "需要调用工具?", "subtitle": "ToolCall 路由判定", "icon": "git-branch", "accent": "amber" },
          { "id": "exec", "type": "card", "title": "沙箱工具执行", "subtitle": "Shell / 浏览器 / MCP", "icon": "terminal", "accent": "emerald" },
          { "id": "reply", "type": "pill", "title": "流式分片回传", "icon": "zap", "accent": "sky" }
        ],
        "edges": [
          { "id": "se1", "from": "ctx", "to": "llm", "label": "System+History", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true },
          { "id": "se2", "from": "llm", "to": "branch", "label": "Output", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true },
          { "id": "se3", "from": "branch", "to": "exec", "label": "需工具", "curve": "orthogonal", "strokeStyle": "animated-dash", "markerEnd": "arrow", "pulse": true },
          { "id": "se4", "from": "exec", "to": "llm", "label": "结果回流", "curve": "orthogonal", "strokeStyle": "dashed", "markerEnd": "arrow", "pulse": false },
          { "id": "se5", "from": "branch", "to": "reply", "label": "直接回答", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true }
        ],
        "scenes": [
          { "id": "ss1", "label": "循环全景", "captionZh": "Agent Runtime 在单次会话中完成上下文装配、模型决策与工具闭环。", "backdrop": "dim", "states": { "ctx": "context", "llm": "context", "branch": "context", "exec": "context", "reply": "context" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } },
          { "id": "ss2", "label": "工具闭环", "captionZh": "模型发出 ToolCall 后进入沙箱执行，并将结果回流至下一轮推理。", "backdrop": "dim", "states": { "llm": "focus", "branch": "focus", "exec": "focus" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } }
        ]
      }
    },
    { "id": "mem", "type": "database", "parentId": "grp_core", "title": "本地记忆与会话库", "subtitle": "Markdown + 向量混合检索", "icon": "database", "badge": "SQLite+Vec", "accent": "violet" }
  ],
  "edges": [
    { "id": "e1", "from": "channels", "to": "gw", "label": "统一事件接入", "curve": "orthogonal", "strokeStyle": "animated-dash", "markerEnd": "arrow", "pulse": true },
    { "id": "e2", "from": "gw", "to": "agent_core", "label": "Session 调度", "curve": "orthogonal", "strokeStyle": "solid", "markerEnd": "arrow", "pulse": true },
    { "id": "e3", "from": "agent_core", "to": "mem", "label": "混合记忆检索", "curve": "orthogonal", "strokeStyle": "dashed", "markerEnd": "arrow", "pulse": true }
  ],
  "scenes": [
    { "id": "s1", "label": "全景总览", "captionZh": "展示多端渠道经本地统一网关进入可钻取 Agent 内核与本地记忆库的整体架构。", "backdrop": "dim", "states": { "channels": "context", "grp_core": "context", "gw": "context", "agent_core": "context", "mem": "context" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } },
    { "id": "s2", "label": "网关与内核", "captionZh": "统一网关负责鉴权与会话绑定，双击 Agent 运行时内核可钻取查看内部工具循环。", "backdrop": "dim", "states": { "grp_core": "focus", "gw": "focus", "agent_core": "focus" }, "camera": { "scale": 1, "tx": 0, "ty": 0, "autoFit": true } }
  ]
}

请直接输出最终完整 JSON，不要包含任何多余说明文字。`;
}

export function buildRefineUserPrompt(instruction: string, currentDoc: FlowPicDocument, skill: AISkillPreset): string {
  // Strip verbose x/y/w/h coordinates to keep context compact so AI focuses on architecture edits
  const compactDoc = {
    title: currentDoc.title,
    subtitle: currentDoc.subtitle,
    enableScenes: currentDoc.enableScenes,
    nodes: currentDoc.nodes.map(({ x: _x, y: _y, w: _w, h: _h, ...rest }) => rest),
    edges: currentDoc.edges.map(({ labelX: _lx, labelY: _ly, ...rest }) => rest),
    scenes: currentDoc.scenes,
  };
  return `请基于以下「当前已有 FlowPic v1.0 架构图 JSON」，严格按照用户的修改指令进行增量优化与重构（参考技能「${skill.name}」的视觉与组件规范）：

【用户的修改指令】
${instruction.trim() || '优化整体层次结构，增加分组域与可双击钻取的子画布模块盒，并完善分镜解说'}

【当前画布 JSON】
${JSON.stringify(compactDoc)}

【增量修改规则】
1. 保留原画布中未被要求删除的核心节点、ID 与连线语义；按用户要求新增/替换/拆分子画布（subcanvas + subDoc）、聚合网格矩阵（grid-group）、补充区域分组（group + parentId）或完善分镜（scenes）。
2. 所有坐标 x/y/w/h 均可省略，引擎会自动执行复合分组排版与子画布递归排版。
3. 严格输出一份完整合法的 FlowPic v1.0 JSON，不要任何额外解释文字或 emoji。`;
}
