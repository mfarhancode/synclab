/**
 * SyncLab — experiments.js
 *
 * 16 working simulations across 5 subjects.
 * Depends on: window.DB, window.Sync, window.App  (app.js loads first)
 *
 * PHYSICS     : Projectile Motion · Simple Pendulum
 * CHEMISTRY   : Ideal Gas Law · pH Mixer
 * BIOLOGY     : Population Growth · Mendelian Genetics
 * MATHEMATICS : Quadratic Functions · Trigonometric Waves
 * CS SCHOOL   : Sorting Algorithms · Number Systems · Linear vs Binary Search · Stack & Queue
 * CS UNIVERSITY: Graph BFS / DFS · Tower of Hanoi · Hash Tables · Big-O Complexity
 */

'use strict';

/* ═══════════════════════════════════════════════════════════
   SHARED HELPERS
   ═══════════════════════════════════════════════════════════ */

function _el(id)  { return document.getElementById(id); }
function _v(id)   { const e = _el(id); return e ? parseFloat(e.value) : 0; }

function _bg(ctx, W, H) { ctx.fillStyle = '#060912'; ctx.fillRect(0, 0, W, H); }

function _grid(ctx, W, H, step) {
  step = step || 50;
  ctx.strokeStyle = 'rgba(148,163,184,0.06)'; ctx.lineWidth = 1;
  for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
  for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
}

async function _persist(id, title, inputs, outputs) {
  await window.DB.saveResult(id, title, inputs, outputs);
  await window.Sync.now();
  await window.Sync.updateBadge();
  window.App.toast('Saved locally 💾 — will sync when online.');
}

// Wire up a ResizeObserver so the canvas always fills its parent
function _watchCanvas(lab, cv) {
  lab._canvas = cv; lab._ctx = cv.getContext('2d');
  lab._ro = new ResizeObserver(() => {
    const p = cv.parentElement; if (!p) return;
    cv.width  = p.clientWidth  || 520;
    cv.height = p.clientHeight || 400;
    if (lab._draw) lab._draw();
  });
  requestAnimationFrame(() => {
    const p = cv.parentElement; if (!p) return;
    cv.width  = p.clientWidth  || 520;
    cv.height = p.clientHeight || 400;
    lab._ro.observe(p);
    if (lab._draw) lab._draw();
  });
}

function _cleanup(lab) {
  if (lab._anim)  { cancelAnimationFrame(lab._anim); lab._anim = null; }
  if (lab._timer) { clearTimeout(lab._timer); lab._timer = null; }
  if (lab._ro)    { lab._ro.disconnect(); lab._ro = null; }
}


/* ═══════════════════════════════════════════════════════════
   PHYSICS 1 — Projectile Motion
   ═══════════════════════════════════════════════════════════ */
