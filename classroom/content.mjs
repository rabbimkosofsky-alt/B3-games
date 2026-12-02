// Shows an assignment's material inside a "sheet". The sheet's height depends only on its width,
// so marks saved as 0..1 positions land on the same words on a phone, a tablet or a computer.
import {esc} from "./ui.mjs";

let pdfjsReady;
export function loadPdfJs() {
  return pdfjsReady ??= new Promise((resolve, reject) => {
    if (window.pdfjsLib) return resolve(window.pdfjsLib);
    const s = document.createElement("script");
    s.src = new URL("./vendor/pdfjs/pdf.min.js", import.meta.url).href;
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.js", import.meta.url).href; resolve(window.pdfjsLib); };
    s.onerror = () => reject(new Error("The PDF viewer could not load."));
    document.head.append(s);
  });
}

// Other content kinds (texts) register here from their own modules.
export const contentRenderers = {};

export async function renderContent(sheet, source, data, opts = {}) {
  sheet.className = `sheet kind-${source?.kind ?? "blank"}`;
  sheet.replaceChildren();
  const kind = source?.kind ?? "blank";
  sheet.hidden = kind === "none";
  if (kind === "none") return {pages: 0};
  if (contentRenderers[kind]) return contentRenderers[kind](sheet, source, data, opts);
  if (kind === "blank") {
    const board = document.createElement("div");
    board.className = "blank-board"; board.setAttribute("aria-label", "Blank whiteboard");
    sheet.append(board);
    return {pages: 1};
  }
  const url = source.file_id ? await data.fileUrl(source.file_id) : source.url;
  if (!url) throw new Error("The file for this assignment is missing.");
  if (kind === "image") {
    const img = new Image();
    img.alt = opts.alt ?? "Assignment picture"; img.className = "sheet-img"; img.draggable = false;
    const loaded = new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error("The picture could not load.")); });
    img.src = url; sheet.append(img); await loaded;
    return {pages: 1};
  }
  if (kind === "pdf") {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({url, isEvalSupported: false}).promise;
    const max = Math.min(doc.numPages, 60);
    const width = Math.min(1600, Math.max(600, sheet.clientWidth || 800) * Math.min(window.devicePixelRatio || 1, 2));
    for (let n = 1; n <= max; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({scale: 1}), viewport = page.getViewport({scale: width / base.width});
      const canvas = document.createElement("canvas");
      canvas.className = "pdf-page"; canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      canvas.style.aspectRatio = `${base.width} / ${base.height}`;
      canvas.setAttribute("aria-label", `Page ${n} of ${doc.numPages}`); canvas.setAttribute("role", "img");
      sheet.append(canvas);
      await page.render({canvasContext: canvas.getContext("2d"), viewport}).promise;
    }
    if (doc.numPages > max) sheet.insertAdjacentHTML("beforeend", `<p class="muted">Showing the first ${max} of ${doc.numPages} pages.</p>`);
    return {pages: max, doc};
  }
  if (kind === "pptx") {
    sheet.innerHTML = `<div class="placeholder-box"><strong>PowerPoint</strong><p>${esc("PowerPoint-to-PDF conversion is not connected yet. Save the slides as PDF and upload that.")}</p></div>`;
    return {pages: 0};
  }
  throw new Error(`Unknown material: ${kind}`);
}
