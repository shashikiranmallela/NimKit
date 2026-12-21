let cleanupEditor;
function disposeStudio() {
  cleanupEditor?.();
  cleanupEditor = null;
}
function studio(n, c, i, d, tag, accept, editor, start) {
  const t = {
    id: slug(n),
    name: n,
    cat: c,
    icon: i,
    desc: d,
    tag,
    accept,
    studio: editor,
    start,
    fields: [],
  };
  tools.unshift(t);
}
async function openStudio(f = files[0]) {
  disposeStudio();
  let t = current;
  view.innerHTML =
    '<section class="title"><div class="row"><h1>' +
    esc(t.name) +
    '</h1><div class="push" style="position:relative;width:46px;height:48px">' +
    star(t) +
    "</div>" +
    btn("share", "Link", "Copy tool link") +
    "</div><p>" +
    esc(t.desc) +
    '</p></section><div class="work" data-c="' +
    t.cat +
    '"></div>' +
    heading("Related tools") +
    grid(
      category(t.cat)
        .filter((x) => x !== t)
        .slice(0, 4),
    );
  const root = $(".work");
  try {
    await prepareTool(t);
    if (!root.isConnected) return;
    await t.studio(root, f, t.start);
  } catch (err) {
    if (root.isConnected) {
      root.innerHTML =
        '<p class="error">' +
        esc(err.message || err) +
        '</p><button class="chip" data-act="resetform">Start over</button>';
    }
  }
}
const action = (id, txt, ico = "") =>
  '<button type="button" id="' +
  id +
  '">' +
  (ico ? ic(ico) : "") +
  txt +
  "</button>";
const sendFile = (name, s, type = "text/plain") =>
  download(new Blob([s], { type }), name);
