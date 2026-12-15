// The whiteboard sets a question for some pesukim, as Make an assignment does in the Classroom: "Which pesukim?" under
// Select the words, Quote and narration, Mark words and Trope; "One question for each pasuk" makes one for each (a group).
// A boy answering it can tap only the words of its pesukim (the others are faded); Trope's answer is from its pesukim only.
// Local preview, fictional sign-in and fictional data only.
// Run: node scripts/class-pointer-browser-pesukim.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/pesukim-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), w = f.contentDocument.querySelector('.w[data-w="' + id + '"]'); w.scrollIntoView({block: "center"}); const r = f.getBoundingClientRect(), k = r.width / f.offsetWidth, b = w.getBoundingClientRect(); return {x: r.left + (b.left + b.width / 2) * k, y: r.top + (b.top + b.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const wordHas = (p, id, cls) => p.evaluate(([id, cls]) => !!document.querySelector("#stage iframe.lesson-webpage").contentDocument.querySelector('.w[data-w="' + id + '"]')?.classList.contains(cls), [id, cls]);
const list = () => page.evaluate(() => window.ClassPointerQuestions.list());
const pk = i => page.click(`#cpQPanel .cp-pk-b[data-i="${i}"]`);

await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const s2 = await ctx.newPage(); s2.on("pageerror", e => logs.push("S2 " + e.message));
await s2.goto(`${base}?dashboard=student&room=${room}&student=2`);
await s2.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000});
await page.bringToFront();
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
await page.fill(".cp-text-dialog input[name=chapter]", "4");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "5");
await page.click(".cp-text-dialog button.primary");
await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
await page.waitForTimeout(400);
await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");

// 1. Select the words: "Which pesukim?" with none chosen to start; Choose all / Clear all.
const btns = await page.$$eval("#cpQPanel .cp-pk-b", l => l.map(b => b.textContent + (b.classList.contains("on") ? "*" : "")));
check(btns.join(" ") === "א ב ג ד ה", "Select the words shows Which pesukim?, none chosen to start: " + btns.join(" "));
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words does Hashem say?");
await page.click('#cpQPanel [data-q="ask"]');
check(/Choose the pesukim/.test(await page.textContent("#cpQPanel")) && (await list()).length === 0, "asking with no pasuk chosen says Choose the pesukim first");
await page.click('#cpQPanel [data-q="pk-all"]');
check(await page.$$eval("#cpQPanel .cp-pk-b.on", l => l.length) === 5 && /Clear all/.test(await page.textContent('#cpQPanel [data-q="pk-all"]')), "Choose all chooses all five; the button is now Clear all");
await shot(page, "0-choose-all");
await page.click('#cpQPanel [data-q="pk-all"]');
check(await page.$$eval("#cpQPanel .cp-pk-b.on", l => l.length) === 0, "Clear all clears them");
await pk(1);
check((await page.textContent("#cpQPanel .cp-pk-head small")).trim() === "pasuk ב", "choosing only pasuk ב: the chooser says so");
await shot(page, "1-chooser");
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words does Hashem say?");
await page.click('#cpQPanel [data-q="ask"]');
let qs = await list();
const sel = qs[0];
check(sel.segs?.join() === "1", "the question is set for pasuk ב only (segs " + sel.segs + ")");
check(/pasuk ב/.test(await page.textContent(`#cpQPanel .cp-q-item[data-qid="${sel.id}"] .cp-q-where`)), "its card in the list says pasuk ב");
check(await page.$$eval("#cpQPanel .cp-pk-b.on", l => l.length) === 0, "after asking, the chooser starts again with none chosen");

