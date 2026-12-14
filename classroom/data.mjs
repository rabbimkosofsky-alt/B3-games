// The ONE place the Classroom reads and writes data.
// Views call these functions; only an adapter talks to storage. Today the adapter is the fictional
// in-browser one (adapters/memory.mjs). The backend will be B3's Firebase and My files (decided Dec 2, 2026; the earlier Supabase draft is in school-classroom PR #8).
// Every function takes the viewer (a profile row) and checks what that role may see or change. These checks
// mirror the planned Supabase row-level security; the backend must enforce them independently.
import {normalizeTranslation, wordList} from "./texts.mjs";
import {gradeAll, suggestTrope, answerSig} from "./worktypes/core.mjs";
import {masteryBank, pickQuiz, hash} from "./worktypes/advanced.mjs";
import {defaultPermissions, cleanPermissions, allowed, cleanPoint, cleanWords, pushTranslations, LIMITS} from "./live.mjs";
import {transition, studentCanEdit, libraryCard, recentlyAssigned, cleanName, parseDue, canMoveFolder, MAX_UPLOAD_BYTES, gradebook} from "./model.mjs";

export class AccessError extends Error {}
// What a template keeps of an item's settings (no passage-specific answers).
function templateConfig(type, config = {}) {
  const c = structuredClone(config);
  if (type === "select") c.questions = (c.questions ?? []).map(q => ({id: q.id, prompt: q.prompt, ...(q.easy ? {easy: true} : {})}));
  if (type === "wordbox") c.words = [];
  if (type === "amdat") c.rows = (c.rows ?? []).map(r => ({label: r.label ?? ""}));
  return c;
}
const deny = (msg = "This fictional account is not allowed to do that.") => { throw new AccessError(msg); };

