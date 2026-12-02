// Pure Classroom rules (no browser, no data access) so they can be tested with node --test.

export const STATUS_LABELS = Object.freeze({
  assigned: "Not started",
  in_progress: "In progress",
  turned_in: "Turned in",
  returned_marked: "Returned with mark",
  corrections: "Sent back for corrections"
});

// Which actions move a submission from one status to the next.
const TRANSITIONS = {
  save: {assigned: "in_progress", in_progress: "in_progress", corrections: "corrections"},
  turn_in: {assigned: "turned_in", in_progress: "turned_in", corrections: "turned_in"},
  return_marked: {turned_in: "returned_marked", returned_marked: "returned_marked", corrections: "returned_marked"},
  return_corrections: {turned_in: "corrections", returned_marked: "corrections"}
};

export function transition(status, action) {
  const next = TRANSITIONS[action]?.[status];
  if (!next) throw new Error(`Cannot ${action.replace(/_/g, " ")} work that is "${STATUS_LABELS[status] ?? status}".`);
  return next;
}
export const studentCanEdit = status => status in TRANSITIONS.save;
// "Completed" on a library thumbnail: the student turned it in (and it was not sent back).
export const isComplete = status => status === "turned_in" || status === "returned_marked";

export function libraryCard(assignment, givens, submissions) {
  const mine = givens.filter(g => g.assignment_id === assignment.id);
  const ids = new Set(mine.map(g => g.id));
  const subs = submissions.filter(s => ids.has(s.class_assignment_id));
  const last = mine.map(g => g.assigned_at).sort().at(-1) ?? null;
  return {given: mine.length > 0, timesGiven: mine.length, lastAssigned: last,
    completed: subs.filter(s => isComplete(s.status)).length, total: subs.length,
    toReview: subs.filter(s => s.status === "turned_in").length, marks: marksSummary(subs)};
}

// Marks of one assignment, for the library card: the teacher's mark when there is one, otherwise the automatic score
// of work that was turned in. A mark like "95" or "95%" counts toward the average; "A" or "Excellent" is listed only.
export function marksSummary(subs) {
  const num = v => { const n = Number(String(v ?? "").trim().replace(/%$/, "")); return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : null; };
  const rows = subs.map(s => ({student_id: s.student_id, status: s.status, mark: s.mark ? String(s.mark) : null,
    auto: isComplete(s.status) && Number.isFinite(s.auto_score) ? Math.round(s.auto_score) : null}));
  const values = rows.map(r => r.mark != null ? num(r.mark) : r.auto).filter(v => v != null);
  return {rows, marked: rows.filter(r => r.mark != null).length, toMark: rows.filter(r => r.status === "turned_in" && r.mark == null).length,
    average: values.length ? Math.round(values.reduce((x, y) => x + y, 0) / values.length) : null, counted: values.length};
}

export function recentlyAssigned(givens, limit = 6) {
  return givens.slice().sort((a, b) => b.assigned_at.localeCompare(a.assigned_at)).slice(0, limit);
}

export function folderChildren(folders, parentId = null) {
  return folders.filter(f => (f.parent_id ?? null) === (parentId ?? null)).sort((a, b) => a.name.localeCompare(b.name));
}
export function folderPath(folders, id) {
  const path = [], seen = new Set();
  let cur = folders.find(f => f.id === id);
  while (cur && !seen.has(cur.id)) { seen.add(cur.id); path.unshift(cur); cur = folders.find(f => f.id === cur.parent_id); }
  return path;
}
// A folder cannot move inside itself or one of its own subfolders.
export function canMoveFolder(folders, id, newParentId) {
  if (!newParentId) return true;
  return !folderPath(folders, newParentId).some(f => f.id === id);
}

export function cleanName(name, max = 80) {
  const out = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!out) throw new Error("Give it a name.");
  if (out.length > max) throw new Error(`Keep the name under ${max} characters.`);
  return out;
}

// Due date is optional. Accepts "", null, a yyyy-mm-dd string or an ISO date; returns ISO (end of that day) or null.
export function parseDue(value) {
  if (value == null || value === "") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59) : new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error("That due date is not a date.");
  return d.toISOString();
}

export function dueLabel(dueAt, now = new Date()) {
  if (!dueAt) return "No due date";
  const due = new Date(dueAt), days = Math.round((due - now) / 864e5);
  const date = due.toLocaleDateString("en-US", {weekday: "short", month: "short", day: "numeric"});
  if (due < now) return `Was due ${date}`;
  return days === 0 ? `Due today` : days === 1 ? `Due tomorrow` : `Due ${date}`;
}

export function relativeTime(iso, now = new Date()) {
  if (!iso) return "never";
  const s = Math.round((now - new Date(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString("en-US", {month: "short", day: "numeric"});
}

export const SOURCE_KINDS = Object.freeze({
  pdf: "PDF", image: "Image", blank: "Blank whiteboard", pptx: "PowerPoint (converted to PDF)", text: "Chumash / Mishnayos / Gemara text", none: "No material (questions and activities only)"
});
export function sourceKindFromFile(name = "", type = "") {
  const ext = name.toLowerCase().split(".").pop();
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (type.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return "image";
  if (["ppt", "pptx"].includes(ext) || type.includes("presentation")) return "pptx";
  return null;
}
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
