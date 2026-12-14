// Chumash / Mishnayos / Gemara in the Classroom: the "text" material, the builder's text picker, and the Texts page
// (translations with attribution; teachers load their own and edit any translation).
import {esc, $, $$, attempt, toast, dialog, SOURCE_ICONS} from "./ui.mjs";
import {contentRenderers} from "./content.mjs";
import {sourceChoices} from "./views/builder.mjs";

import {words, wordId, splitDibur, attribution, KIND_LABELS, SHOWN_KINDS, LICENSE_CHOICES, rangeLabel, phrases, textRows, toggleSplit, remapFills, textOptions, TEXT_LAYOUTS, TRANSLATION_MODES, hebNum, perekProgress, nextRange} from "./texts.mjs";

// Text pages are laid out at one fixed width and zoomed to fit, so a mark at x,y is on the same word on every screen.
const PAGE_W = 640;
const viewerOf = opts => opts.viewer ?? opts.state?.viewer ?? opts.state?.ctx?.viewer;

function credit(label, t) {
  const a = attribution(t);
  return `<li><b>${esc(label)}:</b> ${esc(a.name)}${a.by ? `, ${esc(a.by)}` : ""}${a.adapted ? ` (${esc(a.adapted)})` : ""} ·
    ${a.license.url ? `<a href="${esc(a.license.url)}" target="_blank" rel="noopener">${esc(a.license.text)}</a>` : esc(a.license.text)}
    ${a.source && /^https?:/.test(a.source) ? ` · <a href="${esc(a.source)}" target="_blank" rel="noopener">source</a>` : a.source ? ` · ${esc(a.source)}` : ""}
    ${a.sefaria ? ` · <a href="${esc(a.sefaria)}" target="_blank" rel="noopener">via Sefaria</a>` : ""}</li>`;
}
export function creditsHtml(t, tr) {
  return `<ul class="credits" dir="ltr" lang="en">${credit("Hebrew", {...t.hebrew, name: t.hebrew.versionTitle})}${tr ? credit("Translation", tr) : ""}${t.commentaries.map(c => credit(c.name, {...c, name: `${c.name} (${c.versionTitle})`})).join("")}</ul>`;
}
// A word ending in a maqaf is joined to the next one with no space (two words, printed as one).
const wordsHtml = (he, seg) => { const list = words(he); return list.map((w, i) => `<span class="w" data-w="${wordId(seg, i)}">${esc(w)}</span>` + (i < list.length - 1 ? (/־$/.test(w) ? '<span class="sp"></span>' : '<span class="sp"> </span>') : "")).join(""); };
export const wordsMarkup = wordsHtml;
const commentHtml = items => items.map(c => { const d = splitDibur(c.he); return `<p class="cmt" data-seg="${c.segment}">${d.dibur ? `<b>${esc(d.dibur)}</b> ` : ""}${esc(d.rest)}</p>`; }).join("");