async function paperLib() {
  const L = await import("./lib/pdf.min.mjs");
  L.GlobalWorkerOptions.workerSrc = new URL(
    "lib/pdf.worker.min.mjs",
    document.baseURI,
  ).href;
  return L;
}
async function artboard(root, f, start) {
  const isPDF = current.cat === "PDF",
    blackout = current.id === "pdf-blackout";
  const sample = async () => {
    if (isPDF) {
      await loadLib("pdf");
      let d = await PDFLib.PDFDocument.create();
      for (let i = 0; i < 2; i++) {
        let p = d.addPage([550, 700]);
        p.drawRectangle({
          x: 32,
          y: 570,
          width: 486,
          height: 98,
          color: PDFLib.rgb(0.97, 0.94, 0.83),
        });
        p.drawText(
          "NimKit   /   Sample document                                   0" +
            (i + 1),
          { x: 54, y: 637, size: 13 },
        );
        p.drawText(i ? "Project notes" : "Project proposal", {
          x: 54,
          y: 592,
          size: 30,
        });
        [
          "Prepared for Alex Morgan",
          "20 December 2026",
          i
            ? "Please review the design before Friday."
            : "We will build a simple, accessible website.",
          "Sign here:  ______________________",
        ].forEach((s, j) =>
          p.drawText(s, { x: 54, y: 520 - j * 60, size: 16 }),
        );
      }
      return new File([await d.save()], "Example.pdf", {
        type: "application/pdf",
      });
    }
    const c = canvas(1000, 660),
      x = c.getContext("2d");
    x.fillStyle = "#ffe4a0";
    x.fillRect(0, 0, 1000, 660);
    x.fillStyle = "#ff7250";
    x.arc(680, 225, 128, 0, 7);
    x.fill();
    for (let i = 0; i < 3; i++) {
      x.fillStyle = ["#7a95eb", "#33569c", "#182737"][i];
      x.beginPath();
      x.moveTo(0, 660);
      for (let j = 0; j <= 1000; j++)
        x.lineTo(j, 365 + i * 83 + 65 * Math.sin(j / 175 + i * 2));
      x.lineTo(1000, 660);
      x.fill();
    }
    return new File([await blob(c)], "Landscape.png", { type: "image/png" });
  };
  if (!f) {
    root.innerHTML =
      drop(true) +
      '<div class="bar">' +
      action(
        "demo",
        isPDF ? "Try a sample PDF" : "Try a sample photo",
        "Sparkles",
      ) +
      '<p class="helper">Files stay in this tab.</p></div>';
    root.querySelector("#demo").onclick = async () => {
      try {
        let file = await sample();
        if (root.isConnected) openStudio(file);
      } catch (e) {
        toast(e.message);
      }
    };
    return;
  }
  root.innerHTML = "<p>Opening " + esc(f.name) + "…</p>";
  let doc,
    reader,
    bitmap,
    readerLib,
    disposed = false;
  if (isPDF) {
    await loadLib("pdf");
    readerLib = await paperLib();
    let bytes = await f.arrayBuffer();
    doc = await PDFLib.PDFDocument.load(bytes.slice(0));
    reader = await readerLib.getDocument({
      data: bytes,
      isEvalSupported: false,
    }).promise;
  } else bitmap = await createImageBitmap(f);
  if (!root.isConnected) {
    reader?.destroy();
    bitmap?.close();
    return;
  }
  cleanupEditor = () => {
    disposed = true;
    reader?.destroy();
    bitmap?.close();
  };
  let pages = Array.from({ length: reader?.numPages || 1 }, (_, i) => ({
      id: i + 1,
      ops: [],
      redo: [],
    })),
    idx = 0,
    mode = start || "Text",
    base,
    spans = [],
    zoom = 1,
    seq = 0,
    drag,
    focusOp,
    placing = false;
  const modes = isPDF
    ? [
        "Replace",
        "Text",
        "Sign",
        "Pen",
        "Highlight",
        "Cover",
        "Box",
        "Image",
        "Move",
      ]
    : ["Text", "Pen", "Highlight", "Cover", "Box", "Image", "Crop", "Move"];
  root.innerHTML =
    '<div class="bar"><b style="overflow-wrap:anywhere">' +
    esc(f.name) +
    '</b><button data-act="choose">Open another</button><button id="save" class="btn push">' +
    ic("Download") +
    "Export " +
    (isPDF ? "PDF" : "PNG") +
    "</button></div>" +
    '<div class="bar" id="modes">' +
    modes.map((m, i) => action("mode" + m, m)).join("") +
    '<input hidden type="file" id="stamp" accept="image/png,image/jpeg,image/webp"></div>' +
    '<div class="bar"><input id="words" class="line" aria-label="Text" placeholder="Type here, then click the page"><select id="face" aria-label="Typeface"><option>Arial</option><option>Georgia</option><option>Courier New</option><option>cursive</option></select><label>Size <input id="points" type="number" min="1" max="500" value="' +
    (isPDF ? 16 : 42) +
    '"></label><label>Ink <input id="ink" type="color" value="#172038"></label><label>Paper <input id="paper" type="color" value="#ffffff"></label>' +
    action("applyEdit", "Apply") +
    "</div>" +
    '<p id="hint" class="helper"></p><div class="bar">' +
    action("undo", "Undo", "Undo2") +
    action("redo", "Redo", "Redo2") +
    action("turn", "Rotate", "RotateCw") +
    (isPDF
      ? ""
      : action("bright", "Brighten") +
        action("darken", "Darken") +
        action("mono", "B&W") +
        action("mirror", "Flip")) +
    action("outZoom", "−") +
    action("fit", "Fit") +
    action("inZoom", "+") +
    "</div>" +
    '<div class="bar" id="pager">' +
    action("prev", "‹") +
    '<select id="page" aria-label="Jump to page"></select>' +
    action("next", "›") +
    action("leftward", "Move earlier") +
    action("rightward", "Move later") +
    action("duplicate", "Duplicate") +
    action("delpage", "Remove") +
    '</div><div class="board"><canvas id="stage"></canvas></div><p class="helper">' +
    (isPDF
      ? "Signatures, highlights and added text preserve existing searchable text on upright pages. Cover, Replace, image stamps, rotation and page transformations flatten the edited page. Use PDF Blackout to hide sensitive content. Always inspect the export."
      : "Export saves a new image. Your original stays untouched.") +
    "</p>";
  const el = (k) => root.querySelector("#" + k),
    stage = el("stage"),
    P = () => pages[idx];
  const factor = isPDF ? 2 : 1;
  let hints = {
    Replace:
      "Click a line of printed text, change it in the field above and choose Apply. For scanned pages, use Cover and Text.",
    Text: "Type in the field, then click where the text should start.",
    Sign: "Draw your signature directly on the page. Lift your pointer between strokes.",
    Pen: "Draw on the page using the ink colour.",
    Highlight: "Drag over a passage to highlight it.",
    Cover: "Drag a rectangle to paint over an area using the paper colour.",
    Box: "Drag a rectangle around an area.",
    Image: "Choose an image, then drag to set its position and size.",
    Crop: "Drag over the area to keep.",
    Move: "Drag the most recent matching annotation to move it.",
  };
  const setMode = (m) => {
    mode = m;
    focusOp = null;
    el("applyEdit").hidden = m !== "Replace";
    el("hint").textContent = hints[m];
    for (let s of modes) el("mode" + s).setAttribute("aria-pressed", s === m);
    if (m === "Image") el("stamp").click();
  };
  let overlay;
  el("stamp").onchange = async (e) => {
    try {
      overlay = await createImageBitmap(e.target.files[0]);
      el("hint").textContent = "Drag to place the image.";
    } catch {
      toast("Choose a JPEG, WebP or PNG.");
    }
    e.target.value = "";
  };
  modes.forEach((m) => (el("mode" + m).onclick = () => setMode(m)));
  setMode(mode);
  if (blackout) {
    el("paper").value = "#000000";
    el("paper").disabled = true;
    for (let m of modes) if (m !== "Cover") el("mode" + m).hidden = true;
    root.lastElementChild.textContent =
      "All pages are converted to images. Verify that each rectangle fully obscures the intended area.";
  }
  if (!isPDF) el("pager").hidden = true;
  function putOp(c, o) {
    let x = c.getContext("2d"),
      { a, b, w, h, k, pt } = o;
    x.save();
    x.fillStyle = x.strokeStyle = o.ink;
    x.lineJoin = x.lineCap = "round";
    x.lineWidth = Math.max(1, pt / 7);
    if (k === "Text" || k === "Replace") {
      if (k === "Replace") {
        x.fillStyle = o.paper;
        x.fillRect(a, b, w, h);
        x.fillStyle = o.ink;
      }
      x.font = pt + "px " + o.font;
      x.textBaseline = "top";
      x.fillText(o.text, a, b + (k === "Replace" ? 1 : 0));
    }
    if (k === "Sign" || k === "Pen") {
      x.beginPath();
      for (let [i, j] of o.path) x.lineTo(i, j);
      x.stroke();
    }
    if (k === "Highlight" || k === "Cover") {
      x.fillStyle = k === "Highlight" ? "#ffe12d77" : o.paper;
      x.fillRect(a, b, w, h);
    }
    if (k === "Box") x.strokeRect(a, b, w, h);
    if (k === "Image") x.drawImage(o.image, a, b, w, h);
    if (["Rotate", "Crop", "Brighten", "Darken", "B&W", "Flip"].includes(k)) {
      let src = draw(c);
      if (k === "Rotate") {
        c.width = src.height;
        c.height = src.width;
        x.translate(c.width, 0);
        x.rotate(Math.PI / 2);
      } else if (k === "Crop") {
        c.width = w;
        c.height = h;
        x.translate(-a, -b);
      } else if (k === "Flip") {
        x.translate(c.width, 0);
        x.scale(-1, 1);
      } else {
        x.filter = {
          Brighten: "brightness(115%)",
          Darken: "brightness(85%)",
          "B&W": "grayscale(1)",
        }[k];
      }
      x.drawImage(src, 0, 0);
      x.filter = "none";
    }
    x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
  function paint(c, image, ops) {
    c.width = image.width;
    c.height = image.height;
    c.getContext("2d").drawImage(image, 0, 0);
    ops.forEach((o) => putOp(c, o));
  }
  function show(o) {
    if (!base) return;
    paint(stage, base, o ? [...P().ops, o] : P().ops);
    stage.style.width =
      Math.min(stage.width, root.querySelector(".board").clientWidth - 38) *
        zoom +
      "px";
    el("undo").disabled = !P().ops.length;
    el("redo").disabled = !P().redo.length;
  }
  async function getPage(p) {
    if (!reader) return [bitmap, []];
    let pg = await reader.getPage(p.id),
      viewport = pg.getViewport({ scale: factor }),
      c = canvas(viewport.width, viewport.height);
    await pg.render({ viewport, canvasContext: c.getContext("2d") }).promise;
    let content = await pg.getTextContent(),
      boxes = content.items
        .filter((i) => i.str?.trim())
        .map((i) => {
          let tr = readerLib.Util.transform(viewport.transform, i.transform),
            pt = Math.hypot(tr[2], tr[3]);
          return {
            a: tr[4],
            b: tr[5] - pt * 0.85,
            w: i.width * factor,
            h: pt * 1.13,
            pt,
            text: i.str,
          };
        });
    return [c, boxes];
  }
  async function refresh() {
    let key = ++seq;
    drag = focusOp = base = null;
    stage.width = 1;
    stage.height = 1;
    el("page").innerHTML = pages
      .map(
        (p, i) =>
          '<option value="' +
          i +
          '">Page ' +
          (i + 1) +
          " of " +
          pages.length +
          "</option>",
      )
      .join("");
    el("page").value = idx;
    el("prev").disabled = el("leftward").disabled = !idx;
    el("next").disabled = el("rightward").disabled = idx === pages.length - 1;
    el("delpage").disabled = pages.length === 1;
    try {
      let res = await getPage(P());
      if (key !== seq || disposed) return;
      [base, spans] = res;
      show();
    } catch (e) {
      toast(e.message);
    }
  }
  function commit(o) {
    if (!base) return;
    P().ops.push(o);
    P().redo = [];
    focusOp = null;
    show();
  }
  function swap(j) {
    if (!pages[j]) return;
    [pages[idx], pages[j]] = [pages[j], pages[idx]];
    idx = j;
    refresh();
  }
  el("page").onchange = (e) => {
    idx = +e.target.value;
    refresh();
  };
  el("prev").onclick = () => {
    idx--;
    refresh();
  };
  el("next").onclick = () => {
    idx++;
    refresh();
  };
  el("leftward").onclick = () => swap(idx - 1);
  el("rightward").onclick = () => swap(idx + 1);
  el("duplicate").onclick = () => {
    let p = P();
    pages.splice(++idx, 0, {
      id: p.id,
      ops: p.ops.map((x) => ({ ...x })),
      redo: [],
    });
    refresh();
  };
  el("delpage").onclick = () => {
    if (confirm("Remove this page from the export?")) {
      pages.splice(idx, 1);
      idx = Math.min(idx, pages.length - 1);
      refresh();
    }
  };
  el("undo").onclick = () => {
    if (P().ops.length) P().redo.push(P().ops.pop());
    focusOp = null;
    show();
  };
  el("redo").onclick = () => {
    if (P().redo.length) P().ops.push(P().redo.pop());
    show();
  };
  el("turn").onclick = () => commit({ k: "Rotate" });
  for (let k of ["bright", "darken", "mono", "mirror"])
    if (el(k)) el(k).onclick = () => commit({ k: el(k).textContent });
  el("inZoom").onclick = () => {
    zoom = Math.min(zoom + 0.25, 5);
    show();
  };
  el("outZoom").onclick = () => {
    zoom = Math.max(zoom - 0.25, 0.5);
    show();
  };
  el("fit").onclick = () => {
    zoom = 1;
    show();
  };
  const point = (e) => {
    let r = stage.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) * stage.width) / r.width),
      Math.round(((e.clientY - r.top) * stage.height) / r.height),
    ];
  };
  const attrs = () => ({
    text: el("words").value,
    ink: el("ink").value,
    paper: el("paper").value,
    font: el("face").value,
    pt: Math.min(500, Math.max(1, +el("points").value)) * factor,
  });
  const hit = (o, a, b) =>
    a >= o.a - 3 && b >= o.b - 3 && a <= o.a + o.w + 3 && b <= o.b + o.h + 3;
  el("applyEdit").onclick = () => {
    if (!focusOp) return toast("Select text on the page first.");
    commit({ ...focusOp, ...attrs(), k: "Replace" });
  };
  stage.onpointerdown = (e) => {
    if (!base || drag) return;
    stage.setPointerCapture(e.pointerId);
    let [a, b] = point(e),
      o = { a, b, k: mode, ...attrs() };
    if (mode === "Replace") {
      if (P().ops.some((x) => x.k === "Rotate"))
        return toast("Replace text before rotating the page.");
      let t = [
        ...P()
          .ops.filter((x) => x.k === "Replace")
          .reverse(),
        ...spans,
      ].find((x) => hit(x, a, b));
      if (!t)
        return toast("No text here. Try Cover and Text for a scanned page.");
      focusOp = t;
      el("words").value = t.text;
      el("points").value = Math.round((t.pt / factor) * 10) / 10;
      let bg = base
        .getContext("2d")
        .getImageData(Math.max(0, t.a - 2), Math.max(0, t.b), 1, 1).data;
      el("paper").value = t.paper || toHex([...bg.slice(0, 3)]);
      show();
      let x = stage.getContext("2d");
      x.strokeStyle = "#236afe";
      x.lineWidth = 2;
      x.strokeRect(t.a, t.b, t.w, t.h);
      el("words").focus();
      el("words").select();
      return;
    }
    if (mode === "Text") {
      if (!o.text) return el("words").focus();
      let x = stage.getContext("2d");
      x.font = o.pt + "px " + o.font;
      return commit({ ...o, w: x.measureText(o.text).width, h: o.pt });
    }
    if (mode === "Image" && !overlay) return el("stamp").click();
    if (mode === "Move") {
      let index = P().ops.findLastIndex((o) => o.k !== "Crop" && hit(o, a, b));
      if (index < 0) return toast("Select a text, shape or image annotation.");
      drag = { a, b, index, orig: P().ops[index] };
      return;
    }
    drag = {
      a,
      b,
      o: {
        ...o,
        image: mode === "Image" ? overlay : null,
        path: [[a, b]],
        w: 0,
        h: 0,
      },
    };
  };
  stage.onpointermove = (e) => {
    if (!drag) return;
    let [i, j] = point(e),
      { a, b, o, orig, index } = drag;
    if (orig) {
      let arr = P().ops.slice();
      arr[index] = { ...orig, a: orig.a + i - a, b: orig.b + j - b };
      drag.moved = arr[index];
      paint(stage, base, arr);
      return;
    }
    if (["Sign", "Pen"].includes(o.k)) {
      const prev = o.path.at(-1);
      o.path.push([i, j]);
      putOp(stage, { ...o, path: [prev, [i, j]] });
      return;
    } else
      Object.assign(o, {
        a: Math.min(i, a),
        b: Math.min(j, b),
        w: Math.abs(i - a),
        h: Math.abs(j - b),
      });
    show(o.k === "Crop" ? { ...o, k: "Box" } : o);
  };
  stage.onpointerup = (e) => {
    if (!drag) return;
    let { o, index, moved } = drag;
    drag = null;
    if (moved) {
      P().ops[index] = moved;
      P().redo = [];
      show();
      return;
    }
    if (o && (o.path.length > 1 || (o.w > 1 && o.h > 1))) commit(o);
    else show();
  };
  stage.onpointercancel = () => {
    drag = null;
    show();
  };
  el("save").onclick = async () => {
    if (!base) return;
    if (focusOp && el("words").value !== focusOp.text) el("applyEdit").click();
    let b = el("save"),
      label = b.innerHTML;
    root.inert = true;
    show();
    try {
      if (!isPDF) return download(await blob(stage), "edited.png");
      let dest = await PDFLib.PDFDocument.create();
      for (let [i, p] of pages.entries()) {
        b.textContent = "Page " + (i + 1) + " / " + pages.length;
        if (!p.ops.length && !blackout) {
          let [page] = await dest.copyPages(doc, [p.id - 1]);
          dest.addPage(page);
          continue;
        }
        let c = canvas(1, 1);
        const src = doc.getPage(p.id - 1);
        if (
          !blackout &&
          src.getRotation().angle === 0 &&
          p.ops.every((o) =>
            ["Sign", "Text", "Pen", "Highlight", "Box"].includes(o.k),
          )
        ) {
          let [page] = await dest.copyPages(doc, [p.id - 1]);
          const rect = page.getCropBox();
          const original = (await getPage(p))[0];
          c.width = original.width;
          c.height = original.height;
          p.ops.forEach((op) => putOp(c, op));
          page.drawImage(
            await dest.embedPng(await (await blob(c)).arrayBuffer()),
            rect,
          );
          dest.addPage(page);
          continue;
        }
        paint(c, (await getPage(p))[0], p.ops);
        let im = await dest.embedPng(await (await blob(c)).arrayBuffer()),
          width = c.width / factor,
          height = c.height / factor;
        dest
          .addPage([width, height])
          .drawImage(im, { x: 0, y: 0, width, height });
      }
      if (!disposed) download((await savePDF(dest)).blob, "edited.pdf");
    } catch (e) {
      toast(e.message);
    } finally {
      root.inert = false;
      b.innerHTML = label;
    }
  };
  await refresh();
}
async function writer(r, f, markdown) {
  r.innerHTML =
    '<div class="bar"><button data-act="choose">Open file</button>' +
    action("saveDoc", "Save text") +
    action("downloadDoc", markdown ? "Save Markdown" : "Save HTML") +
    action("printDoc", "Print / PDF", "Printer") +
    '</div><div class="bar" id="typeBar"></div>' +
    (markdown
      ? '<textarea id="sourceText" aria-label="Markdown"></textarea><b>Preview</b>'
      : "") +
    '<div class="writing" id="sheet" role="textbox" aria-label="Document" contenteditable="' +
    !markdown +
    '"></div><p id="counts"></p>';
  const q = (k) => r.querySelector("#" + k),
    s = q("sheet"),
    md = q("sourceText");
  function update() {
    if (md)
      s.innerHTML = DOMPurify.sanitize(marked.parse(md.value), {
        ALLOWED_TAGS:
          "h1 h2 h3 h4 h5 h6 p em strong blockquote pre code table tr td th thead tbody ul ol li br hr del".split(
            " ",
          ),
        ALLOWED_ATTR: [],
      });
    q("counts").textContent =
      words(s.innerText).length +
      " words · " +
      s.innerText.length +
      " characters";
  }
  if (md) {
    md.value = f
      ? await f.text()
      : "# Untitled\n\nStart writing in **Markdown**.";
    md.oninput = update;
  } else {
    s.innerText = f ? await f.text() : "";
    for (let [k, label, v] of [
      ["bold", "Bold"],
      ["italic", "Italic"],
      ["underline", "Underline"],
      ["formatBlock", "Title", "h1"],
      ["formatBlock", "Paragraph", "p"],
      ["insertUnorderedList", "Bullets"],
      ["insertOrderedList", "Numbering"],
      ["justifyLeft", "Left"],
      ["justifyCenter", "Centre"],
      ["removeFormat", "Clear styles"],
      ["undo", "Undo"],
      ["redo", "Redo"],
    ]) {
      let b = document.createElement("button");
      b.textContent = label;
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => {
        s.focus();
        document.execCommand(k, false, v);
        update();
      };
      q("typeBar").append(b);
    }
    s.oninput = update;
    s.onpaste = (e) => {
      e.preventDefault();
      document.execCommand(
        "insertText",
        false,
        e.clipboardData.getData("text/plain"),
      );
    };
    s.ondrop = (e) => e.preventDefault();
    s.focus();
  }
  update();
  q("saveDoc").onclick = () => sendFile("notes.txt", s.innerText);
  q("printDoc").onclick = () => print();
  q("downloadDoc").onclick = () =>
    md
      ? sendFile("notes.md", md.value)
      : sendFile(
          "document.html",
          '<!doctype html><meta charset="UTF-8">' +
            DOMPurify.sanitize(s.innerHTML, { USE_PROFILES: { html: true } }),
          "text/html",
        );
}
async function sheetEditor(r, f) {
  r.innerHTML =
    '<div class="bar"><button data-act="choose">Open CSV</button>' +
    action("newrow", "Add row") +
    action("newcol", "Add column") +
    action("sortRows", "Sort A–Z") +
    action("rmrow", "Delete row") +
    action("rmcol", "Delete column") +
    action("backGrid", "Undo") +
    '</div><div class="bar"><input class="line" id="findcell" type="search" placeholder="Filter rows"><select id="column" aria-label="Active column"></select>' +
    action("csvsave", "Export CSV") +
    action("jsonsave", "Export JSON") +
    '</div><p id="stats"></p><div class="board"><table></table></div>';
  let q = (k) => r.querySelector("#" + k),
    a = f
      ? csv(await f.text())
      : [
          ["Item", "Quantity", "Price"],
          ["Notebook", "3", "50"],
          ["Pen", "8", "12"],
          ["Folder", "4", "30"],
        ],
    row = 1,
    idx = 0,
    history = [];
  check(
    a.length > 0 &&
      a.length < 5001 &&
      a.length * Math.max(...a.map((x) => x.length)) < 35000,
    "Open a CSV with up to 5,000 rows and fewer than 35,000 cells.",
  );
  let n = Math.max(...a.map((x) => x.length));
  for (let x of a) while (x.length < n) x.push("");
  function save() {
    history.push(json(a));
    if (history.length > 15) history.shift();
  }
  let visible = (x) =>
    x.join(" ").toLowerCase().includes(q("findcell").value.toLowerCase());
  function paint() {
    let t = r.querySelector("table");
    t.innerHTML = "";
    idx = Math.min(a[0].length - 1, idx);
    row = Math.min(row, a.length - 1);
    q("column").innerHTML = a[0]
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '">' +
          esc(s || "Column " + (i + 1)) +
          "</option>",
      )
      .join("");
    q("column").value = idx;
    let total = 0;
    a.forEach((x, i) => {
      if (i && !visible(x)) return;
      total++;
      let tr = t.insertRow();
      let h = tr.insertCell();
      h.textContent = i || "#";
      h.style.minWidth = "36px";
      x.forEach((s, j) => {
        let c = tr.insertCell();
        c.contentEditable = "plaintext-only";
        c.textContent = s;
        c.onfocus = () => {
          row = i;
          idx = j;
          q("column").value = j;
        };
        c.onblur = () => {
          if (c.innerText !== x[j]) {
            save();
            x[j] = c.innerText;
            if (!i) q("column").options[j].textContent = x[j];
          }
        };
      });
    });
    q("stats").textContent =
      total -
      1 +
      " of " +
      (a.length - 1) +
      " rows · " +
      a[0].length +
      " columns. Click a cell to edit. Exports include every row.";
  }
  q("column").onchange = (e) => (idx = +e.target.value);
  q("findcell").oninput = paint;
  for (let [id, fn] of Object.entries({
    newrow: () => a.push(a[0].map(() => "")),
    newcol: () =>
      a.forEach((x, i) => x.push(i ? "" : "Column " + (x.length + 1))),
    sortRows: () =>
      (a = [
        a[0],
        ...a
          .slice(1)
          .sort((x, y) =>
            x[idx].localeCompare(y[idx], undefined, { numeric: true }),
          ),
      ]),
    rmrow: () => row && a.splice(row, 1),
    rmcol: () => a[0].length > 1 && a.forEach((x) => x.splice(idx, 1)),
  }))
    q(id).onclick = () => {
      save();
      fn();
      paint();
    };
  q("backGrid").onclick = () => {
    if (history.length) a = JSON.parse(history.pop());
    paint();
  };
  q("csvsave").onclick = () => sendFile("table.csv", out(a), "text/csv");
  q("jsonsave").onclick = () => {
    if (unique(a[0]).length !== a[0].length)
      return toast("Make column names unique first.");
    sendFile(
      "table.json",
      json(
        a
          .slice(1)
          .map((x) => Object.fromEntries(a[0].map((k, j) => [k, x[j]]))),
      ),
      "application/json",
    );
  };
  paint();
}
for (let [n, m, d] of [
  ["Sign PDF", "Sign", "Draw a signature with your mouse or finger"],
  ["PDF Annotator", "Highlight", "Highlight, draw and label a page"],
  ["PDF Page Organizer", "Move", "Duplicate, move, rotate or delete pages"],
  ["PDF Viewer", "Move", "Read pages, zoom and navigate a document"],
])
  studio(n, "PDF", "FilePenLine", d, "", "application/pdf", artboard, m);
