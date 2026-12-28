import { toBlob, toPng, toSvg } from 'html-to-image';
import type { FlowPicDocument } from '../schema/flowpic';
import { resolveEffectiveNode, STAGE_H, STAGE_W } from './layout';
import { exportToMermaid } from './mermaid';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function slug(title: string): string {
  return (title || 'flowpic').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_').replace(/^_|_$/g, '') || 'flowpic';
}

export function exportJSON(doc: FlowPicDocument) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}.flowpic.json`);
}

export function exportWorkspaceBackup(projects: { id: string; updatedAt: number; doc: FlowPicDocument }[]) {
  const payload = {
    format: 'flowpic-workspace',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    projects: projects.map((p) => ({ updatedAt: p.updatedAt, doc: p.doc })),
  };
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `flowpic_workspace_${stamp}.flowpic-workspace.json`);
}

export function exportMermaidFile(doc: FlowPicDocument) {
  const code = exportToMermaid(doc);
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}.mmd`);
}

export async function copyMermaidToClipboard(doc: FlowPicDocument): Promise<string> {
  const code = exportToMermaid(doc);
  if (!navigator.clipboard?.writeText) {
    throw new Error('当前浏览器不支持剪贴板写入');
  }
  await navigator.clipboard.writeText(code);
  return code;
}

/**
 * Exports the architecture diagram as a clean, structured Markdown specification document
 * with an embedded Mermaid diagram, node inventory table, edge flows, and scene narrations.
 */
