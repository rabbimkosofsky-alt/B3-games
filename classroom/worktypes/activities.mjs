// Additional activities (pure): timeline, family tree, sequence of events, categorizer.
import {extraGraders} from "./core.mjs";
import {shuffle, hash} from "./advanced.mjs";
import {bare} from "../texts.mjs";

export const ACTIVITY_TYPES = {
  timeline: {label: "Timeline", icon: "📅", needsText: false, hint: "Dates and years with a description of each event, and pictures"},
  family_tree: {label: "Family tree", icon: "🌳", needsText: false, hint: "Build a tree of the relationships in the Chumash"},
  sequence: {label: "Sequence of events", icon: "🔢", needsText: false, hint: "Put the events of the story in order"},
  categorizer: {label: "Categorizer", icon: "🗂️", needsText: false, hint: "A table with a few columns; sort items into them"}
};
const name = s => bare(String(s ?? "").toLowerCase()).replace(/\s+/g, " ").trim();
const finish = (parts, review = false) => ({earned: parts.reduce((t, p) => t + p.earned, 0), possible: parts.reduce((t, p) => t + p.possible, 0), review, parts});

// Rebuild what the student sees from the teacher's setup, with shuffled opaque ids (no answers in the order).
export function syncActivity(item) {
  if (item.type === "sequence") {
    const evs = item.key?.events ?? [];
    const ids = evs.map((e, i) => e.id ?? ("e" + hash(item.id + ":" + i + e.text).toString(36)));
    evs.forEach((e, i) => { e.id = ids[i]; });
    item.config.events = shuffle(evs.map(e => ({id: e.id, text: e.text, picture: e.picture ?? ""})), hash(item.id) + evs.length);
    // Never leave the shuffled order equal to the answer when there is more than one event.
    if (evs.length > 1 && item.config.events.every((e, i) => e.id === ids[i])) item.config.events.push(item.config.events.shift());
  }
  if (item.type === "categorizer") {
    const its = item.key?.items ?? [];
    its.forEach((it, i) => { it.id ??= "t" + hash(item.id + ":" + i + it.text).toString(36); });
    item.config.items = shuffle(its.map(it => ({id: it.id, text: it.text})), hash(item.id) + its.length);
  }
  return item;
}

// Sequence: 1 point for each event in its right place.
export function gradeSequence(item, answer = {}) {
  const right = (item.key?.events ?? []).map(e => e.id), mine = answer.order ?? [];
  return finish(right.map((id, i) => ({label: `Event ${i + 1}`, earned: mine[i] === id ? 1 : 0, possible: 1})));
}
// Categorizer with a key: 1 point per item in the right column. Without a key the student builds the table: teacher marks it.
export function gradeCategorizer(item, answer = {}) {
  const key = item.key?.items ?? [];
  if (!key.length) return finish([{label: "Table", earned: (answer.columns ?? []).some(c => (c.items ?? []).length) ? (item.config?.points ?? 3) / 2 : 0, possible: item.config?.points ?? 3, review: true}], true);
  const place = answer.place ?? {};
  return finish(key.map(it => ({label: it.text, earned: place[it.id] === it.column ? 1 : 0, possible: 1})));
}
// Family tree: student's people [{id, name, parent}] → relationships by name; 1 point per key relationship found.
export function gradeFamilyTree(item, answer = {}) {
  const people = answer.people ?? [];
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const have = new Set(people.filter(p => p.parent && byId[p.parent]).map(p => `${name(p.name)}<${name(byId[p.parent].name)}`));
  const key = item.key?.relations ?? [];
  if (!key.length) return finish([{label: "Tree", earned: people.length ? (item.config?.points ?? 3) / 2 : 0, possible: item.config?.points ?? 3, review: true}], true);
  return finish(key.map(r => ({label: `${r.child} → ${r.parent}`, earned: have.has(`${name(r.child)}<${name(r.parent)}`) ? 1 : 0, possible: 1})));
}
// Timeline: the teacher marks it (suggested credit: one point per event with a date and a description, up to the item's points).
export function gradeTimeline(item, answer = {}) {
  const points = item.config?.points ?? 5;
  const good = (answer.events ?? []).filter(e => String(e.date ?? "").trim() && String(e.text ?? "").trim()).length;
  return finish([{label: "Timeline", earned: Math.min(points, good), possible: points, review: true}], true);
}

// Order a timeline by its dates (numbers or years first, then text) for display.
export function sortTimeline(events) {
  const n = d => { const m = /-?\d+/.exec(String(d ?? "")); return m ? +m[0] : Infinity; };
  return events.slice().sort((a, b) => n(a.date) - n(b.date) || String(a.date).localeCompare(String(b.date)));
}
// Turn people [{id, name, parent}] into a forest for display; a loop is broken at the first repeat.
export function buildTree(people) {
  const byParent = new Map();
  const ids = new Set(people.map(p => p.id));
  for (const p of people) { const k = p.parent && ids.has(p.parent) && p.parent !== p.id ? p.parent : null; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(p); }
  const seen = new Set();
  const walk = p => { if (seen.has(p.id)) return null; seen.add(p.id); return {...p, children: (byParent.get(p.id) ?? []).map(walk).filter(Boolean)}; };
  const roots = (byParent.get(null) ?? []).map(walk).filter(Boolean);
  for (const p of people) if (!seen.has(p.id)) roots.push(walk(p));
  return roots.filter(Boolean);
}

Object.assign(extraGraders, {sequence: gradeSequence, categorizer: gradeCategorizer, family_tree: gradeFamilyTree, timeline: gradeTimeline});
