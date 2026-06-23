/**
 * SyncLab — app.js
 * Contains: IndexedDB wrapper (DB), Sync engine (Sync), App controller (App)
 * Loaded before experiments.js, so DB + App are available to experiments.
 */

/* ════════════════════════════════════════════════════════
   DATABASE  (IndexedDB wrapper)
   ════════════════════════════════════════════════════════ */
const DB = (() => {
  let _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      const req = indexedDB.open('SyncLabDB', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('results')) {
          const s = db.createObjectStore('results', { keyPath: 'id', autoIncrement: true });
          s.createIndex('experimentId', 'experimentId');
          s.createIndex('syncStatus',   'syncStatus');
          s.createIndex('savedAt',      'savedAt');
        }
      };
      req.onsuccess = () => { _db = req.result; res(_db); };
      req.onerror   = () => rej(req.error);
    });
  }

  /** Save an experiment result locally. Returns the new record id. */
  async function saveResult(experimentId, title, inputs, outputs, notes = '') {
    const db = await open();
    return new Promise((res, rej) => {
      const tx    = db.transaction('results', 'readwrite');
      const store = tx.objectStore('results');
      const record = {
        experimentId,
        title,
        inputs,
        outputs,
        notes,
        savedAt:    new Date().toISOString(),
        syncStatus: 'pending'
      };
      const req = store.add(record);
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  }

  /** Get all results, newest first. Optionally filter by experimentId. */
  async function getResults(experimentId = null) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx    = db.transaction('results', 'readonly');
      const store = tx.objectStore('results');
      const req   = experimentId
        ? store.index('experimentId').getAll(experimentId)
        : store.getAll();
      req.onsuccess = () => res([...req.result].reverse());
      req.onerror   = () => rej(req.error);
    });
  }

  /** Delete a result by id. */
  async function deleteResult(id) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx  = db.transaction('results', 'readwrite');
      const req = tx.objectStore('results').delete(id);
      req.onsuccess = () => res();
      req.onerror   = () => rej(req.error);
    });
  }

  /** Get all pending records. */
  async function getPending() {
    const db = await open();
    return new Promise((res, rej) => {
      const tx  = db.transaction('results', 'readonly');
      const req = tx.objectStore('results').index('syncStatus').getAll('pending');
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  }

  /** Mark a record as synced. */
  async function markSynced(id) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx    = db.transaction('results', 'readwrite');
      const store = tx.objectStore('results');
      const req   = store.get(id);
      req.onsuccess = () => {
        const r = req.result;
        r.syncStatus = 'synced';
        r.syncedAt   = new Date().toISOString();
        store.put(r);
        res();
      };
      req.onerror = () => rej(req.error);
    });
  }

  /** Count pending vs synced records. */
  async function stats() {
    const all = await getResults();
    return {
      total:   all.length,
      pending: all.filter(r => r.syncStatus === 'pending').length,
      synced:  all.filter(r => r.syncStatus === 'synced').length
    };
  }

  return { saveResult, getResults, deleteResult, getPending, markSynced, stats };
})();

window.DB = DB;


/* ════════════════════════════════════════════════════════
   SYNC ENGINE
   ════════════════════════════════════════════════════════ */
