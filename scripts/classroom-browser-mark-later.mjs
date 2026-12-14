// Questions left blank and marked later: the teacher assigns a "select the words" question with no answer and two
// wordboxes whose words he chooses later. Boys answer; on Mark by question the same answers are one row, and one ✓
// marks all of them (and a boy who gives that answer later). In class the teacher taps a word for a wordbox and the
// boy's page shows it at once. Local preview with fictional data only.
// Run: node scripts/classroom-browser-mark-later.mjs [base URL of the preview] (screenshots go to ./classroom-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("classroom/index.html", root).href;
const shots = "classroom-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const context = await browser.newContext({viewport: {width: 1440, height: 950}});
const page = await context.newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
page.on("dialog", d => d.accept());
let failed = 0;
const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? "ok   " : "FAIL ") + msg); };
const as = async (p, who, hash) => { await p.goto(`${base}?as=${who}#/home`); await p.waitForSelector("#view > *"); await p.goto(`${base}?as=${who}${hash}`); await p.waitForSelector("#view > *"); await p.waitForTimeout(500); };
const TITLE = "Mark later (browser check)";

await page.goto(base); await page.waitForSelector("#view > *");
await page.evaluate(() => localStorage.clear());

// 1. The teacher: a Chumash text, a blank "select the words" question, a wordbox with two words to choose later.
await as(page, "teacher-a", "#/make?fresh=1");
await page.fill("#title", TITLE);
await page.click("button.source[data-kind=text]");
await page.waitForFunction(() => document.querySelectorAll("dialog [data-grid] .pk").length > 0); await page.waitForTimeout(400);
await page.click("dialog button[value=ok]"); await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(800);
await page.click(".add-item [data-add=select]"); await page.click(".pk-choose [data-pick-add]"); await page.waitForTimeout(400);
await page.click(".add-item [data-add=wordbox]"); await page.waitForTimeout(300);
await page.click(".items-editor [data-wb-later]"); await page.waitForTimeout(200);
await page.click(".items-editor [data-wb-later]"); await page.waitForTimeout(300);
check(await page.locator(".items-editor .wb-later").count() === 2, "two wordboxes whose words are chosen later");
await page.screenshot({path: `${shots}/later-1-teacher-blank.png`});
await page.click("#assign"); await page.waitForSelector("#assign-form");
await page.check("input[name=class][value=demo-gimmel]");
await page.click("#go"); await page.waitForSelector("#recent .recent");
check(true, "the assignment with a blank question is assigned");
const ids = await page.evaluate(async t => { const {data, ctx} = window.SchoolClassroom; const l = await data.library(ctx.viewer, {folderId: "all"});
  const a = l.find(r => r.assignment.title === t).assignment; return {id: a.id, sel: a.items.find(i => i.type === "select").id, q: a.items.find(i => i.type === "select").config.questions[0].id}; }, TITLE);

// 2. Boys answer. Boys 1 and 2: the same words; boy 3: other words.
const selectWords = async (who, words) => {
  await as(page, who, "#/home");
  await page.click(`.recent:has-text('${TITLE}')`);
  await page.waitForSelector("#sheet .text-page .w", {timeout: 8000}).catch(async e => { await page.screenshot({path: `${shots}/later-debug-${who}.png`}); console.log("debug " + who + ": " + page.url() + " " + (await page.textContent("#view")).replace(/s+/g, " ").slice(0, 300)); throw e; }); await page.waitForTimeout(900);
  await page.click(`[data-item="${ids.sel}"] [data-cat="${ids.q}"]`);
  const all = await page.$$eval("#sheet .w[data-w]", l => l.map(w => w.dataset.w));
  for (const n of words) await page.click(`#sheet .w[data-w="${all[n]}"]`); // the nth word of the text
  await page.waitForTimeout(1100);
};
await selectWords("student-gimmel-01", [1, 2]);
check(await page.locator(".wb-card-later").count() === 2, "the boy sees two wordboxes still to come: " + (await page.locator(".wb-card-later").first().textContent()).trim());
await page.screenshot({path: `${shots}/later-2-boy-waiting.png`});
await selectWords("student-gimmel-02", [2, 1]);
await selectWords("student-gimmel-03", [5, 6]);