export function exportMarkdownDoc(doc: FlowPicDocument) {
  const lines: string[] = [];
  lines.push(`# ${doc.title || 'FlowPic Architecture'}`);
  if (doc.subtitle) lines.push('', `> ${doc.subtitle}`);
  lines.push('', '## 架构拓扑图（Mermaid）', '', '```mermaid', exportToMermaid(doc), '```');

  if (doc.nodes.length > 0) {
    lines.push('', '## 节点清单', '', '| ID | 名称 | 类型 | 说明 | 标签 |', '| --- | --- | --- | --- | --- |');
    doc.nodes.forEach((n) => {
      const clean = (v?: string) => (v ?? '').replace(/\|/g, '/').replace(/\r?\n/g, ' ').trim();
      lines.push(`| \`${clean(n.id)}\` | ${clean(n.title)} | ${clean(n.type)} | ${clean(n.subtitle)} | ${clean(n.badge)} |`);
    });
  }

  if (doc.edges.length > 0) {
    const titleMap = new Map(doc.nodes.map((n) => [n.id, n.title || n.id]));
    lines.push('', '## 调用与数据流向', '');
    doc.edges.forEach((e) => {
      const fromName = titleMap.get(e.from) ?? e.from;
      const toName = titleMap.get(e.to) ?? e.to;
      lines.push(`- **${fromName}** -> **${toName}**${e.label ? `：${e.label}` : ''}`);
    });
  }

  if (doc.enableScenes !== false && doc.scenes.length > 0) {
    lines.push('', '## 分镜讲解稿', '');
    doc.scenes.forEach((sc, i) => {
      lines.push(`### ${i + 1}. ${sc.label}`);
      if (sc.captionZh) lines.push('', sc.captionZh);
      if (sc.captionEn) lines.push('', `*${sc.captionEn}*`);
      lines.push('');
    });
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}_architecture.md`);
}

function computeExportBounds(doc?: FlowPicDocument, sceneIdx = 0): { minX: number; minY: number; width: number; height: number } {
  if (!doc || doc.nodes.length === 0) {
    return { minX: 0, minY: 0, width: STAGE_W, height: STAGE_H };
  }
  const scene = doc.scenes[sceneIdx] ?? doc.scenes[0];
  const scenesEnabled = doc.enableScenes !== false;
  const visible = doc.nodes
    .map((n) => resolveEffectiveNode(n, scene, scenesEnabled))
    .filter((n) => n.vis !== 'hidden');
  if (visible.length === 0) {
    return { minX: 0, minY: 0, width: STAGE_W, height: STAGE_H };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  visible.forEach((n) => {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
  });
  const pad = 56;
  const x0 = Math.floor(minX - pad);
  const y0 = Math.floor(minY - pad);
  const width = Math.max(400, Math.ceil(maxX - minX + pad * 2));
  const height = Math.max(260, Math.ceil(maxY - minY + pad * 2));
  return { minX: x0, minY: y0, width, height };
}

function buildExportOptions(doc?: FlowPicDocument, sceneIdx = 0, pixelRatio = 2, transparent = false) {
  const { minX, minY, width, height } = computeExportBounds(doc, sceneIdx);
  return {
    ...(transparent ? {} : { backgroundColor: '#09090b' }),
    pixelRatio,
    cacheBust: true,
    width,
    height,
    style: {
      transform: `translate(${-minX}px, ${-minY}px) scale(1)`,
      transformOrigin: 'top left',
      width: `${width}px`,
      height: `${height}px`,
      ...(transparent ? { backgroundColor: 'transparent' } : {}),
    },
  };
}

export async function exportStagePNG(
  stageElement: HTMLElement,
  title: string,
  sceneLabel: string,
  doc?: FlowPicDocument,
  sceneIdx = 0,
  transparent = false
) {
  const dataUrl = await toPng(stageElement, buildExportOptions(doc, sceneIdx, 2, transparent));
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const suffix = transparent ? '_transparent.png' : '.png';
  downloadBlob(blob, `${slug(title)}_${slug(sceneLabel)}${suffix}`);
}

export async function copyStagePNGToClipboard(
  stageElement: HTMLElement,
  doc?: FlowPicDocument,
  sceneIdx = 0
) {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('当前浏览器环境不支持图片剪贴板写入');
  }
  const blob = await toBlob(stageElement, buildExportOptions(doc, sceneIdx, 2));
  if (!blob) throw new Error('生成 PNG 图像失败');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export async function exportStageSVG(
  stageElement: HTMLElement,
  title: string,
  sceneLabel: string,
  doc?: FlowPicDocument,
  sceneIdx = 0
) {
  const dataUrl = await toSvg(stageElement, buildExportOptions(doc, sceneIdx, 1));
  const commaIdx = dataUrl.indexOf(',');
  let raw = dataUrl;
  if (commaIdx >= 0) {
    const header = dataUrl.slice(0, commaIdx).toLowerCase();
    const body = dataUrl.slice(commaIdx + 1);
    raw = header.includes(';base64') ? atob(body) : decodeURIComponent(body);
  }
  const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, `${slug(title)}_${slug(sceneLabel)}.svg`);
}

/**
 * Records the live 60fps presentation tab to a downloadable WebM video using MediaRecorder.
 */
export async function startPresentationRecording(
  title: string,
  onStop: () => void
): Promise<{ stop: () => void } | null> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    throw new Error('当前浏览器不支持录屏 API，请使用新版 Chrome / Edge。');
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 60 },
    audio: false,
  });

  const preferredTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const supportedMime =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
      : undefined;

  let recorder: MediaRecorder;
  try {
    recorder = supportedMime
      ? new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 6_000_000 })
      : new MediaRecorder(stream);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    throw err;
  }
  const resolvedMime = recorder.mimeType || supportedMime || 'video/webm';
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (chunks.length > 0) {
      const blob = new Blob(chunks, { type: resolvedMime });
      downloadBlob(blob, `${slug(title)}_demo.webm`);
    }
    onStop();
  };

  // Stop if user clicks browser's native "Stop sharing" button
  stream.getVideoTracks()[0]?.addEventListener('ended', () => {
    if (recorder.state !== 'inactive') recorder.stop();
  });

  try {
    recorder.start(250);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    throw err;
  }
  return {
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop();
    },
  };
}

/**
 * Exports a completely self-contained, zero-dependency HTML presentation file
 * supporting all 7 node types, border styles, accent colors, curves, and markers.
 */
export function exportStandaloneHTML(doc: FlowPicDocument) {
  const safeJson = JSON.stringify(doc)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const safeTitle = String(doc.title || 'FlowPic').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — FlowPic Presentation</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #09090b; color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Microsoft YaHei", sans-serif; }
  body { background-image: radial-gradient(rgba(255,255,255,0.085) 1px, transparent 1px); background-size: 24px 24px; display: flex; flex-direction: column; }
  .top { height: 48px; padding: 0 20px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06); background: rgba(9,9,11,0.85); }
  .brand { display: flex; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 600; }
  .sub { color: #8b8b96; font-weight: 400; font-size: 12.5px; }
  .btn { border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05); color: #e4e4e7; font-size: 12px; padding: 4px 10px; border-radius: 7px; cursor: pointer; }
  .vp { flex: 1; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .scaler { position: relative; width: 1280px; height: 620px; transform-origin: center center; }
  .cam { position: absolute; inset: 0; transform-origin: 640px 280px; transition: transform 0.68s cubic-bezier(0.22,1,0.36,1); }
  svg.edges { position: absolute; inset: 0; width: 1280px; height: 620px; overflow: visible; pointer-events: none; z-index: 10; }
  .nodes { position: absolute; inset: 0; z-index: 20; }
  .nd { position: absolute; transition: left .65s cubic-bezier(.22,1,.36,1), top .65s cubic-bezier(.22,1,.36,1), width .65s cubic-bezier(.22,1,.36,1), height .65s cubic-bezier(.22,1,.36,1), opacity .45s ease, border-color .35s ease; }
  .nd.hidden { opacity: 0; pointer-events: none; transform: scale(.96); }
  .nd.dim { opacity: 0.14; }
  .nd.context { opacity: 0.78; }
  .nd.focus { opacity: 1; }
  .box { width: 100%; height: 100%; display: flex; overflow: hidden; }
  .card { background: #131316; border-radius: 13px; padding: 0 16px; align-items: center; justify-content: space-between; gap: 10px; }
  .card.vertical { flex-direction: column; justify-content: center; text-align: center; padding: 10px; }
  .card.compact { justify-content: center; border-radius: 10px; }
  .pill { background: #121216; border-radius: 999px; align-items: center; justify-content: center; padding: 0 16px; }
  .note { background: rgba(20,20,24,0.92); border-radius: 12px; flex-direction: column; padding: 10px 14px; gap: 4px; }
  .grp { border-radius: 16px; background: rgba(255,255,255,0.012); }
  .glbl { position: absolute; top: -11px; left: 20px; background: #09090b; padding: 1px 8px; font-size: 11.5px; color: #a1a1aa; }
  .gbox { background: rgba(16,16,20,0.88); border-radius: 14px; padding: 10px 12px; flex-direction: column; gap: 8px; }
  .gitems { display: grid; gap: 8px; flex: 1; }
  .gitem { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 9px; padding: 8px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
  .t { font-size: 13.5px; font-weight: 600; color: #f4f4f5; }
  .s { font-size: 11px; color: #8b8b96; margin-top: 2px; }
  .badge { font-size: 11px; color: #a1a1aa; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); padding: 3px 8px; border-radius: 6px; }
  .dock-wrap { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); z-index: 35; }
  .dock { position: relative; background: rgba(17,17,21,0.93); border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 8px 12px 11px; display: flex; flex-direction: column; align-items: center; gap: 8px; overflow: hidden; }
  .tabs { display: flex; gap: 3px; flex-wrap: nowrap; overflow-x: auto; max-width: 100%; }
  .tab { border: none; background: transparent; color: #8b8b96; font-size: 11.5px; padding: 5px 9px; border-radius: 7px; cursor: pointer; white-space: nowrap; }
  .tab.active { background: rgba(255,255,255,0.12); color: #fff; }
  .cap { text-align: center; max-width: 680px; }
  .czh { font-size: 12.5px; color: #e4e4e7; }
  .cen { font-size: 11px; color: #71717a; margin-top: 2px; }
  .bar { position: absolute; left: 0; bottom: 0; height: 2px; background: rgba(255,255,255,0.85); width: 0%; }
  @keyframes dashflow { to { stroke-dashoffset: -24; } }
  .anim-dash { animation: dashflow 0.9s linear infinite; }
</style>
</head>
<body>
<div class="top">
  <div class="brand">
    <button class="btn" id="backBtn" style="display:none;margin-right:4px;">返回上级</button>
    <span id="hT"></span><span class="sub" id="hS"></span>
  </div>
  <div style="display:flex;gap:6px;align-items:center;">
    <button class="btn" id="prevBtn" title="上一镜">上一镜</button>
    <button class="btn" id="pp">暂停</button>
    <button class="btn" id="nextBtn" title="下一镜">下一镜</button>
    <button class="btn" id="spdBtn" title="切换自动播放间隔">3.5s</button>
    <button class="btn" id="fsBtn">全屏</button>
  </div>
</div>
<div class="vp" id="vp">
  <div class="scaler" id="sc"><div class="cam" id="cam"><svg class="edges" id="svg" viewBox="0 0 1280 620"></svg><div class="nodes" id="nds"></div></div></div>
  <div class="dock-wrap"><div class="dock"><div class="tabs" id="tabs"></div><div class="cap"><div class="czh" id="czh"></div><div class="cen" id="cen"></div></div><div class="bar" id="bar"></div></div></div>
</div>
<script>
const ROOT_DOC = ${safeJson};
const PAL = {
  neutral:{b:'rgba(255,255,255,0.16)',sb:'rgba(255,255,255,0.40)',f:'rgba(255,255,255,0.92)',g:'rgba(255,255,255,0.28)',t:'',tg:'rgba(255,255,255,0.015)',p:'#ffffff',e:'rgba(255,255,255,0.34)'},
  sky:{b:'rgba(56,189,248,0.58)',sb:'rgba(125,211,252,0.82)',f:'rgba(125,211,252,0.96)',g:'rgba(56,189,248,0.42)',t:'rgba(56,189,248,0.14)',tg:'rgba(56,189,248,0.065)',p:'#38bdf8',e:'rgba(56,189,248,0.55)'},
  emerald:{b:'rgba(52,211,153,0.58)',sb:'rgba(110,231,183,0.82)',f:'rgba(110,231,183,0.96)',g:'rgba(16,185,129,0.42)',t:'rgba(16,185,129,0.14)',tg:'rgba(16,185,129,0.065)',p:'#34d399',e:'rgba(52,211,153,0.55)'},
  amber:{b:'rgba(251,191,36,0.58)',sb:'rgba(252,211,77,0.82)',f:'rgba(252,211,77,0.96)',g:'rgba(245,158,11,0.42)',t:'rgba(245,158,11,0.14)',tg:'rgba(245,158,11,0.065)',p:'#fbbf24',e:'rgba(251,191,36,0.55)'},
  rose:{b:'rgba(251,113,133,0.58)',sb:'rgba(253,164,175,0.82)',f:'rgba(253,164,175,0.96)',g:'rgba(244,63,94,0.42)',t:'rgba(244,63,94,0.14)',tg:'rgba(244,63,94,0.065)',p:'#fb7185',e:'rgba(251,113,133,0.55)'},
  violet:{b:'rgba(167,139,250,0.58)',sb:'rgba(196,181,253,0.82)',f:'rgba(196,181,253,0.96)',g:'rgba(139,92,246,0.44)',t:'rgba(139,92,246,0.15)',tg:'rgba(139,92,246,0.07)',p:'#a78bfa',e:'rgba(167,139,250,0.55)'}
};
const stack = [{ doc: ROOT_DOC, idx: 0 }];
let DOC = ROOT_DOC, idx = 0, playing = true, prog = 0, last = performance.now(), pulses = [];
const SPEEDS = [2000, 3500, 5500];
let speedIdx = 1;
const hT = document.getElementById('hT'), hS = document.getElementById('hS'), pp = document.getElementById('pp');
const backBtn = document.getElementById('backBtn'), fsBtn = document.getElementById('fsBtn');
const prevBtn = document.getElementById('prevBtn'), nextBtn = document.getElementById('nextBtn'), spdBtn = document.getElementById('spdBtn');
const vp = document.getElementById('vp'), sc = document.getElementById('sc'), cam = document.getElementById('cam');
const svg = document.getElementById('svg'), nds = document.getElementById('nds'), tabs = document.getElementById('tabs');
const dockWrap = document.querySelector('.dock-wrap');
const czh = document.getElementById('czh'), cen = document.getElementById('cen'), bar = document.getElementById('bar');
function jumpToStack(level) {
  while (stack.length > level + 1) stack.pop();
  const top = stack[stack.length - 1];
  DOC = top.doc; idx = top.idx; prog = 0;
  doms.clear(); nds.innerHTML = '';
  syncHeader(); render();
}
function syncHeader() {
  const scenesOn = DOC.enableScenes !== false;
  backBtn.style.display = stack.length > 1 ? 'inline-block' : 'none';
  pp.style.display = scenesOn ? 'inline-block' : 'none';
  prevBtn.style.display = scenesOn && DOC.scenes.length > 1 ? 'inline-block' : 'none';
  nextBtn.style.display = scenesOn && DOC.scenes.length > 1 ? 'inline-block' : 'none';
  spdBtn.style.display = scenesOn && DOC.scenes.length > 1 ? 'inline-block' : 'none';
  if (dockWrap) dockWrap.style.display = scenesOn ? 'block' : 'none';
  hT.innerHTML = stack.map((x, i) => i < stack.length - 1
    ? '<span style="cursor:pointer;color:#a1a1aa;" onclick="jumpToStack('+i+')">'+esc(x.doc.title)+'</span><span style="color:#52525b;margin:0 5px;">/</span>'
    : '<span>'+esc(x.doc.title)+'</span>'
  ).join('');
  hS.textContent = DOC.subtitle || '';
}
function scale() { const r = vp.getBoundingClientRect(); const k = Math.min((r.width-24)/1280, (r.height-110)/610, 1.18); sc.style.transform = 'translateY(-28px) scale(' + k + ')'; }
window.addEventListener('resize', scale); scale();
function eff(n, s) {
  if (DOC.enableScenes === false) return Object.assign({}, n, { vis: 'context' });
  const ov = (s.overrides && s.overrides[n.id]) || {};
  return Object.assign({}, n, ov, { vis: (s.states && s.states[n.id]) || 'context' });
}
function esc(v) { return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function resolveCam(nodes, s) {
  const c = s.camera || {scale:1,tx:0,ty:0};
  if (!c.autoFit) return c;
  const vis = nodes.filter(n => n.vis !== 'hidden');
  if (!vis.length) return {scale:1,tx:0,ty:0};
  let minX=Infinity, maxX=-Infinity, minY=Infinity, maxY=-Infinity;
  vis.forEach(n => { minX=Math.min(minX,n.x); maxX=Math.max(maxX,n.x+n.w); minY=Math.min(minY,n.y); maxY=Math.max(maxY,n.y+n.h); });
  const bw = Math.max(240, maxX - minX + 120), bh = Math.max(180, maxY - minY + 120);
  const k = Math.min(1.25, Math.max(0.55, Math.min(1280 / bw, 560 / bh)));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return { scale: k, tx: (640 - cx) * k, ty: (275 - cy) * k };
}
function port(n, p, o) { o = o ?? 0.5; if(p==='top') return {x:n.x+n.w*o,y:n.y}; if(p==='bottom') return {x:n.x+n.w*o,y:n.y+n.h}; if(p==='left') return {x:n.x,y:n.y+n.h*o}; return {x:n.x+n.w,y:n.y+n.h*o}; }
function pathD(a, b, curve) {
  if(curve==='straight') return 'M '+a.x+' '+a.y+' L '+b.x+' '+b.y;
  if(curve==='bezier') { const dy=(b.y-a.y)*0.5; return 'M '+a.x+' '+a.y+' C '+a.x+' '+(a.y+dy)+', '+b.x+' '+(b.y-dy)+', '+b.x+' '+b.y; }
  const dx=b.x-a.x, dy=b.y-a.y; if(Math.abs(dx)<2||Math.abs(dy)<2) return 'M '+a.x+' '+a.y+' L '+b.x+' '+b.y;
  const my=a.y+dy/2;
  if(curve==='step') return 'M '+a.x+' '+a.y+' L '+a.x+' '+my+' L '+b.x+' '+my+' L '+b.x+' '+b.y;
  const r=Math.min(10,Math.abs(dx)/2,Math.abs(dy)/2), sx=dx>0?1:-1, sy=dy>0?1:-1;
  return 'M '+a.x+' '+a.y+' L '+a.x+' '+(my-sy*r)+' Q '+a.x+' '+my+' '+(a.x+sx*r)+' '+my+' L '+(b.x-sx*r)+' '+my+' Q '+b.x+' '+my+' '+b.x+' '+(my+sy*r)+' L '+b.x+' '+b.y;
}
const doms = new Map();
function enterSub(subDoc) {
  if (!subDoc) return;
  stack[stack.length - 1].idx = idx;
  stack.push({ doc: subDoc, idx: 0 });
  DOC = subDoc; idx = 0; prog = 0;
  doms.clear(); nds.innerHTML = '';
  syncHeader(); render();
}
function exitSub() {
  if (stack.length <= 1) return;
  stack.pop();
  const top = stack[stack.length - 1];
  DOC = top.doc; idx = top.idx; prog = 0;
  doms.clear(); nds.innerHTML = '';
  syncHeader(); render();
}
backBtn.onclick = exitSub;
prevBtn.onclick = function(){ go((idx - 1 + DOC.scenes.length) % DOC.scenes.length); };
nextBtn.onclick = function(){ go((idx + 1) % DOC.scenes.length); };
spdBtn.onclick = function(){ speedIdx = (speedIdx + 1) % SPEEDS.length; spdBtn.textContent = (SPEEDS[speedIdx] / 1000).toFixed(1) + 's'; };
fsBtn.onclick = function() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>{});
  else document.exitFullscreen().catch(()=>{});
};
function safeImgUrl(u){return typeof u==='string'&&/^(data:image\/|https?:\/\/|\/)/i.test(u.trim())?u.trim():'';}
function render() {
  syncHeader();
  const s = DOC.scenes[idx] || DOC.scenes[0] || { states: {}, camera: { scale: 1, tx: 0, ty: 0, autoFit: true } }, map = new Map();
  DOC.nodes.forEach((n, nIdx) => {
    const rawE = eff(n, s);
    const e = Object.assign({}, rawE, {
      x: rawE.x ?? (80 + (nIdx % 4) * 260),
      y: rawE.y ?? (80 + Math.floor(nIdx / 4) * 140),
      w: rawE.w ?? (rawE.type === 'group' ? 360 : rawE.type === 'grid-group' ? 420 : rawE.type === 'pill' ? 140 : 210),
      h: rawE.h ?? (rawE.type === 'group' ? 220 : rawE.type === 'grid-group' ? 160 : rawE.type === 'pill' ? 44 : 66),
    });
    map.set(n.id, e);
    const pal = PAL[e.accent||'neutral']||PAL.neutral;
    const bs = e.borderStyle||(e.type==='group'?'dashed':'solid');
    const isPat = bs==='dashed'||bs==='dotted'||bs==='double';
    const bc = bs==='glow'?pal.f:(e.vis==='focus'?pal.f:(isPat?pal.sb:pal.b));
    const bw = bs==='dotted'?'2.5px':(bs==='dashed'||bs==='double'?'2px':'1.5px');
    const cssBs = bs==='dashed'?'dashed':(bs==='dotted'?'dotted':'solid');
    const sh = bs==='double'
      ? 'box-shadow:inset 0 0 0 3px #09090b,inset 0 0 0 5px '+(e.vis==='focus'?pal.f:pal.sb)+',0 6px 24px rgba(0,0,0,0.48);'
      : bs==='glow'
        ? 'box-shadow:0 0 0 1px '+pal.f+',0 0 18px '+pal.g+',0 0 38px '+pal.g+';'
        : '';
    const bg = (e.accent&&e.accent!=='neutral')
      ? (e.type==='group' ? 'background-color:'+pal.tg+';' : 'background-image:linear-gradient(135deg,'+pal.t+' 0%,rgba(19,19,22,0) 76%);')
      : '';
    const st = 'border:'+bw+' '+cssBs+' '+bc+';'+sh+bg;
    let d = doms.get(n.id); if(!d){ d = document.createElement('div'); nds.appendChild(d); doms.set(n.id, d); }
    d.className = 'nd ' + e.vis;
    d.style.left=e.x+'px'; d.style.top=e.y+'px'; d.style.width=e.w+'px'; d.style.height=e.h+'px';
    d.style.cursor = e.type==='subcanvas' && e.subDoc ? 'pointer' : '';
    d.onclick = e.type==='subcanvas' && e.subDoc ? function(){ enterSub(e.subDoc); } : null;
    d.ondblclick = e.type==='subcanvas' && e.subDoc ? function(){ enterSub(e.subDoc); } : null;
    if(e.type==='group') d.innerHTML='<div class="box grp" style="'+st+'"><div class="glbl">'+esc(e.title)+'</div></div>';
    else if(e.type==='decision') d.innerHTML='<div class="box card" style="'+st+'"><div style="display:flex;align-items:center;gap:10px;"><div style="width:18px;height:18px;border:1px solid rgba(255,255,255,0.22);border-radius:4px;transform:rotate(45deg);flex-shrink:0;"></div><div><div class="t" style="font-size:13px">'+esc(e.title)+'</div>'+(e.subtitle?'<div class="s">'+esc(e.subtitle)+'</div>':'')+'</div></div><div class="badge">IF</div></div>';
    else if(e.type==='database') d.innerHTML='<div style="position:relative;width:100%;height:100%;"><div style="position:absolute;left:8px;right:8px;bottom:-5px;height:10px;border:1px solid '+bc+';border-top:none;border-radius:0 0 10px 10px;background:#0e0e11;"></div><div class="box card" style="position:relative;z-index:2;'+st+'"><div><div class="t" style="font-size:13px">'+esc(e.title)+'</div>'+(e.subtitle?'<div class="s">'+esc(e.subtitle)+'</div>':'')+'</div><div class="badge">'+esc(e.badge||'Storage')+'</div></div></div>';
    else if(e.type==='pill') d.innerHTML='<div class="box pill" style="'+st+'"><div class="t" style="font-size:12.5px;font-weight:500;">'+esc(e.title)+'</div></div>';
    else if(e.type==='note') d.innerHTML='<div class="box note" style="'+st+'"><div style="display:flex;justify-content:space-between;align-items:center;"><div class="t" style="font-size:11.5px">'+esc(e.title)+'</div><span style="font-size:9.5px;color:#71717a;letter-spacing:0.08em;">NOTE</span></div>'+(e.subtitle?'<div class="s">'+esc(e.subtitle)+'</div>':'')+'</div>';
    else if(e.type==='text') d.innerHTML='<div style="width:100%;height:100%;display:flex;align-items:center;font-weight:600;color:'+pal.p+';font-size:'+(e.fontSize||18)+'px;">'+esc(e.title)+'</div>';
    else if(e.type==='image') d.innerHTML='<div class="box" style="'+st+'border-radius:13px;flex-direction:column;background:#121216;">'+(safeImgUrl(e.imageUrl)?'<img src="'+esc(safeImgUrl(e.imageUrl))+'" style="width:100%;flex:1;min-height:0;object-fit:'+(e.imageFit==='contain'?'contain':'cover')+';"/>':'<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#71717a;font-size:11px;">IMG</div>')+'<div style="padding:6px 12px;border-top:1px solid rgba(255,255,255,0.06);font-size:11.5px;">'+esc(e.title)+'</div></div>';
    else if(e.type==='subcanvas') {
      d.innerHTML='<div style="position:relative;width:100%;height:100%;"><div style="position:absolute;left:12px;right:12px;top:-5px;height:8px;border:1px solid '+bc+';border-bottom:none;border-radius:9px 9px 0 0;background:#111116;"></div><div class="box card" style="position:relative;z-index:2;'+st+'"><div><div class="t" style="font-size:13.5px">'+esc(e.title)+'</div><div class="s">'+(e.subDoc?e.subDoc.nodes.length+' 节点 · 双击进入子画布':esc(e.subtitle||'子画布模块'))+'</div></div><button class="badge" style="cursor:pointer;color:#e4e4e7;" data-enter="1">进入</button></div></div>';
      const eb = d.querySelector('[data-enter]'); if (eb && e.subDoc) eb.onclick = function(ev){ ev.stopPropagation(); enterSub(e.subDoc); };
    }
    else if(e.type==='grid-group') d.innerHTML='<div class="box gbox" style="'+st+'"><div style="font-size:11.5px;text-align:center;color:#d4d4d8;">'+esc(e.title)+' ('+(e.items||[]).length+')</div>'+(e.variant==='compact'?'':'<div class="gitems" style="grid-template-columns:repeat('+(e.cols||3)+',1fr)">'+(e.items||[]).map(i=>'<div class="gitem"><div class="t" style="font-size:11.5px">'+esc(i.title)+'</div><div class="s" style="font-size:9.5px">'+esc(i.sub||'')+'</div></div>').join('')+'</div>')+'</div>';
    else d.innerHTML='<div class="box card '+(e.variant||'')+'" style="'+st+'"><div><div class="t">'+esc(e.title)+'</div>'+(e.subtitle&&e.variant!=='compact'?'<div class="s">'+esc(e.subtitle)+'</div>':'')+'</div>'+(e.badge&&e.variant!=='compact'&&e.variant!=='vertical'?'<div class="badge">'+esc(e.badge)+'</div>':'')+'</div>';
  });
  const c = resolveCam(Array.from(map.values()), s);
  cam.style.transform = 'translate('+(c.tx||0)+'px,'+(c.ty||0)+'px) scale('+(c.scale||1)+')';
  const edges = (DOC.edges||[]).concat(s.extraEdges||[]); pulses = [];
  const defs = '<defs>'+Object.keys(PAL).map(k=>'<marker id="a-'+k+'" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 2 2 L 7.5 5 L 2 8" fill="none" stroke="'+PAL[k].p+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker>').join('')+'</defs>';
  svg.innerHTML = defs + edges.map((ed, i) => {
    const a = map.get(ed.from), b = map.get(ed.to); if(!a||!b||a.vis==='hidden'||b.vis==='hidden') return '';
    const p1 = port(a, ed.fromPort||'bottom', ed.fromOffset), p2 = port(b, ed.toPort||'top', ed.toOffset), d = pathD(p1, p2, ed.curve||'orthogonal');
    const dim = a.vis==='dim'||b.vis==='dim';
    const ck = ed.color||'neutral', pal = PAL[ck]||PAL.neutral;
    const ss = ed.strokeStyle||(ed.dashed?'dashed':'solid');
    const da = ss==='dashed'?'6 4':ss==='dotted'?'2 4':ss==='animated-dash'?'6 6':'';
    if(!dim && ed.pulse!==false) pulses.push({p:'ep'+i, c:'ec'+i, o:(i*0.23)%1});
    return '<g opacity="'+(dim?0.14:0.88)+'"><path id="ep'+i+'" d="'+d+'" fill="none" stroke="'+pal.e+'" stroke-width="'+(ed.strokeWidth||1.35)+'" '+(da?'stroke-dasharray="'+da+'"':'')+' class="'+(ss==='animated-dash'?'anim-dash':'')+'" '+(ed.markerStart==='arrow'?'marker-start="url(#a-'+ck+')"':'')+' '+(ed.markerEnd==='arrow'?'marker-end="url(#a-'+ck+')"':'')+'/>'+((ed.markerStart||'dot')==='dot'?'<circle cx="'+p1.x+'" cy="'+p1.y+'" r="3" fill="#09090b" stroke="'+pal.p+'"/>':'')+((ed.markerEnd||'dot')==='dot'?'<circle cx="'+p2.x+'" cy="'+p2.y+'" r="3" fill="#09090b" stroke="'+pal.p+'"/>':'')+(!dim&&ed.pulse!==false?'<circle id="ec'+i+'" cx="'+p1.x+'" cy="'+p1.y+'" r="2.5" fill="'+pal.p+'"/>':'')+(ed.label?'<text x="'+((p1.x+p2.x)/2)+'" y="'+((p1.y+p2.y)/2-4)+'" fill="#a1a1aa" font-size="11" text-anchor="middle">'+esc(ed.label)+'</text>':'')+'</g>';
  }).join('');
  tabs.innerHTML = DOC.scenes.map((x, i) => '<button class="tab '+(i===idx?'active':'')+'" onclick="go('+i+')">'+esc(x.label)+'</button>').join('');
  czh.textContent = s.captionZh||''; cen.textContent = s.captionEn||'';
}
window.go = function(i){ idx = i; prog = 0; render(); };
pp.onclick = function(){ playing = !playing; pp.textContent = playing ? '暂停' : '播放'; };
window.addEventListener('keydown', e => {
  if(e.altKey && e.key==='ArrowLeft' && stack.length>1){ e.preventDefault(); exitSub(); return; }
  if(e.key==='Escape' && stack.length>1){ exitSub(); return; }
  if(e.key.toLowerCase()==='f'){ fsBtn.click(); return; }
  if(e.key==='ArrowRight') go((idx+1)%DOC.scenes.length);
  if(e.key==='ArrowLeft') go((idx-1+DOC.scenes.length)%DOC.scenes.length);
  if(e.key===' '){ e.preventDefault(); pp.click(); }
});
function tick(t) {
  const dt = Math.min(100, t - last); last = t;
  const cyc = (t % 2200) / 2200;
  pulses.forEach(p => { const pe = document.getElementById(p.p), ce = document.getElementById(p.c); if(pe&&ce){ const l=pe.getTotalLength(); if(l>2){ const pt=pe.getPointAtLength(((cyc+p.o)%1)*l); ce.setAttribute('cx',pt.x); ce.setAttribute('cy',pt.y); }}});
  if(playing && DOC.enableScenes !== false && DOC.scenes.length>1){ prog += dt/SPEEDS[speedIdx]; if(prog>=1){ prog=0; idx=(idx+1)%DOC.scenes.length; render(); } bar.style.width=(prog*100)+'%'; }
  requestAnimationFrame(tick);
}
render(); requestAnimationFrame(tick);
</script>
</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}_presentation.html`);
}