const Sync = (() => {
  // Replace this URL with your real backend (Supabase, Firebase, etc.)
  // For demo: we do a mock POST that always "succeeds" after a short delay.
  const ENDPOINT = null; // set to real URL like 'https://yourapp.supabase.co/rest/v1/results'
  const SYNC_TAG = 'synclab-sync';

  let _poll = null;

  function _setDot(state) {
    const dot   = document.getElementById('sync-dot');
    const label = document.getElementById('sync-label');
    if (!dot || !label) return;
    dot.className  = 'sync-dot ' + state;
    label.textContent = {
      idle:    'Synced',
      syncing: 'Syncing…',
      offline: 'Offline',
      error:   'Sync error',
      pending: 'Pending'
    }[state] || 'Synced';
  }

  async function _updateBadge() {
    const s     = await DB.stats();
    const badge = document.getElementById('pending-count');
    if (!badge) return;
    if (s.pending > 0) {
      badge.textContent = s.pending;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
    _setDot(navigator.onLine ? (s.pending > 0 ? 'pending' : 'idle') : 'offline');
  }

  /** Try to POST one record to the server. Returns true if successful. */
  async function _postRecord(record) {
    if (!navigator.onLine) return false;

    if (!ENDPOINT) {
      // DEMO MODE: simulate a successful server round-trip after 400ms
      await new Promise(r => setTimeout(r, 400));
      return true;
    }

    try {
      const res = await fetch(ENDPOINT, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(record)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Flush all pending records. Call when online. */
  async function now() {
    const pending = await DB.getPending();
    if (pending.length === 0) { _updateBadge(); return; }

    _setDot('syncing');
    let ok = 0;

    for (const rec of pending) {
      const success = await _postRecord(rec);
      if (success) { await DB.markSynced(rec.id); ok++; }
    }

    _setDot(ok === pending.length ? 'idle' : 'error');
    _updateBadge();
  }

  /** Register Background Sync with the service worker. */
  async function _requestBgSync() {
    if (!('serviceWorker' in navigator) || !('SyncManager' in window)) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.sync.register(SYNC_TAG);
    } catch { /* not supported */ }
  }

  function init() {
    window.addEventListener('online', () => {
      _setDot('idle');
      now();
    });
    window.addEventListener('offline', () => _setDot('offline'));

    _updateBadge();
    if (navigator.onLine) now();
    // Poll every 30 s when online
    _poll = setInterval(() => { if (navigator.onLine) now(); }, 30_000);
  }

  async function triggerManual() {
    await now();
    App.toast(navigator.onLine ? '☁ Sync complete' : '📶 Offline — will sync when connected');
  }

  return { init, now, triggerManual, updateBadge: _updateBadge, requestBgSync: _requestBgSync };
})();

window.Sync = Sync;


/* ════════════════════════════════════════════════════════
   EXPERIMENT CATALOGUE  (populated by experiments.js)
   ════════════════════════════════════════════════════════ */
window.Labs = {};

const CATEGORIES = [
  { id:'physics',   label:'Physics',         icon:'⚡', color:'#60a5fa' },
  { id:'chemistry', label:'Chemistry',        icon:'🧪', color:'#fb923c' },
  { id:'biology',   label:'Biology',          icon:'🧬', color:'#4ade80' },
  { id:'math',      label:'Mathematics',      icon:'📐', color:'#a78bfa' },
  { id:'cs',        label:'Computer Science', icon:'💻', color:'#34d399' }
];


/* ════════════════════════════════════════════════════════
   APP CONTROLLER
   ════════════════════════════════════════════════════════ */
const App = (() => {
  let _active    = null;   // currently loaded experiment module
  let _activeCat = null;   // currently selected category in sidebar
  let _deferredInstall = null;

  // ── Service Worker registration ──────────────────────
  function _registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').then(reg => {
      console.log('[SW] registered:', reg.scope);
    }).catch(e => console.warn('[SW] failed:', e));
  }

  // ── Offline banner ────────────────────────────────────
  function _updateOfflineBanner() {
    const bar = document.getElementById('offline-bar');
    if (bar) bar.classList.toggle('hidden', navigator.onLine);
  }

  // ── Install prompt ────────────────────────────────────
  function install() {
    if (_deferredInstall) {
      _deferredInstall.prompt();
      _deferredInstall.userChoice.then(() => { _deferredInstall = null; });
    }
  }

  // ── Sidebar ───────────────────────────────────────────
  function openSidebar()  { document.getElementById('sidebar').classList.add('open'); document.getElementById('sidebar-overlay').classList.add('visible'); }
  function closeSidebar() { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebar-overlay').classList.remove('visible'); }

  function _buildSidebar() {
    const labs = Object.values(window.Labs);
    const nav  = document.getElementById('sidebar-nav');
    if (!nav) return;

    nav.innerHTML = CATEGORIES.map(cat => {
      const exps = labs.filter(l => l.category === cat.id);
      if (!exps.length) return '';
      return `
        <div class="sidebar-section">
          <button class="sidebar-cat-btn" data-cat="${cat.id}"
                  onclick="App.selectCat('${cat.id}')">
            <span class="cat-dot" style="background:${cat.color}"></span>
            ${cat.label}
          </button>
          <div class="sidebar-exp-list" id="sidebar-cat-${cat.id}" style="display:none">
            ${exps.map(e => `
              <button class="sidebar-exp-btn" data-exp="${e.id}"
                      onclick="App.navigate('exp',{id:'${e.id}'})">
                <span>${e.icon}</span> ${e.title}
              </button>`).join('')}
          </div>
        </div>`;
    }).join('');
  }

  function selectCat(catId) {
    // Toggle: clicking same category collapses it
    const listEl = document.getElementById('sidebar-cat-' + catId);
    const all    = document.querySelectorAll('.sidebar-exp-list');
    const allBtn = document.querySelectorAll('.sidebar-cat-btn');

    all.forEach(el => { if (el !== listEl) el.style.display = 'none'; });
    allBtn.forEach(b => b.classList.remove('active'));

    if (_activeCat === catId) {
      _activeCat = null;
    } else {
      _activeCat = catId;
      if (listEl) listEl.style.display = 'block';
      document.querySelector(`.sidebar-cat-btn[data-cat="${catId}"]`)?.classList.add('active');
    }
  }

  function _highlightSidebar(expId) {
    document.querySelectorAll('.sidebar-exp-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.sidebar-exp-btn[data-exp="${expId}"]`)?.classList.add('active');
  }

  // ── Navigate ──────────────────────────────────────────
  function navigate(page, params = {}) {
    // Tear down running experiment
    if (_active?.destroy) _active.destroy();
    _active = null;

    // Close sidebar on mobile
    if (window.innerWidth <= 640) closeSidebar();

    const content = document.getElementById('content');
    if (!content) return;

    if      (page === 'home')    renderHome(content);
    else if (page === 'exp')     renderExp(content, params.id);
    else if (page === 'history') renderHistory(content, params.experimentId);
    else if (page === 'about')   renderAbout(content);

    document.getElementById('main')?.scrollTo(0, 0);
  }

  // ── Toast ─────────────────────────────────────────────
  function toast(msg, ms = 3000) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms);
  }

  // ── HOME ──────────────────────────────────────────────
  function renderHome(container) {
    const labs = Object.values(window.Labs);
    container.innerHTML = `
      <div class="home-hero">
        <div style="font-size:52px;margin-bottom:10px">⚗</div>
        <div class="hero-title">SyncLab</div>
        <p class="hero-sub">An offline-first virtual STEM laboratory. Run experiments, save results, and sync when you're back online.</p>
        <div class="hero-pills">
          <span class="pill pill-cyan">✓ Works offline</span>
          <span class="pill pill-green">✓ Results saved locally</span>
          <span class="pill pill-purple">✓ Auto-sync when online</span>
        </div>
      </div>

      <div class="home-cats">
        ${CATEGORIES.map(cat => {
          const count = labs.filter(l => l.category === cat.id).length;
          return `<div class="home-cat-card" style="--c:${cat.color}"
                       onclick="App.selectCat('${cat.id}')">
            <div class="home-cat-icon">${cat.icon}</div>
            <div class="home-cat-name">${cat.label}</div>
            <div class="home-cat-count">${count} experiment${count!==1?'s':''}</div>
          </div>`;
        }).join('')}
      </div>

      ${CATEGORIES.map(cat => {
        const exps = labs.filter(l => l.category === cat.id);
        if (!exps.length) return '';
        const catInfo = CATEGORIES.find(c => c.id === cat.id);
        return `
          <div class="home-exp-section">
            <div class="section-label" style="color:${catInfo.color}">${catInfo.icon} ${catInfo.label}</div>
            <div class="exp-cards-grid">
              ${exps.map(e => `
                <div class="exp-card" onclick="App.navigate('exp',{id:'${e.id}'})">
                  <span class="exp-card-icon">${e.icon}</span>
                  <div class="exp-card-body">
                    <div class="exp-card-title">${e.title}</div>
                    <div class="exp-card-desc">${e.desc}</div>
                    <div class="exp-card-tags">
                      <span class="tag-diff">${e.difficulty||'Beginner'}</span>
                      ${(e.tags||[]).slice(0,3).map(t=>`<span class="tag">${t}</span>`).join('')}
                    </div>
                  </div>
                  <span class="exp-card-arrow">→</span>
                </div>`).join('')}
            </div>
          </div>`;
      }).join('')}`;
  }

  // ── EXPERIMENT ────────────────────────────────────────
  function renderExp(container, id) {
    const lab = window.Labs[id];
    if (!lab) { navigate('home'); return; }

    const cat = CATEGORIES.find(c => c.id === lab.category) || {};
    _highlightSidebar(id);

    container.innerHTML = `
      <div class="exp-page">
        <div class="breadcrumb">
          <button onclick="App.navigate('home')">← Home</button>
          <span class="sep">/</span>
          <span style="color:${cat.color||'#fff'}">${cat.icon||''} ${cat.label||''}</span>
          <span class="sep">/</span>
          <span>${lab.title}</span>
        </div>
        <div class="exp-header">
          <span class="exp-big-icon">${lab.icon}</span>
          <div class="exp-meta">
            <div class="exp-title">${lab.title}</div>
            <div class="exp-desc-text">${lab.desc}</div>
          </div>
          <div class="exp-header-btns">
            <button class="btn-sm" onclick="App.navigate('history',{experimentId:'${id}'})">📋 History</button>
          </div>
        </div>
        <div id="exp-mount"></div>
      </div>`;

    if (lab.render) {
      lab.render(document.getElementById('exp-mount'));
      _active = lab;
    }
  }

  // ── HISTORY ───────────────────────────────────────────
  async function renderHistory(container, expId = null) {
    container.innerHTML = `
      <div class="page-title">📋 Saved Results</div>
      <div id="hist-list"><p style="color:var(--muted)">Loading…</p></div>`;

    const results = await DB.getResults(expId || null);
    const list    = document.getElementById('hist-list');
    if (!list) return;

    if (!results.length) {
      list.innerHTML = `<div class="empty-state"><div class="big">📂</div>
        <p>No results saved yet. Run an experiment and tap <strong>Save Result</strong>.</p></div>`;
      return;
    }

    list.innerHTML = results.map(r => `
      <div class="hist-card" id="hc-${r.id}">
        <div class="hist-head">
          <div class="hist-head-left">
            <strong>${r.title}</strong>
            <span class="sync-tag ${r.syncStatus}">${r.syncStatus==='synced'?'☁ Synced':'⏳ Pending'}</span>
          </div>
          <div class="hist-meta">
            ${_fmtDate(r.savedAt)}
            <button style="background:none;border:none;color:var(--muted);font-size:14px;cursor:pointer"
                    onclick="App.delResult(${r.id})">🗑</button>
          </div>
        </div>
        <div class="hist-body">
          <div class="hist-col">
            <div class="hist-col-label">Inputs</div>
            ${Object.entries(r.inputs).map(([k,v])=>`<span class="kv">${k}: <strong>${v}</strong></span>`).join('')}
          </div>
          <div class="hist-col">
            <div class="hist-col-label">Results</div>
            ${Object.entries(r.outputs).map(([k,v])=>`<span class="kv">${k}: <strong>${v}</strong></span>`).join('')}
          </div>
          ${r.notes?`<div class="hist-col"><div class="hist-col-label">Notes</div><span class="kv">${r.notes}</span></div>`:''}
        </div>
      </div>`).join('');
  }

  async function delResult(id) {
    await DB.deleteResult(id);
    document.getElementById('hc-'+id)?.remove();
    await Sync.updateBadge();
    toast('Deleted.');
  }

  // ── ABOUT ─────────────────────────────────────────────
  function renderAbout(container) {
    container.innerHTML = `
      <div class="page-title">ℹ About SyncLab</div>
      <div class="about-card">
        <p><strong>SyncLab</strong> is an offline-first Progressive Web Application (PWA) designed as a virtual laboratory
        for STEM education in schools with limited internet access and laboratory infrastructure.</p>

        <h3>How it works offline</h3>
        <ol>
          <li><strong>First visit (needs internet, just once)</strong> — the browser downloads and caches every file via the Service Worker.</li>
          <li><strong>All later visits</strong> — the Service Worker serves everything from cache. No internet needed.</li>
          <li><strong>Running experiments</strong> — pure JavaScript + Canvas. Zero server calls at runtime.</li>
          <li><strong>Saving results</strong> — stored in <em>IndexedDB</em>, a local database in the browser.</li>
          <li><strong>Syncing</strong> — when internet returns, the background sync flush posts pending results to the server automatically.</li>
        </ol>

        <h3>Technology stack</h3>
        <div class="tech-chips">
          <span class="tech-chip">Service Worker</span>
          <span class="tech-chip">Cache API</span>
          <span class="tech-chip">IndexedDB</span>
          <span class="tech-chip">Background Sync API</span>
          <span class="tech-chip">Web App Manifest</span>
          <span class="tech-chip">HTML5 Canvas</span>
          <span class="tech-chip">requestAnimationFrame</span>
        </div>

        <h3>Hosting</h3>
        <p>Hosted for free on <strong>Netlify / Cloudflare Pages</strong> with HTTPS (required for Service Workers and PWA install prompt).</p>
        <p style="margin-top:8px">SyncLab v1.0 — Built for the World Innovation for Sustainability Essay Competition 2026</p>
      </div>`;
  }

  function _fmtDate(iso) {
    try { return new Date(iso).toLocaleString([], { dateStyle:'medium', timeStyle:'short' }); }
    catch { return iso; }
  }

  // ── Init ──────────────────────────────────────────────
  function init() {
    _registerSW();

    // Offline/online UI
    _updateOfflineBanner();
    window.addEventListener('online',  _updateOfflineBanner);
    window.addEventListener('offline', _updateOfflineBanner);

    // PWA install prompt
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      _deferredInstall = e;
      document.getElementById('install-btn')?.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      _deferredInstall = null;
      document.getElementById('install-btn')?.classList.add('hidden');
      toast('SyncLab installed! ✓ Now works fully offline.');
    });

    // Hamburger
    document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
      document.getElementById('sidebar').classList.contains('open') ? closeSidebar() : openSidebar();
    });

    // Build sidebar (Labs populated by experiments.js, which runs next)
    // Use setTimeout so experiments.js has already run
    setTimeout(() => {
      _buildSidebar();
      navigate('home');
      Sync.init();
    }, 0);
  }

  return { init, navigate, selectCat, closeSidebar, install, toast, delResult, renderHistory };
})();

window.App = App;

// Kick off after DOM is ready
document.addEventListener('DOMContentLoaded', App.init);
