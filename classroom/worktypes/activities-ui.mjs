// Additional activities in the browser: timeline, family tree, sequence of events, categorizer.
import {esc, SOURCE_ICONS} from "../ui.mjs";
import {TYPES} from "./core.mjs";
import {extraTypes, extraDefaults, extraEditors, extraViews, syncHooks} from "./ui.mjs";
import {ACTIVITY_TYPES, syncActivity, sortTimeline, buildTree} from "./activities.mjs";
import {sourceChoices} from "../views/builder.mjs";

sourceChoices.push({kind: "none", icon: SOURCE_ICONS.none, label: "No material", hint: "Only questions or activities", choose: async () => ({kind: "none"})});

Object.assign(extraTypes, ACTIVITY_TYPES);
Object.assign(TYPES, ACTIVITY_TYPES);
Object.assign(extraDefaults, {
  timeline: () => ({config: {points: 5}, key: {}}),
  family_tree: () => ({config: {points: 3}, key: {relations: []}}),
  sequence: () => ({config: {events: []}, key: {events: [{text: ""}, {text: ""}, {text: ""}]}}),
  categorizer: () => ({config: {columns: [{id: "c1", label: ""}, {id: "c2", label: ""}], items: [], points: 3}, key: {items: []}})
});
syncHooks.push(item => { if (item.type === "sequence" || item.type === "categorizer") syncActivity(item); });
const uid = p => p + Math.random().toString(36).slice(2, 8);

// A small helper so each editor/view handles its own inputs: data-f="path" on inputs, data-a="action" on buttons.
function bind(el, onInput, onAction) {
  el.addEventListener("input", e => { const f = e.target.dataset.f; if (f) onInput(f, e.target.value, e.target); });
  el.addEventListener("change", e => { const f = e.target.dataset.f; if (f && e.target.tagName === "SELECT") onInput(f, e.target.value, e.target); });
  el.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && el.contains(b)) onAction(b.dataset.a, b); });
}

// ---------- teacher editors ----------
extraEditors.timeline = item => ({html: `<label>Points <input type="number" min="1" max="20" data-f="points" value="${item.config.points ?? 5}"></label>
  <p class="muted small">Students add dates or years, a description of each event and pictures. You mark the timeline (the suggested score is one point per complete event).</p>`,
  mount(el, {save}) { bind(el, (f, v) => { item.config.points = Math.max(1, Math.min(20, +v || 5)); save(); }, () => {}); }});

extraEditors.family_tree = item => ({html: `<p class="muted small">Optional: relationships the tree must show (child → parent). With none, you mark the tree yourself.</p>
  <ul class="rows">${item.key.relations.map((r, i) => `<li><input data-f="child:${i}" value="${esc(r.child)}" placeholder="child, e.g. Yitzchak" dir="auto"> → <input data-f="parent:${i}" value="${esc(r.parent)}" placeholder="parent, e.g. Avraham" dir="auto"><button type="button" class="btn ghost small" data-a="del:${i}" aria-label="Remove">✕</button></li>`).join("")}</ul>
  <div class="row wrap"><button type="button" class="btn ghost small" data-a="add">＋ Relationship</button><label>Points when there is no key <input type="number" min="1" max="20" data-f="points" value="${item.config.points ?? 3}"></label></div>`,
  mount(el, {save, redraw}) {
    bind(el, (f, v) => { const [k, i] = f.split(":"); if (k === "points") item.config.points = +v || 3; else item.key.relations[+i][k] = v; save(); },
      a => { if (a === "add") item.key.relations.push({child: "", parent: ""}); else item.key.relations.splice(+a.split(":")[1], 1); save(); redraw(); });
  }});

