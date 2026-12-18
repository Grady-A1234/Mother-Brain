import * as THREE from './vendor/three.module.js';

/* ---------- AGENTS (no personal data lives in this file) ---------- */
const AGENTS = [
  { key:'mother',   code:'MB', name:'MOTHER BRAIN',       role:'COMMAND CORE',      color:'#5ee6f0', id:'agent_2001ma3pvz22ep0by6906ejjgqth' },
  { key:'soccer',   code:'SR', name:'SOCCER RECRUITER',   role:'COACH CHANNEL · FC', color:'#3dffa8', id:'agent_0601ma3pw14ef2dsq7z4cx1m684j' },
  { key:'baseball', code:'BR', name:'BASEBALL RECRUITER', role:'COACH CHANNEL · BB', color:'#ff5a5a', id:'agent_8201ma3pw2wnefw9frebfmvpt9wv' },
  { key:'college',  code:'CW', name:'COLLEGE WATCH',      role:'CAMPUS INTEL',      color:'#4f9dff', id:'agent_6001ma3pw5yjeqdb5zbmw7hbqg2m' },
  { key:'deadline', code:'DK', name:'DEADLINE KEEPER',    role:'TIMELINE OPS',      color:'#ffd23f', id:'agent_9101ma3qdxpeeerbezef4mbxjpba' },
  { key:'scholar',  code:'SH', name:'SCHOLARSHIP HUNTER', role:'MERIT SWEEP',       color:'#ff9f3a', id:'agent_8501ma3qdzhcew9ve48cv8h8m6h1' },
  { key:'cost',     code:'CR', name:'COST RANKER',        role:'NET PRICE MATRIX',  color:'#c9a6ff', id:'agent_3701ma3qe76cf1frdd5pnbgjxcw3' },
  { key:'career',   code:'CS', name:'CAREER SCOUT',       role:'CO-OP · SALARY',    color:'#e0b07a', id:'agent_8101ma3qe1cjf2fv3f5rjd1f2g3g' },
  { key:'research', code:'RA', name:'RESEARCH AGENT',     role:'DEEP QUERY',        color:'#ff4f8b', id:'agent_9201ma3qed1hfxwtbse2jw9thw6w' },
];
const byKey = k => AGENTS.find(a => a.key === k) || AGENTS[0];
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;

let active = AGENTS[0];
let conv = null, connecting = false, switching = false, sessionStart = 0, mode = 'listening';
let inVol = 0, outVol = 0;
const DPR = Math.min(window.devicePixelRatio || 1, 2);

/* ---------- CLOCK ---------- */
function tick(){
  const d = new Date();
  $('hh').textContent = String(d.getHours()).padStart(2,'0');
  $('mm').textContent = String(d.getMinutes()).padStart(2,'0');
  $('ss').textContent = String(d.getSeconds()).padStart(2,'0');
  $('date').textContent = d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'2-digit'}).toUpperCase().replace(',', ' ·');
  if (conv && sessionStart){ const s = Math.floor((Date.now()-sessionStart)/1000); $('sessT').textContent = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; }
}
setInterval(tick, 1000); tick();

/* ---------- AGENT GRID ---------- */
function buildGrid(){
  const g = $('grid'); g.innerHTML = '';
  AGENTS.forEach((a,i) => {
    const b = document.createElement('button');
    b.className = 'agent' + (a === active ? ' on' : '');
    b.style.setProperty('--ac', a.color);
    const n = document.createElement('span'); n.className='n'; n.textContent = String(i+1).padStart(2,'0');
    const c = document.createElement('div'); c.className='code'; c.textContent = a.code;
    const nm = document.createElement('div'); nm.className='nm'; nm.textContent = a.name;
    const led = document.createElement('i'); led.className='led';
    b.append(n,c,nm,led);
    b.onclick = () => { primeMic(); if (a !== active) switchTo(a.key, '', true); else if (!conv) connect(); };
    g.appendChild(b);
  });
  $('gridMeta').textContent = `09 ONLINE · ${conv ? 1 : 0} ACTIVE`;
}

function setTheme(a){
  document.documentElement.style.setProperty('--c', a.color);
  $('idName').textContent = a.name;
  $('idRole').textContent = a.role;
  $('idTag').textContent = `ACTIVE AGENT · ${String(AGENTS.indexOf(a)+1).padStart(2,'0')} / 09`;
  $('afCode').textContent = a.code; $('afName').textContent = a.name;
  buildGrid();
}

