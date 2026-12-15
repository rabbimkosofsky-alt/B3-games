// All answers, big, on the whiteboard (as the Classroom's All answers): every boy's answer to one asked question on most
// of the screen, the same answers as one card; ✓ ½ ✗ mark a card for every boy with that answer; ◀ ▶ and the arrow keys
// go to the other questions; new answers come in while it is open. Local preview, fictional sign-in and data only.
// Run: node scripts/class-pointer-browser-all-answers.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/all-answers-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), w = f.contentDocument.querySelector('.w[data-w="' + id + '"]'); w.scrollIntoView({block: "center"}); const r = f.getBoundingClientRect(), k = r.width / f.offsetWidth, b = w.getBoundingClientRect(); return {x: r.left + (b.left + b.width / 2) * k, y: r.top + (b.top + b.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };

await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const join = async n => { const s = await ctx.newPage(); s.on("pageerror", e => logs.push("S" + n + " " + e.message));
  await s.goto(`${base}?dashboard=student&room=${room}&student=${n}`);
  await s.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000}); return s; };
const s2 = await join(2), s3 = await join(3);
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

// Question 1: typed. Question 2: select the words, with the teacher's answer.
await page.click('#cpQPanel input[name=cpQKind][value=typed] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Why was Moshe afraid they would not believe him?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
await page.click('#cpQPanel input[name=cpQKind][value=select] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words does Moshe say?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
const qs = await page.evaluate(() => window.ClassPointerQuestions.list());
await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[1].id}"] [data-q="mark"]`); await tap(page, "0:3"); await tap(page, "0:5"); await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[1].id}"] [data-q="mark"]`);

// Boy 2 types an answer; both boys select the words (boy 2 right, boy 3 not).
const type = async (s, text) => { await s.bringToFront(); await s.waitForSelector(`#cpQuestions .cp-q-card[data-qid="${qs[0].id}"] textarea[data-a="typed"]`, {timeout: 15000}); await s.fill(`#cpQuestions .cp-q-card[data-qid="${qs[0].id}"] textarea[data-a="typed"]`, text); await s.waitForTimeout(900); };
await type(s2, "They had no sign.");
const sel = async (s, a, b) => { await s.bringToFront(); await s.locator(`#cpQuestions .cp-q-card[data-qid="${qs[1].id}"] [data-a="mark"]`).click(); await tap(s, a); await tap(s, b); await s.waitForTimeout(700); };
await sel(s2, "0:3", "0:5"); await sel(s3, "0:0", "0:1");

// Open All answers on question 1.
await page.bringToFront(); await page.waitForTimeout(800);
await page.click(`#cpQPanel .cp-q-item[data-qid="${qs[0].id}"] [data-q="big"]`);
await page.waitForSelector("dialog.cp-aa[open] .cp-aa-card");
const box = await page.$eval("dialog.cp-aa", d => { const r = d.getBoundingClientRect(); return {w: r.width / innerWidth, h: r.height / innerHeight}; });
check(box.w > 0.9 && box.h > 0.9, `All answers takes most of the screen (${Math.round(box.w * 100)}% wide, ${Math.round(box.h * 100)}% high)`);
check(/No answer yet: .*3/.test(await page.textContent("dialog.cp-aa .cp-aa-none")), "the boy with no answer yet is listed: " + (await page.textContent("dialog.cp-aa .cp-aa-none")).trim());
const size = await page.$eval("dialog.cp-aa .cp-aa-text", e => parseFloat(getComputedStyle(e).fontSize));
check(size >= 20, "the answer is big (" + size + "px)");

// Boy 3 gives the same answer while it is open: the same card, "2 the same". ✓ marks both.
await type(s3, "they had no sign");
await page.bringToFront(); await page.waitForTimeout(800);
let cards = await page.$$eval("dialog.cp-aa .cp-aa-card", l => l.map(c => c.textContent.replace(/\s+/g, " ").trim()));
check(cards.length === 1 && /2 the same/.test(cards[0]), "boy 3's answer comes in while it is open; the same answer is one card: " + cards[0]);
await page.locator("dialog.cp-aa .cp-aa-card").first().locator('[data-v="right"]').click(); await page.waitForTimeout(500);
await s3.bringToFront(); await s3.waitForTimeout(1000);
check(/Right/.test(await s3.textContent(`#cpQuestions .cp-q-card[data-qid="${qs[0].id}"]`)), "boy 3 sees ✓ Right (one mark for both)");
// Boy 2 changes his answer: a new card at the end; ✗ on it.
await type(s2, "Pharaoh would not listen.");
await page.bringToFront(); await page.waitForTimeout(800);
cards = await page.$$eval("dialog.cp-aa .cp-aa-card", l => l.map(c => c.textContent.replace(/\s+/g, " ").trim()));
check(cards.length === 2 && /no sign/.test(cards[0]) && /Pharaoh/.test(cards[1]), "boy 2's new answer is a new card at the end; the first card stays first");
await page.locator("dialog.cp-aa .cp-aa-card").nth(1).locator('[data-v="wrong"]').click(); await page.waitForTimeout(500);
check(await page.locator("dialog.cp-aa .cp-aa-card.right").count() === 1 && await page.locator("dialog.cp-aa .cp-aa-card.wrong").count() === 1, "✓ and ✗ show on the cards (green, orange)");
await shot(page, "wb-1-typed");

// ▶ to question 2 (select): the answers are checked against the teacher's; Show the class puts one on the board.
await page.bringToFront();
await page.keyboard.press("ArrowRight"); await page.waitForTimeout(400);
check(/Which words/.test(await page.textContent("dialog.cp-aa #cpAaTitle")), "the → key goes to question 2");
check(await page.locator("dialog.cp-aa .cp-aa-auto.right").count() === 1 && await page.locator("dialog.cp-aa .cp-aa-auto.wrong").count() === 1, "select the words: each answer shows ✓ or ✗ against the teacher's answer");
await page.locator("dialog.cp-aa .cp-aa-card", {hasText: "✓ Right"}).locator('[data-aa="board"]').click(); await page.waitForTimeout(500);
check(await page.locator("dialog.cp-aa .cp-aa-board.on").count() === 1, "Show the class: that answer is on the board");
await shot(page, "wb-2-select");
await page.click('dialog.cp-aa [data-aa="prev"]'); await page.waitForTimeout(300);
check(/afraid/.test(await page.textContent("dialog.cp-aa #cpAaTitle")), "◀ goes back to question 1");
await page.click('dialog.cp-aa [data-aa="close"]'); await page.waitForTimeout(300);
check(await page.locator("dialog.cp-aa").count() === 0, "✕ closes it");

console.log(logs.join("\n"));
console.log(fails ? fails + " FAILED" : "all passed");
await browser.close();
