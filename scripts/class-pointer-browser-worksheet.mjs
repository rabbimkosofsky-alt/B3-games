// Questions from a worksheet PDF, live: the teacher picks a worksheet, checks the questions found, adds them to Ready to ask,
// finishes one that needs more in Ask a question, and asks one; the boy gets it. Local preview, fictional data only.
// Run: node scripts/class-pointer-browser-worksheet.mjs [base URL of the preview] (needs classroom/samples/sample-worksheet.pdf)
import {chromium} from "playwright-core";
import {mkdirSync, writeFileSync} from "node:fs";
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/worksheet-${name}.png`}); };
async function showNow(page) {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}

await page.goto(base + "?dashboard=teacher");
await page.waitForFunction(() => document.querySelector("#joinLink")?.value, null, {timeout: 30000});
const room = new URL(await page.inputValue("#joinLink")).searchParams.get("room");
const stu = await ctx.newPage(); stu.on("pageerror", e => logs.push("S " + e.message));
await stu.goto(`${base}?dashboard=student&room=${room}&student=2`);
await stu.waitForFunction(() => /Admitted|connected/i.test(document.querySelector("#connectionStatus")?.textContent || ""), null, {timeout: 30000});
await page.bringToFront();
await page.click('.cp-source-tile[data-source="openTextLesson"]');
await page.selectOption(".cp-text-dialog select[name=book]", "bereishis");
await page.fill(".cp-text-dialog input[name=chapter]", "1");
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "5");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
check(await page.locator('#cpQPanel [data-q="from-pdf"]').count() === 1, "Ask a question has “Questions from a worksheet PDF…”");
await page.click('#cpQPanel [data-q="from-pdf"]');
await page.waitForSelector(".cp-ws-dialog input[type=file]");
await page.setInputFiles(".cp-ws-dialog input[type=file]", "classroom/samples/sample-worksheet.pdf");
await page.click('.cp-ws-dialog button[value="find"]');
await page.waitForSelector(".cp-ws-list li", {timeout: 20000}).catch(() => {});
const rows = await page.$$eval(".cp-ws-list li", l => l.map(li => li.querySelector("[data-kind]").value + ": " + li.querySelector("[data-prompt]").value));
check(rows.length >= 2, "the questions on the PDF are found (" + rows.length + "):\n      " + rows.join("\n      "));
await shot(page, "1-found");
// Make the last one Put in order (it needs its items): it waits to be finished.
const last = rows.length - 1;
await page.selectOption(`.cp-ws-list li[data-i="${last}"] [data-kind]`, "order");
check(await page.locator(`.cp-ws-list li[data-i="${last}"] [data-finish]`).count() === 1, "a kind that needs more says “Finish it in Ask a question”");
const finish = rows.map((r, i) => i === last || /^(who|match|amdat|order|sort):/.test(r) ? i : -1).filter(i => i >= 0);
await page.click('.cp-ws-dialog button[value="add"]');
await page.waitForTimeout(600);
const ready = await page.locator("#cpQPanel .cp-q-item.ready").count();
check(ready === rows.length - finish.length, `the ready ones are in Ready to ask (${ready}); ${finish.length} to finish`);
check(await page.locator(".cp-ws-list li").count() === finish.length, "the ones to finish stay in the window");
// Finish the last one (Put in order); the others are finished the same way.
await page.click(`.cp-ws-list li:last-child [data-finish]`);
await page.waitForTimeout(500);
check(await page.locator(".cp-ws-list li").count() === finish.length - 1, "Finish takes it out of the window");
if (finish.length > 1) await page.click('.cp-ws-dialog button[value="cancel"]');
await page.waitForTimeout(300);
check(await page.$eval('#cpQPanel input[name="cpQKind"]:checked', x => x.value) === "order" && (await page.inputValue('#cpQPanel textarea[data-q="prompt"]')) === rows[last].replace(/^\w+: /, ""), "Ask a question is on Put in order with the worksheet's question in it");
await page.fill('#cpQPanel textarea[data-q="events"]', "Light\nThe sky\nDry land");
await page.click('#cpQPanel [data-q="keep"]');
await page.waitForTimeout(400);
check(await page.locator("#cpQPanel .cp-q-item.ready").count() === ready + 1, "once finished, it is kept in Ready to ask too");
check(await stu.locator("#cpQuestions .cp-q-card, #cpQuestions article").count() === 0, "the boy sees none of them yet");
await page.click('#cpQPanel [data-q="ask-ready"] >> nth=0');
await stu.waitForSelector("#cpQuestions article, #cpQuestions .cp-q-card", {timeout: 10000}).catch(() => {});
const got = await stu.evaluate(() => document.querySelector("#cpQuestions")?.textContent || "");
check(got.includes(rows[0].replace(/^\w+: /, "").slice(0, 25)), "Ask now: the boy gets the first worksheet question");
await shot(page, "2-ready");
console.log(logs.join("\n"));
await browser.close();