// 3. Mark by question: the same answers are one row; one ✓ marks both.
const openMark = async () => {
  await as(page, "teacher-a", "#/home");
  await page.click(`a.recent:has-text('${TITLE}')`); await page.waitForTimeout(1200);
  await page.click("[data-mark-all]"); await page.waitForSelector(".mark-q");
};
await openMark();
const sel = `section[data-item="${ids.sel}"]`;
const rows = await page.$$eval(`${sel} tbody tr`, r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
check(rows.length === 2 && /2 the same/.test(rows[0]) && /no answer key yet/.test(rows[0]) && /to check/.test(rows[0]), "boys 1 and 2 gave the same answer: one row, to check: " + rows.join(" | "));
await page.screenshot({path: `${shots}/later-3-same-answers.png`, fullPage: true});
await page.locator(`${sel} tbody tr`).first().locator("[data-full]").click(); await page.waitForTimeout(1200);
const totals = async () => Object.fromEntries(await page.$$eval(".mark-totals tbody tr", r => r.map(x => [x.querySelector("th").textContent.trim(), x.querySelectorAll("td")[1].textContent.trim()])));
let tt = await totals();
check(/^1 \/ 2/.test(tt["Gimmel Student 1"] ?? "") && /^1 \/ 2/.test(tt["Gimmel Student 2"] ?? "") && /^0 \/ 2/.test(tt["Gimmel Student 3"] ?? ""), "one ✓ marks both boys with that answer, not the other: " + JSON.stringify(tt));
check(await page.locator(`${sel} tbody tr:has(.same-chip) .chip.warn`).count() === 0 && await page.locator(`${sel} tbody tr:not(:has(.same-chip)) .chip.warn`).count() === 1,"their row is no longer 'to check'; the other answer still is");

// 4. A boy who gives the same answer later gets the same mark by himself.
// (Boy 4 is not in the preview's viewer list: he saves the same answer through the data layer as himself.)
await page.evaluate(async ({sel, title}) => {
  const {data} = window.SchoolClassroom;
  const b1 = await data.profile("student-gimmel-01"), b4 = await data.profile("student-gimmel-04");
  const t = await data.profile("teacher-a"), lib = await data.library(t, {folderId: "all"});
  const a = lib.find(r => r.assignment.title === title).assignment, given = lib.find(r => r.assignment.id === a.id).givens[0];
  const d = await data.givenDetail(t, given.id);
  const s1 = d.rows.find(r => r.student.id === b1.id).submission, s4 = d.rows.find(r => r.student.id === b4.id).submission;
  await data.saveWork(b4, s4.id, {marks: [], answers: {[sel]: s1.answers[sel]}});
}, {sel: ids.sel, title: TITLE});
await openMark();
const first = (await page.textContent(`${sel} tbody tr:has(.same-chip)`)).replace(/\s+/g, " ");
tt = await totals();
check(/3 the same/.test(first) && /^1 \/ 2/.test(tt["Gimmel Student 4"] ?? ""), "boy 4 gave the same answer later: marked too: " + JSON.stringify(tt["Gimmel Student 4"]));

// 5. In class: the teacher taps a word for the first wordbox; boy 1's page shows it at once.
const boy = await context.newPage(); boy.on("pageerror", e => errors.push("boy: " + e.message));
await as(boy, "student-gimmel-01", "#/home");
await boy.click(`.recent:has-text('${TITLE}')`); await boy.waitForSelector("#sheet .text-page .w"); await boy.waitForTimeout(900);
await as(page, "teacher-a", `#/make/${ids.id}`);
await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(800);
const wbCard = page.locator(".items-editor .item:has(.kind-icon)").filter({hasText: "Wordbox"}).first();
if (!(await wbCard.locator("[data-cat=pick]").count())) await wbCard.locator("[data-fold]").first().click();
await page.locator(".items-editor [data-cat=pick]").click();
await page.locator("#sheet .w[data-w]").nth(3).click(); await page.waitForTimeout(1500);
check(await page.locator(".items-editor .wb-key").count() === 1 && await page.locator(".items-editor .wb-later").count() === 1, "the teacher taps a word: one wordbox, one still to choose");
await boy.waitForFunction(() => document.querySelectorAll(".wb-card:not(.wb-card-later)").length === 1, null, {timeout: 6000}).catch(() => {});
check(await boy.locator(".wb-card:not(.wb-card-later)").count() === 1 && await boy.locator(".wb-card-later").count() === 1, "boy 1's page shows the new wordbox at once (one more still to come)");
await boy.screenshot({path: `${shots}/later-4-boy-wordbox-arrives.png`});

console.log(errors.length ? "page errors: " + errors.join(" | ") : "no page errors");
console.log(failed ? `${failed} FAILED` : "all passed");
await browser.close();