function setState(txt, core){
  $('idState').textContent = txt;
  if (core){ $('sCore').textContent = core; }
  $('dCore').className = 'dot' + (conv ? ' on' : connecting ? ' warn' : '');
  $('dVox').className = 'dot' + (conv ? ' on' : '');
  $('sVox').textContent = conv ? (mode === 'speaking' ? 'TRANSMIT' : 'LISTENING') : 'STANDBY';
  $('voxMeta').textContent = conv ? 'VOX.LIVE' : 'VOX.STANDBY';
  const e = $('engage'); e.classList.toggle('live', !!conv); e.classList.toggle('busy', connecting || switching);
  $('engageTxt').textContent = conv ? 'DISCONNECT' : connecting ? 'LINKING…' : 'ENGAGE';
}

function toast(t){ const el=$('toast'); el.textContent=t; el.classList.add('on'); clearTimeout(toast._t); toast._t=setTimeout(()=>el.classList.remove('on'),3200); }

/* ---------- TRANSCRIPT ---------- */
let lines = 0;
function addLine(who, text, me){
  const li = document.createElement('li'); if (me) li.className='me';
  const s = document.createElement('span'); s.textContent = who;
  const t = document.createElement('div'); t.textContent = text;
  li.append(s,t); const ul=$('transcript'); ul.appendChild(li); ul.scrollTop = ul.scrollHeight;
  lines++; $('trMeta').textContent = `${lines} LINES`;
}
function caption(who, text){
  const c = $('caption'); c.innerHTML='';
  const w = document.createElement('span'); w.className='who'; w.textContent = who;
  const t = document.createElement('span'); c.append(w,t);
  let i=0; clearInterval(caption._t);
  caption._t = setInterval(()=>{ i+=2; t.textContent = text.slice(0,i); if(i>=text.length) clearInterval(caption._t); }, 16);
}
function addScan(text, payload){
  const ul=$('scan'); const m = ul.querySelector('.muted'); if (m) m.remove();
  const li=document.createElement('li'); li.textContent = text;
  if (payload){ const b=document.createElement('button'); b.textContent='OPEN ›'; b.onclick=()=>showVisual(payload); li.appendChild(b); }
  ul.prepend(li); while (ul.children.length>6) ul.lastChild.remove();
}

/* ---------- VOICE SESSION ---------- */
// Keep one mic stream open for the whole visit: no repeat permission prompts,
// and iOS keeps allowing audio when agents hand off without a fresh tap.
let keepAlive = null;
function primeMic(){
  if (keepAlive || !navigator.mediaDevices) return Promise.resolve();
  return navigator.mediaDevices.getUserMedia({ audio:true }).then(s => { keepAlive = s; }).catch(()=>{});
}
async function connect(handoff){
  if (conv || connecting) return;
  await primeMic();
  if (!window.ElevenLabsClient){ toast('VOICE ENGINE FAILED TO LOAD'); return; }
  connecting = true; setState('LINKING TO ' + active.name, 'LINKING');
  const agent = active;
  try{
    const c = await window.ElevenLabsClient.Conversation.startSession({
      agentId: agent.id,
      clientTools: {
        switch_agent: async ({ agent: k, context }) => { queueSwitch(k, context || ''); return 'Switching now.'; },
        show_visual: async (p) => { showVisual(p); addScan(`${(p.title||'VISUAL').toUpperCase()} · ${(p.parts||[]).length} LAYERS`, p); return 'Shown on screen.'; },
      },
      onConnect: () => { sessionStart = Date.now(); },
      onDisconnect: () => { if (conv === c){ conv = null; sessionStart = 0; setState('TAP THE CORE TO TALK','IDLE'); buildGrid(); } },
      onError: (m) => { toast(String(m||'VOICE ERROR').toUpperCase().slice(0,80)); },
      onModeChange: ({ mode: m }) => { mode = m; setState(m === 'speaking' ? `${agent.name.split(' ')[0]} IS SPEAKING` : 'LISTENING · GO AHEAD', m === 'speaking' ? 'TRANSMIT' : 'ACTIVE'); },
      onMessage: ({ message, source, role }) => {
        const isMe = (role || source) === 'user';
        addLine(isMe ? 'YOU' : agent.code, message, isMe);
        caption(isMe ? 'YOU' : agent.name, message);
      },
      onAgentToolRequest: (r) => { if (r && r.tool_name === 'web_lookup') addScan('WEB LOOKUP · SEARCHING…'); },
    });
    conv = c; connecting = false;
    if (handoff) { try { c.sendContextualUpdate(handoff); } catch(e){} }
    setState('LISTENING · GO AHEAD', 'ACTIVE'); buildGrid();
  }catch(e){
    connecting = false; conv = null;
    const msg = String(e && (e.message||e)).toLowerCase();
    toast(msg.includes('permission') || msg.includes('notallowed') ? 'ALLOW THE MICROPHONE TO TALK' : 'COULD NOT CONNECT · TRY AGAIN');
    setState('TAP THE CORE TO TALK','IDLE');
  }
}
async function disconnect(){
  const c = conv; conv = null; sessionStart = 0;
  if (c) { try { await c.endSession(); } catch(e){} }
  setState('TAP THE CORE TO TALK','IDLE'); buildGrid();
}
$('engage').onclick = () => { if (conv) { disconnect(); } else { primeMic(); connect(); } };
$('core').onclick = () => { if (!conv && !connecting) { primeMic(); connect(); } };