window.Labs['projectile'] = {
  id:'projectile', title:'Projectile Motion', category:'physics', icon:'🚀',
  desc:'Launch a ball and watch the real parabolic trajectory. Adjust speed, angle, and gravity.',
  difficulty:'Intermediate', tags:['kinematics','gravity'],
  _anim:null, _canvas:null, _ctx:null, _ro:null, _running:false,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Variables</div>
          <div class="formulas">
            <div class="formula-chip">x(t) = v₀·cosθ · t</div>
            <div class="formula-chip">y(t) = v₀·sinθ · t − ½g·t²</div>
            <div class="formula-chip">Range = v₀²·sin(2θ) / g</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Speed v₀ <span class="ctrl-val" id="pj-v0v">25 m/s</span></div>
            <input type="range" id="pj-v0" min="5" max="60" value="25"
              oninput="_el('pj-v0v').textContent=this.value+' m/s'; Labs.projectile._calc()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Angle θ <span class="ctrl-val" id="pj-angv">45°</span></div>
            <input type="range" id="pj-ang" min="5" max="85" value="45"
              oninput="_el('pj-angv').textContent=this.value+'°'; Labs.projectile._calc()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Gravity g <span class="ctrl-val" id="pj-gv">9.8 m/s²</span></div>
            <input type="range" id="pj-g" min="1" max="25" step="0.1" value="9.8"
              oninput="_el('pj-gv').textContent=parseFloat(this.value).toFixed(1)+' m/s²'; Labs.projectile._calc()">
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick="Labs.projectile._launch()">▶ Launch</button>
            <button class="btn-ghost"   onclick="Labs.projectile._reset()">↺ Reset</button>
          </div>
          <div class="result-box">
            <div class="res-row"><span>Range</span>        <strong id="pj-rng">—</strong></div>
            <div class="res-row"><span>Max Height</span>   <strong id="pj-mxh">—</strong></div>
            <div class="res-row"><span>Flight Time</span>  <strong id="pj-tof">—</strong></div>
            <div class="res-row"><span>Vx (constant)</span><strong id="pj-vx">—</strong></div>
            <div class="res-row"><span>Vy at launch</span> <strong id="pj-vy">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.projectile._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="pj-cv"></canvas>
          <div class="canvas-hint" id="pj-hint">Ready — press Launch</div></div>
      </div>`;
    _watchCanvas(this, _el('pj-cv'));
    this._calc();
  },

  _draw() {
    const cv=this._canvas, ctx=this._ctx; if(!ctx) return;
    _bg(ctx,cv.width,cv.height); _grid(ctx,cv.width,cv.height);
    ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,cv.height-28); ctx.lineTo(cv.width,cv.height-28); ctx.stroke();
  },

  _calc() {
    const v0=_v('pj-v0')||25, th=(_v('pj-ang')||45)*Math.PI/180, g=_v('pj-g')||9.8;
    const rng=(v0*v0*Math.sin(2*th))/g, mxH=(v0*v0*Math.sin(th)**2)/(2*g), tof=(2*v0*Math.sin(th))/g;
    if(_el('pj-rng')){
      _el('pj-rng').textContent=rng.toFixed(2)+' m'; _el('pj-mxh').textContent=mxH.toFixed(2)+' m';
      _el('pj-tof').textContent=tof.toFixed(3)+' s'; _el('pj-vx').textContent=(v0*Math.cos(th)).toFixed(2)+' m/s';
      _el('pj-vy').textContent=(v0*Math.sin(th)).toFixed(2)+' m/s';
    }
    return {v0,th,g,rng,mxH,tof};
  },

  _launch() {
    this._reset();
    const {v0,th,g,rng,mxH}=this._calc();
    const cv=this._canvas, ctx=this._ctx, W=cv.width, H=cv.height;
    const sc=Math.min((W-80)/rng,(H-60)/mxH)*0.85, ox=40, oy=H-28;
    const vx=v0*Math.cos(th), vy0=v0*Math.sin(th);
    let t=0, path=[];
    this._running=true; if(_el('pj-hint')) _el('pj-hint').textContent='In flight…';
    const step=()=>{
      if(!this._running) return; t+=0.03;
      const x=vx*t, y=vy0*t-0.5*g*t*t;
      if(y<0){this._running=false; if(_el('pj-hint')) _el('pj-hint').textContent='Landed ✓'; return;}
      path.push({x,y}); this._draw();
      ctx.strokeStyle='rgba(0,212,255,.45)'; ctx.lineWidth=2; ctx.beginPath();
      path.forEach((p,i)=>{const px=ox+p.x*sc,py=oy-p.y*sc; i===0?ctx.moveTo(px,py):ctx.lineTo(px,py);}); ctx.stroke();
      const bx=ox+x*sc, by=oy-y*sc;
      const grd=ctx.createRadialGradient(bx,by,0,bx,by,10);
      grd.addColorStop(0,'#fff'); grd.addColorStop(1,'#00d4ff');
      ctx.beginPath(); ctx.arc(bx,by,9,0,Math.PI*2); ctx.fillStyle=grd; ctx.fill();
      const vyc=vy0-g*t, s2=sc*0.07;
      ctx.strokeStyle='#f59e0b'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx+vx*s2,by-vyc*s2); ctx.stroke();
      this._anim=requestAnimationFrame(step);
    };
    this._anim=requestAnimationFrame(step);
  },

  _reset() {
    if(this._anim){cancelAnimationFrame(this._anim); this._anim=null;} this._running=false;
    this._draw(); if(_el('pj-hint')) _el('pj-hint').textContent='Ready — press Launch';
  },

  async _save() {
    const {v0,th,g,rng,mxH,tof}=this._calc();
    await _persist('projectile','Projectile Motion',
      {'Speed (m/s)':v0,'Angle (°)':(_v('pj-ang')||45),'Gravity (m/s²)':g},
      {'Range (m)':rng.toFixed(2),'Max Height (m)':mxH.toFixed(2),'Flight Time (s)':tof.toFixed(3)});
  },
  destroy() { _cleanup(this); this._running=false; }
};


/* ═══════════════════════════════════════════════════════════
   PHYSICS 2 — Simple Pendulum (exact ODE via RK4)
   ═══════════════════════════════════════════════════════════ */
window.Labs['pendulum'] = {
  id:'pendulum', title:'Simple Pendulum', category:'physics', icon:'⏱',
  desc:'Exact pendulum ODE solved with RK4. Compare small-angle approximation vs exact period.',
  difficulty:'Intermediate', tags:['oscillation','SHM','ODE'],
  _anim:null, _canvas:null, _ctx:null, _ro:null, _th:0, _om:0, _last:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Variables</div>
          <div class="formulas">
            <div class="formula-chip">θ̈ = −(g/L)·sinθ − b·θ̇ (RK4)</div>
            <div class="formula-chip">T ≈ 2π√(L/g)  [small angle]</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Length L <span class="ctrl-val" id="pd-lv">1.0 m</span></div>
            <input type="range" id="pd-l" min="0.2" max="3" step="0.1" value="1"
              oninput="_el('pd-lv').textContent=parseFloat(this.value).toFixed(1)+' m'; Labs.pendulum._resetSim()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Gravity g <span class="ctrl-val" id="pd-gv">9.8 m/s²</span></div>
            <input type="range" id="pd-g" min="1" max="25" step="0.1" value="9.8"
              oninput="_el('pd-gv').textContent=parseFloat(this.value).toFixed(1)+' m/s²'; Labs.pendulum._resetSim()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Start Angle θ₀ <span class="ctrl-val" id="pd-av">30°</span></div>
            <input type="range" id="pd-a" min="5" max="80" value="30"
              oninput="_el('pd-av').textContent=this.value+'°'; Labs.pendulum._resetSim()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Damping b <span class="ctrl-val" id="pd-bv">0.000</span></div>
            <input type="range" id="pd-b" min="0" max="0.15" step="0.005" value="0"
              oninput="_el('pd-bv').textContent=parseFloat(this.value).toFixed(3)">
          </div>
          <div class="btn-row">
            <button class="btn-primary" id="pd-startstop" onclick="Labs.pendulum._toggle()">⏸ Pause</button>
            <button class="btn-ghost" onclick="Labs.pendulum._resetSim()">↺ Reset</button>
          </div>
          <div class="result-box">
            <div class="res-row"><span>Period T (exact)</span>  <strong id="pd-T">—</strong></div>
            <div class="res-row"><span>Period T (approx)</span> <strong id="pd-Ta">—</strong></div>
            <div class="res-row"><span>Frequency f</span>      <strong id="pd-f">—</strong></div>
            <div class="res-row"><span>Current θ</span>        <strong id="pd-cur">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.pendulum._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="pd-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('pd-cv'));
    this._resetSim();
  },

  _draw() {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height,L=_v('pd-l')||1;
    const pxL=Math.min(W,H)*0.36*(L/2.0), ox=W/2, oy=H*0.17;
    _bg(ctx,W,H);
    ctx.fillStyle='#1e293b'; ctx.fillRect(ox-40,oy-12,80,12);
    ctx.beginPath(); ctx.arc(ox,oy,5,0,Math.PI*2); ctx.fillStyle='#64748b'; ctx.fill();
    const bx=ox+Math.sin(this._th)*pxL, by=oy+Math.cos(this._th)*pxL;
    ctx.strokeStyle='#475569'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(bx,by); ctx.stroke();
    const grd=ctx.createRadialGradient(bx,by,0,bx,by,20);
    grd.addColorStop(0,'rgba(14,165,233,0.3)'); grd.addColorStop(1,'rgba(14,165,233,0)');
    ctx.beginPath(); ctx.arc(bx,by,20,0,Math.PI*2); ctx.fillStyle=grd; ctx.fill();
    const bg2=ctx.createRadialGradient(bx-5,by-5,0,bx,by,17);
    bg2.addColorStop(0,'#7dd3fc'); bg2.addColorStop(1,'#0369a1');
    ctx.beginPath(); ctx.arc(bx,by,16,0,Math.PI*2); ctx.fillStyle=bg2; ctx.fill();
    // Stats
    const g=_v('pd-g')||9.8, Ta=2*Math.PI*Math.sqrt(L/g);
    const k=Math.sin((_v('pd-a')||30)*Math.PI/360);
    const T=Ta*(1+k*k/4+9*k**4/64);
    if(_el('pd-T')){
      _el('pd-T').textContent=T.toFixed(4)+' s'; _el('pd-Ta').textContent=Ta.toFixed(4)+' s';
      _el('pd-f').textContent=(1/T).toFixed(4)+' Hz'; _el('pd-cur').textContent=(this._th*180/Math.PI).toFixed(2)+'°';
    }
  },

  _resetSim() {
    this._th=(_v('pd-a')||30)*Math.PI/180; this._om=0; this._last=null;
    this._draw();
  },

  _toggle() {
    if(this._anim){ cancelAnimationFrame(this._anim); this._anim=null; if(_el('pd-startstop')) _el('pd-startstop').textContent='▶ Start'; }
    else { if(_el('pd-startstop')) _el('pd-startstop').textContent='⏸ Pause'; this._loop(); }
  },

  _loop() {
    const step=(ts)=>{
      if(!this._anim&&ts!==undefined) return;
      const dt=this._last?Math.min((ts-this._last)/1000,0.033):0.016; this._last=ts;
      const g=_v('pd-g')||9.8, L=_v('pd-l')||1, b=_v('pd-b')||0;
      const f=(th,om)=>-(g/L)*Math.sin(th)-b*om;
      const k1o=f(this._th,this._om), k1t=this._om;
      const k2o=f(this._th+dt/2*k1t,this._om+dt/2*k1o), k2t=this._om+dt/2*k1o;
      const k3o=f(this._th+dt/2*k2t,this._om+dt/2*k2o), k3t=this._om+dt/2*k2o;
      const k4o=f(this._th+dt*k3t,  this._om+dt*k3o),   k4t=this._om+dt*k3o;
      this._th+=(dt/6)*(k1t+2*k2t+2*k3t+k4t);
      this._om+=(dt/6)*(k1o+2*k2o+2*k3o+k4o);
      this._draw(); this._anim=requestAnimationFrame(step);
    };
    this._anim=1; step(performance.now());
  },

  async _save() {
    const L=_v('pd-l')||1,g=_v('pd-g')||9.8,a=_v('pd-a')||30;
    const Ta=2*Math.PI*Math.sqrt(L/g), k=Math.sin(a*Math.PI/360), T=Ta*(1+k*k/4+9*k**4/64);
    await _persist('pendulum','Simple Pendulum',{'L (m)':L,'g (m/s²)':g,'θ₀ (°)':a},
      {'Period T exact (s)':T.toFixed(4),'Period T approx (s)':Ta.toFixed(4),'Freq (Hz)':(1/T).toFixed(4)});
  },
  destroy() { _cleanup(this); }
};
setTimeout(()=>{ if(window.Labs.pendulum) window.Labs.pendulum._toggle(); },200);


/* ═══════════════════════════════════════════════════════════
   CHEMISTRY 1 — Ideal Gas Law  PV = nRT
   ═══════════════════════════════════════════════════════════ */
window.Labs['ideal_gas'] = {
  id:'ideal_gas', title:'Ideal Gas Law', category:'chemistry', icon:'💨',
  desc:'Manipulate P, V, T, n and verify PV = nRT in real time. Particle speed scales with √T.',
  difficulty:'Intermediate', tags:['PV=nRT','pressure','temperature','Boyle','Charles'],
  _anim:null, _canvas:null, _ctx:null, _ro:null, _particles:[], _running:false,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Variables</div>
          <div class="formulas">
            <div class="formula-chip">PV = nRT,  R = 8.314 J/mol·K</div>
            <div class="formula-chip">v_rms = √(3RT / M)</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Pressure P (kPa) <span class="ctrl-val" id="ig-pv">101.3</span></div>
            <input type="range" id="ig-p" min="10" max="500" step="5" value="101.3"
              oninput="_el('ig-pv').textContent=parseFloat(this.value).toFixed(1); Labs.ideal_gas._calc()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Volume V (L) <span class="ctrl-val" id="ig-vv">22.4</span></div>
            <input type="range" id="ig-v" min="1" max="100" step="0.5" value="22.4"
              oninput="_el('ig-vv').textContent=parseFloat(this.value).toFixed(1); Labs.ideal_gas._calc(); Labs.ideal_gas._resetParticles()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Temperature T (K) <span class="ctrl-val" id="ig-tv">273</span></div>
            <input type="range" id="ig-t" min="50" max="1200" step="5" value="273"
              oninput="_el('ig-tv').textContent=this.value; Labs.ideal_gas._calc(); Labs.ideal_gas._resetParticles()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Moles n <span class="ctrl-val" id="ig-nv">1.0</span></div>
            <input type="range" id="ig-n" min="0.1" max="10" step="0.1" value="1"
              oninput="_el('ig-nv').textContent=parseFloat(this.value).toFixed(1); Labs.ideal_gas._calc(); Labs.ideal_gas._resetParticles()">
          </div>
          <div class="result-box">
            <div class="res-row"><span>PV / nRT ratio</span>  <strong id="ig-ratio">—</strong></div>
            <div class="res-row"><span>nRT (Joules)</span>    <strong id="ig-nrt">—</strong></div>
            <div class="res-row"><span>Avg KE / mol</span>    <strong id="ig-ke">—</strong></div>
            <div class="res-row"><span>v_rms (N₂)</span>      <strong id="ig-rms">—</strong></div>
            <div class="res-row"><span>°C</span>              <strong id="ig-tc">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.ideal_gas._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="ig-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('ig-cv'));
    this._resetParticles();
    this._startAnim();
    this._calc();
  },

  _resetParticles() {
    const T=_v('ig-t')||273, n=_v('ig-n')||1;
    const cnt=Math.min(80,Math.round(n*15+10)), spd=Math.sqrt(T/100)*1.6;
    this._particles=Array.from({length:cnt},()=>{
      const a=Math.random()*Math.PI*2;
      return {x:80+Math.random()*300,y:40+Math.random()*280,vx:Math.cos(a)*spd*(0.5+Math.random()),vy:Math.sin(a)*spd*(0.5+Math.random())};
    });
  },

  _startAnim() {
    this._running=true;
    const step=()=>{
      if(!this._running||!this._canvas) return;
      const cv=this._canvas,ctx=this._ctx,W=cv.width,H=cv.height;
      const T=_v('ig-t')||273, P=_v('ig-p')||101.3, V=_v('ig-v')||22.4;
      const spd=Math.sqrt(T/100)*1.6;
      // Container box scales with V
      const frac=Math.sqrt(Math.min(V,100)/100)*0.85+0.1;
      const bw=(W-60)*frac+20, bh=(H-60)*frac+20;
      const bx=(W-bw)/2, by=(H-bh)/2;
      _bg(ctx,W,H);
      const glow=Math.min(P/500,1);
      ctx.strokeStyle=`rgba(0,212,255,${0.3+glow*0.7})`; ctx.lineWidth=2+glow*3;
      ctx.strokeRect(bx,by,bw,bh);
      this._particles.forEach(p=>{
        p.x+=p.vx; p.y+=p.vy;
        if(p.x<bx+4||p.x>bx+bw-4) p.vx*=-1;
        if(p.y<by+4||p.y>by+bh-4) p.vy*=-1;
        const cs=Math.sqrt(p.vx*p.vx+p.vy*p.vy);
        if(cs>0){p.vx=p.vx/cs*spd; p.vy=p.vy/cs*spd;}
        const heat=Math.min(1,(T-50)/1150);
        const r=Math.round(30+heat*210),g=Math.round(160-heat*110),b=Math.round(220-heat*180);
        ctx.beginPath(); ctx.arc(p.x,p.y,4,0,Math.PI*2); ctx.fillStyle=`rgb(${r},${g},${b})`; ctx.fill();
      });
      this._anim=requestAnimationFrame(step);
    };
    this._anim=requestAnimationFrame(step);
  },

  _calc() {
    const R=8.314, P=(_v('ig-p')||101.3)*1000, V=(_v('ig-v')||22.4)/1000, T=_v('ig-t')||273, n=_v('ig-n')||1;
    const nRT=n*R*T, ratio=P*V/nRT, KE=1.5*R*T, rms=Math.sqrt(3*R*T/0.028);
    if(_el('ig-ratio')){
      _el('ig-ratio').textContent=ratio.toFixed(4); _el('ig-nrt').textContent=nRT.toFixed(2)+' J';
      _el('ig-ke').textContent=KE.toFixed(2)+' J/mol'; _el('ig-rms').textContent=rms.toFixed(1)+' m/s';
      _el('ig-tc').textContent=(T-273.15).toFixed(1)+' °C';
    }
    return {P,V,T,n,nRT,ratio};
  },

  async _save() {
    const {P,V,T,n,nRT,ratio}=this._calc();
    await _persist('ideal_gas','Ideal Gas Law',{'P (kPa)':P/1000,'V (L)':V*1000,'T (K)':T,'n (mol)':n},
      {'PV/nRT':ratio.toFixed(4),'nRT (J)':nRT.toFixed(2),'v_rms N₂ (m/s)':Math.sqrt(3*8.314*T/0.028).toFixed(1)});
  },
  destroy() { _cleanup(this); this._running=false; }
};


/* ═══════════════════════════════════════════════════════════
   CHEMISTRY 2 — pH Mixer  (real logarithmic acid-base)
   ═══════════════════════════════════════════════════════════ */
window.Labs['ph'] = {
  id:'ph', title:'pH & Acid–Base Mixer', category:'chemistry', icon:'🧪',
  desc:'Mix two solutions. Real log₁₀ chemistry: pH = −log[H⁺], with coloured pH bar.',
  difficulty:'Beginner', tags:['pH','acid','base','logarithm'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Solution A</div>
          <div class="formulas">
            <div class="formula-chip">pH = −log₁₀[H⁺]</div>
            <div class="formula-chip">pH + pOH = 14</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">log[H⁺]_A  <span class="ctrl-val" id="ph-av">pH 7.0</span></div>
            <input type="range" id="ph-a" min="-14" max="-1" step="0.5" value="-7"
              oninput="_el('ph-av').textContent='pH '+Math.abs(this.value).toFixed(1); Labs.ph._calc()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Volume A (mL) <span class="ctrl-val" id="ph-vav">50 mL</span></div>
            <input type="range" id="ph-va" min="10" max="200" step="10" value="50"
              oninput="_el('ph-vav').textContent=this.value+' mL'; Labs.ph._calc()">
          </div>
          <div class="ctrl-heading" style="margin-top:10px">Solution B</div>
          <div class="ctrl-group">
            <div class="ctrl-label">log[H⁺]_B  <span class="ctrl-val" id="ph-bv">pH 7.0</span></div>
            <input type="range" id="ph-b" min="-14" max="-1" step="0.5" value="-7"
              oninput="_el('ph-bv').textContent='pH '+Math.abs(this.value).toFixed(1); Labs.ph._calc()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Volume B (mL) <span class="ctrl-val" id="ph-vbv">50 mL</span></div>
            <input type="range" id="ph-vb" min="10" max="200" step="10" value="50"
              oninput="_el('ph-vbv').textContent=this.value+' mL'; Labs.ph._calc()">
          </div>
          <div class="result-box">
            <div class="res-row"><span>pH of A</span>       <strong id="ph-ra">—</strong></div>
            <div class="res-row"><span>pH of B</span>       <strong id="ph-rb">—</strong></div>
            <div class="res-row"><span>pH Mixture</span>    <strong id="ph-rm">—</strong></div>
            <div class="res-row"><span>pOH Mixture</span>   <strong id="ph-poh">—</strong></div>
            <div class="res-row"><span>Classification</span><strong id="ph-cls">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.ph._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="ph-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('ph-cv'));
    this._calc();
  },

  _calc() {
    const logA=_v('ph-a')||-7, logB=_v('ph-b')||-7;
    const VA=_v('ph-va')||50, VB=_v('ph-vb')||50;
    const cA=Math.pow(10,logA), cB=Math.pow(10,logB);
    const pHA=-logA, pHB=-logB;
    const cMix=(cA*VA+cB*VB)/(VA+VB), pHM=-Math.log10(cMix), pOH=14-pHM;
    const cls=pHM<4?'Strongly Acidic 🔴':pHM<6.9?'Weakly Acidic 🟠':pHM<7.1?'Neutral ⚪':pHM<10?'Weakly Basic 🔵':'Strongly Basic 🟣';
    if(_el('ph-ra')){
      _el('ph-ra').textContent=pHA.toFixed(2); _el('ph-rb').textContent=pHB.toFixed(2);
      _el('ph-rm').textContent=pHM.toFixed(2); _el('ph-poh').textContent=pOH.toFixed(2); _el('ph-cls').textContent=cls;
    }
    this._draw(pHA,pHB,pHM);
    return {pHA,pHB,pHM,pOH};
  },

  _draw(pHA,pHB,pHM) {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const bx=40,bw=W-80,by=H*0.22,bh=44;
    const gr=ctx.createLinearGradient(bx,0,bx+bw,0);
    ['#ff1a1a','#ff8800','#ffcc00','#aadd00','#22c55e','#0ea5e9','#6366f1','#8b1aff'].forEach((c,i)=>gr.addColorStop(i/7,c));
    ctx.fillStyle=gr; ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,6); ctx.fill();
    ctx.fillStyle='#94a3b8'; ctx.font='10px monospace'; ctx.textAlign='center';
    for(let i=0;i<=14;i++){const x=bx+i/14*bw; ctx.fillStyle='rgba(0,0,0,.4)'; ctx.fillRect(x-1,by,2,bh); ctx.fillStyle='#94a3b8'; ctx.fillText(i,x,by+bh+15);}
    [[pHA,'A','#fbbf24',by-42],[pHB,'B','#a78bfa',by-22],[pHM,'Mix','#34d399',by-65]].forEach(([ph,lbl,col,ly])=>{
      const x=bx+Math.max(0,Math.min(14,ph))/14*bw;
      ctx.strokeStyle=col; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(x,ly+18); ctx.lineTo(x,by); ctx.stroke();
      ctx.fillStyle=col+'22'; ctx.strokeStyle=col; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.roundRect(x-28,ly,56,18,4); ctx.fill(); ctx.stroke();
      ctx.fillStyle=col; ctx.font='bold 11px monospace'; ctx.fillText(`${lbl}:${ph.toFixed(1)}`,x,ly+13);
    });
    // Flasks
    [[W*.2,H*.7,pHA,'A'],[W*.5,H*.7,pHB,'B'],[W*.8,H*.7,pHM,'Mix']].forEach(([fx,fy,ph,lbl])=>{
      const heat=ph/14; const liqC=`hsl(${Math.round((1-heat)*0)+(heat*240)},70%,45%)`;
      ctx.strokeStyle=liqC; ctx.lineWidth=2;
      ctx.beginPath(); ctx.ellipse(fx,fy+30,28,20,0,0,Math.PI*2); ctx.fillStyle=liqC+'55'; ctx.fill(); ctx.stroke();
      ctx.fillStyle='#e2e8f0'; ctx.font='bold 12px monospace'; ctx.textAlign='center';
      ctx.fillText(lbl,fx,fy+56); ctx.fillStyle='#64748b'; ctx.font='10px monospace'; ctx.fillText('pH '+ph.toFixed(1),fx,fy+70);
    });
    ctx.textAlign='left';
  },

  _draw() { this._calc(); },

  async _save() {
    const {pHA,pHB,pHM,pOH}=this._calc();
    await _persist('ph','pH Mixer',{'pH A':pHA.toFixed(2),'pH B':pHB.toFixed(2)},
      {'pH Mixture':pHM.toFixed(2),'pOH Mixture':pOH.toFixed(2)});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   BIOLOGY 1 — Population Growth (logistic + exponential)
   ═══════════════════════════════════════════════════════════ */
window.Labs['population'] = {
  id:'population', title:'Population Growth', category:'biology', icon:'📈',
  desc:'Compare exponential (J-curve) vs logistic (S-curve) growth. Real ODE models.',
  difficulty:'Intermediate', tags:['ecology','logistic','exponential','carrying capacity'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Parameters</div>
          <div class="formulas">
            <div class="formula-chip">Exp: N(t) = N₀·e^(rt)</div>
            <div class="formula-chip">Logistic: dN/dt = rN(1−N/K)</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Growth rate r <span class="ctrl-val" id="po-rv">0.30</span></div>
            <input type="range" id="po-r" min="0.01" max="1.5" step="0.01" value="0.3"
              oninput="_el('po-rv').textContent=parseFloat(this.value).toFixed(2); Labs.population._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Carrying cap K <span class="ctrl-val" id="po-kv">1000</span></div>
            <input type="range" id="po-k" min="100" max="5000" step="50" value="1000"
              oninput="_el('po-kv').textContent=parseInt(this.value).toLocaleString(); Labs.population._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Initial N₀ <span class="ctrl-val" id="po-n0v">50</span></div>
            <input type="range" id="po-n0" min="5" max="500" step="5" value="50"
              oninput="_el('po-n0v').textContent=this.value; Labs.population._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Time span (yr) <span class="ctrl-val" id="po-tv">30</span></div>
            <input type="range" id="po-t" min="5" max="100" step="5" value="30"
              oninput="_el('po-tv').textContent=this.value; Labs.population._draw()">
          </div>
          <div class="result-box">
            <div class="res-row"><span>Final N (logistic)</span>   <strong id="po-fl">—</strong></div>
            <div class="res-row"><span>Final N (exponential)</span><strong id="po-fe">—</strong></div>
            <div class="res-row"><span>Doubling time</span>        <strong id="po-dt">—</strong></div>
            <div class="res-row"><span>% of K at end</span>        <strong id="po-pk">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.population._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="po-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('po-cv'));
  },

  _draw() {
    const r=_v('po-r')||.3, K=_v('po-k')||1000, N0=_v('po-n0')||50, T=_v('po-t')||30;
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const ox=55,oy=20,pw=W-ox-20,ph=H-oy-45;
    const logistic=(t)=>K/(1+((K-N0)/N0)*Math.exp(-r*t));
    const exponential=(t)=>N0*Math.exp(r*t);
    const maxN=Math.max(K*1.12, Math.min(exponential(T),K*5));
    // Grid & axes
    _grid(ctx,W,H,60);
    ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(ox,oy+ph); ctx.lineTo(ox+pw,oy+ph); ctx.stroke();
    ctx.fillStyle='#475569'; ctx.font='10px monospace'; ctx.textAlign='right';
    [0,.25,.5,.75,1].forEach(f=>{const y=oy+ph-f*ph; ctx.fillText(Math.round(f*maxN).toLocaleString(),ox-4,y+4);
      ctx.strokeStyle='rgba(30,58,92,.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(ox,y); ctx.lineTo(ox+pw,y); ctx.stroke();});
    // K line
    const ky=oy+ph-(K/maxN)*ph;
    ctx.strokeStyle='rgba(251,191,36,.5)'; ctx.lineWidth=1.5; ctx.setLineDash([6,4]);
    ctx.beginPath(); ctx.moveTo(ox,ky); ctx.lineTo(ox+pw,ky); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle='#fbbf24'; ctx.font='10px monospace'; ctx.textAlign='left'; ctx.fillText('K='+K.toLocaleString(),ox+pw-70,ky-4);
    // Exponential
    ctx.strokeStyle='#f87171'; ctx.lineWidth=2; ctx.beginPath();
    for(let px=0;px<=pw;px++){const t=px/pw*T,N=Math.min(exponential(t),maxN); const y=oy+ph-(N/maxN)*ph; px===0?ctx.moveTo(ox+px,y):ctx.lineTo(ox+px,y);}
    ctx.stroke();
    // Logistic
    ctx.strokeStyle='#4ade80'; ctx.lineWidth=2.5; ctx.beginPath();
    for(let px=0;px<=pw;px++){const t=px/pw*T,N=logistic(t); const y=oy+ph-(N/maxN)*ph; px===0?ctx.moveTo(ox+px,y):ctx.lineTo(ox+px,y);}
    ctx.stroke();
    // Legend
    ctx.fillStyle='#f87171'; ctx.fillRect(ox+6,oy+6,18,3); ctx.fillStyle='#94a3b8'; ctx.font='11px monospace'; ctx.fillText('Exponential',ox+28,oy+11);
    ctx.fillStyle='#4ade80'; ctx.fillRect(ox+6,oy+20,18,3); ctx.fillStyle='#94a3b8'; ctx.fillText('Logistic',ox+28,oy+25);
    // X labels
    ctx.textAlign='center';
    [0,.25,.5,.75,1].forEach(f=>{const x=ox+f*pw; ctx.fillStyle='#475569'; ctx.font='10px monospace'; ctx.fillText(Math.round(f*T)+'yr',x,oy+ph+18);});
    // Results
    const fL=logistic(T), fE=exponential(T), dbl=Math.log(2)/r;
    if(_el('po-fl')){
      _el('po-fl').textContent=Math.round(fL).toLocaleString(); _el('po-fe').textContent=fE>1e12?'>10¹²':Math.round(fE).toLocaleString();
      _el('po-dt').textContent=dbl.toFixed(2)+' yr'; _el('po-pk').textContent=(fL/K*100).toFixed(1)+'%';
    }
    return {r,K,N0,T,fL,dbl};
  },

  async _save() {
    const {r,K,N0,T,fL,dbl}=this._draw();
    await _persist('population','Population Growth',{'r':r,'K':K,'N₀':N0,'T (yr)':T},
      {'Final N (logistic)':Math.round(fL).toLocaleString(),'Doubling time (yr)':dbl.toFixed(2),'% of K':(fL/K*100).toFixed(1)+'%'});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   BIOLOGY 2 — Mendelian Genetics (Punnett + Monte Carlo)
   ═══════════════════════════════════════════════════════════ */
window.Labs['genetics'] = {
  id:'genetics', title:'Mendelian Genetics', category:'biology', icon:'🧬',
  desc:'Punnett square + Monte Carlo simulation of n offspring. Compare observed vs theoretical ratios.',
  difficulty:'Beginner', tags:['Mendel','inheritance','probability','Punnett'],
  _canvas:null, _ctx:null, _ro:null, _last:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Cross Setup</div>
          <div class="formulas">
            <div class="formula-chip">Aa × Aa → 1AA:2Aa:1aa</div>
            <div class="formula-chip">P(dominant) = 3/4</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Parent 1</div>
            <select class="ctrl-select" id="gen-p1" onchange="Labs.genetics._run()">
              <option value="AA">AA — homozygous dominant</option>
              <option value="Aa" selected>Aa — heterozygous</option>
              <option value="aa">aa — homozygous recessive</option>
            </select>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Parent 2</div>
            <select class="ctrl-select" id="gen-p2" onchange="Labs.genetics._run()">
              <option value="AA">AA — homozygous dominant</option>
              <option value="Aa" selected>Aa — heterozygous</option>
              <option value="aa">aa — homozygous recessive</option>
            </select>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Simulate n offspring <span class="ctrl-val" id="gen-nv">200</span></div>
            <input type="range" id="gen-n" min="4" max="2000" step="4" value="200"
              oninput="_el('gen-nv').textContent=this.value; Labs.genetics._run()">
          </div>
          <button class="btn-primary" onclick="Labs.genetics._run()" style="width:100%;margin:6px 0">🔬 Re-simulate</button>
          <div class="result-box">
            <div class="res-row"><span>P(AA) theory</span>  <strong id="gen-tAA">—</strong></div>
            <div class="res-row"><span>P(Aa) theory</span>  <strong id="gen-tAa">—</strong></div>
            <div class="res-row"><span>P(aa) theory</span>  <strong id="gen-taa">—</strong></div>
            <div class="res-row"><span>Dominant pheno</span><strong id="gen-dom">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.genetics._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="gen-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('gen-cv'));
    this._run();
  },

  _run() {
    const p1=_el('gen-p1')?.value||'Aa', p2=_el('gen-p2')?.value||'Aa', n=_v('gen-n')||200;
    const g1=[...p1], g2=[...p2];
    const combos=[g1[0]+g2[0],g1[0]+g2[1],g1[1]+g2[0],g1[1]+g2[1]].map(s=>[...s].sort().join('').replace('aA','Aa'));
    const th={AA:combos.filter(c=>c==='AA').length/4,Aa:combos.filter(c=>c==='Aa').length/4,aa:combos.filter(c=>c==='aa').length/4};
    const obs={AA:0,Aa:0,aa:0};
    for(let i=0;i<n;i++) obs[combos[Math.floor(Math.random()*4)]]++;
    if(_el('gen-tAA')){
      _el('gen-tAA').textContent=(th.AA*100).toFixed(0)+'%'; _el('gen-tAa').textContent=(th.Aa*100).toFixed(0)+'%';
      _el('gen-taa').textContent=(th.aa*100).toFixed(0)+'%'; _el('gen-dom').textContent=((th.AA+th.Aa)*100).toFixed(0)+'%';
    }
    this._last={p1,p2,n,th,obs,g1,g2,combos};
    this._draw();
    return this._last;
  },

  _draw() {
    if(!this._last||!this._canvas) return;
    const {p1,p2,g1,g2,combos,th,obs,n}=this._last;
    const cv=this._canvas,ctx=this._ctx,W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    // Punnett square
    const cs=Math.min(70,(H-60)/2,(W*.42-50)/2), sqx=30,sqy=30;
    ctx.fillStyle='#818cf8'; ctx.font=`bold ${cs*.4}px monospace`; ctx.textAlign='center';
    ctx.fillText(g2[0],sqx+50+cs*.5,sqy+16); ctx.fillText(g2[1],sqx+50+cs*1.5,sqy+16);
    ctx.fillText(g1[0],sqx+18,sqy+cs*.65+cs*.0); ctx.fillText(g1[1],sqx+18,sqy+cs*1.65);
    combos.forEach((cell,i)=>{
      const cx=sqx+50+(i%2)*cs, cy=sqy+24+Math.floor(i/2)*cs;
      const isDom=cell!=='aa';
      ctx.fillStyle=isDom?'rgba(16,185,129,.2)':'rgba(239,68,68,.2)'; ctx.fillRect(cx,cy,cs,cs);
      ctx.strokeStyle=isDom?'#10b981':'#ef4444'; ctx.lineWidth=1.5; ctx.strokeRect(cx,cy,cs,cs);
      ctx.fillStyle=isDom?'#6ee7b7':'#fca5a5'; ctx.font=`bold ${cs*.44}px monospace`;
      ctx.fillText(cell,cx+cs/2,cy+cs*.66);
    });
    // Bar chart
    const bx=W*.48,bw=(W*.47)/4,chartH=H-70,chartY=30;
    const bars=[{l:'AA',t:th.AA,o:obs.AA/n,c:'#818cf8'},{l:'Aa',t:th.Aa,o:obs.Aa/n,c:'#38bdf8'},{l:'aa',t:th.aa,o:obs.aa/n,c:'#f87171'}];
    [0,.25,.5,.75,1].forEach(f=>{
      const y=chartY+chartH-f*chartH; ctx.strokeStyle='rgba(30,58,92,.5)'; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(bx,y); ctx.lineTo(bx+bw*4,y); ctx.stroke();
      ctx.fillStyle='#475569'; ctx.font='10px monospace'; ctx.textAlign='right'; ctx.fillText((f*100).toFixed(0)+'%',bx-4,y+4);
    });
    bars.forEach(({l,t,o,c},i)=>{
      const x=bx+i*bw*1.3;
      ctx.fillStyle=c+'33'; ctx.fillRect(x,chartY+chartH-t*chartH,bw*.55,t*chartH);
      ctx.strokeStyle=c; ctx.lineWidth=1.5; ctx.setLineDash([3,3]); ctx.strokeRect(x,chartY+chartH-t*chartH,bw*.55,t*chartH); ctx.setLineDash([]);
      ctx.fillStyle=c+'bb'; ctx.fillRect(x+bw*.6,chartY+chartH-o*chartH,bw*.55,o*chartH);
      ctx.fillStyle=c; ctx.font='bold 12px monospace'; ctx.textAlign='center';
      ctx.fillText(l,x+bw*.55,chartY+chartH+18);
    });
    ctx.textAlign='left';
  },

  async _save() {
    const d=this._run();
    await _persist('genetics','Mendelian Genetics',{'Parent1':d.p1,'Parent2':d.p2,'n':d.n},
      {'P(AA)%':(d.th.AA*100).toFixed(0)+'%','Obs AA':d.obs.AA,'P(Aa)%':(d.th.Aa*100).toFixed(0)+'%','Obs aa':d.obs.aa});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   MATHEMATICS 1 — Quadratic Functions
   ═══════════════════════════════════════════════════════════ */
window.Labs['quadratic'] = {
  id:'quadratic', title:'Quadratic Functions', category:'math', icon:'📐',
  desc:'Live graph of f(x)=ax²+bx+c. Discriminant, real/complex roots, vertex, axis of symmetry.',
  difficulty:'Beginner', tags:['algebra','parabola','roots','discriminant'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Coefficients</div>
          <div class="formulas">
            <div class="formula-chip">f(x) = ax² + bx + c</div>
            <div class="formula-chip">Δ = b² − 4ac</div>
            <div class="formula-chip">x = (−b ± √Δ) / 2a</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">a <span class="ctrl-val" id="qd-av">1.0</span></div>
            <input type="range" id="qd-a" min="-5" max="5" step="0.5" value="1"
              oninput="_el('qd-av').textContent=parseFloat(this.value).toFixed(1); Labs.quadratic._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">b <span class="ctrl-val" id="qd-bv">0.0</span></div>
            <input type="range" id="qd-b" min="-10" max="10" step="0.5" value="0"
              oninput="_el('qd-bv').textContent=parseFloat(this.value).toFixed(1); Labs.quadratic._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">c <span class="ctrl-val" id="qd-cv">-4.0</span></div>
            <input type="range" id="qd-c" min="-20" max="20" step="0.5" value="-4"
              oninput="_el('qd-cv').textContent=parseFloat(this.value).toFixed(1); Labs.quadratic._draw()">
          </div>
          <div class="result-box">
            <div class="res-row"><span>Discriminant Δ</span>    <strong id="qd-disc">—</strong></div>
            <div class="res-row"><span>Root type</span>         <strong id="qd-rtype">—</strong></div>
            <div class="res-row"><span>Root x₁</span>           <strong id="qd-x1">—</strong></div>
            <div class="res-row"><span>Root x₂</span>           <strong id="qd-x2">—</strong></div>
            <div class="res-row"><span>Vertex</span>            <strong id="qd-vert">—</strong></div>
            <div class="res-row"><span>Axis of symmetry</span>  <strong id="qd-axis">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.quadratic._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="qd-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('qd-cv'));
  },

  _draw() {
    const a=_v('qd-a')||1, b=_v('qd-b')||0, c=_v('qd-c')||-4;
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height,ox=W/2,oy=H/2,sc=Math.min(W,H)/14;
    _bg(ctx,W,H); _grid(ctx,W,H,sc);
    ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,oy); ctx.lineTo(W,oy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox,0); ctx.lineTo(ox,H); ctx.stroke();
    ctx.fillStyle='#334155'; ctx.font='10px monospace'; ctx.textAlign='center';
    for(let i=-6;i<=6;i+=2){if(i!==0){ctx.fillText(i,ox+i*sc,oy+14);}}
    if(a!==0){
      ctx.strokeStyle='#00d4ff'; ctx.lineWidth=2.5; ctx.beginPath();
      let first=true;
      for(let px=0;px<=W;px++){const xv=(px-ox)/sc,yv=a*xv*xv+b*xv+c,py=oy-yv*sc;
        if(py>-200&&py<H+200){first?ctx.moveTo(px,py):ctx.lineTo(px,py);first=false;}else first=true;}
      ctx.stroke();
      const vx=-b/(2*a),vy=a*vx*vx+b*vx+c;
      ctx.beginPath(); ctx.arc(ox+vx*sc,oy-vy*sc,7,0,Math.PI*2); ctx.fillStyle='#fbbf24'; ctx.fill();
      const disc=b*b-4*a*c;
      ctx.fillStyle='#334155'; ctx.font='10px monospace'; ctx.textAlign='right';
      for(let i=-4;i<=4;i+=2){if(i!==0) ctx.fillText(i,ox-6,oy-i*sc+4);}
      if(disc>=0){
        const x1=(-b+Math.sqrt(disc))/(2*a),x2=(-b-Math.sqrt(disc))/(2*a);
        [x1,x2].forEach(rx=>{ctx.beginPath(); ctx.arc(ox+rx*sc,oy,7,0,Math.PI*2); ctx.fillStyle='#4ade80'; ctx.fill();});
        if(_el('qd-disc')){
          _el('qd-disc').textContent=disc.toFixed(3); _el('qd-rtype').textContent=disc===0?'Double root':'Two real roots';
          _el('qd-x1').textContent=x1.toFixed(4); _el('qd-x2').textContent=x2.toFixed(4);
        }
      } else if(_el('qd-disc')){
        const re=-b/(2*a),im=Math.sqrt(-disc)/(2*a);
        _el('qd-disc').textContent=disc.toFixed(3); _el('qd-rtype').textContent='Complex roots';
        _el('qd-x1').textContent=`${re.toFixed(3)}+${im.toFixed(3)}i`;
        _el('qd-x2').textContent=`${re.toFixed(3)}−${im.toFixed(3)}i`;
      }
      if(_el('qd-vert')){
        _el('qd-vert').textContent=`(${(-b/(2*a)).toFixed(3)}, ${vy.toFixed(3)})`;
        _el('qd-axis').textContent=`x = ${(-b/(2*a)).toFixed(3)}`;
      }
      return {a,b,c,disc:b*b-4*a*c,vx,vy};
    }
  },

  async _save() {
    const a=_v('qd-a'),b=_v('qd-b'),c=_v('qd-c');
    await _persist('quadratic','Quadratic Functions',{a,b,c},{'Discriminant Δ':(b*b-4*a*c).toFixed(3),'Vertex x':(-b/(2*a)).toFixed(3)});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   MATHEMATICS 2 — Trigonometric Waves
   ═══════════════════════════════════════════════════════════ */
window.Labs['trig'] = {
  id:'trig', title:'Trigonometric Waves', category:'math', icon:'〜',
  desc:'f(x) = A·sin(Bx+C)+D — live wave plotter with period, phase shift, amplitude controls.',
  difficulty:'Intermediate', tags:['sine','cosine','period','amplitude','phase'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Wave Parameters</div>
          <div class="formulas">
            <div class="formula-chip">f(x) = A·sin(Bx + C) + D</div>
            <div class="formula-chip">Period = 2π/B</div>
            <div class="formula-chip">Phase shift = −C/B</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Amplitude A <span class="ctrl-val" id="tr-av">1.0</span></div>
            <input type="range" id="tr-a" min="-3" max="3" step="0.1" value="1"
              oninput="_el('tr-av').textContent=parseFloat(this.value).toFixed(1); Labs.trig._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Frequency B <span class="ctrl-val" id="tr-bv">1.0</span></div>
            <input type="range" id="tr-b" min="0.5" max="6" step="0.5" value="1"
              oninput="_el('tr-bv').textContent=parseFloat(this.value).toFixed(1); Labs.trig._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Phase C (rad) <span class="ctrl-val" id="tr-cv">0.00</span></div>
            <input type="range" id="tr-c" min="-3.14" max="3.14" step="0.1" value="0"
              oninput="_el('tr-cv').textContent=parseFloat(this.value).toFixed(2); Labs.trig._draw()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Vertical shift D <span class="ctrl-val" id="tr-dv">0.0</span></div>
            <input type="range" id="tr-d" min="-3" max="3" step="0.5" value="0"
              oninput="_el('tr-dv').textContent=parseFloat(this.value).toFixed(1); Labs.trig._draw()">
          </div>
          <label class="ctrl-check"><input type="checkbox" id="tr-cos" onchange="Labs.trig._draw()"> Use cosine</label>
          <div class="result-box" style="margin-top:10px">
            <div class="res-row"><span>Period</span>      <strong id="tr-per">—</strong></div>
            <div class="res-row"><span>Phase shift</span> <strong id="tr-ps">—</strong></div>
            <div class="res-row"><span>Max value</span>   <strong id="tr-mx">—</strong></div>
            <div class="res-row"><span>Min value</span>   <strong id="tr-mn">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.trig._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="tr-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('tr-cv'));
  },

  _draw() {
    const A=_v('tr-a')||1,B=_v('tr-b')||1,C=_v('tr-c')||0,D=_v('tr-d')||0;
    const useCos=_el('tr-cos')?.checked;
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height,ox=W/2,oy=H/2,xs=W/(4*Math.PI),ys=H/8;
    _bg(ctx,W,H); _grid(ctx,W,H,Math.PI*xs);
    ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,oy); ctx.lineTo(W,oy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox,0); ctx.lineTo(ox,H); ctx.stroke();
    ctx.fillStyle='#334155'; ctx.font='10px monospace'; ctx.textAlign='center';
    [[-2,'-2π'],[-1,'-π'],[0,'0'],[1,'π'],[2,'2π']].forEach(([m,l])=>ctx.fillText(l,ox+m*Math.PI*xs,oy+14));
    // Reference
    ctx.strokeStyle='rgba(148,163,184,0.2)'; ctx.lineWidth=1.5; ctx.setLineDash([4,4]); ctx.beginPath();
    for(let px=0;px<=W;px++){const xv=(px-ox)/xs; px===0?ctx.moveTo(px,oy-Math.sin(xv)*ys*2):ctx.lineTo(px,oy-Math.sin(xv)*ys*2);}
    ctx.stroke(); ctx.setLineDash([]);
    // Main wave
    const fn=useCos?Math.cos:Math.sin;
    ctx.strokeStyle='#00d4ff'; ctx.lineWidth=2.5; ctx.beginPath();
    for(let px=0;px<=W;px++){const xv=(px-ox)/xs,yv=A*fn(B*xv+C)+D; px===0?ctx.moveTo(px,oy-yv*ys*2):ctx.lineTo(px,oy-yv*ys*2);}
    ctx.stroke();
    if(_el('tr-per')){
      _el('tr-per').textContent=(2*Math.PI/B).toFixed(4)+' rad';
      _el('tr-ps').textContent=(-C/B).toFixed(4)+' rad';
      _el('tr-mx').textContent=(Math.abs(A)+D).toFixed(2);
      _el('tr-mn').textContent=(-Math.abs(A)+D).toFixed(2);
    }
    return {A,B,C,D};
  },

  async _save() {
    const {A,B,C,D}=this._draw()||{A:1,B:1,C:0,D:0};
    await _persist('trig','Trig Waves',{A,B,'C (rad)':C,D},{'Period':(2*Math.PI/B).toFixed(4)+' rad','Max':Math.abs(A)+D,'Min':-Math.abs(A)+D});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS SCHOOL 1 — Sorting Algorithms
   ═══════════════════════════════════════════════════════════ */
window.Labs['sorting'] = {
  id:'sorting', title:'Sorting Algorithms', category:'cs', icon:'🔢',
  desc:'Visualise Bubble, Selection, and Insertion Sort. Real step-by-step animation with comparison and swap counters.',
  difficulty:'Beginner', level:'School', tags:['sorting','bubble','selection','insertion','O(n²)'],
  _anim:null, _timer:null, _canvas:null, _ctx:null, _ro:null,
  _arr:[], _steps:[], _si:0, _comps:0, _swaps:0, _algo:null, _running:false,

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:var(--surface)">
          <button class="btn-algo" id="sa-bb" onclick="Labs.sorting._start('bubble')">Bubble Sort</button>
          <button class="btn-algo" id="sa-se" onclick="Labs.sorting._start('selection')">Selection Sort</button>
          <button class="btn-algo" id="sa-in" onclick="Labs.sorting._start('insertion')">Insertion Sort</button>
          <button class="btn-ghost" onclick="Labs.sorting._newArr()" style="margin-left:auto">🔀 Shuffle</button>
          <div class="stat-row">
            <div class="stat-chip">Comparisons: <strong id="sa-comps">0</strong></div>
            <div class="stat-chip">Swaps: <strong id="sa-swaps">0</strong></div>
            <div class="stat-chip" id="sa-status">Choose an algorithm →</div>
          </div>
        </div>
        <div class="exp-canvas-area" style="height:250px;flex:none"><canvas id="sa-cv"></canvas></div>
        <div class="exp-ctrl-horiz">
          <div class="ctrl-group">
            <div class="ctrl-label">Array size <span class="ctrl-val" id="sa-szv">40</span></div>
            <input type="range" id="sa-sz" min="10" max="80" value="40"
              oninput="_el('sa-szv').textContent=this.value; Labs.sorting._newArr()">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Speed <span class="ctrl-val" id="sa-spv">Medium</span></div>
            <input type="range" id="sa-sp" min="1" max="5" value="3"
              oninput="_el('sa-spv').textContent=['Very Slow','Slow','Medium','Fast','Instant'][+this.value-1]">
          </div>
          <button class="btn-save" onclick="Labs.sorting._save()">💾 Save Result</button>
        </div>
        <div class="complexity-bar">
          <span class="complexity-chip">Bubble Sort: O(n²) worst · O(n) best</span>
          <span class="complexity-chip">Selection Sort: O(n²) all cases</span>
          <span class="complexity-chip">Insertion Sort: O(n²) worst · O(n) best</span>
        </div>
      </div>`;
    _watchCanvas(this, _el('sa-cv'));
    this._newArr();
  },

  _newArr() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;} this._running=false;
    const n=parseInt(_el('sa-sz')?.value||40);
    this._arr=Array.from({length:n},()=>Math.floor(Math.random()*90)+10);
    this._comps=0; this._swaps=0; this._algo=null;
    if(_el('sa-comps')) _el('sa-comps').textContent='0';
    if(_el('sa-swaps')) _el('sa-swaps').textContent='0';
    if(_el('sa-status')) _el('sa-status').textContent='Choose an algorithm →';
    this._drawBars(this._arr,-1,-1);
  },

  _drawBars(arr,h1,h2) {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height,bw=W/arr.length;
    _bg(ctx,W,H);
    arr.forEach((v,i)=>{
      const bh=(v/100)*(H-16);
      ctx.fillStyle=i===h1?'#fbbf24':i===h2?'#f87171':'#00d4ff';
      ctx.fillRect(i*bw+1,H-bh-2,Math.max(bw-2,1),bh);
    });
  },

  _build(algo, a) {
    const log=[], n=a.length; let c=0,s=0;
    if(algo==='bubble'){
      for(let i=0;i<n;i++) for(let j=0;j<n-i-1;j++){
        c++; log.push({a:[...a],h1:j,h2:j+1,c,s});
        if(a[j]>a[j+1]){[a[j],a[j+1]]=[a[j+1],a[j]];s++;log.push({a:[...a],h1:j,h2:j+1,c,s});}
      }
    } else if(algo==='selection'){
      for(let i=0;i<n;i++){let mi=i;
        for(let j=i+1;j<n;j++){c++;log.push({a:[...a],h1:mi,h2:j,c,s});if(a[j]<a[mi])mi=j;}
        if(mi!==i){[a[i],a[mi]]=[a[mi],a[i]];s++;log.push({a:[...a],h1:i,h2:mi,c,s});}
      }
    } else {
      for(let i=1;i<n;i++){const key=a[i];let j=i-1;
        while(j>=0&&a[j]>key){c++;a[j+1]=a[j];j--;s++;log.push({a:[...a],h1:j+1,h2:i,c,s});}
        a[j+1]=key;log.push({a:[...a],h1:j+1,h2:i,c,s});}
    }
    log.push({a:[...a],h1:-1,h2:-1,c,s,done:true});
    return log;
  },

  _start(algo) {
    if(this._timer){clearTimeout(this._timer);this._timer=null;} this._running=false;
    document.querySelectorAll('.btn-algo').forEach(b=>b.classList.remove('active'));
    _el('sa-'+algo.slice(0,2))?.classList.add('active');
    this._algo=algo; this._steps=this._build(algo,[...this._arr]); this._si=0; this._running=true;
    if(_el('sa-status')) _el('sa-status').textContent={bubble:'Bubble Sort',selection:'Selection Sort',insertion:'Insertion Sort'}[algo];
    const tick=()=>{
      if(!this._running||this._si>=this._steps.length){this._running=false; if(_el('sa-status')) _el('sa-status').textContent='✓ Sorted!'; return;}
      const sp=parseInt(_el('sa-sp')?.value||3);
      const skip=[1,2,4,10,9999][sp-1];
      for(let k=0;k<skip&&this._si<this._steps.length;k++){
        const s=this._steps[this._si++]; this._comps=s.c; this._swaps=s.s;
      }
      const s=this._steps[Math.min(this._si-1,this._steps.length-1)];
      this._drawBars(s.a,s.h1,s.h2);
      if(_el('sa-comps')) _el('sa-comps').textContent=this._comps;
      if(_el('sa-swaps')) _el('sa-swaps').textContent=this._swaps;
      const delay=[80,40,16,4,0][sp-1];
      this._timer=delay===0?requestAnimationFrame(tick):setTimeout(tick,delay);
    };
    tick();
  },

  async _save() {
    if(!this._algo) return;
    await _persist('sorting','Sorting Algorithms',{'Algorithm':this._algo,'Array size':this._arr.length},
      {'Comparisons':this._comps,'Swaps':this._swaps});
  },
  destroy() { _cleanup(this); this._running=false; }
};