extraEditors.sequence = item => ({html: `<p class="muted small">Write the events in the right order. Students get them shuffled.</p>
  <ol class="rows">${item.key.events.map((e, i) => `<li><input data-f="text:${i}" value="${esc(e.text)}" placeholder="Event ${i + 1}" dir="auto"><input class="emoji-in" data-f="picture:${i}" value="${esc(e.picture ?? "")}" placeholder="🖼️" aria-label="Picture (emoji)">
    <button type="button" class="btn ghost small" data-a="up:${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button type="button" class="btn ghost small" data-a="del:${i}" aria-label="Remove">✕</button></li>`).join("")}</ol>
  <button type="button" class="btn ghost small" data-a="add">＋ Event</button>`,
  mount(el, {save, redraw}) {
    bind(el, (f, v) => { const [k, i] = f.split(":"); item.key.events[+i][k] = v; delete item.key.events[+i].id; save(); },
      a => { const [k, i] = a.split(":"); const ev = item.key.events;
        if (k === "add") ev.push({text: ""}); if (k === "del") ev.splice(+i, 1); if (k === "up") [ev[+i - 1], ev[+i]] = [ev[+i], ev[+i - 1]];
        save(); redraw(); });
  }});

extraEditors.categorizer = item => ({html: `<p class="muted small">Columns, and (optionally) items for students to sort into them. Without items, students make their own table and you mark it.</p>
  <div class="row wrap">${item.config.columns.map((c, i) => `<span class="pill"><input data-f="col:${i}" value="${esc(c.label)}" placeholder="Column ${i + 1}" dir="auto"><button type="button" class="btn ghost small" data-a="delcol:${i}" aria-label="Remove column">✕</button></span>`).join("")}
    <button type="button" class="btn ghost small" data-a="addcol">＋ Column</button></div>
  <ul class="rows">${item.key.items.map((it, i) => `<li><input data-f="item:${i}" value="${esc(it.text)}" placeholder="Item" dir="auto"> goes in <select data-f="itemcol:${i}">${item.config.columns.map(c => `<option value="${esc(c.id)}"${it.column === c.id ? " selected" : ""}>${esc(c.label || "(column)")}</option>`).join("")}</select>
    <button type="button" class="btn ghost small" data-a="delitem:${i}" aria-label="Remove item">✕</button></li>`).join("")}</ul>
  <button type="button" class="btn ghost small" data-a="additem">＋ Item to sort</button>`,
  mount(el, {save, redraw}) {
    bind(el, (f, v) => { const [k, i] = f.split(":");
      if (k === "col") item.config.columns[+i].label = v; if (k === "item") { item.key.items[+i].text = v; delete item.key.items[+i].id; } if (k === "itemcol") item.key.items[+i].column = v; save(); },
    a => { const [k, i] = a.split(":");
      if (k === "addcol") item.config.columns.push({id: uid("c"), label: ""});
      if (k === "delcol") { const [c] = item.config.columns.splice(+i, 1); item.key.items = item.key.items.filter(x => x.column !== c.id); }
      if (k === "additem") item.key.items.push({text: "", column: item.config.columns[0]?.id});
      if (k === "delitem") item.key.items.splice(+i, 1);
      save(); redraw(); });
  }});

// ---------- student views ----------
function live(ctx, render) {
  return {html: `<div class="act">${render()}</div>`, mount(el) {
    const box = el.querySelector(".act");
    const redraw = () => { const focus = document.activeElement?.dataset?.f; box.innerHTML = render(); if (focus) box.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus(); };
    box._redraw = redraw;
    return box;
  }};
}
const dis = ctx => ctx.editable ? "" : "disabled";

extraViews.timeline = (item, ctx) => {
  const evs = () => ctx.answer.events ?? [];
  const preview = () => `<ol class="timeline">${sortTimeline(evs().filter(e => e.date || e.text)).map(e => `<li><b>${esc(e.date ?? "")}</b> ${e.picture ? `<span class="pic">${esc(e.picture)}</span>` : ""}<span dir="auto">${esc(e.text ?? "")}</span></li>`).join("")}</ol>`;
  const render = () => `<ul class="rows">${evs().map((e, i) => `<li><input class="date-in" data-f="date:${i}" value="${esc(e.date ?? "")}" placeholder="Year / date" ${dis(ctx)} aria-label="Date"><input data-f="text:${i}" value="${esc(e.text ?? "")}" placeholder="What happened" dir="auto" ${dis(ctx)} aria-label="Event">
      <input class="emoji-in" data-f="picture:${i}" value="${esc(e.picture ?? "")}" placeholder="🖼️" ${dis(ctx)} aria-label="Picture (emoji)">${ctx.editable ? `<button type="button" class="btn ghost small" data-a="del:${i}" aria-label="Remove">✕</button>` : ""}</li>`).join("")}</ul>
    ${ctx.editable ? `<button type="button" class="btn ghost small" data-a="add">＋ Event</button>` : ""}
    ${preview()}`;
  const v = live(ctx, render);
  return {html: v.html, mount(el) { const box = v.mount(el);
    bind(box, (f, val) => { const [k, i] = f.split(":"); const list = evs().map(x => ({...x})); list[+i][k] = val; ctx.save({...ctx.answer, events: list}); box.querySelector(".timeline").outerHTML = preview(); },
      a => { if (!ctx.editable) return; const list = evs().slice(); if (a === "add") list.push({date: "", text: "", picture: ""}); else list.splice(+a.split(":")[1], 1); ctx.save({...ctx.answer, events: list}); box._redraw(); });
  }};
};

extraViews.family_tree = (item, ctx) => {
  const people = () => ctx.answer.people ?? [];
  const treeHtml = nodes => nodes.length ? `<ul>${nodes.map(n => `<li><span class="node">${esc(n.name || "?")}</span>${treeHtml(n.children)}</li>`).join("")}</ul>` : "";
  const render = () => `<ul class="rows">${people().map((p, i) => `<li><input data-f="name:${i}" value="${esc(p.name ?? "")}" placeholder="Name" dir="auto" ${dis(ctx)} aria-label="Name">
      <label class="inline">child of <select data-f="parent:${i}" ${dis(ctx)}><option value="">(top of the tree)</option>${people().filter(o => o.id !== p.id).map(o => `<option value="${esc(o.id)}"${p.parent === o.id ? " selected" : ""}>${esc(o.name || "?")}</option>`).join("")}</select></label>
      ${ctx.editable ? `<button type="button" class="btn ghost small" data-a="del:${i}" aria-label="Remove">✕</button>` : ""}</li>`).join("")}</ul>
    ${ctx.editable ? `<button type="button" class="btn ghost small" data-a="add">＋ Person</button>` : ""}
    <div class="tree" dir="auto">${treeHtml(buildTree(people()))}</div>`;
  const v = live(ctx, render);
  return {html: v.html, mount(el) { const box = v.mount(el);
    bind(box, (f, val, input) => { const [k, i] = f.split(":"); const list = people().map(x => ({...x})); list[+i][k] = val || null; ctx.save({...ctx.answer, people: list}); if (input.tagName === "SELECT" || k === "name") box.querySelector(".tree").innerHTML = treeHtml(buildTree(list)); if (input.tagName === "SELECT") box._redraw(); },
      a => { if (!ctx.editable) return; const list = people().slice(); if (a === "add") list.push({id: uid("p"), name: "", parent: null}); else { const [gone] = list.splice(+a.split(":")[1], 1); for (const p of list) if (p.parent === gone.id) p.parent = gone.parent ?? null; } ctx.save({...ctx.answer, people: list}); box._redraw(); });
  }};
};

extraViews.sequence = (item, ctx) => {
  const events = item.config.events ?? [];
  const order = () => (ctx.answer.order?.length === events.length ? ctx.answer.order : events.map(e => e.id));
  const pics = () => ctx.answer.pictures ?? {};
  const right = ctx.reviewing ? (item.key?.events ?? []).map(e => e.id) : null;
  const render = () => `<ol class="sequence">${order().map((id, i) => { const e = events.find(x => x.id === id) ?? {}; const pic = pics()[id] ?? e.picture;
    return `<li class="${right ? (right[i] === id ? "ok" : "bad") : ""}"><span class="n">${i + 1}</span>${pic ? `<span class="pic">${esc(pic)}</span>` : ""}<span class="grow" dir="auto">${esc(e.text ?? "")}</span>
      ${ctx.editable ? `<input class="emoji-in" data-f="pic:${esc(id)}" value="${esc(pics()[id] ?? "")}" placeholder="🖼️" aria-label="Add a picture (emoji)"><button type="button" class="btn ghost small" data-a="up:${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button type="button" class="btn ghost small" data-a="down:${i}" aria-label="Move down" ${i < events.length - 1 ? "" : "disabled"}>↓</button>` : ""}</li>`; }).join("")}</ol>`;
  const v = live(ctx, render);
  return {html: v.html, mount(el) { const box = v.mount(el);
    bind(box, (f, val) => { const id = f.slice(4); ctx.save({...ctx.answer, order: order(), pictures: {...pics(), [id]: val}}); },
      a => { if (!ctx.editable) return; const [k, i] = a.split(":"), o = order().slice(), j = +i + (k === "up" ? -1 : 1); [o[+i], o[j]] = [o[j], o[+i]]; ctx.save({...ctx.answer, order: o}); box._redraw(); });
  }};
};

extraViews.categorizer = (item, ctx) => {
  const cols = item.config.columns ?? [], items = item.config.items ?? [];
  if (!items.length) {
    // Free mode: the student builds his own table.
    const mine = () => ctx.answer.columns ?? cols.map(c => ({label: c.label, items: []}));
    const render = () => `<div class="cat-table">${mine().map((c, ci) => `<div class="cat-col"><input class="col-title" data-f="label:${ci}" value="${esc(c.label ?? "")}" placeholder="Column" dir="auto" ${dis(ctx)} aria-label="Column title">
        ${(c.items ?? []).map((t, ti) => `<input data-f="item:${ci}:${ti}" value="${esc(t)}" dir="auto" ${dis(ctx)} aria-label="Item">`).join("")}${ctx.editable ? `<button type="button" class="btn ghost small" data-a="additem:${ci}">＋ Item</button>` : ""}</div>`).join("")}</div>
      ${ctx.editable ? `<button type="button" class="btn ghost small" data-a="addcol">＋ Column</button>` : ""}`;
    const v = live(ctx, render);
    return {html: v.html, mount(el) { const box = v.mount(el);
      bind(box, (f, val) => { const [k, ci, ti] = f.split(":"); const list = mine().map(c => ({...c, items: [...(c.items ?? [])]})); if (k === "label") list[+ci].label = val; else list[+ci].items[+ti] = val; ctx.save({...ctx.answer, columns: list}); },
        a => { if (!ctx.editable) return; const list = mine().map(c => ({...c, items: [...(c.items ?? [])]})); const [k, ci] = a.split(":"); if (k === "addcol") list.push({label: "", items: []}); else list[+ci].items.push(""); ctx.save({...ctx.answer, columns: list}); box._redraw(); });
    }};
  }
  // Sort mode: tap an item, then its column.
  let picked = null;
  const place = () => ctx.answer.place ?? {};
  const right = ctx.reviewing ? Object.fromEntries((item.key?.items ?? []).map(i => [i.id, i.column])) : null;
  const chip = it => `<button type="button" class="chunk${picked === it.id ? " on" : ""}${right && place()[it.id] ? (right[it.id] === place()[it.id] ? " ok" : " bad") : ""}" data-a="item:${esc(it.id)}" dir="auto">${esc(it.text)}</button>`;
  const render = () => `<div class="chunks">${items.filter(it => !place()[it.id]).map(chip).join("") || "<small>All sorted ✓</small>"}</div>
    <div class="cat-table">${cols.map(c => `<div class="cat-col" data-a="col:${esc(c.id)}"><strong dir="auto">${esc(c.label)}</strong>${items.filter(it => place()[it.id] === c.id).map(chip).join("")}</div>`).join("")}</div>`;
  const v = live(ctx, render);
  return {html: v.html, mount(el) { const box = v.mount(el);
    box.addEventListener("click", e => {
      if (!ctx.editable) return;
      const it = e.target.closest('[data-a^="item:"]'), col = e.target.closest('[data-a^="col:"]');
      // With an item picked, a tap anywhere in a column (even on an item already there) puts it in that column.
      if (col && picked) { ctx.save({...ctx.answer, place: {...place(), [picked]: col.dataset.a.slice(4)}}); picked = null; }
      else if (it) { const id = it.dataset.a.slice(5); if (place()[id]) { const p = {...place()}; delete p[id]; ctx.save({...ctx.answer, place: p}); picked = null; } else picked = picked === id ? null : id; }
      else return;
      box._redraw();
    });
  }};
};
