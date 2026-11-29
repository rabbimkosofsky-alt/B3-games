# Live Test (proposal)

A test the teacher gives live, separate from Class Pointer and from Weekly Quiz (so both can be tried).

- **teacher.html**: My tests (kept in the teacher's browser), the editor, "From Chumash drills", and the live grid.
- **index.html**: the student's page. A student opens the teacher's link, or types the code.
- **live-test-core.js**: question types, grading, what a student may see, and the spreadsheet. It has no network or storage code, and tests cover it.
- **live-test-auth.js**: who the student is. **⚠ Not set up yet.**

## How it works
- The teacher's page is the room. Students connect straight to it with PeerJS, the same library and server Class Pointer uses. The teacher's page:
  - checks and grades every answer;
  - keeps the live test in its own browser, so a reload does not lose it;
  - sends each student only what he may see.
- Nothing is written to Firebase. Results leave as a CSV spreadsheet.
- **Question types:** multiple choice, pick all that are right, true/false, short answer, number, put in order, match the words, and open answer (marked by the teacher).
- **Grading:**
  - Pick-all, put in order and match the words get partial credit.
  - A one-word short answer is marked by itself; a longer one is marked by hand.
  - Answers that need marking can be marked one by one, or by question, where the same answer is marked once.
  - A changed answer loses its old mark.
- **When students see the answers:** when the teacher shows them, right after handing in, or per question with a Check button.
- **Teacher controls:** End the test (hands in everyone who started), Open it again, Hand back to one student, and Spreadsheet.
- **Parts:** questions can have a part. A perek test gets Translation / Comprehension / Rashi grades.
- **From Chumash drills:** builds a whole Shemos 1–13 perek test from the B5 WT class site's skill and question sets (`class-pointer-prototype/chumash-drills-data.js`).

The grading follows the B5 WT class site's `lib/grade.js` (Shluchim-Online-School-Boys/B5WT-MDrelich), used with the author's permission.

## Needs Simcha: student sign-in
`live-test-auth.js` refuses everyone until real sign-in is set up. The pages say so. The local preview replaces it with fictional students, and that stand-in is never committed.

**What it must do:**
- The student's page proves who the student is.
- The teacher's page checks that proof with the server before it takes any answer.
- The name always comes from the server, never from the student's own message.

**Two ways to do it:**
1. **A small action in `backend/functions/class-pointer-share-auth.js`** (for example `liveTestIssue` / `liveTestVerify`). It would work like `joinIssue` / `joinVerify` but be tied to a Live Test room, not a Class Pointer session.
2. **Reuse the Class Pointer session.** The teacher's Live Test page would register the class's Class Pointer session. The downside: every student's activity page then connects to it as a live lesson.

## Also open
- **Class Access lock.** The student page uses the **Weekly Quiz** lock for now, so a teacher who locks Weekly Quiz also locks the Live Test. A lock of its own (`live-test`) needs three changes:
  - `student-lock-core.js`;
  - both server copies of the lock list (`backend/functions*/student-lock-core.js`), which then need deploying;
  - `tests/student-lock-pages.manifest.cjs`.
- **No grant yet.** The Teacher home card shows for every teacher, and students have no home tile; they use the teacher's link or code. A grant in `student-tool-policy` would control both.
- **Results are not kept anywhere** after the teacher closes the test. The spreadsheet is the record.
