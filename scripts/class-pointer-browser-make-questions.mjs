// The whiteboard makes questions the way Make an assignment does in the Classroom: the text opens without its translation and
// with a Hebrew name; the kinds are tiles (the main ones, then More types); the teacher's answers stay on the text, lighter
// than the one being marked, with an eye on each question and "Only the one I'm marking"; one mark counts for every boy
// with the same answer (also a boy who gives it later); My trope (an account setting) and the subtle trope look.
// Local preview, fictional sign-in and fictional data only.
// Run: node scripts/class-pointer-browser-make-questions.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
// Which pesukim? starts with none chosen: choose all of them (when the question type has the chooser).
const chooseAll = async p => { const b = p.locator('#cpQPanel [data-q="pk-all"]'); if (await b.count() && /Choose all/.test(await b.textContent())) await b.click(); };
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log((ok ? "ok   " : "FAIL ") + msg); };
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/make-q-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const inText = (p, sel) => p.evaluate(sel => document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelectorAll(sel).length, sel);
const wordHas = (p, id, cls) => p.evaluate(([id, cls]) => !!document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelector('.w[data-w="' + id + '"]')?.classList.contains(cls), [id, cls]);
async function showNow(page) {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}

await page.goto(base + "?dashboard=teacher");
await page.evaluate(() => localStorage.removeItem("cp.myTrope"));
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const join = async n => { const s = await ctx.newPage(); s.on("pageerror", e => logs.push("S" + n + " " + e.message));
  await s.goto(`${base}?dashboard=student&room=${room}&student=${n}`);
  await s.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000}); return s; };
const s2 = await join(2), s3 = await join(3);
await page.bringToFront();
await page.click('.cp-source-tile[data-source="openTextLesson"]');
check(await page.$eval(".cp-text-dialog input[name=tr]:checked", x => x.value) === "hidden", "Open a text: the translation is hidden unless the teacher chooses it");
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "5");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
check((await page.textContent("#cpTextPanel .cp-text-titles strong")).trim() === "שמות ד, א–ה", "the text's name is Hebrew, with Hebrew numbers: " + (await page.textContent("#cpTextPanel .cp-text-titles strong")).trim());
check(await page.$eval('#cpTextPanel [data-a="tr-on"]', x => !x.checked).catch(() => false), "the Text panel shows Show translation off");
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");

// 1. Kinds as tiles: the main Chumash ones, the rest under More types.
const main = await page.$$eval("#cpQPanel .cp-q-compose > .cp-qt-grid input[name=cpQKind]", l => l.map(x => x.value));
const more = await page.$$eval("#cpQPanel .cp-qt-more input[name=cpQKind]", l => l.map(x => x.value));
check(main.join() === "select,quote,trope,wordbox,teichen,rashi,typed,who", "the main kinds are tiles: " + main.join());
check(more.join() === "mark,order,sort,match,timeline,family_tree" && !(await page.$eval("#cpQPanel .cp-qt-more", d => d.open)), "the rest are under More types (closed): " + more.join());
check(await page.locator("#cpQPanel .cp-qt svg").count() === main.length + more.length, "each tile has its line icon");
await shot(page, "1-tiles");

// 2. Two Select the words questions, asked blank and marked afterwards; the first one's answer stays on the text, lighter.
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words does Moshe say?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
let qs = await page.evaluate(() => window.ClassPointerQuestions.list());
const q1 = qs[0].id;
await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="mark"]`); await tap(page, "0:3"); await tap(page, "0:6"); await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="mark"]`);
check(await wordHas(page, "0:3", "cp-q-key") && await wordHas(page, "0:3", "cp-q-under"), "after marking, the answer stays on the text, lighter");
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words tell us who answered?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
qs = await page.evaluate(() => window.ClassPointerQuestions.list());
const q2 = qs[1].id;
await page.click(`#cpQPanel .cp-q-item[data-qid="${q2}"] [data-q="mark"]`); await tap(page, "0:0"); await tap(page, "0:1");
check(await wordHas(page, "0:0", "cp-q-key") && !(await wordHas(page, "0:0", "cp-q-under")) && await wordHas(page, "0:3", "cp-q-under"), "marking question 2: its words are strong, question 1's stay lighter");
await shot(page, "2-marks-stay");
await page.click(`#cpQPanel .cp-q-item[data-qid="${q2}"] [data-q="mark"]`);
await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="eye"]`);
check(!(await wordHas(page, "0:3", "cp-q-key")) && await wordHas(page, "0:0", "cp-q-key"), "the eye on question 1 hides its answer; question 2's stays");
await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="eye"]`);
await page.click('#cpQPanel input[name=cpQView][value=only] + span');
check(await inText(page, ".cp-q-key") === 0, "Only the one I'm marking: nothing shows while nothing is being marked");
await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="mark"]`);
check(await wordHas(page, "0:3", "cp-q-key") && !(await wordHas(page, "0:0", "cp-q-key")), "…and only that question's answer while marking it");
await page.click(`#cpQPanel .cp-q-item[data-qid="${q1}"] [data-q="mark"]`);
await page.click('#cpQPanel input[name=cpQView][value=all] + span');
check(await wordHas(page, "0:3", "cp-q-key") && await wordHas(page, "0:0", "cp-q-key"), "All: both answers show again");