contentRenderers.text = async (sheet, source, data, opts = {}) => {
  const t = await data.text(viewerOf(opts), source.text_id, {teacherId: opts.state?.ctx?.teacherId});
  const from = Math.max(0, source.from ?? 0), to = Math.min(t.segments.length - 1, source.to ?? t.segments.length - 1);
  const tr = t.translations.find(x => x.id === source.translation_id) ?? t.translations[0];
  const segs = t.segments.map((s, i) => ({...s, i})).filter(s => s.i >= from && s.i <= to);
  const inRange = c => c.segment >= from && c.segment <= to;
  const page = document.createElement("div");
  page.className = `text-page kind-${t.kind}`;
  const chumashLook = t.kind === "chumash" && (source.layout === "chumash" || !source.layout) && textOptions(source).translation !== "fill";
  if (chumashLook) page.classList.add("look-chumash"); page.dir = "rtl"; page.lang = "he"; page.style.width = PAGE_W + "px";
  const {layout, translation} = textOptions(source);
  const fills = source.fills ?? {};
  // The teacher fills in blank translation lines in the builder; students see them appear.
  const canFill = !!opts.state?.editable && opts.state?.ctx?.route !== "work";
  const fillHtml = (key, cls = "", fallback = "") => canFill
    ? `<input class="fill-in ${cls}" data-fill="${key}" dir="auto" value="${esc(fills[key] ?? fallback ?? "")}" placeholder="…" aria-label="Translation" autocomplete="off">`
    : `<span class="fill-out ${cls}" data-fill="${key}" data-fallback="${esc(fallback ?? "")}" dir="auto">${esc(fills[key] ?? fallback ?? "")}</span>`;
  const segTr = s => translation === "shown" && tr.segments[s.i] ? `<p class="tr" data-seg="${s.i}" dir="ltr" lang="en">${esc(tr.segments[s.i])}</p>`
    : translation === "fill" ? `<div class="tr fill-line" data-seg="${s.i}" dir="ltr">${fillHtml(String(s.i))}</div>` : "";
  // Pasuk and mishna numbers as Hebrew letters (יד, טו), as in a printed Chumash.
  const vnum = s => t.kind === "chumash" || t.kind === "mishna" ? `<span class="vnum">${esc(hebNum(s.n))}</span> ` : "";
  const segHtml = s => `<p class="seg" data-seg="${s.i}">${t.kind === "chumash" ? vnum(s) : ""}${wordsHtml(s.he, s.i)}</p>${segTr(s)}`;
  // Line by line: each phrase on its own line, Hebrew on the right; the translation beside the pasuk, or a blank line beside each phrase.
  const linesHtml = s => {
    const ws = words(s.he), ps = phrases(s.he, t.kind);
    const wordSpan = (a, b) => ws.slice(a, b + 1).map((w, k) => `<span class="w" data-w="${wordId(s.i, a + k)}">${esc(w)}</span>`).join('<span class="sp"> </span>');
    return `<div class="lseg tr-${translation}" data-seg="${s.i}" style="--rows:${ps.length}">${ps.map(([a, b], pi) => `<p class="line" style="grid-row:${pi + 1}">${pi === 0 ? vnum(s) : ""}${wordSpan(a, b)}</p>
      ${translation === "fill" ? `<div class="line-tr" dir="ltr" style="grid-row:${pi + 1}">${fillHtml(`${s.i}.${pi}`)}</div>` : ""}`).join("")}
      ${translation === "shown" ? `<p class="line-tr seg-tr" dir="ltr" lang="en" style="grid-row:1 / span ${ps.length}">${esc(tr.segments[s.i] ?? "")}</p>` : ""}</div>`;
  };
  // Translation shown or filled in: a table like a teichen sheet, one row per phrase of the pasuk (Hebrew on the right,
  // the translation beside it). The rows follow the teacher's split (source.splits), which "Change the lines" edits.
  const splits = source.splits ?? {};
  const rowsOf = s => textRows(s.he, t.kind, splits[s.i]);
  const tableHtml = s => {
    const ws = words(s.he), rows = rowsOf(s);
    const wordSpan = (a, b) => ws.slice(a, b + 1).map((w, k) => `<span class="w" data-w="${wordId(s.i, a + k)}">${esc(w)}</span>`).join('<span class="sp"> </span>');
    return rows.map(([a, b], pi) => `<tr class="trow${pi === 0 ? " first" : ""}" data-seg="${s.i}" data-row="${pi}"><td class="he-cell">${pi === 0 ? vnum(s) : ""}${wordSpan(a, b)}</td>
      ${translation === "fill" ? `<td class="en-cell" dir="ltr">${fillHtml(`${s.i}.${pi}`, "", pi === 0 ? fills[String(s.i)] : "")}</td>`
        : pi === 0 ? `<td class="en-cell seg-tr" dir="ltr" lang="en" rowspan="${rows.length}">${esc(tr.segments[s.i] ?? "")}</td>` : ""}</tr>`).join("");
  };
  let body;
  // Like a Chumash (the default for Chumash): the pesukim run together with their numbers, the translation in its own
  // column beside them, Rashi underneath. Blank translation lines still use the table (a line to fill beside each phrase).
  if (chumashLook) {
    const rashi = source.show_commentary && t.commentaries.find(c => c.name === "Rashi");
    const he = segs.map(sg => `<span class="seg" data-seg="${sg.i}"><b class="fnum">${esc(hebNum(sg.n))}</b> ${wordsHtml(sg.he, sg.i)}</span>`).join('<span class="sp"> </span>');
    const en = translation === "shown" ? segs.map(sg => `<span class="seg-en" data-seg="${sg.i}"><b>${esc(sg.n)}</b> ${esc(tr.segments[sg.i] ?? "")}</span>`).join(" ") : "";
    body = `<div class="chumash${en ? " with-tr" : ""}"><div class="ch-he"><p>${he}</p></div>${en ? `<div class="ch-en" dir="ltr" lang="en"><p>${en}</p></div>` : ""}</div>
      ${rashi ? `<section class="rashi-block ch-rashi"><h4>${esc(rashi.heName)}</h4>${commentHtml(rashi.items.filter(inRange))}</section>` : ""}`;
  } else if (translation !== "hidden") {
    const rashi = source.show_commentary && t.commentaries.find(c => c.name === "Rashi");
    body = `${canFill ? `<div class="split-tools" dir="ltr"><button type="button" class="btn ghost small" data-split-toggle aria-pressed="false">✂ Change the lines</button>
      <span class="muted small" data-split-hint hidden>Tap a word to start a new line there. Tap the first word of a line to join it to the line above.</span></div>` : ""}
      <table class="tr-grid tr-${translation}"><tbody>${segs.map(tableHtml).join("")}</tbody></table>
      ${rashi ? `<section class="rashi-block"><h4>${esc(rashi.heName)}</h4>${commentHtml(rashi.items.filter(inRange))}</section>` : ""}`;
  } else if (layout === "flow") {
    // Paragraph: the pesukim run together with their numbers, like a printed page (and like an imported worksheet).
    const num = sg => t.kind === "gemara" ? "" : `<b class="fnum">${esc(t.kind === "chumash" || t.kind === "mishna" ? hebNum(sg.n) : String(sg.n))}</b> `;
    body = `<p class="flow">${segs.map(sg => `<span class="seg" data-seg="${sg.i}">${num(sg)}${wordsHtml(sg.he, sg.i)}</span>`).join('<span class="sp"> </span>')}</p>${segs.map(segTr).join("")}`;
  } else if (layout === "lines") {
    const rashi = source.show_commentary && t.commentaries.find(c => c.name === "Rashi");
    body = `<div class="lines">${segs.map(linesHtml).join("")}</div>${rashi ? `<section class="rashi-block"><h4>${esc(rashi.heName)}</h4>${commentHtml(rashi.items.filter(inRange))}</section>` : ""}`;
  } else if (t.kind === "gemara") {
    const rashi = t.commentaries.find(c => c.name === "Rashi"), tosafos = t.commentaries.find(c => c.name === "Tosafos");
    // Tzuras hadaf (approximate): Gemara in the middle, Rashi toward the binding, Tosafos on the outside.
    body = `<div class="daf amud-${esc(t.amud ?? "a")}" aria-label="Tzuras hadaf">
      <aside class="daf-rashi"><h4>${esc(rashi?.heName ?? "רש״י")}</h4>${commentHtml((rashi?.items ?? []).filter(inRange))}</aside>
      <div class="daf-gemara">${segs.map(segHtml).join("")}</div>
      <aside class="daf-tosafos"><h4>${esc(tosafos?.heName ?? "תוספות")}</h4>${commentHtml((tosafos?.items ?? []).filter(inRange))}</aside></div>`;
  } else {
    const rashi = source.show_commentary && t.commentaries.find(c => c.name === "Rashi");
    body = `<div class="segs">${segs.map(segHtml).join("")}</div>${rashi ? `<section class="rashi-block"><h4>${esc(rashi.heName)}</h4>${commentHtml(rashi.items.filter(inRange))}</section>` : ""}`;
  }
  page.innerHTML = `<header class="text-head"><h3>${esc(t.heTitle)}${t.kind === "chumash" && (from || to < t.segments.length - 1) ? ` <small><bdi dir="ltr">(${esc(rangeLabel(t, from, to))})</bdi></small>` : ""}</h3><small dir="ltr">${esc(t.title)}</small></header>
    ${body}${creditsHtml(t, tr)}`;
  sheet.append(page);
  const fit = () => { page.style.zoom = String((sheet.clientWidth || PAGE_W) / PAGE_W); };
  fit();
  const ro = new ResizeObserver(fit); ro.observe(sheet);
  // Change the lines: tap a word to split its row there, or the first word of a row to join it to the row above.
  if (canFill && translation !== "hidden") {
    const btn = page.querySelector("[data-split-toggle]");
    btn?.addEventListener("click", () => {
      const on = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(on)); btn.classList.toggle("on", on);
      page.classList.toggle("splitting", on); page.querySelector("[data-split-hint]").hidden = !on;
      if (opts.state) opts.state.splitting = on;
      if (on) window.FTTAnnotate?.select?.("pointer");
    });
    page.addEventListener("click", e => {
      if (!page.classList.contains("splitting")) return;
      const w = e.target.closest(".w"); if (!w) return;
      e.preventDefault(); e.stopPropagation();
      const [seg, wi] = w.dataset.w.split(":").map(Number), he = t.segments[seg].he;
      const st = opts.state, src = st.assignment.source, sp = src.splits ?? {};
      const before = textRows(he, t.kind, sp[seg]), next = toggleSplit(he, t.kind, sp[seg], wi);
      const after = textRows(he, t.kind, next);
      st.update({source: {...src, splits: {...sp, [seg]: next}, fills: remapFills(src.fills ?? {}, seg, before, after)}});
      st.redraw?.();
    }, true);
    if (opts.state?.splitting) page.querySelector("[data-split-toggle]")?.click();
  }
  if (canFill) page.addEventListener("input", e => {
    const f = e.target.closest("[data-fill]"); if (!f) return;
    const st = opts.state, src = st.assignment.source;
    st.update({source: {...src, fills: {...(src.fills ?? {}), [f.dataset.fill]: f.value}}});
  });
  return {text: t, from, to, translation: tr, page, destroy: () => ro.disconnect(),
    // Live: the teacher's filled-in lines.
    setFills(next = {}) { for (const el of page.querySelectorAll(".fill-out[data-fill]")) el.textContent = next[el.dataset.fill] ?? el.dataset.fallback ?? ""; }};
};

