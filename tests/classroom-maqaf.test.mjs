// Words joined by a maqaf (־) are two separate words, printed together (classroom/texts.mjs and Class Pointer's text lessons).
import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {words, joinWords} from "../classroom/texts.mjs";
const T = createRequire(import.meta.url)("../class-pointer-prototype/text-lesson-core.js");

test("a maqaf ends a word and stays on it; joinWords prints them together again", () => {
  const he = "וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר וַיְהִי־אוֹר׃";
  assert.deepEqual(words(he), ["וַיֹּאמֶר", "אֱלֹהִים", "יְהִי", "אוֹר", "וַיְהִי־", "אוֹר׃"]);
  assert.equal(joinWords(words(he)), he);
  assert.deepEqual(words("כְּלֵי־כֶסֶף וּכְלֵי זָהָב"), ["כְּלֵי־", "כֶסֶף", "וּכְלֵי", "זָהָב"]);
  assert.deepEqual(words("עַל־פְּנֵי־הַמָּיִם"), ["עַל־", "פְּנֵי־", "הַמָּיִם"], "two maqafs, three words");
});

test("Class Pointer counts the words the same way, and its page prints them joined", () => {
  const he = "וַיִּחַר־אַף יְהוָה בְּמֹשֶׁה";
  assert.deepEqual(T.words(he), words(he));
  const html = T.lessonHtml({title: "t", heTitle: "h", kind: "chumash", translation: "hidden", segments: [{n: 14, he, en: ""}]});
  assert.match(html, /<span class="w" data-w="0:0">וַיִּחַר־<\/span><span class="w" data-w="0:1">אַף<\/span> <span class="w" data-w="0:2">/);
});
