# Third-party and copied code in `public/classroom/vendor/`

Files here are copied unchanged. Do not edit them in place: fix upstream (or wrap them from `public/classroom/`) and copy again, updating this note.

| Folder | What | Source | License | Dependencies |
| --- | --- | --- | --- | --- |
| `fttannotate/annotation-toolbar.js` | Fun Torah annotation toolbar (Select, Pointer, Highlighter, Text, Shapes and lines, Eraser, Pen, undo). Exposes `window.FTTAnnotate`. | `simchacohen1/B3-games`, `class-pointer-prototype/annotation-toolbar.js` at commit `8109a1797c692d6e2d5d103727ea9001c581a5d9` (copied Nov 27, 2026). B3-games itself was not changed. | No license file in B3-games. Same owner (Simcha Cohen) as this repository; reuse is covered by the README's "focused review" note. **Owner confirmation of reuse terms is an open item.** | None. Plain browser script. Uses `localStorage` only to remember where the pencil button was dragged. No Firebase, no network. |
| `pdfjs/pdf.min.js`, `pdfjs/pdf.worker.min.js` | Mozilla PDF.js 3.11.174 (renders PDF pages to canvas). | Same B3-games folder (`class-pointer-prototype/vendor/`), same commit. | Apache-2.0, see `pdfjs/LICENSE`. | None. |

Not copied: the rest of Class Pointer (Firebase sync, PeerJS screen sharing, lesson pointer, saved-work and My Files). The spotlight in `public/classroom/markup.mjs` is new code modeled on Class Pointer's lesson spotlight (dim the page around the pointer), because the toolbar itself has no spotlight.
