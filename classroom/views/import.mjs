// Smart import: upload a worksheet (PDF or text), detect its questions and their types, the teacher reviews, then an assignment is made.
// When the worksheet has pesukim from the library on it, they become live text (laid out like the worksheet), a teichen
// table on a page becomes a teichen question with its lines and translations, and the answers are suggested for checking.
import {esc, $, attempt, toast} from "../ui.mjs";
import {loadPdfJs} from "../content.mjs";
import {detectQuestions, suggestText} from "../smart-import.mjs";
import {TYPES} from "../worktypes/core.mjs";
import {itemDefaults, extraDefaults} from "../worktypes/ui.mjs";
import {findPassage, isTeichenPage, autoAnswer, alignRows, tokens} from "../worktypes/reading.mjs";
import {folderOptions} from "./library.mjs";
import {KIND_LABELS, rangeLabel, splitsFromLines} from "../texts.mjs";

const HE = /[א-ת]/, LATIN = /[A-Za-z]/;
// A PDF's text, page by page and row by row (pdf.js text items grouped by height on the page). Each row keeps its
// Hebrew (right to left) and its English apart, for reading a two-column teichen table.
export async function pdfPages(file) {
  const lib = await loadPdfJs();
  const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false}).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const items = content.items.filter(i => i.str?.trim()).map(i => ({str: i.str, x: i.transform[4], y: i.transform[5], h: Math.abs(i.transform[3]) || 10, w: i.width ?? 0}));
    items.sort((a, b) => b.y - a.y);
    const rows = [];
    for (const it of items) {
      const row = rows.find(r => Math.abs(r.y - it.y) < Math.max(3, Math.min(r.h, it.h) * 0.45));
      if (row) row.items.push(it); else rows.push({y: it.y, h: it.h, items: [it]});
    }
    // PDFs often give Hebrew one letter or vowel at a time: pieces that touch are one word, a gap is a space.
    const joinRtl = list => list.sort((a, b) => (b.x + b.w) - (a.x + a.w)).reduce((s, it, k, arr) => {
      if (!k) return it.str;
      const gap = arr[k - 1].x - (it.x + it.w);
      return s + (gap > it.h * 0.18 || /\s$/.test(s) || /^\s/.test(it.str) ? " " : "") + it.str;
    }, "").replace(/\s+/g, " ").trim();
    const joinLtr = list => list.sort((a, b) => a.x - b.x).reduce((s, it, k, arr) => {
      if (!k) return it.str;
      const gap = it.x - (arr[k - 1].x + arr[k - 1].w);
      return s + (gap > it.h * 0.18 || /\s$/.test(s) || /^\s/.test(it.str) ? " " : "") + it.str;
    }, "").replace(/\s+/g, " ").trim();
    pages.push(rows.map(r => {
      const heItems = r.items.filter(i => HE.test(i.str) || /^[֑-ׇ־׃]+$/.test(i.str.trim()));
      const he = joinRtl(heItems.slice());
      const en = joinLtr(r.items.filter(i => !heItems.includes(i) && LATIN.test(i.str)));
      const mostlyHebrew = heItems.length > r.items.length / 2;
      return {y: r.y, he, en, text: mostlyHebrew ? joinRtl(r.items.slice()) : joinLtr(r.items.slice())};
    }));
  }
  return pages;
}

