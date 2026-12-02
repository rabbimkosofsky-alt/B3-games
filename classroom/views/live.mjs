// Live class whiteboard. The teacher teaches on one board that every student in the class sees live: blank, a text
// from the library, or the material of an assignment. Modeled on Simcha Cohen's Class Pointer (pointer and drawing
// permissions: Nobody / Selected students / Everyone; the teacher's rules are checked where changes arrive).
// Added here: a Text permission (choosing words in the text), "choose a student to select words", translations the
// teacher fills in on the board, and sending them into an assignment.
import {esc, $, $$, attempt, toast, dialog, debounce} from "../ui.mjs";
import {renderContent} from "../content.mjs";
import {attachMarkup} from "../markup.mjs";
import {sourceChoices, windowControls} from "./builder.mjs";
import {paint} from "../worktypes/ui.mjs";
import {LIVE_TOOLS, POLICIES, allowed, colorFor, cleanPermissions} from "../live.mjs";
import {textOptions} from "../texts.mjs";
import "../text-view.mjs";

const SEEN_MS = 60000, BEAT_MS = 20000, POINT_MS = 50;
const sourceKey = src => JSON.stringify({...(src ?? {}), fills: undefined});

export default async function live(ctx, root) {
  if (ctx.viewer.role === "student") return studentLive(ctx, root);
  if (ctx.viewer.role === "teacher") return teacherLive(ctx, root);
  root.innerHTML = `<h1>Live whiteboard</h1><p class="empty">Live classes are run by teachers. The principal view does not join them.</p>`;
}

