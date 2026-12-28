import type { FlowPicDocument } from '../schema/flowpic';

export type PresetKey = 'personal' | 'multiagent' | 'rag' | 'microservices' | 'cicd' | 'homelab' | 'blank';

export interface PresetMeta {
  key: PresetKey;
  title: string;
  category: string;
  desc: string;
  meta: string;
  factory: () => FlowPicDocument;
}

export function createPersonalAgentStackPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'Personal Agent Stack',
    subtitle: '个人智能体栈',
    logo: 'layers',
    autoPlayMs: 3600,
    nodes: [
      { id: 'netbird', type: 'card', title: 'NetBird', subtitle: '控制平面与中继 · Control plane & relay', icon: 'netbird', accent: 'neutral', badge: '云端 Cloud', badgeIcon: 'cloud', x: 462, y: 18, w: 356, h: 64 },
      { id: 'overlay', type: 'group', title: '加密专网 Network overlay', icon: 'lock', accent: 'neutral', x: 78, y: 108, w: 1124, h: 452 },
      { id: 'forcas', type: 'card', title: 'Forcas', subtitle: '办公桌面端 · Mac desktop', icon: 'forcas', accent: 'neutral', badgeIcon: 'monitor', x: 278, y: 132, w: 248, h: 62 },
      { id: 'orca-app', type: 'card', title: 'Orca Official App', subtitle: '移动端 · Mobile', icon: 'orca', accent: 'neutral', badgeIcon: 'phone', x: 754, y: 132, w: 248, h: 62 },
      { id: 'orca-server', type: 'card', title: 'Orca Server', subtitle: '会话编排 · Session orchestration', icon: 'orca', accent: 'neutral', badgeIcon: 'workflow', x: 504, y: 226, w: 272, h: 62 },
      { id: 'worker-96', type: 'card', title: '96 GB RAM', subtitle: 'orca-remote · 工作机 Worker', icon: 'linux', accent: 'neutral', badge: 'Linux', x: 186, y: 314, w: 256, h: 66 },
      { id: 'controller-m4', type: 'card', title: 'M4 Max · 128 GB', subtitle: '主控机 Controller', icon: 'apple', accent: 'neutral', badge: 'macOS', x: 512, y: 314, w: 256, h: 66 },
      { id: 'worker-64', type: 'card', title: '64 GB RAM', subtitle: 'orca-remote · 工作机 Worker', icon: 'linux', accent: 'neutral', badge: 'Linux', x: 838, y: 314, w: 256, h: 66 },
      {
        id: 'harnesses', type: 'grid-group', title: '智能体工具 Agent harnesses', icon: 'terminal', accent: 'neutral', x: 100, y: 398, w: 1080, h: 112, cols: 9,
        items: [
          { title: 'Codex', sub: 'OpenAI 编程助手', icon: 'codex' },
          { title: 'Claude Code', sub: 'Claude 编程助手', icon: 'claude' },
          { title: 'Gemini', sub: '谷歌编程助手', icon: 'gemini' },
          { title: 'OpenCode', sub: '开源编程助手', icon: 'opencode' },
          { title: 'Kimi Code', sub: '月之暗面编程助手', icon: 'kimi' },
          { title: 'M Code', sub: 'MiniMax 编程助手', icon: 'mcode' },
          { title: 'Dim Agent', sub: 'Dim 智能体', icon: 'dim' },
          { title: 'DeepSeek Harness', sub: '深度求索智能体', icon: 'deepseek' },
          { title: 'Pi Agent', sub: 'Pi 智能体', icon: 'pi' },
        ],
      },
      { id: 'memory', type: 'card', title: 'Nowledge Mem', subtitle: '共享记忆 · Shared memory', icon: 'memory', accent: 'neutral', badge: '独立虚拟机 Dedicated VM', badgeIcon: 'server', x: 456, y: 528, w: 368, h: 62 },
    ],
    edges: [
      { id: 'e-netbird-overlay', from: 'netbird', to: 'overlay', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
      { id: 'e-forcas-server', from: 'forcas', to: 'orca-server', fromPort: 'bottom', toPort: 'top', toOffset: 0.25, label: '指令 Commands', labelX: 640, labelY: 207, dashed: false, pulse: true },
      { id: 'e-app-server', from: 'orca-app', to: 'orca-server', fromPort: 'bottom', toPort: 'top', toOffset: 0.75, dashed: false, pulse: true },
      { id: 'e-server-w96', from: 'orca-server', to: 'worker-96', fromPort: 'bottom', fromOffset: 0.2, toPort: 'top', dashed: false, pulse: true },
      { id: 'e-server-m4', from: 'orca-server', to: 'controller-m4', fromPort: 'bottom', fromOffset: 0.5, toPort: 'top', label: '调度 Dispatch', labelX: 685, labelY: 300, dashed: false, pulse: true },
      { id: 'e-server-w64', from: 'orca-server', to: 'worker-64', fromPort: 'bottom', fromOffset: 0.8, toPort: 'top', dashed: false, pulse: true },
      { id: 'e-w96-h', from: 'worker-96', to: 'harnesses', fromPort: 'bottom', toPort: 'top', toOffset: 0.2, dashed: false, pulse: true },
      { id: 'e-m4-h', from: 'controller-m4', to: 'harnesses', fromPort: 'bottom', toPort: 'top', toOffset: 0.5, dashed: false, pulse: true },
      { id: 'e-w64-h', from: 'worker-64', to: 'harnesses', fromPort: 'bottom', toPort: 'top', toOffset: 0.8, dashed: false, pulse: true },
      { id: 'e-h-mem-read', from: 'memory', to: 'harnesses', fromPort: 'top', fromOffset: 0.35, toPort: 'bottom', toOffset: 0.44, label: '↑ 读取 Read', labelX: 540, labelY: 518, dashed: false, pulse: true },
      { id: 'e-h-mem-write', from: 'harnesses', to: 'memory', fromPort: 'bottom', fromOffset: 0.56, toPort: 'top', toOffset: 0.65, label: '↓ 写入 Write', labelX: 735, labelY: 518, dashed: false, pulse: true },
    ],
    scenes: [
      {
        id: 'overview', icon: 'grid', label: '全景 Overview',
        captionZh: '我从 Mac 或手机发出指令，Orca 调度三台开发机上的九款智能体工具，它们共用一份记忆。',
        captionEn: 'I send commands from my Mac or phone. Orca coordinates nine agent harnesses across three machines with shared memory.',
        states: { netbird: 'context', overlay: 'context', forcas: 'context', 'orca-app': 'context', 'orca-server': 'context', 'worker-96': 'context', 'controller-m4': 'context', 'worker-64': 'context', harnesses: 'context', memory: 'context' },
        camera: { scale: 0.96, tx: 0, ty: -12 },
      },
      {
        id: 'network', icon: 'globe', label: '专网 Network',
        captionZh: 'NetBird 把手机、三台开发机和记忆虚拟机连入加密专网，云端管理连接，必要时中继流量。',
        captionEn: 'NetBird links my phone, three computers and the memory VM. The cloud holds the control plane and an on-demand relay.',
        states: { netbird: 'focus', overlay: 'focus', 'orca-app': 'context', 'worker-96': 'context', 'controller-m4': 'context', 'worker-64': 'context', memory: 'context', forcas: 'hidden', 'orca-server': 'hidden', harnesses: 'hidden' },
        overrides: {
          netbird: { x: 452, y: 118, w: 376, h: 66 },
          overlay: { x: 304, y: 230, w: 672, h: 162 },
          'orca-app': { x: 326, y: 274, w: 116, h: 96, variant: 'vertical', title: '手机 · Phone', subtitle: 'Orca', icon: 'phone' },
          'worker-96': { x: 454, y: 274, w: 116, h: 96, variant: 'vertical', title: '96 GB', subtitle: '工作机 · Worker' },
          'controller-m4': { x: 582, y: 274, w: 116, h: 96, variant: 'vertical', title: 'M4 Max', subtitle: '主控机 · Controller' },
          'worker-64': { x: 710, y: 274, w: 116, h: 96, variant: 'vertical', title: '64 GB', subtitle: '工作机 · Worker' },
          memory: { x: 838, y: 274, w: 116, h: 96, variant: 'vertical', title: '记忆 · Mem', subtitle: 'Mem VM', icon: 'server' },
        },
        extraEdges: [
          { id: 'ex-n-p', from: 'netbird', to: 'orca-app', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
          { id: 'ex-n-w96', from: 'netbird', to: 'worker-96', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
          { id: 'ex-n-m4', from: 'netbird', to: 'controller-m4', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
          { id: 'ex-n-w64', from: 'netbird', to: 'worker-64', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
          { id: 'ex-n-mem', from: 'netbird', to: 'memory', fromPort: 'bottom', toPort: 'top', dashed: false, pulse: true },
        ],
        camera: { scale: 1.15, tx: 0, ty: 24 },
      },
      {
        id: 'clients', icon: 'monitor', label: '客户端 Clients',
        captionZh: '在办公室，我用自己开发的 Forcas。外出时，我用手机上的 Orca 官方应用连接已配对的 M4 Max。',
        captionEn: 'At my desk I use Forcas, the Mac client I built. On the go I use the official Orca app paired with Orca on my M4 Max.',
        states: { netbird: 'dim', forcas: 'focus', 'orca-app': 'focus', 'orca-server': 'context', overlay: 'hidden', 'worker-96': 'hidden', 'controller-m4': 'hidden', 'worker-64': 'hidden', harnesses: 'hidden', memory: 'hidden' },
        overrides: {
          netbird: { x: 462, y: 66, w: 356, h: 64 },
          forcas: { x: 240, y: 174, w: 266, h: 66 },
          'orca-app': { x: 774, y: 174, w: 266, h: 66 },
          'orca-server': { x: 486, y: 298, w: 308, h: 66 },
        },
        camera: { scale: 1.18, tx: 0, ty: 18 },
      },
      {
        id: 'orchestration', icon: 'workflow', label: '编排 Orchestration',
        captionZh: 'Orca Server 在 M4 Max 上管理会话，把任务分派给本机或两台 Linux 工作机上的智能体。',
        captionEn: 'Orca Server manages sessions on my M4 Max and dispatches tasks to agents on the Mac or either Linux worker.',
        states: { forcas: 'context', 'orca-app': 'context', 'orca-server': 'focus', 'worker-96': 'context', 'controller-m4': 'context', 'worker-64': 'context', netbird: 'hidden', overlay: 'hidden', harnesses: 'hidden', memory: 'hidden' },
        overrides: {
          forcas: { x: 298, y: 114, w: 244, h: 58 },
          'orca-app': { x: 738, y: 114, w: 244, h: 58 },
          'orca-server': { x: 482, y: 222, w: 316, h: 68 },
          'worker-96': { x: 292, y: 354, w: 200, h: 42, variant: 'compact', title: 'Linux · 96 GB' },
          'controller-m4': { x: 540, y: 354, w: 200, h: 42, variant: 'compact', title: 'M4 Max · 128 GB' },
          'worker-64': { x: 788, y: 354, w: 200, h: 42, variant: 'compact', title: 'Linux · 64 GB' },
        },
        camera: { scale: 1.16, tx: 0, ty: 10 },
      },
      {
        id: 'compute', icon: 'cpu', label: '算力 Compute',
        captionZh: '128 GB 的 M4 Max 是主控机，也运行本地会话。两台 Linux 开发机通过 orca-remote 接收任务。',
        captionEn: 'The 128 GB M4 Max controls the fleet and runs local agents. Two Linux workers accept jobs through orca-remote.',
        states: { forcas: 'dim', 'orca-app': 'dim', 'orca-server': 'context', 'worker-96': 'focus', 'controller-m4': 'focus', 'worker-64': 'focus', harnesses: 'context', netbird: 'hidden', overlay: 'hidden', memory: 'hidden' },
        overrides: {
          forcas: { x: 278, y: 40, w: 248, h: 56 },
          'orca-app': { x: 754, y: 40, w: 248, h: 56 },
          'orca-server': { x: 504, y: 138, w: 272, h: 60 },
          'worker-96': { x: 186, y: 254, w: 256, h: 66 },
          'controller-m4': { x: 512, y: 254, w: 256, h: 66 },
          'worker-64': { x: 838, y: 254, w: 256, h: 66 },
          harnesses: { x: 250, y: 374, w: 780, h: 44, variant: 'compact' },
        },
        camera: { scale: 1.08, tx: 0, ty: 16 },
      },
      {
        id: 'harnesses', icon: 'terminal', label: '工具 Harnesses',
        captionZh: '我选定机器和工具，Orca 就在那台机器上启动智能体。九款工具都能读写同一份记忆。',
        captionEn: 'I select a machine and a harness. Orca starts the agent there. All nine harnesses can read and write the same memory.',
        states: { 'worker-96': 'context', 'controller-m4': 'context', 'worker-64': 'context', harnesses: 'focus', memory: 'context', netbird: 'hidden', overlay: 'hidden', forcas: 'hidden', 'orca-app': 'hidden', 'orca-server': 'hidden' },
        overrides: {
          'worker-96': { x: 318, y: 66, w: 190, h: 40, variant: 'compact', title: 'Linux · 96 GB' },
          'controller-m4': { x: 545, y: 66, w: 190, h: 40, variant: 'compact', title: 'M4 Max · 128 GB' },
          'worker-64': { x: 772, y: 66, w: 190, h: 40, variant: 'compact', title: 'Linux · 64 GB' },
          harnesses: { x: 276, y: 138, w: 728, h: 250, cols: 3 },
          memory: { x: 456, y: 446, w: 368, h: 62 },
        },
        camera: { scale: 1.05, tx: 0, ty: 4 },
      },
      {
        id: 'memory', icon: 'database', label: '记忆 Memory',
        captionZh: 'Nowledge Mem 运行在独立虚拟机上。智能体写入的结论，换台机器或换个工具也能读回。',
        captionEn: 'Nowledge Mem runs on a dedicated VM. An agent can retrieve decisions saved by another harness on another machine.',
        states: { harnesses: 'context', memory: 'focus', netbird: 'hidden', overlay: 'hidden', forcas: 'hidden', 'orca-app': 'hidden', 'orca-server': 'hidden', 'worker-96': 'hidden', 'controller-m4': 'hidden', 'worker-64': 'hidden' },
        overrides: {
          harnesses: { x: 440, y: 158, w: 400, h: 52, variant: 'compact' },
          memory: { x: 410, y: 300, w: 460, h: 74 },
        },
        camera: { scale: 1.24, tx: 0, ty: 18 },
      },
    ],
  };
}

export function createRAGPipelinePreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'Enterprise AI RAG Pipeline',
    subtitle: '企业级检索增强生成架构',
    logo: 'zap',
    autoPlayMs: 3600,
    nodes: [
      { id: 'user', type: 'card', title: 'Web / App Client', subtitle: '用户提问与多模态输入', icon: 'monitor', accent: 'sky', badge: 'HTTPS', x: 470, y: 24, w: 340, h: 62 },
      { id: 'vpc', type: 'group', title: '私有云安全区 Private VPC', icon: 'shield', accent: 'neutral', x: 140, y: 118, w: 1000, h: 420 },
      { id: 'gateway', type: 'card', title: 'AI API Gateway', subtitle: '鉴权 · 限流 · Prompt 防护', icon: 'shield', accent: 'emerald', badge: 'Edge', x: 480, y: 146, w: 320, h: 62 },
      { id: 'router', type: 'card', title: 'Intent Router', subtitle: '意图分类与查询改写', icon: 'workflow', accent: 'violet', x: 220, y: 252, w: 260, h: 62 },
      { id: 'retriever', type: 'card', title: 'Hybrid Retriever', subtitle: '向量召回 + BM25 重排', icon: 'database', accent: 'amber', badge: 'Top-K', x: 800, y: 252, w: 260, h: 62 },
      {
        id: 'models', type: 'grid-group', title: '多模型推理路由 Model Fleet', icon: 'cpu', accent: 'neutral',
        x: 240, y: 356, w: 800, h: 104, cols: 3,
        items: [
          { title: 'Gemini 2.5 Pro', sub: '长上下文深度推理', icon: 'gemini' },
          { title: 'Claude Sonnet', sub: '代码与结构化输出', icon: 'claude' },
          { title: 'DeepSeek R1', sub: '低成本私有部署', icon: 'deepseek' },
        ],
      },
      { id: 'obs', type: 'card', title: 'Observability & Eval', subtitle: '链路追踪 · 幻觉评测 · 成本监控', icon: 'memory', accent: 'emerald', badge: 'Telemetry', x: 460, y: 492, w: 360, h: 58 },
    ],
    edges: [
      { id: 'r1', from: 'user', to: 'gateway', fromPort: 'bottom', toPort: 'top', label: '请求 Query', dashed: false, pulse: true },
      { id: 'r2', from: 'gateway', to: 'router', fromPort: 'bottom', fromOffset: 0.3, toPort: 'top', dashed: false, pulse: true },
      { id: 'r3', from: 'gateway', to: 'retriever', fromPort: 'bottom', fromOffset: 0.7, toPort: 'top', dashed: false, pulse: true },
      { id: 'r4', from: 'router', to: 'models', fromPort: 'bottom', toPort: 'top', toOffset: 0.25, label: '路由 Routing', dashed: false, pulse: true },
      { id: 'r5', from: 'retriever', to: 'models', fromPort: 'bottom', toPort: 'top', toOffset: 0.75, label: '上下文 Context', dashed: false, pulse: true },
      { id: 'r6', from: 'models', to: 'obs', fromPort: 'bottom', toPort: 'top', label: '日志 Traces', dashed: false, pulse: true },
    ],
    scenes: [
      { id: 'all', icon: 'grid', label: '全景 Overview', captionZh: '用户请求经由安全网关，并行完成意图改写与混合检索，再分发至最优大模型并全程可观测。', captionEn: 'Queries enter through the gateway, run intent routing and hybrid retrieval, then dispatch to the optimal LLM.', states: { user: 'context', vpc: 'context', gateway: 'context', router: 'context', retriever: 'context', models: 'context', obs: 'context' }, camera: { scale: 0.98, tx: 0, ty: -10 } },
      { id: 'entry', icon: 'shield', label: '入口安全 Gateway', captionZh: 'API 网关统一处理身份鉴权、速率限制与 Prompt 注入拦截，保障内网安全边界。', captionEn: 'The AI gateway enforces auth, rate limiting, and prompt-injection guardrails at the VPC edge.', states: { user: 'context', gateway: 'focus', router: 'dim', retriever: 'dim', vpc: 'hidden', models: 'hidden', obs: 'hidden' }, camera: { scale: 1.2, tx: 0, ty: 80 } },
      { id: 'rag', icon: 'database', label: '检索引擎 Retrieval', captionZh: '混合检索同时执行向量语义召回与关键词 BM25 精排，为模型提供高信噪比依据。', captionEn: 'Hybrid retrieval combines vector search and BM25 reranking to ground every generation.', states: { gateway: 'context', router: 'focus', retriever: 'focus', models: 'context', user: 'hidden', vpc: 'hidden', obs: 'hidden' }, camera: { scale: 1.15, tx: 0, ty: 10 } },
      { id: 'fleet', icon: 'cpu', label: '模型路由 Fleet', captionZh: '根据任务复杂度与预算动态选择云端旗舰模型或私有化开源模型。', captionEn: 'Dynamic model routing balances latency, accuracy, and cost across cloud and private models.', states: { router: 'dim', retriever: 'dim', models: 'focus', obs: 'context', user: 'hidden', vpc: 'hidden', gateway: 'hidden' }, camera: { scale: 1.16, tx: 0, ty: -80 } },
    ],
  };
}

export function createMicroservicesPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'Cloud-Native E-Commerce',
    subtitle: '云原生电商微服务架构',
    logo: 'cloud',
    autoPlayMs: 3600,
    nodes: [
      { id: 'cdn', type: 'card', title: 'Edge CDN + WAF', subtitle: '全球边缘加速与防 CC/DDoS', icon: 'globe', accent: 'sky', badge: 'Edge', x: 472, y: 20, w: 336, h: 60 },
      { id: 'k8s', type: 'group', title: 'Kubernetes 生产集群 Production Cluster', icon: 'box', accent: 'neutral', x: 112, y: 108, w: 1056, h: 436 },
      { id: 'ingress', type: 'card', title: 'API Gateway (Envoy)', subtitle: '灰度路由 · JWT 验签 · 熔断限流', icon: 'shield', accent: 'emerald', badge: 'mTLS', x: 472, y: 136, w: 336, h: 60 },
      {
        id: 'svcs', type: 'grid-group', title: '核心业务微服务 Domain Services', icon: 'server', accent: 'neutral', x: 152, y: 236, w: 976, h: 112, cols: 4,
        items: [
          { title: 'Order Service', sub: '订单状态机', icon: 'workflow' },
          { title: 'Inventory', sub: '库存预扣与回滚', icon: 'box' },
          { title: 'Payment', sub: '支付网关与对账', icon: 'key' },
          { title: 'Notification', sub: '站内信与推送', icon: 'webhook' },
        ],
      },
      { id: 'mq', type: 'card', title: 'Kafka Event Bus', subtitle: '异步解耦 · 最终一致性事件流', icon: 'activity', accent: 'amber', badge: 'MQ', x: 192, y: 404, w: 280, h: 64 },
      { id: 'redis', type: 'card', title: 'Redis Cluster', subtitle: '热点缓存 · 分布式锁', icon: 'zap', accent: 'rose', badge: 'Cache', x: 500, y: 404, w: 280, h: 64 },
      { id: 'pg', type: 'card', title: 'PostgreSQL Primary/Replica', subtitle: '交易主库 · 读写分离', icon: 'database', accent: 'sky', badge: 'ACID', x: 808, y: 404, w: 280, h: 64 },
    ],
    edges: [
      { id: 'm1', from: 'cdn', to: 'ingress', fromPort: 'bottom', toPort: 'top', label: 'HTTPS / HTTP3', dashed: false, pulse: true },
      { id: 'm2', from: 'ingress', to: 'svcs', fromPort: 'bottom', toPort: 'top', label: 'gRPC / mTLS', dashed: false, pulse: true },
      { id: 'm3', from: 'svcs', to: 'mq', fromPort: 'bottom', fromOffset: 0.2, toPort: 'top', label: '事件发布', dashed: false, pulse: true },
      { id: 'm4', from: 'svcs', to: 'redis', fromPort: 'bottom', fromOffset: 0.5, toPort: 'top', label: '热点读写', dashed: false, pulse: true },
      { id: 'm5', from: 'svcs', to: 'pg', fromPort: 'bottom', fromOffset: 0.8, toPort: 'top', label: '事务落库', dashed: false, pulse: true },
    ],
    scenes: [
      { id: 'ms-all', icon: 'grid', label: '全景 Overview', captionZh: '流量经边缘 WAF 进入 K8s 网关，由四大领域微服务协同 Kafka、Redis 与 PostgreSQL 完成交易闭环。', captionEn: 'Traffic enters via Edge WAF into K8s Envoy, powering domain services backed by Kafka, Redis, and PostgreSQL.', states: { cdn: 'context', k8s: 'context', ingress: 'context', svcs: 'context', mq: 'context', redis: 'context', pg: 'context' }, camera: { scale: 0.96, tx: 0, ty: -10 } },
      { id: 'ms-edge', icon: 'shield', label: '边缘与网关 Edge', captionZh: '边缘节点拦截恶意流量，Envoy 网关统一执行 JWT 鉴权、限流与灰度流量切分。', captionEn: 'Edge WAF mitigates attacks while Envoy handles JWT auth, rate limits, and canary splits.', states: { cdn: 'focus', ingress: 'focus', svcs: 'dim', k8s: 'hidden', mq: 'hidden', redis: 'hidden', pg: 'hidden' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
      { id: 'ms-domain', icon: 'server', label: '领域服务 Domain', captionZh: '订单、库存、支付、通知按业务域解耦部署，独立扩缩容互不影响。', captionEn: 'Order, inventory, payment, and notification services scale independently by domain.', states: { ingress: 'context', svcs: 'focus', mq: 'context', redis: 'context', pg: 'context', cdn: 'hidden', k8s: 'hidden' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
      { id: 'ms-data', icon: 'database', label: '存储与消息 Data', captionZh: 'Redis 承接秒杀热点与分布式锁，PostgreSQL 保障交易强一致，Kafka 异步驱动下游履约。', captionEn: 'Redis absorbs hot traffic, PostgreSQL guarantees ACID transactions, and Kafka drives async fulfillment.', states: { svcs: 'context', mq: 'focus', redis: 'focus', pg: 'focus', cdn: 'hidden', k8s: 'hidden', ingress: 'hidden' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
    ],
  };
}

export function createCICDPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'CI/CD Release Pipeline',
    subtitle: '研发交付与灰度发布流水线',
    logo: 'git-branch',
    autoPlayMs: 3600,
    nodes: [
      { id: 'git', type: 'card', title: 'Git Push / PR', subtitle: '代码提交与自动化代码评审', icon: 'git-branch', accent: 'sky', badge: 'Trigger', x: 104, y: 224, w: 236, h: 66 },
      { id: 'ci', type: 'card', title: 'Build & Test Runner', subtitle: '单元测试 · 类型检查 · 镜像构建', icon: 'terminal', accent: 'violet', badge: 'CI', x: 392, y: 224, w: 256, h: 66 },
      { id: 'sec', type: 'card', title: 'Security & Artifact', subtitle: 'SBOM 扫描 · 签名入库', icon: 'shield', accent: 'amber', badge: 'Registry', x: 700, y: 224, w: 248, h: 66 },
      { id: 'canary', type: 'card', title: 'Canary 10% Rollout', subtitle: '金丝雀灰度与自动指标校验', icon: 'activity', accent: 'emerald', badge: 'CD', x: 996, y: 150, w: 232, h: 64 },
      { id: 'prod', type: 'card', title: 'Production 100%', subtitle: '全量发布与一键回滚保障', icon: 'cloud', accent: 'sky', badge: 'Live', x: 996, y: 298, w: 232, h: 64 },
    ],
    edges: [
      { id: 'c1', from: 'git', to: 'ci', fromPort: 'right', toPort: 'left', label: 'Webhook', dashed: false, pulse: true },
      { id: 'c2', from: 'ci', to: 'sec', fromPort: 'right', toPort: 'left', label: 'Artifacts', dashed: false, pulse: true },
      { id: 'c3', from: 'sec', to: 'canary', fromPort: 'right', toPort: 'left', label: '10%', dashed: false, pulse: true },
      { id: 'c4', from: 'canary', to: 'prod', fromPort: 'bottom', toPort: 'top', label: 'SLO 通过', dashed: false, pulse: true },
    ],
    scenes: [
      { id: 'ci-all', icon: 'grid', label: '全景 Overview', captionZh: '从代码提交到生产全量发布，全流程自动化构建、安全扫描与灰度验证。', captionEn: 'Automated delivery from Git push through build, security scanning, canary rollout, and full production.', states: { git: 'context', ci: 'context', sec: 'context', canary: 'context', prod: 'context' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
      { id: 'ci-build', icon: 'terminal', label: '持续集成 CI', captionZh: '每次 PR 自动触发类型检查、单测与容器镜像构建，确保主干始终可发布。', captionEn: 'Every PR triggers typechecking, unit tests, and reproducible container builds.', states: { git: 'context', ci: 'focus', sec: 'focus', canary: 'dim', prod: 'dim' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
      { id: 'ci-cd', icon: 'activity', label: '灰度发布 Canary', captionZh: '先放量 10% 观察错误率与延迟，达标后平滑切流至 100% 生产环境。', captionEn: 'Gradual 10% canary rollout checks error rates and latency before promoting to 100%.', states: { git: 'hidden', ci: 'dim', sec: 'context', canary: 'focus', prod: 'focus' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
    ],
  };
}

export function createHomeLabPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'HomeLab Zero-Trust Network',
    subtitle: '家庭实验室与零信任内网穿透',
    logo: 'shield',
    autoPlayMs: 3600,
    nodes: [
      { id: 'remote', type: 'card', title: 'Remote Devices', subtitle: '手机 / 笔记本外网随时接入', icon: 'phone', accent: 'sky', badge: '4G / WiFi', x: 472, y: 24, w: 336, h: 62 },
      { id: 'cf', type: 'card', title: 'Cloudflare Zero Trust', subtitle: '公网零端口暴露 · 边缘 2FA 鉴权', icon: 'cloud', accent: 'amber', badge: 'Tunnel', x: 472, y: 128, w: 336, h: 62 },
      { id: 'lan', type: 'group', title: '家庭局域网 Home LAN (192.168.x.0/24)', icon: 'lock', accent: 'neutral', x: 140, y: 222, w: 1000, h: 310 },
      { id: 'gw', type: 'card', title: 'OpenWrt / Firewall', subtitle: '旁路由分流 · 区域防火墙管控', icon: 'shield', accent: 'emerald', badge: 'Router', x: 472, y: 256, w: 336, h: 62 },
      { id: 'pve', type: 'card', title: 'PVE Hypervisor', subtitle: 'Docker / Linux 虚拟机集群', icon: 'server', accent: 'violet', badge: 'Compute', x: 204, y: 386, w: 268, h: 66 },
      { id: 'nas', type: 'card', title: 'TrueNAS Storage', subtitle: 'ZFS 阵列 · 影音与异地备份', icon: 'database', accent: 'sky', badge: 'RAID-Z', x: 506, y: 386, w: 268, h: 66 },
      { id: 'gpu', type: 'card', title: 'Windows Workstation', subtitle: '本地大模型推理与 MCP 宿主机', icon: 'cpu', accent: 'rose', badge: 'GPU', x: 808, y: 386, w: 268, h: 66 },
    ],
    edges: [
      { id: 'h1', from: 'remote', to: 'cf', fromPort: 'bottom', toPort: 'top', label: 'HTTPS / Access', dashed: false, pulse: true },
      { id: 'h2', from: 'cf', to: 'gw', fromPort: 'bottom', toPort: 'top', label: 'Encrypted Tunnel', dashed: false, pulse: true },
      { id: 'h3', from: 'gw', to: 'pve', fromPort: 'bottom', fromOffset: 0.25, toPort: 'top', dashed: false, pulse: true },
      { id: 'h4', from: 'gw', to: 'nas', fromPort: 'bottom', fromOffset: 0.5, toPort: 'top', dashed: false, pulse: true },
      { id: 'h5', from: 'gw', to: 'gpu', fromPort: 'bottom', fromOffset: 0.75, toPort: 'top', dashed: false, pulse: true },
    ],
    scenes: [
      { id: 'hl-all', icon: 'grid', label: '全景 Overview', captionZh: '无需公网 IP 暴露端口，外网设备经 Cloudflare Zero Trust 加密隧道直达家庭内网算力与存储。', captionEn: 'Remote devices reach home compute and storage through Cloudflare Zero Trust without exposing public ports.', states: { remote: 'context', cf: 'context', lan: 'context', gw: 'context', pve: 'context', nas: 'context', gpu: 'context' }, camera: { scale: 0.98, tx: 0, ty: -10 } },
      { id: 'hl-zt', icon: 'cloud', label: '零信任穿透 Tunnel', captionZh: '所有入站请求先在边缘完成身份验证，通过主动出站隧道回源至内网网关。', captionEn: 'Inbound requests authenticate at the edge and traverse an outbound-only encrypted tunnel.', states: { remote: 'focus', cf: 'focus', gw: 'context', lan: 'hidden', pve: 'hidden', nas: 'hidden', gpu: 'hidden' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
      { id: 'hl-lan', icon: 'server', label: '内网算力集群 LAN', captionZh: 'PVE 承载常驻容器服务，TrueNAS 负责冷热数据存储，主力工作站提供 GPU 与桌面控制。', captionEn: 'PVE hosts containers, TrueNAS manages ZFS storage, and the workstation runs GPU and MCP workloads.', states: { gw: 'context', pve: 'focus', nas: 'focus', gpu: 'focus', lan: 'focus', remote: 'hidden', cf: 'hidden' }, camera: { autoFit: true, scale: 1, tx: 0, ty: 0 } },
    ],
  };
}

export function createBlankPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'Untitled Diagram',
    subtitle: '自由架构与流程图画布',
    logo: 'layers',
    autoPlayMs: 3600,
    enableScenes: false,
    nodes: [
      { id: 'n1', type: 'card', title: 'Client App', subtitle: '双击可直接改字 · 拖拽四边圆点连线', icon: 'monitor', accent: 'neutral', badge: 'Web', x: 500, y: 120, w: 280, h: 64 },
      { id: 'n2', type: 'card', title: 'Core Service', subtitle: '按 1-9 快速插入素材 · 顶部可随时开启分镜', icon: 'server', accent: 'neutral', badge: 'API', x: 500, y: 280, w: 280, h: 64 },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2', fromPort: 'bottom', toPort: 'top', label: '请求 Request', dashed: false, pulse: true },
    ],
    scenes: [
      {
        id: 's1', icon: 'grid', label: '全景 Overview',
        captionZh: '双击卡片可直接改字，悬停拖拽卡片边缘圆点即可连线，随时可开启分镜演示。',
        captionEn: 'Double-click cards to edit inline, drag edge ports to connect, and enable scenes anytime.',
        states: { n1: 'context', n2: 'context' },
        camera: { scale: 1.05, tx: 0, ty: 0 },
      },
    ],
  };
}

export function createMultiAgentPreset(): FlowPicDocument {
  return {
    version: '1.0',
    title: 'Multi-Agent Orchestrator',
    subtitle: '多智能体协作与可钻取子画布模板',
    logo: 'workflow',
    autoPlayMs: 3600,
    nodes: [
      { id: 'user-goal', type: 'pill', title: 'User Task Prompt', subtitle: '任务目标输入', icon: 'sparkles', accent: 'neutral', x: 500, y: 24, w: 280, h: 46 },
      { id: 'planner', type: 'card', title: 'Planner Agent', subtitle: '意图拆解 · DAG 任务图规划', icon: 'workflow', accent: 'neutral', badge: 'Router', x: 480, y: 112, w: 320, h: 64 },
      {
        id: 'research-box',
        type: 'subcanvas',
        title: 'Research Swarm 模块盒',
        subtitle: '3 节点 · 双击进入子画布查看检索链路',
        icon: 'box',
        accent: 'neutral',
        borderStyle: 'double',
        badge: '3 项',
        x: 164,
        y: 232,
        w: 296,
        h: 74,
        subDoc: {
          version: '1.0',
          title: 'Research Swarm 子画布',
          subtitle: '并行检索与交叉核验流水线',
          logo: 'globe',
          autoPlayMs: 3600,
          nodes: [
            { id: 'rs-web', type: 'card', title: 'Web Search Worker', subtitle: '实时网页检索与正文抓取', icon: 'globe', accent: 'neutral', x: 200, y: 200, w: 260, h: 64 },
            { id: 'rs-kb', type: 'database', title: 'Vector Knowledge Base', subtitle: '私有知识库混合向量检索', icon: 'database', accent: 'neutral', x: 520, y: 200, w: 260, h: 68 },
            { id: 'rs-merge', type: 'card', title: 'Evidence Synthesizer', subtitle: '去重排序与引用溯源合并', icon: 'layers', accent: 'neutral', x: 840, y: 200, w: 260, h: 64 },
          ],
          edges: [
            { id: 'rse1', from: 'rs-web', to: 'rs-merge', fromPort: 'right', toPort: 'left', pulse: true },
            { id: 'rse2', from: 'rs-kb', to: 'rs-merge', fromPort: 'right', toPort: 'left', pulse: true },
          ],
          scenes: [
            {
              id: 'rs-all',
              icon: 'grid',
              label: '全景 Overview',
              captionZh: 'Research Swarm 内部并行执行公网搜索与私有知识库检索，由 Synthesizer 汇总为带引用证据包。',
              captionEn: 'Parallel web and vector retrieval merged by the Evidence Synthesizer.',
              states: { 'rs-web': 'focus', 'rs-kb': 'focus', 'rs-merge': 'context' },
              camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
            },
          ],
        },
      },
      {
        id: 'coder-box',
        type: 'subcanvas',
        title: 'Sandbox Coder 模块盒',
        subtitle: '3 节点 · 双击进入子画布查看沙箱闭环',
        icon: 'box',
        accent: 'neutral',
        borderStyle: 'double',
        badge: '3 项',
        x: 820,
        y: 232,
        w: 296,
        h: 74,
        subDoc: {
          version: '1.0',
          title: 'Sandbox Coder 子画布',
          subtitle: '代码生成、隔离执行与单测修复闭环',
          logo: 'terminal',
          autoPlayMs: 3600,
          nodes: [
            { id: 'cd-gen', type: 'card', title: 'Code Generator', subtitle: '增量补丁编写与类型检查', icon: 'terminal', accent: 'neutral', x: 200, y: 200, w: 256, h: 64 },
            { id: 'cd-vm', type: 'card', title: 'Isolated Sandbox VM', subtitle: '安全容器内执行编译与测试', icon: 'cpu', accent: 'neutral', x: 520, y: 200, w: 256, h: 64 },
            { id: 'cd-check', type: 'decision', title: 'Tests Pass?', subtitle: '失败则回流自动修复', icon: 'shield', accent: 'neutral', x: 840, y: 200, w: 248, h: 64 },
          ],
          edges: [
            { id: 'cde1', from: 'cd-gen', to: 'cd-vm', fromPort: 'right', toPort: 'left', pulse: true },
            { id: 'cde2', from: 'cd-vm', to: 'cd-check', fromPort: 'right', toPort: 'left', pulse: true },
          ],
          scenes: [
            {
              id: 'cd-all',
              icon: 'grid',
              label: '全景 Overview',
              captionZh: '代码在隔离沙箱内完成构建与单测校验，未通过时自动回流至生成器修复。',
              captionEn: 'Generated patches run in an isolated sandbox and loop back on test failure.',
              states: { 'cd-gen': 'context', 'cd-vm': 'focus', 'cd-check': 'focus' },
              camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
            },
          ],
        },
      },
      { id: 'reviewer', type: 'decision', title: 'Quality Gate', subtitle: '事实核验与安全合规审查', icon: 'shield', accent: 'neutral', x: 492, y: 362, w: 296, h: 64 },
      { id: 'delivery', type: 'card', title: 'Final Deliverable', subtitle: '结构化报告 / 可执行代码 / 演示产出', icon: 'layers', accent: 'neutral', badge: 'Output', x: 480, y: 476, w: 320, h: 64 },
    ],
    edges: [
      { id: 'ma1', from: 'user-goal', to: 'planner', fromPort: 'bottom', toPort: 'top', pulse: true },
      { id: 'ma2', from: 'planner', to: 'research-box', fromPort: 'bottom', fromOffset: 0.25, toPort: 'top', label: '检索任务', pulse: true },
      { id: 'ma3', from: 'planner', to: 'coder-box', fromPort: 'bottom', fromOffset: 0.75, toPort: 'top', label: '工程任务', pulse: true },
      { id: 'ma4', from: 'research-box', to: 'reviewer', fromPort: 'bottom', toPort: 'top', toOffset: 0.25, pulse: true },
      { id: 'ma5', from: 'coder-box', to: 'reviewer', fromPort: 'bottom', toPort: 'top', toOffset: 0.75, pulse: true },
      { id: 'ma6', from: 'reviewer', to: 'delivery', fromPort: 'bottom', toPort: 'top', label: '通过 Pass', pulse: true },
    ],
    scenes: [
      {
        id: 'ma-all',
        icon: 'grid',
        label: '全景 Overview',
        captionZh: '主画布展示顶层多智能体协作链路，双击左右两个模块盒可直接钻取查看内部子画布细节。',
        captionEn: 'Top-level multi-agent orchestration with two drill-down sub-canvas module boxes.',
        states: { 'user-goal': 'context', planner: 'context', 'research-box': 'context', 'coder-box': 'context', reviewer: 'context', delivery: 'context' },
        camera: { scale: 0.96, tx: 0, ty: -8 },
      },
      {
        id: 'ma-dispatch',
        icon: 'workflow',
        label: '并行分发 Dispatch',
        captionZh: 'Planner 将复杂目标拆解为并行子图，分别下发至 Research Swarm 与 Sandbox Coder 模块盒。',
        captionEn: 'Planner decomposes the task and dispatches parallel work to Research and Coder sub-canvases.',
        states: { 'user-goal': 'dim', planner: 'focus', 'research-box': 'focus', 'coder-box': 'focus', reviewer: 'dim', delivery: 'hidden' },
        camera: { autoFit: true, scale: 1, tx: 0, ty: 0 },
      },
      {
        id: 'ma-gate',
        icon: 'shield',
        label: '质量门禁 Delivery',
        captionZh: '所有子智能体产出汇入 Quality Gate 完成事实核验与合规检查后交付最终成果。',
        captionEn: 'Outputs converge at the Quality Gate before final delivery.',
        states: { 'user-goal': 'hidden', planner: 'hidden', 'research-box': 'context', 'coder-box': 'context', reviewer: 'focus', delivery: 'focus' },
        camera: { autoFit: true, scale: 1, tx: 0, ty: 0 },
      },
    ],
  };
}

export const PRESET_CATALOG: PresetMeta[] = [
  { key: 'personal', title: 'Personal Agent Stack', category: 'AI 架构', desc: '1:1 复刻原视频 7 分镜：专网、多端客户端、三机算力、9→3×3 网格形变与共享记忆。', meta: '10 节点 · 7 分镜', factory: createPersonalAgentStackPreset },
  { key: 'multiagent', title: 'Multi-Agent Orchestrator', category: '嵌套子画布', desc: '内置 2 个可双击钻取的子画布模块盒，演示顶层架构与深层明细的无损联动。', meta: '6 节点 + 2 子画布 · 3 分镜', factory: createMultiAgentPreset },
  { key: 'rag', title: 'Enterprise AI RAG Pipeline', category: 'AI 流水线', desc: '企业级检索增强生成、混合检索与多模型路由架构。', meta: '7 节点 · 4 分镜', factory: createRAGPipelinePreset },
  { key: 'microservices', title: 'Cloud-Native E-Commerce', category: '云原生', desc: '边缘 WAF、K8s Envoy 网关、领域微服务与 Kafka/Redis/PG 数据层。', meta: '7 节点 · 4 分镜', factory: createMicroservicesPreset },
  { key: 'cicd', title: 'CI/CD Release Pipeline', category: '研发流程', desc: '横向研发交付链路：Git 触发、自动化构建、安全扫描与金丝雀灰度发布。', meta: '5 节点 · 3 分镜', factory: createCICDPreset },
  { key: 'homelab', title: 'HomeLab Zero-Trust Network', category: '网络拓扑', desc: '零端口暴露内网穿透、OpenWrt 防火墙与 PVE/NAS/GPU 家庭实验室集群。', meta: '7 节点 · 3 分镜', factory: createHomeLabPreset },
  { key: 'blank', title: '空白起步画布', category: '从零创建', desc: '极简 2 节点起步画布，适合自由绘制任何流程图、架构图或业务状态机。', meta: '2 节点 · 1 分镜', factory: createBlankPreset },
];

export function createPresetByKey(key: PresetKey): FlowPicDocument {
  const found = PRESET_CATALOG.find((p) => p.key === key);
  return found ? found.factory() : createBlankPreset();
}
