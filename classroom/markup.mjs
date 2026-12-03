// Markup tools on an assignment sheet, using Simcha Cohen's Class Pointer annotation toolbar
// (vendor/fttannotate, window.FTTAnnotate): highlighter, text, shapes and lines, freehand pen, eraser, select, undo.
// Adds what the Classroom needs around it: read-only layers (the teacher's marks under a student's,
// or a student's marks for the teacher to review) and a spotlight.
// Marks are the toolbar's own format: {id, tool, color, size, points:[{x,y}], text?} with x, y in 0..1 of the sheet.

// The mouse shows the tool: a highlighter tip (or pen tip) in the color being used. The toolbar is vendored unchanged,
// so this watches its drawing surface (.fa-capture[data-tool]) and its pressed color button and sets the cursor.
const tipSvg = (tool, color) => {
  const c = /^#[0-9a-f]{6}$/i.test(color ?? "") ? color : "#facc15";
  const body = tool === "highlight"
    ? `<rect x="10" y="2" width="12" height="15" rx="2" fill="#f8fafc" stroke="#334155" stroke-width="1.5"/><rect x="10" y="2" width="12" height="5" rx="2" fill="${c}" stroke="#334155" stroke-width="1.5"/>
       <rect x="11" y="17" width="10" height="5" fill="#64748b" stroke="#334155" stroke-width="1.2"/><path d="M12 22h8v4l-8 5z" fill="${c}" stroke="#334155" stroke-width="1.2"/>`
    : `<rect x="13" y="2" width="6" height="19" rx="1.5" fill="#f8fafc" stroke="#334155" stroke-width="1.5"/><path d="M13 21h6l-3 9z" fill="${c}" stroke="#334155" stroke-width="1.2"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g transform="rotate(35 16 16)">${body}</g></svg>`;
  // The tip (16,30 before turning) is the click point.
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 8 28, crosshair`;
};
let cursorWatch = null;
function watchToolCursor() {
  if (cursorWatch) return;
  const update = () => {
    const root = document.getElementById("fttAnnotate"), cap = root?.querySelector(".fa-capture"); if (!cap) return;
    const tool = cap.dataset.tool, color = root.querySelector('.fa-color[aria-pressed="true"]')?.dataset.color;
    const want = tool === "highlight" || tool === "pen" ? tipSvg(tool, color) : "";
    if (cap.style.cursor !== want) cap.style.cursor = want;
  };
  cursorWatch = new MutationObserver(update);
  const hook = () => {
    const root = document.getElementById("fttAnnotate");
    if (!root) return setTimeout(hook, 300);
    cursorWatch.observe(root, {subtree: true, attributes: true, attributeFilter: ["data-tool", "aria-pressed", "data-color"]});
    update();
  };
  hook();
}

// The whiteboard's icon set (../class-pointer-prototype/class-icons.js) on the tools, as on the live whiteboard.
// The toolbar is vendored unchanged: a surface may give each tool its own icon (toolLabels), and Undo / Clear get theirs here.
const TOOL_HELP = {
  select: ["select", "Select", "Click a mark to pick it: drag to move it, drag a corner to resize it, click a color or a size."],
  pointer: ["pointer", "Pointer", "Use the page normally: click, type and scroll."],
  highlight: ["highlight", "Highlight", "Highlight over words."],
  text: ["text", "Text", "Click where the text should go, then type."],
  shape: ["shapes", "Shapes", "Drag to draw a rectangle, circle, line or arrow."],
  eraser: ["eraser", "Eraser", "Drag over a mark to erase it."],
  pen: ["pen", "Pen", "Draw freehand."]
};
function toolLabels() {
  const I = window.ClassPointerIcons; if (!I?.pen) return undefined;
  return Object.fromEntries(Object.entries(TOOL_HELP).filter(([, [icon]]) => I[icon]).map(([tool, [icon, name, help]]) => [tool, [I[icon], name, help]]));
}
function smallIcons() {
  const I = window.ClassPointerIcons; if (!I?.undo) return;
  for (const b of document.querySelectorAll("#fttAnnotate .fa-small")) {
    const name = b.querySelector(".fa-al")?.textContent, ai = b.querySelector(".fa-ai"), icon = name === "Undo" ? I.undo : name === "Clear" ? I.clear : null;
    if (ai && icon && ai.dataset.own !== name) { ai.innerHTML = icon; ai.dataset.own = name; }
  }
}

export function attachMarkup(sheet, {items = [], editable = false, underlays = [], onChange, label = "Marking up the assignment", spotlight = true, viewport = null} = {}) {
  const A = window.FTTAnnotate;
  if (editable) watchToolCursor();
  let current = items.slice(), under = underlays, surface = null, spot = null, frame = 0;
  const layer = document.createElement("canvas");
  layer.className = "mark-layer"; layer.setAttribute("aria-hidden", "true");
  sheet.append(layer);

  function drawUnder() {
    const w = sheet.clientWidth, h = sheet.scrollHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    layer.width = Math.round(w * dpr); layer.height = Math.round(h * dpr);
    layer.style.width = w + "px"; layer.style.height = h + "px";
    const ctx = layer.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    if (!A) return;
    for (const list of under) for (const item of list ?? []) { try { A.drawItem(ctx, item, p => [p.x * w, p.y * h], w); } catch {} }
  }
  const ro = new ResizeObserver(() => drawUnder());
  ro.observe(sheet);

  // The toolbar re-measures its surface 4 times a second; on scroll, redraw at once so marks stay on the words.
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; A?.refresh(); }); };
  window.addEventListener("scroll", onScroll, {passive: true, capture: true});

  // With a viewport (the page-shaped window the sheet scrolls in), the toolbar draws on the visible window only,
  // so it never paints or catches clicks outside it. Marks stay saved as 0..1 of the whole sheet: they are converted
  // to window positions for the toolbar and back when it saves.
  const geo = () => {
    const s = sheet.getBoundingClientRect();
    if (!viewport) return {s, v: s};
    const r = viewport.getBoundingClientRect();
    return {s, v: {left: r.left + viewport.clientLeft, top: r.top + viewport.clientTop, width: viewport.clientWidth, height: viewport.clientHeight}};
  };
  const shown = new WeakMap();
  const toView = item => {
    const {s, v} = geo();
    if (!viewport || !s.width || !s.height || !v.width || !v.height) return item;
    const out = {...item, points: item.points.map(p => ({...p, x: (s.left + p.x * s.width - v.left) / v.width, y: (s.top + p.y * s.height - v.top) / v.height}))};
    shown.set(out, {item, key: `${s.left},${s.top},${s.width},${s.height},${v.left},${v.top},${v.width},${v.height}`});
    return out;
  };
  const fromView = item => {
    const {s, v} = geo();
    if (!viewport || !s.width || !s.height) return item;
    const was = shown.get(item);
    if (was && was.key === `${s.left},${s.top},${s.width},${s.height},${v.left},${v.top},${v.width},${v.height}`) return was.item;
    return {...item, points: item.points.map(p => ({...p, x: (v.left + p.x * v.width - s.left) / s.width, y: (v.top + p.y * v.height - s.top) / s.height}))};
  };
  if (editable && A) {
    surface = {
      id: "classroom-sheet", idPrefix: "m", label: () => label, autoOpen: true, defaultTool: "pointer", maxItems: 600,
      rect: () => { const {v} = geo(); return {left: v.left, top: v.top, width: v.width, height: v.height}; },
      getItems: () => viewport ? current.map(toView) : current,
      setItems(list) { current = viewport ? list.map(fromView) : list; onChange?.(current); },
      toolLabels: toolLabels()
    };
    A.setRole("student");
    A.push(surface);
    A.setReason("whiteboard", true);
    smallIcons(); setTimeout(smallIcons, 300);
    // On a phone the open toolbar would cover the page: start as the pencil button; one tap opens it.
    if (window.innerWidth < 700) A.minimize?.();
    if (spotlight) A.setActions(() => [{id: "spotlight", icon: "🔦", label: spot ? "Spotlight on" : "Spotlight", title: "Dim the page around your pointer", primary: !!spot, onClick: toggleSpotlight}]);
  }

  function moveSpot(e) {
    if (!spot) return;
    const r = sheet.getBoundingClientRect();
    spot.style.setProperty("--x", `${e.clientX - r.left}px`);
    spot.style.setProperty("--y", `${e.clientY - r.top}px`);
  }
  function toggleSpotlight(on = !spot) {
    if (on && !spot) {
      spot = document.createElement("div");
      spot.className = "spotlight"; spot.setAttribute("aria-hidden", "true");
      sheet.append(spot);
      spot.style.setProperty("--x", `${sheet.clientWidth / 2}px`); spot.style.setProperty("--y", `${Math.min(sheet.clientHeight, window.innerHeight) / 2}px`);
      window.addEventListener("pointermove", moveSpot, true);
      window.addEventListener("pointerdown", moveSpot, true);
    } else if (!on && spot) {
      spot.remove(); spot = null;
      window.removeEventListener("pointermove", moveSpot, true);
      window.removeEventListener("pointerdown", moveSpot, true);
    }
    A?.refresh();
    sheet.dispatchEvent(new CustomEvent("spotlight", {detail: !!spot}));
    return !!spot;
  }

  drawUnder();
  return {
    get items() { return current; },
    setItems(list) { current = list.slice(); A?.refresh(); },
    setUnderlays(lists) { under = lists; drawUnder(); },
    redraw: drawUnder,
    toggleSpotlight,
    get spotlightOn() { return !!spot; },
    destroy() {
      toggleSpotlight(false);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll, true);
      if (surface && A) { A.release(surface); A.setActions(null); A.setReason("whiteboard", false); }
      layer.remove();
    }
  };
}
