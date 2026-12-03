// Small DOM helpers shared by the Classroom views.
export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[ch]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(message, kind = "ok") {
  let box = $("#toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("role", "status"); document.body.append(box); }
  const t = document.createElement("div");
  t.className = `toast ${kind}`; t.textContent = message;
  box.append(t);
  setTimeout(() => t.remove(), kind === "error" ? 6000 : 3200);
}

// Run an async action from a button; show errors as a toast instead of failing silently.
export async function attempt(fn, button) {
  if (button) button.disabled = true;
  try { return await fn(); }
  catch (error) { (error instanceof TypeError || error instanceof ReferenceError ? console.error : console.warn)(error); toast(error.message || "Something went wrong.", "error"); return undefined; }
  finally { if (button) button.disabled = false; }
}

// A simple dialog. body is HTML; returns the FormData on OK, or null.
export function dialog({title, body, ok = "OK", cancel = "Cancel", danger = false, onOpen = null}) {
  return new Promise(resolve => {
    const d = document.createElement("dialog");
    d.className = "dlg";
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="dlg-body">${body ?? ""}</div>
      <div class="row end"><button value="cancel" type="button" class="btn ghost" data-cancel>${esc(cancel)}</button>
      <button value="ok" class="btn ${danger ? "danger" : "primary"}">${esc(ok)}</button></div></form>`;
    document.body.append(d);
    const form = d.querySelector("form");
    d.querySelector("[data-cancel]").onclick = () => d.close("cancel");
    form.onsubmit = e => { e.preventDefault(); if (form.reportValidity()) { d.returnValue = "ok"; d.close("ok"); } };
    d.onclose = () => { const fd = d.returnValue === "ok" ? new FormData(form) : null; d.remove(); resolve(fd); };
    d.showModal();
    onOpen?.(form);
    d.querySelector("input,select,textarea")?.focus();
  });
}

export const fmtDate = iso => iso ? new Date(iso).toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) : "";
export const fmtDateTime = iso => iso ? new Date(iso).toLocaleString("en-US", {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}) : "";
// Line icons in the green design (the same drawing style as Class Pointer): one color, drawn with strokes.
export const lineIcon = d => `<svg class="ln" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
export const SOURCE_ICONS = {
  pdf: lineIcon('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>'),
  image: lineIcon('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20 16l-5-5-8 8"/>'),
  blank: lineIcon('<rect x="3.5" y="4.5" width="17" height="12" rx="1.8"/><path d="M12 16.5V20M8.5 20h7"/>'),
  pptx: lineIcon('<rect x="3.5" y="4.5" width="17" height="12" rx="1.8"/><path d="M8 13V10M12 13V8M16 13v-2"/><path d="M12 16.5V20"/>'),
  text: lineIcon('<path d="M6 4h10a2 2 0 012 2v14l-4-2.5L10 20H6a2 2 0 01-2-2V6a2 2 0 012-2z"/><path d="M8 9h6M8 12.5h5"/>'),
  none: lineIcon('<path d="M9 4h6v3a2 2 0 104 0v0h1v6h-3a2 2 0 100 4h3v3H4v-6h3a2 2 0 100-4H4V4h5z"/>')
};
// Small line icons for buttons and chips.
export const ICONS = {
  folder: lineIcon('<path d="M3.5 7a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2V17a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>'),
  pencil: lineIcon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  trash: lineIcon('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'),
  coin: lineIcon('<circle cx="12" cy="12" r="8"/><path d="M12 7.5v9M9.5 9.5c0-1 1.1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.5-2.5 1.9-2.5.9-2.5 1.9 1.1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/>')
};
// The kind of each question, as a line icon in the card's header (the emoji stay in the "Add" menu, where a picture cannot go).
const KIND_PATHS = {
  typed: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  select: '<path d="M4 7h10M4 12h7M4 17h9"/><path d="M15 11l5 5-2.2.6L19 19l-1.3.6-1.2-2.4L15 19z"/>',
  quote: '<path d="M5 6h14a1.5 1.5 0 011.5 1.5v8A1.5 1.5 0 0119 17h-7l-4 3.5V17H5a1.5 1.5 0 01-1.5-1.5v-8A1.5 1.5 0 015 6z"/><path d="M8.5 10.5h7M8.5 13h4"/>',
  amdat: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M9 5v14M14.5 5v14"/>',
  wordbox: '<rect x="3.5" y="6" width="7" height="6" rx="1.2"/><rect x="13.5" y="6" width="7" height="6" rx="1.2"/><path d="M5 16h14M8 19h8"/>',
  rashi: '<path d="M4 6.5C4 5.1 5.1 4 6.5 4H12v15H6.5A2.5 2.5 0 004 21.5z"/><path d="M20 6.5C20 5.1 18.9 4 17.5 4H12v15h5.5a2.5 2.5 0 012.5 2.5z"/>',
  trope: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  mark: '<ellipse cx="12" cy="12" rx="8.5" ry="5.5"/><path d="M7.5 12h9"/>',
  teichen: '<path d="M4 6h7M4 10h5M4 14h7M4 18h5"/><path d="M14 6h6M14 10h6M14 14h6M14 18h6" stroke-dasharray="2 2"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l3 3 5-6"/>',
  timeline: '<path d="M3.5 12h17"/><circle cx="7" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="17" cy="12" r="1.8"/><path d="M7 7v3M17 7v3M12 14v3"/>',
  family_tree: '<rect x="9" y="3.5" width="6" height="4.5" rx="1"/><rect x="3.5" y="16" width="6" height="4.5" rx="1"/><rect x="14.5" y="16" width="6" height="4.5" rx="1"/><path d="M12 8v4M6.5 16v-4h11v4"/>',
  sequence: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M5 5v3M4 17h2.2L4 19.5h2.5M4.2 11a1 1 0 011.8.6c0 .9-2 1.6-2 2.4h2"/>',
  categorizer: '<rect x="3.5" y="5" width="7.5" height="14" rx="1.5"/><rect x="13" y="5" width="7.5" height="14" rx="1.5"/><path d="M6 9h2.5M6 12.5h2.5M15.5 9h2.5"/>',
  flowchart: '<rect x="8.5" y="3.5" width="7" height="4.5" rx="1"/><path d="M12 8v3"/><path d="M12 11l4 3-4 3-4-3z"/><path d="M12 17v3.5"/>',
  match_pictures: '<rect x="3.5" y="5" width="7" height="6" rx="1.2"/><path d="M14 6.5h6.5M14 17.5h6.5"/><rect x="3.5" y="14" width="7" height="6" rx="1.2"/><path d="M10.5 8l3.5 9.5M10.5 17l3.5-10.5"/>',
  match_translations: '<path d="M4 6.5h6M4 17.5h6M14 6.5h6M14 17.5h6"/><path d="M10 6.5l4 11M10 17.5l4-11"/>',
  choice: '<circle cx="6.5" cy="7" r="2.3"/><circle cx="6.5" cy="17" r="2.3"/><circle cx="6.5" cy="17" r=".8" fill="currentColor"/><path d="M11.5 7H20M11.5 17H20"/>'
};
export const kindIcon = type => KIND_PATHS[type] ? `<span class="kind-icon">${lineIcon(KIND_PATHS[type])}</span>` : "";
export const statusChip = (status, labels) => `<span class="chip st-${esc(status)}">${esc(labels[status] ?? status)}</span>`;

export function debounce(fn, ms) {
  let t, waiting = null;
  const run = (...args) => { clearTimeout(t); waiting = args; t = setTimeout(() => { waiting = null; fn(...args); }, ms); };
  run.flush = (...args) => { clearTimeout(t); waiting = null; return fn(...args); };
  // Run now only if a call is still waiting (with its own arguments); otherwise do nothing.
  run.flushPending = () => { if (!waiting) return; const args = waiting; clearTimeout(t); waiting = null; return fn(...args); };
  return run;
}