studio(
  "Markdown Editor",
  "Text",
  "NotebookPen",
  "Write Markdown with a live preview and print to PDF.",
  "",
  ".md,.txt",
  writer,
  true,
);
studio(
  "CSV Studio",
  "Data",
  "Table2",
  "Edit a table, sort and filter rows, then export CSV or JSON.",
  "Edit, sort and filter",
  ".csv,.tsv,text/csv",
  sheetEditor,
);
studio(
  "Text Editor",
  "Text",
  "TextCursorInput",
  "Format text and export a document. Save before leaving this page.",
  "Write and format",
  ".txt,text/plain",
  writer,
  false,
);
studio(
  "Photo Editor",
  "Images",
  "Image",
  "Crop, adjust, draw and add text to your photo.",
  "Crop, adjust and draw",
  formats,
  artboard,
  "Crop",
);
studio(
  "PDF Editor",
  "PDF",
  "FilePenLine",
  "Click printed text to replace it, or add a note, highlight or signature. Replacing text flattens the edited page.",
  "Edit text, sign and mark up",
  "application/pdf",
  artboard,
  "Replace",
);
function recorder(root, f, kind) {
  const photo = kind === "Webcam Photo",
    audio = kind === "Voice Recorder";
  root.innerHTML =
    '<div class="bar">' +
    action("startRec", photo ? "Enable camera" : "Start recording") +
    action("stopRec", photo ? "Take photo" : "Stop and save") +
    '<span id="recStatus"></span></div><video muted autoplay playsinline></video><div id="recOut"></div>';
  const q = (k) => root.querySelector(k),
    start = q("#startRec"),
    stop = q("#stopRec"),
    status = q("#recStatus"),
    v = q("video"),
    out = q("#recOut");
  let stream, rec, timer;
  stop.disabled = true;
  function release() {
    clearInterval(timer);
    stream?.getTracks().forEach((x) => x.stop());
    v.srcObject = null;
    start.disabled = false;
    stop.disabled = true;
    status.textContent = "";
  }
  cleanupEditor = () => {
    if (rec?.state === "recording") rec.stop();
    release();
  };
  function ready(b, name) {
    if (!root.isConnected) return;
    let a = document.createElement("a");
    a.href = url(b);
    a.download = name;
    a.className = "btn";
    a.textContent = "Save " + name;
    out.replaceChildren(a);
  }
  start.onclick = async () => {
    try {
      start.disabled = true;
      stream =
        kind === "Screen Recorder"
          ? await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: true,
            })
          : await navigator.mediaDevices.getUserMedia({
              video: !audio,
              audio: !photo,
            });
      if (!root.isConnected) {
        release();
        return;
      }
      v.srcObject = stream;
      await v.play();
      stop.disabled = false;
      if (!photo) {
        let type = recType(audio ? "audio" : "video"),
          a = [];
        rec = new MediaRecorder(stream, { mimeType: type });
        rec.ondataavailable = (e) => a.push(e.data);
        rec.onstop = () => {
          ready(new Blob(a, { type }), "recording." + type.split("/")[1]);
          release();
        };
        stream.getTracks()[0].onended = () => {
          if (rec.state === "recording") rec.stop();
        };
        rec.start(1000);
        let elapsed = 0;
        status.textContent = "Recording";
        timer = setInterval(() => {
          status.textContent = "Recording • " + ++elapsed + " s";
          if (elapsed >= 600) stop.click();
        }, 1000);
      }
    } catch (e) {
      release();
      status.textContent = e.message;
    }
  };
  stop.onclick = async () => {
    stop.disabled = true;
    if (photo) {
      try {
        ready(await blob(draw(v, v.videoWidth, v.videoHeight)), "photo.png");
      } finally {
        release();
      }
    } else if (rec.state === "recording") rec.stop();
  };
}
for (let n of [
  "Voice Recorder",
  "Webcam Photo",
  "Screen Recorder",
  "Webcam Recorder",
])
  studio(
    n,
    "Media",
    "Video",
    "Allow access when prompted. Record locally for up to ten minutes.",
    "",
    "",
    recorder,
    n,
  );