// ---------- the board (shared by teacher and student) ----------
function makeBoard(ctx, root, {teacher}) {
  const {data, viewer} = ctx;
  const b = {session: null, rows: [], roster: [], markup: null, content: null, shownSource: null, dots: new Map(), offPoint: null, lastSend: 0};
  const state = {get editable() { return teacher; }, ctx: {...ctx, route: "live"}, root,
    get assignment() { return {title: "", source: b.session?.board?.source}; },
    // The teacher types a translation on the board (blank lines).
    update(patch) { if (teacher && patch.source) { b.session.board.source = patch.source; pushSource(); } },
    // "Change the lines" on the text table: redraw at once, keeping the scroll position.
    redraw() { const top = win()?.scrollTop; return render().then(() => { if (win() && top != null) win().scrollTop = top; }); }};
  const pushSource = debounce(() => b.session && data.updateLive(viewer, b.session.id, {board: {source: b.session.board.source}}).catch(e => toast(e.message, "error")), 400);
  const pushMarks = debounce(list => b.session && data.updateLive(viewer, b.session.id, {board: {marks: list}}).catch(e => toast(e.message, "error")), 250);
  const pushMine = debounce(list => b.session && data.saveLiveMine(viewer, b.session.id, {marks: list}).catch(e => toast(e.message, "error")), 250);

  const sheet = () => $("#sheet", root), win = () => $("#sheet-window", root), textPage = () => b.content?.page ?? null;
  const colorOf = id => id === b.session?.teacher_id ? "#dc2626" : colorFor(id, b.roster);
  const others = () => b.rows.filter(r => teacher || r.student_id !== viewer.id);
  const mine = () => b.rows.find(r => r.student_id === viewer.id);

  async function render() {
    const s = b.session, src = s?.board?.source ?? {kind: "blank"};
    b.markup?.destroy(); b.markup = null; b.content?.destroy?.(); b.content = null;
    b.shownSource = sourceKey(src);
    const sh = sheet(); if (!sh) return;
    b.content = await renderContent(sh, src, data, {state});
    sh.querySelector(".pointer-layer")?.remove();
    sh.insertAdjacentHTML("beforeend", `<div class="pointer-layer" aria-hidden="true"></div>`);
    attachMarks();
    paintWords();
    if (b.content?.setFills) b.content.setFills(src.fills ?? {});
  }
  // Marks: the teacher's are on the board; each student's are on his row. Who may draw is checked again on save.
  function attachMarks() {
    b.markup?.destroy(); b.markup = null;
    const s = b.session; if (!s || !sheet()) return;
    if (teacher) {
      b.markup = attachMarkup(sheet(), {items: s.board.marks ?? [], editable: true, viewport: win(), underlays: b.rows.map(r => r.marks ?? []),
        label: "Drawing on the live board (everyone sees it)", onChange: list => { s.board.marks = list; pushMarks(list); }});
    } else {
      const canDraw = allowed(s, viewer.id, "draw");
      b.drawing = canDraw;
      b.markup = attachMarkup(sheet(), {items: canDraw ? mine()?.marks ?? [] : [], editable: canDraw, viewport: win(), spotlight: false,
        underlays: [s.board.marks ?? [], ...others().map(r => r.marks ?? []), ...(canDraw ? [] : [mine()?.marks ?? []])],
        label: "Drawing on the live board", onChange: list => pushMine(list)});
    }
  }
  function refreshUnderlays() {
    const s = b.session; if (!b.markup || !s) return;
    if (teacher) b.markup.setUnderlays(b.rows.map(r => r.marks ?? []));
    else b.markup.setUnderlays([s.board.marks ?? [], ...others().map(r => r.marks ?? []), ...(b.drawing ? [] : [mine()?.marks ?? []])]);
  }
  // Selected words: one color per student (the legend names them).
  function paintWords() {
    const page = textPage(); if (!page) return;
    const rows = b.rows.filter(r => (r.words ?? []).length);
    page.classList.toggle("live-tap", !teacher && allowed(b.session, viewer.id, "text"));
    paint(page, {style: "highlight", cats: rows.map(r => ({id: r.student_id, color: colorOf(r.student_id)})),
      spans: rows.flatMap(r => r.words.map(w => ({cat: r.student_id, words: [w]})))});
  }
  // Pointers: sent as messages, shown only from the teacher or a student allowed to point.
  function showPoint(m) {
    const s = b.session; if (!s || m.from === viewer.id) return;
    if (m.from !== s.teacher_id && !allowed(s, m.from, "pointer")) return;
    const layer = sheet()?.querySelector(".pointer-layer"); if (!layer) return;
    let dot = b.dots.get(m.from);
    if (m.gone) { dot?.el.remove(); b.dots.delete(m.from); return; }
    if (!dot) {
      const el = document.createElement("div");
      el.className = "live-pointer"; el.style.setProperty("--c", colorOf(m.from));
      el.innerHTML = `<span class="dot"></span><span class="who">${esc(m.from === s.teacher_id ? "Teacher" : m.name ?? "")}</span>`;
      layer.append(el); dot = {el}; b.dots.set(m.from, dot);
    }
    dot.el.style.left = `${m.x * 100}%`; dot.el.style.top = `${m.y * 100}%`; dot.at = Date.now();
  }
  const sweep = setInterval(() => { for (const [k, d] of b.dots) if (Date.now() - d.at > 6000) { d.el.remove(); b.dots.delete(k); } }, 2000);
  function canPoint() { return teacher || allowed(b.session, viewer.id, "pointer"); }
  function onMove(e) {
    const sh = sheet(); if (!sh || !b.session || !canPoint()) return;
    if (Date.now() - b.lastSend < POINT_MS) return;
    b.lastSend = Date.now();
    const r = sh.getBoundingClientRect();
    data.livePoint(viewer, b.session.id, {x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height});
  }
  function onLeave() { if (b.session && canPoint()) data.livePoint(viewer, b.session.id, null); }
  // A student allowed to choose words taps them in the text.
  function onTap(e) {
    if (teacher) return;
    const w = e.target.closest?.(".w"); if (!w || !textPage()?.contains(w)) return;
    const s = b.session; if (!allowed(s, viewer.id, "text")) return;
    e.preventDefault();
    const words = new Set(mine()?.words ?? []);
    words.has(w.dataset.w) ? words.delete(w.dataset.w) : words.add(w.dataset.w);
    const row = mine(); if (row) row.words = [...words]; else b.rows.push({student_id: viewer.id, words: [...words], marks: []});
    paintWords();
    attempt(() => data.saveLiveMine(viewer, s.id, {words: [...words]}));
  }
  function bindInput() {
    const w = win(); if (!w || w.dataset.bound) return;
    w.dataset.bound = "1";
    w.addEventListener("pointermove", onMove);
    w.addEventListener("pointerleave", onLeave);
    w.addEventListener("click", onTap);
  }
  async function setSession(s) {
    const before = b.session;
    b.session = s;
    if (!s) return;
    if (b.offPoint == null) b.offPoint = data.onLivePoint(s.id, showPoint);
    bindInput();
    if (!before || before.id !== s.id || sourceKey(s.board?.source) !== b.shownSource) return render();
    // Same material: update the teacher's marks, the filled-in lines, and (for a student) the drawing permission.
    if (!teacher) {
      if (allowed(s, viewer.id, "draw") !== b.drawing) attachMarks(); else refreshUnderlays();
      b.content?.setFills?.(s.board?.source?.fills ?? {});
      paintWords();
    }
  }
  async function setRows(rows) { b.rows = rows; refreshUnderlays(); paintWords(); }
  return {b, render, setSession, setRows, state, destroy() { clearInterval(sweep); b.offPoint?.(); onLeave(); b.markup?.destroy(); b.content?.destroy?.(); pushMarks.flushPending(); pushSource.flushPending(); pushMine.flushPending(); }};
}

