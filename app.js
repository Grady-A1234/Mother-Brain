import * as THREE from './vendor/three.module.js';

/* ---------- AGENTS (no personal data lives in this file) ---------- */
const AGENTS = [
  { key:'mother',   code:'MB', name:'MOTHER BRAIN',       color:'#5ee6f0', id:'agent_2001ma3pvz22ep0by6906ejjgqth' },
  { key:'soccer',   code:'SR', name:'SOCCER RECRUITER',   color:'#3dffa8', id:'agent_0601ma3pw14ef2dsq7z4cx1m684j' },
  { key:'baseball', code:'BR', name:'BASEBALL RECRUITER', color:'#ff5a5a', id:'agent_8201ma3pw2wnefw9frebfmvpt9wv' },
  { key:'college',  code:'CW', name:'COLLEGE WATCH',      color:'#4f9dff', id:'agent_6001ma3pw5yjeqdb5zbmw7hbqg2m' },
  { key:'deadline', code:'DK', name:'DEADLINE KEEPER',    color:'#ffd23f', id:'agent_9101ma3qdxpeeerbezef4mbxjpba' },
  { key:'scholar',  code:'SH', name:'SCHOLARSHIP HUNTER', color:'#ff9f3a', id:'agent_8501ma3qdzhcew9ve48cv8h8m6h1' },
  { key:'cost',     code:'CR', name:'COST RANKER',        color:'#c9a6ff', id:'agent_3701ma3qe76cf1frdd5pnbgjxcw3' },
  { key:'career',   code:'CS', name:'CAREER SCOUT',       color:'#e0b07a', id:'agent_8101ma3qe1cjf2fv3f5rjd1f2g3g' },
  { key:'research', code:'RA', name:'RESEARCH AGENT',     color:'#ff4f8b', id:'agent_9201ma3qed1hfxwtbse2jw9thw6w' },
];
const byKey = k => AGENTS.find(a => a.key === k) || AGENTS[0];
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DPR = Math.min(window.devicePixelRatio || 1, 2);

let active = AGENTS[0];
let conv = null, connecting = false, switching = false, mode = 'listening';
let inVol = 0, outVol = 0;

/* ---------- CLOCK ---------- */

/* ---------- UI STATE ---------- */
function setTheme(a){
  document.documentElement.style.setProperty('--c', a.color);
  const n = $('idName'); n.textContent = a.name; n.classList.remove('swap'); void n.offsetWidth; n.classList.add('swap');
  $('afName').textContent = a.name;
}
function setState(txt){
  $('idState').textContent = txt;
  $('dot').className = 'dot' + (conv ? ' on' : connecting ? ' warn' : '');
  $('sVox').textContent = conv ? (mode === 'speaking' ? 'SPEAKING' : 'LISTENING') : connecting ? 'LINKING' : 'STANDBY';
  const e = $('engage'); e.classList.toggle('live', !!conv); e.classList.toggle('busy', connecting || switching);
  $('engageTxt').textContent = conv ? 'END CALL' : connecting ? 'CONNECTING…' : 'TAP TO TALK';
}
function toast(t){ const el=$('toast'); el.textContent=t; el.classList.add('on'); clearTimeout(toast._t); toast._t=setTimeout(()=>el.classList.remove('on'),3200); }

/* ---------- TRANSCRIPT ---------- */
function addLine(who, text, me){
  const ul = $('transcript'); const e = ul.querySelector('.empty'); if (e) e.remove();
  const li = document.createElement('li'); if (me) li.className='me';
  const s = document.createElement('span'); s.textContent = who; if (!me) s.style.color = active.color;
  const t = document.createElement('div'); t.textContent = text;
  li.append(s,t); ul.appendChild(li); ul.scrollTop = ul.scrollHeight;
  while (ul.children.length > 60) ul.firstChild.remove();
}

