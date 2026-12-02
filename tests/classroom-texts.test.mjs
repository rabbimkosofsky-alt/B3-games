import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData, AccessError} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";
import {words, wordList, bare, splitDibur, normalizeTranslation, attribution} from "../classroom/texts.mjs";
import {clean, TEXTS, LICENSE_URLS} from "../scripts/classroom-sefaria-import.mjs";

const dir = new URL("../classroom/texts/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, dir), "utf8"));
export const fileTexts = {catalog: async () => read("index.json"), get: async id => { try { return read(`${id}.json`); } catch { return null; } }};
const setup = () => createData(createMemoryAdapter({seed: () => fictionalSeed(Date.parse("2026-11-27"))}), {texts: fileTexts});

test("every bundled text has Hebrew, a full translation and recorded licenses with links", () => {
  const index = read("index.json");
  assert.equal(index.length, TEXTS.length);
  for (const entry of index) {
    const t = read(`${entry.id}.json`);
    assert.ok(t.segments.every((s, i) => typeof s.n === "number" && (i === 0 || s.n === t.segments[i - 1].n + 1)), `${t.id} numbered 1, 2, 3…`);
    assert.ok(t.segments.length > 0 && t.segments.every(s => /[א-ת]/.test(s.he)), `${t.id} Hebrew`);
    assert.equal(t.translations[0].segments.length, t.segments.length, `${t.id} translation lines up`);
    for (const v of [t.hebrew, ...t.translations, ...t.commentaries]) {
      assert.ok(v.license, `${t.id} license recorded`);
      assert.ok(LICENSE_URLS[v.license] && v.license_url === LICENSE_URLS[v.license], `${t.id} license link`);
    }
    assert.ok(t.translations[0].sefaria_url.startsWith("https://www.sefaria.org/"));
  }
  // The scope doc's defaults: Metsudah (plain edition, not the Onkelos one) and Koren Steinsaltz.
  assert.equal(read("bereishis-1.json").translations[0].name, "Metsudah Chumash, Metsudah Publications, 2009");
  assert.equal(read("berachos-2a.json").translations[0].name, "William Davidson Edition - English");
});

test("import cleaning drops footnotes and tags but keeps nekudos and trope", () => {
  assert.equal(clean('In the beginning<sup class="footnote-marker">a</sup><i class="footnote">note</i> <b>God</b>'), "In the beginning God");
  assert.equal(clean("<big>בְּ</big>רֵאשִׁ֖ית {פ}"), "בְּרֵאשִׁ֖ית");
});

test("words, word ids and bare letters", () => {
  const t = read("bereishis-1.json");
  assert.equal(words(t.segments[0].he).length, 7);
  const list = wordList(t, 0, 1);
  assert.equal(list[0].id, "0:0");
  assert.equal(list[7].id, "1:0");
  assert.equal(bare("בְּרֵאשִׁ֖ית"), "בראשית");
  assert.deepEqual(splitDibur("בראשית ברא – אין המקרא הזה"), {dibur: "בראשית ברא", rest: "אין המקרא הזה"});
});

test("teacher-loaded translation: one line per part, license required, attribution shown", () => {
  assert.throws(() => normalizeTranslation({name: "x", license: "", text: "a"}, 2), /license/);
  assert.throws(() => normalizeTranslation({name: "x", license: "CC-BY", text: "a\nb\nc"}, 2), /one line per part/);
  const n = normalizeTranslation({name: " Mine ", license: "My own translation (school use)", text: "one\n\n"}, 3);
  assert.deepEqual(n.segments, ["one", "", ""]);
  assert.equal(attribution({...n, based_on: "default"}).adapted, "Edited by the teacher from the original");
});

test("translations: teacher loads and edits, students see their teacher's, others cannot change them", async () => {
  const data = setup();
  const a = await data.profile("teacher-a"), b = await data.profile("teacher-b"), s = await data.profile("student-gimmel-01"), admin = await data.profile("admin-1");
  assert.equal((await data.textCatalog(s)).length, TEXTS.length);
  const t = await data.text(a, "bereishis-1");
  const edited = await data.saveTranslation(a, {text_id: t.id, name: "Metsudah (edited)", license: "CC-BY", based_on: "default",
    segments: t.translations[0].segments.map((x, i) => i === 0 ? "In the beginning of God's creating" : x)});
  assert.equal((await data.text(a, t.id)).translations.length, 2);
  assert.equal((await data.text(s, t.id)).translations[1].segments[0], "In the beginning of God's creating");
  assert.equal((await data.text(await data.profile("student-beis-01"), t.id)).translations.length, 1);
  assert.equal((await data.text(admin, t.id, {teacherId: "teacher-a"})).translations.length, 2);
  await assert.rejects(data.saveTranslation(b, {...edited, name: "stolen"}), AccessError);
  await assert.rejects(data.saveTranslation(s, {text_id: t.id, name: "x", license: "CC-BY", text: "a"}), AccessError);
  await assert.rejects(data.text(a, "no-such-text"), /not in the library/);
});
