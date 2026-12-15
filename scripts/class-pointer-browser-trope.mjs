// Trope live (Chumash): the answer comes from the trope marks; a boy connects words and marks stops on the text; the
// teacher sees his score, shows the answer and can change it; kept as the Classroom's Marking trope. From a worksheet
// it is ready to ask straight away.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-trope.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
// Which pesukim? starts with none chosen: choose all of them (when the question type has the chooser).
const chooseAll = async p => { const b = p.locator('#cpQPanel [data-q="pk-all"]'); if (await b.count() && /Choose all/.test(await b.textContent())) await b.click(); };
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href, classroom = new URL("classroom/index.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/trope-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]'); const b = w.getBoundingClientRect(); return {x: r.left + (b.left + b.width / 2) * k, y: r.top + (b.top + b.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const inText = (p, sel) => p.evaluate(sel => document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelectorAll(sel).length, sel);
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
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
await page.click('#cpQPanel input[name="cpQKind"][value="trope"] + span');
await page.selectOption('#cpQPanel [data-q="level"]', "1");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
check(/The answer: 4 stops, 4 groups \(sof pasuk and etnachta\)/.test(await page.textContent("#cpQPanel .cp-q-list")), "asked at Sof pasuk and etnachta: 4 stops and 4 groups from the trope marks");
await stu.bringToFront();
await stu.waitForSelector('#cpQuestions .cp-q-chips [data-cat="group"]', {timeout: 10000}).catch(() => {});
await stu.waitForTimeout(1500);
// The first group right (up to the etnachta), the second right, and three stops: two right, one extra.
await stu.click('#cpQuestions [data-a="cat"][data-cat="group"]');
await tap(stu, "0:0"); await tap(stu, "0:9");
await tap(stu, "0:10"); await tap(stu, "0:15");
await stu.click('#cpQuestions [data-a="cat"][data-cat="stop"]');
await tap(stu, "0:9"); await tap(stu, "0:15"); await tap(stu, "0:5");
await stu.waitForTimeout(400);
check(await inText(stu, ".w.cp-q-group") === 16 && await inText(stu, ".cp-q-tag") === 3, "he connects two groups (16 words) and puts 3 stops on the text");
check(/2 groups connected · 3 stops/.test(await stu.textContent("#cpQuestions .cp-q-card")), "his card counts them");
await shot(stu, "1-student");
await page.bringToFront();
await page.waitForFunction(() => /2 of 4 stops \(\+1 extra\) · 2 of 4 groups right/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/2 of 4 stops \(\+1 extra\) · 2 of 4 groups right/.test(await page.textContent("#cpQPanel .cp-q-list")), "the teacher sees: 2 of 4 stops (+1 extra), 2 of 4 groups right");
await page.click('#cpQPanel [data-q="show"]');
await stu.bringToFront();
await stu.waitForFunction(() => /2 of 4 stops \(and 1 extra\) and 2 of 4 groups right/.test(document.querySelector("#cpQuestions .cp-q-card")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
check(/2 of 4 stops \(and 1 extra\) and 2 of 4 groups right/.test(await stu.textContent("#cpQuestions .cp-q-card")), "Show the answer: he sees his score");
check(await inText(stu, ".cp-q-tag") === 7, "and the answer's 4 stops in green beside his 3");
await shot(stu, "2-student-answer");
// The teacher changes the answer: takes off the stop after the etnachta of pasuk 2.
await page.bringToFront();
await page.click('#cpQPanel .cp-q-item [data-q="mark"]');
await page.click('#cpQPanel [data-q="cat"][data-cat="stop"]');
await tap(page, "1:6");
await page.click('#cpQPanel .cp-q-item [data-q="mark"]');
check(/The answer: 3 stops, 4 groups/.test(await page.textContent("#cpQPanel .cp-q-list")), "Mark the answer: the teacher takes a stop off (3 stops now)");
await shot(page, "3-teacher");
// Kept as the Classroom's Marking trope.
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + ":L" + i.config.level + ":" + i.key.stops.join(" ") + ":" + i.key.groups.length) : []; });
check(it.join() === "trope:L1:0:9 0:15 1:8:4", "kept in the Classroom library as Marking trope: " + it.join());
await page.click(".cp-assign-dialog [data-x]");
// From a worksheet: ready to ask at once.
await page.click('#cpQPanel [data-q="from-pdf"]');
await page.fill(".cp-ws-dialog textarea[name=paste]", "1. Circle the connecting words and mark the stop signs.");
await page.click('.cp-ws-dialog button[value="find"]');
await page.waitForSelector(".cp-ws-list li", {timeout: 15000});
check(await page.inputValue('.cp-ws-list [data-kind]') === "trope" && await page.locator(".cp-ws-list [data-finish]").count() === 0, "a worksheet's trope question is Trope, with nothing to finish");
await page.click('.cp-ws-dialog button[value="add"]');
await page.waitForTimeout(400);
check(/Trope · ready/.test(await page.textContent("#cpQPanel .cp-q-list")), "added to Ready to ask, its answer made from the trope marks");
console.log(logs.join("\n"));
await browser.close();