const boardHtml = side => `<div class="live">
    <div class="live-main"><div class="row between wrap material-head"><span id="live-status" class="row wrap"></span><span id="fit-slot"></span></div>
      <div class="sheet-wrap"><div class="sheet-window" id="sheet-window"><div class="sheet" id="sheet"></div></div></div></div>
    ${side ? `<aside class="live-side card pad" id="live-side" aria-label="Students and permissions"></aside>` : ""}</div>`;

// ---------- teacher ----------
async function teacherLive(ctx, root) {
  const {data, viewer} = ctx;
  let session = await data.liveSession(viewer), board = null, offs = [];
  const classes = await data.classesFor(viewer);

  async function start() {
    root.innerHTML = `<h1>Live whiteboard</h1>
      <p class="muted">Teach on one board that your class sees live. Load a text or material, draw, and let students point, draw, or choose words in the text.</p>
      <form id="start" class="card pad col" style="max-width:520px"><label>Class <select name="class">${classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label>
        <label>Name (optional) <input name="title" maxlength="120" placeholder="e.g. Shemos 4 shiur"></label>
        <label class="pill"><input type="checkbox" name="locked" checked> Bring every student to the board. Their screens stay on it until I let them go or end the class.</label>
        <div class="row"><button class="btn primary">● Start live class</button><a class="btn ghost" href="#/whiteboard">Plain whiteboard (saved to the library)</a></div></form>`;
    $("#start", root).addEventListener("submit", e => {
      e.preventDefault();
      attempt(async () => { session = await data.startLive(viewer, {class_id: e.target.elements.class.value, title: e.target.elements.title.value, locked: e.target.elements.locked.checked}); await open(); }, e.submitter);
    });
  }

  async function open() {
    const klass = classes.find(c => c.id === session.class_id);
    const roster = await data.studentsIn(viewer, session.class_id);
    root.innerHTML = `<div class="row between wrap live-head"><h1>${esc(session.title)} <span class="live-dot">● Live</span></h1>
        <div class="row wrap"><span class="muted" id="joined"></span><button class="btn" id="lock"></button><button class="btn danger" id="end">End class</button></div></div>
      <div class="row wrap live-material"><span class="muted small">Board:</span>
        <button class="btn small" data-src="blank">⬜ Blank</button><button class="btn small" data-src="text">📜 A text</button><button class="btn small" data-src="library">📄 From my library</button>
        <button class="btn ghost small" id="text-options" hidden>⚙ Text options</button><button class="btn ghost small" id="push" hidden>⇢ Send translations to an assignment</button></div>
      ${boardHtml(true)}`;
    board = makeBoard(ctx, root, {teacher: true});
    board.b.roster = roster;
    $("#fit-slot", root).replaceWith(windowControls(viewer, $("#sheet-window", root)));
    await board.setSession(session);
    await board.setRows(await data.liveRows(viewer, session.id));
    drawSide();

    const drawLock = () => {
      const btn = $("#lock", root); if (!btn) return;
      btn.textContent = session.locked ? "🔓 Let students leave the board" : "📣 Bring everyone to the board";
      btn.title = session.locked ? "Students' screens are kept on the board. Click to let them go to their other work." : "Every student's screen opens the board and stays on it until you let them go or end the class.";
      btn.classList.toggle("primary", !session.locked);
    };
    drawLock();
    $("#lock", root).addEventListener("click", e => attempt(async () => {
      session = await data.updateLive(viewer, session.id, {locked: !session.locked});
      drawLock();
      toast(session.locked ? "Every student is brought to the board." : "Students may leave the board.");
    }, e.currentTarget));
    $("#end", root).addEventListener("click", e => attempt(async () => {
      if (!confirm("End the live class for everyone?")) return;
      await data.endLive(viewer, session.id); session = null; board.b.session = null; board.destroy(); board = null; toast("The live class ended."); await start();
    }, e.currentTarget));
    root.querySelector(".live-material").addEventListener("click", e => {
      const btn = e.target.closest("[data-src]"); if (!btn) return;
      attempt(async () => {
        let src = null;
        if (btn.dataset.src === "blank") src = {kind: "blank"};
        if (btn.dataset.src === "text") src = await sourceChoices.find(c => c.kind === "text").choose(board.state);
        if (btn.dataset.src === "library") src = await fromLibrary();
        if (!src) return;
        await changeBoard(src);
      }, btn);
    });
    $("#text-options", root).addEventListener("click", () => attempt(async () => {
      const next = await sourceChoices.find(c => c.kind === "text").edit(board.state);
      if (next) await changeBoard({...session.board.source, ...next, fills: next.text_id === session.board.source.text_id ? session.board.source.fills ?? {} : {}}, {keepMarks: true});
    }));
    $("#push", root).addEventListener("click", () => attempt(pushDialog));
    syncMaterialButtons();
  }
  function syncMaterialButtons() {
    const src = session?.board?.source;
    $("#text-options", root).hidden = src?.kind !== "text";
    $("#push", root).hidden = src?.kind !== "text";
  }
  // New material clears the marks and chosen words (they belong to what was on the board), as in Class Pointer.
  async function changeBoard(src, {keepMarks = false} = {}) {
    if (!keepMarks && ((session.board.marks ?? []).length || board.b.rows.some(r => (r.marks ?? []).length || (r.words ?? []).length)) && !confirm("Put new material on the board? The drawings and chosen words on it are cleared.")) return;
    if (!keepMarks) { await data.clearLive(viewer, session.id); session.board.marks = []; }
    const fills = src.kind === "text" ? src.fills ?? {} : undefined;
    session = await data.updateLive(viewer, session.id, {board: {source: {...src, ...(fills ? {fills} : {})}, marks: keepMarks ? session.board.marks : []}, turn: null});
    await board.setSession(session);
    syncMaterialButtons(); drawSide();
  }
  async function fromLibrary() {
    const list = (await data.library(viewer, {folderId: "all"})).map(x => x.assignment).filter(a => ["pdf", "image", "text", "blank"].includes(a.source?.kind));
    if (!list.length) throw new Error("Your library has no material yet.");
    const fd = await dialog({title: "Put material from your library on the board", ok: "Show it",
      body: `<label>Assignment <select name="a">${list.map(a => `<option value="${esc(a.id)}">${esc(a.title)} · ${esc(a.source.kind)}</option>`).join("")}</select></label>`});
    if (!fd) return null;
    return structuredClone(list.find(a => a.id === fd.get("a")).source);
  }
  async function pushDialog() {
    const src = session.board.source;
    const same = (await data.library(viewer, {folderId: "all"})).map(x => x.assignment).filter(a => a.source?.kind === "text" && a.source.text_id === src.text_id);
    const filled = Object.values(src.fills ?? {}).filter(x => String(x).trim()).length;
    if (!filled) throw new Error(`Fill in translations on the board first (⚙ Text options → Blank lines).`);
    if (!same.length) throw new Error("No assignment in your library uses this text yet. Make one (or import a worksheet) first.");
    const fd = await dialog({title: "Send translations to an assignment", ok: "Send",
      body: `<p class="muted">${filled} translation${filled === 1 ? "" : "s"} on the board. They fill the blank lines of the assignment's teichen (and its own blank translation lines), so students have them when they do it.</p>
        <label>Assignment <select name="a">${same.map(a => `<option value="${esc(a.id)}">${esc(a.title)}</option>`).join("")}</select></label>
        <label class="pill"><input type="checkbox" name="over"> Replace translations already there</label>`});
    if (!fd) return;
    const r = await data.pushLiveTranslations(viewer, session.id, fd.get("a"), {overwrite: fd.get("over") === "on"});
    toast(r.lines || r.fills ? `Sent: ${r.lines} teichen line${r.lines === 1 ? "" : "s"}${r.fills ? `, ${r.fills} blank line${r.fills === 1 ? "" : "s"}` : ""}.` : "Nothing to send: the assignment's lines already have translations, or its lines don't match.");
  }

  function drawSide() {
    const side = $("#live-side", root); if (!side || !session) return;
    const p = cleanPermissions(session.permissions), roster = board.b.roster, rows = board.b.rows;
    const seen = id => rows.find(r => r.student_id === id && Date.now() - Date.parse(r.seen_at) < SEEN_MS);
    const turn = session.turn?.student_id ? roster.find(s => s.id === session.turn.student_id) : null;
    const isText = session.board?.source?.kind === "text";
    $("#joined", root).textContent = `${roster.filter(s => seen(s.id)).length} of ${roster.length} students here`;
    side.innerHTML = `<h2>Students may…</h2>
      ${Object.entries(LIVE_TOOLS).map(([tool, label]) => `<fieldset class="seg-pick perm" data-tool="${tool}"><legend>${esc(label)}</legend>
        ${Object.entries(POLICIES).map(([k, v]) => `<label class="pill"><input type="radio" name="perm-${tool}" value="${k}"${p[tool] === k ? " checked" : ""}> ${esc(v)}</label>`).join("")}</fieldset>`).join("")}
      ${turn ? `<div class="banner turn"><b>${esc(turn.display_name)}</b> is choosing words in the text.
          <div class="row wrap"><button class="btn small" data-a="turn-done">Done</button><button class="btn ghost small" data-a="clear-words" data-s="${esc(turn.id)}">Clear his words</button></div></div>` : ""}
      <table class="roster live-roster"><thead><tr><th>Student</th><th title="Pointer">👆</th><th title="Drawing">✏️</th><th title="Choose words">🔤</th><th></th></tr></thead><tbody>
      ${roster.map(s => { const r = rows.find(x => x.student_id === s.id);
        return `<tr><td><span class="swatch" style="--c:${colorFor(s.id, roster)}"></span> ${esc(s.display_name)} ${seen(s.id) ? `<span class="here" title="Here now">●</span>` : ""}
          ${r?.words?.length ? `<small class="muted">${r.words.length} words</small>` : ""}</td>
          ${Object.keys(LIVE_TOOLS).map(tool => `<td><input type="checkbox" data-sel="${tool}" data-s="${esc(s.id)}" aria-label="${esc(LIVE_TOOLS[tool])}: ${esc(s.display_name)}" ${p.selected[tool].includes(s.id) ? "checked" : ""}${p[tool] === "selected" ? "" : " disabled"}></td>`).join("")}
          <td>${isText ? `<button class="btn ghost small" data-a="turn" data-s="${esc(s.id)}" title="Let only ${esc(s.display_name)} choose words now">🔤 Choose words</button>` : ""}</td></tr>`; }).join("")}</tbody></table>
      <div class="row wrap"><button class="btn ghost small" data-a="clear-marks">Clear students' drawings</button>${isText ? `<button class="btn ghost small" data-a="clear-words">Clear chosen words</button>` : ""}</div>
      ${isText && textOptions(session.board.source).translation !== "fill" ? `<p class="muted small">To fill in translations on the board: ⚙ Text options → Blank lines.</p>` : ""}`;
  }
  const savePerms = perms => attempt(async () => { session = await data.updateLive(viewer, session.id, {permissions: perms}); await board.setSession(session); drawSide(); });
  root.addEventListener("change", e => {
    if (!session) return;
    const p = cleanPermissions(session.permissions);
    const radio = e.target.closest("[name^=perm-]");
    if (radio) { p[radio.name.slice(5)] = radio.value; return savePerms(p); }
    const sel = e.target.closest("[data-sel]");
    if (sel) { const list = new Set(p.selected[sel.dataset.sel]); sel.checked ? list.add(sel.dataset.s) : list.delete(sel.dataset.s); p.selected[sel.dataset.sel] = [...list]; return savePerms(p); }
  });
  root.addEventListener("click", e => {
    const a = e.target.closest("#live-side [data-a]"); if (!a || !session) return;
    attempt(async () => {
      if (a.dataset.a === "turn") { session = await data.updateLive(viewer, session.id, {turn: {student_id: a.dataset.s}}); toast("He can choose words now; the class sees them."); }
      if (a.dataset.a === "turn-done") session = await data.updateLive(viewer, session.id, {turn: null});
      if (a.dataset.a === "clear-words") await data.clearLive(viewer, session.id, {studentId: a.dataset.s ?? null, what: "words"});
      if (a.dataset.a === "clear-marks") await data.clearLive(viewer, session.id, {what: "marks"});
      await board.setSession(session); await board.setRows(await data.liveRows(viewer, session.id)); drawSide();
    }, a);
  });

  offs.push(data.subscribe("live_participants", async () => { if (!session || !board) return; await board.setRows(await data.liveRows(viewer, session.id).catch(() => [])); drawSide(); }));
  const beat = setInterval(() => board && drawSide(), BEAT_MS);
  if (session) await open(); else await start();
  return () => { clearInterval(beat); offs.forEach(f => f()); board?.destroy(); };
}