// texts: {catalog(), get(id)} — the imported Chumash / Mishnayos / Gemara (bundled JSON today; a Supabase table later).
export function createData(adapter, {now = () => new Date(), texts = {catalog: async () => [], get: async () => null}} = {}) {
  const iso = () => now().toISOString();
  const urlCache = new Map();
  const role = v => v?.role;
  const needTeacher = v => { if (role(v) !== "teacher") deny(role(v) === "admin" ? "The principal view is read-only." : undefined); };
  const canRead = v => ["admin", "teacher", "student"].includes(role(v)) || deny();

  async function ownAssignment(v, id) {
    needTeacher(v);
    const a = await adapter.get("assignments", id);
    if (!a || a.teacher_id !== v.id) deny("That assignment is not in your library.");
    return a;
  }
  async function teacherClass(v, classId) {
    const c = await adapter.get("classes", classId);
    if (!c || c.teacher_id !== v.id) deny("That class is not yours.");
    return c;
  }
  // Load a submission with everything around it, checking the viewer may see it.
  async function work(v, submissionId) {
    canRead(v);
    const submission = await adapter.get("submissions", submissionId);
    if (!submission) deny("That work was not found.");
    const given = await adapter.get("class_assignments", submission.class_assignment_id);
    if (role(v) === "student" && submission.student_id !== v.id) deny();
    if (role(v) === "teacher" && given.teacher_id !== v.id) deny();
    const [assignment, student, klass] = await Promise.all([adapter.get("assignments", given.assignment_id),
      adapter.get("profiles", submission.student_id), adapter.get("classes", given.class_id)]);
    // Answer keys never go to a student. (Supabase: keep keys in a table students cannot select.)
    if (role(v) === "student") assignment.items = (assignment.items ?? []).map(({key, ...rest}) => rest);
    return {submission, given, assignment, student, class: klass};
  }
  async function ownLive(v, id) {
    needTeacher(v);
    const s = await adapter.get("live_sessions", id);
    if (!s || s.teacher_id !== v.id) deny("That live class is not yours.");
    if (s.status !== "open") deny("That live class has ended.");
    return s;
  }
  async function studentLive(v, id) {
    if (role(v) !== "student") deny();
    const s = await adapter.get("live_sessions", id);
    if (!s || s.class_id !== v.class_id) deny("That live class is not for your class.");
    if (s.status !== "open") deny("That live class has ended.");
    return s;
  }
  async function teacherGivens(v, teacherId) {
    if (role(v) === "teacher") return adapter.select("class_assignments", {teacher_id: v.id});
    if (role(v) === "admin") return adapter.select("class_assignments", teacherId ? {teacher_id: teacherId} : {});
    return deny();
  }

  const api = {
    adapter,
    subscribe: (table, cb) => adapter.subscribe(table, cb),
    reset: () => adapter.reset(),

    // ---------- people and classes ----------
    profile: id => adapter.get("profiles", id),
    async teachers(v) { canRead(v); return adapter.select("profiles", {role: "teacher"}, {order: "display_name"}); },
    async classesFor(v, teacherId) {
      canRead(v);
      if (role(v) === "student") return adapter.select("classes", {id: v.class_id});
      if (role(v) === "teacher") return adapter.select("classes", {teacher_id: v.id}, {order: "name"});
      return adapter.select("classes", teacherId ? {teacher_id: teacherId} : {}, {order: "name"});
    },
    async studentsIn(v, classId) {
      if (role(v) === "teacher") await teacherClass(v, classId);
      else if (role(v) !== "admin") deny();
      return adapter.select("profiles", {role: "student", class_id: classId}, {order: "id"});
    },

    // ---------- home ----------
    async recentlyAssigned(v, {limit = 6, teacherId} = {}) {
      canRead(v);
      const givens = role(v) === "student"
        ? await adapter.select("class_assignments", {class_id: v.class_id})
        : await teacherGivens(v, teacherId);
      const recent = recentlyAssigned(givens, limit);
      const ids = recent.map(g => g.id);
      const subs = ids.length ? await adapter.select("submissions", {class_assignment_id: ids}) : [];
      return Promise.all(recent.map(async given => {
        const mine = subs.filter(s => s.class_assignment_id === given.id);
        return {given, assignment: await adapter.get("assignments", given.assignment_id), class: await adapter.get("classes", given.class_id),
          stats: libraryCard({id: given.assignment_id}, [given], mine),
          submission: role(v) === "student" ? mine.find(s => s.student_id === v.id) ?? null : null};
      }));
    },
    async inbox(v, teacherId) {
      canRead(v);
      const who = role(v) === "admin" ? teacherId : v.id;
      if (!who) return [];
      const [incoming, outgoing] = await Promise.all([adapter.select("messages", {to_id: who}), adapter.select("messages", {from_id: who})]);
      const list = [...incoming, ...outgoing].sort((a, b) => b.created_at.localeCompare(a.created_at));
      return Promise.all(list.map(async m => ({...m, from: await adapter.get("profiles", m.from_id), to: await adapter.get("profiles", m.to_id)})));
    },
    async sendMessage(v, {to_id, body}) {
      const text = String(body ?? "").trim();
      if (!text) throw new Error("Write a message first.");
      if (text.length > 1000) throw new Error("Keep messages under 1000 characters.");
      if (role(v) === "student") {
        const c = await adapter.get("classes", v.class_id);
        if (!c || c.teacher_id !== to_id) deny("Students can message their own teacher.");
      } else if (role(v) === "teacher") {
        const s = await adapter.get("profiles", to_id);
        const c = s && await adapter.get("classes", s.class_id);
        if (!c || c.teacher_id !== v.id) deny("Teachers can message students in their own classes.");
      } else deny("The principal view is read-only.");
      return adapter.insert("messages", {from_id: v.id, to_id, body: text, created_at: iso(), read_at: null});
    },
    async markRead(v, id) {
      const m = await adapter.get("messages", id);
      if (!m || m.to_id !== v.id) deny();
      return m.read_at ? m : adapter.update("messages", id, {read_at: iso()});
    },
    async teacherOf(v) {
      if (role(v) !== "student") return null;
      const c = await adapter.get("classes", v.class_id);
      return c && adapter.get("profiles", c.teacher_id);
    },

    // ---------- library ----------
    async folders(v, teacherId) {
      canRead(v); if (role(v) === "student") deny();
      return adapter.select("folders", {teacher_id: role(v) === "teacher" ? v.id : teacherId}, {order: "name"});
    },
    async createFolder(v, {name, parent_id = null}) {
      needTeacher(v);
      if (parent_id) { const p = await adapter.get("folders", parent_id); if (!p || p.teacher_id !== v.id) deny(); }
      return adapter.insert("folders", {teacher_id: v.id, parent_id, name: cleanName(name)});
    },
    async renameFolder(v, id, name) {
      needTeacher(v); const f = await adapter.get("folders", id); if (!f || f.teacher_id !== v.id) deny();
      return adapter.update("folders", id, {name: cleanName(name)});
    },
    async moveFolder(v, id, parent_id) {
      needTeacher(v); const all = await adapter.select("folders", {teacher_id: v.id});
      if (!all.some(f => f.id === id) || (parent_id && !all.some(f => f.id === parent_id))) deny();
      if (!canMoveFolder(all, id, parent_id)) throw new Error("A folder cannot go inside itself.");
      return adapter.update("folders", id, {parent_id: parent_id || null});
    },
    async deleteFolder(v, id) {
      needTeacher(v); const f = await adapter.get("folders", id); if (!f || f.teacher_id !== v.id) deny();
      const [kids, items] = await Promise.all([adapter.select("folders", {parent_id: id}), adapter.select("assignments", {folder_id: id})]);
      if (kids.length || items.length) throw new Error("Empty the folder first (move or delete what is inside).");
      return adapter.remove("folders", id);
    },
    // One library level: the folder's assignments with thumbnail status.
    async library(v, {teacherId, folderId = null} = {}) {
      canRead(v); if (role(v) === "student") deny();
      const tid = role(v) === "teacher" ? v.id : teacherId;
      const [assignments, givens] = await Promise.all([adapter.select("assignments", {teacher_id: tid}, {order: "updated_at", desc: true}),
        adapter.select("class_assignments", {teacher_id: tid})]);
      const subs = givens.length ? await adapter.select("submissions", {class_assignment_id: givens.map(g => g.id)}) : [];
      const here = folderId === "all" ? assignments : assignments.filter(a => (a.folder_id ?? null) === (folderId ?? null));
      // Student names for the marks on each card.
      const ids = [...new Set(subs.map(s => s.student_id))];
      const names = new Map((ids.length ? await adapter.select("profiles", {id: ids}) : []).map(p => [p.id, p.display_name]));
      return here.map(a => { const card = libraryCard(a, givens, subs); card.marks.rows.forEach(r => { r.name = names.get(r.student_id) ?? "Student"; });
        return {assignment: a, card, givens: givens.filter(g => g.assignment_id === a.id).sort((x, y) => y.assigned_at.localeCompare(x.assigned_at))}; });
    },
    async getAssignment(v, id) {
      canRead(v);
      const a = await adapter.get("assignments", id);
      if (!a) deny("That assignment was not found.");
      if (role(v) === "teacher" && a.teacher_id !== v.id) deny();
      if (role(v) === "student") deny();
      return a;
    },
    async saveAssignment(v, draft) {
      needTeacher(v);
      const fields = {title: cleanName(draft.title || "Untitled assignment", 120), folder_id: draft.folder_id ?? null, source: draft.source ?? {kind: "blank"},
        instructions: String(draft.instructions ?? "").slice(0, 2000), teacher_marks: draft.teacher_marks ?? [], items: draft.items ?? [],
        layout: draft.layout === "side" ? "side" : "below", token_value: Math.max(0, Math.min(100, Math.round(+draft.token_value || 0))),
        draft: !!draft.draft, settings: draft.settings ?? {}, material: draft.material === true, updated_at: iso()};
      if (fields.folder_id) { const f = await adapter.get("folders", fields.folder_id); if (!f || f.teacher_id !== v.id) deny(); }
      if (draft.id && await adapter.get("assignments", draft.id)) { await ownAssignment(v, draft.id); return adapter.update("assignments", draft.id, fields); }
      return adapter.insert("assignments", {...fields, id: draft.id, teacher_id: v.id, created_at: iso()});
    },
    async moveAssignment(v, id, folder_id) { const a = await ownAssignment(v, id); return api.saveAssignment(v, {...a, folder_id}); },
    async deleteAssignment(v, id) {
      await ownAssignment(v, id);
      if ((await adapter.select("class_assignments", {assignment_id: id})).length) throw new Error("This assignment was already given, so it stays in the library.");
      return adapter.remove("assignments", id);
    },

    // ---------- files (Supabase Storage later) ----------
    async uploadFile(v, {name, type, blob}) {
      needTeacher(v);
      if (!blob || blob.size > MAX_UPLOAD_BYTES) throw new Error("Files up to 25 MB can be uploaded.");
      const row = await adapter.insert("files", {owner_id: v.id, name: String(name).slice(0, 200), mime: type, size: blob.size, created_at: iso()});
      await adapter.putFile(row.id, blob);
      return row;
    },
    async fileUrl(id) {
      if (urlCache.has(id)) return urlCache.get(id);
      const row = await adapter.get("files", id);
      if (!row) return null;
      let url = row.url ?? null;
      if (!url && adapter.fileUrl) url = await adapter.fileUrl(id); // Supabase: signed URL
      if (!url) { const blob = await adapter.fileBlob(id); url = blob && globalThis.URL?.createObjectURL ? URL.createObjectURL(blob) : null; }
      if (url) urlCache.set(id, url);
      return url;
    },
    fileRow: id => adapter.get("files", id),

    // ---------- assigning ----------
    async assign(v, {assignment_id, class_id, due_at}) {
      const a = await ownAssignment(v, assignment_id);
      await teacherClass(v, class_id);
      if (a.draft) await adapter.update("assignments", a.id, {draft: false});
      const given = await adapter.insert("class_assignments", {assignment_id, class_id, teacher_id: v.id, assigned_at: iso(), due_at: parseDue(due_at)});
      // The whole class gets it: one submission per student.
      const students = await adapter.select("profiles", {role: "student", class_id});
      for (const s of students) await adapter.insert("submissions", {class_assignment_id: given.id, student_id: s.id, status: "assigned",
        marks: [], answers: {}, mark: null, auto_score: null, turned_in_at: null, returned_at: null, updated_at: iso()});
      return given;
    },
    // The class and its marks (the Marks tab): every assignment given to the class, every student's mark.
    async gradebook(v, classId) {
      canRead(v); if (role(v) === "student") deny();
      const klass = await adapter.get("classes", classId); if (!klass) deny("That class was not found.");
      if (role(v) === "teacher" && klass.teacher_id !== v.id) deny();
      const tid = klass.teacher_id;
      const [givens, students, assignments, folders] = await Promise.all([adapter.select("class_assignments", {class_id: classId, teacher_id: tid}),
        adapter.select("profiles", {role: "student", class_id: classId}, {order: "id"}), adapter.select("assignments", {teacher_id: tid}), adapter.select("folders", {teacher_id: tid})]);
      const submissions = givens.length ? await adapter.select("submissions", {class_assignment_id: givens.map(g => g.id)}) : [];
      return {class: klass, ...gradebook({students, givens, assignments, submissions, folders})};
    },
    async givenDetail(v, id) {
      canRead(v); if (role(v) === "student") deny();
      const given = await adapter.get("class_assignments", id);
      if (!given || (role(v) === "teacher" && given.teacher_id !== v.id)) deny();
      const [assignment, klass, subs, students] = await Promise.all([adapter.get("assignments", given.assignment_id), adapter.get("classes", given.class_id),
        adapter.select("submissions", {class_assignment_id: id}), adapter.select("profiles", {role: "student", class_id: given.class_id}, {order: "id"})]);
      return {given, assignment, class: klass, rows: students.map(student => ({student, submission: subs.find(s => s.student_id === student.id) ?? null}))};
    },

    // ---------- student work ----------
    async studentHome(v) {
      if (role(v) !== "student") deny();
      const subs = await adapter.select("submissions", {student_id: v.id});
      const rows = await Promise.all(subs.map(async submission => {
        const given = await adapter.get("class_assignments", submission.class_assignment_id);
        return {submission, given, assignment: await adapter.get("assignments", given.assignment_id)};
      }));
      return rows.sort((a, b) => b.given.assigned_at.localeCompare(a.given.assigned_at));
    },
    work,
    async saveWork(v, id, {marks, answers}) {
      const w = await work(v, id);
      if (role(v) !== "student") deny("Only the student edits his own work.");
      if (!studentCanEdit(w.submission.status)) throw new Error("This work was turned in. Wait for your teacher to return it.");
      const patch = {status: transition(w.submission.status, "save"), updated_at: iso()};
      if (marks) patch.marks = marks.slice(0, 2000);
      if (answers) patch.answers = answers;
      return adapter.update("submissions", id, patch);
    },
    async turnIn(v, id) {
      const w = await work(v, id);
      if (role(v) !== "student") deny();
      // Automatic grading against the teacher's key (server-side in Supabase: an Edge Function or database function).
      const full = await adapter.get("assignments", w.given.assignment_id);
      const grade = gradeAll(full.items ?? [], w.submission.answers ?? {}, w.submission.overrides ?? {});
      return adapter.update("submissions", id, {status: transition(w.submission.status, "turn_in"), turned_in_at: iso(), updated_at: iso(),
        grade, auto_score: grade.percent});
    },
    // mode "marked": return with a mark. mode "corrections": send back to keep working or fix mistakes.
    async returnWork(v, id, {mode, mark = null}) {
      const w = await work(v, id); needTeacher(v);
      const action = mode === "corrections" ? "return_corrections" : "return_marked";
      const m = String(mark ?? "").trim().slice(0, 20);
      if (action === "return_marked" && !m) throw new Error("Give a mark before returning it with a mark.");
      const patch = {status: transition(w.submission.status, action), returned_at: iso(), updated_at: iso()};
      if (m) patch.mark = m;
      patch.grade = gradeAll(w.assignment.items ?? [], w.submission.answers ?? {}, w.submission.overrides ?? {});
      patch.auto_score = patch.grade.percent;
      // Tokens are awarded once, when the work is complete (returned with a mark).
      if (action === "return_marked" && (w.assignment.token_value ?? 0) > 0 && !w.submission.tokens_awarded) {
        await adapter.insert("token_ledger", {student_id: w.submission.student_id, submission_id: id, amount: w.assignment.token_value,
          reason: w.assignment.title, given_by: v.id, created_at: iso()});
        patch.tokens_awarded = w.assignment.token_value;
      }
      return adapter.update("submissions", id, patch);
    },
    async setMark(v, id, mark) {
      await work(v, id); needTeacher(v);
      return adapter.update("submissions", id, {mark: String(mark ?? "").trim().slice(0, 20) || null, updated_at: iso()});
    },

    // ---------- texts and translations ----------
    async textCatalog(v) { canRead(v); return texts.catalog(); },
    // Sefarim and masechtos with their perakim (and amudim), for the text picker.
    async textBooks(v) { canRead(v); return texts.books ? texts.books() : []; },
    // The letters of every pasuk / line, for finding a worksheet's passage (smart import).
    async textSearch(v) { canRead(v); return texts.search ? texts.search() : []; },
    // A text with its built-in translation plus the translations the teacher loaded or edited.
    // Students see their own teacher's translations (an assignment may use one).
    async text(v, id, {teacherId} = {}) {
      canRead(v);
      const t = await texts.get(id);
      if (!t) throw new Error("That text is not in the library.");
      const owner = role(v) === "teacher" ? v.id : role(v) === "student" ? (await adapter.get("classes", v.class_id))?.teacher_id : teacherId;
      const own = owner ? await adapter.select("translations", {text_id: id, owner_id: owner}, {order: "created_at"}) : [];
      return {...t, translations: [...t.translations.map(x => ({...x, builtin: true})), ...own]};
    },
    async saveTranslation(v, input) {
      needTeacher(v);
      const t = await texts.get(input.text_id);
      if (!t) throw new Error("That text is not in the library.");
      const clean = normalizeTranslation(input, t.segments.length);
      if (input.id) {
        const old = await adapter.get("translations", input.id);
        if (!old || old.owner_id !== v.id) deny("You can only edit your own copy. Edit the original to make your own copy.");
        return adapter.update("translations", input.id, {...clean, updated_at: iso()});
      }
      return adapter.insert("translations", {...clean, text_id: t.id, owner_id: v.id, created_at: iso(), updated_at: iso()});
    },
    async deleteTranslation(v, id) {
      needTeacher(v); const old = await adapter.get("translations", id);
      if (!old || old.owner_id !== v.id) deny();
      return adapter.remove("translations", id);
    },

    // ---------- grading overrides ----------
    // overrides: {itemId: points}; an empty value clears that item's override.
    async setOverrides(v, id, overrides) {
      const w = await work(v, id); needTeacher(v);
      const clean = Object.fromEntries(Object.entries({...(w.submission.overrides ?? {}), ...overrides})
        .filter(([, x]) => x !== "" && x != null && Number.isFinite(+x)).map(([k, x]) => [k, +x]));
      const grade = gradeAll(w.assignment.items ?? [], w.submission.answers ?? {}, clean);
      return adapter.update("submissions", id, {overrides: clean, grade, auto_score: grade.percent, updated_at: iso()});
    },

    // The teacher's mark for one answer to a question (sig: answerSig of that answer): every student with the same answer
    // gets it, now and later. An empty value clears it. Those students' own points for the question give way to it.
    async setVerdict(v, assignmentId, itemId, sig, points) {
      const a = await ownAssignment(v, assignmentId);
      const items = (a.items ?? []).map(it => {
        if (it.id !== itemId) return it;
        const verdicts = {...(it.verdicts ?? {})};
        if (points === "" || points == null || !Number.isFinite(+points)) delete verdicts[sig]; else verdicts[sig] = +points;
        return {...it, verdicts};
      });
      const updated = await adapter.update("assignments", assignmentId, {items, updated_at: iso()});
      const item = items.find(it => it.id === itemId);
      const givens = await adapter.select("class_assignments", {assignment_id: assignmentId});
      const subs = givens.length ? await adapter.select("submissions", {class_assignment_id: givens.map(g => g.id)}) : [];
      for (const s of subs) {
        if (s.status === "assigned") continue;
        const overrides = {...(s.overrides ?? {})};
        if (answerSig(item, s.answers?.[itemId]) === sig) delete overrides[itemId];
        const grade = gradeAll(items, s.answers ?? {}, overrides);
        await adapter.update("submissions", s.id, {overrides, grade, auto_score: grade.percent, updated_at: iso()});
      }
      return updated;
    },

    // ---------- tokens (to connect with tokens.sols.tools later) ----------
    async tokens(v, studentId) {
      canRead(v);
      const sid = role(v) === "student" ? v.id : studentId;
      if (role(v) === "teacher") { const s = await adapter.get("profiles", sid); const c = s && await adapter.get("classes", s.class_id); if (!c || c.teacher_id !== v.id) deny(); }
      const rows = await adapter.select("token_ledger", {student_id: sid}, {order: "created_at", desc: true});
      return {total: rows.reduce((t, r) => t + r.amount, 0), rows};
    },

    // ---------- comments on student work (text or voice note) ----------
    async comments(v, submissionId) {
      await work(v, submissionId);
      const list = await adapter.select("comments", {submission_id: submissionId}, {order: "created_at"});
      return Promise.all(list.map(async c => ({...c, author: await adapter.get("profiles", c.author_id)})));
    },
    async addComment(v, submissionId, {body = "", audio = null, duration = null}) {
      await work(v, submissionId); needTeacher(v);
      const text = String(body).trim().slice(0, 2000);
      if (!text && !audio) throw new Error("Write a comment or record a voice note.");
      let audio_file_id = null;
      if (audio) {
        if (audio.size > 10 * 1024 * 1024) throw new Error("Voice notes up to 10 MB.");
        const row = await adapter.insert("files", {owner_id: v.id, name: "voice-note.webm", mime: audio.type || "audio/webm", size: audio.size, created_at: iso()});
        await adapter.putFile(row.id, audio); audio_file_id = row.id;
      }
      return adapter.insert("comments", {submission_id: submissionId, author_id: v.id, kind: audio ? "voice" : "text", body: text, audio_file_id,
        duration: duration ? Math.round(duration) : null, created_at: iso()});
    },
    async deleteComment(v, id) {
      const c = await adapter.get("comments", id);
      if (!c || c.author_id !== v.id) deny();
      return adapter.remove("comments", id);
    },

    // ---------- templates ----------
    async templates(v, teacherId) {
      canRead(v); if (role(v) === "student") deny();
      return adapter.select("templates", {teacher_id: role(v) === "teacher" ? v.id : teacherId}, {order: "name"});
    },
    // A template keeps the kinds of questions and their settings, not answers tied to one passage.
    async saveTemplate(v, {name, assignment}) {
      needTeacher(v);
      const items = (assignment.items ?? []).map(({type, prompt, config}) => ({type, prompt, config: templateConfig(type, config)}));
      if (!items.length) throw new Error("Add at least one question before saving a template.");
      return adapter.insert("templates", {teacher_id: v.id, name: cleanName(name), items, layout: assignment.layout ?? "below",
        token_value: Math.max(0, Math.min(100, Math.round(+assignment.token_value || 0))), instructions: assignment.instructions ?? "", created_at: iso()});
    },
    async deleteTemplate(v, id) { needTeacher(v); const t = await adapter.get("templates", id); if (!t || t.teacher_id !== v.id) deny(); return adapter.remove("templates", id); },
    // Apply a template to a text selection: a finished assignment (trope keys filled in from the trope marks).
    async applyTemplate(v, templateId, source, {title, folder_id = null} = {}) {
      needTeacher(v);
      const tpl = await adapter.get("templates", templateId);
      if (!tpl || tpl.teacher_id !== v.id) deny();
      const text = source?.kind === "text" ? await texts.get(source.text_id) : null;
      const from = source?.from ?? 0, to = source?.to ?? (text ? text.segments.length - 1 : 0);
      const items = tpl.items.map((it, n) => {
        const config = structuredClone(it.config ?? {});
        let key = {spans: []};
        if (it.type === "wordbox") { config.words = []; key = {boxes: []}; }
        if (it.type === "amdat") { if (text) config.header = text.heTitle; key = {cells: (config.rows ?? []).map(() => [{}, {}, {}, {}])}; }
        if (it.type === "trope") { const sg = text ? suggestTrope(wordList(text, from, to), config) : {stops: [], groups: []}; key = {stops: sg.stops, groups: sg.groups}; }
        if (it.type === "typed") key = {answer: "", keywords: ""};
        if (it.type === "rashi" && text) { const r = text.commentaries.find(c => c.name === "Rashi"); config.comment = Math.max(0, r ? r.items.findIndex(c => c.segment >= from && c.segment <= to) : 0); }
        return {id: "i" + Math.random().toString(36).slice(2, 10) + n, type: it.type, prompt: it.prompt ?? "", config, key};
      });
      return api.saveAssignment(v, {title: title || (tpl.name + (text ? " · " + text.title : "")), folder_id, source, items, layout: tpl.layout,
        token_value: tpl.token_value, instructions: tpl.instructions, draft: true, settings: {template_id: tpl.id}});
    },

    // ---------- mastery practice (after the work is turned in) ----------
    // The quiz and its answers stay on the server side (table mastery_quizzes, which students cannot read); the student gets the questions only.
    async masteryQuiz(v, submissionId) {
      const w = await work(v, submissionId);
      if (role(v) !== "student") deny();
      if (!["turned_in", "returned_marked"].includes(w.submission.status)) throw new Error("Mastery practice opens after you turn in your work.");
      const full = await adapter.get("assignments", w.given.assignment_id);
      const text = full.source?.kind === "text" ? await texts.get(full.source.text_id) : null;
      const quiz = pickQuiz(masteryBank(full.items ?? [], text), 8, hash(submissionId) + (w.submission.mastery?.attempts ?? 0));
      const row = {questions: quiz, created_at: iso()};
      if (await adapter.get("mastery_quizzes", submissionId)) await adapter.update("mastery_quizzes", submissionId, row);
      else await adapter.insert("mastery_quizzes", {id: submissionId, ...row});
      return {questions: quiz.map(({answer, ...q}) => q)};
    },
    async checkMastery(v, submissionId, responses = {}) {
      const w = await work(v, submissionId);
      if (role(v) !== "student") deny();
      const quiz = await adapter.get("mastery_quizzes", submissionId);
      if (!quiz) throw new Error("Start a mastery quiz first.");
      const results = quiz.questions.map(q => ({id: q.id, correct: responses[q.id] === q.answer, answer: q.answer}));
      const score = results.filter(r => r.correct).length, total = results.length;
      const prev = w.submission.mastery ?? {};
      const mastery = {score, total, attempts: (prev.attempts ?? 0) + 1, best: Math.max(prev.best ?? 0, total ? Math.round(score / total * 100) : 0), at: iso()};
      await adapter.update("submissions", submissionId, {mastery});
      await adapter.remove("mastery_quizzes", submissionId);
      return {results, score, total, mastery};
    },

    // ---------- live class whiteboard (live.mjs has the rules) ----------
    // One open session per teacher. The teacher's board (material, marks, translations filled in) and the permissions
    // are on the session; each student's own marks and selected words are on that student's participant row.
    // locked: the teacher brought the whole class to the board; students' screens stay on it until the teacher lets
    // them go or ends the class.
    async startLive(v, {class_id, title = "", locked = false} = {}) {
      needTeacher(v);
      const klass = await teacherClass(v, class_id);
      for (const s of await adapter.select("live_sessions", {teacher_id: v.id, status: "open"})) await adapter.update("live_sessions", s.id, {status: "ended", ended_at: iso()});
      return adapter.insert("live_sessions", {id: crypto.randomUUID(), teacher_id: v.id, class_id: klass.id, title: cleanName(title || `${klass.name} live class`, 120),
        status: "open", board: {source: {kind: "blank"}, marks: []}, permissions: defaultPermissions(), turn: null, locked: !!locked, started_at: iso(), updated_at: iso()});
    },
    // The open session the viewer belongs to: the teacher's own, or the student's class's.
    async liveSession(v) {
      canRead(v);
      const rows = role(v) === "teacher" ? await adapter.select("live_sessions", {teacher_id: v.id, status: "open"})
        : role(v) === "student" ? await adapter.select("live_sessions", {class_id: v.class_id, status: "open"}) : [];
      return rows.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] ?? null;
    },
    async updateLive(v, id, patch = {}) {
      const s = await ownLive(v, id);
      const next = {updated_at: iso()};
      if (patch.board) next.board = {source: patch.board.source ?? s.board.source, marks: (patch.board.marks ?? s.board.marks ?? []).slice(0, 600)};
      if (patch.permissions) next.permissions = cleanPermissions(patch.permissions);
      if ("turn" in patch) {
        if (patch.turn?.student_id) { const st = await adapter.get("profiles", patch.turn.student_id); if (!st || st.class_id !== s.class_id) deny("That student is not in this class."); next.turn = {student_id: st.id, at: iso()}; }
        else next.turn = null;
      }
      if (patch.title != null) next.title = cleanName(patch.title, 120);
      if ("locked" in patch) next.locked = !!patch.locked;
      return adapter.update("live_sessions", id, next);
    },
    async endLive(v, id) { await ownLive(v, id); return adapter.update("live_sessions", id, {status: "ended", ended_at: iso(), turn: null, locked: false}); },
    // Everyone in the class sees everyone's marks and selected words on the board (as in Class Pointer).
    async liveRows(v, id) {
      canRead(v);
      const s = await adapter.get("live_sessions", id);
      if (!s) deny("That live class has ended.");
      if (role(v) === "teacher" && s.teacher_id !== v.id) deny();
      if (role(v) === "student" && s.class_id !== v.class_id) deny();
      return adapter.select("live_participants", {session_id: id});
    },
    async joinLive(v, id) {
      const s = await studentLive(v, id);
      const rowId = `${s.id}:${v.id}`, row = await adapter.get("live_participants", rowId);
      if (row) return adapter.update("live_participants", rowId, {seen_at: iso()});
      return adapter.insert("live_participants", {id: rowId, session_id: s.id, student_id: v.id, name: v.display_name, marks: [], words: [], seen_at: iso()});
    },
    // A student saves his own drawing or selected words, only while the teacher allows it (checked here, not only in the buttons).
    async saveLiveMine(v, id, {marks, words: picked} = {}) {
      const s = await studentLive(v, id);
      const rowId = `${s.id}:${v.id}`;
      if (!(await adapter.get("live_participants", rowId))) await api.joinLive(v, id);
      const next = {seen_at: iso()};
      if (marks !== undefined) { if (!allowed(s, v.id, "draw")) deny("Your teacher has not turned on drawing for you."); next.marks = (marks ?? []).slice(0, LIMITS.marksPerStudent); }
      if (picked !== undefined) {
        if (!allowed(s, v.id, "text")) deny("Your teacher has not turned on choosing words for you.");
        const src = s.board?.source, t = src?.kind === "text" ? await texts.get(src.text_id) : null;
        next.words = cleanWords(picked, t, src?.from ?? 0, src?.to ?? (t?.segments.length ?? 1) - 1);
      }
      return adapter.update("live_participants", rowId, next);
    },
    // The teacher clears one student's marks or words (or everyone's).
    async clearLive(v, id, {studentId = null, what = "all"} = {}) {
      await ownLive(v, id);
      const rows = await adapter.select("live_participants", studentId ? {session_id: id, student_id: studentId} : {session_id: id});
      for (const r of rows) await adapter.update("live_participants", r.id, {...(what !== "words" ? {marks: []} : {}), ...(what !== "marks" ? {words: []} : {})});
      return rows.length;
    },
    // Send the translations filled in on the board into an assignment on the same text.
    async pushLiveTranslations(v, id, assignmentId, {overwrite = false} = {}) {
      const s = await ownLive(v, id);
      const a = await ownAssignment(v, assignmentId);
      const src = s.board?.source;
      if (src?.kind !== "text") throw new Error("Load a text on the board first.");
      const t = await texts.get(src.text_id);
      const out = pushTranslations(a, src, t, {overwrite});
      if (out.lines || out.fills) await adapter.update("assignments", a.id, {items: out.assignment.items, source: out.assignment.source, updated_at: iso()});
      return {lines: out.lines, fills: out.fills};
    },
    // Pointers move too often to save; they are sent to everyone on the board and checked where they arrive.
    livePoint(v, id, point) { canRead(v); const p = point ? cleanPoint(point) : null; adapter.broadcast?.(`live:${id}`, {from: v.id, name: v.display_name, ...(p ?? {gone: true}), at: Date.now()}); },
    onLivePoint(id, cb) { return adapter.onBroadcast?.(`live:${id}`, cb) ?? (() => {}); },

    // ---------- the teacher's own settings (his account): {trope_marks: [...]} ----------
    async teacherSettings(v) { needTeacher(v); return (await adapter.get("teacher_state", v.id))?.settings ?? {}; },
    async saveTeacherSettings(v, patch) {
      needTeacher(v);
      const row = await adapter.get("teacher_state", v.id), settings = {...(row?.settings ?? {}), ...patch};
      if (row) await adapter.update("teacher_state", v.id, {settings, updated_at: iso()}); else await adapter.insert("teacher_state", {id: v.id, settings, updated_at: iso()});
      return settings;
    },

    // ---------- "holds the teacher's place" ----------
    async lastPlace(v) { needTeacher(v); return (await adapter.get("teacher_state", v.id))?.last_assignment_id ?? null; },
    async setPlace(v, assignmentId) {
      needTeacher(v);
      const row = {last_assignment_id: assignmentId, updated_at: iso()};
      return (await adapter.get("teacher_state", v.id)) ? adapter.update("teacher_state", v.id, row) : adapter.insert("teacher_state", {id: v.id, ...row});
    }
  };
  return api;
}
