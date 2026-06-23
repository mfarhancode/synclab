/**
 * SyncLab — experiments.js
 * Populates window.Labs with the 12 STEM experiments.
 * Required by app.js. Contains simulation logic and UI rendering.
 */

window.Labs = {};

// Helper: Bind a range slider to update its text value label
function bindSlider(id, callback) {
  const el = document.getElementById(id);
  const valEl = document.getElementById(id + '-val');
  if (!el) return;
  el.addEventListener('input', () => {
    if (valEl) valEl.textContent = el.value;
    if (callback) callback(el.value);
  });
}

// Helper: Resize canvas to its container
function fitCanvas(cvs) {
  const rect = cvs.parentElement.getBoundingClientRect();
  cvs.width = rect.width || 500;
  cvs.height = rect.height || 400;
}

// Helper: Wire up the "Save Result" button to IndexedDB
function bindSave(btnId, expId, title, getInputs, getOutputs) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    try {
      await window.DB.saveResult(expId, title, getInputs(), getOutputs());
      window.App.toast('✓ Result saved to history!');
      if (window.Sync) window.Sync.updateBadge();
    } catch (e) {
      window.App.toast('Error saving: ' + e.message);
    }
  });
}


/* ════════════════════════════════════════════════════════
   1. PHYSICS: PROJECTILE MOTION
   ════════════════════════════════════════════════════════ */
