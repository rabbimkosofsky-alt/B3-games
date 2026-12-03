// Teichen live: each boy writes the translation of each line; the teacher marks it; then kept as a Classroom Teichen.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-teichen.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/teichen-${name}.png`}); };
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
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "2");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
const rows = await page.evaluate(() => window.ClassPointerText.lessonInfo().rows.length);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
await page.click('#cpQPanel input[name="cpQKind"][value="teichen"] + span');
await page.click('#cpQPanel [data-q="ask"]');
check(new RegExp(rows + " lines to translate").test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher asks a teichen of the text's " + rows + " lines");
await stu.waitForSelector("#cpQuestions .cp-q-teichen", {timeout: 10000}).catch(() => {});
await stu.bringToFront(); await stu.waitForTimeout(1500);
const boxes = stu.locator("#cpQuestions .cp-q-teichen input");
check(await boxes.count() === rows, "the boy gets a box for each line (" + await boxes.count() + ")");
check(/[א-ת]/.test(await stu.textContent("#cpQuestions .cp-q-teichen td.he")), "beside the Hebrew of that line");
await boxes.nth(0).click(); await stu.keyboard.type("And Moshe answered and said", {delay: 15});
await boxes.nth(1).click(); await stu.keyboard.type("But they will not believe me", {delay: 15});
await stu.waitForTimeout(1000);
// The teacher sees it and marks it right while the boy is still in the box.
await page.bringToFront();
await page.waitForFunction(() => /2 of \d+ lines/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/2 of \d+ lines: And Moshe answered and said \/ But they will not believe me/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher sees his lines come in");
await stu.bringToFront(); await boxes.nth(2).click(); await stu.keyboard.type("They will not", {delay: 15});
await page.bringToFront();
await page.click('#cpQPanel .cp-q-tmarks button[data-v="right"]');
await stu.waitForFunction(() => /Your teacher: ✓ Right/.test(document.querySelector("#cpQuestions")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
await stu.bringToFront(); await stu.keyboard.type(" listen", {delay: 15}); await stu.waitForTimeout(400);
check(/Your teacher: ✓ Right/.test(await stu.textContent("#cpQuestions")), "the boy sees his teacher's mark");
check(await boxes.nth(2).inputValue() === "They will not listen", "and his typing was not disturbed: " + await boxes.nth(2).inputValue());
await shot(stu, "1-student");
await page.bringToFront();
await page.waitForTimeout(1600);
check(/ok:Demo Student 2 100%/.test((await page.$$eval("#cpQPanel .cp-q-class li", l => l.map(x => x.className + ":" + x.querySelector("span").textContent + " " + x.querySelector("b").textContent))).join("|")), "his score is 100% once it is marked right");
await shot(page, "2-teacher");
// To Gimmel as an assignment: the Classroom's Teichen on the same lines.
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":" + (i.config?.lines?.length ?? 0)) : []; });
check(it.join() === "teichen:" + rows, "kept in the Classroom library as a Teichen of " + rows + " lines: " + it.join());
console.log(logs.join("\n"));
await browser.close();
