// Browser walk-throughs for build-order step 5 (flowchart, matching, mastery). Loaded by classroom-browser-steps-3.mjs.
export default async function advancedSteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;
  const word = (id, scope = "#sheet") => page.click(`${scope} .w[data-w="${id}"]`);

  async function markFlow(card, cat, a, b) { await page.click(`${card} [data-cat=${cat}]`); await word(a); await word(b); }

  await step("advanced: teacher builds a Gemara flowchart (first guess, then shapes); student drags words into shapes", async () => {
    await t.newTextAssignment("berachos-2a", {to: 2, showTr: false, title: "Browser check flowchart"});
    await page.selectOption(".items-editor [data-add]", "flowchart");
    const card = ".items-editor .item:last-of-type";
    await page.click(`${card} [data-guess]`);
    await page.waitForSelector(`${card} .flow-parts li`);
    // Adjust the guess: the Mishna's question, R' Eliezer's answer, the Chachamim and Rabban Gamliel.
    await markFlow(card, "clarify", "0:0", "0:4");
    await markFlow(card, "explain", "0:5", "0:16");
    await markFlow(card, "completion", "1:0", "1:3");
    await markFlow(card, "conclusion", "2:0", "2:6");
    await page.selectOption(`${card} [data-c=mode]`, "drag");
    await page.waitForTimeout(400);
    await page.fill(`${card} [data-c=sugya]`, "1st sugya");
    await page.waitForTimeout(900);
    await page.locator(`${card} .flow`).scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, "50-builder-flowchart");
    const saved = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const r = await data.library(ctx.viewer, {folderId: "all"}); return r.find(x => x.assignment.title === "Browser check flowchart").assignment.items[0]; });
    check(saved.key.spans.length === 4 && saved.config.shapes.length === 4 && saved.config.chunks.length === 4, `flowchart saved with 4 parts (${saved.key.spans.length})`);
    await t.assignTo();
    await t.openAsStudent("Browser check flowchart");
    const chunks = await page.locator(".flow-drag [data-chunk]").allInnerTexts();
    check(chunks.length === 4, "four chunks to place");
    // Place each chunk in the shape whose type fits its words.
    // Chunks are found by their letters without nekudos (the order of nekudos marks can differ).
    const order = ["מאימתי", "משעה", "וחכמים", "רבן"];
    for (let i = 0; i < 4; i++) {
      const n = await page.evaluate(start => [...document.querySelectorAll(".flow-drag [data-chunk]")].findIndex(b => b.textContent.normalize("NFD").replace(/[֑-ׇ]/g, "").startsWith(start)), order[i]);
      await page.locator(".flow-drag [data-chunk]").nth(n).click();
      await page.click(`.flow-drag [data-shape="${i}"]`);
    }
    await page.waitForTimeout(900);
    await shot(page, "51-student-flowchart-drag");
    await page.click("#turn-in");
    await page.waitForSelector(".banner:has-text('Turned in')");
    const grade = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return (await data.studentHome(ctx.viewer)).find(r => r.assignment.title === "Browser check flowchart").submission.grade; });
    check(grade.earned === 4 && grade.possible === 4, `flowchart graded ${grade.earned}/${grade.possible}`);
  });

  await step("advanced: student places flowchart shapes; feedback names what is wrong", async () => {
    await as(page, "teacher-a", "#/library/f-gemara");
    const id = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const r = await data.library(ctx.viewer, {folderId: "all"}); const a = r.find(x => x.assignment.title === "Browser check flowchart").assignment; a.items[0].config.mode = "shapes"; a.title = "Browser check flowchart shapes"; delete a.id; return (await data.saveAssignment(ctx.viewer, a)).id; });
    await as(page, "teacher-a", `#/assign/${id}`);
    await page.check("input[name=class][value=demo-gimmel]"); await page.click("#go"); await page.waitForSelector("#recent .recent");
    await t.openAsStudent("Browser check flowchart shapes", "student-gimmel-02");
    const card = '.item:has-text("Gemara flowchart")';
    await markFlow(card, "clarify", "0:0", "0:4");
    await markFlow(card, "difficulty", "0:5", "0:16");
    await page.waitForTimeout(900);
    await shot(page, "52-student-flowchart-shapes");
    await page.click("#turn-in"); await page.waitForSelector(".banner:has-text('Turned in')");
    await as(page, "teacher-a");
    await page.click('.recent:has-text("Browser check flowchart shapes")');
    await page.click("tr:has(th:text-is('Gimmel Student 2')) a");
    await page.waitForSelector(".flow-feedback");
    const fb = await page.locator(".flow-feedback").innerText();
    check(/Right/.test(fb) && /type wrong/.test(fb) && /Not marked/.test(fb), `feedback: ${fb}`);
    await shot(page, "53-teacher-flowchart-feedback");
  });

  await step("advanced: matching pictures to words", async () => {
    await as(page, "teacher-a", "#/assign/as-match");
    await page.check("input[name=class][value=demo-gimmel]"); await page.click("#go"); await page.waitForSelector("#recent .recent");
    await t.openAsStudent("match pictures");
    const pairs = [["0:4", "☁️"], ["0:6", "🌍"], ["1:11", "💧"], ["2:3", "💡"]];
    for (const [w, pic] of pairs) { await page.click(`.match [data-word="${w}"]`); await page.click(`.match .opt:has-text("${pic}")`); }
    await page.waitForTimeout(900);
    await shot(page, "54-student-match");
    await page.click("#turn-in"); await page.waitForSelector(".banner:has-text('Turned in')");
    const grade = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return (await data.studentHome(ctx.viewer)).find(r => r.assignment.id === "as-match").submission.grade; });
    check(grade.earned === 4, `matching graded ${grade.earned}/4`);
  });

  await step("advanced: teacher builds a translation matching item", async () => {
    await t.newTextAssignment("bereishis-1", {from: 0, to: 0, showTr: false, title: "Browser check match translations"});
    await page.selectOption(".items-editor [data-add]", "match_translations");
    const card = ".items-editor .item:last-of-type";
    await page.click(`${card} [data-pickpairs]`);
    await word("0:1"); await page.waitForTimeout(200); await word("0:6");
    await page.waitForSelector(`${card} [data-pair="1"]`);
    await page.fill(`${card} [data-pair="0"]`, "created"); await page.fill(`${card} [data-pair="1"]`, "the earth");
    await page.waitForTimeout(900);
    const it = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const r = await data.library(ctx.viewer, {folderId: "all"}); return r.find(x => x.assignment.title === "Browser check match translations").assignment.items[0]; });
    check(it.key.pairs.length === 2 && it.config.options.length === 2 && it.config.options.every(o => o.label), "pairs saved and options built");
  });

  await step("advanced: mastery practice after turning in", async () => {
    await as(page, "student-gimmel-01", "#/work/sub-ca-4-student-gimmel-01");
    await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const w = await data.work(ctx.viewer, "sub-ca-4-student-gimmel-01"); if (["assigned", "in_progress", "corrections"].includes(w.submission.status)) await data.turnIn(ctx.viewer, w.submission.id); });
    await as(page, "student-gimmel-01", "#/work/sub-ca-4-student-gimmel-01");
    await page.click(".mastery [data-start]");
    await page.waitForSelector(".quiz .q");
    const n = await page.locator(".quiz .q").count();
    check(n >= 4, `quiz has ${n} questions`);
    for (let i = 0; i < n; i++) await page.locator(".quiz .q").nth(i).locator("input").first().check();
    await page.click(".quiz button.primary");
    await page.waitForSelector(".mastery-score");
    await page.locator(".mastery").scrollIntoViewIfNeeded();
    await shot(page, "55-student-mastery");
    await as(page, "teacher-a", "#/work/sub-ca-4-student-gimmel-01");
    await page.waitForSelector("#review :text('Mastery practice: best')");
  });

  await step("advanced: phone width flowchart and matching", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "teacher-a", "#/assign/as-match");
    await phone.page.check("input[name=class][value=demo-gimmel]"); await phone.page.click("#go"); await phone.page.waitForSelector("#recent .recent");
    await as(phone.page, "student-gimmel-03");
    await phone.page.click('.recent:has-text("match pictures")');
    await phone.page.waitForSelector(".match");
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `scrolls sideways by ${overflow}px`);
    await phone.page.locator(".match").scrollIntoViewIfNeeded();
    await shot(phone.page, "56-phone-match");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-5.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