// ---------- Builder: text options (the look, and which translation) ----------
export async function textOptionsDialog(state, textId, prev = null) {
  const {data, viewer} = state.ctx;
  const t = await data.text(viewer, textId);
  const o = textOptions(prev ?? {});
  if (t.kind === "chumash" && !prev?.layout) o.layout = "chumash";
  const unit = t.kind === "gemara" ? "line" : t.kind === "mishna" ? "mishna" : "pasuk";
  const opt = sel => t.segments.map((s, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${esc(unit)} ${esc(s.n)} · ${esc(words(s.he).slice(0, 3).join(" "))}…</option>`).join("");
  const same = prev?.text_id === t.id;
  const fd = await dialog({title: t.title, ok: prev ? "Save" : "Use this passage",
    body: `<div class="row wrap"><label>From <select name="from">${opt(same ? prev.from ?? 0 : 0)}</select></label><label>To <select name="to">${opt(same ? prev.to ?? t.segments.length - 1 : t.segments.length - 1)}</select></label></div>
      <fieldset class="seg-pick"><legend>Layout</legend>${Object.entries(TEXT_LAYOUTS).filter(([k]) => k !== "chumash" || t.kind === "chumash").map(([k, v]) => `<label class="pill"><input type="radio" name="layout" value="${k}"${o.layout === k ? " checked" : ""}> ${esc(v)}</label>`).join("")}</fieldset>
      <fieldset class="seg-pick"><legend>Translation</legend>${Object.entries(TRANSLATION_MODES).map(([k, v]) => `<label class="pill"><input type="radio" name="translation" value="${k}"${o.translation === k ? " checked" : ""}> ${esc(v)}</label>`).join("")}</fieldset>
      <p class="muted small">Like a Chumash: the pesukim run together, with the translation in its own column. The other layouts show the translation as a table, one row per phrase (✂ Change the lines to split it your way). Blank lines always use the table.</p>
      <label>Which translation <select name="tr">${t.translations.map(x => `<option value="${esc(x.id)}"${prev?.translation_id === x.id ? " selected" : ""}>${esc(x.name)}${x.builtin ? "" : " (yours)"}</option>`).join("")}</select></label>
      ${t.commentaries.some(c => c.name === "Rashi") && t.kind === "chumash" ? `<label class="pill"><input type="checkbox" name="show_cmt"${prev?.show_commentary ? " checked" : ""}> Show Rashi under the pesukim</label>` : ""}`});
  if (!fd) return null;
  const from = +fd.get("from"), to = Math.max(from, +fd.get("to"));
  const translation = fd.get("translation");
  return {kind: "text", text_id: t.id, from, to, translation_id: fd.get("tr"), layout: fd.get("layout"), translation, show_translation: translation === "shown",
    show_commentary: fd.get("show_cmt") === "on", fills: same ? prev.fills ?? {} : {}, splits: same ? prev.splits ?? {} : {}, name: t.title,
    title: `${t.title}${t.kind !== "gemara" && (from || to < t.segments.length - 1) ? `:${t.segments[from].n}${to > from ? `–${t.segments[to].n}` : ""}` : ""}`};
}

// The kinds shown for now (texts.mjs SHOWN_KINDS). localStorage "classroom.allTexts" = "1" shows them all (for checks).
function shownKinds() { try { if (localStorage.getItem("classroom.allTexts") === "1") return Object.keys(KIND_LABELS); } catch {} return SHOWN_KINDS; }
// The teacher's assignments (drafts too), for "you're up to pasuk 6".
async function libraryAssignments(state) {
  const {data, viewer} = state.ctx;
  try { return (await data.library(viewer, {teacherId: state.ctx.teacherId, folderId: "all"})).map(r => r.assignment); } catch { return []; }
}

// ---------- Builder: choose the pesukim (one dialog: sefer, perek and which pesukim) ----------
// It remembers where the teacher is up to in the perek (every assignment counts, drafts too): those pesukim show as done
// and the next ones are chosen. Tap a pasuk to start, then the last one for a range. Only these pesukim are in the assignment.
export async function choosePesukim(state, prev = null) {
  const {data, viewer} = state.ctx;
  const [books, catalog, lib] = await Promise.all([data.textBooks(viewer), data.textCatalog(viewer), libraryAssignments(state)]);
  const have = new Set(catalog.map(c => c.id)), kinds = shownKinds();
  const usable = books.filter(b => kinds.includes(b.kind) && b.chapters.some(ch => ch.texts.some(x => have.has(x.id))));
  if (!usable.length) { toast("No texts are loaded yet.", "error"); return null; }
  const inBook = (b, id) => b.chapters.some(ch => ch.texts.some(x => x.id === id));
  // Start where the teacher was: this assignment's text, else the text of the assignment updated last.
  const recent = lib.filter(a => a.source?.kind === "text" && a.id !== state.assignment.id).sort((x, y) => String(y.updated_at ?? "").localeCompare(String(x.updated_at ?? "")))[0];
  const startId = prev?.text_id ?? recent?.source?.text_id ?? null;
  const startBook = usable.find(b => startId && inBook(b, startId)) ?? usable[0];
  const groups = Object.entries(KIND_LABELS).map(([kind, label]) => [label, usable.filter(b => b.kind === kind)]).filter(([, bs]) => bs.length);
  const bookOpt = b => `<option value="${esc(b.key)}"${b === startBook ? " selected" : ""}>${esc(b.name)} · ${esc(b.he)}</option>`;
  let t = null, sel = [0, 0], anchor = null, prog = null, loading = 0, trTouched = !!prev;
  const fd = await dialog({title: "Choose the pesukim", ok: "Use these pesukim",
    body: `<div class="pk-pick">
      <div class="row wrap pk-selects"><label>Sefer <select name="book">${groups.length > 1
        ? groups.map(([label, bs]) => `<optgroup label="${esc(label)}">${bs.map(bookOpt).join("")}</optgroup>`).join("") : usable.map(bookOpt).join("")}</select></label>
        <label>Perek <select name="chapter"></select></label><label data-amud-row hidden>Amud <select name="text"></select></label></div>
      <p class="pk-upto" data-upto hidden></p>
      <div class="row wrap pk-quick" data-quick><span class="muted small">Quick pick:</span>
        <button type="button" class="chip" data-next="3">Next 3</button><button type="button" class="chip" data-next="4">Next 4</button><button type="button" class="chip" data-next="5">Next 5</button><button type="button" class="chip" data-next="all">To the end of the perek</button></div>
      <div class="pk-grid" data-grid role="group" aria-label="Pesukim"></div>
      <p class="muted small">Tap a pasuk to start, then tap the last one. Only these pesukim show in the assignment.</p>
      <div class="row wrap pk-range"><label>From <select name="from"></select></label><label>To <select name="to"></select></label></div>
      <fieldset class="seg-pick"><legend>Translation</legend>${Object.entries(TRANSLATION_MODES).map(([k, v]) => `<label class="pill"><input type="radio" name="translation" value="${k}"${(prev ? textOptions(prev).translation : "shown") === k ? " checked" : ""}> ${esc(v)}</label>`).join("")}</fieldset>
      <label class="pill" data-cmt-row hidden><input type="checkbox" name="show_cmt"${prev?.show_commentary ? " checked" : ""}> Show Rashi under the pesukim</label></div>`,
    onOpen(form) {
      const E = form.elements, ok = form.querySelector("button[value=ok]");
      const book = () => usable.find(b => b.key === E.book.value);
      const unit = () => t?.kind === "gemara" ? "line" : t?.kind === "mishna" ? "mishna" : "pasuk";
      const draw = () => {
        if (!t) return;
        const done = new Set(prog.done), [a, b] = sel;
        form.querySelector("[data-grid]").innerHTML = t.segments.map((sg, i) => { const on = i >= a && i <= b;
          return `<button type="button" class="pk${on ? " on" : done.has(i) ? " done" : ""}${i === anchor ? " anchor" : ""}" data-pk="${i}" aria-pressed="${on}" title="${esc(unit())} ${esc(sg.n)}${done.has(i) ? " · already in an assignment" : ""}">${esc(sg.n)}${done.has(i) && !on ? "<small>done</small>" : ""}</button>`; }).join("");
        E.from.value = String(a); E.to.value = String(b);
        ok.textContent = a === b ? `Use ${unit()} ${t.segments[a].n}` : `Use ${t.kind === "chumash" ? "pesukim" : unit() + "s"} ${t.segments[a].n}–${t.segments[b].n}`;
      };
      const loadText = async () => {
        const id = E.text.value; if (!id) return;
        // Only the last text asked for counts (the perek can change while one is loading).
        const ticket = ++loading, next = await data.text(viewer, id, {teacherId: state.ctx.teacherId});
        if (ticket !== loading) return;
        t = next;
        prog = perekProgress(lib, t.id, t.segments.length, state.assignment.id);
        const n = t.segments.length;
        const opts = t.segments.map((sg, i) => `<option value="${i}">${esc(unit())} ${esc(sg.n)} · ${esc(words(sg.he).slice(0, 3).join(" "))}…</option>`).join("");
        E.from.innerHTML = opts; E.to.innerHTML = opts;
        sel = prev?.text_id === t.id ? [prev.from ?? 0, prev.to ?? n - 1] : prog.next != null ? nextRange(prog.next, 4, n) : [0, Math.min(n - 1, 3)];
        anchor = null;
        const up = form.querySelector("[data-upto]");
        up.hidden = !prog.last;
        if (prog.last) up.innerHTML = prog.next != null
          ? `You're up to <b>${esc(unit())} ${esc(t.segments[prog.next].n)}</b>. Your last assignment on this perek, “${esc(prog.last.title || "Untitled")}”${prog.last.draft ? " (a draft)" : ""}, has ${esc(rangeLabel(t, prog.last.source.from ?? 0, prog.last.source.to ?? n - 1))}.`
          : `Your assignments already cover this whole perek. The last one is “${esc(prog.last.title || "Untitled")}”.`;
        form.querySelector("[data-quick]").hidden = t.kind === "gemara";
        // The translation: shown for Chumash, hidden for Mishnayos and Gemara (unless the teacher chose).
        if (!trTouched) { const r = form.querySelector(`input[name=translation][value=${t.kind === "chumash" ? "shown" : "hidden"}]`); if (r) r.checked = true; }
        form.querySelector("[data-cmt-row]").hidden = !(t.kind === "chumash" && t.commentaries.some(c => c.name === "Rashi"));
        draw();
      };
      const fillTexts = () => {
        const ch = book().chapters[+E.chapter.value] ?? book().chapters[0];
        E.text.innerHTML = ch.texts.filter(x => have.has(x.id)).map(x => `<option value="${esc(x.id)}"${x.id === startId ? " selected" : ""}>${esc(x.label)} · ${esc(x.he)}</option>`).join("");
        form.querySelector("[data-amud-row]").hidden = book().kind !== "gemara";
        loadText();
      };
      const fillChapters = () => {
        E.chapter.innerHTML = book().chapters.map((c, i) => ({c, i})).filter(({c}) => c.texts.some(x => have.has(x.id)))
          .map(({c, i}) => `<option value="${i}"${startId && c.texts.some(x => x.id === startId) ? " selected" : ""}>${esc(c.label)}${c.he && book().kind !== "gemara" ? ` · ${esc(c.he)}` : ""}</option>`).join("");
        fillTexts();
      };
      E.book.addEventListener("change", fillChapters);
      E.chapter.addEventListener("change", fillTexts);
      E.text.addEventListener("change", loadText);
      for (const r of form.querySelectorAll("input[name=translation]")) r.addEventListener("change", () => { trTouched = true; });
      E.from.addEventListener("change", () => { const a = +E.from.value; sel = [a, Math.max(a, sel[1])]; anchor = null; draw(); });
      E.to.addEventListener("change", () => { const b = +E.to.value; sel = [Math.min(sel[0], b), b]; anchor = null; draw(); });
      form.addEventListener("click", e => {
        const pk = e.target.closest("[data-pk]"), nx = e.target.closest("[data-next]");
        if (pk) { const i = +pk.dataset.pk; if (anchor == null) { sel = [i, i]; anchor = i; } else { sel = [Math.min(anchor, i), Math.max(anchor, i)]; anchor = null; } draw(); }
        if (nx && t) { const n = t.segments.length, start = prog.next ?? 0; sel = nx.dataset.next === "all" ? [start, n - 1] : nextRange(start, +nx.dataset.next, n); anchor = null; draw(); }
      });
      fillChapters();
    }});
  if (!fd || !t) return null;
  const from = +fd.get("from"), to = Math.max(from, +fd.get("to")), translation = fd.get("translation") || "shown";
  const same = prev?.text_id === t.id;
  return {kind: "text", text_id: t.id, from, to, translation_id: same ? prev.translation_id ?? t.translations[0]?.id : t.translations[0]?.id,
    layout: same && prev.layout ? prev.layout : t.kind === "chumash" ? "chumash" : "column", translation, show_translation: translation === "shown",
    show_commentary: fd.get("show_cmt") === "on", fills: same ? prev.fills ?? {} : {}, splits: same ? prev.splits ?? {} : {}, name: t.title,
    title: `${t.title}${t.kind !== "gemara" && (from || to < t.segments.length - 1) ? `:${t.segments[from].n}${to > from ? `–${t.segments[to].n}` : ""}` : ""}`};
}

