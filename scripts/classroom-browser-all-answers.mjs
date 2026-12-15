// All answers, big: every answer to one question on most of the screen, the same answers as one card, marked with
// large ✓ / ½ / ✗ buttons (one mark for everyone with that answer); ◀ ▶ go to the other questions. It opens from
// Mark by question and from a boy's work. Local preview with fictional data only.
// Run: node scripts/classroom-browser-all-answers.mjs [base URL of the preview] (screenshots go to ./classroom-shots)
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
const TITLE = "All answers (browser check)";

await page.goto(base); await page.waitForSelector("#view > *");
await page.evaluate(() => localStorage.clear());

// 1. The teacher: a Chumash text, a blank "select the words" question and a typed question.
await as(page, "teacher-a", "#/make?fresh=1");
await page.fill("#title", TITLE);
await page.click("button.source[data-kind=text]");
await page.waitForFunction(() => document.querySelectorAll("dialog [data-grid] .pk").length > 0); await page.waitForTimeout(400);
await page.click("dialog button[value=ok]"); await page.waitForSelector("#sheet .text-page .w"); await page.waitForTimeout(800);
await page.click(".add-item [data-add=select]"); await page.click(".pk-choose [data-pick-add]"); await page.waitForTimeout(400);
await page.click(".add-item [data-add=typed]"); await page.waitForTimeout(400);
await page.locator(".items-editor .item").last().locator("[data-prompt]").fill("Why did Moshe say they would not believe him?");
await page.waitForTimeout(600);
await page.click("#assign"); await page.waitForSelector("#assign-form");
await page.check("input[name=class][value=demo-gimmel]");
await page.click("#go"); await page.waitForSelector("#recent .recent");
const ids = await page.evaluate(async t => { const {data, ctx} = window.SchoolClassroom; const l = await data.library(ctx.viewer, {folderId: "all"});
  const a = l.find(r => r.assignment.title === t).assignment; return {id: a.id, sel: a.items.find(i => i.type === "select").id, q: a.items.find(i => i.type === "select").config.questions[0].id, typed: a.items.find(i => i.type === "typed").id}; }, TITLE);

// 2. Boys answer: boys 1 and 2 the same words and the same typed answer; boy 3 different.
const answer = async (who, words, text) => {
  await as(page, who, "#/home");
  await page.click(`.recent:has-text('${TITLE}')`);
  await page.waitForSelector("#sheet .text-page .w", {timeout: 8000}); await page.waitForTimeout(900);
  await page.click(`[data-item="${ids.sel}"] [data-cat="${ids.q}"]`);
  const all = await page.$$eval("#sheet .w[data-w]", l => l.map(w => w.dataset.w));
  for (const n of words) await page.click(`#sheet .w[data-w="${all[n]}"]`);
  await page.fill(`[data-item="${ids.typed}"] [data-typed]`, text);
  await page.waitForTimeout(1200);
};
await answer("student-gimmel-01", [1, 2], "Because they had not seen a sign yet.");
await answer("student-gimmel-02", [2, 1], "because they had not seen a sign yet");
await answer("student-gimmel-03", [5, 6], "He was humble.");

// 3. Mark by question → All answers on the first question: most of the screen, the same answers as one card.
await as(page, "teacher-a", "#/home");
await page.click(`a.recent:has-text('${TITLE}')`); await page.waitForTimeout(1200);
await page.click("[data-mark-all]"); await page.waitForSelector(".mark-q");
await page.click(`section[data-item="${ids.sel}"] [data-aa]`);
await page.waitForSelector("dialog.aa-full[open] .aa-card");
const box = await page.$eval("dialog.aa-full", d => { const r = d.getBoundingClientRect(); return {w: r.width / innerWidth, h: r.height / innerHeight}; });
check(box.w > 0.9 && box.h > 0.9, `All answers takes most of the screen (${Math.round(box.w * 100)}% wide, ${Math.round(box.h * 100)}% high)`);
let cards = await page.$$eval("dialog.aa-full .aa-card", l => l.map(c => c.textContent.replace(/\s+/g, " ").trim()));
check(cards.length >= 2 && /2 the same/.test(cards[0]) && /Gimmel Student 1/.test(cards[0]) && /Gimmel Student 2/.test(cards[0]), "boys 1 and 2 are one card: " + cards[0].slice(0, 90));
const fs = await page.$eval("dialog.aa-full .aa-card .aa-text", e => parseFloat(getComputedStyle(e).fontSize));
check(fs >= 24, "the answers are big (" + fs + "px)");
check(await page.locator("dialog.aa-full .aa-card").first().locator(".aa-mk").count() === 3, "each answer has big ✓ Right, ½ Partly, ✗ Not right buttons");
await page.screenshot({path: `${shots}/all-answers-1-big.png`});

