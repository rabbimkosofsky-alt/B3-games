// Browser walk-through: the live class whiteboard (teacher and students in tabs of one browser, which share the
// fictional data and the pointer messages). Loaded by classroom-browser-steps-8.mjs.
export default async function liveSteps(t, page) {
  const {as, shot, check, step} = t;
  const wait = (p, fn, arg, msg) => p.waitForFunction(fn, arg, {timeout: 6000}).catch(() => { throw new Error(msg); });

  await step("live whiteboard: teacher teaches a text live; permissions; a student chooses words; translations go to an assignment", async () => {
    await as(page, "teacher-a", "#/live");
    if (await page.$("#end")) await page.click("#end");
    await page.waitForSelector("#start");
    await page.selectOption("#start select[name=class]", "demo-gimmel");
    await page.fill("#start input[name=title]", "Browser check live");
    await page.uncheck("#start input[name=locked]");
    await page.click("#start button.primary");
    await page.waitForSelector("#live-side");
    await page.click("[data-src=text]");
    await t.chooseText(page, "shemos-4");
    await page.selectOption("dialog select[name=from]", "13"); await page.selectOption("dialog select[name=to]", "14");
    await page.check("dialog input[name=layout][value=lines]"); await page.check("dialog input[name=translation][value=fill]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .tr-grid .fill-in");
    const stu = await page.context().newPage();
    try {
      await stu.setViewportSize({width: 1280, height: 800});
      await as(stu, "student-gimmel-02", "#/home");
      await stu.waitForSelector("#live-banner:not([hidden])");
      await stu.click("#live-banner a");
      await stu.waitForSelector("#sheet .tr-grid");
      check((await stu.textContent("#live-status")).includes("Watching"), "nothing allowed at first");
      check(await stu.locator("#sheet .fill-in").count() === 0, "students cannot type the teacher's translations");
      // Translations typed on the board reach the class.
      await page.fill("#sheet .fill-in >> nth=0", "Hashem became angry");
      await wait(stu, () => document.querySelector("#sheet .fill-out")?.textContent === "Hashem became angry", null, "translation reached the student");
      // Choose a student to select words: only he may, and everyone sees his words in his color.
      await stu.click('#sheet .w[data-w="13:4"]');
      check(await stu.locator("#sheet .w.tg-highlight").count() === 0, "cannot choose words before his turn");
      await page.click("[data-a=turn][data-s=student-gimmel-02]");
      await stu.waitForSelector("#my-turn:not([hidden])");
      await stu.click('#sheet .w[data-w="13:4"]'); await stu.click('#sheet .w[data-w="13:5"]');
      await wait(page, () => document.querySelectorAll("#sheet .w.tg-highlight").length === 2, null, "teacher sees the two words");
      const colors = await Promise.all([page, stu].map(p => p.$eval('#sheet .w[data-w="13:4"]', el => getComputedStyle(el).getPropertyValue("--c"))));
      check(colors[0] === colors[1], `same color on both screens (${colors.join(" / ")})`);
      await page.click("#live-side [data-a=turn-done]");
      await stu.waitForSelector("#my-turn[hidden]", {state: "attached"});
      // Pointers: everyone may point.
      await page.check("input[name=perm-pointer][value=everyone]");
      await wait(stu, () => document.querySelector("#live-status").textContent.includes("point"), null, "pointer allowed");
      const box = await stu.locator("#sheet-window").boundingBox();
      await stu.mouse.move(box.x + 120, box.y + 150); await stu.mouse.move(box.x + 160, box.y + 190, {steps: 3});
      await page.waitForSelector(".live-pointer .who:has-text('Gimmel Student 2')", {timeout: 5000});
      // Drawing: selected students only.
      await page.check("input[name=perm-draw][value=selected]");
      await page.check("input[data-sel=draw][data-s=student-gimmel-02]");
      await wait(stu, () => document.querySelector("#live-status").textContent.includes("draw"), null, "drawing allowed for him");
      await stu.waitForTimeout(500);
      await t.penStroke(stu, [0.2, 0.3], [0.5, 0.35]);
      await wait(page, () => true, null, "");
      await page.waitForTimeout(1200);
      const rows = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; const s = await data.liveSession(ctx.viewer); return data.liveRows(ctx.viewer, s.id); });
      check(rows.find(r => r.student_id === "student-gimmel-02")?.marks.length === 1, "the student's drawing is on the board");
      await shot(page, "96-live-teacher");
      await shot(stu, "97-live-student");
      // Send the board's translations into an assignment on the same text.
      const a = await page.evaluate(async () => {
        const {data, ctx} = window.SchoolClassroom;
        return data.saveAssignment(ctx.viewer, {title: "Browser check live teichen", source: {kind: "text", text_id: "shemos-4", from: 13, to: 14, layout: "lines", translation: "fill", fills: {}}, items: []});
      });
      await page.click("#push");
      await page.selectOption("dialog select[name=a]", a.id);
      await page.click("dialog button.primary");
      await page.waitForSelector(".toast:has-text('Sent')");
      const after = await page.evaluate(async id => { const {data, ctx} = window.SchoolClassroom; return data.getAssignment(ctx.viewer, id); }, a.id);
      check(after.source.fills["13.0"] === "Hashem became angry", "translation is in the assignment");
      // Phone: the student's board fits.
      await stu.setViewportSize({width: 390, height: 844});
      await stu.waitForTimeout(300);
      check(await stu.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, "phone: no sideways scroll");
      await shot(stu, "98-live-student-phone");
      // End the class: the student's page says so.
      await page.click("#end");
      await stu.waitForSelector(".empty:has-text('No live class')", {timeout: 6000});
    } finally { await stu.close(); }
  });

  try { const more = await import("./classroom-browser-steps-10.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
