import { hasDrawing, loadDrawing } from './visual-data.js';

// Diagram colours and lighting are independent of the original model renderer.
const colors = ['#44463f', '#dc4943', '#219567', '#367dd3', '#eab430', '#ebe9dc', '#98a3a6', '#e48b35', '#cd7ca2', '#55a7aa'];
const decoded = new Map();
const initialView = { yaw: -0.88, pitch: 0.40, zoom: 1, panX: 0, panY: 0 };
const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);

function drawingId(model) {
  const key = typeof model === 'string' ? model : model?.code || model?.id;
  return String(key || '').toUpperCase();
}

const componentParents = new Map([['A0295-STOOL', 'A0295'], ['A0295-DESK', 'A0295'], ['A0169-TABLE', 'A0169']]);

export function hasModelGeometry(model) {
  const id = drawingId(model);
  return typeof DecompressionStream !== 'undefined' && hasDrawing(componentParents.get(id) ?? id);
}

function componentGeometry([points, shapes], id) {
  // Seat-frame bounds from the respective manufacturer QDFs, on our 5 mm grid.
  // The A0295 stool has 11 tubes and three panels; the A0169 chair has 13 tubes and one panel.
  const [maxY, minZ, maxZ] = id === 'A0169-TABLE' ? [80, -80, 0] : [40, 20, 100];
  const seatPoint = points.map(([x, y, z]) => x >= -80 && x <= 0 && y >= 0 && y <= maxY && z >= minZ && z <= maxZ);
  const selected = shapes.filter(shape => shape.slice(2).every(index => seatPoint[index]) === (id === 'A0295-STOOL'));
  const indices = [...new Set(selected.flatMap(shape => shape.slice(2)))];
  const lookup = new Map(indices.map((old, i) => [old, i]));
  return [indices.map(i => points[i]), selected.map(([kind, color, ...vertices]) => [kind, color, ...vertices.map(i => lookup.get(i))])];
}

