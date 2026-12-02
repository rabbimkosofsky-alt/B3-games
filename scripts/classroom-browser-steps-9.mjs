// Browser walk-through: the Classroom's live whiteboard is Class Pointer (the Classroom's own small live board is retired).
// Loaded by classroom-browser-steps-8.mjs.
export default async function liveSteps(t, page) {
  const {as, shot, check, step} = t;
  await step("live whiteboard: the Live tab opens Class Pointer, for the teacher and for a student", async () => {
    await as(page, "teacher-a", "#/home");
    const teacherHref = await page.getAttribute('#cr-nav a[data-nav="live"]', "href");
    check(/class-pointer-prototype\/classroom\.html\?dashboard=teacher$/.test(teacherHref), "the teacher's Live whiteboard tab opens Class Pointer: " + teacherHref);
    await as(page, "teacher-a", "#/live");
    check(await page.isVisible("a[data-live-open]:has-text('Open the live whiteboard')"), "an old #/live link explains it and opens Class Pointer");
    await shot(page, "90-live-is-class-pointer");
    await page.click("a[data-live-open]:has-text('Open the live whiteboard')");
    await page.waitForURL(/class-pointer-prototype\/classroom\.html/, {timeout: 15000});
    check(true, "it opens Class Pointer's teacher page");
    await page.goBack(); await page.waitForSelector("#viewer");
    await as(page, "student-gimmel-01", "#/home");
    const studentHref = await page.getAttribute('#cr-nav a[data-nav="live"]', "href");
    check(/dashboard=student$/.test(studentHref), "a student's Live class tab opens Class Pointer for students: " + studentHref);
  });
  try { const more = await import("./classroom-browser-steps-10.mjs"); await more.default(t, page); }
  catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
