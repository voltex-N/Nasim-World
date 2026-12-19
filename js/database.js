/* =========================================================
   database.js — لایه ذخیره‌سازی (IndexedDB + LocalStorage)
   و پشتیبان‌گیری / بازیابی
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW = window.NW || {};

  const DB_NAME = 'nasim-world';
  const DB_VERSION = 1;
  const STORES = ['kv', 'songs', 'playlists', 'memories', 'timeline', 'diary', 'labfiles'];
  /** فروشگاه‌هایی که «محتوا» حساب می‌شوند (نه پیشرفت شخصی نسیم) */
  const CONTENT_STORES = ['memories', 'timeline', 'diary', 'playlists'];

  let dbPromise = null;
  let memoryFallback = null; // اگر IndexedDB در دسترس نبود

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) { useFallback(); resolve(null); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { useFallback(); resolve(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        STORES.forEach(s => {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
        });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { console.warn('IndexedDB error', req.error); useFallback(); resolve(null); };
      req.onblocked = () => console.warn('IndexedDB blocked');
    });
    return dbPromise;
  }
  function useFallback() {
    memoryFallback = {};
    STORES.forEach(s => memoryFallback[s] = new Map());
    setTimeout(() => NW.ui && NW.ui.toast('مرورگر اجازه ذخیره دائمی نمی‌دهد؛ اطلاعات فقط تا بستن صفحه می‌ماند.', 'warn', 7000), 1500);
  }

  async function tx(store, mode, fn) {
    const db = await open();
    if (!db) {
      const map = memoryFallback[store];
      return fn(null, map);
    }
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const os = t.objectStore(store);
      let result;
      const r = fn(os);
      if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('aborted'));
    });
  }

  const db = {
    STORES, CONTENT_STORES, open,
    get(store, id) { return tx(store, 'readonly', (os, map) => map ? map.get(id) : os.get(id)); },
    all(store) { return tx(store, 'readonly', (os, map) => map ? Array.from(map.values()) : os.getAll()).then(r => r || []); },
    put(store, obj) {
      return tx(store, 'readwrite', (os, map) => {
        if (map) { map.set(obj[store === 'kv' ? 'key' : 'id'], obj); return null; }
        return os.put(obj);
      }).catch(err => { handleQuota(err); throw err; });
    },
    del(store, id) { return tx(store, 'readwrite', (os, map) => map ? (map.delete(id), null) : os.delete(id)); },
    clear(store) { return tx(store, 'readwrite', (os, map) => map ? (map.clear(), null) : os.clear()); },
    async count(store) { return (await db.all(store)).length; },
    async kvGet(key, def) { const r = await db.get('kv', key); return r ? r.value : def; },
    kvSet(key, value) { return db.put('kv', { key, value }); }
  };
  function handleQuota(err) {
    if (err && (err.name === 'QuotaExceededError' || /quota/i.test(err.message || ''))) {
      NW.ui && NW.ui.toast('فضای ذخیره‌سازی مرورگر پر شده است. چند فایل حجیم را حذف کنید.', 'error', 7000);
    }
  }

  /* ---------- LocalStorage سبک ---------- */
  const local = {
    get(key, def) {
      try { const v = localStorage.getItem('nw_' + key); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set(key, val) { try { localStorage.setItem('nw_' + key, JSON.stringify(val)); } catch (e) { console.warn(e); } },
    remove(key) { try { localStorage.removeItem('nw_' + key); } catch (e) { /* */ } },
    keys() { try { return Object.keys(localStorage).filter(k => k.startsWith('nw_')).map(k => k.slice(3)); } catch (e) { return []; } }
  };
  /** کلیدهای پیشرفت شخصی (در بسته محتوا منتقل نمی‌شوند) */
  const PROGRESS_KEYS = ['achievements', 'games', 'visited', 'letters_found', 'final_seen', 'gift_opened', 'music_state', 'admin_hash', 'pack_version', 'last_message'];

  NW.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- تبدیل Blob ↔ DataURL ---------- */
  function blobToDataURL(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  }
  function dataURLToBlob(url) {
    const [head, data] = url.split(',');
    const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  async function serialize(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = (v instanceof Blob) ? { __blob: await blobToDataURL(v) } : v;
    return out;
  }
  function deserialize(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = (v && typeof v === 'object' && v.__blob) ? dataURLToBlob(v.__blob) : v;
    return out;
  }

  /* ---------- پشتیبان‌گیری ---------- */
  const backup = {
    /**
     * @param {object} o  { includeMusic, contentOnly }
     *   contentOnly = بسته محتوا برای انتشار روی سایت (بدون پیشرفت و رمز ادمین و فایل‌های آزمایشگاه)
     */
    async exportAll(o = {}, onProgress) {
      const stores = o.contentOnly ? [...CONTENT_STORES] : STORES.filter(s => s !== 'songs');
      if (o.includeMusic) stores.push('songs');
      const data = { app: 'NASIM WORLD', format: 1, type: o.contentOnly ? 'content-pack' : 'full-backup', createdAt: new Date().toISOString(), packVersion: Date.now(), stores: {}, local: {} };
      let i = 0;
      for (const s of stores) {
        const rows = await db.all(s);
        data.stores[s] = [];
        for (const r of rows) data.stores[s].push(await serialize(r));
        onProgress && onProgress(++i / stores.length);
      }
      if (o.contentOnly) {
        // فقط محتوای kv قابل انتشار
        const kvs = await db.all('kv');
        data.stores.kv = kvs.filter(r => ['letters', 'messages', 'settings', 'quiz', 'final_letter'].includes(r.key));
      } else {
        local.keys().forEach(k => { data.local[k] = local.get(k); });
      }
      return data;
    },
    download(data, filename) {
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return blob.size;
    },
    /**
     * @param data  شیء پشتیبان
     * @param mode  'merge' (افزودن/به‌روزرسانی) یا 'replace' (جایگزینی کامل)
     */
    async importAll(data, mode = 'merge') {
      if (!data || data.app !== 'NASIM WORLD' || !data.stores) throw new Error('این فایل، پشتیبان NASIM WORLD نیست.');
      for (const [s, rows] of Object.entries(data.stores)) {
        if (!STORES.includes(s) || !Array.isArray(rows)) continue;
        if (mode === 'replace') await db.clear(s);
        for (const r of rows) await db.put(s, deserialize(r));
      }
      if (data.local && data.type !== 'content-pack') {
        Object.entries(data.local).forEach(([k, v]) => local.set(k, v));
      }
      return true;
    },
    /**
     * بسته محتوای منتشرشده روی سایت: assets/data/content.json
     * اگر نسخه جدیدی باشد، خودکار روی دستگاه بازدیدکننده ادغام می‌شود.
     */
    async syncContentPack() {
      try {
        const res = await fetch('assets/data/content.json', { cache: 'no-cache' });
        if (!res.ok) return false;
        const data = await res.json();
        if (!data || !data.packVersion) return false;
        if (local.get('pack_version') === data.packVersion) return false;
        // مواردی که از بسته قبلی آمده‌اند ولی در بسته جدید نیستند حذف می‌شوند؛
        // چیزهایی که خود بازدیدکننده ساخته دست‌نخورده می‌مانند.
        for (const [s, rows] of Object.entries(data.stores)) {
          if (!CONTENT_STORES.includes(s) || !Array.isArray(rows)) continue;
          const ids = new Set(rows.map(r => r.id));
          for (const old of await db.all(s)) if (old._pack && !ids.has(old.id)) await db.del(s, old.id);
          rows.forEach(r => { r._pack = true; });
        }
        await backup.importAll(data, 'merge');
        local.set('pack_version', data.packVersion);
        return true;
      } catch (e) { return false; }
    }
  };

  NW.db = db;
  NW.local = local;
  NW.backup = backup;
  NW.PROGRESS_KEYS = PROGRESS_KEYS;
  NW.blobToDataURL = blobToDataURL;
  NW.dataURLToBlob = dataURLToBlob;
})();
