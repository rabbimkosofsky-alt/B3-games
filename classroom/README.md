# Classroom

The Classroom (assignments, a library of texts, the builder, the student's work page, marking and returning, worksheet import, practice) in Fun Torah Tools. Its live whiteboard is Class Pointer (`../class-pointer-prototype/`).

**Status: fictional-data preview.** No sign-in yet: "Viewing as" (top right) picks a fictional teacher or student, and everything is kept in that browser. It is listed as exempt in `tests/student-lock-pages.manifest.cjs` until it is wired to sign-in; then it becomes a student page with its lock feature.

**Where it came from.** Built in `simchacohen1/school-classroom` (issue #7, draft PR #8, branch `work/classrooms/7`, commit `4096331`) and moved here on Dec 2, 2026, because the Classroom and Class Pointer are one product. PR #8 stays as the record of how each feature was first built.

**Data.** `data.mjs` is the only way pages read and write. Today it uses `adapters/memory.mjs` (fictional, in the browser). The plan is an adapter on B3's Firebase and My files; any rule change for students' work goes to the owner first.

**Dependencies.**
- `vendor/pdfjs`: PDF.js (Apache-2.0), see `vendor/SOURCES.md`.
- `vendor/fttannotate`: a copy of Class Pointer's drawing toolbar; to be switched to the shared copy in `class-pointer-prototype/`.
- `texts/`: texts from Sefaria, each with its own license recorded in the file (CC-BY, CC-BY-SA, CC-BY-NC, Public Domain).

**Tests.** `node --test tests/classroom-*.test.mjs`. Browser check (with a local server on port 8001): `node scripts/classroom-browser-check.mjs http://localhost:8001/classroom/`.