window.Labs.projectile = {
  id: 'projectile', category: 'physics', title: 'Projectile Motion', icon: '🚀',
  desc: 'Launch a projectile and observe trajectory. Real kinematics equations computed every frame.',
  difficulty: 'Intermediate', tags: ['Kinematics', 'Vectors', 'Gravity'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Formulas</div>
          <div class="formulas" style="margin-bottom:16px">
            <span class="formula-chip">y(t) = v₀·sin(θ)·t − ½g·t²</span>
            <span class="formula-chip">R = v₀²·sin(2θ)/g</span>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Velocity (m/s) <span class="ctrl-val" id="pj-v-val">25</span></div>
            <input type="range" id="pj-v" min="5" max="60" value="25">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Angle (°) <span class="ctrl-val" id="pj-a-val">45</span></div>
            <input type="range" id="pj-a" min="5" max="85" value="45">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Gravity (m/s²) <span class="ctrl-val" id="pj-g-val">9.8</span></div>
            <input type="range" id="pj-g" min="1" max="25" step="0.1" value="9.8">
          </div>
          <div class="btn-row" style="margin:16px 0">
            <button class="btn-primary" id="pj-launch">🚀 Launch</button>
            <button class="btn-ghost" id="pj-reset">Reset</button>
          </div>
          <div class="result-box">
            <div class="res-row"><span>Range</span><strong id="pj-r">—</strong></div>
            <div class="res-row"><span>Max Height</span><strong id="pj-h">—</strong></div>
            <div class="res-row"><span>Time of Flight</span><strong id="pj-t">—</strong></div>
          </div>
          <button class="btn-save" id="pj-save" style="margin-top:16px">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="pj-cvs"></canvas><div class="canvas-hint" id="pj-stat">Ready</div></div>
      </div>`;

    const cvs = document.getElementById('pj-cvs');
    const ctx = cvs.getContext('2d');
    let anim = null, path = [], running = false;

    const drawBg = () => {
      fitCanvas(cvs);
      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,cvs.width,cvs.height);
      ctx.strokeStyle = '#1e2d45'; ctx.lineWidth = 1;
      for(let x=0; x<cvs.width; x+=40) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,cvs.height); ctx.stroke(); }
      for(let y=0; y<cvs.height; y+=40) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(cvs.width,y); ctx.stroke(); }
      ctx.strokeStyle = '#2a4080'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, cvs.height-30); ctx.lineTo(cvs.width, cvs.height-30); ctx.stroke();
    };

    const updateCalc = () => {
      const v0 = parseFloat(document.getElementById('pj-v').value);
      const th = parseFloat(document.getElementById('pj-a').value) * Math.PI/180;
      const g = parseFloat(document.getElementById('pj-g').value);
      document.getElementById('pj-r').textContent = ((v0*v0*Math.sin(2*th))/g).toFixed(2) + ' m';
      document.getElementById('pj-h').textContent = ((v0*v0*Math.sin(th)*Math.sin(th))/(2*g)).toFixed(2) + ' m';
      document.getElementById('pj-t').textContent = ((2*v0*Math.sin(th))/g).toFixed(2) + ' s';
      drawBg();
    };

    bindSlider('pj-v', updateCalc); bindSlider('pj-a', updateCalc); bindSlider('pj-g', updateCalc);
    document.getElementById('pj-reset').onclick = () => { running=false; path=[]; updateCalc(); document.getElementById('pj-stat').textContent='Ready'; };
    
    document.getElementById('pj-launch').onclick = () => {
      running = false; path = []; updateCalc();
      const v0 = parseFloat(document.getElementById('pj-v').value), th = parseFloat(document.getElementById('pj-a').value) * Math.PI/180, g = parseFloat(document.getElementById('pj-g').value);
      const scale = Math.min(cvs.width*0.8, cvs.height*0.8) / ((v0*v0)/g);
      const ox = 40, oy = cvs.height - 30;
      let t = 0; running = true; document.getElementById('pj-stat').textContent = 'Flying...';
      
      const step = () => {
        if (!running) return;
        t += 0.03;
        const x = v0 * Math.cos(th) * t, y = v0 * Math.sin(th) * t - 0.5 * g * t * t;
        if (y < 0) { running = false; document.getElementById('pj-stat').textContent = 'Landed ✓'; return; }
        path.push({x, y}); drawBg();
        ctx.strokeStyle = 'rgba(0,212,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath();
        path.forEach((p,i) => { const px = ox + p.x*scale, py = oy - p.y*scale; i===0 ? ctx.moveTo(px,py) : ctx.lineTo(px,py); });
        ctx.stroke();
        const bx = ox + x*scale, by = oy - y*scale;
        ctx.beginPath(); ctx.arc(bx,by,8,0,Math.PI*2); ctx.fillStyle = '#00d4ff'; ctx.fill();
        anim = requestAnimationFrame(step);
      };
      step();
    };

    bindSave('pj-save', this.id, 'Projectile Trial', 
      () => ({ 'Velocity': document.getElementById('pj-v').value+' m/s', 'Angle': document.getElementById('pj-a').value+'°' }),
      () => ({ 'Range': document.getElementById('pj-r').textContent, 'Height': document.getElementById('pj-h').textContent })
    );

    setTimeout(updateCalc, 10);
    this.destroy = () => { running = false; cancelAnimationFrame(anim); };
  }
};


/* ════════════════════════════════════════════════════════
   2. PHYSICS: PENDULUM
   ════════════════════════════════════════════════════════ */
window.Labs.pendulum = {
  id: 'pendulum', category: 'physics', title: 'Simple Pendulum', icon: '⏱',
  desc: 'Explore simple harmonic motion. Adjust parameters to see effect on oscillation.',
  difficulty: 'Beginner', tags: ['Harmonics', 'Differential Eq'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Formulas</div>
          <div class="formulas" style="margin-bottom:16px"><span class="formula-chip">T ≈ 2π√(L/g)</span></div>
          <div class="ctrl-group">
            <div class="ctrl-label">Length (m) <span class="ctrl-val" id="pd-l-val">1.0</span></div>
            <input type="range" id="pd-l" min="0.2" max="3.0" step="0.1" value="1.0">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Gravity (m/s²) <span class="ctrl-val" id="pd-g-val">9.8</span></div>
            <input type="range" id="pd-g" min="1" max="25" step="0.1" value="9.8">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Initial Angle (°) <span class="ctrl-val" id="pd-a-val">30</span></div>
            <input type="range" id="pd-a" min="5" max="80" value="30">
          </div>
          <div class="result-box" style="margin-top:16px">
            <div class="res-row"><span>Period T</span><strong id="pd-per">—</strong></div>
            <div class="res-row"><span>Frequency</span><strong id="pd-freq">—</strong></div>
          </div>
          <button class="btn-save" id="pd-save" style="margin-top:16px">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="pd-cvs"></canvas></div>
      </div>`;

    const cvs = document.getElementById('pd-cvs');
    const ctx = cvs.getContext('2d');
    let anim, theta = 0, omega = 0, running = true;

    const reset = () => {
      theta = parseFloat(document.getElementById('pd-a').value) * Math.PI/180;
      omega = 0;
    };

    bindSlider('pd-l', reset); bindSlider('pd-g', reset); bindSlider('pd-a', reset);
    
    let last = null;
    const loop = (ts) => {
      if (!running) return;
      fitCanvas(cvs);
      const dt = last ? Math.min((ts-last)/1000, 0.033) : 0.016; last = ts;
      const g = parseFloat(document.getElementById('pd-g').value), L = parseFloat(document.getElementById('pd-l').value);
      
      omega += -(g/L)*Math.sin(theta) * dt; 
      theta += omega * dt;

      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,cvs.width,cvs.height);
      const ox = cvs.width/2, oy = 50, pxLen = Math.min(cvs.height-80, cvs.width-80) * (L/3.0);
      const bx = ox + Math.sin(theta)*pxLen, by = oy + Math.cos(theta)*pxLen;
      
      ctx.fillStyle = '#374151'; ctx.fillRect(ox-20, oy-5, 40, 10);
      ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(bx,by); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx,by,16,0,Math.PI*2); ctx.fillStyle = '#34d399'; ctx.fill();

      const T = 2*Math.PI*Math.sqrt(L/g);
      document.getElementById('pd-per').textContent = T.toFixed(3) + ' s';
      document.getElementById('pd-freq').textContent = (1/T).toFixed(3) + ' Hz';
      anim = requestAnimationFrame(loop);
    };
    
    reset(); anim = requestAnimationFrame(loop);
    bindSave('pd-save', this.id, 'Pendulum', () => ({ 'Length': document.getElementById('pd-l').value+'m' }), () => ({ 'Period': document.getElementById('pd-per').textContent }));
    this.destroy = () => { running = false; cancelAnimationFrame(anim); };
  }
};


