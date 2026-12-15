// Daily sets: the teacher makes one day's questions, saves them as a daily set in My files, and the next day opens other
// pesukim with that set chosen in Open a text: the questions come ready to ask; Put in order is listed to finish.
// Local preview, fictional sign-in and data only. Run: node scripts/class-pointer-browser-daily-sets.mjs [base URL]
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async name => { await page.waitForTimeout(400); await page.screenshot({path: `${shots}/daily-${name}.png`}); };
async function showNow() {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}
async function openText(chapter, from, to, set) {
  await page.click('.cp-source-tile[data-source="openTextLesson"]');
  await page.selectOption(".cp-text-dialog select[name=book]", "shemos");
  await page.fill(".cp-text-dialog input[name=chapter]", String(chapter));
  await page.fill(".cp-text-dialog input[name=from]", String(from)); await page.fill(".cp-text-dialog input[name=to]", String(to));
  if (set) {
    await page.waitForFunction(() => !document.querySelector(".cp-daily-pick")?.hidden, null, {timeout: 15000}).catch(() => {});
    check(!(await page.$eval(".cp-daily-pick", x => x.hidden)), "Open a text has a Daily set choice");
    await page.selectOption(".cp-text-dialog select[name=dset]", {label: set});
    await shot("1-open-text");
  }
  await page.click(".cp-text-dialog button.primary");
  if (set) return;
  await showNow();
  await page.waitForTimeout(800);
  await page.click('#cpTextPanel [data-go="questions"]');
  await page.waitForSelector("#cpQPanel");
}
const start = async () => { await page.goto(base + "?dashboard=teacher"); await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000}); };

// Day 1: Shemos 4:1–2, three questions, kept for later; saved as a daily set.
await start();
check(await page.$eval(".cp-daily-pick", x => x.hidden).catch(() => true), "with no daily sets yet, Open a text does not show the choice");
await openText(4, 1, 2);
const keep = async (kind, fill) => { await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); await page.click(`#cpQPanel input[name="cpQKind"][value="${kind}"] + span`); await fill(); await page.click('#cpQPanel [data-q="keep"]'); await page.waitForTimeout(300); };
await keep("typed", () => page.fill('#cpQPanel textarea[data-q="prompt"]', "What was Moshe worried about?"));
await keep("teichen", () => page.fill('#cpQPanel textarea[data-q="prompt"]', "Write the teichen of each line."));
await keep("order", async () => { await page.fill('#cpQPanel textarea[data-q="prompt"]', "Put the signs in order."); await page.fill('#cpQPanel textarea[data-q="events"]', "Staff\nHand\nWater"); });
check(await page.locator("#cpQPanel .cp-q-item.ready").count() === 3, "day 1: three questions ready to ask");
await page.click('#cpQPanel [data-q="daily-sets"]');
await page.waitForSelector(".cp-sets-dialog input[name=name]", {timeout: 15000});
check(/3 questions: Typed answer · Teichen · Put in order/.test(await page.textContent(".cp-sets-dialog")), "the window shows what will be kept");
await page.fill(".cp-sets-dialog input[name=name]", "Chumash every day");
await page.click('.cp-sets-dialog button[value="save"]');
await page.waitForSelector(".cp-sets-list li", {timeout: 15000}).catch(() => {});
check(/Chumash every day/.test(await page.textContent(".cp-sets-list")), "saved: the set is listed");
await shot("2-saved");
await page.click('.cp-sets-dialog button[value="cancel"]');

// Day 2: a fresh page (as the next day), Shemos 4:3–5 with the daily set chosen.
await start();
await openText(4, 3, 5, "Chumash every day");
await page.waitForSelector(".cp-ws-dialog .cp-ws-list li", {timeout: 30000}).catch(() => {});
check(await page.locator(".cp-ws-dialog .cp-ws-list li").count() === 1 && /Put the signs in order/.test(await page.inputValue(".cp-ws-list [data-prompt]")), "Put in order is listed to finish (its items are today’s)");
await shot("3-finish");
await page.click(".cp-ws-list [data-finish]");
await page.waitForTimeout(400);
const ready = await page.$$eval("#cpQPanel .cp-q-item.ready", l => l.map(x => x.textContent));
check(ready.length === 2 && /Moshe worried/.test(ready.join()) && /teichen/i.test(ready.join()), "day 2: the typed question and the teichen are ready to ask (" + ready.length + ")");
check(/Shemos 4:3/.test(await page.textContent("#cpTextPanel")), "on today's pesukim (Shemos 4:3–5)");
await shot("4-ready");
check(await page.$eval('#cpQPanel input[name="cpQKind"]:checked', x => x.value) === "order" && /Put the signs in order/.test(await page.inputValue('#cpQPanel textarea[data-q="prompt"]')), "Finish puts it in Ask a question with its wording");
// Using a set from the questions card works too, and a set can be deleted.
await page.click('#cpQPanel [data-q="daily-sets"]');
await page.waitForSelector(".cp-sets-list [data-del]", {timeout: 15000});
await page.click(".cp-sets-list [data-del]"); await page.click(".cp-sets-list [data-del]");
await page.waitForTimeout(800);
check(await page.locator(".cp-sets-list li").count() === 0, "a set can be deleted (asked twice)");
console.log(logs.join("\n"));
await browser.close();
