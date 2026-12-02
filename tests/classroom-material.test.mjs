// Material: made in the Classroom for class (no due date or marks), opened on the live whiteboard (Class Pointer).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMemoryAdapter} from "../classroom/adapters/memory.mjs";
import {createData} from "../classroom/data.mjs";
import {fictionalSeed} from "../classroom/fixtures.mjs";

test("an assignment can be saved as material, and back", async () => {
  const data = createData(createMemoryAdapter({seed: () => fictionalSeed()}));
  const v = await data.profile("teacher-a");
  const a = await data.getAssignment(v, "as-chumash");
  await data.saveAssignment(v, {...a, material: true});
  assert.equal((await data.getAssignment(v, "as-chumash")).material, true);
  await data.saveAssignment(v, {...a, material: false});
  assert.equal((await data.getAssignment(v, "as-chumash")).material, false);
});

test("the library opens material on the live whiteboard; Class Pointer reads the same data", () => {
  const lib = readFileSync(new URL("../classroom/views/library.mjs", import.meta.url), "utf8");
  assert.match(lib, /export const materialHref = id => `\.\.\/class-pointer-prototype\/classroom\.html\?dashboard=teacher&material=\$\{encodeURIComponent\(id\)\}`;/);
  const cp = readFileSync(new URL("../class-pointer-prototype/classroom-material.js", import.meta.url), "utf8");
  assert.match(cp, /import\(new URL\('\.\.\/classroom\/setup\.mjs',location\.href\)\.href\)/, "the Classroom's own data layer");
  assert.match(cp, /if\(give\)given=await C\.data\.assign\(/, "Send as an assignment gives it to the class");
  assert.match(readFileSync(new URL("../class-pointer-prototype/classroom.html", import.meta.url), "utf8"), /<script defer src="classroom-material\.js\?v=/);
});
