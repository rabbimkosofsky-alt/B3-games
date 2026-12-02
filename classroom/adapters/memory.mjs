// Fictional, in-browser stand-in for the Supabase backend.
// The shape a Firebase adapter will follow: tables of rows, a file store, and change subscriptions.
// Rows persist in localStorage (when given) so the preview survives a reload and other tabs see changes
// (the "live view" works across two tabs of one browser). Files persist in IndexedDB when available.
const clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
const newId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function createMemoryAdapter({seed, storage = null, key = "school-classroom:fictional:v1", fileStore = memoryFiles()} = {}) {
  let tables = load();
  const listeners = new Map(), casts = new Map();
  let bc;
  const channel = () => {
    if (bc !== undefined || typeof BroadcastChannel === "undefined") return bc ?? null;
    bc = new BroadcastChannel(key + ":live");
    bc.unref?.();
    bc.onmessage = e => { for (const cb of [...(casts.get(e.data?.topic) ?? [])]) { try { cb(e.data.msg); } catch {} } };
    return bc;
  };
  function load() {
    if (storage) {
      try { const raw = storage.getItem(key); if (raw) return JSON.parse(raw); } catch {}
    }
    return clone(seed());
  }
  function persist() {
    if (!storage) return;
    try { storage.setItem(key, JSON.stringify(tables)); }
    catch (error) { console.warn("Fictional data could not be saved in this browser", error); }
  }
  function emit(table, event) {
    for (const name of [table, "*"]) for (const cb of listeners.get(name) ?? []) { try { cb({table, ...event}); } catch (e) { console.error(e); } }
  }
  const rows = table => (tables[table] ??= []);
  const matches = (row, match) => Object.entries(match).every(([k, v]) => Array.isArray(v) ? v.includes(row[k]) : (row[k] ?? null) === v);

  return {
    kind: "fictional",
    async select(table, match = {}, {order, desc = false, limit} = {}) {
      let out = rows(table).filter(r => matches(r, match));
      if (order) out = out.slice().sort((a, b) => String(a[order] ?? "").localeCompare(String(b[order] ?? "")) * (desc ? -1 : 1));
      if (limit) out = out.slice(0, limit);
      return clone(out);
    },
    async get(table, id) { return clone(rows(table).find(r => r.id === id) ?? null); },
    async insert(table, row) {
      const r = clone(row); r.id ??= newId();
      if (rows(table).some(x => x.id === r.id)) throw new Error(`${table} ${r.id} already exists`);
      rows(table).push(r); persist(); emit(table, {type: "insert", row: clone(r)});
      return clone(r);
    },
    async update(table, id, patch) {
      const r = rows(table).find(x => x.id === id);
      if (!r) throw new Error(`${table} ${id} not found`);
      Object.assign(r, clone(patch)); persist(); emit(table, {type: "update", row: clone(r)});
      return clone(r);
    },
    async remove(table, id) {
      const list = rows(table), i = list.findIndex(x => x.id === id);
      if (i < 0) return false;
      const [r] = list.splice(i, 1); persist(); emit(table, {type: "delete", row: r});
      return true;
    },
    subscribe(table, cb) {
      if (!listeners.has(table)) listeners.set(table, new Set());
      listeners.get(table).add(cb);
      return () => listeners.get(table)?.delete(cb);
    },
    // Messages that are not saved (live pointers): to this tab and, in a browser, to the other tabs (BroadcastChannel).
    broadcast(topic, msg) {
      for (const cb of [...(casts.get(topic) ?? [])]) { try { cb(msg); } catch {} }
      try { channel()?.postMessage({topic, msg}); } catch {}
    },
    onBroadcast(topic, cb) {
      if (!casts.has(topic)) casts.set(topic, new Set());
      casts.get(topic).add(cb);
      channel();
      return () => casts.get(topic)?.delete(cb);
    },
    async putFile(id, blob) { await fileStore.put(id, blob); },
    async fileBlob(id) { return fileStore.get(id); },
    reset() { tables = clone(seed()); persist(); emit("*", {type: "reset"}); },
    // Another tab changed the fictional data: reload and tell subscribers.
    attachCrossTab(win) {
      win.addEventListener("storage", e => {
        if (e.key !== key) return;
        tables = load();
        for (const t of Object.keys(tables)) emit(t, {type: "sync"});
      });
    }
  };
}

export function memoryFiles() {
  const map = new Map();
  return {async put(id, blob) { map.set(id, blob); }, async get(id) { return map.get(id) ?? null; }};
}

// IndexedDB file store for the browser preview (uploads survive a reload).
export function idbFiles(name = "school-classroom-files") {
  let dbp;
  const db = () => dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction("files", mode), req = fn(t.objectStore("files"));
      t.oncomplete = () => resolve(req.result); t.onerror = () => reject(t.error);
    });
  };
  return {put: (id, blob) => tx("readwrite", s => s.put(blob, id)), get: id => tx("readonly", s => s.get(id)).then(v => v ?? null)};
}
