// FICTIONAL seed data for the Classroom preview. No real students, teachers or records.
// Table and column names come from the first data plan (school-classroom PR #8).
const DAY = 864e5;

function students(classId, prefix, count) {
  return Array.from({length: count}, (_, i) => ({
    id: `student-${classId.replace("demo-", "")}-${String(i + 1).padStart(2, "0")}`,
    role: "student",
    display_name: `${prefix} Student ${i + 1}`,
    class_id: classId,
    fictional: true
  }));
}

export function fictionalSeed(now = Date.now()) {
  const at = days => new Date(now + days * DAY).toISOString();
  const profiles = [
    {id: "admin-1", role: "admin", display_name: "Demo Principal", fictional: true},
    {id: "teacher-a", role: "teacher", display_name: "Demo Teacher A", fictional: true},
    {id: "teacher-b", role: "teacher", display_name: "Demo Teacher B", fictional: true},
    ...students("demo-alef", "Alef", 16),
    ...students("demo-beis", "Beis", 18),
    ...students("demo-gimmel", "Gimmel", 15)
  ];
  const classes = [
    {id: "demo-alef", name: "Alef · Morning", teacher_id: "teacher-a"},
    {id: "demo-beis", name: "Beis · Afternoon", teacher_id: "teacher-b"},
    {id: "demo-gimmel", name: "Gimmel · Morning", teacher_id: "teacher-a"}
  ];
  const folders = [
    {id: "f-chumash", teacher_id: "teacher-a", parent_id: null, name: "Chumash"},
    {id: "f-bereishis", teacher_id: "teacher-a", parent_id: "f-chumash", name: "Bereishis"},
    {id: "f-mishnayos", teacher_id: "teacher-a", parent_id: null, name: "Mishnayos"},
    {id: "f-gemara", teacher_id: "teacher-a", parent_id: null, name: "Gemara"},
    {id: "f-b-general", teacher_id: "teacher-b", parent_id: null, name: "Worksheets"}
  ];
  const files = [
    {id: "file-sample-pdf", owner_id: "teacher-a", name: "sample-worksheet.pdf", mime: "application/pdf", url: "./samples/sample-worksheet.pdf"},
    {id: "file-sample-image", owner_id: "teacher-a", name: "sample-diagram.svg", mime: "image/svg+xml", url: "./samples/sample-diagram.svg"}
  ];
  const base = {teacher_marks: [], items: [], layout: "below", token_value: 0, draft: false, instructions: ""};
  const assignments = [
    {...base, id: "as-worksheet", teacher_id: "teacher-a", folder_id: "f-bereishis", title: "Bereishis perek 1 worksheet (PDF)",
      source: {kind: "pdf", file_id: "file-sample-pdf"}, instructions: "Mark up the worksheet and type your answers on it.", token_value: 5,
      created_at: at(-20), updated_at: at(-6)},
    {...base, id: "as-diagram", teacher_id: "teacher-a", folder_id: "f-chumash", title: "Days of creation diagram (image)",
      source: {kind: "image", file_id: "file-sample-image"}, instructions: "Label each day on the picture.", token_value: 3,
      created_at: at(-14), updated_at: at(-14)},
    {...base, id: "as-board", teacher_id: "teacher-a", folder_id: null, title: "Blank whiteboard: draw the Mishkan",
      source: {kind: "blank"}, instructions: "Draw and label the parts you learned.", created_at: at(-9), updated_at: at(-9)},
    {...base, id: "as-chumash", teacher_id: "teacher-a", folder_id: "f-bereishis", title: "Bereishis 1:1–3: creation (work types)", layout: "side", token_value: 10,
      source: {kind: "text", text_id: "bereishis-1", from: 0, to: 2, translation_id: "default", show_translation: false, name: "Bereishis 1"},
      instructions: "Answer each question on the side. Use the color chips, then tap the first and last word.",
      items: [
        {id: "i-sel", type: "select", prompt: "Select the words that answer each question.",
          config: {questions: [{id: "q1", prompt: "What did Hashem create in the first pasuk?"}, {id: "q2", prompt: "What did Hashem say?"}]},
          key: {spans: [{cat: "q1", words: ["0:3", "0:4", "0:5", "0:6"]}, {cat: "q2", words: ["2:2", "2:3"]}]}},
        {id: "i-quote", type: "quote", prompt: "Mark the quote and the narration in pasuk 3.", config: {mode: "highlight", icons: true},
          key: {spans: [{cat: "narration", words: ["2:0", "2:1"]}, {cat: "quote", words: ["2:2", "2:3"], speaker: "man", who: "Hashem"}, {cat: "narration", words: ["2:4", "2:5"]}]}},
        {id: "i-wb", type: "wordbox", prompt: "Fill in the wordbox.", config: {words: [{word: "0:6", text: "הָאָרֶץ", count: 2, extra: 3}]},
          key: {boxes: [{word: "0:6", text: "הָאָרֶץ", parts: ["הָ", "אָרֶץ"], meanings: ["the", "earth"], whole: "the earth", suggested: false}]}},
        {id: "i-typed", type: "typed", prompt: "Why do you think the Torah begins with the creation of the world?", config: {}, key: {answer: "", keywords: ""}}
      ], created_at: at(-4), updated_at: at(-4)},
    {...base, id: "as-amdat", teacher_id: "teacher-a", folder_id: "f-mishnayos", title: "Shabbos 1:5 amdat",
      source: {kind: "text", text_id: "mishnah-shabbos-1", from: 4, to: 4, translation_id: "default", show_translation: true, name: "Mishnah Shabbos 1"},
      items: [{id: "i-amdat", type: "amdat", prompt: "Break the mishna down by אומר, מקרה, דין and טעם.",
        config: {header: "מסכת שבת פרק א, משנה ה", rows: [{label: "בית שמאי"}, {label: "בית הלל"}]},
        key: {cells: [[{text: "בית שמאי"}, {text: "soaking ink, dyes and vetch", keywords: "ink, dyes"}, {text: "only if they finish soaking before Shabbos", keywords: "before Shabbos"}, {keywords: ""}],
          [{text: "בית הלל"}, {text: "soaking ink, dyes and vetch", keywords: "ink, dyes"}, {text: "permitted", keywords: "permit"}, {keywords: ""}]]}}],
      created_at: at(-3), updated_at: at(-3)},
    {...base, id: "as-match", teacher_id: "teacher-a", folder_id: "f-bereishis", title: "Bereishis 1:1–3: match pictures",
      source: {kind: "text", text_id: "bereishis-1", from: 0, to: 2, translation_id: "default", show_translation: false, name: "Bereishis 1"},
      items: [{id: "i-pics", type: "match_pictures", prompt: "Match each word to its picture.",
        // Student-facing config: words in text order, options shuffled with ids that do not reveal the pairs.
        config: {words: [{word: "0:4", text: "הַשָּׁמַיִם"}, {word: "0:6", text: "הָאָרֶץ"}, {word: "1:13", text: "הַמָּיִם"}, {word: "2:3", text: "אוֹר"}],
          options: [{id: "o-k3", label: "💧"}, {id: "o-q1", label: "☁️"}, {id: "o-z9", label: "💡"}, {id: "o-m4", label: "🌍"}]},
        key: {pairs: [{word: "0:4", text: "הַשָּׁמַיִם", option: "o-q1", label: "☁️"}, {word: "0:6", text: "הָאָרֶץ", option: "o-m4", label: "🌍"},
          {word: "1:13", text: "הַמָּיִם", option: "o-k3", label: "💧"}, {word: "2:3", text: "אוֹר", option: "o-z9", label: "💡"}]}}],
      created_at: at(-2), updated_at: at(-2)},
    {...base, id: "as-activities", teacher_id: "teacher-a", folder_id: "f-chumash", title: "Creation and the Avos (activities)", source: {kind: "none"}, token_value: 5,
      instructions: "Four short activities. Use ↑ ↓ to move events, and tap an item and then its column.",
      items: [
        {id: "i-seq", type: "sequence", prompt: "Put the days of creation in order.",
          config: {events: [{id: "e-c", text: "Hashem separates the water and the land", picture: "🌊"}, {id: "e-a", text: "Hashem creates light", picture: "💡"}, {id: "e-d", text: "Hashem makes the sun, moon and stars", picture: "☀️"}, {id: "e-b", text: "Hashem makes the sky", picture: "☁️"}]},
          key: {events: [{id: "e-a", text: "Hashem creates light", picture: "💡"}, {id: "e-b", text: "Hashem makes the sky", picture: "☁️"}, {id: "e-c", text: "Hashem separates the water and the land", picture: "🌊"}, {id: "e-d", text: "Hashem makes the sun, moon and stars", picture: "☀️"}]}},
        {id: "i-cat", type: "categorizer", prompt: "Sort: first three days or last three days?",
          config: {columns: [{id: "c-first", label: "Days 1–3"}, {id: "c-last", label: "Days 4–6"}], points: 3,
            items: [{id: "t-fish", text: "fish"}, {id: "t-light", text: "light"}, {id: "t-sun", text: "sun"}, {id: "t-sky", text: "sky"}, {id: "t-animals", text: "animals"}, {id: "t-plants", text: "plants"}]},
          key: {items: [{id: "t-light", text: "light", column: "c-first"}, {id: "t-sky", text: "sky", column: "c-first"}, {id: "t-plants", text: "plants", column: "c-first"},
            {id: "t-sun", text: "sun", column: "c-last"}, {id: "t-fish", text: "fish", column: "c-last"}, {id: "t-animals", text: "animals", column: "c-last"}]}},
        {id: "i-tree", type: "family_tree", prompt: "Build the family tree of the Avos.", config: {points: 3},
          key: {relations: [{child: "Yitzchak", parent: "Avraham"}, {child: "Yaakov", parent: "Yitzchak"}, {child: "Esav", parent: "Yitzchak"}]}},
        {id: "i-time", type: "timeline", prompt: "Make a timeline of the six days.", config: {points: 4}, key: {}}
      ], created_at: at(-1.5), updated_at: at(-1.5)},
    {...base, id: "as-b-board", teacher_id: "teacher-b", folder_id: "f-b-general", title: "Blank whiteboard practice",
      source: {kind: "blank"}, created_at: at(-5), updated_at: at(-5)}
  ];
  const class_assignments = [
    {id: "ca-1", assignment_id: "as-worksheet", class_id: "demo-gimmel", teacher_id: "teacher-a", assigned_at: at(-6), due_at: at(2)},
    {id: "ca-2", assignment_id: "as-diagram", class_id: "demo-alef", teacher_id: "teacher-a", assigned_at: at(-3), due_at: null},
    {id: "ca-4", assignment_id: "as-chumash", class_id: "demo-gimmel", teacher_id: "teacher-a", assigned_at: at(-1), due_at: at(3)},
    {id: "ca-5", assignment_id: "as-activities", class_id: "demo-alef", teacher_id: "teacher-a", assigned_at: at(-0.5), due_at: null},
    {id: "ca-3", assignment_id: "as-b-board", class_id: "demo-beis", teacher_id: "teacher-b", assigned_at: at(-2), due_at: null}
  ];
  const submissions = [];
  const statusPlan = ["returned_marked", "turned_in", "turned_in", "in_progress", "corrections"];
  for (const given of class_assignments) {
    profiles.filter(p => p.class_id === given.class_id).forEach((student, i) => {
      const status = given.id === "ca-1" ? (statusPlan[i] ?? "assigned") : "assigned";
      // The demo student (Gimmel Student 1) starts fresh so the student flow can be tried end to end.
      const fresh = student.id === "student-gimmel-01";
      submissions.push({
        id: `sub-${given.id}-${student.id}`, class_assignment_id: given.id, student_id: student.id,
        status: fresh ? "assigned" : status, marks: [], answers: {}, mark: !fresh && status === "returned_marked" ? "92" : null,
        auto_score: null, turned_in_at: !fresh && ["turned_in", "returned_marked", "corrections"].includes(status) ? at(-1) : null,
        returned_at: !fresh && ["returned_marked", "corrections"].includes(status) ? at(-0.5) : null, updated_at: at(-1)
      });
    });
  }
  const messages = [
    {id: "m-1", from_id: "student-gimmel-02", to_id: "teacher-a", body: "Can I have more time on the worksheet?", created_at: at(-0.2), read_at: null},
    {id: "m-2", from_id: "student-gimmel-04", to_id: "teacher-a", body: "I finished question 2, is the highlighter supposed to be yellow?", created_at: at(-1.1), read_at: null},
    {id: "m-3", from_id: "student-alef-03", to_id: "teacher-a", body: "Thank you for the diagram!", created_at: at(-2), read_at: at(-1.9)}
  ];
  return {profiles, classes, folders, files, assignments, class_assignments, submissions, messages,
    comments: [], templates: [], texts: [], teacher_state: [], token_ledger: [], live_sessions: [], live_participants: []};
}