export default async function smartImport(ctx, root) {
  const {data, viewer} = ctx;
  if (viewer.role !== "teacher") { root.innerHTML = `<p class="empty">Only a teacher can import worksheets.</p>`; return; }
  const [folders, catalog] = await Promise.all([data.folders(viewer), data.textCatalog(viewer)]);
  const allTypes = Object.entries(TYPES);
  let found = [], pdf = null, pages = null, passage = null, teichenRows = null, text = null;

  root.innerHTML = `<h1>Smart import</h1>
    <p class="muted">Upload a worksheet that already has questions. The system finds the questions and guesses what kind of work each one is.
      When the pesukim on the worksheet are in the library, they come in as text, laid out like the worksheet, and the answers are filled in for you to check.
      <span class="chip warn">Rule-based placeholder for the AI detection</span></p>
    <section class="card pad col" id="step1"><h2><span class="step">1</span> The worksheet</h2>
      <div class="row wrap"><label class="btn">📄 Upload PDF or .txt<input type="file" id="file" class="sr" accept=".pdf,.txt,application/pdf,text/plain"></label><span id="file-name" class="muted"></span></div>
      <label>…or paste the worksheet's text <textarea id="paste" rows="6" dir="auto" placeholder="1. What was created on the first day?&#10;2. Circle the words that…"></textarea></label>
      <div class="row"><button class="btn primary" id="detect">Find the questions</button></div></section>
    <section class="card pad col" id="step2" hidden></section>`;

  // Which pesukim are on the worksheet, and is one of its pages a teichen table?
  async function readPassage(raw) {
    passage = null; teichenRows = null; text = null;
    const index = await data.textSearch(viewer).catch(() => []);
    const tablePage = pages?.find(rows => isTeichenPage(rows));
    const hebrew = pages ? pages.flat().map(r => r.he).join(" ") : raw;
    if (tokens(hebrew).length < 6 || !index.length) return;
    passage = findPassage(hebrew, index);
    if (!passage) return;
    text = await data.text(viewer, passage.id);
    if (tablePage) {
      const rows = tablePage.filter(r => tokens(r.he).length);
      const al = alignRows(rows, text, passage.from, passage.to);
      if (al.matched >= Math.max(3, rows.length * 0.6)) teichenRows = rows;
    }
  }

  async function detect(raw) {
    found = detectQuestions(raw);
    await readPassage(raw);
    if (teichenRows && !found.some(q => q.type === "teichen")) found.unshift({id: "dt", number: null, prompt: "Fill in the teichen.", type: "teichen", reason: "the worksheet has a teichen table", include: true});
    const suggested = passage?.id ?? suggestText(raw, catalog);
    const t = text;
    const preview = q => {
      if (!t || !TYPES[q.type]?.needsText && q.type !== "task") return "";
      const it = {id: "x", type: q.type, prompt: q.prompt, config: {}, key: {}};
      const {guessed} = autoAnswer(it, t, passage.from, passage.to, {teichenRows});
      if (!guessed) return "";
      const n = it.type === "mark" ? (it.key.spans ?? []).reduce((s, x) => s + x.words.length, 0) : it.type === "trope" ? it.key.stops.length : it.type === "teichen" ? it.config.lines.length : 0;
      const what = it.type === "mark" ? (n ? `${n} words${it.key.note ? ` (${it.key.note.toLowerCase()})` : ""}` : `none found in these pesukim (${(it.key.note ?? "").toLowerCase()}); check`) : it.type === "trope" ? `${n} stops from the trope marks` : it.type === "teichen" ? `${n} lines${teichenRows ? ` as on your page, ${it.config.lines.filter(l => l.given).length} translations filled in` : ""}` : it.type === "quote" ? "quotes and narration" : "";
      return what ? `<small class="ok-text">✨ Answer filled in for you to check: ${esc(what)}</small>` : "";
    };
    const step2 = $("#step2", root);
    step2.hidden = false;
    step2.innerHTML = `<h2><span class="step">2</span> Check what was found</h2>
      ${passage ? `<p class="banner ok">Found <b>${esc(t.title)}${t.kind !== "gemara" ? `:${esc(rangeLabel(t, passage.from, passage.to))}` : ""}</b> in the library (${Math.round(passage.score * 100)}% of the words matched)${teichenRows ? `, and a teichen table with ${teichenRows.length} lines` : ""}.</p>` : pages ? `<p class="muted">No pesukim from the library were recognized on this worksheet${pages.flat().some(r => r.he) ? "" : " (it may be a scan without text; reading scans needs OCR, not connected yet)"}.</p>` : ""}
      ${found.length ? `<p class="muted">${found.length} questions. Change the kind of work, fix the wording, or untick what should not be used.</p>
      <ol class="import-list">${found.map((q, i) => `<li class="card"><label class="pill"><input type="checkbox" data-inc="${i}" checked> Use</label>
        <textarea data-prompt="${i}" rows="2" dir="auto" aria-label="Question ${i + 1}">${esc(q.prompt)}</textarea>
        <label>Kind <select data-type="${i}">${allTypes.map(([k, ty]) => `<option value="${k}"${k === q.type ? " selected" : ""}>${ty.icon} ${esc(ty.label)}</option>`).join("")}</select></label>
        <small class="muted">Why: ${esc(q.reason)}</small>${preview(q)}</li>`).join("")}</ol>` : `<p class="empty">No questions were found. Number the questions (1. 2. 3.) or end them with a question mark, then try again.</p>`}
      <h2><span class="step">3</span> Material and name</h2>
      <div class="col">
        ${passage ? `<label class="pill"><input type="radio" name="mat" value="found" checked> The pesukim as text (${esc(t.title)}), laid out as a paragraph like the worksheet</label>` : ""}
        ${pdf ? `<label class="pill"><input type="radio" name="mat" value="pdf"${passage ? "" : " checked"}> Keep the PDF; students answer in fixed answer boxes beside it</label>` : ""}
        <label class="pill"><input type="radio" name="mat" value="text"${!pdf && !passage && suggested ? " checked" : ""}> A Chumash / Mishnayos / Gemara text:
          <select id="text-pick">${catalog.map(c => `<option value="${esc(c.id)}"${c.id === suggested ? " selected" : ""}>${esc(KIND_LABELS[c.kind])} · ${esc(c.title)}</option>`).join("")}</select></label>
        <label class="pill"><input type="radio" name="mat" value="none"${!pdf && !passage && !suggested ? " checked" : ""}> No material</label>
        <p class="muted small" id="text-warn"></p>
        <div class="fields"><label>Title <input id="imp-title" maxlength="120" value="${esc(pdf?.name?.replace(/\.[^.]+$/, "") ?? (raw.split("\n").find(l => l.trim())?.slice(0, 80) ?? "Imported worksheet"))}"></label>
          <label>Folder <select id="imp-folder">${folderOptions(folders, null)}</select></label></div>
        <div class="row"><button class="btn primary" id="create" ${found.length ? "" : "disabled"}>Make the assignment</button></div></div>`;
    const warn = () => {
      const mat = $("input[name=mat]:checked", root)?.value;
      const needs = found.filter((q, i) => $(`[data-inc="${i}"]`, root)?.checked && TYPES[$(`[data-type="${i}"]`, root).value]?.needsText);
      $("#text-warn", root).textContent = !["text", "found"].includes(mat) && needs.length ? `${needs.length} question${needs.length === 1 ? " needs" : "s need"} a text to mark words in. Choose a text, or they become answer boxes.` : "";
    };
    step2.addEventListener("change", warn);
    warn();
    $("#create", root).addEventListener("click", e => attempt(async () => {
      const mat = $("input[name=mat]:checked", root)?.value ?? "none";
      let source = {kind: "none"}, src = null;
      if (mat === "pdf") source = {kind: "pdf", file_id: pdf.id, name: pdf.name};
      if (mat === "found") { src = {t, from: passage.from, to: passage.to}; source = {kind: "text", text_id: t.id, from: passage.from, to: passage.to, translation_id: "default", layout: "flow", translation: "hidden", show_translation: false, name: t.title}; }
      if (mat === "text") { const tt = await data.text(viewer, $("#text-pick", root).value); src = {t: tt, from: 0, to: tt.segments.length - 1}; source = {kind: "text", text_id: tt.id, from: 0, to: tt.segments.length - 1, translation_id: "default", show_translation: false, name: tt.title}; }
      let changed = 0, guessed = 0;
      const items = found.map((q, i) => ({q, i})).filter(({i}) => $(`[data-inc="${i}"]`, root).checked).map(({i}) => {
        let type = $(`[data-type="${i}"]`, root).value;
        if (TYPES[type]?.needsText && source.kind !== "text") { type = "typed"; changed++; }
        const def = (itemDefaults[type] ?? extraDefaults[type])({content: src ? {text: src.t, from: src.from, to: src.to} : null});
        const item = {id: "i" + crypto.randomUUID().slice(0, 8), type, prompt: $(`[data-prompt="${i}"]`, root).value.trim(), ...def};
        if (src && autoAnswer(item, src.t, src.from, src.to, {teichenRows: mat === "found" ? teichenRows : null}).guessed) guessed++;
        return item;
      });
      // The worksheet's teichen split also becomes the split of the text's translation table (shown or blank lines).
      const tq = mat === "found" && teichenRows && items.find(it => it.type === "teichen");
      if (tq) source.splits = splitsFromLines(tq.config?.lines ?? []);
      const a = await data.saveAssignment(viewer, {title: $("#imp-title", root).value || "Imported worksheet", folder_id: $("#imp-folder", root).value || null,
        source, items, layout: source.kind === "pdf" ? "side" : "below", draft: true, settings: {imported: true}});
      await data.setPlace(viewer, a.id);
      toast(`Assignment made with ${items.length} questions${guessed ? `; ${guessed} answers filled in for you to check` : ""}${changed ? ` (${changed} became answer boxes)` : ""}.`);
      ctx.go(`#/edit/${a.id}`);
    }, e.currentTarget));
  }

  $("#file", root).addEventListener("change", e => attempt(async () => {
    const file = e.target.files?.[0]; if (!file) return;
    $("#file-name", root).textContent = file.name;
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      pdf = await data.uploadFile(viewer, {name: file.name, type: "application/pdf", blob: file});
      pages = await pdfPages(file);
      const raw = pages.map(rows => rows.map(r => r.text).join("\n")).join("\n\f\n");
      $("#paste", root).value = raw;
      await detect(raw);
    } else { pdf = null; pages = null; const raw = await file.text(); $("#paste", root).value = raw; await detect(raw); }
  }));
  $("#detect", root).addEventListener("click", () => { if ($("#paste", root).value !== pages?.map(rows => rows.map(r => r.text).join("\n")).join("\n\f\n")) pages = null; detect($("#paste", root).value); });
}