/* ═══════════════════════════════════════════════════════════
   CS SCHOOL 2 — Number Systems (Binary, Octal, Hex)
   ═══════════════════════════════════════════════════════════ */
window.Labs['binary'] = {
  id:'binary', title:'Number Systems', category:'cs', icon:'💻',
  desc:'Convert between decimal, binary, octal, hex. Visualise the 32-bit pattern and understand how computers store integers.',
  difficulty:'Beginner', level:'School', tags:['binary','hex','octal','bits','bytes'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div style="min-height:480px;display:flex;flex-direction:column">
        <div class="num-grid">
          <div class="num-field"><label>Decimal (base 10)</label>
            <input class="ctrl-input" id="bn-dec" type="number" min="0" max="4294967295" value="42"
              oninput="Labs.binary._conv('dec')"></div>
          <div class="num-field"><label>Binary (base 2)</label>
            <input class="ctrl-input" id="bn-bin" type="text" oninput="Labs.binary._conv('bin')"
              style="color:#60a5fa"></div>
          <div class="num-field"><label>Octal (base 8)</label>
            <input class="ctrl-input" id="bn-oct" type="text" oninput="Labs.binary._conv('oct')"
              style="color:#fbbf24"></div>
          <div class="num-field"><label>Hexadecimal (base 16)</label>
            <input class="ctrl-input" id="bn-hex" type="text" oninput="Labs.binary._conv('hex')"
              style="color:#a78bfa"></div>
        </div>
        <div class="exp-canvas-area" style="height:130px;flex:none"><canvas id="bn-cv"></canvas></div>
        <div style="padding:16px 20px;flex:1">
          <div class="result-box">
            <div class="res-row"><span>Bits needed</span>           <strong id="bn-bits">—</strong></div>
            <div class="res-row"><span>Bytes needed</span>          <strong id="bn-bytes">—</strong></div>
            <div class="res-row"><span>Is power of 2?</span>        <strong id="bn-pow2">—</strong></div>
            <div class="res-row"><span>Set bits (popcount)</span>   <strong id="bn-pop">—</strong></div>
            <div class="res-row"><span>Signed 16-bit value</span>   <strong id="bn-s16">—</strong></div>
          </div>
          <div class="btn-row" style="margin-top:12px">
            <button class="btn-ghost" onclick="Labs.binary._set(255)">255 (8-bit max)</button>
            <button class="btn-ghost" onclick="Labs.binary._set(65535)">65535 (16-bit max)</button>
            <button class="btn-ghost" onclick="Labs.binary._rand()">🎲 Random</button>
            <button class="btn-save" onclick="Labs.binary._save()" style="width:auto;padding:9px 18px">💾 Save</button>
          </div>
        </div>
      </div>`;
    _watchCanvas(this, _el('bn-cv'));
    this._conv('dec');
  },

  _conv(from) {
    let dec=0;
    try {
      if(from==='dec') dec=parseInt(_el('bn-dec')?.value)||0;
      else if(from==='bin') dec=parseInt(_el('bn-bin')?.value,2)||0;
      else if(from==='oct') dec=parseInt(_el('bn-oct')?.value,8)||0;
      else if(from==='hex') dec=parseInt(_el('bn-hex')?.value,16)||0;
      if(isNaN(dec)||dec<0) dec=0;
      dec=Math.min(dec,0xFFFFFFFF);
    } catch{dec=0;}
    if(_el('bn-dec')) _el('bn-dec').value=dec;
    if(_el('bn-bin')) _el('bn-bin').value=dec.toString(2);
    if(_el('bn-oct')) _el('bn-oct').value=dec.toString(8);
    if(_el('bn-hex')) _el('bn-hex').value=dec.toString(16).toUpperCase();
    const bin=dec.toString(2), bits=bin.length, bytes=Math.ceil(bits/8);
    const isPow2=dec>0&&(dec&(dec-1))===0, pop=bin.split('').filter(b=>b==='1').length;
    const s16=dec<=32767?dec:dec<=65535?dec-65536:'> 16-bit range';
    if(_el('bn-bits')){
      _el('bn-bits').textContent=bits; _el('bn-bytes').textContent=bytes;
      _el('bn-pow2').textContent=isPow2?'Yes ✓':'No'; _el('bn-pop').textContent=pop;
      _el('bn-s16').textContent=s16;
    }
    this._drawBits(dec);
    return dec;
  },

  _drawBits(dec) {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const bin=dec.toString(2).padStart(32,'0'), cols=32, pad=12;
    const bw=(W-pad*2)/cols, bh=H*.55, by=H*.12;
    ['Byte 4 (MSB)','Byte 3','Byte 2','Byte 1 (LSB)'].forEach((l,i)=>{
      ctx.fillStyle='#334155'; ctx.font='9px monospace'; ctx.textAlign='center';
      ctx.fillText(l,pad+(i*8+4)*bw,by-4);
    });
    bin.split('').forEach((bit,i)=>{
      const x=pad+i*bw, isSet=bit==='1';
      const byteN=Math.floor(i/8);
      ['rgba(56,189,248,.08)','rgba(167,139,250,.08)','rgba(74,222,128,.08)','rgba(251,191,36,.08)'].forEach((c,n)=>{if(n===byteN){ctx.fillStyle=c;ctx.fillRect(x+1,by,bw-2,bh);}});
      ctx.fillStyle=isSet?'#0ea5e9':'#1e293b'; ctx.fillRect(x+2,by+2,bw-4,bh-4);
      ctx.fillStyle=isSet?'#f0f9ff':'#334155'; ctx.font=`bold ${Math.max(9,Math.min(13,bw*.85))}px monospace`; ctx.textAlign='center';
      ctx.fillText(bit,x+bw/2,by+bh*.62);
      if(i>0&&i%8===0){ctx.strokeStyle='#334155';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,by-2);ctx.lineTo(x,by+bh+2);ctx.stroke();}
      if(i%4===0||i===31){ctx.fillStyle='#475569';ctx.font='8px monospace';ctx.fillText(31-i,x+bw/2,by+bh+13);}
    });
    ctx.fillStyle='#64748b'; ctx.font='11px monospace'; ctx.textAlign='center';
    ctx.fillText('= '+dec.toLocaleString()+' decimal',W/2,by+bh+30);
  },

  _draw() { this._conv('dec'); },
  _set(n) { if(_el('bn-dec')) _el('bn-dec').value=n; this._conv('dec'); },
  _rand() { this._set(Math.floor(Math.random()*65536)); },

  async _save() {
    const dec=parseInt(_el('bn-dec')?.value)||0;
    await _persist('binary','Number Systems',{'Decimal':dec},
      {'Binary':dec.toString(2),'Octal':dec.toString(8),'Hex':dec.toString(16).toUpperCase(),'Bits':dec.toString(2).length});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS SCHOOL 3 — Linear Search vs Binary Search
   ═══════════════════════════════════════════════════════════ */
window.Labs['search'] = {
  id:'search', title:'Search Algorithms', category:'cs', icon:'🔍',
  desc:'Compare Linear O(n) vs Binary O(log n) search side by side on the same sorted array.',
  difficulty:'Beginner', level:'School', tags:['search','linear','binary','O(log n)','O(n)'],
  _canvas:null, _ctx:null, _ro:null, _timer:null,
  _arr:[], _target:0, _linStep:0, _binLo:0, _binHi:0, _binMid:0, _phase:'idle', _linFound:-1, _binFound:-1,

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:12px;flex-wrap:wrap;align-items:center;background:var(--surface)">
          <div class="ctrl-group" style="flex:1;min-width:160px">
            <div class="ctrl-label">Array size <span class="ctrl-val" id="sr-szv">20</span></div>
            <input type="range" id="sr-sz" min="8" max="40" value="20"
              oninput="_el('sr-szv').textContent=this.value; Labs.search._newArr()">
          </div>
          <div class="ctrl-group" style="flex:1;min-width:160px">
            <div class="ctrl-label">Search target <span class="ctrl-val" id="sr-tv">—</span></div>
            <input type="range" id="sr-t" min="1" max="99" value="42"
              oninput="_el('sr-tv').textContent=this.value; Labs.search._reset()">
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick="Labs.search._run()">▶ Search</button>
            <button class="btn-ghost"   onclick="Labs.search._newArr()">🔀 New Array</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Linear steps: <strong id="sr-ls">—</strong></div>
            <div class="stat-chip">Binary steps: <strong id="sr-bs">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="flex:1;min-height:300px"><canvas id="sr-cv"></canvas></div>
        <div class="complexity-bar">
          <span class="complexity-chip">Linear Search: O(n) — checks every element</span>
          <span class="complexity-chip">Binary Search: O(log n) — requires sorted array, halves range each step</span>
          <button class="btn-save" onclick="Labs.search._save()" style="margin-left:auto;padding:5px 14px;font-size:12px">💾 Save</button>
        </div>
      </div>`;
    _watchCanvas(this, _el('sr-cv'));
    this._newArr();
  },

  _newArr() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;}
    const n=parseInt(_el('sr-sz')?.value||20);
    this._arr=[...new Set(Array.from({length:n*3},()=>Math.floor(Math.random()*99)+1))].sort((a,b)=>a-b).slice(0,n);
    this._reset();
  },

  _reset() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;}
    this._target=parseInt(_el('sr-t')?.value||42);
    if(_el('sr-tv')) _el('sr-tv').textContent=this._target;
    this._linStep=0; this._binLo=0; this._binHi=this._arr.length-1; this._binMid=-1;
    this._linFound=-1; this._binFound=-1; this._phase='idle';
    this._draw(-1,-1,-1,-1,-1);
  },

  _run() {
    this._reset();
    const arr=this._arr, tgt=this._target;
    // Pre-compute all steps
    const linSteps=[]; for(let i=0;i<arr.length;i++){linSteps.push({i,found:arr[i]===tgt}); if(arr[i]===tgt) break;}
    const binSteps=[]; let lo=0,hi=arr.length-1;
    while(lo<=hi){const mid=Math.floor((lo+hi)/2); binSteps.push({lo,hi,mid,found:arr[mid]===tgt});
      if(arr[mid]===tgt) break; else if(arr[mid]<tgt) lo=mid+1; else hi=mid-1;}
    let li=0, bi=0;
    if(_el('sr-ls')) _el('sr-ls').textContent='0';
    if(_el('sr-bs')) _el('sr-bs').textContent='0';
    const tick=()=>{
      const ls=linSteps[Math.min(li,linSteps.length-1)], bs=binSteps[Math.min(bi,binSteps.length-1)];
      this._draw(ls?.i??-1, ls?.found?ls.i:-1, bs?.mid??-1, bs?.lo??0, bs?.hi??arr.length-1);
      if(_el('sr-ls')) _el('sr-ls').textContent=li+1;
      if(_el('sr-bs')) _el('sr-bs').textContent=bi+1;
      const doneL=li>=linSteps.length-1, doneB=bi>=binSteps.length-1;
      if(!doneL) li++;
      if(!doneB) bi++;
      if(!doneL||!doneB) this._timer=setTimeout(tick,500);
    };
    this._timer=setTimeout(tick,200);
  },

  _draw(linCur, linFound, binMid, binLo, binHi) {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const arr=this._arr, W=cv.width, H=cv.height, n=arr.length;
    _bg(ctx,W,H);
    const cellW=Math.min((W-40)/n, 52), totalW=cellW*n, startX=(W-totalW)/2;
    // Draw two rows: top = linear, bottom = binary
    const drawRow=(label,color,highlightFn,foundIdx,rowY)=>{
      ctx.fillStyle=color; ctx.font='bold 12px monospace'; ctx.textAlign='left';
      ctx.fillText(label,startX,rowY-8);
      arr.forEach((val,i)=>{
        const x=startX+i*cellW, h=foundIdx===i?'#10b981':highlightFn(i)?color:'#1e293b';
        ctx.fillStyle=h; ctx.fillRect(x+2,rowY,cellW-4,38);
        ctx.strokeStyle=color+'44'; ctx.lineWidth=1; ctx.strokeRect(x+2,rowY,cellW-4,38);
        ctx.fillStyle=foundIdx===i?'#fff':val===this._target?'#fff':'#94a3b8';
        ctx.font=`bold ${Math.max(9,Math.min(13,cellW*.35))}px monospace`; ctx.textAlign='center';
        ctx.fillText(val,x+cellW/2,rowY+25);
        if(i===foundIdx){ctx.fillStyle='#10b981';ctx.font='10px monospace';ctx.fillText('✓',x+cellW/2,rowY+40);}
      });
    };
    drawRow('LINEAR SEARCH  O(n)','#60a5fa',i=>i===linCur,linFound,H*.2);
    drawRow('BINARY SEARCH  O(log n)','#a78bfa',i=>i>=binLo&&i<=binHi&&i===binMid,binMid,H*.6);
    // Binary search range bracket
    if(binLo<=binHi&&binLo>=0){
      const bx=startX+binLo*cellW, bx2=startX+(binHi+1)*cellW;
      ctx.strokeStyle='rgba(167,139,250,.4)'; ctx.lineWidth=2;
      ctx.strokeRect(bx,H*.6-6,bx2-bx,50);
    }
    ctx.textAlign='left';
  },

  async _save() {
    const n=this._arr.length, tgt=this._target;
    const linSteps=this._arr.findIndex(v=>v===tgt)+1||this._arr.length;
    const binSteps=Math.ceil(Math.log2(n+1));
    await _persist('search','Search Algorithms',{'Target':tgt,'Array size':n},
      {'Linear steps (worst)':n,'Linear steps (actual)':linSteps,'Binary steps (worst)':binSteps,'Array sorted':'Yes'});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS SCHOOL 4 — Stack & Queue (LIFO vs FIFO)
   ═══════════════════════════════════════════════════════════ */
window.Labs['stack_queue'] = {
  id:'stack_queue', title:'Stack & Queue', category:'cs', icon:'📦',
  desc:'Interactive Stack (LIFO) and Queue (FIFO). Push, pop, enqueue, dequeue and watch the difference.',
  difficulty:'Beginner', level:'School', tags:['stack','queue','LIFO','FIFO','data structures'],
  _canvas:null, _ctx:null, _ro:null, _stack:[], _queue:[], _nextVal:1,

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:16px;flex-wrap:wrap;background:var(--surface)">
          <div style="flex:1;min-width:200px">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#60a5fa;font-weight:700;margin-bottom:8px">
              STACK — Last In, First Out (LIFO)
            </div>
            <div class="btn-row">
              <button class="btn-primary" onclick="Labs.stack_queue._push()">Push</button>
              <button class="btn-ghost" onclick="Labs.stack_queue._pop()">Pop</button>
            </div>
            <div style="margin-top:6px;font-size:12px;color:var(--muted)">Top: <strong id="sq-stktop" style="color:#60a5fa">—</strong> &nbsp; Size: <strong id="sq-stksize" style="color:#60a5fa">0</strong></div>
          </div>
          <div style="flex:1;min-width:200px">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#a78bfa;font-weight:700;margin-bottom:8px">
              QUEUE — First In, First Out (FIFO)
            </div>
            <div class="btn-row">
              <button class="btn-primary" style="background:#a78bfa" onclick="Labs.stack_queue._enqueue()">Enqueue</button>
              <button class="btn-ghost" onclick="Labs.stack_queue._dequeue()">Dequeue</button>
            </div>
            <div style="margin-top:6px;font-size:12px;color:var(--muted)">Front: <strong id="sq-qfront" style="color:#a78bfa">—</strong> &nbsp; Size: <strong id="sq-qsize" style="color:#a78bfa">0</strong></div>
          </div>
          <div>
            <button class="btn-ghost" onclick="Labs.stack_queue._clearAll()">🗑 Clear Both</button>
          </div>
        </div>
        <div class="exp-canvas-area" style="flex:1;min-height:300px"><canvas id="sq-cv"></canvas></div>
        <div class="complexity-bar">
          <span class="complexity-chip">Stack Push/Pop: O(1)</span>
          <span class="complexity-chip">Queue Enqueue/Dequeue: O(1)</span>
          <span class="complexity-chip">Applications: function call stack, undo/redo, task queues, BFS</span>
          <button class="btn-save" onclick="Labs.stack_queue._save()" style="margin-left:auto;padding:5px 14px;font-size:12px">💾 Save</button>
        </div>
      </div>`;
    _watchCanvas(this, _el('sq-cv'));
    this._stack=[]; this._queue=[]; this._nextVal=1;
    this._draw();
  },

  _push() {
    if(this._stack.length>=12){window.App.toast('Stack is full (max 12)'); return;}
    this._stack.push(this._nextVal++); this._updateUI(); this._draw();
  },
  _pop() {
    if(!this._stack.length){window.App.toast('Stack is empty!'); return;}
    const v=this._stack.pop(); window.App.toast(`Popped: ${v}`); this._updateUI(); this._draw();
  },
  _enqueue() {
    if(this._queue.length>=10){window.App.toast('Queue is full (max 10)'); return;}
    this._queue.push(this._nextVal++); this._updateUI(); this._draw();
  },
  _dequeue() {
    if(!this._queue.length){window.App.toast('Queue is empty!'); return;}
    const v=this._queue.shift(); window.App.toast(`Dequeued: ${v}`); this._updateUI(); this._draw();
  },
  _clearAll() { this._stack=[]; this._queue=[]; this._nextVal=1; this._updateUI(); this._draw(); },

  _updateUI() {
    if(_el('sq-stktop')) _el('sq-stktop').textContent=this._stack.length?this._stack[this._stack.length-1]:'—';
    if(_el('sq-stksize')) _el('sq-stksize').textContent=this._stack.length;
    if(_el('sq-qfront')) _el('sq-qfront').textContent=this._queue.length?this._queue[0]:'—';
    if(_el('sq-qsize')) _el('sq-qsize').textContent=this._queue.length;
  },

  _draw() {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const bh=38,bw=Math.min(100,(W/2-60)),gap=4;
    // STACK (left half) — grows upward
    const sx=W*.15;
    ctx.fillStyle='#60a5fa44'; ctx.fillRect(sx-4,H*.15,bw+8,H*.72);
    ctx.strokeStyle='#60a5fa'; ctx.lineWidth=2; ctx.strokeRect(sx-4,H*.15,bw+8,H*.72);
    ctx.fillStyle='#60a5fa'; ctx.font='bold 11px monospace'; ctx.textAlign='center';
    ctx.fillText('STACK  (LIFO)',sx+bw/2,H*.12);
    ctx.fillStyle='#475569'; ctx.font='9px monospace';
    ctx.fillText('↑ push / pop ↑',sx+bw/2,H*.14);
    this._stack.forEach((v,i)=>{
      const y=H*.82-i*(bh+gap);
      const isTop=i===this._stack.length-1;
      ctx.fillStyle=isTop?'#3b82f6':'#1e3a5c';
      ctx.beginPath(); ctx.roundRect(sx,y,bw,bh,4); ctx.fill();
      ctx.strokeStyle=isTop?'#60a5fa':'#2a4a7c'; ctx.lineWidth=isTop?2:1; ctx.stroke();
      ctx.fillStyle=isTop?'#fff':'#94a3b8'; ctx.font=`bold ${Math.min(16,bw*.18)}px monospace`; ctx.textAlign='center';
      ctx.fillText(v,sx+bw/2,y+bh*.65);
      if(isTop){ctx.fillStyle='#fbbf24';ctx.font='9px monospace';ctx.fillText('TOP',sx+bw/2,y-4);}
    });
    // QUEUE (right half) — horizontal
    const qy=H*.42, qx=W*.5;
    ctx.fillStyle='#a78bfa'; ctx.font='bold 11px monospace'; ctx.textAlign='left';
    ctx.fillText('QUEUE  (FIFO)',qx,H*.18);
    ctx.fillStyle='#475569'; ctx.font='9px monospace';
    ctx.fillText('← dequeue    enqueue →',qx,H*.21);
    const qbw=Math.min(46,(W*.46)/10);
    this._queue.forEach((v,i)=>{
      const x=qx+i*(qbw+gap);
      const isFront=i===0, isBack=i===this._queue.length-1;
      ctx.fillStyle=isFront?'#7c3aed':isBack?'#4c1d95':'#2d1b69';
      ctx.beginPath(); ctx.roundRect(x,qy,qbw,bh,4); ctx.fill();
      ctx.strokeStyle=isFront?'#a78bfa':isBack?'#7c3aed':'#3d2b89'; ctx.lineWidth=isFront||isBack?2:1; ctx.stroke();
      ctx.fillStyle=isFront||isBack?'#fff':'#94a3b8'; ctx.font=`bold ${Math.min(15,qbw*.35)}px monospace`; ctx.textAlign='center';
      ctx.fillText(v,x+qbw/2,qy+bh*.65);
      if(isFront){ctx.fillStyle='#f87171';ctx.font='9px monospace';ctx.fillText('FRONT',x+qbw/2,qy-6);}
      if(isBack&&this._queue.length>1){ctx.fillStyle='#34d399';ctx.font='9px monospace';ctx.fillText('BACK',x+qbw/2,qy-6);}
    });
    // Labels
    if(!this._stack.length){ctx.fillStyle='#334155';ctx.font='13px monospace';ctx.textAlign='center';ctx.fillText('Empty',sx+bw/2,H*.5);}
    if(!this._queue.length){ctx.fillStyle='#334155';ctx.font='13px monospace';ctx.textAlign='left';ctx.fillText('Empty queue',qx,qy+bh*.65);}
    ctx.textAlign='left';
  },

  async _save() {
    await _persist('stack_queue','Stack & Queue',{},
      {'Stack size':this._stack.length,'Stack top':this._stack.at(-1)||'empty','Queue size':this._queue.length,'Queue front':this._queue[0]||'empty'});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS UNIVERSITY 1 — Graph BFS and DFS Traversal
   ═══════════════════════════════════════════════════════════ */
window.Labs['graph'] = {
  id:'graph', title:'Graph BFS / DFS', category:'cs', icon:'🕸',
  desc:'Visualise Breadth-First Search vs Depth-First Search on a graph. Watch how they explore differently.',
  difficulty:'Advanced', level:'University — Year 2 (Data Structures)', tags:['graph','BFS','DFS','traversal','queue','stack'],
  _canvas:null, _ctx:null, _ro:null, _timer:null,
  _nodes:[], _edges:[], _visited:[], _order:[], _step:0, _algo:null,

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:var(--surface)">
          <div>
            <div style="font-size:11px;color:var(--muted);margin-bottom:6px">Start from node:</div>
            <select class="ctrl-select" id="gr-start" style="width:120px;margin-bottom:0">
              ${Array.from({length:8},(_,i)=>`<option value="${i}">Node ${i}</option>`).join('')}
            </select>
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick="Labs.graph._runBFS()">BFS — Queue</button>
            <button class="btn-primary" style="background:#a78bfa" onclick="Labs.graph._runDFS()">DFS — Stack</button>
            <button class="btn-ghost" onclick="Labs.graph._reset()">↺ Reset</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Algorithm: <strong id="gr-algo">—</strong></div>
            <div class="stat-chip">Visit order: <strong id="gr-order">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="flex:1;min-height:300px"><canvas id="gr-cv"></canvas></div>
        <div class="complexity-bar">
          <span class="complexity-chip">BFS: O(V + E) — uses a Queue, explores level by level</span>
          <span class="complexity-chip">DFS: O(V + E) — uses a Stack/Recursion, goes deep first</span>
          <span class="complexity-chip">V = vertices (nodes), E = edges</span>
          <button class="btn-save" onclick="Labs.graph._save()" style="margin-left:auto;padding:5px 14px;font-size:12px">💾 Save</button>
        </div>
      </div>`;
    _watchCanvas(this, _el('gr-cv'));
    this._initGraph();
  },

  _initGraph() {
    // Fixed graph layout — 8 nodes in a nice pattern
    this._edges=[[0,1],[0,2],[1,3],[1,4],[2,5],[2,6],[3,7],[4,7],[5,6]];
    this._visited=new Array(8).fill(false);
    this._order=[]; this._step=0; this._algo=null;
    this._draw();
  },

  _getNodePos(i, W, H) {
    const positions=[
      [.5,.12],[.25,.32],[.75,.32],[.12,.58],[.4,.58],[.6,.58],[.88,.58],[.5,.82]
    ];
    return {x:W*positions[i][0], y:H*positions[i][1]};
  },

  _draw() {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const start=parseInt(_el('gr-start')?.value||0);
    // Edges
    this._edges.forEach(([a,b])=>{
      const pa=this._getNodePos(a,W,H), pb=this._getNodePos(b,W,H);
      ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(pa.x,pa.y); ctx.lineTo(pb.x,pb.y); ctx.stroke();
    });
    // Nodes
    for(let i=0;i<8;i++){
      const {x,y}=this._getNodePos(i,W,H);
      const isStart=i===start, isVisited=this._visited[i], visitIdx=this._order.indexOf(i);
      const col=isStart?'#fbbf24':isVisited?'#10b981':'#1e3a5c';
      const r=22;
      const grd=ctx.createRadialGradient(x,y,0,x,y,r);
      grd.addColorStop(0,isVisited?'#34d399':isStart?'#fde68a':'#2d4a7a');
      grd.addColorStop(1,col);
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=grd; ctx.fill();
      ctx.strokeStyle=isStart?'#f59e0b':isVisited?'#10b981':'#334155'; ctx.lineWidth=2; ctx.stroke();
      ctx.fillStyle='#fff'; ctx.font='bold 13px monospace'; ctx.textAlign='center';
      ctx.fillText(i,x,y+5);
      if(visitIdx>=0){ctx.fillStyle='#fbbf24';ctx.font='bold 10px monospace';ctx.fillText(visitIdx+1,x+18,y-16);}
    }
    ctx.textAlign='left';
  },

  _runBFS() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;}
    const start=parseInt(_el('gr-start')?.value||0);
    this._visited=new Array(8).fill(false); this._order=[]; this._algo='BFS';
    if(_el('gr-algo')) _el('gr-algo').textContent='BFS (Queue)';
    // Build adjacency list
    const adj=Array.from({length:8},()=>[]);
    this._edges.forEach(([a,b])=>{adj[a].push(b);adj[b].push(a);});
    const queue=[start], vis=new Array(8).fill(false); vis[start]=true;
    const steps=[];
    while(queue.length){
      const n=queue.shift(); steps.push(n);
      adj[n].sort().forEach(nb=>{if(!vis[nb]){vis[nb]=true;queue.push(nb);}});
    }
    let si=0;
    const tick=()=>{
      if(si>=steps.length){if(_el('gr-order')) _el('gr-order').textContent=this._order.join(' → ');return;}
      this._visited[steps[si]]=true; this._order.push(steps[si]); si++; this._draw();
      this._timer=setTimeout(tick,600);
    };
    tick();
  },

  _runDFS() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;}
    const start=parseInt(_el('gr-start')?.value||0);
    this._visited=new Array(8).fill(false); this._order=[]; this._algo='DFS';
    if(_el('gr-algo')) _el('gr-algo').textContent='DFS (Stack)';
    const adj=Array.from({length:8},()=>[]);
    this._edges.forEach(([a,b])=>{adj[a].push(b);adj[b].push(a);});
    const stack=[start], vis=new Array(8).fill(false), steps=[];
    while(stack.length){
      const n=stack.pop(); if(vis[n]) continue; vis[n]=true; steps.push(n);
      [...adj[n]].sort().reverse().forEach(nb=>{if(!vis[nb]) stack.push(nb);});
    }
    let si=0;
    const tick=()=>{
      if(si>=steps.length){if(_el('gr-order')) _el('gr-order').textContent=this._order.join(' → ');return;}
      this._visited[steps[si]]=true; this._order.push(steps[si]); si++; this._draw();
      this._timer=setTimeout(tick,600);
    };
    tick();
  },

  _reset() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;}
    this._initGraph();
    if(_el('gr-algo')) _el('gr-algo').textContent='—';
    if(_el('gr-order')) _el('gr-order').textContent='—';
  },

  async _save() {
    await _persist('graph','Graph Traversal',{'Algorithm':this._algo||'—','Start node':_el('gr-start')?.value||0},
      {'Visit order':this._order.join(' → '),'Nodes visited':this._order.length,'Total nodes':8,'Edges':this._edges.length});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS UNIVERSITY 2 — Tower of Hanoi (Recursion)
   ═══════════════════════════════════════════════════════════ */
window.Labs['recursion'] = {
  id:'recursion', title:'Tower of Hanoi', category:'cs', icon:'🗼',
  desc:'Classic recursive puzzle. Shows how recursion breaks a problem into smaller subproblems. Moves = 2ⁿ − 1.',
  difficulty:'Intermediate', level:'University — Year 1 (CS101)', tags:['recursion','Tower of Hanoi','divide and conquer','2^n'],
  _canvas:null, _ctx:null, _ro:null, _timer:null,
  _pegs:[[],[],[]], _moves:[], _mi:0, _running:false,

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:12px;flex-wrap:wrap;align-items:center;background:var(--surface)">
          <div class="ctrl-group" style="margin:0;min-width:160px">
            <div class="ctrl-label">Disks n <span class="ctrl-val" id="ha-nv">3</span></div>
            <input type="range" id="ha-n" min="1" max="7" value="3"
              oninput="_el('ha-nv').textContent=this.value; Labs.recursion._init()">
          </div>
          <div class="ctrl-group" style="margin:0;min-width:140px">
            <div class="ctrl-label">Speed <span class="ctrl-val" id="ha-spv">Medium</span></div>
            <input type="range" id="ha-sp" min="1" max="5" value="3"
              oninput="_el('ha-spv').textContent=['Very Slow','Slow','Medium','Fast','Instant'][+this.value-1]">
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick="Labs.recursion._solve()">▶ Solve</button>
            <button class="btn-ghost"   onclick="Labs.recursion._init()">↺ Reset</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Moves: <strong id="ha-m">0</strong></div>
            <div class="stat-chip">Total: <strong id="ha-tot">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="flex:1;min-height:300px"><canvas id="ha-cv"></canvas></div>
        <div class="complexity-bar">
          <span class="complexity-chip">Minimum moves = 2ⁿ − 1</span>
          <span class="complexity-chip">Time complexity: O(2ⁿ)</span>
          <span class="complexity-chip">Recursive rule: move n−1 disks to aux, move largest to dest, move n−1 disks from aux to dest</span>
          <button class="btn-save" onclick="Labs.recursion._save()" style="margin-left:auto;padding:5px 14px;font-size:12px">💾 Save</button>
        </div>
      </div>`;
    _watchCanvas(this, _el('ha-cv'));
    this._init();
  },

  _init() {
    if(this._timer){clearTimeout(this._timer);this._timer=null;} this._running=false;
    const n=parseInt(_el('ha-n')?.value||3);
    this._pegs=[Array.from({length:n},(_,i)=>n-i),[],[]];
    this._moves=[]; this._mi=0;
    if(_el('ha-m')) _el('ha-m').textContent='0';
    if(_el('ha-tot')) _el('ha-tot').textContent=(Math.pow(2,n)-1).toString();
    this._draw();
  },

  _genMoves(n,from,to,aux,moves) {
    if(n===0) return;
    this._genMoves(n-1,from,aux,to,moves);
    moves.push([from,to]);
    this._genMoves(n-1,aux,to,from,moves);
  },

  _solve() {
    if(this._running) return;
    this._init();
    const n=parseInt(_el('ha-n')?.value||3);
    this._moves=[]; this._genMoves(n,0,2,1,this._moves); this._mi=0; this._running=true;
    const sp=()=>[800,400,180,60,0][parseInt(_el('ha-sp')?.value||3)-1];
    const tick=()=>{
      if(!this._running||this._mi>=this._moves.length){this._running=false; return;}
      const [from,to]=this._moves[this._mi++];
      const disk=this._pegs[from].pop(); this._pegs[to].push(disk);
      this._draw();
      if(_el('ha-m')) _el('ha-m').textContent=this._mi;
      const d=sp(); this._timer=d===0?requestAnimationFrame(tick):setTimeout(tick,d);
    };
    this._timer=setTimeout(tick,300);
  },

  _draw() {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height,n=parseInt(_el('ha-n')?.value||3);
    _bg(ctx,W,H);
    const baseY=H*.84, pegH=H*.55, pegW=8, diskH=22, maxDiskW=Math.min(W*.28,120);
    const pegXs=[W*.2,W*.5,W*.8];
    // Base
    ctx.fillStyle='#1e3a5c'; ctx.fillRect(W*.05,baseY,W*.9,10);
    const colors=['#f87171','#fb923c','#fbbf24','#34d399','#38bdf8','#818cf8','#e879f9'];
    pegXs.forEach((px,pi)=>{
      ctx.fillStyle='#334155'; ctx.fillRect(px-pegW/2,baseY-pegH,pegW,pegH);
      ctx.fillStyle='#475569'; ctx.font='11px monospace'; ctx.textAlign='center';
      ctx.fillText(['A','B','C'][pi],px,baseY+22);
      this._pegs[pi].forEach((disk,di)=>{
        const dw=maxDiskW*(disk/n), dx=px-dw/2, dy=baseY-diskH*(di+1)-2;
        const grd=ctx.createLinearGradient(dx,dy,dx+dw,dy+diskH);
        grd.addColorStop(0,colors[disk-1]+'cc'); grd.addColorStop(1,colors[disk-1]);
        ctx.fillStyle=grd; ctx.beginPath(); ctx.roundRect(dx,dy,dw,diskH,4); ctx.fill();
        ctx.strokeStyle=colors[disk-1]; ctx.lineWidth=1; ctx.stroke();
        ctx.fillStyle='#fff'; ctx.font=`bold ${Math.min(12,dw*.15)}px monospace`;
        ctx.fillText(disk,px,dy+diskH*.7);
      });
    });
    ctx.textAlign='left';
  },

  async _save() {
    const n=parseInt(_el('ha-n')?.value||3);
    await _persist('recursion','Tower of Hanoi',{'Disks n':n},
      {'Min moves (2ⁿ−1)':(Math.pow(2,n)-1),'Actual moves done':this._mi,'Time complexity':'O(2ⁿ)'});
  },
  destroy() { _cleanup(this); this._running=false; }
};


/* ═══════════════════════════════════════════════════════════
   CS UNIVERSITY 3 — Hash Tables
   ═══════════════════════════════════════════════════════════ */
window.Labs['hash_table'] = {
  id:'hash_table', title:'Hash Tables', category:'cs', icon:'#️⃣',
  desc:'Insert integers into a hash table. See how h(k) = k mod m distributes keys and how chaining handles collisions.',
  difficulty:'Advanced', level:'University — Year 2 (Data Structures)', tags:['hash','collision','chaining','O(1)','hash function'],
  _canvas:null, _ctx:null, _ro:null,
  _m:7, _table:[], _ops:[],

  render(c) {
    c.innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:480px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;gap:12px;flex-wrap:wrap;align-items:center;background:var(--surface)">
          <div class="ctrl-group" style="margin:0">
            <div class="ctrl-label">Table size m (prime) <span class="ctrl-val" id="ht-mv">7</span></div>
            <select class="ctrl-select" id="ht-m" style="width:120px;margin:0" onchange="_el('ht-mv').textContent=this.value; Labs.hash_table._setM(+this.value)">
              <option value="7" selected>7</option><option value="11">11</option><option value="13">13</option>
            </select>
          </div>
          <div class="ctrl-group" style="margin:0">
            <div class="ctrl-label">Insert value</div>
            <input class="ctrl-input" id="ht-val" type="number" min="0" max="999" value="42" style="width:100px;margin:0">
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick="Labs.hash_table._insert()">Insert</button>
            <button class="btn-ghost"   onclick="Labs.hash_table._clear()">🗑 Clear</button>
            <button class="btn-ghost"   onclick="Labs.hash_table._insertRandom()">🎲 Fill Random</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Keys: <strong id="ht-keys">0</strong></div>
            <div class="stat-chip">Collisions: <strong id="ht-cols">0</strong></div>
            <div class="stat-chip">Load factor: <strong id="ht-lf">0.00</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="flex:1;min-height:300px"><canvas id="ht-cv"></canvas></div>
        <div class="complexity-bar">
          <span class="complexity-chip">Hash function: h(k) = k mod m</span>
          <span class="complexity-chip">Average case: O(1) insert & search</span>
          <span class="complexity-chip">Worst case: O(n) — all keys hash to same bucket</span>
          <span class="complexity-chip">Use prime m to spread keys evenly</span>
          <button class="btn-save" onclick="Labs.hash_table._save()" style="margin-left:auto;padding:5px 14px;font-size:12px">💾 Save</button>
        </div>
      </div>`;
    _watchCanvas(this, _el('ht-cv'));
    this._setM(7);
  },

  _setM(m) {
    this._m=m; this._table=Array.from({length:m},()=>[]); this._ops=[];
    this._updateStats(); this._draw();
  },

  _insert() {
    const v=parseInt(_el('ht-val')?.value??42); if(isNaN(v)) return;
    const bucket=v%this._m;
    this._table[bucket].push(v); this._ops.push({op:'insert',v,bucket});
    this._updateStats(); this._draw();
  },

  _insertRandom() {
    for(let i=0;i<8;i++){
      const v=Math.floor(Math.random()*100);
      this._table[v%this._m].push(v); this._ops.push({op:'insert',v,bucket:v%this._m});
    }
    this._updateStats(); this._draw();
  },

  _clear() { this._table=Array.from({length:this._m},()=>[]); this._ops=[]; this._updateStats(); this._draw(); },

  _updateStats() {
    const total=this._table.reduce((s,b)=>s+b.length,0);
    const cols=this._table.filter(b=>b.length>1).reduce((s,b)=>s+(b.length-1),0);
    if(_el('ht-keys')) _el('ht-keys').textContent=total;
    if(_el('ht-cols')) _el('ht-cols').textContent=cols;
    if(_el('ht-lf')) _el('ht-lf').textContent=(total/this._m).toFixed(2);
  },

  _draw() {
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const bucketH=Math.min(44,(H-60)/this._m), bucketW=Math.min(80,W*.2);
    const startX=40, startY=(H-bucketH*this._m)/2;
    const cols=['#60a5fa','#34d399','#fbbf24','#f87171','#a78bfa','#fb923c','#e879f9','#38bdf8','#4ade80','#818cf8','#f472b6'];
    ctx.fillStyle='#94a3b8'; ctx.font='bold 11px monospace'; ctx.textAlign='center';
    ctx.fillText('Bucket',startX+bucketW/2,startY-10);
    ctx.fillText('Keys (chained)',startX+bucketW+120,startY-10);
    this._table.forEach((bucket,i)=>{
      const y=startY+i*bucketH;
      // Bucket index
      ctx.fillStyle='#1e3a5c'; ctx.fillRect(startX,y+2,bucketW,bucketH-4);
      ctx.strokeStyle='#334155'; ctx.lineWidth=1; ctx.strokeRect(startX,y+2,bucketW,bucketH-4);
      ctx.fillStyle='#94a3b8'; ctx.font='bold 12px monospace'; ctx.textAlign='center';
      ctx.fillText(i,startX+bucketW/2,y+bucketH*.65);
      // Chain
      let cx=startX+bucketW+20;
      if(bucket.length===0){
        ctx.fillStyle='#334155'; ctx.font='11px monospace'; ctx.textAlign='left'; ctx.fillText('null',cx,y+bucketH*.65);
      } else {
        bucket.forEach((v,j)=>{
          const color=cols[v%cols.length];
          ctx.fillStyle=color+'33'; ctx.fillRect(cx,y+4,48,bucketH-8);
          ctx.strokeStyle=color; ctx.lineWidth=1.5; ctx.strokeRect(cx,y+4,48,bucketH-8);
          ctx.fillStyle=color; ctx.font='bold 12px monospace'; ctx.textAlign='center'; ctx.fillText(v,cx+24,y+bucketH*.65);
          if(j<bucket.length-1){
            ctx.strokeStyle='#475569'; ctx.lineWidth=1.5;
            ctx.beginPath(); ctx.moveTo(cx+48,y+bucketH/2); ctx.lineTo(cx+60,y+bucketH/2); ctx.stroke();
            ctx.fillText('→',cx+54,y+bucketH*.65);
          }
          cx+=60;
        });
      }
      // Hash function label
      if(bucket.length>0){
        ctx.fillStyle='#475569'; ctx.font='9px monospace'; ctx.textAlign='left';
        ctx.fillText(`h(k)=${i}`,startX+bucketW+5,y+bucketH*.35);
      }
    });
    ctx.textAlign='left';
  },

  async _save() {
    const total=this._table.reduce((s,b)=>s+b.length,0), cols=this._table.filter(b=>b.length>1).reduce((s,b)=>s+(b.length-1),0);
    await _persist('hash_table','Hash Tables',{'m (table size)':this._m,'Hash function':'k mod m'},
      {'Keys inserted':total,'Collisions':cols,'Load factor':(total/this._m).toFixed(2),'Non-empty buckets':this._table.filter(b=>b.length>0).length});
  },
  destroy() { _cleanup(this); }
};


