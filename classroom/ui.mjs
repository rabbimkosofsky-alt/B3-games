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
export const statusChip = (status, labels) => `<span class="chip st-${esc(status)}">${esc(labels[status] ?? status)}</span>`;

export function debounce(fn, ms) {
  let t, waiting = null;
  const run = (...args) => { clearTimeout(t); waiting = args; t = setTimeout(() => { waiting = null; fn(...args); }, ms); };
  run.flush = (...args) => { clearTimeout(t); waiting = null; return fn(...args); };
  // Run now only if a call is still waiting (with its own arguments); otherwise do nothing.
  run.flushPending = () => { if (!waiting) return; const args = waiting; clearTimeout(t); waiting = null; return fn(...args); };
  return run;
}
