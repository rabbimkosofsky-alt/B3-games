// Live whiteboard: Class Pointer. The Classroom's own small live board (school-classroom PR #8) is retired here:
// teaching live (texts with their translation, questions during class, the tzuras hadaf, permissions, polls, student
// screens and boards) is Class Pointer, the same whiteboard every Fun Torah Tools class uses.
// Still to bring over from the old board: sending the live translations into an assignment, and "bring the class to
// the board" (both are in the plan for turning live work into assignments).
import {esc, lineIcon} from "../ui.mjs";

export const POINTER = {
  teacher: "../class-pointer-prototype/classroom.html?dashboard=teacher",
  student: "../class-pointer-prototype/classroom.html?dashboard=student"
};
const BOARD = lineIcon('<rect x="3.5" y="4.5" width="17" height="12" rx="1.8"/><path d="M7 12.5l3-3 2.5 2.5L17 8"/><path d="M12 16.5V20M8.5 20h7"/>');

export default async function live(ctx, root) {
  const student = ctx.viewer.role === "student";
  const href = student ? POINTER.student : POINTER.teacher;
  root.innerHTML = `
    <h1>${student ? "Live class" : "Live whiteboard"}</h1>
    <section class="card live-handoff">
      <span class="opt-icon" aria-hidden="true">${BOARD}</span>
      <div class="grow">
        <h2>${student ? "Your class's live whiteboard" : "Teach live with Class Pointer"}</h2>
        <p class="muted">${student
          ? "When your teacher starts the class, the lesson opens here: follow along, point and write when your teacher lets you, and answer the questions."
          : "Open a Chumash, Mishna or Gemara text with its translation, ask questions as you go (select the words, who said it to whom, typed, shakla v'tarya), show the tzuras hadaf, and see every student's screen and board."}</p>
        <a class="btn primary" href="${esc(href)}" data-live-open>${student ? "Open the live class" : "Open the live whiteboard"}</a>
      </div>
    </section>`;
}