/* ---------- VOICE SESSION ---------- */
// One mic stream stays open for the visit: no repeat prompts, and iOS keeps
// allowing audio when agents hand off without a fresh tap.
let keepAlive = null;
function primeMic(){
  if (keepAlive || !navigator.mediaDevices) return Promise.resolve();
  return navigator.mediaDevices.getUserMedia({ audio:true }).then(s => { keepAlive = s; }).catch(()=>{});
}
async function connect(handoff){
  if (conv || connecting) return;
  if (!window.ElevenLabsClient){ toast('VOICE ENGINE FAILED TO LOAD'); return; }
  await primeMic();
  connecting = true; setState('CONNECTING');
  const agent = active;
  try{
    const c = await window.ElevenLabsClient.Conversation.startSession({
      agentId: agent.id,
      clientTools: {
        switch_agent: async ({ agent: k, context }) => { setTimeout(() => switchTo(k, context || '', true), 250); return 'Switching now. Say one short line like "bringing them in" and stop.'; },
        show_visual: async (p) => { showVisual(p); return 'Shown on screen.'; },
        open_on_phone: async (p) => { offerOpen(p); return 'Button is on screen; the user taps it to open.'; },
      },
      onDisconnect: () => { if (conv === c){ conv = null; setState('READY'); } },
      onError: (m) => { toast(String(m||'VOICE ERROR').toUpperCase().slice(0,80)); },
      onModeChange: ({ mode: m }) => { if (conv === c || !conv) mode = m; if (!switching) setState(m === 'speaking' ? 'SPEAKING' : 'LISTENING'); },
      onMessage: ({ message, source, role }) => { const me = (role || source) === 'user'; addLine(me ? 'YOU' : agent.code, message, me); },
    });
    conv = c; connecting = false;
    if (handoff) { try { c.sendContextualUpdate(handoff); } catch(e){} }
    setState('LISTENING');
  }catch(e){
    connecting = false; conv = null;
    const msg = String(e && (e.message||e)).toLowerCase();
    toast(msg.includes('permission') || msg.includes('notallowed') ? 'ALLOW THE MICROPHONE TO TALK' : 'COULD NOT CONNECT · TRY AGAIN');
    setState('READY');
  }
}
async function disconnect(){
  const c = conv; conv = null;
  if (c) { try { await c.endSession(); } catch(e){} }
  setState('READY');
}
$('engage').onclick = () => { if (conv) disconnect(); else { primeMic(); connect(); } };

async function switchTo(k, ctx, autoConnect){
  const next = byKey(k); if (switching || next === active) return;
  switching = true; setState('BRINGING IN ' + next.name);
  const from = active; const wasLive = !!conv || autoConnect;
  // the old agent keeps talking while the orbs trade places
  await orb.transition(from, next);
  active = next; setTheme(next);
  if (conv){
    const t0 = performance.now(); let quietSince = 0;
    while (performance.now() - t0 < 6000){
      if (mode !== 'speaking'){ if (!quietSince) quietSince = performance.now(); else if (performance.now() - quietSince > 450) break; }
      else quietSince = 0;
      await sleep(100);
    }
    await disconnect();
  }
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  const af = $('agentFlash'); af.classList.remove('go'); void af.offsetWidth; af.classList.add('go');
  orb.bloom();
  if (navigator.vibrate) navigator.vibrate([16,40,16]);
  await sleep(350);
  switching = false; setState('READY');
  if (wasLive){
    const note = `Handoff inside the Mother Brain app: the user was just talking with ${from.name.toLowerCase()} and switched to you.` + (ctx ? ` They want: ${ctx}` : '') + ' Background only. After your greeting, stop and wait for the user to talk. Do not list tasks or ask a big question.';
    connect(note);
  }
}