// 4. ✓ on their card marks both; ✗ on boy 3.
await page.locator("dialog.aa-full .aa-card").first().locator(".aa-mk.full").click(); await page.waitForTimeout(1000);
check(await page.locator("dialog.aa-full .aa-card").first().locator(".aa-mk.full.on").count() === 1 && /for all 2/.test(await page.locator("dialog.aa-full .aa-card").first().locator(".aa-state").textContent()), "✓ on their card: marked right for both");
const third = page.locator("dialog.aa-full .aa-card", {hasText: "Gimmel Student 3"});
await third.locator(".aa-mk.none").click(); await page.waitForTimeout(1000);
check(await page.locator("dialog.aa-full .aa-card", {hasText: "Gimmel Student 3"}).locator(".aa-mk.none.on").count() === 1, "✗ on boy 3's card");
check(await page.locator("dialog.aa-full .aa-card.right").count() === 1 && await page.locator("dialog.aa-full .aa-card.wrong").count() >= 1, "the cards show green for right, orange for not right");
await page.screenshot({path: `${shots}/all-answers-2-marked.png`});

// 5. ▶ to the typed question: the same typed answer (other capitals and dot) is one card; ½ for it.
await page.click("dialog.aa-full [data-aa-go='1']"); await page.waitForTimeout(500);
check(/Why did Moshe/.test(await page.textContent("dialog.aa-full #aaTitle")), "▶ goes to the next question");
check(/To check \(\d\)/.test(await page.textContent("dialog.aa-full .aa-bar")), "the typed answers are to check: " + (await page.textContent("dialog.aa-full .aa-bar .seg-tabs")).replace(/\s+/g, " ").trim());
cards = await page.$$eval("dialog.aa-full .aa-card", l => l.map(c => c.textContent.replace(/\s+/g, " ").trim()));
check(/2 the same/.test(cards[0]), "the same typed answer is one card: " + cards[0].slice(0, 80));
await page.locator("dialog.aa-full .aa-card").first().locator(".aa-mk.half").click(); await page.waitForTimeout(1000);
check(await page.locator("dialog.aa-full .aa-card").first().locator(".aa-mk.half.on").count() === 1, "½ marks them partly right");
await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(400);
check(/Select|words/i.test(await page.textContent("dialog.aa-full #aaTitle")) || !(/Why did Moshe/.test(await page.textContent("dialog.aa-full #aaTitle"))), "the ← key goes back to question 1");
await page.screenshot({path: `${shots}/all-answers-3-typed.png`});

// 6. Closed: Mark by question shows the new totals.
await page.click("dialog.aa-full [data-aa-close]"); await page.waitForTimeout(1200);
const tt = Object.fromEntries(await page.$$eval(".mark-totals tbody tr", r => r.map(x => [x.querySelector("th").textContent.trim(), x.querySelectorAll("td")[1].textContent.trim()])));
check(/^1\.5 \//.test(tt["Gimmel Student 1"] ?? "") && /^1\.5 \//.test(tt["Gimmel Student 2"] ?? "") && /^0 \//.test(tt["Gimmel Student 3"] ?? ""), "Mark by question has the marks: " + JSON.stringify(tt));

// 7. From a boy's work: All answers opens the same big view.
await page.locator(".mark-totals tbody tr", {hasText: "Gimmel Student 3"}).locator("th a").click();
await page.waitForSelector("[data-all-answers]"); await page.waitForTimeout(600);
await page.locator("[data-all-answers]").first().click();
await page.waitForSelector("dialog.aa-full[open] .aa-card");
check(await page.locator("dialog.aa-full .aa-card.me").count() === 1, "from a boy's work: the big view, his answer outlined");
await page.screenshot({path: `${shots}/all-answers-4-from-work.png`});
// Phone width: still usable.
await page.setViewportSize({width: 390, height: 800}); await page.waitForTimeout(400);
const over = await page.$eval("dialog.aa-full", d => d.scrollWidth - d.clientWidth);
check(over <= 1, "at phone width it fits (no sideways scroll)");
await page.screenshot({path: `${shots}/all-answers-5-phone.png`});

console.log(errors.join("\n"));
console.log(failed ? failed + " FAILED" : "all passed");
await browser.close();
