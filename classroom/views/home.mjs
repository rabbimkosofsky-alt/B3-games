// Classroom home: four top options, Recently assigned, and the Student messages side panel.
// Students get their own home: assignments for their class and a panel to message their teacher.
import {esc, $, $$, attempt, toast, statusChip, SOURCE_ICONS, lineIcon, ICONS} from "../ui.mjs";
import {STATUS_LABELS, dueLabel, relativeTime} from "../model.mjs";

const OPTIONS = [
  ["make", lineIcon('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>'), "Make an assignment", "Open the assignment builder"],
  ["assign", lineIcon('<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>'), "Assign an assignment", "Pick one from your library and give it to a class"],
  ["library", lineIcon('<path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 10h18"/>'), "Library", "Folders, assignments and student work"],
  ["whiteboard", lineIcon('<rect x="3.5" y="4.5" width="17" height="12" rx="1.8"/><path d="M7 12.5l3-3 2.5 2.5L17 8"/><path d="M12 16.5V20M8.5 20h7"/>'), "Whiteboard", "Draw and teach; saved to your library"]
];

export default async function home(ctx, root) {
  return ctx.viewer.role === "student" ? studentHome(ctx, root) : teacherHome(ctx, root);
}

async function teacherHome(ctx, root) {
  const {data, viewer} = ctx, ro = ctx.readOnly;
  const teacher = await data.profile(ctx.teacherId);
  root.innerHTML = `
    <div class="home-head"><h1>${ro ? `${esc(teacher.display_name)}'s classroom` : "Your classroom"}</h1>
      ${ro ? `<p class="muted">Principal view: read-only. Choose another teacher at the top.</p>` : ""}
      <button type="button" class="btn ghost msg-toggle" aria-controls="messages" aria-expanded="false">💬 Messages <span class="badge" id="unread" hidden></span></button></div>
    <nav class="options" aria-label="Classroom options">
      ${OPTIONS.filter(([id]) => !ro || id === "library").map(([id, icon, label, hint]) => `
        <a class="option" href="#/${id}" data-option="${id}"><span class="opt-icon" aria-hidden="true">${icon}</span><strong>${label}</strong><small>${hint}</small></a>`).join("")}
    </nav>
    <div class="home-grid">
      <section class="home-box" aria-labelledby="recent-title"><h2 id="recent-title">Recently assigned</h2><div id="recent" class="recent-list tiles"></div></section>
      <aside id="messages" class="messages" aria-labelledby="msg-title">
        <div class="msg-head"><h2 id="msg-title">Student messages</h2><button type="button" class="btn ghost small msg-close" aria-label="Close messages">✕</button></div>
        <div id="msg-list"></div>
      </aside>
    </div>`;

  async function drawRecent() {
    const rows = await data.recentlyAssigned(viewer, {teacherId: ctx.teacherId});
    $("#recent", root).innerHTML = rows.length ? rows.map(({given, assignment, class: c, stats}) => `
      <a class="recent recent-tile card" href="#/given/${esc(given.id)}">
        <span class="tile-top"><span class="thumb-icon" aria-hidden="true">${SOURCE_ICONS[assignment.source?.kind] ?? SOURCE_ICONS.none}</span>${stats.toReview ? `<span class="chip warn">${stats.toReview} to review</span>` : ""}</span>
        <strong>${esc(assignment.title)}</strong>
        <small>${esc(c.name)} · assigned ${relativeTime(given.assigned_at)}</small>
        <small>${esc(dueLabel(given.due_at))}</small>
        <span class="tile-progress"><span class="bar" aria-hidden="true"><span style="width:${stats.total ? Math.round(stats.completed / stats.total * 100) : 0}%"></span></span><span><b>${stats.completed}/${stats.total}</b> completed</span></span>
      </a>`).join("") : `<p class="empty">Nothing assigned yet. Use <a href="#/assign">Assign an assignment</a>.</p>`;
  }

  async function drawMessages() {
    const list = await data.inbox(viewer, ctx.teacherId);
    const unread = list.filter(m => m.to_id === ctx.teacherId && !m.read_at).length;
    const badge = $("#unread", root); badge.hidden = !unread; badge.textContent = unread;
    // Group by student so a reply goes to the right person.
    const threads = new Map();
    for (const m of list) { const other = m.from_id === ctx.teacherId ? m.to : m.from; if (!threads.has(other.id)) threads.set(other.id, {other, items: []}); threads.get(other.id).items.push(m); }
    $("#msg-list", root).innerHTML = threads.size ? [...threads.values()].map(({other, items}) => {
      const isUnread = items.some(m => m.to_id === ctx.teacherId && !m.read_at);
      return `<details class="thread${isUnread ? " unread" : ""}" data-student="${esc(other.id)}">
        <summary><strong>${esc(other.display_name)}</strong><small>${relativeTime(items[0].created_at)}</small><span class="preview">${esc(items[0].body)}</span></summary>
        <ol class="msgs">${items.slice().reverse().map(m => `<li class="${m.from_id === ctx.teacherId ? "mine" : ""}">${esc(m.body)}<small>${relativeTime(m.created_at)}</small></li>`).join("")}</ol>
        ${ro ? "" : `<form class="reply"><label class="sr" for="r-${esc(other.id)}">Reply to ${esc(other.display_name)}</label><input id="r-${esc(other.id)}" name="body" maxlength="1000" placeholder="Reply…" required><button class="btn small">Send</button></form>`}
      </details>`;
    }).join("") : `<p class="empty">No messages yet.</p>`;
    for (const d of $$("details.thread", root)) d.addEventListener("toggle", () => {
      if (!d.open || ro) return;
      const ids = list.filter(m => m.from_id === d.dataset.student && m.to_id === viewer.id && !m.read_at).map(m => m.id);
      for (const id of ids) data.markRead(viewer, id);
    });
    for (const f of $$("form.reply", root)) f.addEventListener("submit", e => {
      e.preventDefault();
      attempt(async () => { await data.sendMessage(viewer, {to_id: f.closest("details").dataset.student, body: f.elements.body.value}); toast("Sent."); }, f.querySelector("button"));
    });
  }

  const panel = $("#messages", root), toggle = $(".msg-toggle", root);
  const setOpen = open => { panel.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); };
  toggle.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  $(".msg-close", root).addEventListener("click", () => setOpen(false));

  await Promise.all([drawRecent(), drawMessages()]);
  const keepOpen = () => new Set($$("details.thread[open]", root).map(d => d.dataset.student));
  const offs = [
    data.subscribe("messages", async () => { const open = keepOpen(); await drawMessages(); for (const id of open) $(`details[data-student="${CSS.escape(id)}"]`, root)?.setAttribute("open", ""); }),
    data.subscribe("submissions", drawRecent), data.subscribe("class_assignments", drawRecent)
  ];
  return () => offs.forEach(off => off());
}

async function studentHome(ctx, root) {
  const {data, viewer} = ctx;
  const teacher = await data.teacherOf(viewer);
  root.innerHTML = `
    <div class="home-head"><h1>Hello, ${esc(viewer.display_name)} <span class="chip tokens" id="my-tokens" title="Tokens from completed assignments"></span></h1>
      <button type="button" class="btn ghost msg-toggle" aria-controls="messages" aria-expanded="false">💬 Message my teacher</button></div>
    <p class="banner live-banner" id="live-banner" hidden></p>
    <div class="home-grid">
      <section class="home-box" aria-labelledby="mine-title"><h2 id="mine-title">My assignments</h2><div id="mine" class="recent-list tiles"></div></section>
      <aside id="messages" class="messages" aria-labelledby="msg-title">
        <div class="msg-head"><h2 id="msg-title">Messages with ${esc(teacher?.display_name ?? "your teacher")}</h2><button type="button" class="btn ghost small msg-close" aria-label="Close messages">✕</button></div>
        <ol class="msgs" id="msg-list"></ol>
        <form class="reply" id="send"><label class="sr" for="msg-body">Message</label><textarea id="msg-body" name="body" rows="2" maxlength="1000" placeholder="Write to your teacher…" required></textarea><button class="btn">Send</button></form>
      </aside>
    </div>`;
  // A live class is open for this class: one tap to join.
  const drawLive = async () => {
    const live = await data.liveSession(viewer).catch(() => null), b = $("#live-banner", root);
    if (!b) return;
    b.hidden = !live;
    if (live) b.innerHTML = `<span class="live-dot">●</span> <b>${esc(teacher?.display_name ?? "Your teacher")}</b>'s live class is on. <a class="btn primary small" href="#/live">Join the live class</a>`;
  };
  drawLive();
  const offLive = data.subscribe("live_sessions", drawLive);

  async function drawMine() {
    const rows = await data.studentHome(viewer);
    $("#mine", root).innerHTML = rows.length ? rows.map(({submission: s, given, assignment}) => `
      <a class="recent recent-tile card" href="#/work/${esc(s.id)}">
        <span class="tile-top"><span class="thumb-icon" aria-hidden="true">${SOURCE_ICONS[assignment.source?.kind] ?? SOURCE_ICONS.none}</span>${statusChip(s.status, STATUS_LABELS)}</span>
        <strong>${esc(assignment.title)}</strong>
        <small>${esc(dueLabel(given.due_at))}</small>
        <small>Assigned ${relativeTime(given.assigned_at)}</small>
        ${s.status === "returned_marked" && s.mark ? `<span class="tile-progress"><span>Mark: <b class="mark">${esc(s.mark)}</b></span></span>` : ""}
      </a>`).join("") : `<p class="empty">No assignments yet.</p>`;
  }
  async function drawMsgs() {
    const list = (await data.inbox(viewer)).reverse();
    $("#msg-list", root).innerHTML = list.length ? list.map(m => `<li class="${m.from_id === viewer.id ? "mine" : ""}">${esc(m.body)}<small>${relativeTime(m.created_at)}</small></li>`).join("") : `<li class="empty">No messages yet.</li>`;
    for (const m of list) if (m.to_id === viewer.id && !m.read_at) data.markRead(viewer, m.id);
  }
  const form = $("#send", root);
  form.addEventListener("submit", e => {
    e.preventDefault();
    attempt(async () => { await data.sendMessage(viewer, {to_id: teacher.id, body: form.elements.body.value}); form.reset(); toast("Sent to your teacher."); }, form.querySelector("button"));
  });
  const panel = $("#messages", root), toggle = $(".msg-toggle", root);
  toggle.addEventListener("click", () => { const open = !panel.classList.contains("open"); panel.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); });
  $(".msg-close", root).addEventListener("click", () => panel.classList.remove("open"));
  const drawTokens = async () => { const t = await data.tokens(viewer); $("#my-tokens", root).innerHTML = `${ICONS.coin} ${t.total} tokens`; };
  await Promise.all([drawMine(), drawMsgs(), drawTokens()]);
  const offs = [data.subscribe("messages", drawMsgs), data.subscribe("submissions", drawMine), data.subscribe("class_assignments", drawMine), data.subscribe("token_ledger", drawTokens), offLive];
  return () => offs.forEach(off => off());
}
