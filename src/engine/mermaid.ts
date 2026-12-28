import type { FlowEdge, FlowNode, FlowPicDocument, NodeType } from '../schema/flowpic';
import { applySmartLayout } from './layout';

interface ParsedToken {
  id: string;
  label: string;
  type: NodeType;
}

function parseNodeToken(raw: string): ParsedToken | null {
  const s = raw.trim();
  if (!s) return null;

  // [(Database)]
  let m = s.match(/^([A-Za-z0-9_-]+)\[\((.+?)\)\]$/);
  if (m) return { id: m[1], label: stripQuotes(m[2]), type: 'database' };

  // ([Pill])
  m = s.match(/^([A-Za-z0-9_-]+)\(\[(.+?)\]\)$/);
  if (m) return { id: m[1], label: stripQuotes(m[2]), type: 'pill' };

  // {Decision}
  m = s.match(/^([A-Za-z0-9_-]+)\{(.+?)\}$/);
  if (m) return { id: m[1], label: stripQuotes(m[2]), type: 'decision' };

  // [Card] or (Card)
  m = s.match(/^([A-Za-z0-9_-]+)(?:\[(.+?)\]|\((.+?)\))$/);
  if (m) return { id: m[1], label: stripQuotes(m[2] ?? m[3]), type: 'card' };

  // Bare ID
  m = s.match(/^([A-Za-z0-9_-]+)$/);
  if (m) return { id: m[1], label: m[1], type: 'card' };

  return null;
}