/* ═══════════════════════════════════════════════════════════
   CS UNIVERSITY 4 — Big-O Complexity Visualizer
   ═══════════════════════════════════════════════════════════ */
window.Labs['big_o'] = {
  id:'big_o', title:'Big-O Complexity', category:'cs', icon:'📊',
  desc:'Plot O(1), O(log n), O(n), O(n log n), O(n²) growth curves. Understand how algorithm complexity scales.',
  difficulty:'Intermediate', level:'University — Year 1 (CS101/Algorithms)', tags:['Big-O','complexity','O(n)','O(n²)','O(log n)','algorithms'],
  _canvas:null, _ctx:null, _ro:null,

  render(c) {
    c.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Parameters</div>
          <div class="formulas">
            <div class="formula-chip">O(1)      — constant</div>
            <div class="formula-chip">O(log n)  — logarithmic</div>
            <div class="formula-chip">O(n)      — linear</div>
            <div class="formula-chip">O(n log n)— linearithmic</div>
            <div class="formula-chip">O(n²)     — quadratic</div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Max n <span class="ctrl-val" id="bo-nv">50</span></div>
            <input type="range" id="bo-n" min="10" max="200" value="50"
              oninput="_el('bo-nv').textContent=this.value; Labs.big_o._draw()">
          </div>
          <div class="ctrl-group" style="margin-top:10px">
            <div class="ctrl-label" style="margin-bottom:8px">Show curves:</div>
            <label class="ctrl-check"><input type="checkbox" id="bo-c1"  checked onchange="Labs.big_o._draw()"> O(1) — constant</label>
            <label class="ctrl-check"><input type="checkbox" id="bo-cl"  checked onchange="Labs.big_o._draw()"> O(log n) — logarithmic</label>
            <label class="ctrl-check"><input type="checkbox" id="bo-cn"  checked onchange="Labs.big_o._draw()"> O(n) — linear</label>
            <label class="ctrl-check"><input type="checkbox" id="bo-cnl" checked onchange="Labs.big_o._draw()"> O(n log n)</label>
            <label class="ctrl-check"><input type="checkbox" id="bo-cn2" checked onchange="Labs.big_o._draw()"> O(n²) — quadratic</label>
          </div>
          <div class="result-box" style="margin-top:12px">
            <div class="res-row"><span>At n = max:</span>         <strong></strong></div>
            <div class="res-row"><span>O(1)</span>               <strong id="bo-r1">1</strong></div>
            <div class="res-row"><span>O(log n)</span>           <strong id="bo-rl">—</strong></div>
            <div class="res-row"><span>O(n)</span>               <strong id="bo-rn">—</strong></div>
            <div class="res-row"><span>O(n log n)</span>         <strong id="bo-rnl">—</strong></div>
            <div class="res-row"><span>O(n²)</span>              <strong id="bo-rn2">—</strong></div>
          </div>
          <button class="btn-save" onclick="Labs.big_o._save()">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="bo-cv"></canvas></div>
      </div>`;
    _watchCanvas(this, _el('bo-cv'));
  },

  _draw() {
    const nMax=_v('bo-n')||50;
    const cv=this._canvas,ctx=this._ctx; if(!ctx) return;
    const W=cv.width,H=cv.height;
    _bg(ctx,W,H);
    const ox=55,oy=20,pw=W-ox-20,ph=H-oy-50;
    const maxY=nMax*nMax; // O(n²) at max n
    const curves=[
      {id:'bo-c1', label:'O(1)',      fn:()=>1,              color:'#34d399'},
      {id:'bo-cl', label:'O(log n)',  fn:n=>Math.log2(n),    color:'#38bdf8'},
      {id:'bo-cn', label:'O(n)',      fn:n=>n,               color:'#fbbf24'},
      {id:'bo-cnl',label:'O(n log n)',fn:n=>n*Math.log2(n),  color:'#fb923c'},
      {id:'bo-cn2',label:'O(n²)',     fn:n=>n*n,             color:'#f87171'},
    ];
    // Grid
    _grid(ctx,W,H,60);
    ctx.strokeStyle='#1e3a5c'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(ox,oy+ph); ctx.lineTo(ox+pw,oy+ph); ctx.stroke();
    // Axis labels
    ctx.fillStyle='#475569'; ctx.font='10px monospace'; ctx.textAlign='right';
    [0,.25,.5,.75,1].forEach(f=>{
      const y=oy+ph-f*ph, val=Math.round(f*maxY);
      ctx.fillText(val>1000?`${(val/1000).toFixed(0)}k`:val,ox-4,y+4);
      ctx.strokeStyle='rgba(30,58,92,.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(ox,y); ctx.lineTo(ox+pw,y); ctx.stroke();
    });
    ctx.textAlign='center';
    [0,.25,.5,.75,1].forEach(f=>{ctx.fillStyle='#475569'; ctx.font='10px monospace'; ctx.fillText(Math.round(f*nMax),ox+f*pw,oy+ph+18);});
    ctx.fillText('n (input size)',ox+pw/2,oy+ph+36);
    ctx.save(); ctx.translate(14,oy+ph/2); ctx.rotate(-Math.PI/2); ctx.fillText('Operations',0,0); ctx.restore();
    // Curves
    curves.forEach(({id,label,fn,color})=>{
      if(!_el(id)?.checked) return;
      ctx.strokeStyle=color; ctx.lineWidth=2.5; ctx.beginPath();
      for(let px=0;px<=pw;px++){
        const n=px/pw*nMax, y=fn(n<1?1:n), py=oy+ph-(Math.min(y,maxY)/maxY)*ph;
        px===0?ctx.moveTo(ox+px,py):ctx.lineTo(ox+px,py);
      }
      ctx.stroke();
      // Label at end
      const endN=nMax, endY=fn(endN), endPy=Math.max(oy+10,oy+ph-(Math.min(endY,maxY)/maxY)*ph);
      ctx.fillStyle=color; ctx.font='bold 11px monospace'; ctx.textAlign='left';
      ctx.fillText(label,ox+pw+4,endPy+4);
    });
    ctx.textAlign='left';
    // Update result panel
    const n=nMax;
    if(_el('bo-rl')){
      _el('bo-rl').textContent=Math.log2(n).toFixed(2); _el('bo-rn').textContent=n;
      _el('bo-rnl').textContent=(n*Math.log2(n)).toFixed(2); _el('bo-rn2').textContent=n*n;
    }
    return {nMax};
  },

  async _save() {
    const {nMax}=this._draw()||{nMax:50};
    await _persist('big_o','Big-O Complexity',{'Max n':nMax},
      {'O(1)':'1','O(log n)':Math.log2(nMax).toFixed(2),'O(n)':nMax,'O(n log n)':(nMax*Math.log2(nMax)).toFixed(2),'O(n²)':nMax*nMax});
  },
  destroy() { _cleanup(this); }
};

/* ── make Labs accessible globally ── */
window.Labs = window.Labs || {};