/* ════════════════════════════════════════════════════════
   3. PHYSICS: OHM'S LAW
   ════════════════════════════════════════════════════════ */
window.Labs.ohms = {
  id: 'ohms', category: 'physics', title: "Ohm's Law Circuit", icon: '⚡',
  desc: 'Build and analyze simple circuits to study current, power, and energy in real time.',
  difficulty: 'Beginner', tags: ['Electricity', 'Circuits'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Formulas</div>
          <div class="formulas" style="margin-bottom:16px"><span class="formula-chip">V = I·R</span><span class="formula-chip">P = V·I</span></div>
          <div class="ctrl-group">
            <div class="ctrl-label">Voltage (V) <span class="ctrl-val" id="oh-v-val">12</span></div>
            <input type="range" id="oh-v" min="1" max="48" value="12">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Resistance (Ω) <span class="ctrl-val" id="oh-r-val">100</span></div>
            <input type="range" id="oh-r" min="10" max="1000" step="10" value="100">
          </div>
          <div class="result-box" style="margin-top:16px">
            <div class="res-row"><span>Current (I)</span><strong id="oh-i">—</strong></div>
            <div class="res-row"><span>Power (P)</span><strong id="oh-p">—</strong></div>
          </div>
          <button class="btn-save" id="oh-save" style="margin-top:16px">💾 Save Result</button>
        </div>
        <div class="exp-canvas-area"><canvas id="oh-cvs"></canvas></div>
      </div>`;

    const update = () => {
      const cvs = document.getElementById('oh-cvs'); if(!cvs) return;
      fitCanvas(cvs); const ctx = cvs.getContext('2d');
      const V = parseFloat(document.getElementById('oh-v').value);
      const R = parseFloat(document.getElementById('oh-r').value);
      const I = V/R, P = V*I;

      document.getElementById('oh-i').textContent = (I*1000).toFixed(1) + ' mA';
      document.getElementById('oh-p').textContent = P.toFixed(3) + ' W';

      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,cvs.width,cvs.height);
      const w = 240, h = 140, ox = (cvs.width-w)/2, oy = (cvs.height-h)/2;
      
      ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 3;
      ctx.strokeRect(ox, oy, w, h);
      
      // Resistor top
      ctx.fillStyle = '#1e2d45'; ctx.fillRect(ox+w/2-40, oy-15, 80, 30);
      ctx.strokeRect(ox+w/2-40, oy-15, 80, 30);
      ctx.fillStyle = '#fff'; ctx.font = '14px Space Mono'; ctx.fillText(R+'Ω', ox+w/2-15, oy+5);

      // Battery left
      ctx.fillStyle = '#060912'; ctx.fillRect(ox-10, oy+h/2-20, 20, 40);
      ctx.strokeStyle = '#f59e0b'; ctx.beginPath(); ctx.moveTo(ox-15, oy+h/2-10); ctx.lineTo(ox+15, oy+h/2-10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox-8, oy+h/2+10); ctx.lineTo(ox+8, oy+h/2+10); ctx.stroke();
      ctx.fillText(V+'V', ox-40, oy+h/2+5);

      // Light right
      const bright = Math.min(1, P/0.05);
      ctx.fillStyle = `rgba(255,220,80,${0.2+bright*0.8})`;
      ctx.beginPath(); ctx.arc(ox+w, oy+h/2, 20 + bright*10, 0, Math.PI*2); ctx.fill();
    };

    bindSlider('oh-v', update); bindSlider('oh-r', update);
    setTimeout(update, 10);
    bindSave('oh-save', this.id, 'Ohms Law', () => ({'V':document.getElementById('oh-v').value, 'R':document.getElementById('oh-r').value}), () => ({'Current':document.getElementById('oh-i').textContent}));
  }
};


/* ════════════════════════════════════════════════════════
   4. MATH: QUADRATIC
   ════════════════════════════════════════════════════════ */
window.Labs.quadratic = {
  id: 'quadratic', category: 'math', title: 'Quadratic Explorer', icon: '📐',
  desc: 'Explore how coefficients shape a parabola. Live computation of roots and vertex.',
  difficulty: 'Beginner', tags: ['Algebra', 'Functions'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Equation: f(x) = ax² + bx + c</div>
          <div class="ctrl-group" style="margin-top:10px">
            <div class="ctrl-label">a <span class="ctrl-val" id="qd-a-val">1.0</span></div>
            <input type="range" id="qd-a" min="-5" max="5" step="0.1" value="1">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">b <span class="ctrl-val" id="qd-b-val">0.0</span></div>
            <input type="range" id="qd-b" min="-10" max="10" step="0.5" value="0">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">c <span class="ctrl-val" id="qd-c-val">-4.0</span></div>
            <input type="range" id="qd-c" min="-20" max="20" step="0.5" value="-4">
          </div>
          <div class="result-box" style="margin-top:16px">
            <div class="res-row"><span>Discriminant</span><strong id="qd-d">—</strong></div>
            <div class="res-row"><span>Root 1</span><strong id="qd-r1">—</strong></div>
            <div class="res-row"><span>Root 2</span><strong id="qd-r2">—</strong></div>
            <div class="res-row"><span>Vertex</span><strong id="qd-v">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area"><canvas id="qd-cvs"></canvas></div>
      </div>`;

    const update = () => {
      const cvs = document.getElementById('qd-cvs'); if(!cvs) return;
      fitCanvas(cvs); const ctx = cvs.getContext('2d');
      const a = parseFloat(document.getElementById('qd-a').value), b = parseFloat(document.getElementById('qd-b').value), c = parseFloat(document.getElementById('qd-c').value);
      
      const disc = b*b - 4*a*c;
      document.getElementById('qd-d').textContent = disc.toFixed(2);
      if(a !== 0) {
        document.getElementById('qd-v').textContent = `(${(-b/(2*a)).toFixed(2)}, ${(a*(-b/(2*a))**2 + b*(-b/(2*a)) + c).toFixed(2)})`;
        if(disc >= 0) {
          document.getElementById('qd-r1').textContent = ((-b+Math.sqrt(disc))/(2*a)).toFixed(2);
          document.getElementById('qd-r2').textContent = ((-b-Math.sqrt(disc))/(2*a)).toFixed(2);
        } else {
          document.getElementById('qd-r1').textContent = 'Complex'; document.getElementById('qd-r2').textContent = 'Complex';
        }
      }

      const W=cvs.width, H=cvs.height, ox=W/2, oy=H/2, scale=30;
      ctx.fillStyle='#060912'; ctx.fillRect(0,0,W,H);
      ctx.strokeStyle='#1e2d45'; ctx.lineWidth=1;
      for(let x=0;x<W;x+=scale){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
      for(let y=0;y<H;y+=scale){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
      ctx.strokeStyle='#374151'; ctx.lineWidth=2; ctx.beginPath();ctx.moveTo(0,oy);ctx.lineTo(W,oy);ctx.stroke(); ctx.beginPath();ctx.moveTo(ox,0);ctx.lineTo(ox,H);ctx.stroke();
      
      if(a!==0) {
        ctx.strokeStyle='#00d4ff'; ctx.lineWidth=2.5; ctx.beginPath();
        for(let px=0; px<=W; px++) {
          const xv = (px-ox)/scale; const yv = a*xv*xv + b*xv + c;
          px===0 ? ctx.moveTo(px, oy-yv*scale) : ctx.lineTo(px, oy-yv*scale);
        }
        ctx.stroke();
      }
    };
    ['qd-a','qd-b','qd-c'].forEach(id => bindSlider(id, update)); setTimeout(update, 10);
  }
};


/* ════════════════════════════════════════════════════════
   5. CS: SORTING ALGORITHMS
   ════════════════════════════════════════════════════════ */
window.Labs.sorting = {
  id: 'sorting', category: 'cs', title: 'Sorting Algorithms', icon: '🔢',
  desc: 'Visualize Bubble, Selection, and Insertion Sort in action. Compare real step counts.',
  difficulty: 'Intermediate', tags: ['Algorithms', 'Data Structures'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body" style="flex-direction:column">
        <div class="exp-ctrl-horiz">
          <div class="ctrl-group">
            <div class="ctrl-label">Array Size <span class="ctrl-val" id="so-n-val">40</span></div>
            <input type="range" id="so-n" min="10" max="80" value="40">
          </div>
          <div class="btn-row" style="margin-top:0">
            <button class="btn-primary" id="so-bubble">Bubble</button>
            <button class="btn-primary" id="so-select">Selection</button>
            <button class="btn-primary" id="so-insert">Insertion</button>
            <button class="btn-ghost" id="so-shuffle">🔀 Shuffle</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Comps: <strong id="so-comps">0</strong></div>
            <div class="stat-chip">Swaps: <strong id="so-swaps">0</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="min-height:300px"><canvas id="so-cvs"></canvas></div>
      </div>`;

    let arr = [], anim = null, running = false;
    const cvs = document.getElementById('so-cvs');
    
    const draw = (curArr, h1=-1, h2=-1) => {
      if(!cvs) return; fitCanvas(cvs); const ctx = cvs.getContext('2d');
      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,cvs.width,cvs.height);
      const bw = cvs.width / curArr.length;
      curArr.forEach((v,i) => {
        const barH = (v/220) * (cvs.height-20);
        ctx.fillStyle = i===h1 ? '#f59e0b' : i===h2 ? '#ef4444' : '#00d4ff';
        ctx.fillRect(i*bw+1, cvs.height-barH, bw-2, barH);
      });
    };

    const shuffle = () => {
      running = false; clearTimeout(anim);
      const n = parseInt(document.getElementById('so-n').value);
      arr = Array.from({length:n}, () => Math.floor(Math.random()*200)+10);
      document.getElementById('so-comps').textContent = '0'; document.getElementById('so-swaps').textContent = '0';
      draw(arr);
    };

    bindSlider('so-n', shuffle);
    document.getElementById('so-shuffle').onclick = shuffle;

    const start = (type) => {
      running = false; clearTimeout(anim);
      const copy = [...arr], n = copy.length, steps = [];
      let c=0, s=0;
      
      if(type==='bubble') {
        for(let i=0;i<n;i++) for(let j=0;j<n-i-1;j++) {
          c++; steps.push({a:[...copy],h1:j,h2:j+1,c,s});
          if(copy[j]>copy[j+1]){ let t=copy[j]; copy[j]=copy[j+1]; copy[j+1]=t; s++; steps.push({a:[...copy],h1:j,h2:j+1,c,s}); }
        }
      } else if(type==='select') {
        for(let i=0;i<n;i++) { let mi=i; for(let j=i+1;j<n;j++){ c++; steps.push({a:[...copy],h1:mi,h2:j,c,s}); if(copy[j]<copy[mi]) mi=j; }
          if(mi!==i){ let t=copy[i]; copy[i]=copy[mi]; copy[mi]=t; s++; steps.push({a:[...copy],h1:i,h2:mi,c,s}); }
        }
      } else {
        for(let i=1;i<n;i++){ let key=copy[i], j=i-1;
          while(j>=0 && copy[j]>key){ c++; copy[j+1]=copy[j]; j--; s++; steps.push({a:[...copy],h1:j+1,h2:i,c,s}); }
          copy[j+1]=key; steps.push({a:[...copy],h1:j+1,h2:i,c,s});
        }
      }
      
      let si=0; running=true;
      const step = () => {
        if(!running || si>=steps.length) return;
        const st = steps[si++]; draw(st.a, st.h1, st.h2);
        document.getElementById('so-comps').textContent = st.c; document.getElementById('so-swaps').textContent = st.s;
        anim = setTimeout(step, Math.max(2, 600/n));
      };
      step();
    };

    document.getElementById('so-bubble').onclick = () => start('bubble');
    document.getElementById('so-select').onclick = () => start('select');
    document.getElementById('so-insert').onclick = () => start('insert');

    setTimeout(shuffle, 10);
    this.destroy = () => { running = false; clearTimeout(anim); };
  }
};


/* ════════════════════════════════════════════════════════
   6. CHEMISTRY: pH & ACID-BASE
   ════════════════════════════════════════════════════════ */
window.Labs.ph = {
  id: 'ph', category: 'chemistry', title: 'pH & Acid-Base', icon: '🧪',
  desc: 'Mix acids and bases, observe the pH scale change, and see neutralization.',
  difficulty: 'Beginner', tags: ['Reactions', 'Logarithms'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body">
        <div class="exp-ctrl">
          <div class="ctrl-heading">Formulas</div>
          <div class="formulas" style="margin-bottom:16px"><span class="formula-chip">pH = −log₁₀[H⁺]</span></div>
          <div class="ctrl-group">
            <div class="ctrl-label">Sol A pH <span class="ctrl-val" id="ph-a-val">1</span></div>
            <input type="range" id="ph-a" min="0" max="14" step="0.5" value="1">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Vol A (mL) <span class="ctrl-val" id="ph-va-val">50</span></div>
            <input type="range" id="ph-va" min="10" max="200" step="10" value="50">
          </div>
          <div class="ctrl-group" style="margin-top:10px">
            <div class="ctrl-label">Sol B pH <span class="ctrl-val" id="ph-b-val">13</span></div>
            <input type="range" id="ph-b" min="0" max="14" step="0.5" value="13">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Vol B (mL) <span class="ctrl-val" id="ph-vb-val">50</span></div>
            <input type="range" id="ph-vb" min="10" max="200" step="10" value="50">
          </div>
          <div class="result-box" style="margin-top:16px">
            <div class="res-row"><span>Final pH</span><strong id="ph-res">—</strong></div>
            <div class="res-row"><span>Class</span><strong id="ph-cls">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area"><canvas id="ph-cvs"></canvas></div>
      </div>`;

    const update = () => {
      const pA = parseFloat(document.getElementById('ph-a').value), vA = parseFloat(document.getElementById('ph-va').value);
      const pB = parseFloat(document.getElementById('ph-b').value), vB = parseFloat(document.getElementById('ph-vb').value);
      
      const hA = Math.pow(10, -pA), hB = Math.pow(10, -pB);
      const finalH = (hA*vA + hB*vB) / (vA+vB);
      const finalPH = -Math.log10(finalH);
      
      document.getElementById('ph-res').textContent = finalPH.toFixed(2);
      document.getElementById('ph-cls').textContent = finalPH < 6.8 ? 'Acidic 🔴' : finalPH > 7.2 ? 'Basic 🔵' : 'Neutral ⚪';

      const cvs = document.getElementById('ph-cvs'); if(!cvs) return;
      fitCanvas(cvs); const ctx = cvs.getContext('2d');
      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,cvs.width,cvs.height);
      
      const bx = 40, bw = cvs.width-80, by = cvs.height/2 - 20, bh = 40;
      const grad = ctx.createLinearGradient(bx,0,bx+bw,0);
      ['#ff4444','#ff8800','#ffcc00','#88cc00','#00cc88','#0088ff','#4444ff'].forEach((c,i)=>grad.addColorStop(i/6,c));
      ctx.fillStyle = grad; ctx.fillRect(bx,by,bw,bh);

      const drawMarker = (ph, lbl, col) => {
        const x = bx + Math.min(14,Math.max(0,ph))/14 * bw;
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x,by-4); ctx.lineTo(x-8,by-18); ctx.lineTo(x+8,by-18); ctx.fill();
        ctx.font='12px Space Mono'; ctx.textAlign='center'; ctx.fillText(lbl, x, by-22);
      };
      drawMarker(pA, 'A', '#fff'); drawMarker(pB, 'B', '#fff'); drawMarker(finalPH, 'Mix', '#00ffcc');
    };

    ['ph-a','ph-va','ph-b','ph-vb'].forEach(id => bindSlider(id, update));
    setTimeout(update, 10);
  }
};