// ---------- student ----------
async function studentLive(ctx, root) {
  const {data, viewer} = ctx;
  let session = null, board = null;
  const teacher = await data.teacherOf(viewer);
  async function load() {
    const s = await data.liveSession(viewer);
    if (!s) {
      session = null; board?.destroy(); board = null;
      root.innerHTML = `<h1>Live class</h1><p class="empty">No live class right now. When ${esc(teacher?.display_name ?? "your teacher")} starts one, it opens here.</p>`;
      return;
    }
    if (!board || session?.id !== s.id) {
      root.innerHTML = `<div class="row between wrap live-head"><h1>${esc(s.title)} <span class="live-dot">● Live</span></h1><span class="muted">${esc(teacher?.display_name ?? "")}</span></div>
        <p class="banner turn" id="my-turn" hidden></p>${boardHtml(false)}`;
      board?.destroy();
      board = makeBoard(ctx, root, {teacher: false});
      $("#fit-slot", root).replaceWith(windowControls(viewer, $("#sheet-window", root)));
      await data.joinLive(viewer, s.id);
      session = s;
      await board.setRows(await data.liveRows(viewer, s.id));
      await board.setSession(s);
    } else { session = s; await board.setSession(s); }
    status();
  }
  function status() {
    if (!session) return;
    const can = t => allowed(session, viewer.id, t);
    $("#live-status", root).innerHTML = [can("pointer") ? `<span class="chip ok">👆 You may point</span>` : "", can("draw") ? `<span class="chip ok">✏️ You may draw</span>` : "",
      can("text") ? `<span class="chip ok">🔤 You may choose words</span>` : "", session.locked ? `<span class="chip">🔒 Your teacher is keeping the class on the board</span>` : ""].join("") || `<span class="muted small">Watching the board</span>`;
    const turn = $("#my-turn", root);
    turn.hidden = session.turn?.student_id !== viewer.id;
    turn.textContent = "Your teacher chose you: tap the words in the text. Tap a word again to take it back.";
  }
  const offS = data.subscribe("live_sessions", () => attempt(load));
  const offP = data.subscribe("live_participants", async () => { if (session && board) await board.setRows(await data.liveRows(viewer, session.id).catch(() => [])); });
  const beat = setInterval(() => session && data.joinLive(viewer, session.id).catch(() => {}), BEAT_MS);
  await load();
  return () => { offS(); offP(); clearInterval(beat); board?.destroy(); };
}
