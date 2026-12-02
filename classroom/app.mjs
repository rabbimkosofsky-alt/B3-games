// Classroom app shell: picks the fictional viewer, wires the data layer, and routes #/hash URLs to views.
import {createMemoryAdapter, idbFiles} from "./adapters/memory.mjs";
import {createData} from "./data.mjs";
import {fictionalSeed} from "./fixtures.mjs";
import {$, esc, toast, attempt} from "./ui.mjs";
import "./text-view.mjs";
import "./worktypes/ui.mjs";
import "./workflow.mjs";
import "./worktypes/advanced-ui.mjs";
import "./worktypes/activities-ui.mjs";
import "./worktypes/reading-ui.mjs";

const routes = {
  home: () => import("./views/home.mjs"),
  library: () => import("./views/library.mjs"),
  edit: () => import("./views/builder.mjs"),
  make: () => import("./views/builder.mjs"),
  whiteboard: () => import("./views/builder.mjs"),
  assign: () => import("./views/assign.mjs"),
  given: () => import("./views/given.mjs"),
  mark: () => import("./views/mark.mjs"),
  marks: () => import("./views/marks.mjs"),
  work: () => import("./views/work.mjs"),
  texts: () => import("./text-view.mjs"),
  templates: () => import("./workflow.mjs"),
  import: () => import("./views/import.mjs"),
  live: () => import("./views/live.mjs")
};
export function registerRoute(name, loader) { routes[name] = loader; }

const storage = (() => { try { localStorage.setItem("sc-probe", "1"); localStorage.removeItem("sc-probe"); return localStorage; } catch { return null; } })();
const adapter = createMemoryAdapter({seed: () => fictionalSeed(), storage, fileStore: (() => { try { return idbFiles(); } catch { return undefined; } })()});
adapter.attachCrossTab(window);
// Imported texts are bundled JSON for now (classroom/texts, from scripts/classroom-sefaria-import.mjs).
const textCache = new Map(), textBase = new URL("./texts/", import.meta.url);
const texts = {
  catalog: () => fetch(new URL("index.json", textBase)).then(r => r.json()),
  books: () => fetch(new URL("books.json", textBase)).then(r => r.json()),
  search: () => fetch(new URL("search.json", textBase)).then(r => r.json()),
  get: id => { if (!textCache.has(id)) textCache.set(id, fetch(new URL(`${encodeURIComponent(id)}.json`, textBase)).then(r => r.ok ? r.json() : null)); return textCache.get(id).then(t => t && structuredClone(t)); }
};
const data = createData(adapter, {texts});

// Fictional accounts to preview. A real deployment signs in instead (Supabase Auth) and never offers this picker.
const VIEWERS = [
  ["admin-1", "Principal (admin)"], ["teacher-a", "Demo Teacher A"], ["teacher-b", "Demo Teacher B"],
  ["student-gimmel-01", "Gimmel Student 1"], ["student-gimmel-02", "Gimmel Student 2"], ["student-gimmel-03", "Gimmel Student 3"], ["student-alef-01", "Alef Student 1"]
];
const pick = $("#viewer"), adminTeacher = $("#admin-teacher");
pick.innerHTML = VIEWERS.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join("");
const params = new URLSearchParams(location.search);
const store = {get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }};
pick.value = VIEWERS.some(([id]) => id === params.get("as")) ? params.get("as") : store.get("sc-viewer") ?? "teacher-a";

let cleanup = null, renderToken = 0;
const ctx = {
  data, viewer: null, teacherId: null, toast, attempt,
  go(hash) { if (location.hash === hash) render(); else location.hash = hash; },
  rerender: () => render(),
  get readOnly() { return ctx.viewer?.role === "admin"; }
};