// 2. The boy sees pasuk ב on the card; the other pesukim fade, and a tap on them does nothing.
await s2.bringToFront(); await s2.waitForTimeout(1500);
const card = s2.locator(`#cpQuestions .cp-q-card[data-qid="${sel.id}"]`);
check(/pasuk ב/.test(await card.locator(".cp-q-where").textContent()), "the boy's card says pasuk ב");
await card.locator('[data-a="mark"]').click(); await s2.waitForTimeout(300);
check(await wordHas(s2, "0:0", "cp-q-out") && !(await wordHas(s2, "1:0", "cp-q-out")), "while he answers, the other pesukim are faded, pasuk ב is not");
await shot(s2, "2-student-faded");
await tap(s2, "0:1");
check(!(await wordHas(s2, "0:1", "cp-q-anchor")), "a tap on pasuk א does nothing");
await tap(s2, "1:0"); await tap(s2, "1:2");
check(await wordHas(s2, "1:0", "cp-q-sel") && await wordHas(s2, "1:2", "cp-q-sel"), "his answer in pasuk ב is marked");
await s2.waitForTimeout(800);
await page.bringToFront(); await page.waitForTimeout(500);
const ans = (await page.textContent(`#cpQPanel .cp-q-item[data-qid="${sel.id}"] .cp-q-a`)).trim();
check(ans && !/no answer/.test(ans), "the teacher has his answer: " + ans);

// 3. Teacher marking the answer: only pasuk ב can be tapped.
await page.click(`#cpQPanel .cp-q-item[data-qid="${sel.id}"] [data-q="mark"]`);
check(await wordHas(page, "2:0", "cp-q-out"), "marking the answer, the teacher's other pesukim are faded too");
await tap(page, "0:0"); await tap(page, "1:1"); await tap(page, "1:3");
qs = await list();
check(qs[0].key.length && qs[0].key.every(id => id.startsWith("1:")), "the teacher's answer is only in pasuk ב: " + qs[0].key.join(" "));
await page.click(`#cpQPanel .cp-q-item[data-qid="${sel.id}"] [data-q="mark"]`);

// 4. Quote and narration, one question for each of pesukim ג and ד: a group named by them.
await page.click('#cpQPanel input[name=cpQKind][value=quote] + span');
for (const i of [2, 3]) await pk(i);
await page.check('#cpQPanel [data-q="pk-each"]');
await page.click('#cpQPanel [data-q="ask"]');
qs = await list();
const quotes = qs.filter(q => q.kind === "quote");
check(quotes.length === 2 && quotes[0].segs.join() === "2" && quotes[1].segs.join() === "3" && quotes[0].group && quotes[0].group === quotes[1].group, "One question for each pasuk: two Quote questions, ג and ד, in one group");
check(/pesukim ג–ד/.test(await page.textContent("#cpQPanel .cp-q-group-name")), "the group is named by its pesukim: " + (await page.textContent("#cpQPanel .cp-q-group-name")).trim());
await shot(page, "3-group");

// 5. Trope for pasuk ה only, kept for later: its answer is from pasuk ה's words.
await page.click('#cpQPanel input[name=cpQKind][value=trope] + span');
await pk(4);
await page.click('#cpQPanel [data-q="keep"]');
qs = await list();
const tr = qs.find(q => q.kind === "trope");
check(tr && tr.ready && tr.segs.join() === "4" && tr.key.stops.length && [...tr.key.stops, ...tr.key.groups.flat()].every(id => id.startsWith("4:")), "Trope for pasuk ה: its stops and groups are all in pasuk ה (" + tr?.key.stops.length + " stops)");

// 6. A text question with no pesukim to choose (Typed answer): no chooser.
await page.click('#cpQPanel input[name=cpQKind][value=typed] + span');
check(await page.locator("#cpQPanel .cp-pk").count() === 0, "Typed answer has no Which pesukim? (it is not on the words)");

// 7. Kept with the lesson: the pesukim come back.
const saved = await page.evaluate(() => window.ClassPointerQuestionsCore.cleanSaved(window.ClassPointerQuestions.list(), {known: new Set(window.ClassPointerText.lessonInfo().order)}));
check(saved.filter(q => q.segs).map(q => q.segs.join()).join(" ") === "1 2 3 4", "saved with the lesson, each question keeps its pesukim");

console.log(logs.join("\n"));
console.log(fails ? fails + " FAILED" : "all passed");
await browser.close();
