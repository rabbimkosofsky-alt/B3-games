// Stage 3b: "Put in order" and "Sort into columns" live (teacher + one student), then sent as an assignment.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-activities.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href, classroom = new URL("classroom/index.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/activities-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const count = (p, sel) => p.evaluate(sel => document.querySelector("#stage iframe.lesson-webpage")?.contentDocument?.querySelectorAll(sel).length ?? -1, sel);
async function showNow(page) {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}

await page.goto(classroom); await page.waitForSelector("#viewer");
await page.evaluate(() => localStorage.clear());
await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const stu = await ctx.newPage(); stu.on("pageerror", e => logs.push("S " + e.message));
await stu.goto(`${base}?dashboard=student&room=${room}&student=2`);
await stu.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000});
await page.bringToFront();
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "9");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
// 1. Put in order.
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="order"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Put the signs in the order Hashem gave them.");
await page.fill('#cpQPanel textarea[data-q="events"]', "The staff becomes a snake\nThe hand becomes white\nThe water becomes blood");
await page.click('#cpQPanel [data-q="ask"]');
// 2. Sort into columns (the third column is left empty).
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="sort"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Who said it: Moshe or Hashem?");
const cols = page.locator("#cpQPanel [data-col]");
await cols.nth(0).locator('[data-q="col-label"]').fill("Moshe");
await cols.nth(0).locator('[data-q="col-items"]').fill("They will not believe me\nThey will not listen to my voice");
await cols.nth(1).locator('[data-q="col-label"]').fill("Hashem");
await cols.nth(1).locator('[data-q="col-items"]').fill("What is in your hand?\nThrow it on the ground");
await page.click('#cpQPanel [data-q="ask"]');
const teacherList = await page.textContent("#cpQPanel .cp-q-list");
check(/Right order: The staff becomes a snake → The hand becomes white → The water becomes blood/.test(teacherList), "the teacher sees the right order");
check(/Moshe:.*They will not believe me/.test(teacherList) && /Hashem:.*Throw it on the ground/.test(teacherList), "and the right columns");
await stu.waitForFunction(() => document.querySelectorAll("#cpQuestions .cp-q-card").length === 2, null, {timeout: 10000}).catch(() => {});
await stu.bringToFront(); await stu.waitForTimeout(1500);
const card1 = stu.locator("#cpQuestions .cp-q-card").nth(0), card2 = stu.locator("#cpQuestions .cp-q-card").nth(1);
const startOrder = await card1.locator(".cp-q-order li span").allTextContents();
check(startOrder.length === 3 && startOrder.join() !== "The staff becomes a snake,The hand becomes white,The water becomes blood", "the boy gets the three mixed up: " + startOrder.join(" / "));
check(!/Right order/.test(await stu.textContent("#cpQuestions")), "and not the answer");
// He moves them into the right order with ↑ ↓.
const want = ["The staff becomes a snake", "The hand becomes white", "The water becomes blood"];
for (let pos = 0; pos < want.length; pos++) {
  for (let guard = 0; guard < 4; guard++) {
    const now = await card1.locator(".cp-q-order li span").allTextContents();
    const at = now.indexOf(want[pos]); if (at <= pos) break;
    await card1.locator(".cp-q-order li").nth(at).locator('[data-a="up"]').click(); await stu.waitForTimeout(150);
  }
}
check((await card1.locator(".cp-q-order li span").allTextContents()).join() === want.join(), "he moves them into order with ↑ ↓");
// He sorts three right and one wrong.
const place = async (text, col) => { await card2.locator(`.cp-q-sortrow:has-text("${text}") button:has-text("${col}")`).click(); await stu.waitForTimeout(150); };
await place("They will not believe me", "Moshe"); await place("They will not listen to my voice", "Moshe");
await place("What is in your hand?", "Hashem"); await place("Throw it on the ground", "Moshe");
await shot(stu, "1-student");
// The teacher sees them come in, then shows the answers.
await page.bringToFront();
await page.waitForFunction(() => /4 of 4 sorted · 3 right/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
const rows = await page.$$eval("#cpQPanel .cp-q-row", r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
check(rows.some(r => /4 of 4 sorted · 3 right/.test(r)) && rows.some(r => /The staff becomes a snake → The hand becomes white → The water becomes blood/.test(r) && /✓/.test(r)), "the teacher sees both answers: " + rows.join(" / "));
// Each click redraws the list: find the next button every time.
for (let i = 0; i < 4 && await page.locator('#cpQPanel [data-q="show"]:has-text("Show the answer")').count(); i++) { await page.locator('#cpQPanel [data-q="show"]:has-text("Show the answer")').first().click(); await page.waitForTimeout(200); }
await stu.waitForFunction(() => /The right order/.test(document.querySelector("#cpQuestions")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/The right order/.test(await card1.textContent()), "Show the answer: the boy sees his order is right");
check(await card2.locator(".cp-q-sortrow.wrong").count() === 1 && await card2.locator(".cp-q-sortrow.right").count() === 3, "and which one he sorted into the wrong column");
await shot(stu, "2-student-shown");
// Both go to Gimmel as an assignment.
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
const gimmel = await page.$$eval(".cp-assign-dialog select[name=cls] option", o => o.find(x => /Gimmel/.test(x.textContent))?.value);
await page.selectOption(".cp-assign-dialog select[name=cls]", gimmel);
await page.click('.cp-assign-dialog button[value="give"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
check(/2 questions/.test(await page.textContent(".cp-assign-done")), "both are sent as an assignment: " + (await page.textContent(".cp-assign-done")).trim());
const types = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + (i.key?.events?.length ?? i.key?.items?.length ?? 0)) : []; });
check(types.join() === "sequence:3,categorizer:4", "in the Classroom: a Sequence of 3 and a Categorizer of 4: " + types.join(", "));
console.log(logs.join("\n"));
await browser.close();