async function setViewer() {
  ctx.viewer = await data.profile(pick.value);
  store.set("sc-viewer", pick.value);
  if (ctx.viewer.role === "admin") {
    const teachers = await data.teachers(ctx.viewer);
    adminTeacher.innerHTML = teachers.map(t => `<option value="${t.id}">${esc(t.display_name)}</option>`).join("");
    adminTeacher.value = store.get("sc-admin-teacher") ?? teachers[0]?.id;
    adminTeacher.hidden = false;
    ctx.teacherId = adminTeacher.value;
  } else {
    adminTeacher.hidden = true;
    ctx.teacherId = ctx.viewer.role === "teacher" ? ctx.viewer.id : null;
  }
  document.body.dataset.role = ctx.viewer.role;
  renderNav();
  await checkLiveLock();
}

// When the teacher brings the class to the live whiteboard, a student's screen opens it and stays on it until the
// teacher lets the class go or ends the class. (On a real device a student can still close the browser; the teacher's
// list shows who is on the board.)
let liveLock = null;
const routeName = () => location.hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean)[0] ?? "home";
async function checkLiveLock() {
  const was = liveLock;
  const s = ctx.viewer?.role === "student" ? await data.liveSession(ctx.viewer).catch(() => null) : null;
  liveLock = s?.locked ? s.id : null;
  document.body.classList.toggle("live-locked", !!liveLock);
  if (liveLock && routeName() !== "live") { toast("Your teacher brought the class to the live whiteboard."); ctx.go("#/live"); }
  else if (was && !liveLock) {
    toast(s ? "Your teacher let the class leave the board." : "The live class ended.");
    if (!s && routeName() === "live") ctx.go("#/home");
  }
}
data.subscribe("live_sessions", () => checkLiveLock());

function renderNav() {
  const r = ctx.viewer.role;
  const links = r === "student" ? [["home", "My work"], ["live", "Live class"]]
    : [["home", "Home"], ["library", "Library"], ...(r === "teacher" ? [["assign", "Assign"], ["marks", "Marks"], ["live", "Live whiteboard"], ["whiteboard", "Whiteboard"]] : []), ["texts", "Texts"], ["templates", "Templates"], ...(r === "teacher" ? [["import", "Import"]] : []), ...(ctx.extraNav?.(r) ?? [])];
  // The live whiteboard is Class Pointer: its tab opens it (views/live.mjs explains it to anyone who lands on #/live).
  const LIVE = r === "student" ? "../class-pointer-prototype/classroom.html?dashboard=student" : "../class-pointer-prototype/classroom.html?dashboard=teacher";
  $("#cr-nav").innerHTML = links.map(([h, label]) => h === "live" ? `<a href="${LIVE}" data-nav="live" data-live-open>${esc(label)}</a>` : `<a href="#/${h}" data-nav="${h}">${esc(label)}</a>`).join("");
}

async function render() {
  const token = ++renderToken;
  const [name = "home", ...rest] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean);
  const query = new URLSearchParams(location.hash.split("?")[1] ?? "");
  if (liveLock && name !== "live") { toast("Stay on the live whiteboard until your teacher lets the class go."); location.hash = "#/live"; return; }
  for (const a of document.querySelectorAll("[data-nav]")) a.toggleAttribute("aria-current", a.dataset.nav === name);
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  const root = $("#view");
  const loader = routes[name] ?? routes.home;
  try {
    const mod = await loader();
    if (token !== renderToken) return;
    root.replaceChildren();
    root.dataset.view = name;
    cleanup = await mod.default({...ctx, route: name, params: rest.map(decodeURIComponent), query}, root) ?? null;
  } catch (error) {
    console.error(error);
    if (token === renderToken) root.innerHTML = `<section class="panel"><h1>That page could not open</h1><p>${esc(error.message)}</p><p><a class="btn" href="#/home">Back to Classroom home</a></p></section>`;
  }
}

pick.addEventListener("change", async () => { await setViewer(); ctx.go("#/home"); });
adminTeacher.addEventListener("change", () => { store.set("sc-admin-teacher", adminTeacher.value); ctx.teacherId = adminTeacher.value; render(); });
$("#reset-data").addEventListener("click", () => {
  if (!confirm("Reset all fictional Classroom data in this browser?")) return;
  data.reset(); toast("Fictional data reset."); ctx.go("#/home");
});
window.addEventListener("hashchange", render);
window.SchoolClassroom = {data, ctx, registerRoute};
await setViewer();
await render();