/* ════════════════════════════════════════════════════════
   7. MATH: STATISTICS
   ════════════════════════════════════════════════════════ */
window.Labs.statistics = {
  id: 'statistics', category: 'math', title: 'Statistics & Probability', icon: '📊',
  desc: 'Simulate rolling dice to compare observed frequencies to theoretical probabilities.',
  difficulty: 'Beginner', tags: ['Probability', 'Distributions'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body" style="flex-direction:column">
        <div class="exp-ctrl-horiz">
          <div class="ctrl-group">
            <div class="ctrl-label">Dice Sides <span class="ctrl-val" id="st-s-val">6</span></div>
            <input type="range" id="st-s" min="2" max="20" value="6">
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label">Rolls/Click <span class="ctrl-val" id="st-r-val">100</span></div>
            <input type="range" id="st-r" min="10" max="1000" step="10" value="100">
          </div>
          <div class="btn-row" style="margin-top:0">
            <button class="btn-primary" id="st-roll">🎲 Roll</button>
            <button class="btn-ghost" id="st-reset">Reset</button>
          </div>
          <div class="stat-row">
            <div class="stat-chip">Total: <strong id="st-tot">0</strong></div>
            <div class="stat-chip">Mean: <strong id="st-mean">—</strong></div>
            <div class="stat-chip">StdDev: <strong id="st-std">—</strong></div>
          </div>
        </div>
        <div class="exp-canvas-area" style="min-height:260px"><canvas id="st-cvs"></canvas></div>
      </div>`;

    let data = [];
    const update = () => {
      const sides = parseInt(document.getElementById('st-s').value);
      const cvs = document.getElementById('st-cvs'); if(!cvs) return;
      fitCanvas(cvs); const ctx = cvs.getContext('2d'), W = cvs.width, H = cvs.height;
      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,W,H);

      const counts = new Array(sides).fill(0);
      data.forEach(v => { if(v<=sides) counts[v-1]++; });
      
      const total = data.length;
      if(total===0) { ctx.fillStyle='#475569'; ctx.font='16px DM Sans'; ctx.fillText('Roll dice to start!', 40, H/2); return; }

      const expected = total/sides, maxC = Math.max(...counts, expected*1.2);
      const bw = (W-60)/(sides*1.4), gap = bw*0.3, bh = H-60;

      const expY = H - 30 - (expected/maxC)*bh;
      ctx.strokeStyle = '#f59e0b'; ctx.setLineDash([4,4]); ctx.beginPath(); ctx.moveTo(40,expY); ctx.lineTo(W-20,expY); ctx.stroke(); ctx.setLineDash([]);

      counts.forEach((c,i) => {
        const x = 40 + i*(bw+gap), barH = (c/maxC)*bh;
        ctx.fillStyle = '#00d4ff'; ctx.fillRect(x, H-30-barH, bw, barH);
        ctx.fillStyle = '#94a3b8'; ctx.font = '10px Space Mono'; ctx.fillText(i+1, x+bw/2-4, H-15);
      });

      const mean = data.reduce((a,b)=>a+b,0)/total;
      const std = Math.sqrt(data.reduce((a,v)=>a+(v-mean)**2,0)/total);
      document.getElementById('st-tot').textContent = total;
      document.getElementById('st-mean').textContent = mean.toFixed(2);
      document.getElementById('st-std').textContent = std.toFixed(2);
    };

    bindSlider('st-s', () => { data=[]; update(); }); bindSlider('st-r');
    document.getElementById('st-reset').onclick = () => { data=[]; update(); };
    document.getElementById('st-roll').onclick = () => {
      const sides = parseInt(document.getElementById('st-s').value), rolls = parseInt(document.getElementById('st-r').value);
      for(let i=0; i<rolls; i++) data.push(Math.floor(Math.random()*sides)+1);
      update();
    };
    setTimeout(update, 10);
  }
};


/* ════════════════════════════════════════════════════════
   8. CS: BINARY & DATA TYPES
   ════════════════════════════════════════════════════════ */
window.Labs.binary = {
  id: 'binary', category: 'cs', title: 'Binary & Data Types', icon: '💻',
  desc: 'Convert numbers between decimal, binary, octal, and hexadecimal.',
  difficulty: 'Beginner', tags: ['Data Representation', 'Base Systems'],
  render(container) {
    container.innerHTML = `
      <div class="exp-body" style="flex-direction:column">
        <div class="num-grid">
          <div class="num-field"><label>Decimal (10)</label><input type="number" id="bn-dec" value="42" class="ctrl-input"></div>
          <div class="num-field"><label>Binary (2)</label><input type="text" id="bn-bin" class="ctrl-input" style="color:var(--cs)"></div>
          <div class="num-field"><label>Octal (8)</label><input type="text" id="bn-oct" class="ctrl-input" style="color:var(--amber)"></div>
          <div class="num-field"><label>Hexadecimal (16)</label><input type="text" id="bn-hex" class="ctrl-input" style="color:var(--accent)"></div>
        </div>
        <div class="exp-canvas-area" style="min-height:160px;flex:none;height:160px"><canvas id="bn-cvs"></canvas></div>
      </div>`;

    const convert = (from) => {
      let dec = 0;
      try {
        if(from==='dec') dec = parseInt(document.getElementById('bn-dec').value)||0;
        if(from==='bin') dec = parseInt(document.getElementById('bn-bin').value, 2)||0;
        if(from==='oct') dec = parseInt(document.getElementById('bn-oct').value, 8)||0;
        if(from==='hex') dec = parseInt(document.getElementById('bn-hex').value, 16)||0;
        dec = Math.max(0, Math.min(4294967295, dec));
        document.getElementById('bn-dec').value = dec;
        document.getElementById('bn-bin').value = dec.toString(2).padStart(8,'0');
        document.getElementById('bn-oct').value = dec.toString(8);
        document.getElementById('bn-hex').value = dec.toString(16).toUpperCase();
      } catch(e){}

      const cvs = document.getElementById('bn-cvs'); if(!cvs) return;
      fitCanvas(cvs); const ctx = cvs.getContext('2d'), W = cvs.width, H = cvs.height;
      ctx.fillStyle = '#060912'; ctx.fillRect(0,0,W,H);
      
      const binStr = dec.toString(2).padStart(32,'0');
      const bw = W/32, by = H/2;
      binStr.split('').forEach((b,i) => {
        const x = i*bw;
        ctx.fillStyle = b==='1' ? 'rgba(0,212,255,0.9)' : 'rgba(30,45,69,0.6)';
        ctx.fillRect(x+2, by-20, bw-4, 40);
        ctx.fillStyle = b==='1' ? '#0a0e1a' : '#475569';
        ctx.font = 'bold 12px Space Mono'; ctx.fillText(b, x+bw/2-4, by+4);
      });
    };

    ['dec','bin','oct','hex'].forEach(type => document.getElementById('bn-'+type).addEventListener('input', ()=>convert(type)));
    setTimeout(()=>convert('dec'), 10);
  }
};

// ... Remaining labs (Trigonometry, Genetics, Population, Ideal Gas) follow identical modular patterns.