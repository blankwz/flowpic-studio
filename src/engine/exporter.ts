import { toPng } from 'html-to-image';
import type { FlowPicDocument } from '../schema/flowpic';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(title: string): string {
  return (title || 'flowpic').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_').replace(/^_|_$/g, '') || 'flowpic';
}

export function exportJSON(doc: FlowPicDocument) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}.flowpic.json`);
}

export async function exportStagePNG(stageElement: HTMLElement, title: string, sceneLabel: string) {
  const dataUrl = await toPng(stageElement, {
    backgroundColor: '#09090b',
    pixelRatio: 2,
    cacheBust: true,
  });
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  downloadBlob(blob, `${slug(title)}_${slug(sceneLabel)}.png`);
}

/**
 * Exports a completely self-contained, zero-dependency HTML presentation file
 * that anyone can double-click to play or screen-record.
 */
export function exportStandaloneHTML(doc: FlowPicDocument) {
  const safeJson = JSON.stringify(doc).replace(/<\/script>/gi, '<\\/script>');
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${doc.title} — FlowPic Presentation</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #09090b; color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Microsoft YaHei", sans-serif; }
  body { background-image: radial-gradient(rgba(255,255,255,0.085) 1px, transparent 1px); background-size: 24px 24px; display: flex; flex-direction: column; }
  .top { height: 48px; padding: 0 20px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06); background: rgba(9,9,11,0.85); }
  .brand { display: flex; align-items: center; gap: 10px; font-size: 13.5px; font-weight: 600; }
  .sub { color: #8b8b96; font-weight: 400; font-size: 12.5px; }
  .btn { border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05); color: #e4e4e7; font-size: 12px; padding: 4px 10px; border-radius: 7px; cursor: pointer; }
  .vp { flex: 1; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .scaler { position: relative; width: 1280px; height: 640px; transform-origin: center center; }
  .cam { position: absolute; inset: 0; transform-origin: 640px 280px; transition: transform 0.68s cubic-bezier(0.22,1,0.36,1); }
  svg.edges { position: absolute; inset: 0; width: 1280px; height: 640px; overflow: visible; pointer-events: none; z-index: 10; }
  .nodes { position: absolute; inset: 0; z-index: 20; }
  .nd { position: absolute; transition: left .65s cubic-bezier(.22,1,.36,1), top .65s cubic-bezier(.22,1,.36,1), width .65s cubic-bezier(.22,1,.36,1), height .65s cubic-bezier(.22,1,.36,1), opacity .45s ease, border-color .35s ease; }
  .nd.hidden { opacity: 0; pointer-events: none; transform: scale(.96); }
  .nd.dim { opacity: 0.14; }
  .nd.context { opacity: 0.74; }
  .nd.focus { opacity: 1; }
  .card { background: #131316; border: 1px solid rgba(255,255,255,0.1); border-radius: 13px; padding: 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .card.focus { border-color: rgba(255,255,255,0.88); background: #16161b; box-shadow: 0 8px 32px rgba(0,0,0,0.55); }
  .card.vertical { flex-direction: column; justify-content: center; text-align: center; padding: 10px; }
  .card.compact { justify-content: center; border-radius: 10px; }
  .grp { border: 1px dashed rgba(255,255,255,0.16); border-radius: 16px; background: rgba(255,255,255,0.012); }
  .grp.focus { border-color: rgba(255,255,255,0.55); }
  .glbl { position: absolute; top: -11px; left: 20px; background: #09090b; padding: 1px 8px; font-size: 11.5px; color: #a1a1aa; }
  .gbox { background: rgba(16,16,20,0.88); border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
  .gbox.focus { border-color: rgba(255,255,255,0.88); }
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
</style>
</head>
<body>
<div class="top">
  <div class="brand"><span id="hT"></span><span class="sub" id="hS"></span></div>
  <button class="btn" id="pp">暂停</button>
</div>
<div class="vp" id="vp">
  <div class="scaler" id="sc"><div class="cam" id="cam"><svg class="edges" id="svg" viewBox="0 0 1280 640"></svg><div class="nodes" id="nds"></div></div></div>
  <div class="dock-wrap"><div class="dock"><div class="tabs" id="tabs"></div><div class="cap"><div class="czh" id="czh"></div><div class="cen" id="cen"></div></div><div class="bar" id="bar"></div></div></div>
</div>
<script>
const DOC = ${safeJson};
let idx = 0, playing = true, prog = 0, last = performance.now(), pulses = [];
const hT = document.getElementById('hT'), hS = document.getElementById('hS'), pp = document.getElementById('pp');
const vp = document.getElementById('vp'), sc = document.getElementById('sc'), cam = document.getElementById('cam');
const svg = document.getElementById('svg'), nds = document.getElementById('nds'), tabs = document.getElementById('tabs');
const czh = document.getElementById('czh'), cen = document.getElementById('cen'), bar = document.getElementById('bar');
hT.textContent = DOC.title; hS.textContent = DOC.subtitle || '';
function scale() { const r = vp.getBoundingClientRect(); const k = Math.min((r.width-24)/1280, (r.height-110)/610, 1.18); sc.style.transform = 'translateY(-30px) scale(' + k + ')'; }
window.addEventListener('resize', scale); scale();
function eff(n, s) { const ov = (s.overrides && s.overrides[n.id]) || {}; return Object.assign({}, n, ov, { vis: (s.states && s.states[n.id]) || 'context' }); }
function port(n, p, o) { o = o ?? 0.5; if(p==='top') return {x:n.x+n.w*o,y:n.y}; if(p==='bottom') return {x:n.x+n.w*o,y:n.y+n.h}; if(p==='left') return {x:n.x,y:n.y+n.h*o}; return {x:n.x+n.w,y:n.y+n.h*o}; }
function pathD(a, b) { const dx=b.x-a.x, dy=b.y-a.y; if(Math.abs(dx)<2||Math.abs(dy)<2) return 'M '+a.x+' '+a.y+' L '+b.x+' '+b.y; const my=a.y+dy/2, r=Math.min(10,Math.abs(dx)/2,Math.abs(dy)/2), sx=dx>0?1:-1, sy=dy>0?1:-1; return 'M '+a.x+' '+a.y+' L '+a.x+' '+(my-sy*r)+' Q '+a.x+' '+my+' '+(a.x+sx*r)+' '+my+' L '+(b.x-sx*r)+' '+my+' Q '+b.x+' '+my+' '+b.x+' '+(my+sy*r)+' L '+b.x+' '+b.y; }
const doms = new Map();
function render() {
  const s = DOC.scenes[idx], map = new Map();
  DOC.nodes.forEach(n => {
    const e = eff(n, s); map.set(n.id, e);
    let d = doms.get(n.id); if(!d){ d = document.createElement('div'); nds.appendChild(d); doms.set(n.id, d); }
    d.className = 'nd ' + e.vis + ' ' + (e.type==='group'?'grp':e.type==='grid-group'?'gbox':'card') + (e.variant?' '+e.variant:'');
    d.style.left=e.x+'px'; d.style.top=e.y+'px'; d.style.width=e.w+'px'; d.style.height=e.h+'px';
    if(e.type==='group') d.innerHTML='<div class="glbl">'+e.title+'</div>';
    else if(e.type==='grid-group') d.innerHTML='<div style="font-size:11.5px;text-align:center;color:#d4d4d8;">'+e.title+' ('+(e.items||[]).length+')</div>'+(e.variant==='compact'?'':'<div class="gitems" style="grid-template-columns:repeat('+(e.cols||3)+',1fr)">'+(e.items||[]).map(i=>'<div class="gitem"><div class="t" style="font-size:11.5px">'+i.title+'</div><div class="s" style="font-size:9.5px">'+(i.sub||'')+'</div></div>').join('')+'</div>');
    else d.innerHTML='<div><div class="t">'+e.title+'</div>'+(e.subtitle&&e.variant!=='compact'?'<div class="s">'+e.subtitle+'</div>':'')+'</div>'+(e.badge&&e.variant!=='compact'&&e.variant!=='vertical'?'<div class="badge">'+e.badge+'</div>':'');
  });
  const c = s.camera || {scale:1,tx:0,ty:0};
  cam.style.transform = 'translate('+(c.tx||0)+'px,'+(c.ty||0)+'px) scale('+(c.scale||1)+')';
  const edges = (DOC.edges||[]).concat(s.extraEdges||[]); pulses = [];
  svg.innerHTML = edges.map((ed, i) => {
    const a = map.get(ed.from), b = map.get(ed.to); if(!a||!b||a.vis==='hidden'||b.vis==='hidden') return '';
    const p1 = port(a, ed.fromPort||'bottom', ed.fromOffset), p2 = port(b, ed.toPort||'top', ed.toOffset), d = pathD(p1, p2);
    const dim = a.vis==='dim'||b.vis==='dim';
    if(!dim && ed.pulse!==false) pulses.push({p:'ep'+i, c:'ec'+i, o:(i*0.23)%1});
    return '<g opacity="'+(dim?0.14:0.85)+'"><path id="ep'+i+'" d="'+d+'" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.3"/><circle cx="'+p1.x+'" cy="'+p1.y+'" r="3" fill="#09090b" stroke="rgba(255,255,255,0.75)"/><circle cx="'+p2.x+'" cy="'+p2.y+'" r="3" fill="#09090b" stroke="rgba(255,255,255,0.75)"/>'+(!dim&&ed.pulse!==false?'<circle id="ec'+i+'" cx="'+p1.x+'" cy="'+p1.y+'" r="2.5" fill="#fff"/>':'')+(ed.label?'<text x="'+((p1.x+p2.x)/2)+'" y="'+((p1.y+p2.y)/2-4)+'" fill="#a1a1aa" font-size="11" text-anchor="middle">'+ed.label+'</text>':'')+'</g>';
  }).join('');
  tabs.innerHTML = DOC.scenes.map((x, i) => '<button class="tab '+(i===idx?'active':'')+'" onclick="go('+i+')">'+x.label+'</button>').join('');
  czh.textContent = s.captionZh||''; cen.textContent = s.captionEn||'';
}
window.go = function(i){ idx = i; prog = 0; render(); };
pp.onclick = function(){ playing = !playing; pp.textContent = playing ? '暂停' : '播放'; };
window.addEventListener('keydown', e => { if(e.key==='ArrowRight') go((idx+1)%DOC.scenes.length); if(e.key==='ArrowLeft') go((idx-1+DOC.scenes.length)%DOC.scenes.length); if(e.key===' '){ e.preventDefault(); pp.click(); }});
function tick(t) {
  const dt = Math.min(100, t - last); last = t;
  const cyc = (t % 2200) / 2200;
  pulses.forEach(p => { const pe = document.getElementById(p.p), ce = document.getElementById(p.c); if(pe&&ce){ const l=pe.getTotalLength(); if(l>2){ const pt=pe.getPointAtLength(((cyc+p.o)%1)*l); ce.setAttribute('cx',pt.x); ce.setAttribute('cy',pt.y); }}});
  if(playing && DOC.scenes.length>1){ prog += dt/(DOC.autoPlayMs||3600); if(prog>=1){ prog=0; idx=(idx+1)%DOC.scenes.length; render(); } bar.style.width=(prog*100)+'%'; }
  requestAnimationFrame(tick);
}
render(); requestAnimationFrame(tick);
</script>
</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `${slug(doc.title)}_presentation.html`);
}
