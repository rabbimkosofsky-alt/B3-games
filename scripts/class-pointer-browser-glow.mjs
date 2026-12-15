// Stage 5: how each boy is doing, at a glance. Red: has not started; purple: nothing new for 2 minutes while a question
// is open; orange: a wrong answer; and each boy's score. In the questions card, and on the Student Screens tiles.
// Teacher + two students. Local preview, fictional sign-in only. The 2 minutes are skipped by moving the teacher's clock.
// Run: node scripts/class-pointer-browser-glow.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
// Which pesukim? starts with none chosen: choose all of them (when the question type has the chooser).
const chooseAll = async p => { const b = p.locator('#cpQPanel [data-q="pk-all"]'); if (await b.count() && /Choose all/.test(await b.textContent())) await b.click(); };
const root = process.argv[2] || "http://localhost:8001/";
const base = new URL("class-pointer-prototype/classroom.html", root).href;
const shots = "class-pointer-shots"; mkdirSync(shots, {recursive: true});
const browser = await chromium.launch({channel: "chrome"});
const ctx = await browser.newContext({viewport: {width: 1500, height: 900}});
// A moving picture stands in for the screen a boy chooses to share (as in e2e-staging/student-screens-light.spec.ts).
await ctx.addInitScript(() => {
  if (!navigator.mediaDevices) return;
  Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {configurable: true, value: async () => {
    const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const g = c.getContext("2d"); let f = 0;
    const paint = () => { f++; g.fillStyle = "#f8fafc"; g.fillRect(0, 0, 1280, 720); g.fillStyle = "#0f172a"; g.font = "56px sans-serif"; g.fillText("Student screen " + f, 80, 120); };
    paint(); setInterval(paint, 200); return c.captureStream(5);
  }});
});
const page = await ctx.newPage();
const logs = []; page.on("pageerror", e => logs.push("T " + e.message));
page.on("dialog", d => d.accept());
const check = (ok, msg) => console.log((ok ? "ok   " : "FAIL ") + msg);
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/glow-${name}.png`}); };
const wordPoint = (p, id) => p.evaluate(id => { const f = document.querySelector("#stage iframe.lesson-webpage"), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; const w = f.contentDocument.querySelector('.w[data-w="' + id + '"]').getBoundingClientRect(); return {x: r.left + (w.left + w.width / 2) * k, y: r.top + (w.top + w.height / 2) * k}; }, id);
const tap = async (p, id) => { const pt = await wordPoint(p, id); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300); };
const strip = () => page.$$eval("#cpQPanel .cp-q-class li", l => l.map(x => x.className + ":" + x.querySelector("span").textContent + " " + x.querySelector("b").textContent));
const waitStrip = (re) => page.waitForFunction(re => new RegExp(re).test([...document.querySelectorAll("#cpQPanel .cp-q-class li")].map(x => x.className + ":" + x.querySelector("span").textContent + " " + x.querySelector("b").textContent).join("|")), re, {timeout: 8000}).catch(() => {});
async function showNow(page) {
  await page.waitForFunction(() => document.getElementById("cpTextPanel") && window.ClassPointerPdf?.isOpen?.() && document.querySelector('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go'), null, {timeout: 30000});
  await page.waitForTimeout(400);
  await page.click('#fttAnnotate .fa-act[data-action="quick-stop"].fa-go');
  await page.waitForFunction(() => window.ClassPointerPdf?.isBoardShared?.(), null, {timeout: 10000});
}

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
await page.fill(".cp-text-dialog input[name=from]", "1"); await page.fill(".cp-text-dialog input[name=to]", "2");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
check(!(await page.$("#cpQPanel .cp-q-class")), "no strip before any question is asked");
// 1. Select the words, with the answer marked; 2. a typed question.
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Which words does Moshe say?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
await page.click('#cpQPanel [data-q="mark"]'); await tap(page, "0:3"); await tap(page, "0:6"); await page.click('#cpQPanel [data-q="mark"]');
await page.click('#cpQPanel input[name="cpQKind"][value="typed"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Why was Moshe afraid?");
await chooseAll(page); await page.click('#cpQPanel [data-q="ask"]');
await waitStrip("red.*Demo Student 2.*0%.*red.*Demo Student 3");
const s0 = await strip();
check(s0.length === 2 && s0.every(x => /^red:/.test(x)), "both boys are red (not started): " + s0.join(" | "));
// Student 2 answers wrong; student 3 answers right.
for (const [s, from, to] of [[s2, "0:0", "0:2"], [s3, "0:3", "0:6"]]) {
  await s.bringToFront(); await s.waitForTimeout(1500);
  await s.click('#cpQuestions .cp-q-card button[data-a="mark"]'); await tap(s, from); await tap(s, to);
}
await page.bringToFront();
await waitStrip("orange:Demo Student 2 0%.*ok:Demo Student 3 50%");
const s1 = await strip();
check(s1.some(x => /^orange:Demo Student 2 0%/.test(x)), "a wrong answer: orange, 0%: " + s1.join(" | "));
check(s1.some(x => /^ok:Demo Student 3 50%/.test(x)), "a right answer (1 of 2 asked): no glow, 50%");
await page.evaluate(() => document.querySelector("#cpQPanel")?.scrollIntoView({block: "start"}));
await shot(page, "1-strip");
// Two minutes later (the teacher's clock moved on), with the typed question still open and unanswered: purple.
await page.evaluate(() => { window.__realNow = Date.now; Date.now = () => window.__realNow.call(Date) + 130000; });
await waitStrip("purple:Demo Student 2.*purple:Demo Student 3");
const s4 = await strip();
check(s4.every(x => /^purple:/.test(x)), "no answer for 2 minutes: purple, before orange: " + s4.join(" | "));
// Student 3 answers the typed one: he is working again.
await s3.bringToFront(); await s3.fill('#cpQuestions textarea[data-a="typed"]', "He thought they would not believe him."); await s3.waitForTimeout(1200);
await page.bringToFront();
await waitStrip("ok:Demo Student 3");
check((await strip()).some(x => /^ok:Demo Student 3/.test(x)), "after he answers, the purple goes away");
await page.evaluate(() => { Date.now = window.__realNow; });
// Student Screens: the same colors and scores on the tiles.
await page.click('.cp-workspace-tab[data-workspace="screens"]').catch(e => logs.push("no screens tab: " + e.message));
await page.waitForTimeout(1500);
for (const s of [s2, s3]) {
  await s.bringToFront();
  const btn = s.locator(".board-share-btn");
  const seen = await btn.isVisible().catch(() => false);
  if (!seen) { logs.push("no Share My Screen button on a student's screen"); continue; }
  const [popup] = await Promise.all([ctx.waitForEvent("page", {timeout: 8000}).catch(() => null), btn.click()]);
  if (!popup) { logs.push("the sharing window did not open"); continue; }
  popup.on("console", m => { if (m.type() === "error") logs.push("share window: " + m.text().slice(0, 160)); });
  await popup.waitForLoadState().catch(() => {});
  await popup.waitForTimeout(1500);
  const b = popup.locator("button:visible").first();
  logs.push("share window buttons: " + (await popup.locator("button:visible").allTextContents()).join(" / ").slice(0, 160));
  await b.click({timeout: 8000}).catch(e => logs.push("share click: " + e.message.slice(0, 120)));
}
await page.bringToFront();
const tiles = await page.waitForFunction(() => document.querySelectorAll(".board-tile").length >= 2, null, {timeout: 25000}).then(() => true, () => false);
if (tiles) {
  await page.waitForTimeout(2500);
  const t = await page.$$eval(".board-tile", l => l.map(x => (x.dataset.cpGlow || "none") + ":" + x.querySelector(".board-name")?.textContent + ":" + (x.querySelector(".cp-tile-pct")?.textContent || "")));
  check(t.some(x => /^orange:Demo Student 2:0%$/.test(x)) && t.some(x => /^none:Demo Student 3:\d+%$/.test(x)), "Student Screens tiles glow and show the score: " + t.join(" | "));
  await shot(page, "2-tiles");
} else {
  // The local preview has no server to give the sharing window its ticket, so no real tiles come. Make two tiles the way
  // student-boards.js makeTile() does (div.board-tile with span.board-name) and check the colors and scores on them.
  console.log("note Student Screens: no real screen tiles in the local preview (sharing needs the server's ticket); checking on tiles made like student-boards.js makes them");
  await page.evaluate(() => {
    const grid = document.createElement("div"); grid.id = "glowCheckGrid"; grid.style.cssText = "position:fixed;left:180px;top:140px;z-index:50;display:grid;grid-template-columns:repeat(2,360px);gap:24px;padding:24px;background:#eef2f6;border-radius:14px";
    for (const name of ["Demo Student 2", "Demo Student 3"]) { const t = document.createElement("div"); t.className = "board-tile"; const n = document.createElement("span"); n.className = "board-name"; n.textContent = name; t.append(n); grid.append(t); }
    document.body.append(grid);
  });
  await page.waitForTimeout(2000);
  const t = await page.$$eval(".board-tile", l => l.map(x => (x.dataset.cpGlow || "none") + ":" + x.querySelector(".board-name")?.textContent + ":" + (x.querySelector(".cp-tile-pct")?.textContent || "")));
  // Student 3's typed answer is not marked yet, so it does not count: 1 of 2 = 50%.
  check(t.some(x => /^orange:Demo Student 2:0%$/.test(x)) && t.some(x => /^none:Demo Student 3:50%$/.test(x)), "tiles (made like Student Screens tiles) glow and show the score: " + t.join(" | "));
  await shot(page, "2-tiles-simulated");
  await page.evaluate(() => document.getElementById("glowCheckGrid")?.remove());
}
// Back on My Whiteboard: Resume presenting brings the text back with its questions and answers.
await page.click('.cp-workspace-tab[data-workspace="teach"]').catch(e => logs.push("teach tab: " + e.message));
await page.waitForSelector("#cpResumePresenting:not([hidden])", {timeout: 10000}).catch(() => {});
await page.click("#cpResumePresenting").catch(e => logs.push("resume: " + e.message.slice(0, 100)));
await page.waitForFunction(() => document.querySelector("#stage iframe.lesson-webpage")?.contentDocument?.querySelectorAll(".w[data-w]").length > 0, null, {timeout: 20000}).catch(() => {});
await page.waitForTimeout(1500);
check(/שמות ד, א–ב/.test(await page.textContent("#cpTextPanel strong").catch(() => "")) && /2 asked/.test(await page.textContent("#cpQPanel .cp-q-sub").catch(() => "")), "after Student Screens, Resume presenting brings back the text with its 2 questions");
check((await strip()).length === 2, "and the boys' answers (the strip is still there)");
console.log(logs.join("\n"));
await browser.close();