async function decode(id) {
  const parent = componentParents.get(id);
  const binary = Uint8Array.from(atob(await loadDrawing(parent ?? id)), ch => ch.charCodeAt(0));
  const json = await new Response(new Blob([binary]).stream().pipeThrough(new DecompressionStream('deflate'))).json();
  const [points, shapes] = parent ? componentGeometry(json, id) : json;
  const limits = [[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
  for (const point of points) point.forEach((value,i) => {
    limits[0][i] = Math.min(value,limits[0][i]);
    limits[1][i] = Math.max(value,limits[1][i]);
  });
  const center = mix(...limits,0.5);
  return { points:points.map(p=>p.map((v,i)=>v-center[i])), shapes };
}

function getDrawing(id) {
  if (!decoded.has(id)) {
    if (decoded.size >= 80) decoded.delete(decoded.keys().next().value);
    decoded.set(id, decode(id).catch(error=>{ decoded.delete(id); throw error; }));
  }
  return decoded.get(id);
}

const shades = new Map();
function shade(index,amount) {
  const key = `${index},${amount}`;
  if (!shades.has(key)) {
    const base=colors[index] || colors[0];
    const channels=[1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
    const target=amount<0?0:255;
    shades.set(key, `rgb(${channels.map(v=>Math.round(v+(target-v)*Math.abs(amount))).join(',')})`);
  }
  return shades.get(key);
}

function polygon(ctx, pts, fill, stroke=null, width=1) {
  ctx.beginPath();
  pts.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  if (fill) { ctx.fillStyle=fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
}

function line(ctx, a,b, width, colour) {
  ctx.lineWidth=width; ctx.strokeStyle=colour;
  ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
}

function tube(ctx,a,b,radius,color) {
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if (length<0.2) return;
  let nx=-dy/length*radius, ny=dx/length*radius;
  if (ny>0 || (Math.abs(ny)<0.02 && nx>0)) { nx=-nx; ny=-ny; }
  const paint=ctx.createLinearGradient(a[0]+nx,a[1]+ny,a[0]-nx,a[1]-ny);
  paint.addColorStop(0,shade(color,-0.13));
  paint.addColorStop(0.19,shade(color,0.41));
  paint.addColorStop(0.37,shade(color,0.16));
  paint.addColorStop(0.70,shade(color,-0.03));
  paint.addColorStop(1,shade(color,-0.32));
  line(ctx,a,b,radius*2,paint);
}

function paint(canvas, model, view, interactive) {
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const box=canvas.getBoundingClientRect();
  const width=Math.max(150,box.width || 400),height=Math.max(94,box.height || (interactive?300:175));
  const density=Math.min(window.devicePixelRatio || 1, 2.5);
  if (canvas.width!==Math.round(width*density) || canvas.height!==Math.round(height*density)) {
    canvas.width=Math.round(width*density); canvas.height=Math.round(height*density);
  }
  ctx.setTransform(density,0,0,density,0,0); ctx.clearRect(0,0,width,height);
  const cosine=Math.cos(view.yaw),sine=Math.sin(view.yaw),up=Math.sin(view.pitch),forward=Math.cos(view.pitch);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const projected=model.points.map(([x,y,z])=>{
    const front=sine*x+cosine*z, u=cosine*x-sine*z, v=up*front-forward*y;
    left=Math.min(u,left);right=Math.max(u,right);top=Math.min(top,v);bottom=Math.max(bottom,v);
    return [u,v,forward*front+up*y];
  });
  const scale=view.zoom*Math.min((width*(interactive?0.86:0.87))/(right-left+15),height*(interactive?0.87:0.83)/(bottom-top+15));
  const originX = width/2 + view.panX;
  const originY = height*0.49 + view.panY;
  const pts=projected.map(([x,y,z])=>[(x-(left+right)/2)*scale+originX,(y-(top+bottom)/2)*scale+originY,z]);
  const radius=Math.max(0.58,4.7*scale);
  const pieces=[];
  const add=(kind,color,vertices,bias=0)=>pieces.push({kind,color,vertices,depth:vertices.reduce((n,p)=>n+p[2],0)/vertices.length+bias});
  const joints=new Set();
  for (const [kind,color,...indices] of model.shapes) {
    const verts=indices.map(i=>pts[i]);
    if (kind===0 || kind===5 || kind===4) {
      for (let i=1;i<verts.length;i++) {
        const a=verts[i-1],b=verts[i],m= mix(a,b,0.5);
        add(kind===5?'alu':'tube',color,[a,m]);add(kind===5?'alu':'tube',color,[m,b]);
      }
      if (kind!==5) { joints.add(indices[0]);joints.add(indices.at(-1)); }
    } else if (kind===3) {
      add('wheel',color,verts);
    } else {
      add(kind===2?'mesh':'panel',color,verts,-1);
    }
  }
  for (const i of joints) add('joint',0,[pts[i]],0.35);
  pieces.sort((a,b)=>a.depth-b.depth);
  const shadowY=(bottom-(top+bottom)/2)*scale+originY;
  ctx.save();ctx.translate(originX,shadowY+radius);ctx.scale(Math.max(8,Math.min(width*0.42,(right-left)*scale*0.43)),Math.max(3,Math.min(height*0.07,radius*2.2)));
  const shadow=ctx.createRadialGradient(0,0,0,0,0,1);shadow.addColorStop(0,'rgba(39,51,39,.15)');shadow.addColorStop(1,'rgba(39,51,39,0)');
  ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const {kind,color,vertices:v} of pieces) {
    const [a,b]=v;
    if(kind==='tube'||kind==='alu') tube(ctx,a,b,radius*(kind==='alu'?.48:1),color);
    else if(kind==='joint') {
      const r=radius*0.83;
      const g=ctx.createRadialGradient(a[0]-r*.35,a[1]-r*.45,0,a[0],a[1],r);
      g.addColorStop(0,'#939389');g.addColorStop(.38,'#55584d');g.addColorStop(1,'#35392e');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(a[0],a[1],r,0,Math.PI*2);ctx.fill();
    } else if(kind==='wheel') {
      polygon(ctx,v,shade(color,-.18),shade(color,-.4),Math.max(radius*.5,.6));
      const center=mix(v[0],v[8],.5);
      for(let j=0;j<16;j+=4) line(ctx,center,mix(center,v[j],.78),Math.max(.7,radius*.7),shade(color,.22));
      const ring=v.map(p=>mix(center,p,.21)); polygon(ctx,ring,shade(0,0));
    } else if(kind==='mesh') {
      polygon(ctx,v,null,shade(color,-.08),Math.max(.6,radius*.45));
      for(let i=1;i<9;i++) {
        line(ctx,mix(a,b,i/9),mix(v[3],v[2],i/9),.75,shade(color,.05));
        line(ctx,mix(a,v[3],i/9),mix(b,v[2],i/9),.75,shade(color,.05));
      }
    } else {
      const light=ctx.createLinearGradient(a[0],a[1],v[2][0]+.01,v[2][1]+.01);
      light.addColorStop(0,shade(color,.26));light.addColorStop(1,shade(color,-.08));
      polygon(ctx,v,light,shade(color,-.20),Math.max(.45,radius*.3));
    }
  }
}

function style(el,values) { Object.assign(el.style,values); return el; }

/** Mount a genuine model-specific diagram. Leave existing fallback markup intact when unavailable. */
const waiting = new Map();
const visiblePreviews = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    waiting.get(entry.target)?.();
    waiting.delete(entry.target);
    visiblePreviews.unobserve(entry.target);
  }
}, { rootMargin: '200px 0px' });
let cleanupFrame;
function whenNear(container, start) {
  if (!visiblePreviews) { start(); return; }
  waiting.set(container, start);
  visiblePreviews.observe(container);
  // Filtering can discard an entire page of cards before any come into view.
  if (cleanupFrame) return;
  cleanupFrame = requestAnimationFrame(() => {
    cleanupFrame = 0;
    for (const node of waiting.keys()) {
      if (node.isConnected) continue;
      visiblePreviews.unobserve(node);
      waiting.delete(node);
    }
  });
}

