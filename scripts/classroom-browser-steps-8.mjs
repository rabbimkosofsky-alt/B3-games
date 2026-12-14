// Browser walk-through: smart import of a Chumash worksheet PDF (pesukim as text, teichen table, suggested answers).
// Loaded by classroom-browser-steps-7.mjs.
export default async function smartPdfSteps(t, page) {
  const {as, shot, check, step} = t;
  let assignmentId = null;

  await step("smart PDF: the pesukim come in as text, the teichen table as lines, the answers suggested", async () => {
    await as(page, "teacher-a", "#/import");
    await page.setInputFiles("#file", "classroom/samples/sample-teichen-worksheet.pdf");
    await page.waitForSelector("#step2:not([hidden]) .import-list li", {timeout: 20000});
    check((await page.textContent("#step2 .banner")).includes("Shemos 4:14–17"), "found Shemos 4:14–17");
    check((await page.textContent("#step2 .banner")).includes("teichen table with 19 lines"), "found the teichen table");
    const kinds = await page.$$eval(".import-list select[data-type]", ss => ss.map(s => s.value));
    check(JSON.stringify(kinds) === JSON.stringify(["teichen", "trope", "task", "mark", "mark", "mark", "mark"]), kinds.join(","));
    check(await page.locator(".import-list .ok-text").count() === 6, "six answers filled in for checking");
    await shot(page, "92-smart-pdf-found");
    await page.fill("#imp-title", "Browser check Shemos 4 worksheet");
    await page.click("#create");
    await page.waitForSelector("#sheet .flow .w");
    assignmentId = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return data.lastPlace(ctx.viewer); });
    const a = await page.evaluate(async id => { const {data, ctx} = window.SchoolClassroom; return data.getAssignment(ctx.viewer, id); }, assignmentId);
    check(a.source.text_id === "shemos-4" && a.source.from === 13 && a.source.to === 16 && a.source.layout === "flow", "text, laid out as a paragraph");
    const te = a.items.find(i => i.type === "teichen");
    check(te.config.lines[0].given === "angry" && te.config.lines[8].given === "To greet you" && te.config.lines.length === 24, "teichen lines and translations from page 2");
    check(a.items.filter(i => i.type === "mark").map(i => i.key.spans.length).join(",") === "8,6,0,1", "word families and Hashem's words");
    check(await page.locator("#sheet .flow .fnum").count() === 4, "pasuk numbers in the paragraph");
    // The teacher checks a suggested answer on the text.
    await page.click(".items-editor .item:has-text('כ family') [data-fold]:has-text('Edit')");
    await page.click(".items-editor .item:not(.folded) [data-cat=mark]");
    await page.waitForTimeout(300);
    check(await page.locator("#sheet .w.tg-circle:not(.tg-under)").count() === 8, "the suggested כ family words circled on the text (the other questions' marks lighter)");
    await shot(page, "93-smart-pdf-builder");
    // Teichen editor: the teacher adds a translation and splits a line.
    await page.click(".items-editor .item:not(.folded) [data-fold]:has-text('Done')");
    await page.click(".items-editor .item:has-text('Teichen') [data-fold]:has-text('Edit')");
    await page.fill(".teichen.edit [data-f='given:1']", "with Moshe");
    await page.click(".teichen.edit [data-a='split:3:1']");
    await page.waitForTimeout(900);
    const a2 = await page.evaluate(async id => { const {data, ctx} = window.SchoolClassroom; return data.getAssignment(ctx.viewer, id); }, assignmentId);
    const l2 = a2.items.find(i => i.type === "teichen").config.lines;
    check(l2[1].given === "with Moshe" && l2.length === 25 && l2[3].words.length === 2 && l2[4].words.length === 2, "translation saved; line split after the tapped word");
    await page.locator(".items-editor .item:has-text('Teichen')").screenshot({path: `${t.shots}/94-teichen-editor.png`});
  });

  await step("smart PDF: the student fills the teichen, marks words and checks off the task; graded", async () => {
    await as(page, "teacher-a", `#/assign/${assignmentId}`);
    await page.check("input[name=class][value=demo-gimmel]");
    await page.click("#go");
    await page.waitForSelector("#recent .recent");
    await t.openAsStudent("Browser check Shemos 4 worksheet", "student-gimmel-02");
    await page.waitForSelector(".teichen input[data-line]");
    check(await page.locator(".teichen .given").count() === 3, "given translations shown");
    check(await page.evaluate(() => !document.body.innerText.includes("answer to check")), "no answers shown to the student");
    await page.fill(".teichen input[data-line='2']", "and he said");
    await page.click(".item:has-text('כ family') [data-cat=mark]");
    for (const id of ["13:6", "13:15"]) { await page.click(`#sheet .w[data-w="${id}"]`); await page.click(`#sheet .w[data-w="${id}"]`); }
    await page.check(".item:has-text('chavrusa') [data-done]");
    await page.waitForTimeout(900);
    await shot(page, "95-student-smart-pdf");
    await page.click("#turn-in");
    await page.waitForSelector(".banner:has-text('Turned in')");
    const w = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const id = location.hash.split("/").pop(); return (await data.work(ctx.viewer, id)).submission; });
    const g = w.grade, byType = Object.fromEntries(g.items.map(i => [i.type, i]));
    check(byType.task.earned === 1, "task checked off");
    const markItem = w.answers && Object.values(w.answers).find(x => (x.spans ?? []).length === 2);
    check(markItem && g.items.filter(i => i.type === "mark").every(i => i.possible <= 1), "the student's marks saved and graded (2 of 8 words: under half, so no credit yet)");
    check(Object.values(w.answers).some(x => x.lines?.[2] === "and he said"), "teichen line saved");
  });

  try { const more = await import("./classroom-browser-steps-9.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
