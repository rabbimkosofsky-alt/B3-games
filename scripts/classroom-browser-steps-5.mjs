// Browser walk-throughs for build-order step 6 (additional activities). Loaded by classroom-browser-steps-4.mjs.
export default async function activitySteps(t, page) {
  const {as, shot, check, step, ctxFor} = t;
  const card = id => `[data-item="${id}"]`;

  async function doActivities(p) {
    // Sequence: move events up until they are in order.
    const target = ["light", "sky", "water and the land", "sun, moon"];
    for (let i = 0; i < target.length; i++) {
      const texts = await p.locator(`${card("i-seq")} .sequence li`).allInnerTexts();
      let j = texts.findIndex(x => x.includes(target[i]));
      while (j > i) { await p.locator(`${card("i-seq")} .sequence li`).nth(j).locator('[data-a^="up:"]').click(); j--; }
    }
    // Categorizer: tap an item, then its column.
    const first = ["light", "sky", "plants"], last = ["sun", "fish", "animals"];
    for (const [items, col] of [[first, "c-first"], [last, "c-last"]]) for (const it of items) {
      await p.click(`${card("i-cat")} .chunks [data-a^="item:"]:text-is("${it}")`);
      await p.click(`${card("i-cat")} [data-a="col:${col}"]`);
    }
    // Family tree: four people and their parents.
    for (let i = 0; i < 4; i++) await p.click(`${card("i-tree")} [data-a=add]`);
    const names = ["Avraham", "Yitzchak", "Yaakov", "Esav"];
    for (let i = 0; i < 4; i++) await p.fill(`${card("i-tree")} [data-f="name:${i}"]`, names[i]);
    await p.click(`${card("i-tree")} [data-a=add]`); await p.click(`${card("i-tree")} [data-a="del:4"]`); // redraw so the parent lists show the names
    for (const [i, parent] of [[1, "Avraham"], [2, "Yitzchak"], [3, "Yitzchak"]]) await p.selectOption(`${card("i-tree")} [data-f="parent:${i}"]`, {label: parent});
    // Timeline: two events.
    for (let i = 0; i < 2; i++) await p.click(`${card("i-time")} [data-a=add]`);
    await p.fill(`${card("i-time")} [data-f="date:0"]`, "Day 1"); await p.fill(`${card("i-time")} [data-f="text:0"]`, "Light");
    await p.fill(`${card("i-time")} [data-f="date:1"]`, "Day 4"); await p.fill(`${card("i-time")} [data-f="text:1"]`, "Sun and moon"); await p.fill(`${card("i-time")} [data-f="picture:1"]`, "☀️");
    await p.waitForTimeout(900);
  }

  await step("activities: student does sequence, categorizer, family tree and timeline; graded", async () => {
    await as(page, "student-alef-01");
    await page.click('.recent:has-text("Creation and the Avos")');
    await page.waitForSelector(`${card("i-seq")} .sequence li`);
    check(await page.locator(".sheet-wrap").isHidden(), "no material shown for an activities-only assignment");
    await doActivities(page);
    await shot(page, "60-student-activities");
    await page.locator(card("i-tree")).scrollIntoViewIfNeeded();
    await shot(page, "61-student-tree-timeline");
    check((await page.locator(`${card("i-tree")} .tree`).innerText()).includes("Yaakov"), "tree drawn");
    await page.click("#turn-in"); await page.waitForSelector(".banner:has-text('Turned in')");
    const grade = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return (await data.studentHome(ctx.viewer)).find(r => r.assignment.id === "as-activities").submission.grade; });
    const by = Object.fromEntries(grade.items.map(i => [i.id, `${i.earned}/${i.possible}`]));
    check(by["i-seq"] === "4/4" && by["i-cat"] === "6/6" && by["i-tree"] === "3/3" && by["i-time"] === "2/4", `grades ${JSON.stringify(by)}`);
  });

  await step("activities: teacher reviews with right and wrong shown", async () => {
    await as(page, "teacher-a", "#/given/ca-5");
    await page.click("tr:has(th:text-is('Alef Student 1')) a");
    await page.waitForSelector(`${card("i-seq")} .sequence li.ok`);
    check(await page.locator(`${card("i-seq")} .sequence li.bad`).count() === 0, "sequence all right");
    await shot(page, "62-teacher-activities-review");
  });

  await step("activities: teacher makes an activities-only assignment", async () => {
    await as(page, "teacher-a", "#/make?fresh=1");
    await page.fill("#title", "Browser check activities");
    await page.click("button.source[data-kind=none]");
    await page.waitForSelector(".items-editor [data-add]");
    await page.selectOption(".items-editor [data-add]", "sequence");
    const seq = ".items-editor .item:last-of-type";
    for (let i = 0; i < 3; i++) await page.fill(`${seq} [data-f="text:${i}"]`, `Event ${i + 1}`);
    await page.selectOption(".items-editor [data-add]", "categorizer");
    const cat = ".items-editor .item:last-of-type";
    await page.fill(`${cat} [data-f="col:0"]`, "Kosher"); await page.fill(`${cat} [data-f="col:1"]`, "Not kosher");
    await page.click(`${cat} [data-a=additem]`); await page.fill(`${cat} [data-f="item:0"]`, "cow");
    await page.waitForTimeout(900);
    await shot(page, "63-builder-activities");
    const a = await page.evaluate(async () => { const {data, ctx} = window.SchoolClassroom; return (await data.library(ctx.viewer, {folderId: "all"})).find(r => r.assignment.title === "Browser check activities").assignment; });
    check(a.source.kind === "none" && a.items[0].config.events.length === 3 && a.items[1].config.items.length === 1, "activities saved with the student view built");
  });

  await step("activities: phone width", async () => {
    const phone = await ctxFor({width: 390, height: 844});
    await phone.page.goto(t.base);
    await phone.page.evaluate(() => localStorage.clear());
    await as(phone.page, "student-alef-01");
    await phone.page.click('.recent:has-text("Creation and the Avos")');
    await phone.page.waitForSelector(`${card("i-seq")} .sequence li`);
    await doActivities(phone.page);
    const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `scrolls sideways by ${overflow}px`);
    await phone.page.locator(card("i-cat")).scrollIntoViewIfNeeded();
    await shot(phone.page, "64-phone-activities");
    await phone.context.close();
  });

  try { const more = await import("./classroom-browser-steps-6.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