export function renderModelPreview(container, model, {interactive=false, onUnavailable}={}) {
  const id=drawingId(model);
  if (!hasModelGeometry(id)) return false;
  const root=style(document.createElement('div'),{width:'100%',height:'100%',position:'relative',display:'flex',flexDirection:'column',alignSelf:'stretch',minHeight:'0'});
  root.className='q-model-render';
  const canvas=style(document.createElement('canvas'),{display:'block',width:'100%',height:'100%',minHeight:'0',flex:'1 1 0',touchAction:interactive?'none':'auto'});
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${id} 模型结构示意`);
  root.append(canvas);
  let geometry,frame=0;
  const view={...initialView};
  const draw=()=>{ if (geometry && !frame) frame=requestAnimationFrame(()=>{frame=0;if(root.isConnected)paint(canvas,geometry,view,interactive);}); };
  if (interactive) {
    const bar=style(document.createElement('div'),{display:'flex',alignItems:'center',justifyContent:'center',flexWrap:'wrap',gap:'5px',padding:'4px 4px 7px',flex:'0 0 auto'});
    const actions=[['↶','左转',()=>view.yaw-=Math.PI/8],['↷','右转',()=>view.yaw+=Math.PI/8],['−','缩小',()=>view.zoom=Math.max(.65,view.zoom/1.2)],['＋','放大',()=>view.zoom=Math.min(3,view.zoom*1.2)],['复位','还原视角',()=>Object.assign(view,initialView)]];
    for (const [label,title,action] of actions) {
      const button=style(document.createElement('button'),{border:'1px solid #c6cfc3',borderRadius:'7px',padding:'2px 9px',minWidth:'34px',minHeight:'34px',background:'#fafbf3',color:'#254b37',fontFamily:'inherit',fontWeight:'700',fontSize:label==='复位'?'12px':'17px',cursor:'pointer',lineHeight:'1'});
      button.type='button';button.textContent=label;button.title=title;button.setAttribute('aria-label',title);
      button.addEventListener('click',event=>{event.stopPropagation();action();draw();});bar.append(button);
    }
    root.append(bar);
    let panMode = false;
    const mode = style(document.createElement('button'), {
      border:'1px solid #c6cfc3',borderRadius:'7px',padding:'2px 8px',minHeight:'34px',
      background:'#fafbf3',color:'#254b37',fontFamily:'inherit',fontWeight:'600',fontSize:'12px',cursor:'pointer'
    });
    mode.type = 'button'; mode.textContent = '平移'; mode.title = '切换拖动平移';
    mode.setAttribute('aria-pressed','false');
    mode.addEventListener('click', event => {
      event.stopPropagation(); panMode = !panMode;
      mode.setAttribute('aria-pressed',String(panMode));
      mode.style.background = panMode ? '#cce0ce' : '#fafbf3';
    });
    bar.append(mode);
    const touches = new Map();
    let gesture;
    const snapshot = () => {
      const [a,b] = [...touches.values()];
      if (!a) { gesture = null; canvas.style.cursor = 'grab'; return; }
      gesture = { x:a[0], y:a[1], ...view };
      if (b) {
        gesture.distance = Math.hypot(b[0]-a[0], b[1]-a[1]);
        gesture.x=(a[0]+b[0])/2; gesture.y=(a[1]+b[1])/2;
      }
    };
    canvas.style.cursor='grab';
    canvas.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || touches.size >= 2) return;
      touches.set(e.pointerId, [e.clientX,e.clientY]); snapshot();
      canvas.setPointerCapture(e.pointerId); canvas.style.cursor='grabbing';
    });
    canvas.addEventListener('pointermove', e => {
      if (!touches.has(e.pointerId) || !gesture) return;
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      if (touches.size===2) {
        const [a,b]=[...touches.values()];
        const distance=Math.hypot(b[0]-a[0],b[1]-a[1]);
        view.zoom=Math.min(3,Math.max(.65,gesture.zoom*distance/Math.max(1,gesture.distance)));
        view.panX=gesture.panX+(a[0]+b[0])/2-gesture.x;
        view.panY=gesture.panY+(a[1]+b[1])/2-gesture.y;
      } else if (panMode || e.shiftKey) {
        view.panX=gesture.panX+e.clientX-gesture.x;
        view.panY=gesture.panY+e.clientY-gesture.y;
      } else {
        view.yaw=gesture.yaw+(e.clientX-gesture.x)*.012;
        view.pitch=Math.max(-.45,Math.min(1.2,gesture.pitch+(e.clientY-gesture.y)*.007));
      }
      draw();
    });
    const release=e=>{ touches.delete(e.pointerId); snapshot(); };
    canvas.addEventListener('pointerup',release); canvas.addEventListener('pointercancel',release);

  }
  const start = () => getDrawing(id).then(data=>{
    if (!container.isConnected) return;
    geometry=data;
    container.replaceChildren(root);
    if (typeof ResizeObserver !== 'undefined') {
      const observer=new ResizeObserver(()=>{
        if (root.isConnected) draw();
        else observer.disconnect();
      });
      observer.observe(canvas);
    }
    draw();
  }).catch(()=>{ if (container.isConnected) onUnavailable?.(); });
  if (interactive) start(); else whenNear(container, start);
  return true;
}