// Above the text: the whole perek in one thin bar (done in other assignments · this assignment · still to come).
export async function perekBar(state) {
  const src = state.assignment.source; if (src?.kind !== "text" || !state.content?.text) return "";
  const t = state.content.text, n = t.segments.length;
  const prog = perekProgress(await libraryAssignments(state), t.id, n, state.assignment.id), done = new Set(prog.done);
  const from = state.content.from, to = state.content.to;
  const left = t.segments.filter((_, i) => i > to && !done.has(i)).length;
  return `<div class="perek-bar" role="img" aria-label="${esc(t.title)}: ${done.size} done in other assignments, ${esc(rangeLabel(t, from, to))} in this one, ${left} still to come">
    <span class="pb-cells" style="--n:${n}">${t.segments.map((_, i) => `<i class="${i >= from && i <= to ? "now" : done.has(i) ? "done" : ""}"></i>`).join("")}</span>
    <small>${done.size ? `${done.size} done · ` : ""}${esc(rangeLabel(t, from, to))} now · ${left} left</small></div>`;
}

sourceChoices.push({kind: "text", icon: SOURCE_ICONS.text, get label() { return shownKinds().length === 1 ? KIND_LABELS[shownKinds()[0]] : "Chumash / Mishnayos / Gemara"; },
  hint: "A sefer, perek and pesukim, with the translation. Every word can be marked.", big: true,
  bar: perekBar,
  async choose(state) {
    const src = await choosePesukim(state);
    if (!src) return null;
    if (!state.assignment.title) { state.assignment.title = src.title; const el = $("#title", state.root); if (el) el.value = src.title; }
    delete src.title;
    return src;
  },
  // "Pesukim" on an assignment that already has its text: the same chooser (it keeps the look, lines and fills).
  async pesukim(state) {
    const src = await choosePesukim(state, state.assignment.source);
    if (src) delete src.title;
    return src;
  },
  // "Text options" on an assignment that already has its text: range, layout and translation.
  async edit(state) {
    const src = await textOptionsDialog(state, state.assignment.source.text_id, state.assignment.source);
    if (src) delete src.title;
    return src;
  }});

