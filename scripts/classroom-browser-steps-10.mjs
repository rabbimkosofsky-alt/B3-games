// Browser walk-through: the translation table (split like a teichen sheet), hover boxes and tool cursors, and bringing
// the whole class to the live whiteboard. Loaded by classroom-browser-steps-9.mjs.
export default async function tableSteps(t, page) {
  const {as, shot, check, step} = t;
  const rows = p => p.locator("#sheet .tr-grid .he-cell").count();

  await step("translation table: blank lines and the full translation split into rows; the teacher changes the lines", async () => {
    await as(page, "teacher-a", "#/make?fresh=1&n=10");
    await page.click("button.source[data-kind=text]");
    await t.chooseText(page, "shemos-4");
    await page.selectOption("dialog select[name=from]", "13"); await page.selectOption("dialog select[name=to]", "14");
    await page.check("dialog input[name=translation][value=fill]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .tr-grid .fill-in");
    const n0 = await rows(page);
    check(n0 > 2 && await page.locator("#sheet .tr-grid .fill-in").count() === n0, `a blank beside each row (${n0} rows), even in one column`);
    await page.fill("#sheet .fill-in >> nth=0", "Hashem became angry");
    // Change the lines: tap a word to start a new row there.
    await page.click("[data-split-toggle]");
    check(await page.$("#sheet .text-page.splitting") !== null, "split mode on");
    const w = page.locator('#sheet .w[data-w="13:1"]');
    await w.hover();
    const hover = await w.evaluate(el => ({bg: getComputedStyle(el).backgroundImage, cursor: getComputedStyle(el).cursor}));
    check(hover.bg !== "none" && hover.cursor === "pointer", `hover box and hand on a word that does something (${hover.cursor})`);
    await w.click();
    await page.waitForFunction(n => document.querySelectorAll("#sheet .tr-grid .he-cell").length === n + 1, n0, {timeout: 5000});
    check(await page.$("#sheet .text-page.splitting") !== null, "still in split mode after the redraw");
    check(await page.inputValue("#sheet .fill-in >> nth=0") === "Hashem became angry", "the filled-in row keeps its translation");
    await page.locator('#sheet .w[data-w="13:1"]').click();
    await page.waitForFunction(n => document.querySelectorAll("#sheet .tr-grid .he-cell").length === n, n0, {timeout: 5000});
    await page.click("[data-split-toggle]");
    // Without a mode, words do nothing: no hover box.
    await page.locator('#sheet .w[data-w="13:2"]').hover();
    check(await page.locator('#sheet .w[data-w="13:2"]').evaluate(el => getComputedStyle(el).backgroundImage) === "none", "no hover box when a click does nothing");
    // The highlighter shows as a highlighter tip in its color.
    await page.evaluate(() => window.FTTAnnotate.select("highlight"));
    await page.waitForFunction(() => /svg/.test(document.querySelector("#fttAnnotate .fa-capture")?.style.cursor ?? ""), null, {timeout: 3000});
    const cur = await page.evaluate(() => decodeURIComponent(document.querySelector("#fttAnnotate .fa-capture").style.cursor));
    const color = await page.evaluate(() => document.querySelector('#fttAnnotate .fa-color[aria-pressed="true"]')?.dataset.color);
    check(color && cur.toLowerCase().includes(color.toLowerCase()), `highlighter cursor in the color in use (${color})`);
    await shot(page, "99-table-fill");
    await page.evaluate(() => window.FTTAnnotate.select("pointer"));
    // The full translation in the same table: the pasuk's translation beside its rows.
    await page.click("#src-options");
    await page.check("dialog input[name=translation][value=shown]");
    await page.click("dialog button.primary");
    await page.waitForSelector("#sheet .tr-grid .seg-tr");
    check(await page.locator("#sheet .tr-grid .seg-tr").count() === 2, "one translation cell per pasuk, beside its rows");
    check(await page.locator("#sheet .tr-grid .seg-tr >> nth=0").getAttribute("rowspan") === String(await page.locator('#sheet .tr-grid tr[data-seg="13"]').count()), "spans the pasuk's rows");
    await shot(page, "100-table-shown");
  });

  await step("live: the teacher brings every student to the board; they stay there until let go or the class ends", async () => {
    await as(page, "teacher-a", "#/live");
    if (await page.$("#end")) await page.click("#end");
    await page.waitForSelector("#start");
    await page.selectOption("#start select[name=class]", "demo-gimmel");
    check(await page.isChecked("#start input[name=locked]"), "bring everyone is on by default");
    const stu = await page.context().newPage();
    try {
      await stu.setViewportSize({width: 390, height: 844});
      await as(stu, "student-gimmel-02", "#/home");
      await page.click("#start button.primary");
      await page.waitForSelector("#lock");
      await stu.waitForFunction(() => location.hash.startsWith("#/live") && document.querySelector("#sheet"), null, {timeout: 6000});
      check((await stu.textContent("#live-status")).includes("keeping the class"), "the student sees he is kept on the board");
      await stu.evaluate(() => { location.hash = "#/home"; });
      await stu.waitForTimeout(600);
      check(stu.url().includes("#/live"), "going elsewhere brings him back");
      await shot(stu, "101-live-locked-phone");
      // Let them go: the student may leave; bring them back: he is brought back.
      await page.click("#lock");
      await stu.waitForFunction(() => !document.body.classList.contains("live-locked"), null, {timeout: 6000});
      await stu.evaluate(() => { location.hash = "#/home"; });
      await stu.waitForTimeout(600);
      check(stu.url().includes("#/home"), "free to leave once let go");
      await page.click("#lock");
      await stu.waitForFunction(() => location.hash.startsWith("#/live"), null, {timeout: 6000});
      // Ending the class sends him home.
      await page.click("#end");
      await stu.waitForFunction(() => location.hash.startsWith("#/home") && !document.body.classList.contains("live-locked"), null, {timeout: 6000});
    } finally { await stu.close(); }
  });
}
