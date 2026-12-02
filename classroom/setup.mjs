// The Classroom's data, set up once for this browser: the Classroom pages (app.mjs) and Class Pointer (its Material
// card, class-pointer-prototype/classroom-material.js) use the same data. Today: fictional, kept in this browser
// (adapters/memory.mjs); later B3's Firebase and My files.
import {createMemoryAdapter, idbFiles} from "./adapters/memory.mjs";
import {createData} from "./data.mjs";
import {fictionalSeed} from "./fixtures.mjs";

const storage = (() => { try { localStorage.setItem("sc-probe", "1"); localStorage.removeItem("sc-probe"); return localStorage; } catch { return null; } })();
export const adapter = createMemoryAdapter({seed: () => fictionalSeed(), storage, fileStore: (() => { try { return idbFiles(); } catch { return undefined; } })()});
// Imported texts are bundled JSON for now (classroom/texts, from scripts/classroom-sefaria-import.mjs).
const textCache = new Map(), textBase = new URL("./texts/", import.meta.url);
export const texts = {
  catalog: () => fetch(new URL("index.json", textBase)).then(r => r.json()),
  books: () => fetch(new URL("books.json", textBase)).then(r => r.json()),
  search: () => fetch(new URL("search.json", textBase)).then(r => r.json()),
  get: id => { if (!textCache.has(id)) textCache.set(id, fetch(new URL(`${encodeURIComponent(id)}.json`, textBase)).then(r => r.ok ? r.json() : null)); return textCache.get(id).then(t => t && structuredClone(t)); }
};
export const data = createData(adapter, {texts});
