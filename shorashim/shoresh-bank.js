/* Shorashim "Find the Shoresh": a bank of real Chumash word forms for common roots, plus the
   pure logic that builds questions. No DOM, no Firebase (the student page and the tests share it).

   Each form is written with [brackets] around the letters that belong to the shoresh, e.g.
   וַיַּ[רְ][א]  (the ה of ראה drops out of this form). A bracket always wraps one letter together with
   its vowel/dagesh marks. The brackets are removed for display and turned into highlighted spans
   after the student answers.

   A student is only asked about shorashim that he has learned: a learned word maps to a root when its
   consonants equal the root (or one of its listed spellings), e.g. בָּא and בוא are both בוא. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ShorashimBank = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // [root, shown as, English, other spellings of a learned word that mean this root, forms "marked|meaning; ..."]
  const DATA = [
    ['ראה', 'ר־א־ה', 'to see', '', 'וַיַּ[רְ][א]|and he saw; וַתֵּ[רֶ][א]|and she saw; [רָ][אִ][י]תִי|I saw; וַיֵּ[רָ][א]|and He appeared; [רְ][אֵ][ה]|see!; מַ[רְ][אֶ][ה]|appearance'],
    ['אמר', 'א־מ־ר', 'to say', '', 'וַיֹ[א][מֶ][ר]|and he said; [אָ][מַ][ר]|he said; וַתֹּ[א][מֶ][ר]|and she said; [אָ][מַ][רְ]תִּי|I said; לֵ[א][מֹ][ר]|to say'],
    ['הלך', 'ה־ל־ך', 'to go', 'ילך', 'וַיֵּ[לֶ][ךְ]|and he went; [הָ][לַ][ךְ]|he went; [הֹ][לֵ][ךְ]|going; וַתֵּ[לֶ][ךְ]|and she went; [הָ][לְ][כ]וּ|they went'],
    ['עשה', 'ע־ש־ה', 'to make / do', '', 'וַיַּ[עַ][שׂ]|and he made; [עָ][שָׂ][ה]|he made; [עֲ][שֵׂ][ה]|make!; לַ[עֲ][שׂ]וֹת|to do; [עָ][שִׂ][י]תָ|you did'],
    ['ישב', 'י־ש־ב', 'to sit / dwell', '', '[יֹ][שֵׁ][ב]|sitting; וַ[יֵּ][שֶׁ][ב]|and he sat; [יָ][שַׁ][ב]|he sat; לָ[שֶׁ][בֶ]ת|to sit; וַ[יֵּ][שְׁ][ב]וּ|and they sat'],
    ['אכל', 'א־כ־ל', 'to eat', '', 'וַיֹ[א][כַ][ל]|and he ate; [אָ][כַ][ל]|he ate; [אָ][כַ][לְ]תָּ|you ate; לֶ[אֱ][כֹ][ל]|to eat; [אֹ][כֶ][ל]|food'],
    ['לקח', 'ל־ק־ח', 'to take', '', 'וַיִּ[קַּ][ח]|and he took; [לָ][קַ][ח]|he took; וַתִּ[קַּ][ח]|and she took; [קַ][ח]|take!; [לָ][קְ][ח]וּ|they took'],
    ['נתן', 'נ־ת־ן', 'to give', '', 'וַיִּ[תֵּ][ן]|and he gave; [נָ][תַ][ן]|he gave; [נָ][תַ][תִּ]י|I gave; [נָ][תַ][תָּ]ה|you gave; לָ[תֵ][ת]|to give'],
    ['שמע', 'ש־מ־ע', 'to hear / listen', '', 'וַיִּ[שְׁ][מַ][ע]|and he heard; [שָׁ][מַ][ע]|he heard; [שְׁ][מַ][ע]|listen!; [שָׁ][מַ][עְ]תִּי|I heard; [שָׁ][מְ][ע]וּ|they heard'],
    ['שמר', 'ש־מ־ר', 'to guard / keep', '', '[שֹׁ][מֵ][ר]|guarding; [שָׁ][מַ][ר]|he guarded; לְ[שָׁ][מְ][רָ]הּ|to guard it; [שְׁ][מֹ][ר]|guard!; וְ[שָׁ][מְ][ר]וּ|and they will keep'],
    ['ברא', 'ב־ר־א', 'to create', '', '[בָּ][רָ][א]|He created; וַיִּ[בְ][רָ][א]|and He created; [בָּ][רָ][א]תִי|I created'],
    ['קרא', 'ק־ר־א', 'to call / read', '', 'וַיִּ[קְ][רָ][א]|and he called; [קָ][רָ][א]|he called; וַתִּ[קְ][רָ][א]|and she called; לִ[קְ][רַ][א]ת|toward / to meet; [קָ][רָ][א]תִי|I called'],
    ['שלח', 'ש־ל־ח', 'to send', '', '[שָׁ][לַ][ח]|he sent; וַיִּ[שְׁ][לַ][ח]|and he sent; [שְׁ][לַ][ח]|send!; [שָׁ][לְ][ח]וּ|they sent'],
    ['שוב', 'ש־ו־ב', 'to return', 'שב', 'וַיָּ[שָׁ][ב]|and he returned; [שָׁ][ב]|he returned; [שׁ][וּ][ב]|return!; לָ[שׁ][וּ][ב]|to return; תָּ[שׁ][וּ][ב]|you will return'],
    ['בוא', 'ב־ו־א', 'to come', 'בא', '[בָּ][א]|he came; וַיָּ[בֹ][א]|and he came; [בָּ][א]וּ|they came; [בֹּ][א]|come!; לָ[ב][וֹ][א]|to come'],
    ['יצא', 'י־צ־א', 'to go out', '', '[יָ][צָ][א]|he went out; וַ[יֵּ][צֵ][א]|and he went out; [יֹ][צֵ][א]|going out; לָ[צֵ][א]ת|to go out; וַתֵּ[צֵ][א]|and she went out'],
    ['ירד', 'י־ר־ד', 'to go down', '', '[יָ][רַ][ד]|he went down; וַ[יֵּ][רֶ][ד]|and he went down; [רֵ][ד]|go down!; [יָ][רְ][ד]וּ|they went down'],
    ['עלה', 'ע־ל־ה', 'to go up', '', '[עָ][לָ][ה]|he went up; וַיַּ[עַ][ל]|and he went up; [עֹ][לָ][ה]|a burnt-offering; [עֲ][לֵ][ה]|go up!'],
    ['נפל', 'נ־פ־ל', 'to fall', '', '[נָ][פַ][ל]|he fell; וַיִּ[פֹּ][ל]|and he fell; [נֹ][פֵ][ל]|falling; [נָ][פְ][ל]וּ|they fell'],
    ['עמד', 'ע־מ־ד', 'to stand', '', '[עָ][מַ][ד]|he stood; [עֹ][מֵ][ד]|standing; [עֲ][מֹ][ד]|stand!; [עָ][מְ][ד]וּ|they stood'],
    ['שאל', 'ש־א־ל', 'to ask', '', '[שָׁ][אַ][ל]|he asked; וַיִּ[שְׁ][אַ][ל]|and he asked; [שָׁ][אֲ][ל]וּ|they asked; [שְׁ][אַ][ל]|ask!'],
    ['ענה', 'ע־נ־ה', 'to answer', '', '[עָ][נָ][ה]|he answered; וַיַּ[עַ][ן]|and he answered; וַיַּ[עַ][נ]וּ|and they answered'],
    ['צוה', 'צ־ו־ה', 'to command', '', '[צִ][וָּ][ה]|He commanded; וַיְ[צַ][ו]|and he commanded; [צִ][וִּ][י]תִי|I commanded; מִ[צְ][וָ][ה]|a mitzvah'],
    ['זכר', 'ז־כ־ר', 'to remember', '', '[זָ][כַ][ר]|he remembered; וַיִּ[זְ][כֹּ][ר]|and he remembered; [זָ][כ]וֹ[ר]|remember!; [זִ][כָּ][ר]וֹן|a reminder'],
    ['ידע', 'י־ד־ע', 'to know', '', '[יָ][דַ][ע]|he knew; [יָ][דַ][עְ]תִּי|I knew; [יֹ][דֵ][עַ]|knowing; לָ[דַ][עַ]ת|to know; [דַּ][עַ]ת|knowledge'],
    ['ילד', 'י־ל־ד', 'to give birth', '', '[יָ][לַ][ד]|she bore; וַתֵּ[לֶ][ד]|and she bore; [יֶ][לֶ][ד]|a child; תּוֹ[לְ][דֹ]ת|generations'],
    ['נשא', 'נ־ש־א', 'to lift / carry', '', '[נָ][שָׂ][א]|he lifted; וַיִּ[שָּׂ][א]|and he lifted; [נָ][שְׂ][א]וּ|they carried; [נֹ][שֵׂ][א]|carrying'],
    ['פתח', 'פ־ת־ח', 'to open', '', '[פָּ][תַ][ח]|he opened; וַיִּ[פְ][תַּ][ח]|and he opened; [פֶּ][תַ][ח]|an entrance'],
    ['מצא', 'מ־צ־א', 'to find', '', '[מָ][צָ][א]|he found; וַיִּ[מְ][צָ][א]|and he found; [מָ][צָ][א]תִי|I found; [מָ][צְ][א]וּ|they found'],
    ['מות', 'מ־ו־ת', 'to die', 'מת', '[מֵ][ת]|dead / died; וַיָּ[מָ][ת]|and he died; [מ][וֹ][ת]|dying; [מָ][וֶ][ת]|death'],
    ['חיה', 'ח־י־ה', 'to live', 'חי', 'וַיְ[חִ][י]|and he lived; [חַ][יִּ]ים|life; [חַ][יָּ][ה]|an animal; [חַ][י]|alive'],
    ['בנה', 'ב־נ־ה', 'to build', '', '[בָּ][נָ][ה]|he built; וַיִּ[בֶ][ן]|and he built; נִ[בְ][נֶ][ה]|let us build; וַיִּ[בְ][נ]וּ|and they built'],
    ['עבד', 'ע־ב־ד', 'to work / serve', '', '[עָ][בַ][ד]|he worked; [עֶ][בֶ][ד]|a servant; [עֲ][בֹ][דָ]ה|work; [עֲ][בָ][דִ]ים|servants'],
    ['עבר', 'ע־ב־ר', 'to cross / pass', '', '[עָ][בַ][ר]|he crossed; וַיַּ[עֲ][בֹ][ר]|and he crossed; [עֵ][בֶ][ר]|the far side; [עִ][בְ][רִ]י|a Hebrew'],
    ['כתב', 'כ־ת־ב', 'to write', '', '[כָּ][תַ][ב]|he wrote; [כָּ][ת]וּ[ב]|written; [כְּ][תֹ][ב]|write!'],
    ['שים', 'ש־י־ם', 'to put / place', '', '[שָׂ][ם]|he put; וַיָּ[שֶׂ][ם]|and he put; [שִׂ][י][ם]|put!; [שַׂ][מְ]תִּי|I placed'],
    ['קום', 'ק־ו־ם', 'to get up', 'קם', '[קָ][ם]|he got up; וַיָּ[קָ][ם]|and he got up; [ק][וּ][ם]|get up!; מָ[ק][וֹ][ם]|a place'],
    ['אהב', 'א־ה־ב', 'to love', '', '[אָ][הַ][ב]|he loved; וַיֶּ[אֱ][הַ][ב]|and he loved; [אֹ][הֵ][ב]|loving; [אַ][הֲ][בָ]ה|love'],
    ['חטא', 'ח־ט־א', 'to sin', '', '[חָ][טָ][א]|he sinned; [חַ][טָּ][א]ת|a sin; [חֵ][טְ][א]|a sin; [חָ][טָ][א]נוּ|we sinned'],
    ['קנה', 'ק־נ־ה', 'to buy / acquire', '', '[קָ][נָ][ה]|he bought; מִ[קְ][נֶ][ה]|livestock; [קְ][נֵ][ה]|buy!; [קָ][נִ][י]תִי|I acquired'],
    ['מכר', 'מ־כ־ר', 'to sell', '', '[מָ][כַ][ר]|he sold; [מָ][כְ][ר]וּ|they sold; וַיִּ[מְ][כְּ][ר]וּ|and they sold'],
    ['לבש', 'ל־ב־ש', 'to wear', '', '[לָ][בַ][שׁ]|he wore; וַיִּ[לְ][בַּ][שׁ]|and he wore; [לְ][ב]וּ[שׁ]|clothing'],
    ['עזב', 'ע־ז־ב', 'to leave', '', '[עָ][זַ][ב]|he left; וַיַּ[עֲ][זֹ][ב]|and he left; [עֲ][זֹ][ב]|leave!'],
    ['צעק', 'צ־ע־ק', 'to cry out', '', '[צָ][עַ][ק]|he cried out; וַיִּ[צְ][עַ][ק]|and he cried out; [צְ][עָ][קָ]ה|a cry'],
    ['נגש', 'נ־ג־ש', 'to approach', '', '[נָ][גַ][שׁ]|he approached; וַיִּ[גַּ][שׁ]|and he approached; וַיִּ[גְּ][שׁ]וּ|and they approached'],
    ['נסע', 'נ־ס־ע', 'to travel', '', '[נָ][סַ][ע]|he traveled; וַיִּ[סַּ][ע]|and he traveled; [נָ][סְ][ע]וּ|they traveled'],
    ['גדל', 'ג־ד־ל', 'to grow', '', '[גָּ][דַ][ל]|he grew; [גָּ][ד]וֹ[ל]|big; [גְּ][דֹ][לָ]ה|big (feminine); [גָּ][דְ][ל]וּ|they grew'],
    ['שכב', 'ש־כ־ב', 'to lie down', '', '[שָׁ][כַ][ב]|he lay down; וַיִּ[שְׁ][כַּ][ב]|and he lay down; מִ[שְׁ][כָּ][ב]|a bed'],
    ['שתה', 'ש־ת־ה', 'to drink', '', '[שָׁ][תָ][ה]|he drank; וַיֵּ[שְׁ][תְּ]|and he drank; [שְׁ][תֵ][ה]|drink!; מִ[שְׁ][תֶּ]ה|a feast'],
    ['ברך', 'ב־ר־ך', 'to bless', '', '[בֵּ][רַ][ךְ]|he blessed; וַיְ[בָ][רֶ][ךְ]|and he blessed; [בְּ][רָ][כָ]ה|a blessing; [בָּ][ר]וּ[ךְ]|blessed'],
    ['בקש', 'ב־ק־ש', 'to seek / ask for', '', '[בִּ][קֵּ][שׁ]|he sought; וַיְ[בַ][קֵּ][שׁ]|and he sought; מְ[בַ][קֵּ][שׁ]|seeking'],
    ['אסף', 'א־ס־ף', 'to gather', '', '[אָ][סַ][ף]|he gathered; וַיֶּ[אֱ][סֹ][ף]|and he gathered; הֵ[אָ][סְ][פ]וּ|they gathered; [אֱ][סֹ][ף]|gather!'],
    ['דבר', 'ד־ב־ר', 'to speak', '', '[דִּ][בֶּ][ר]|he spoke; וַיְ[דַ][בֵּ][ר]|and he spoke; [דָּ][בָ][ר]|a word / thing; [דְּ][בָ][רִ]ים|words; [דִּ][בַּ][רְ]תָּ|you spoke'],
    ['מלך', 'מ־ל־ך', 'to rule / king', '', '[מֶ][לֶ][ךְ]|a king; [מָ][לַ][ךְ]|he ruled; [מַ][לְ][כָּ]ה|a queen; [מַ][לְ][כ]וּת|a kingdom; [מְ][לָ][כִ]ים|kings'],
    ['זרע', 'ז־ר־ע', 'to sow / seed', '', '[זֶ][רַ][ע]|a seed; [זָ][רַ][ע]|he sowed; וַיִּ[זְ][רַ][ע]|and he sowed; [זְ][רֹ][עַ]|an arm'],
    ['קבר', 'ק־ב־ר', 'to bury', '', '[קָ][בַ][ר]|he buried; [קֶ][בֶ][ר]|a grave; וַיִּ[קָּ][בֵ][ר]|and he was buried; [קְ][בֻ][רָ]ה|a burial'],
    ['חלם', 'ח־ל־ם', 'to dream', '', '[חָ][לַ][ם]|he dreamed; [חֲ][ל]וֹ[ם]|a dream; וַיַּ[חֲ][לֹ][ם]|and he dreamed'],
    ['חנה', 'ח־נ־ה', 'to camp', '', '[חָ][נָ][ה]|he camped; מַ[חֲ][נֶ][ה]|a camp; וַיַּ[חֲ][נ]וּ|and they camped'],
    ['היה', 'ה־י־ה', 'to be', '', '[הָ][יָ][ה]|it was; וַיְ[הִ][י]|and it was; [הָ][יְ]תָה|she was; וַתְּ[הִ][י]|and she was; יִ[הְ][יֶ][ה]|it will be'],
    ['ירא', 'י־ר־א', 'to fear', '', '[יָ][רֵ][א]|he feared; וַיִּ[י][רָ][א]|and he was afraid; [יִ][רְ][אָ]ה|fear; תִּ[י][רָ][א]|do not fear; מוֹ[רָ][א]|awe'],
    // Look-alike decoys: ordinary Chumash words from roots a student may not be learning.
    ['ראש', 'ר־א־ש', 'head', '', '[רֹ][א][שׁ]|a head; [רֹ][א][שׁ]וֹן|first; בְּ[רֵ][א][שִׁ]ית|in the beginning'],
    ['רעה', 'ר־ע־ה', 'shepherd / bad', '', '[רֹ][עֶ][ה]|a shepherd; [רָ][עָ][ה]|evil; [רֵ][עֵ]הוּ|his friend'],
    ['פנה', 'פ־נ־ה', 'to turn / face', '', '[פָּ][נָ]ה|he turned; [פָּ][נִ]ים|face; לִ[פְ][נֵ]י|before']
  ];

  const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  const NIKUD = /[֑-ׇ]/g;
  // Letters that can stand in for a weak root letter inside a word.
  const WEAK = { 'ה': 'הוי', 'י': 'יו', 'ו': 'וי', 'א': 'אהי', 'נ': 'נ' };

  const consonants = s => String(s || '').normalize('NFC').replace(NIKUD, '').replace(/[־\s‎‏\/]+/g, '').replace(/[ךםןףץ]/g, c => FINALS[c]);
  const letters = s => Array.from(consonants(s)).filter(ch => /[א-ת]/.test(ch));

  /* "וַיַּ[רְ][א]" -> { text: 'וַיַּרְא', spans: [[3,5],[5,6]] }  (indexes into text, UTF-16 units) */
  function parse(marked) {
    let text = '', spans = [], open = -1;
    for (const ch of String(marked)) {
      if (ch === '[') { open = text.length; continue; }
      if (ch === ']') { if (open >= 0) { const last = spans[spans.length - 1]; if (last && last[1] === open) last[1] = text.length; else spans.push([open, text.length]); } open = -1; continue; }
      text += ch;
    }
    return { text, spans };
  }
  // The marked letters themselves, in order (consonants only).
  function markedLetters(f) { return f.spans.map(([a, b]) => letters(f.he.slice(a, b)).join('')).join(''); }

  const ROOTS = DATA.map(([id, disp, gloss, aliases, forms]) => ({
    id, key: consonants(id), disp, gloss,
    aliases: String(aliases || '').split(/\s+/).filter(Boolean).map(consonants),
    forms: forms.split(';').map(x => x.trim()).filter(Boolean).map(x => {
      const [marked, meaning] = x.split('|'), p = parse(marked);
      return { he: p.text, spans: p.spans, gloss: (meaning || '').trim(), root: id };
    })
  }));
  const BY_ID = new Map(ROOTS.map(r => [r.id, r]));
  const BY_KEY = new Map();
  ROOTS.forEach(r => { BY_KEY.set(r.key, r); r.aliases.forEach(a => { if (!BY_KEY.has(a)) BY_KEY.set(a, r); }); });
  // Roots that are only here as look-alike decoys (a student cannot be quizzed on them).
  const DECOY_ONLY = new Set(['ראש', 'רעה', 'פנה']);
  const QUIZ_ROOTS = ROOTS.filter(r => !DECOY_ONLY.has(r.id));

  /* A learned word -> its root in the bank (or null). */
  function rootOfItem(item) {
    if (!item) return null;
    const front = String(item.front || '').split(/[\/,(]/)[0];
    const r = BY_KEY.get(consonants(front));
    if (!r || DECOY_ONLY.has(r.id)) return null;
    const no = NOT_THIS_ROOT[r.id];
    return no && no.test(String(item.english || '')) ? null : r;
  }
  // Same letters but a different word (male / plague / pipe): not this verb's root.
  const NOT_THIS_ROOT = { זכר: /male|female/i, דבר: /disease|plague/i, קנה: /pipe|reed/i };

  /* Does the shoresh's letters appear, in order, inside a word's consonants? (used to find tricky decoys) */
  function looksLike(rootLetters, wordText) {
    const w = letters(wordText); let i = 0;
    for (const c of w) if (i < rootLetters.length && c === rootLetters[i]) i++;
    return i;
  }

  function pickOne(arr, rand) { return arr[Math.floor(rand() * arr.length)]; }
  function shuffle(arr, rand) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* Mode A: show one real word, choose its shoresh from four.
     opts: { learned: [rootId], rand, weights: {rootId: n}, avoidForm: 'he' } */
  function buildFindQuestion(opts) {
    const rand = (opts && opts.rand) || Math.random, learnedIds = ((opts && opts.learned) || []).filter(id => BY_ID.has(id) && !DECOY_ONLY.has(id));
    if (!learnedIds.length) return null;
    const bag = []; learnedIds.forEach(id => { const w = Math.max(1, Math.floor(((opts.weights || {})[id]) || 1)); for (let i = 0; i < w; i++) bag.push(id); });
    const rootId = pickOne(bag, rand), r = BY_ID.get(rootId);
    const forms = r.forms.filter(f => f.he !== (opts && opts.avoidForm));
    const form = pickOne(forms.length ? forms : r.forms, rand);
    // Wrong choices: roots that look like the word (they share its letters), learned ones first.
    const wl = letters(form.he);
    const score = x => x.key.split('').filter(c => wl.includes(c)).length + (learnedIds.includes(x.id) ? 1.5 : 0) + rand() * 1.2;
    const wrong = QUIZ_ROOTS.filter(x => x.id !== rootId && x.key.length === 3 && !(x.aliases.includes(r.key))).sort((a, b) => score(b) - score(a)).slice(0, 3);
    const choices = shuffle([r, ...wrong], rand).map(x => ({ id: x.id, disp: x.disp, gloss: x.gloss, correct: x.id === rootId }));
    return { rootId, root: r, form, choices };
  }

  /* Mode B: one shoresh, four real words; any number of them (1-4) have it.
     Decoys are real words from other roots, picked because they look like they could belong. */
  function buildSpotRound(opts) {
    const rand = (opts && opts.rand) || Math.random, r = BY_ID.get(opts && opts.rootId);
    if (!r || DECOY_ONLY.has(r.id)) return null;
    const maxYes = Math.min(4, r.forms.length);
    let yes = opts && Number.isInteger(opts.yes) ? Math.max(1, Math.min(maxYes, opts.yes)) : 1 + Math.floor(rand() * maxYes);
    const rl = r.key.split('');
    const targets = shuffle(r.forms, rand).slice(0, yes);
    const have = new Set(targets.map(f => f.he));
    const pool = [];
    ROOTS.forEach(o => { if (o.id === r.id || o.aliases.includes(r.key) || r.aliases.includes(o.key)) return; o.forms.forEach(f => { if (!have.has(f.he)) pool.push({ f, s: looksLike(rl, f.he) + rand() * 0.9 }); }); });
    pool.sort((a, b) => b.s - a.s);
    const decoys = []; const usedRoots = new Set();
    // Take the closest look-alikes, at most one per other root so the four words stay varied.
    for (const p of pool) { if (decoys.length >= 4 - yes) break; if (usedRoots.has(p.f.root)) continue; usedRoots.add(p.f.root); decoys.push(p.f); }
    const tiles = shuffle([...targets.map(f => ({ ...f, has: true })), ...decoys.map(f => ({ ...f, has: false }))], rand);
    return { rootId: r.id, root: r, tiles, yes: targets.length };
  }

  /* Score for Spot the Words: one point for every word judged correctly (tapped when it has the shoresh,
     left alone when it does not), so tapping everything or nothing earns only part of the points. */
  function scoreSpot(tiles, selectedIdx) {
    const sel = new Set(selectedIdx);
    const right = tiles.map((t, i) => sel.has(i) === t.has);
    return { right, points: right.filter(Boolean).length, total: tiles.length, perfect: right.every(Boolean) };
  }

  /* highlight spans -> HTML. escapeHTML is passed in so this file needs no DOM. */
  function highlightHTML(form, esc, cls) {
    const t = form.he; let out = '', pos = 0;
    (form.spans || []).forEach(([a, b]) => { out += esc(t.slice(pos, a)) + `<span class="${cls || 'sh-root'}">${esc(t.slice(a, b))}</span>`; pos = b; });
    return out + esc(t.slice(pos));
  }

  return { ROOTS, QUIZ_ROOTS, BY_ID, BY_KEY, DECOY_ONLY, consonants, letters, parse, markedLetters, rootOfItem, looksLike, buildFindQuestion, buildSpotRound, scoreSpot, highlightHTML, WEAK };
});
