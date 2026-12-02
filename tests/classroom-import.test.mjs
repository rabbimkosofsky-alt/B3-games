import test from "node:test";
import assert from "node:assert/strict";
import {detectQuestions, guessType, suggestText} from "../classroom/smart-import.mjs";

const worksheet = `Bereishis perek 1 worksheet
Name: ____________

1. What was created on the first day?
_______________________________
2. Circle the words that tell us it was good.
3. Who is speaking in pasuk 3? Mark the quote and the narration.
4. Fill in the wordbox for הָאָרֶץ: break the word into its parts.
5. Mark the trope: circle the connected words and put a stop sign at each stop.
6. What is Rashi's question on the first pasuk, and what is his answer?
7. Put the events in the right order.
8. Match each word to its picture.
9. Draw a line from each Hebrew word to its translation.
10. Make a timeline of the six days.
11. Sort these animals into two columns: kosher and not kosher.
12. Build the family tree of Avraham.
13. Break down the mishna: אומר, מקרה, דין and טעם.
14. Make a flowchart of the sugya with the Gemara Brura shapes.
Why do you think the Torah starts with creation?`;

test("finds every question in a worksheet and guesses its type", () => {
  const qs = detectQuestions(worksheet);
  assert.equal(qs.length, 15);
  assert.deepEqual(qs.map(q => q.type), ["typed", "mark", "quote", "wordbox", "trope", "rashi", "sequence", "match_pictures", "match_translations",
    "timeline", "categorizer", "family_tree", "amdat", "flowchart", "typed"]);
  assert.equal(qs[0].prompt, "What was created on the first day?");
  assert.equal(qs[0].number, "1");
  assert.ok(qs.every(q => q.reason && q.include));
});

test("questions that run onto a second line stay together; answer lines are dropped", () => {
  const qs = detectQuestions("1) Explain why the pasuk says\nit was good, using Rashi.\n____\n2) Next question?");
  assert.equal(qs[0].prompt, "Explain why the pasuk says it was good, using Rashi.");
  assert.equal(qs.length, 2);
  assert.equal(guessType("סמן את המילים").type, "select");
  assert.deepEqual(detectQuestions(""), []);
  assert.equal(guessType("Why does the Torah list the days in order?").type, "typed", "only an instruction to order things is a sequence");
  assert.equal(guessType("Put these events in the right order.").type, "sequence");
});

test("suggests a passage named in the worksheet", () => {
  assert.equal(suggestText(worksheet), "bereishis-1");
  assert.equal(suggestText("Mishnah Shabbos 1:5 amdat"), "mishnah-shabbos-1");
  assert.equal(suggestText("nothing here"), null);
  assert.equal(suggestText("Berachos 2a", [{id: "bereishis-1"}]), null, "only texts that are in the library");
});