// ---------- Texts page: translations ----------
export default async function textsPage(ctx, root) {
  const {data, viewer} = ctx, teacher = viewer.role === "teacher";
  const id = ctx.params[0];
  if (!id) {
    const [catalog, books] = await Promise.all([data.textCatalog(viewer), data.textBooks(viewer)]);
    const have = new Map(catalog.map(c => [c.id, c]));
    const licenses = b => [...new Set(b.chapters.flatMap(ch => ch.texts.flatMap(x => have.get(x.id)?.licenses ?? [])))].join(", ");
    root.innerHTML = `<h1>Texts</h1><p class="muted">Chumash, Mishnayos and Gemara imported from Sefaria with a translation (${catalog.length} perakim and amudim). Every translation shows its source and license. ${teacher ? "Open a perek or daf to load your own translation or edit one." : ""}</p>
      ${Object.entries(KIND_LABELS).map(([kind, label]) => { const bs = books.filter(b => b.kind === kind); return bs.length ? `<h2 class="sub">${esc(label)}</h2>
        <div class="book-list">${bs.map(b => `<details class="card book"><summary><strong>${esc(b.name)}</strong> <span lang="he" dir="rtl">${esc(b.he)}</span> <small class="muted">${b.chapters.length} ${kind === "gemara" ? "perakim" : "perakim"} · ${esc(licenses(b))}</small></summary>
          ${b.chapters.map(ch => `<div class="book-ch">${kind === "gemara" ? `<span class="muted small">${esc(ch.label)}</span> ` : ""}${ch.texts.filter(x => have.has(x.id)).map(x => `<a class="chip" href="#/texts/${esc(x.id)}">${esc(kind === "gemara" ? x.label : String(ch.n))}</a>`).join(" ")}</div>`).join(kind === "gemara" ? "" : " ")}</details>`).join("")}</div>` : ""; }).join("")}
      ${books.length ? "" : `<div class="thumbs">${catalog.map(c => `<a class="thumb card text-card" href="#/texts/${esc(c.id)}"><strong lang="he" dir="rtl">${esc(c.heTitle)}</strong><span>${esc(c.title)}</span></a>`).join("")}</div>`}`;
    return;
  }
  async function draw(editing = null) {
    const t = await data.text(viewer, id, {teacherId: ctx.teacherId});
    const tr = editing ? t.translations.find(x => x.id === editing) : null;
    root.innerHTML = `<nav class="crumbs"><a href="#/texts">Texts</a> › <span>${esc(t.title)}</span></nav>
      <div class="row between wrap"><h1>${esc(t.title)} <span lang="he" dir="rtl">${esc(t.heTitle)}</span></h1>
        ${teacher && !editing ? `<button class="btn primary" id="load">＋ Load your own translation</button>` : ""}</div>
      ${editing ? `<form id="edit-form" class="card pad"><h2>${tr.builtin ? "Edit (saved as your own copy)" : "Edit your translation"}</h2>
          <div class="row wrap"><label>Name <input name="name" required maxlength="120" value="${esc(tr.builtin ? `${tr.name} (edited)` : tr.name)}"></label>
          <label>License <input name="license" required maxlength="120" value="${esc(tr.license)}"></label></div>
          <table class="tr-edit"><tbody>${t.segments.map((s, i) => `<tr><td lang="he" dir="rtl">${esc(s.he)}</td><td><textarea name="seg" rows="3">${esc(tr.segments[i] ?? "")}</textarea></td></tr>`).join("")}</tbody></table>
          <div class="row end"><button type="button" class="btn ghost" id="cancel">Cancel</button><button class="btn primary">Save translation</button></div></form>`
      : `<div class="table-wrap"><table class="tr-table"><thead><tr><th>Hebrew</th>${t.translations.map(x => `<th>${esc(x.name)}${teacher ? ` <button class="btn ghost small" data-edit="${esc(x.id)}">Edit</button>${x.builtin ? "" : ` <button class="btn ghost small" data-del="${esc(x.id)}" aria-label="Delete ${esc(x.name)}">🗑</button>`}` : ""}</th>`).join("")}</tr></thead>
        <tbody>${t.segments.map((s, i) => `<tr><td lang="he" dir="rtl" class="he">${t.kind === "chumash" ? `<span class="vnum">${esc(hebNum(s.n))}</span> ` : ""}${esc(s.he)}</td>${t.translations.map(x => `<td>${esc(x.segments[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <h2 class="sub">Sources and licenses</h2>${t.translations.map(x => creditsHtml({...t, commentaries: []}, x)).join("")}${creditsHtml({...t, hebrew: {...t.hebrew}}, null)}`}`;
    root.onclick = e => {
      const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
      if (ed) draw(ed.dataset.edit);
      if (del) dialog({title: "Delete this translation?", body: "<p>Assignments using it will fall back to the default translation.</p>", ok: "Delete", danger: true})
        .then(fd => fd && attempt(async () => { await data.deleteTranslation(viewer, del.dataset.del); toast("Deleted."); draw(); }));
      if (e.target.id === "cancel") draw();
      if (e.target.id === "load") loadOwn(t).then(ok => ok && draw());
    };
    const form = $("#edit-form", root);
    form?.addEventListener("submit", e => {
      e.preventDefault();
      attempt(async () => {
        await data.saveTranslation(viewer, {id: tr.builtin ? undefined : tr.id, text_id: t.id, name: form.elements.name.value, license: form.elements.license.value,
          publisher: tr.publisher ?? tr.name, source: tr.source ?? "", based_on: tr.builtin ? tr.id : tr.based_on, segments: $$("textarea[name=seg]", form).map(x => x.value)});
        toast("Translation saved."); draw();
      }, form.querySelector("button.primary"));
    });
  }
  async function loadOwn(t) {
    const fd = await dialog({title: "Load your own translation", ok: "Save",
      body: `<label>Name <input name="name" required maxlength="120" placeholder="e.g. My class translation"></label>
        <label>Translator / publisher <input name="publisher" maxlength="200"></label>
        <label>License or permission <select name="license">${LICENSE_CHOICES.map(l => `<option>${esc(l)}</option>`).join("")}</select></label>
        <label>Source <input name="source" maxlength="300" placeholder="Book, website or 'my own'"></label>
        <label>Translation: one line for each of the ${t.segments.length} ${t.kind === "chumash" ? "pesukim" : "parts"} <textarea name="text" rows="6"></textarea></label>
        <label>…or a .txt file <input type="file" name="file" accept=".txt,text/plain"></label>`});
    if (!fd) return false;
    const file = fd.get("file");
    const text = file && file.size ? await file.text() : fd.get("text");
    return attempt(async () => { await data.saveTranslation(viewer, {text_id: t.id, name: fd.get("name"), publisher: fd.get("publisher"), license: fd.get("license"), source: fd.get("source"), text}); toast("Translation saved."); return true; });
  }
  await draw();
  return () => { root.onclick = null; };
}
