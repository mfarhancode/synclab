/**
 * SyncLab Service Worker
 * Strategy: Cache-first for app shell, stale-while-revalidate for fonts
 * Background Sync: flushes pending experiment results when back online
 */

const CACHE = 'synclab-v1';
const SYNC_TAG = 'synclab-sync';

// Every file the app needs to run offline
const SHELL = [
  '/synclab/',
  '/synclab/index.html',
  '/synclab/style.css',
  '/synclab/app.js',
  '/synclab/experiments.js',
  '/synclab/manifest.json',
  '/synclab/icon.svg'
];

// ── Install: pre-cache app shell ──────────────────────────────────────────
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())   // activate immediately, don't wait
  );
});

// ── Activate: delete old caches ───────────────────────────────────────────
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())  // take control of all open tabs now
  );
});

// ── Fetch: serve from cache, fall back to network ─────────────────────────
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Let non-GET and chrome-extension requests pass through
  if (e.request.method !== 'GET') return;

  // Google Fonts — cache on first load, serve from cache afterwards
  if (url.hostname.includes('fonts.g')) {
    e.respondWith(
      caches.open(CACHE).then(c =>
        c.match(e.request).then(cached =>
          cached || fetch(e.request).then(r => {
            c.put(e.request, r.clone());
            return r;
          })
        )
      )
    );
    return;
  }

  // App shell — cache-first, update in background
  e.respondWith(
    caches.match(e.request).then(cached => {
      const fresh = fetch(e.request).then(r => {
        if (r && r.status === 200 && r.type !== 'opaque') {
          caches.open(CACHE).then(c => c.put(e.request, r.clone()));
        }
        return r;
      }).catch(() => null);
      return cached || fresh;
    })
  );
});

// ── Background Sync: fires when connectivity returns ──────────────────────
self.addEventListener('sync', e => {
  if (e.tag === SYNC_TAG) {
    e.waitUntil(flushPending());
  }
});

// Read IDB from inside the SW and POST pending results to server
async function flushPending() {
  const db = await openIDB();
  const pending = await getPending(db);

  for (const record of pending) {
    try {
      const res = await fetch(record.syncEndpoint || 'https://api.jsonbin.io/v3/b', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lab: record })
      });
      if (res.ok || res.status === 201) {
        await markSynced(db, record.id);
      }
    } catch {
      // Still offline — leave as pending, will retry on next sync event
    }
  }
}

function openIDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('SyncLabDB', 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('results')) {
        const s = db.createObjectStore('results', { keyPath: 'id', autoIncrement: true });
        s.createIndex('syncStatus', 'syncStatus');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function getPending(db) {
  return new Promise((res, rej) => {
    const tx = db.transaction('results', 'readonly');
    const req = tx.objectStore('results').index('syncStatus').getAll('pending');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function markSynced(db, id) {
  return new Promise((res, rej) => {
    const tx = db.transaction('results', 'readwrite');
    const store = tx.objectStore('results');
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result;
      rec.syncStatus = 'synced';
      rec.syncedAt = new Date().toISOString();
      store.put(rec);
      res();
    };
    req.onerror = () => rej(req.error);
  });
}