/* ---------- OPEN THINGS ON THE PHONE ---------- */
// iOS only opens other apps from a real tap, so the agent puts up a button.
function offerOpen(p){
  const q = String((p && p.query) || '').trim(); if (!q) return;
  const t = (p && p.target) || 'google';
  const enc = encodeURIComponent(q);
  const url = t === 'youtube' ? 'https://www.youtube.com/results?search_query=' + enc
            : t === 'maps'    ? 'https://maps.apple.com/?q=' + enc
            : (t === 'amazon_music' || t === 'spotify') ? 'https://music.amazon.com/search/' + enc
            : t === 'tiktok'    ? 'https://www.tiktok.com/search?q=' + enc
            : t === 'instagram' ? 'https://www.instagram.com/explore/search/keyword/?q=' + enc
            : t === 'snapchat'  ? 'https://www.snapchat.com/'
            : t === 'link'    ? (/^https:\/\//i.test(q) ? q : 'https://www.google.com/search?q=' + enc)
            : 'https://www.google.com/search?q=' + enc;
  const box = $('open'); box.innerHTML = '';
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.className = 'open-btn';
  const k = document.createElement('span'); k.className = 'k'; k.textContent = ({youtube:'YOUTUBE',maps:'MAPS',amazon_music:'AMAZON MUSIC',spotify:'AMAZON MUSIC',tiktok:'TIKTOK',instagram:'INSTAGRAM',snapchat:'SNAPCHAT',google:'SEARCH',link:'OPEN LINK'})[t] || 'OPEN';
  const l = document.createElement('span'); l.className = 'l'; l.textContent = String((p && p.label) || q).slice(0, 40);
  a.append(k, l);
  const x = document.createElement('button'); x.className = 'open-x'; x.textContent = '✕'; x.onclick = () => box.classList.remove('on');
  a.onclick = () => setTimeout(() => box.classList.remove('on'), 400);
  box.append(a, x); box.classList.add('on');
  clearTimeout(offerOpen._t); offerOpen._t = setTimeout(() => box.classList.remove('on'), 60000);
}

/* ---------- THE ORB ---------- */
const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const orb = (() => {
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:'high-performance' });
  renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100); camera.position.set(0, 0, 6.6);
  const glowTex = radialTex();

  const U = { uTime:{value:0}, uAmp:{value:0}, uColor:{value:new THREE.Color(active.color)}, uScale:{value:1}, uFade:{value:1} };

  // 1. liquid glass sphere: flowing noise inside, soft fresnel rim
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 64), new THREE.ShaderMaterial({
    uniforms:U, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader: NOISE + `
      uniform float uTime,uAmp,uScale; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vD;
      void main(){
        vec3 p = position;
        float d = snoise(p*1.4 + vec3(0.0,0.0,uTime*0.35)) * (0.035 + uAmp*0.16) + snoise(p*3.2 - uTime*0.6)*uAmp*0.05;
        p += normal * d; p *= uScale; vD = d;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: NOISE + `
      uniform float uTime,uAmp,uFade; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vD;
      void main(){
        float f = 1.0 - max(dot(vN, vV), 0.0);
        float rim = pow(f, 2.6);
        float flow = snoise(vP*2.0 + vec3(uTime*0.25, -uTime*0.18, uTime*0.1))*0.5+0.5;
        float veins = smoothstep(0.55, 0.95, snoise(vP*4.5 + uTime*0.3)*0.5+0.5);
        vec3 deep = uColor*0.22;
        vec3 col = mix(deep, uColor, flow*0.7 + rim*0.6);
        col += vec3(1.0) * (rim*rim*0.55 + veins*0.18*(0.6+uAmp));
        float a = (0.16 + flow*0.18 + rim*0.85 + veins*0.12) * uFade;
        gl_FragColor = vec4(col, a);
      }`
  }));
  const mainG = new THREE.Group(); scene.add(mainG);
  mainG.add(shell);

  // 2. hot inner core
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xffffff, transparent:true, opacity:.55, blending:THREE.AdditiveBlending, depthWrite:false }));
  core.scale.set(1.3,1.3,1); mainG.add(core);
  // 3. wide soft bloom
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:active.color, transparent:true, opacity:.5, blending:THREE.AdditiveBlending, depthWrite:false }));
  bloom.scale.set(4.6,4.6,1); mainG.add(bloom);

  // 4. drifting dust inside the orb
  const DN = 700, dp = new Float32Array(DN*3), ds = new Float32Array(DN);
  for (let i=0;i<DN;i++){ const v = randDir(Math.random).multiplyScalar(0.92*Math.cbrt(Math.random())); dp.set([v.x,v.y,v.z], i*3); ds[i] = Math.random(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp,3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds,1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms:U, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`uniform float uTime,uAmp,uScale; attribute float seed; varying float vA;
      void main(){ vec3 p = position; float a = uTime*(0.15+seed*0.25); p.xz = mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; p *= uScale*(1.0+uAmp*0.12);
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.5+0.5*sin(uTime*2.0+seed*60.0); vA = tw; gl_PointSize = (1.0+seed*1.8)*(1.0+uAmp)*${DPR.toFixed(1)}*(7.0/-mv.z); }`,
    fragmentShader:`uniform vec3 uColor; uniform float uFade; varying float vA;
      void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(mix(uColor,vec3(1.0),0.5), a*vA*0.45*uFade); }`
  }));
  mainG.add(dust);

  // 5. small agent orbs in orbit, with fading light trails. Each agent keeps
  //    its own orbit, so a switch only swaps two orbs and nothing else jumps.
  const TRAIL = 40;
  const orbitOf = {};
  AGENTS.forEach((a, i) => {
    orbitOf[a.key] = { r: 1.65 + (i % 3) * 0.28, tilt: new THREE.Euler((Math.random()-.5)*1.3, (Math.random()-.5)*1.3, (i/AGENTS.length)*Math.PI),
                       speed: (0.22 + Math.random()*0.18) * (i%2 ? 1 : -1), phase: i/AGENTS.length*Math.PI*2 };
  });
  const orbitPos = (key, tt, out = new THREE.Vector3()) => { const o = orbitOf[key]; const a = o.phase + tt*o.speed; return out.set(Math.cos(a)*o.r, 0, Math.sin(a)*o.r).applyEuler(o.tilt); };

  let orbiters = [];
  function makeHead(color){
    const head = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color, transparent:true, opacity:.9, blending:THREE.AdditiveBlending, depthWrite:false }));
    glow.scale.set(.42,.42,1);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xffffff, transparent:true, opacity:.95, blending:THREE.AdditiveBlending, depthWrite:false }));
    dot.scale.set(.12,.12,1);
    head.add(glow, dot); return { head, glow, dot };
  }
  function buildOrbiters(exclude){
    orbiters.forEach(o => scene.remove(o.group));
    orbiters = AGENTS.filter(a => !exclude.includes(a)).map(a => {
      const group = new THREE.Group(); const { head, glow, dot } = makeHead(a.color);
      const tp = new Float32Array(TRAIL*3), tc = new Float32Array(TRAIL*3);
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp,3)); tg.setAttribute('color', new THREE.BufferAttribute(tc,3));
      const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors:true, transparent:true, opacity:.7, blending:THREE.AdditiveBlending, depthWrite:false }));
      group.add(head, trail); scene.add(group);
      return { agent:a, group, head, glow, dot, trail, tp, tc, scr:{x:0,y:0}, born:-1 };
    });
  }
  buildOrbiters([active]);

  // the old main orb, shrinking out to its new orbit during a switch
  const ghost = makeHead('#ffffff'); ghost.head.visible = false; scene.add(ghost.head);

  const v = new THREE.Vector3(), from = new THREE.Vector3(), ctrl = new THREE.Vector3(), tmp = new THREE.Vector3();
  let tr = null, now = 0, bloomKick = 0;
  const col = new THREE.Color(active.color), colTarget = new THREE.Color(active.color);
  const easeIO = x => x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x+2, 3)/2;
  const D = 1.9;
  const smooth = x => x*x*x*(x*(x*6-15)+10);
  const cFrom = new THREE.Color(), cTo = new THREE.Color();

  function resize(){ const r = canvas.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(canvas); resize();

  // taps: small orb = switch agent, anywhere else = talk
  $('core').addEventListener('click', e => {
    const r = canvas.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 36;
    orbiters.forEach(o => { const d = Math.hypot(o.scr.x - x, o.scr.y - y); if (d < bd){ bd = d; best = o; } });
    primeMic();
    if (best) switchTo(best.agent.key, '', true);
    else if (!conv && !connecting && !switching) connect();
  });

  return {
    transition(old, next){
      return new Promise(res => {
        orbitPos(next.key, now, from);                       // where the small orb is right now
        const tmpO = orbitOf[old.key]; orbitOf[old.key] = orbitOf[next.key]; orbitOf[next.key] = tmpO; // old takes its slot
        ctrl.copy(from).multiplyScalar(0.55).add(tmp.set(0, 0.2, 0.9)); // swing toward the viewer
        buildOrbiters([old, next]);
        ghost.glow.material.color.set(old.color); ghost.head.visible = true;
        cFrom.copy(col); cTo.set(next.color); colTarget.set(next.color);
        tr = { t0: now, old, next, res };
      });
    },
    bloom(){ bloomKick = 1; },
    frame(t, amp){
      now = t;
      U.uTime.value = t; U.uAmp.value = lerp(U.uAmp.value, amp, 0.15);
      bloomKick *= 0.95;
      const breathe = 1 + Math.sin(t*0.9)*0.018;

      if (tr){
        const p = clamp((t - tr.t0) / D, 0, 1), e = smooth(p);
        // incoming orb: curved flight from its orbit to the center, growing as it comes
        const a = 1 - e; mainG.position.set(
          a*a*from.x + 2*a*e*ctrl.x, a*a*from.y + 2*a*e*ctrl.y, a*a*from.z + 2*a*e*ctrl.z);
        const grow = 0.12 + 0.88*smooth(clamp(p*1.08 - 0.04, 0, 1));
        mainG.scale.setScalar(Math.max(0.05, grow));
        U.uFade.value = 0.55 + 0.45*e;
        col.copy(cFrom).lerp(cTo, smooth(clamp((p-0.15)/0.7,0,1)));
        // outgoing orb: big soft glow that shrinks out to its new orbit
        const g = smooth(clamp(p*1.1, 0, 1));
        orbitPos(tr.old.key, t, tmp); ghost.head.position.copy(tmp).multiplyScalar(g);
        const gs = lerp(2.6, 0.42, g) * (1 + amp*0.35*(1-g)); ghost.glow.scale.set(gs, gs, 1); ghost.dot.scale.set(lerp(.9,.12,g), lerp(.9,.12,g), 1);
        ghost.glow.material.opacity = lerp(.55, .9, g);
        if (p >= 1){
          const done = tr; tr = null; ghost.head.visible = false; mainG.position.set(0,0,0); mainG.scale.setScalar(1); U.uFade.value = 1;
          buildOrbiters([done.next]); orbiters.forEach(o => { if (o.agent === done.old) o.born = t; });
          done.res();
        }
      }
      U.uScale.value = breathe * (1 + U.uAmp.value*0.08 + bloomKick*0.12);
      if (!tr) col.lerp(colTarget, 0.07); U.uColor.value.copy(col); bloom.material.color.copy(col);
      bloom.material.opacity = (0.5 + U.uAmp.value*0.35) + bloomKick*0.35;
      const bs = 3.9 + U.uAmp.value*0.9 + bloomKick*0.7; bloom.scale.set(bs,bs,1);
      core.material.opacity = (0.35 + U.uAmp.value*0.45) + bloomKick*0.6;
      const cs = 1.1 + U.uAmp.value*0.6 + bloomKick*0.8; core.scale.set(cs,cs,1);
      shell.rotation.y = t*0.12; shell.rotation.x = Math.sin(t*0.2)*0.2;

      const rect = canvas.getBoundingClientRect();
      orbiters.forEach(o => {
        orbitPos(o.agent.key, t, v); o.head.position.copy(v);
        const s = 1 + Math.sin(t*3 + o.agent.key.length)*0.08; o.glow.scale.set(.42*s,.42*s,1);
        const hidden = v.z < -0.15 && Math.hypot(v.x, v.y) < 1.0;
        o.glow.material.opacity = hidden ? .25 : .9; o.dot.material.opacity = hidden ? .3 : .95;
        const c = new THREE.Color(o.agent.color);
        const trailLen = o.born < 0 ? TRAIL : Math.min(TRAIL, Math.floor((t - o.born) / 0.045));   // a fresh orb grows its trail
        for (let k=0;k<TRAIL;k++){ orbitPos(o.agent.key, t - Math.min(k, trailLen)*0.045, tmp); o.tp.set([tmp.x,tmp.y,tmp.z], k*3); const f = k <= trailLen ? Math.pow(1-k/TRAIL, 1.6)*0.85 : 0; o.tc.set([c.r*f,c.g*f,c.b*f], k*3); }
        o.trail.geometry.attributes.position.needsUpdate = true; o.trail.geometry.attributes.color.needsUpdate = true;
        const pr = v.clone().project(camera); o.scr.x = (pr.x*.5+.5)*rect.width; o.scr.y = (-pr.y*.5+.5)*rect.height;
      });
      renderer.render(scene, camera);
    }
  };
})();

/* ---------- MAIN LOOP ---------- */
const t0 = performance.now();
function loop(){
  const t = (performance.now()-t0)/1000;
  if (conv){ try { inVol = conv.getInputVolume() || 0; outVol = conv.getOutputVolume() || 0; } catch(e){ inVol=outVol=0; } }
  else { inVol = lerp(inVol,0,.1); outVol = lerp(outVol,0,.1); }
  orb.frame(t, clamp(Math.max(outVol*1.7, inVol*1.1), 0, 1));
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
setTheme(active); setState('READY');
orb.bloom();
requestAnimationFrame(loop);
window.MB = { showVisual, switchTo };
if (location.hash === '#switch') setTimeout(() => switchTo('soccer','',false), 400);
if (location.hash === '#demo') setTimeout(() => showVisual({ title:'Robot arm', image_query:'Industrial robot', parts:['Gripper','Wrist servo','Forearm','Elbow joint','Shoulder motor','Base'], stats:['6 AXES','PAYLOAD 5 KG','REACH 850 MM'] }), 300);
// widget deep links: #agent=soccer brings that orb in on open
{ const m = location.hash.match(/^#agent=(\w+)/); if (m && byKey(m[1]) !== active) setTimeout(() => switchTo(m[1], '', false), 500); }