function keyboardLab(r) {
  r.innerHTML =
    '<button class="chip" id="keyField">Focus here and press a key</button><pre></pre><p>Only events on this button are displayed.</p>';
  let a = r.querySelector("button");
  a.onkeydown = (e) => {
    if (e.key !== "Tab") e.preventDefault();
    r.querySelector("pre").textContent = json({
      key: e.key,
      code: e.code,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
      meta: e.metaKey,
    });
  };
}
studio(
  "Keyboard Inspector",
  "Developer",
  "Keyboard",
  "Check keys, codes and modifiers.",
  "",
  "",
  keyboardLab,
);
function jsonStudio(r, f) {
  r.innerHTML =
    '<div class="bar"><button data-act="choose">Open JSON</button>' +
    action("pretty", "Format") +
    action("compact", "Minify") +
    action("sortKeys", "Sort keys") +
    action("tree", "Tree") +
    action("downloadJSON", "Save JSON") +
    '</div><textarea spellcheck="false" aria-label="JSON"></textarea><div id="treeResult"></div>';
  let area = r.querySelector("textarea"),
    res = r.querySelector("#treeResult");
  area.value = '{"title":"NimKit","settings":{"local":true}}';
  if (f) f.text().then((s) => (area.value = s));
  for (let [id, task] of Object.entries({
    pretty: "json-formatter",
    compact: "json-minifier",
    sortKeys: "json-key-sorter",
    tree: "json-tree",
    downloadJSON: "json-formatter",
  }))
    r.querySelector("#" + id).onclick = () => {
      try {
        let result = own(task).run(area.value);
        res.textContent = "Valid JSON";
        if (id === "downloadJSON")
          sendFile("document.json", area.value, "application/json");
        else if (id === "tree") res.replaceChildren(result.preview);
        else area.value = result;
      } catch (e) {
        res.textContent = e.message;
      }
    };
}
studio(
  "JSON Studio",
  "Data",
  "Braces",
  "Format, validate and browse records in one place.",
  "",
  ".json,application/json",
  jsonStudio,
);
function markupStudio(r) {
  r.innerHTML =
    '<div class="bar">' +
    action("renderMarkup", "Preview") +
    action("saveMarkup", "Save HTML") +
    '</div><textarea aria-label="HTML and CSS"></textarea><iframe sandbox="" title="Sandboxed HTML preview" style="background:white;width:100%;min-height:300px;border:1px solid #999"></iframe>';
  let t = r.querySelector("textarea"),
    frame = r.querySelector("iframe");
  t.value =
    "<style>body { padding: 30px; background: #ffe2a4; font-family: sans-serif; }</style>\n<h1>Hello, NimKit</h1>";
  r.querySelector("#renderMarkup").onclick = () =>
    (frame.srcdoc =
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'\">" +
      DOMPurify.sanitize(t.value, {
        WHOLE_DOCUMENT: true,
        FORBID_TAGS: [
          "script",
          "iframe",
          "form",
          "link",
          "meta",
          "base",
          "a",
          "object",
          "embed",
          "svg",
          "math",
        ],
      }));
  r.querySelector("#saveMarkup").onclick = () =>
    sendFile("preview.html", frame.srcdoc, "text/html");
  r.querySelector("#renderMarkup").click();
}
studio(
  "HTML and CSS Playground",
  "Developer",
  "CodeXml",
  "Preview local markup and styling with scripts disabled.",
  "",
  "",
  markupStudio,
);
async function present(r, f) {
  if (!f) {
    r.innerHTML = drop(true);
    return;
  }
  let reader = await (
    await paperLib()
  ).getDocument({ data: await f.arrayBuffer(), isEvalSupported: false })
    .promise;
  if (!r.isConnected) {
    reader.destroy();
    return;
  }
  let page = 1,
    seq = 0;
  r.innerHTML =
    '<div class="bar">' +
    action("prPrev", "Previous") +
    "<span></span>" +
    action("prNext", "Next") +
    action("prFull", "Full screen") +
    '<button data-act="choose">Open another</button></div><div class="slides"></div>';
  const change = async (k) => {
    let id = ++seq;
    page = Math.max(1, Math.min(reader.numPages, page + k));
    r.querySelector("span").textContent = page + " / " + reader.numPages;
    try {
      let p = await reader.getPage(page),
        viewport = p.getViewport({ scale: 1.6 }),
        c = canvas(viewport.width, viewport.height);
      await p.render({ viewport, canvasContext: c.getContext("2d") }).promise;
      if (id === seq) r.querySelector(".slides").replaceChildren(c);
    } catch (e) {
      toast(e.message);
    }
  };
  r.querySelector("#prPrev").onclick = () => change(-1);
  r.querySelector("#prNext").onclick = () => change(1);
  r.querySelector("#prFull").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await r.requestFullscreen();
    } catch {
      toast("Full screen is unavailable here.");
    }
  };
  const arrows = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      change(e.key === "ArrowLeft" ? -1 : 1);
  };
  document.addEventListener("keydown", arrows);
  cleanupEditor = () => {
    document.removeEventListener("keydown", arrows);
    reader.destroy();
  };
  await change(0);
}
studio(
  "PDF Presentation",
  "PDF",
  "Presentation",
  "Use the arrow keys to move between pages.",
  "",
  "application/pdf",
  present,
);
function httpPreview(root) {
  root.innerHTML =
    '<p>Press Send to contact the HTTPS URL you enter. Its server receives a request from your browser. Use a public, CORS-enabled endpoint without credentials.</p><div class="bar"><input class="line" placeholder="https://example.com/" type="url" aria-label="Public endpoint">' +
    action("goGet", "Send GET") +
    '</div><textarea readonly aria-label="Response"></textarea>';
  let b = root.querySelector("button"),
    d = root.querySelector("textarea");
  b.onclick = async () => {
    b.disabled = true;
    try {
      let u = new URL(root.querySelector("input").value);
      check(
        u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          u.origin !== location.origin,
        "Enter an external HTTPS URL without credentials.",
      );
      let r = await fetch(u, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        mode: "cors",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      d.value =
        r.status +
        " " +
        r.statusText +
        "\n" +
        [...r.headers.entries()].map((x) => x.join(": ")).join("\n") +
        "\n\n";
      let reader = r.body?.getReader(),
        n = 0,
        dec = new TextDecoder();
      while (reader) {
        let { value, done } = await reader.read();
        if (done) break;
        n += value.length;
        if (n > 1000000) {
          await reader.cancel();
          d.value += "\n[response truncated]";
          break;
        }
        d.value += dec.decode(value, { stream: true });
      }
    } catch (e) {
      d.value = e.message + " • Check the URL, CORS and network access.";
    } finally {
      b.disabled = false;
    }
  };
}
studio(
  "HTTP Client",
  "Developer",
  "Globe",
  "Inspect a public GET response. This tool makes a network request only when you press Send.",
  "",
  "",
  httpPreview,
);
studio(
  "PDF Blackout",
  "PDF",
  "SquareDashed",
  "Cover sensitive regions with black rectangles. Export rasterizes all pages. Verify every page before sharing.",
  "",
  "application/pdf",
  artboard,
  "Cover",
);
studio(
  "PDF Form Filler",
  "PDF",
  "FileText",
  "Fill interactive PDF fields, check boxes and choose options. For scanned forms use PDF Editor.",
  "Fill and save",
  "application/pdf",
  async (root, f) => {
    if (!f) {
      root.innerHTML = drop(true);
      return;
    }
    await loadLib("pdf");
    const doc = await PDFLib.PDFDocument.load(await f.arrayBuffer()),
      form = doc.getForm(),
      changes = [];
    root.innerHTML =
      '<div class="bar"><b>Fill in your details</b>' +
      action("saveFilled", "Download filled PDF", "Download") +
      '</div><div class="formlist"></div>';
    const list = root.querySelector(".formlist");
    for (const field of form.getFields()) {
      if (field.isReadOnly()) continue;
      const label = document.createElement("label");
      label.textContent = field.getName();
      let el, apply;
      if (field instanceof PDFLib.PDFTextField) {
        el = document.createElement(field.isMultiline() ? "textarea" : "input");
        el.value = field.getText() || "";
        if (field.getMaxLength()) el.maxLength = field.getMaxLength();
        apply = () => field.setText(el.value);
      } else if (field instanceof PDFLib.PDFCheckBox) {
        el = document.createElement("input");
        el.type = "checkbox";
        el.checked = field.isChecked();
        apply = () => (el.checked ? field.check() : field.uncheck());
      } else if (
        field instanceof PDFLib.PDFDropdown ||
        field instanceof PDFLib.PDFRadioGroup ||
        field instanceof PDFLib.PDFOptionList
      ) {
        el = document.createElement("select");
        const selected = [field.getSelected()].flat();
        el.multiple = !!field.isMultiselect?.();
        for (let option of field.getOptions())
          el.add(new Option(option, option, false, selected.includes(option)));
        if (!selected.some((x) => x != null)) el.selectedIndex = -1;
        apply = () => {
          if (el.selectedIndex < 0) field.clear();
          else
            field.select(
              el.multiple
                ? [...el.selectedOptions].map((x) => x.value)
                : el.value,
            );
        };
      } else continue;
      let dirty = false;
      el.oninput = () => (dirty = true);
      changes.push(() => {
        if (dirty) apply();
      });
      label.append(el);
      list.append(label);
    }
    if (!changes.length) {
      root.innerHTML =
        '<p>No editable fields found. Add text directly in the PDF Editor.</p><a class="chip" href="#pdf-editor">Open in PDF Editor</a>';
      root.querySelector("a").onclick = () => (pending = [f]);
      return;
    }
    root.querySelector("#saveFilled").onclick = async () => {
      root.inert = true;
      try {
        changes.forEach((fn) => fn());
        download((await savePDF(doc)).blob, "filled.pdf");
      } catch (e) {
        toast(e.message);
      } finally {
        root.inert = false;
      }
    };
  },
);
