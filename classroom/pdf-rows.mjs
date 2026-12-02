// A PDF's text, page by page and row by row, for reading worksheets and teichen tables. Used by the Classroom's
// smart import and by Class Pointer's text lessons (the translation by line from a teacher's PDF). lib: pdf.js.
const HE = /[א-ת]/, LATIN = /[A-Za-z]/;
// A PDF's text, page by page and row by row (pdf.js text items grouped by height on the page). Each row keeps its
// Hebrew (right to left) and its English apart, for reading a two-column teichen table.
export async function pdfPages(file, lib) {
  const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false}).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const items = content.items.filter(i => i.str?.trim()).map(i => ({str: i.str, x: i.transform[4], y: i.transform[5], h: Math.abs(i.transform[3]) || 10, w: i.width ?? 0}));
    items.sort((a, b) => b.y - a.y);
    const rows = [];
    for (const it of items) {
      const row = rows.find(r => Math.abs(r.y - it.y) < Math.max(3, Math.min(r.h, it.h) * 0.45));
      if (row) row.items.push(it); else rows.push({y: it.y, h: it.h, items: [it]});
    }
    // PDFs often give Hebrew one letter or vowel at a time: pieces that touch are one word, a gap is a space.
    const joinRtl = list => list.sort((a, b) => (b.x + b.w) - (a.x + a.w)).reduce((s, it, k, arr) => {
      if (!k) return it.str;
      const gap = arr[k - 1].x - (it.x + it.w);
      return s + (gap > it.h * 0.18 || /\s$/.test(s) || /^\s/.test(it.str) ? " " : "") + it.str;
    }, "").replace(/\s+/g, " ").trim();
    const joinLtr = list => list.sort((a, b) => a.x - b.x).reduce((s, it, k, arr) => {
      if (!k) return it.str;
      const gap = it.x - (arr[k - 1].x + arr[k - 1].w);
      return s + (gap > it.h * 0.18 || /\s$/.test(s) || /^\s/.test(it.str) ? " " : "") + it.str;
    }, "").replace(/\s+/g, " ").trim();
    pages.push(rows.map(r => {
      const heItems = r.items.filter(i => HE.test(i.str) || /^[֑-ׇ־׃]+$/.test(i.str.trim()));
      const he = joinRtl(heItems.slice());
      const en = joinLtr(r.items.filter(i => !heItems.includes(i) && LATIN.test(i.str)));
      const mostlyHebrew = heItems.length > r.items.length / 2;
      return {y: r.y, he, en, text: mostlyHebrew ? joinRtl(r.items.slice()) : joinLtr(r.items.slice())};
    }));
  }
  return pages;
}