let pendingSwitch = null;
function queueSwitch(k, ctx){
  pendingSwitch = { k, ctx, at: performance.now() };
}
// Let the current agent finish its "bringing in X" line before the handoff.
setInterval(() => {
  if (!pendingSwitch || switching) return;
  const waited = performance.now() - pendingSwitch.at;
  if ((mode !== 'speaking' && waited > 700) || waited > 4500){
    const { k, ctx } = pendingSwitch; pendingSwitch = null; switchTo(k, ctx, true);
  }
}, 150);

async function switchTo(k, ctx, autoConnect){
  const next = byKey(k); if (switching || next === active) return;
  switching = true; setState('REROUTING…','SWITCH');
  const from = active; const wasLive = !!conv || autoConnect;
  core.collapse();                          // implode current agent
  if (conv) disconnect();
  await sleep(650);
  active = next; setTheme(next); core.setColor(next.color);
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  const af = $('agentFlash'); af.classList.remove('go'); void af.offsetWidth; af.classList.add('go');
  $('idName').classList.remove('glitch'); void $('idName').offsetWidth; $('idName').classList.add('glitch');
  core.burst();                             // new agent blows up into view
  if (navigator.vibrate) navigator.vibrate([18,40,18]);
  await sleep(900);
  switching = false; setState('TAP THE CORE TO TALK','IDLE');
  if (wasLive){
    const note = `Handoff inside the Mother Brain app: the user was just talking with ${from.name.toLowerCase()} and switched to you.` + (ctx ? ` They want: ${ctx}` : '') + ' Pick up right away in one or two sentences.';
    connect(note);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- CORE: 3D particle constellation ---------- */
const core = (() => {
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:false, alpha:true, powerPreference:'high-performance' });
  renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0,0,6.2);
  const root = new THREE.Group(); scene.add(root);

  const N = 2200, R = 1.55;
  const pos = new Float32Array(N*3), seed = new Float32Array(N*4);
  const rnd = mulberry(7);
  // clusters give the "constellation" look: dense core, filaments, outer shell
  const hubs = Array.from({length:26}, () => randDir(rnd).multiplyScalar(R*(0.25+rnd()*0.75)));
  for (let i=0;i<N;i++){
    let p;
    const r = rnd();
    if (r < 0.42){ const h = hubs[(rnd()*hubs.length)|0]; p = h.clone().add(randDir(rnd).multiplyScalar(Math.pow(rnd(),1.6)*0.42)); }
    else if (r < 0.80){ p = randDir(rnd).multiplyScalar(R*Math.pow(rnd(),0.55)); }
    else { p = randDir(rnd).multiplyScalar(R*(0.92+rnd()*0.12)); }
    if (p.length() > R*1.05) p.setLength(R*1.05);
    pos.set([p.x,p.y,p.z], i*3);
    const big = rnd() < 0.07;
    seed.set([rnd(), big ? 2.4+rnd()*2.2 : 0.6+rnd()*1.1, rnd(), rnd()], i*4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed,4));
  const U = {
    uTime:{value:0}, uColor:{value:new THREE.Color('#5ee6f0')}, uAmp:{value:0}, uScale:{value:1},
    uCollapse:{value:0}, uBurst:{value:0}, uPR:{value:DPR}, uSize:{value:1}
  };
  const mat = new THREE.ShaderMaterial({
    uniforms:U, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 seed; uniform float uTime,uAmp,uScale,uCollapse,uBurst,uPR,uSize;
      varying float vA; varying float vCore;
      void main(){
        vec3 p = position;
        float r = length(p);
        float n = sin(uTime*0.9 + seed.x*40.0) * 0.5 + 0.5;
        p *= 1.0 + uAmp*(0.10 + 0.22*seed.z)*n;                       // voice breathing
        p += normalize(p+1e-4) * sin(uTime*2.0 + r*6.0 + seed.w*6.28)*0.015*(1.0+uAmp*4.0);
        p *= mix(1.0, 0.02, uCollapse);                                // implode
        p *= 1.0 + uBurst*(0.9 + 1.6*seed.z);                          // explode outward
        p *= uScale;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.65 + 0.35*sin(uTime*3.0 + seed.x*80.0);
        gl_PointSize = seed.y * uSize * (1.0 + uAmp*0.8) * tw * uPR * (5.2 / -mv.z) * 3.2;
        vCore = 1.0 - smoothstep(0.0, 1.2, r);
        vA = (0.35 + 0.65*tw) * (1.0 - uBurst*0.55) * (1.0 - uCollapse*0.3);
      }`,
    fragmentShader:`
      uniform vec3 uColor; varying float vA; varying float vCore;
      void main(){
        vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.0, d); a = pow(a, 1.7);
        float hot = smoothstep(0.18, 0.0, d);
        vec3 col = mix(uColor, vec3(1.0), clamp(hot*0.8 + vCore*0.55, 0.0, 1.0));
        gl_FragColor = vec4(col, a * vA);
      }`
  });
  const pts = new THREE.Points(geo, mat); root.add(pts);

  // filaments: connect near neighbours
  const lp = [];
  for (let i=0;i<N;i+=3){
    const ax=pos[i*3], ay=pos[i*3+1], az=pos[i*3+2]; let links=0;
    for (let j=i+1;j<Math.min(N,i+180) && links<2;j++){
      const dx=pos[j*3]-ax, dy=pos[j*3+1]-ay, dz=pos[j*3+2]-az;
      if (dx*dx+dy*dy+dz*dz < 0.05){ lp.push(ax,ay,az,pos[j*3],pos[j*3+1],pos[j*3+2]); links++; }
    }
  }
  const lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lp,3));
  const lmat = new THREE.LineBasicMaterial({ color:'#5ee6f0', transparent:true, opacity:.16, blending:THREE.AdditiveBlending, depthWrite:false });
  const lines = new THREE.LineSegments(lgeo, lmat); root.add(lines);

  // inner glow + shockwave
  const glowTex = radialTex();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:'#5ee6f0', transparent:true, opacity:.55, blending:THREE.AdditiveBlending, depthWrite:false }));
  glow.scale.set(2.6,2.6,1); scene.add(glow);
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.992,1.0,160), new THREE.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  scene.add(shock);

  let rotY = 0, rotX = 0.35, velY = 0.0016, drag = null;
  let collapseT = 0, collapseTarget = 0, burst = 0, shockT = 1;
  const col = new THREE.Color('#5ee6f0'), colTarget = new THREE.Color('#5ee6f0');

  $('core').addEventListener('pointerdown', e => { drag = { x:e.clientX, y:e.clientY, moved:0 }; });
  window.addEventListener('pointermove', e => { if (!drag) return; const dx=e.clientX-drag.x, dy=e.clientY-drag.y; drag.moved+=Math.abs(dx)+Math.abs(dy); rotY += dx*0.006; rotX = clamp(rotX+dy*0.004,-1.2,1.2); velY = dx*0.0006; drag.x=e.clientX; drag.y=e.clientY; });
  window.addEventListener('pointerup', () => { if (drag && drag.moved > 8) $('core').dataset.dragged = '1'; drag = null; setTimeout(()=>delete $('core').dataset.dragged, 50); });

  function resize(){
    const r = canvas.getBoundingClientRect(); const s = Math.max(10, r.width);
    renderer.setSize(s, s, false); camera.aspect = 1; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  return {
    setColor(hex){ colTarget.set(hex); },
    collapse(){ collapseTarget = 1; },
    burst(){ collapseTarget = 0; collapseT = 0; burst = 1; shockT = 0; },
    frame(t, amp){
      U.uTime.value = t;
      U.uAmp.value = lerp(U.uAmp.value, amp, 0.18);
      collapseT = lerp(collapseT, collapseTarget, 0.14);
      U.uCollapse.value = collapseT;
      burst *= 0.93; U.uBurst.value = burst > 0.001 ? easeOutBack(1-burst) * burst : 0;
      U.uScale.value = 1 + Math.sin(t*0.6)*0.012;
      col.lerp(colTarget, 0.06); U.uColor.value.copy(col); lmat.color.copy(col); glow.material.color.copy(col);
      lmat.opacity = 0.10 + U.uAmp.value*0.18;
      glow.material.opacity = 0.32 + U.uAmp.value*0.5 + burst*0.6 + collapseT*0.5;
      const gs = 2.4 + U.uAmp.value*0.9 + burst*1.6 - collapseT*1.2; glow.scale.set(gs,gs,1);
      shockT = Math.min(1, shockT + 0.018); const se = 1 - Math.pow(1-shockT, 3);
      shock.scale.setScalar(0.2 + se*3.2); shock.material.opacity = (1-shockT)*0.9; shock.material.color.copy(col).lerp(new THREE.Color('#ffffff'), 0.5);
      if (!drag){ rotY += velY; velY = lerp(velY, 0.0016 + U.uAmp.value*0.006, 0.02); }
      root.rotation.set(rotX, rotY, 0);
      renderer.render(scene, camera);
    }
  };
})();
$('core').addEventListener('click', e => { if ($('core').dataset.dragged) e.stopImmediatePropagation(); }, true);

/* ---------- COMPASS RING (2D overlay) ---------- */
const ring = (() => {
  const cv = $('ring'), ctx = cv.getContext('2d'); let S = 0;
  function resize(){ const r=cv.getBoundingClientRect(); S=r.width; cv.width=S*DPR; cv.height=S*DPR; }
  new ResizeObserver(resize).observe(cv); resize();
  return (t, amp, color) => {
    if (!S) return;
    ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,S,S);
    const c = S/2, R = S*0.47;
    ctx.strokeStyle = hexA(color,.22); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(c,c,R,0,Math.PI*2); ctx.stroke();
    // rotating degree ticks
    const rot = t*0.04;
    ctx.save(); ctx.translate(c,c); ctx.rotate(rot);
    for (let d=0; d<360; d+=3){
      const a = d*Math.PI/180, major = d%30===0, mid = d%15===0;
      const l = major ? 12 : mid ? 7 : 3.5;
      ctx.strokeStyle = hexA(color, major ? .65 : .28);
      ctx.beginPath(); ctx.moveTo(Math.cos(a)*(R-1), Math.sin(a)*(R-1)); ctx.lineTo(Math.cos(a)*(R-1-l), Math.sin(a)*(R-1-l)); ctx.stroke();
      if (major){
        ctx.save(); ctx.rotate(a + Math.PI/2); ctx.fillStyle = hexA('#bfe9ee', .55);
        ctx.font = `${Math.max(8,S*0.016)}px JetBrains Mono, monospace`; ctx.textAlign='center';
        ctx.fillText(String(d).padStart(3,'0'), 0, -(R-1-l-S*0.028)); ctx.restore();
      }
    }
    ctx.restore();
    // inner arcs reacting to voice
    const r2 = R*0.86;
    ctx.lineWidth = 2; ctx.strokeStyle = hexA(color,.55 + amp*.4);
    for (let k=0;k<3;k++){
      const s = -t*0.3 + k*2.1, len = 0.25 + amp*0.9 + 0.12*Math.sin(t+k);
      ctx.beginPath(); ctx.arc(c,c,r2,s,s+len); ctx.stroke();
    }
    ctx.lineWidth = 1; ctx.setLineDash([2,6]); ctx.strokeStyle = hexA(color,.25);
    ctx.beginPath(); ctx.arc(c,c,R*0.93,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
    // fixed markers: top (amber), left & right
    ctx.fillStyle = '#ffb347';
    tri(ctx, c, c-R-10, 7, Math.PI);
    ctx.fillStyle = hexA('#d9f3f6',.7);
    tri(ctx, c-R-10, c, 6, -Math.PI/2); tri(ctx, c+R+10, c, 6, Math.PI/2);
    // side brackets
    ctx.strokeStyle = hexA(color,.5);
    [[-1],[1]].forEach(([s]) => { ctx.beginPath(); ctx.arc(c,c,R+18, s>0?-0.35:Math.PI-0.35, s>0?0.35:Math.PI+0.35); ctx.stroke(); });
  };
})();
function tri(ctx,x,y,s,rot){ ctx.save(); ctx.translate(x,y); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(0,-s); ctx.lineTo(s*.8,s*.6); ctx.lineTo(-s*.8,s*.6); ctx.closePath(); ctx.fill(); ctx.restore(); }

/* ---------- VOICE LINE waveform ---------- */
const wave = (() => {
  const cv = $('wave'), ctx = cv.getContext('2d'); let W=0,H=60;
  function resize(){ W = cv.getBoundingClientRect().width; cv.width = W*DPR; cv.height = H*DPR; }
  new ResizeObserver(resize).observe(cv); resize();
  return (t, color) => {
    ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,H);
    let data = null;
    try { if (conv) data = mode === 'speaking' ? conv.getOutputByteFrequencyData() : conv.getInputByteFrequencyData(); } catch(e){}
    const bars = Math.floor(W/4);
    for (let i=0;i<bars;i++){
      let v = data && data.length ? data[Math.floor(i/bars*data.length*0.7)]/255 : 0;
      if (!conv) v = 0.04 + 0.03*Math.sin(t*2 + i*0.3);
      const h = Math.max(1, v*H*0.9);
      ctx.fillStyle = i%7===0 ? hexA('#ff9f3a',.8) : hexA(color, .35 + v*.65);
      ctx.fillRect(i*4, H/2-h/2, 2, h);
    }
  };
})();

/* ---------- MAIN LOOP ---------- */
const t0 = performance.now();
function loop(){
  const t = (performance.now()-t0)/1000;
  if (conv){ try { inVol = conv.getInputVolume() || 0; outVol = conv.getOutputVolume() || 0; } catch(e){ inVol=outVol=0; } }
  else { inVol = lerp(inVol,0,.1); outVol = lerp(outVol,0,.1); }
  const amp = clamp(Math.max(outVol*1.6, inVol*1.2), 0, 1);
  core.frame(t, amp);
  ring(t, amp, active.color);
  wave(t, active.color);
  $('barFill').style.width = (amp*100).toFixed(0) + '%';
  $('inLvl').textContent = String(Math.round(inVol*99)).padStart(2,'0');
  $('outLvl').textContent = String(Math.round(outVol*99)).padStart(2,'0');
  if (viz.on) viz.frame(t);
  requestAnimationFrame(loop);
}

/* ---------- VISUAL OVERLAY: exploded 3D diagram + web picture ---------- */
const viz = (() => {
  const canvas = $('vizGl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
  renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100); camera.position.set(0, 0.4, 9);
  const root = new THREE.Group(); scene.add(root);
  let parts = [], labels = [], explode = 0, explodeTarget = 1, rotY = -0.5, rotX = 0.15, drag = null;
  const AX = new THREE.Vector3(1, 0.42, -0.35).normalize();
  const setAxis = () => (innerWidth < innerHeight ? AX.set(0.42, 0.9, -0.3) : AX.set(1, 0.42, -0.35)).normalize();
  const TEAL = new THREE.Color('#5ee6f0'), AMBER = new THREE.Color('#ff9f3a');

  const dotMat = (color, size=0.05, op=0.95) => new THREE.PointsMaterial({ color, size:size*1.9, transparent:true, opacity:op, blending:THREE.AdditiveBlending, depthWrite:false, map:radialTex(), alphaTest:0.01 });
  const lineMat = (color, op=0.6) => new THREE.LineBasicMaterial({ color, transparent:true, opacity:op, blending:THREE.AdditiveBlending, depthWrite:false });

  function ringPts(r, n, jitter=0, z=0){ const a=[]; for(let i=0;i<n;i++){ const t=i/n*Math.PI*2; const rr=r+(Math.random()-.5)*jitter; a.push(Math.cos(t)*rr, Math.sin(t)*rr, z+(Math.random()-.5)*jitter*.5); } return a; }
  function arcSegs(r, segs, z=0){ const a=[]; for(let s=0;s<segs;s++){ const st=Math.random()*Math.PI*2, len=0.2+Math.random()*0.9; for(let k=0;k<12;k++){ const t1=st+len*k/12, t2=st+len*(k+1)/12; a.push(Math.cos(t1)*r,Math.sin(t1)*r,z, Math.cos(t2)*r,Math.sin(t2)*r,z); } } return a; }

  function makePart(i, n){
    const g = new THREE.Group();
    const kind = i % 5, base = 1.0 + 0.55*Math.sin((i+1)/n*Math.PI);
    const main = i % 2 ? AMBER : TEAL, alt = i % 2 ? TEAL : AMBER;
    if (kind === 0){            // dotted concentric rings
      for (let k=0;k<4;k++){ const geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts(base*(0.55+k*0.16), 90+k*40, 0.02),3)); g.add(new THREE.Points(geo, dotMat(k===2?alt:main, 0.045))); }
      const lg=new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(arcSegs(base*1.15, 6),3)); g.add(new THREE.LineSegments(lg, lineMat(main,.7)));
    } else if (kind === 1){     // gear ring with teeth
      const a=[]; const teeth=36; for(let t=0;t<teeth;t++){ const th=t/teeth*Math.PI*2; for(let k=0;k<6;k++){ const r=base*(0.9+ (k%3)*0.06); a.push(Math.cos(th+k*0.01)*r, Math.sin(th+k*0.01)*r, (k<3?-0.06:0.06)); } }
      const geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(a.concat(ringPts(base*0.82, 160, 0.01)),3)); g.add(new THREE.Points(geo, dotMat(main, 0.05)));
      const lg=new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(arcSegs(base*0.7, 4).concat(arcSegs(base*1.05,5)),3)); g.add(new THREE.LineSegments(lg, lineMat(alt,.6)));
    } else if (kind === 2){     // coil cylinder
      const a=[]; const turns=14, per=60, len=0.9; for(let k=0;k<turns*per;k++){ const th=k/per*Math.PI*2; a.push(Math.cos(th)*base*0.38, Math.sin(th)*base*0.38, -len/2 + len*k/(turns*per)); }
      const geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(a,3)); g.add(new THREE.Points(geo, dotMat(main, 0.035)));
      const r2=new THREE.BufferGeometry(); r2.setAttribute('position', new THREE.Float32BufferAttribute(ringPts(base*0.6,120,0.02,-len/2).concat(ringPts(base*0.6,120,0.02,len/2)),3)); g.add(new THREE.Points(r2, dotMat(alt, 0.05)));
    } else if (kind === 3){     // particle core cluster
      const a=[]; for(let k=0;k<1400;k++){ const v=randDir(Math.random).multiplyScalar(base*0.55*Math.pow(Math.random(),0.5)); a.push(v.x, v.y, v.z*0.7); }
      const geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(a,3)); g.add(new THREE.Points(geo, dotMat(AMBER, 0.045, .85)));
      const r2=new THREE.BufferGeometry(); r2.setAttribute('position', new THREE.Float32BufferAttribute(ringPts(base*0.75,140,0.04),3)); g.add(new THREE.Points(r2, dotMat(TEAL, 0.05)));
    } else {                    // segmented frame + spokes
      const a=arcSegs(base*1.0, 8).concat(arcSegs(base*0.8, 6)); const sp=[];
      for(let k=0;k<12;k++){ const th=k/12*Math.PI*2; sp.push(Math.cos(th)*base*0.3,Math.sin(th)*base*0.3,0, Math.cos(th)*base*0.78,Math.sin(th)*base*0.78,0); }
      const lg=new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(a.concat(sp),3)); g.add(new THREE.LineSegments(lg, lineMat(main,.65)));
      const geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts(base*0.3,60,0.01),3)); g.add(new THREE.Points(geo, dotMat(alt,0.06)));
    }
    // orient ring plane perpendicular to the explode axis
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), AX);
    g.userData = { spin:(Math.random()-.5)*0.6, idx:i };
    return g;
  }

  function build(p){
    setAxis(); root.clear(); parts = []; $('vizLabels').innerHTML = ''; labels = [];
    const names = (Array.isArray(p.parts) && p.parts.length ? p.parts : ['Outer shell','Frame','Core','Control','Base']).slice(0,7).map(s => String(s).slice(0,28));
    names.forEach((nm,i) => {
      const g = makePart(i, names.length); root.add(g); parts.push(g);
      const el = document.createElement('div'); el.className='plabel';
      const b = document.createElement('b'); b.textContent = String(i+1).padStart(2,'0');
      el.append(b, document.createTextNode(nm.toUpperCase()));
      $('vizLabels').appendChild(el); labels.push(el);
    });
    // axis spine
    const sp = new THREE.BufferGeometry(); const L = 4.2;
    sp.setAttribute('position', new THREE.Float32BufferAttribute([-AX.x*L,-AX.y*L,-AX.z*L, AX.x*L,AX.y*L,AX.z*L],3));
    root.add(new THREE.Line(sp, new THREE.LineDashedMaterial({ color:'#5ee6f0', dashSize:.08, gapSize:.12, transparent:true, opacity:.35 })).computeLineDistances());
    explode = 0; explodeTarget = 1; $('vizToggle').textContent = 'ASSEMBLE';
  }

  canvas.addEventListener('pointerdown', e => { drag = { x:e.clientX, y:e.clientY }; });
  canvas.addEventListener('pointermove', e => { if(!drag) return; rotY += (e.clientX-drag.x)*0.008; rotX = clamp(rotX + (e.clientY-drag.y)*0.005, -1, 1); drag = { x:e.clientX, y:e.clientY }; });
  window.addEventListener('pointerup', () => drag = null);
  $('vizToggle').onclick = () => { explodeTarget = explodeTarget ? 0 : 1; $('vizToggle').textContent = explodeTarget ? 'ASSEMBLE' : 'EXPLODE'; };
  $('vizClose').onclick = () => { api.on = false; $('viz').classList.remove('on'); };

  function resize(){ const w = innerWidth, h = innerHeight; renderer.setSize(w,h,false); camera.aspect = w/h; camera.fov = w < h ? 62 : 42; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  const v = new THREE.Vector3();

  const api = {
    on:false, build,
    frame(t){
      explode = lerp(explode, explodeTarget, 0.035);
      const n = parts.length, portrait = innerWidth < innerHeight, spacing = (portrait ? 0.95 : 1.25) * (7/Math.max(5,n+1)) * (1 + 0.12*Math.sin(t*0.8));
      parts.forEach((g,i) => {
        const off = (i - (n-1)/2) * spacing * explode + (i - (n-1)/2)*0.12;
        g.position.copy(AX).multiplyScalar(off);
        g.rotateZ(g.userData.spin*0.01);
        v.copy(g.position).applyMatrix4(root.matrixWorld).project(camera);
        const el = labels[i]; if (!el) return;
        const x = (v.x*.5+.5)*innerWidth, y = (-v.y*.5+.5)*innerHeight;
        const side = i % 2 ? -1 : 1;
        el.style.left = (x + side*Math.min(120, innerWidth*0.16) - (side<0 ? el.offsetWidth+28 : 0)) + 'px';
        el.style.top = (y - side*40) + 'px';
        el.style.opacity = explode > 0.6 ? 1 : 0;
      });
      if (!drag) rotY += 0.0025;
      root.rotation.set(rotX, rotY, 0);
      root.updateMatrixWorld();
      renderer.render(scene, camera);
    }
  };
  return api;
})();

async function showVisual(p){
  p = p || {};
  $('vizTitle').textContent = `${active.code} · ${String(p.title||'VISUAL').slice(0,40)}`;
  $('vizTxt').textContent = 'ACQUIRING SIGNAL…'; $('vizSrc').textContent = '';
  const img = $('vizImg'); img.classList.remove('ok'); img.removeAttribute('src');
  const st = $('vizStats'); st.innerHTML = '';
  (Array.isArray(p.stats) ? p.stats : []).slice(0,4).forEach((s,i) => { const d=document.createElement('div'); d.textContent = String(s).slice(0,40); d.style.opacity=0; st.appendChild(d); setTimeout(()=>{d.style.transition='opacity .5s'; d.style.opacity=1;}, 500+i*250); });
  viz.build(p); viz.on = true; $('viz').classList.add('on');
  try{
    const info = await wiki(String(p.image_query || p.title || ''));
    if (info){
      if (info.img){ img.onload = () => img.classList.add('ok'); img.src = info.img; }
      $('vizTxt').textContent = info.text || '';
      $('vizSrc').textContent = 'SOURCE · WIKIPEDIA · ' + (info.title||'').toUpperCase();
    } else $('vizTxt').textContent = 'NO IMAGE FOUND FOR THIS QUERY.';
  }catch(e){ $('vizTxt').textContent = 'IMAGE LINK OFFLINE.'; }
}
async function wiki(q){
  if (!q) return null;
  const sum = async t => { const r = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g,'_'))); if (!r.ok) return null; const j = await r.json(); if (j.type === 'disambiguation') return null; return { title:j.title, text:j.extract, img:(j.originalimage||j.thumbnail||{}).source }; };
  let res = await sum(q);
  if (!res || !res.img){
    const r = await fetch('https://en.wikipedia.org/w/rest.php/v1/search/page?limit=3&q=' + encodeURIComponent(q));
    if (r.ok){ const j = await r.json(); for (const pg of (j.pages||[])){ const s = await sum(pg.key || pg.title); if (s && s.img){ res = s; break; } } }
  }
  return res;
}

/* ---------- helpers ---------- */
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function randDir(r){ const u = r()*2-1, th = r()*Math.PI*2, s = Math.sqrt(1-u*u); return new THREE.Vector3(s*Math.cos(th), u, s*Math.sin(th)); }
function easeOutBack(x){ const c1=1.70158, c3=c1+1; return 1 + c3*Math.pow(x-1,3) + c1*Math.pow(x-1,2); }
function hexA(hex,a){ const n=parseInt(hex.slice(1),16); return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`; }
var _rt; function radialTex(){ if (_rt) return _rt; const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d'); const gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.2,'rgba(255,255,255,.55)'); gr.addColorStop(.5,'rgba(255,255,255,.12)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); _rt=new THREE.CanvasTexture(c); return _rt; }

/* ---------- boot ---------- */
setTheme(active); setState('TAP THE CORE TO TALK','IDLE');
core.burst();
requestAnimationFrame(loop);
window.MB = { showVisual, switchTo }; // handy for testing
if (location.hash === '#demo') setTimeout(() => showVisual({ title:'Robot arm', image_query:'Industrial robot', parts:['Gripper','Wrist servo','Forearm','Elbow joint','Shoulder motor','Base'], stats:['6 AXES','PAYLOAD 5 KG','REACH 850 MM'] }), 300);