function stripQuotes(str: string): string {
  return str.trim().replace(/^["']|["']$/g, '');
}

function guessIcon(type: NodeType, label: string): string {
  const low = label.toLowerCase();
  if (type === 'database' || /db|sql|redis|mongo|store|cache|mem|storage|库|缓存/.test(low)) return 'database';
  if (type === 'decision' || /\?|判断|校验|检查|auth/.test(low)) return 'git-branch';
  if (type === 'pill' || /start|end|trigger|开始|结束|触发/.test(low)) return 'zap';
  if (/gateway|waf|firewall|shield|安全|网关|鉴权/.test(low)) return 'shield';
  if (/client|web|app|browser|前端|用户|客户端/.test(low)) return 'monitor';
  if (/mobile|phone|ios|android|手机/.test(low)) return 'phone';
  if (/ai|llm|agent|gpt|claude|gemini|模型|智能体/.test(low)) return 'brain';
  if (/cloud|cdn|edge|云/.test(low)) return 'cloud';
  if (/mq|kafka|queue|event|消息|队列/.test(low)) return 'activity';
  return 'server';
}

function guessAccent(type: NodeType): FlowNode['accent'] {
  if (type === 'decision') return 'amber';
  if (type === 'database') return 'sky';
  if (type === 'pill') return 'emerald';
  return 'neutral';
}

/**
 * Parses standard Mermaid flowchart syntax (graph TD/LR, flowchart TD/LR)
 * into a FlowPicDocument with auto-detected node shapes, edge styles, Dagre layout, and scenes.
 */
export function parseMermaidToFlowPic(mermaidCode: string, title = 'Mermaid Imported Diagram'): { ok: true; doc: FlowPicDocument } | { ok: false; error: string } {
  const lines = mermaidCode
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/\s*```$/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));

  if (lines.length === 0) {
    return { ok: false, error: '请输入 Mermaid 流程图代码' };
  }

  let isHorizontal = false;
  const nodeMap = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const groupStack: string[] = [];
  let groupCounter = 0;

  const ensureNode = (tok: ParsedToken) => {
    const existing = nodeMap.get(tok.id);
    const activeGroup = groupStack.length > 0 ? groupStack[groupStack.length - 1] : undefined;
    if (!existing || (existing.title === existing.id && tok.label !== tok.id)) {
      nodeMap.set(tok.id, {
        id: tok.id,
        type: tok.type,
        title: tok.label,
        subtitle: tok.type === 'card' ? tok.id : undefined,
        icon: guessIcon(tok.type, tok.label),
        accent: guessAccent(tok.type),
        borderStyle: 'solid',
        status: tok.type === 'database' ? 'online' : 'none',
        parentId: existing?.parentId ?? activeGroup,
      });
    } else if (!existing.parentId && activeGroup && existing.id !== activeGroup) {
      existing.parentId = activeGroup;
    }
  };

  for (const line of lines) {
    if (/^(graph|flowchart)\s+(LR|RL)/i.test(line)) {
      isHorizontal = true;
      continue;
    }
    if (/^(graph|flowchart)\s+/i.test(line) || /^(style|classDef|class|click|direction)\b/i.test(line)) {
      continue;
    }
    const subMatch = line.match(/^subgraph\s+(?:([A-Za-z0-9_-]+)\s*\[(.+?)\]|(.+))$/i);
    if (subMatch) {
      groupCounter += 1;
      const gId = subMatch[1] ? `grp_${subMatch[1]}` : `grp_${groupCounter}`;
      const gTitle = stripQuotes(subMatch[2] ?? subMatch[3] ?? `分组 ${groupCounter}`);
      const parentGroup = groupStack.length > 0 ? groupStack[groupStack.length - 1] : undefined;
      if (!nodeMap.has(gId)) {
        nodeMap.set(gId, {
          id: gId,
          type: 'group',
          title: gTitle,
          accent: 'neutral',
          borderStyle: 'dashed',
          status: 'none',
          parentId: parentGroup,
        });
      }
      groupStack.push(gId);
      continue;
    }
    if (/^end\s*;?$/i.test(line)) {
      if (groupStack.length > 0) groupStack.pop();
      continue;
    }

    const cleanLine = line.replace(/;\s*$/, '');

    // Match edge expressions:
    // 1) A -->|label| B, A -.-> B, A ==> B, A --- B
    // 2) A -- label --> B, A -. label .-> B
    let edgeParts: { rawFrom: string; arrow: string; label?: string; rawTo: string } | null = null;
    const inlineLabelMatch = cleanLine.match(/^(.+?)\s*(--|-\.)\s+(.+?)\s*(-->|\.\->)\s*(.+)$/);
    if (inlineLabelMatch) {
      const [, rawFrom, startOp, label, endOp, rawTo] = inlineLabelMatch;
      const arrow = startOp === '-.' || endOp === '.->' ? '-.->' : '-->';
      edgeParts = { rawFrom, arrow, label, rawTo };
    } else {
      const edgeMatch = cleanLine.match(/^(.+?)\s*(-->|-\.->|==>|---)\s*(?:\|([^|]+)\|)?\s*(.+)$/);
      if (edgeMatch) {
        const [, rawFrom, arrow, label, rawTo] = edgeMatch;
        edgeParts = { rawFrom, arrow, label, rawTo };
      }
    }

    if (edgeParts) {
      const { rawFrom, arrow, label, rawTo } = edgeParts;
      const fromTok = parseNodeToken(rawFrom);
      const toTok = parseNodeToken(rawTo);
      if (fromTok && toTok) {
        ensureNode(fromTok);
        ensureNode(toTok);
        const isDashed = arrow === '-.->';
        const isThick = arrow === '==>';
        edges.push({
          id: `me_${edges.length + 1}`,
          from: fromTok.id,
          to: toTok.id,
          fromPort: isHorizontal ? 'right' : 'bottom',
          toPort: isHorizontal ? 'left' : 'top',
          label: label?.trim() || undefined,
          curve: 'orthogonal',
          strokeStyle: isDashed ? 'dashed' : 'solid',
          dashed: isDashed,
          strokeWidth: isThick ? 2.5 : 1.35,
          markerStart: 'dot',
          markerEnd: arrow === '---' ? 'dot' : 'arrow',
          color: isThick ? 'sky' : 'neutral',
          pulse: true,
        });
        continue;
      }
    }

    // Standalone node declaration
    const single = parseNodeToken(cleanLine);
    if (single) ensureNode(single);
  }

  const nodes = Array.from(nodeMap.values());
  if (nodes.length === 0) {
    return { ok: false, error: '未识别到有效节点，请检查 Mermaid 语法（例如 A[客户端] --> B{鉴权?}）' };
  }

  const allContext: Record<string, 'context'> = {};
  nodes.forEach((n) => { allContext[n.id] = 'context'; });

  const scenes: FlowPicDocument['scenes'] = [
    {
      id: 'overview',
      icon: 'grid',
      label: '全景 Overview',
      captionZh: `从 Mermaid 导入的流程全景，共 ${nodes.length} 个节点与 ${edges.length} 条连线。`,
      captionEn: `Overview imported from Mermaid with ${nodes.length} nodes and ${edges.length} edges.`,
      states: allContext,
      camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
    },
  ];

  // Auto-create up to 3 spotlight scenes for key non-group nodes so presentation mode works out of the box
  nodes.filter((n) => n.type !== 'group').slice(0, 3).forEach((n, idx) => {
    const states: Record<string, 'focus' | 'context' | 'dim'> = {};
    const neighbors = new Set<string>();
    edges.forEach((e) => {
      if (e.from === n.id) neighbors.add(e.to);
      if (e.to === n.id) neighbors.add(e.from);
    });
    nodes.forEach((other) => {
      if (other.id === n.id) states[other.id] = 'focus';
      else if (neighbors.has(other.id)) states[other.id] = 'context';
      else states[other.id] = 'dim';
    });
    scenes.push({
      id: `step_${idx + 1}`,
      icon: n.icon || 'layers',
      label: n.title.slice(0, 14),
      captionZh: `聚焦「${n.title}」及其上下游关联节点。`,
      captionEn: `Spotlight on ${n.title} and its directly connected nodes.`,
      states,
      camera: { scale: 1, tx: 0, ty: 0, autoFit: true },
    });
  });

  const rawDoc: FlowPicDocument = {
    version: '1.0',
    title,
    subtitle: 'Mermaid 自动转换架构图',
    logo: 'workflow',
    autoPlayMs: 3600,
    nodes,
    edges,
    scenes,
  };

  return { ok: true, doc: applySmartLayout(rawDoc, isHorizontal ? 'lr' : 'tb') };
}

const MERMAID_RESERVED_IDS = new Set(['end', 'subgraph', 'graph', 'flowchart', 'direction', 'style', 'classdef', 'class', 'click']);

function safeMermaidId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned) return fallback;
  if (/^[0-9]/.test(cleaned) || MERMAID_RESERVED_IDS.has(cleaned.toLowerCase())) {
    return `n_${cleaned}`;
  }
  return cleaned;
}

function escapeMermaidLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim();
}

function formatMermaidNode(id: string, node: FlowNode): string {
  const label = escapeMermaidLabel(node.subtitle ? `${node.title} - ${node.subtitle}` : node.title || id);
  switch (node.type) {
    case 'database':
      return `${id}[("${label}")]`;
    case 'decision':
      return `${id}{"${label}"}`;
    case 'pill':
      return `${id}(["${label}"])`;
    case 'subcanvas':
      return `${id}[["${label}"]]`;
    default:
      return `${id}["${label}"]`;
  }
}

/**
 * Exports a FlowPicDocument to clean Mermaid flowchart syntax (including subgraphs for group frames).
 */
export function exportToMermaid(doc: FlowPicDocument): string {
  const idMap = new Map<string, string>();
  const used = new Set<string>();
  doc.nodes.forEach((n, i) => {
    const base = safeMermaidId(n.id, `node_${i + 1}`);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix++}`;
    }
    used.add(candidate);
    idMap.set(n.id, candidate);
  });

  // Infer horizontal vs vertical flow from edges
  let horizVotes = 0;
  let vertVotes = 0;
  doc.edges.forEach((e) => {
    if (e.fromPort === 'right' || e.fromPort === 'left') horizVotes += 1;
    else vertVotes += 1;
  });
  const dir = horizVotes > vertVotes ? 'LR' : 'TD';

  const groups = doc.nodes.filter((n) => n.type === 'group');
  const nonGroups = doc.nodes.filter((n) => n.type !== 'group');

  // Map non-group nodes to enclosing group (via parentId or spatial containment)
  const groupChildren = new Map<string, FlowNode[]>();
  const assigned = new Set<string>();
  groups.forEach((g) => groupChildren.set(g.id, []));

  nonGroups.forEach((n) => {
    if (n.parentId && groupChildren.has(n.parentId)) {
      groupChildren.get(n.parentId)!.push(n);
      assigned.add(n.id);
      return;
    }
    const cx = (n.x ?? 0) + (n.w ?? 200) / 2;
    const cy = (n.y ?? 0) + (n.h ?? 64) / 2;
    const host = groups.find((g) => {
      const gx = g.x ?? 0;
      const gy = g.y ?? 0;
      const gw = g.w ?? 300;
      const gh = g.h ?? 200;
      return cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh;
    });
    if (host) {
      groupChildren.get(host.id)!.push(n);
      assigned.add(n.id);
    }
  });

  const out: string[] = [`flowchart ${dir}`];

  groups.forEach((g) => {
    const children = groupChildren.get(g.id) ?? [];
    if (children.length === 0) return;
    const gid = idMap.get(g.id)!;
    out.push(`  subgraph ${gid}["${escapeMermaidLabel(g.title || '分组')}"]`);
    children.forEach((c) => {
      out.push(`    ${formatMermaidNode(idMap.get(c.id)!, c)}`);
    });
    out.push('  end');
  });

  nonGroups.forEach((n) => {
    if (!assigned.has(n.id)) {
      out.push(`  ${formatMermaidNode(idMap.get(n.id)!, n)}`);
    }
  });

  doc.edges.forEach((e) => {
    const a = idMap.get(e.from);
    const b = idMap.get(e.to);
    if (!a || !b) return;
    const isDashed = e.dashed || e.strokeStyle === 'dashed' || e.strokeStyle === 'dotted';
    const isThick = (e.strokeWidth ?? 1.3) >= 2.2;
    const arrow = isDashed ? '-.->' : isThick ? '==>' : '-->';
    const lbl = e.label ? `|${escapeMermaidLabel(e.label)}|` : '';
    out.push(`  ${a} ${arrow}${lbl} ${b}`);
  });

  return out.join('\n');
}