// 3. A typed question: two boys give the same answer; one mark counts for both, and for a boy who gives it later.
await page.click('#cpQPanel input[name="cpQKind"][value="typed"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Why was Moshe worried?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
qs = await page.evaluate(() => window.ClassPointerQuestions.list());
const q3 = qs[2].id;
await s2.bringToFront(); await s2.waitForTimeout(1500);
await s2.fill('#cpQuestions textarea[data-a="typed"]', "They will not believe him."); await s2.waitForTimeout(1200);
await page.bringToFront();
await page.waitForFunction(q => document.querySelectorAll(`#cpQPanel .cp-q-item[data-qid="${q}"] [data-q="tmark"]`).length >= 3, q3, {timeout: 8000}).catch(() => {});
await page.click(`#cpQPanel .cp-q-item[data-qid="${q3}"] [data-q="tmark"][data-v="right"]`);
await s3.bringToFront(); await s3.waitForTimeout(800);
await s3.fill('#cpQuestions textarea[data-a="typed"]', "they will NOT believe him"); await s3.waitForTimeout(1500);
await s3.waitForSelector("#cpQuestions .cp-q-tmark.right", {timeout: 8000}).catch(() => {});
check(await s3.locator("#cpQuestions .cp-q-tmark.right").count() === 1, "a boy who gives the same answer later is marked right without the teacher marking him");
await page.bringToFront(); await page.waitForTimeout(500);
check(/2 the same/.test(await page.textContent(`#cpQPanel .cp-q-item[data-qid="${q3}"]`)), "the teacher sees “2 the same” beside the answers");
await page.click(`#cpQPanel .cp-q-item[data-qid="${q3}"] .cp-q-row:nth-child(2) [data-q="tmark"][data-v="half"]`);
await s2.bringToFront(); await s2.waitForTimeout(1200);
check(await s2.locator("#cpQuestions .cp-q-tmark.half").count() === 1, "marking one of them ½ changes it for every boy with that answer");
await page.bringToFront();
await page.evaluate(q => document.querySelector(`#cpQPanel .cp-q-item[data-qid="${q}"]`)?.scrollIntoView({block: "center"}), q3);
await shot(page, "3-same-answers");

// 4. My trope: the teacher chooses his stops once (kept with his account in My files); the trope question uses them.
await page.click('#cpQPanel input[name="cpQKind"][value="trope"] + span');
await page.click('#cpQPanel [data-q="my-trope"]');
await page.waitForSelector(".cp-trope-dialog");
for (const id of await page.$$eval(".cp-trope-dialog input[name=m]:checked", l => l.map(x => x.value))) await page.uncheck(`.cp-trope-dialog input[value="${id}"]`);
await page.check('.cp-trope-dialog input[value="etnachta"]');
await shot(page, "4-my-trope");
await page.click('.cp-trope-dialog button[value="save"]');
await page.waitForTimeout(800);
check(await page.$eval('#cpQPanel [data-q="level"]', s => s.value) === "mine" && /אתנחתא/.test(await page.$eval('#cpQPanel [data-q="level"] option[value=mine]', o => o.textContent)), "Stops to mark is now My trope (אתנחתא)");
const kept = await page.evaluate(() => window.ClassPointerDailySets.settings().then(s => s.tropeMarks?.join()));
check(kept === "etnachta", "My trope is kept in My files: " + kept);
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
qs = await page.evaluate(() => window.ClassPointerQuestions.list());
const tq = qs[3];
const lvl1 = await page.evaluate(() => { const info = window.ClassPointerText.lessonInfo(), TC = window.ClassPointerTextCore; const words = info.segments.flatMap((s, i) => TC.words(s.he).map((w, k) => ({id: TC.wordId(i, k), seg: i, text: w}))); return window.ClassPointerQuestionsCore.tropeKey(words, 1).stops.join(); });
check(tq.level === "mine" && tq.marks.join() === "etnachta" && tq.key.stops.join() === lvl1, "the trope question's stops follow My trope (etnachta and sof pasuk): " + tq.key.stops.length + " stops");
// Subtle on the boy's text: a thin line under a group, a small stop sign after a stop.
await s2.bringToFront(); await s2.waitForTimeout(1500);
const tc = s2.locator("#cpQuestions .cp-q-card").last();
await tc.locator('[data-a="cat"][data-cat="group"]').click(); await tap(s2, "0:0"); await tap(s2, "0:2");
await tc.locator('[data-a="cat"][data-cat="stop"]').click(); await tap(s2, "0:2");
const tags = await s2.evaluate(() => [...document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelectorAll(".cp-q-tag")].map(t => t.textContent));
const shadow = await s2.evaluate(() => { const w = document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelector('.w[data-w="0:1"]'); const cs = getComputedStyle(w); return cs.backgroundImage + " | " + cs.boxShadow; });
check(tags.includes("🛑") && /none/.test(shadow.split(" | ")[0]) && /inset/.test(shadow), "the boy's trope is subtle: a thin line under the group, 🛑 after a stop (" + tags.join(" ") + ")");
await shot(s2, "5-student-trope");
console.log(logs.join("\n"));
console.log(fails ? fails + " FAILED" : "all passed");
await browser.close();
