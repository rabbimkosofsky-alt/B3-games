// Timeline and Family tree live: each boy makes his own (events in date order; people and whose child each is, drawn as a
// tree); the teacher sees them, marks them, and the tree is checked against the teacher's relationships. Kept as the
// Classroom's Timeline and Family tree.
// Local preview, fictional sign-in and fictional Classroom data only.
// Run: node scripts/class-pointer-browser-timeline-tree.mjs [base URL of the preview] (screenshots go to ./class-pointer-shots)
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
const shot = async (p, name) => { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({path: `${shots}/timeline-tree-${name}.png`}); };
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
await page.fill(".cp-text-dialog input[name=chapter]", "6");
await page.fill(".cp-text-dialog input[name=from]", "20"); await page.fill(".cp-text-dialog input[name=to]", "20");
await page.click(".cp-text-dialog button.primary");
await showNow(page);
await page.waitForTimeout(800);
await page.click('#cpTextPanel [data-go="questions"]');
await page.waitForSelector("#cpQPanel");
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="timeline"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Make a timeline of Moshe's life.");
await page.click('#cpQPanel [data-q="ask"]');
await page.$eval("#cpQPanel .cp-qt-more", d => { d.open = true; }); // More types
await page.click('#cpQPanel input[name="cpQKind"][value="family_tree"] + span');
await page.fill('#cpQPanel textarea[data-q="prompt"]', "Build the family tree.");
await page.fill('#cpQPanel textarea[data-q="relations"]', "Moshe → Amram\nAharon → Amram");
await page.click('#cpQPanel [data-q="ask"]');
check(/Checked: Moshe → Amram · Aharon → Amram/.test(await page.textContent("#cpQPanel .cp-q-list")), "asked both; the tree's relationships to check are listed for the teacher");

await stu.bringToFront();
await stu.waitForSelector('#cpQuestions [data-a="ft-add"]', {timeout: 10000}).catch(() => {});
await stu.waitForTimeout(1000);
const tl = stu.locator("#cpQuestions .cp-q-card").nth(0), ft = stu.locator("#cpQuestions .cp-q-card").nth(1);
await tl.locator('[data-a="tl-add"]').click(); await tl.locator('[data-a="tl-add"]').click();
await tl.locator('[data-a="tl"][data-k="date"][data-i="0"]').fill("2448");
await tl.locator('[data-a="tl"][data-k="text"][data-i="0"]').fill("Leaving Mitzrayim");
await tl.locator('[data-a="tl"][data-k="picture"][data-i="0"]').fill("🌊");
await tl.locator('[data-a="tl"][data-k="date"][data-i="1"]').fill("2368");
await tl.locator('[data-a="tl"][data-k="text"][data-i="1"]').fill("Moshe is born");
const shown = await tl.locator(".cp-q-timeline li").allTextContents();
check(shown.length === 2 && /^2368/.test(shown[0]) && /^2448🌊/.test(shown[1]), "his timeline is drawn in date order as he types: " + shown.join(" | "));
// Family tree: three people; typing a name and pressing + Person straight away works.
for (const name of ["Amram", "Moshe", "Aharon"]) {
  await ft.locator('[data-a="ft-add"]').click(); await stu.waitForTimeout(150);
  await ft.locator('[data-a="ft-name"]').last().fill(name);
}
await ft.locator('[data-a="ft-name"]').last().press("Tab");
check(await ft.locator('[data-a="ft-name"]').count() === 3, "he adds three people");
await ft.locator('[data-a="ft-parent"][data-i="1"]').selectOption({label: "Amram"});
await stu.waitForTimeout(300);
await ft.locator('[data-a="ft-parent"][data-i="2"]').selectOption({label: "Moshe"});
await stu.waitForTimeout(300);
const tree = await ft.locator(".cp-q-tree").evaluate(t => { const walk = ul => [...ul.children].map(li => li.querySelector(":scope>.cp-q-node").textContent + (li.querySelector(":scope>ul") ? "(" + walk(li.querySelector(":scope>ul")).join(",") + ")" : "")); return walk(t.querySelector("ul")).join(","); });
check(tree === "Amram(Moshe(Aharon))", "the tree is drawn: " + tree);
await stu.waitForTimeout(800);
await shot(stu, "1-student");
await page.bringToFront();
await page.waitForFunction(() => /1 of 2 relationships · 3 people/.test(document.querySelector("#cpQPanel .cp-q-list")?.textContent || ""), null, {timeout: 8000}).catch(() => {});
const list = await page.textContent("#cpQPanel .cp-q-list");
check(/1 of 2 relationships · 3 people: Moshe ← Amram · Aharon ← Moshe/.test(list), "the teacher sees: 1 of 2 relationships, and the tree");
check(/2 events: 2368 Moshe is born · 2448 🌊 Leaving Mitzrayim/.test(list), "and the timeline, in date order");
await page.locator('#cpQPanel .cp-q-item').filter({hasText: "timeline"}).locator('[data-q="tmark"][data-v="right"]').click();
await page.locator('#cpQPanel .cp-q-item').filter({hasText: "family tree"}).locator('[data-q="tmark"][data-v="half"]').click();
await stu.bringToFront();
await stu.waitForFunction(() => document.querySelectorAll("#cpQuestions .cp-q-tmark").length === 2, null, {timeout: 8000}).catch(() => {});
check(/Right/.test(await tl.locator(".cp-q-tmark").textContent()) && /Partly right/.test(await ft.locator(".cp-q-tmark").textContent()), "he sees the teacher's marks: ✓ timeline, ½ tree");
// Taking out Moshe: Aharon moves up to Moshe's parent.
await ft.locator('[data-a="ft-x"][data-i="1"]').click();
await stu.waitForTimeout(300);
const tree2 = await ft.locator(".cp-q-tree").textContent();
check(tree2.replace(/\s+/g, "") === "AmramAharon" && await ft.locator('[data-a="ft-parent"][data-i="1"]').inputValue() !== "", "taking someone out keeps the tree joined (Aharon is now Amram's)");
await shot(stu, "2-student-marked");
// Kept as the Classroom's Timeline and Family tree.
await page.bringToFront();
await page.click('#cpQPanel [data-q="assign"]');
await page.waitForSelector(".cp-assign-dialog [data-pick]", {timeout: 20000});
await page.click('.cp-assign-dialog button[value="keep"]');
await page.waitForSelector(".cp-assign-done", {timeout: 15000});
const it = await page.evaluate(async () => { const {data} = await import(new URL("../classroom/setup.mjs", location.href).href); const v = await data.profile("teacher-a"); const list = await data.library(v, {teacherId: "teacher-a", folderId: null}); const a = list.map(r => r.assignment).find(x => /questions/.test(x.title)); return a ? a.items.map(i => i.type + (i.key.relations ? ":" + i.key.relations.map(r => r.child + ">" + r.parent).join("+") : "")) : []; });
check(it.join() === "timeline,family_tree:Moshe>Amram+Aharon>Amram", "kept in the Classroom library: " + it.join());
console.log(logs.join("\n"));
await browser.close();
