Object.assign(cats, { Social: "Share2", Security: "ShieldCheck" });
const many = () => (tools.at(-1).many = true);
const own = (id) => tools.find((t) => t.id === id);
const asFile = (name, bytes, type = "application/octet-stream") => ({
  name,
  blob: new Blob([bytes], { type }),
});
const opt = (s, v = "") => [s, v, "optional"];
const wrapLib =
  (k, f) =>
  async (...args) => {
    await loadLib(k);
    return f(...args);
  };
const pdfType = "application/pdf";
pdf(
  "Duplicate PDF Pages",
  "Insert copies after chosen pages",
  [["Page numbers", "1"]],
  async (d, p, [s]) => {
    for (let n of unique(ranges(s, p.length)).sort((a, b) => b - a)) {
      let [c] = await d.copyPages(d, [n]);
      d.insertPage(n + 1, c);
    }
  },
);
pdf(
  "Odd or Even Pages",
  "Keep alternating pages only",
  [S("Keep", ["Odd", "Even"])],
  (d, p, [s]) =>
    copyPages(
      d,
      d.getPageIndices().filter((i) => i % 2 === (s === "Odd" ? 0 : 1)),
    ),
);
pdf(
  "Crop PDF",
  "Set visible margins in points. Cropping does not delete content.",
  ["Left", "Bottom", "Right", "Top"].map((k) => N(k, 18)),
  (d, p, [l, b, r, t]) =>
    p.forEach((x) => {
      let w = x.getWidth() - l - r,
        h = x.getHeight() - t - b;
      check(w > 0 && h > 0);
      x.setCropBox(l, b, w, h);
    }),
);
pdf(
  "Resize PDF Pages",
  "Fit content to a common page size",
  [S("Paper", ["A4", "Letter", "A5", "Legal"])],
  async (d, p, [v]) => {
    let o = await PDFLib.PDFDocument.create();
    for (let x of p) {
      let [w, h] = PDFLib.PageSizes[v],
        s = Math.min(w / x.getWidth(), h / x.getHeight()),
        im = await o.embedPage(x);
      o.addPage([w, h]).drawPage(im, {
        x: (w - im.width * s) / 2,
        y: (h - im.height * s) / 2,
        xScale: s,
        yScale: s,
      });
    }
    return o;
  },
);
for (let [name, fields, fn] of [
  [
    "PDF Header and Footer",
    [opt("Header", "Document"), opt("Footer", "Confidential")],
    (a, i) => a,
  ],
  ["Date Stamp PDF", [date("Date", today)], (a) => ["", a[0]]],
  [
    "Bates Numbering",
    [opt("Prefix", "DOC-"), N("Start", 1), N("Digits", 6, 1, 12)],
    ([s, n, k], i) => ["", s + String(n + i).padStart(k, "0")],
  ],
])
  pdf(name, "Label every page with " + name.toLowerCase(), fields, (d, p, a) =>
    p.forEach((x, i) =>
      fn(a, i).forEach((s, j) => {
        if (s)
          x.drawText(s, { x: 24, y: j ? 20 : x.getHeight() - 28, size: 11 });
      }),
    ),
  );
pdf(
  "PDF Size Analyzer",
  "Estimate each page’s storage as a separate file",
  [],
  async (d) => {
    let a = [];
    for (let i of d.getPageIndices())
      a.push(
        "Page " +
          (i + 1) +
          "    " +
          size((await (await copyPages(d, [i])).save()).length),
      );
    return a.join("\n");
  },
);
pdf(
  "PDF Page Dimensions",
  "Count pages, size, rotation and orientation",
  [],
  (d, p) =>
    p.length +
    " pages\n" +
    p
      .map(
        (x, i) =>
          i +
          1 +
          ". " +
          fmt(x.getWidth()) +
          " × " +
          fmt(x.getHeight()) +
          " pt • " +
          (x.getWidth() > x.getHeight() ? "Landscape" : "Portrait") +
          " • " +
          x.getRotation().angle +
          "°",
      )
      .join("\n"),
);
pdf("PDF Object Inspector", "Count objects and inspect the catalog", [], (d) =>
  json({
    objects: d.context.enumerateIndirectObjects().length,
    catalog: d.catalog.keys().map(String),
    fields: d
      .getForm()
      .getFields()
      .map((x) => x.getName()),
    pages: d.getPageCount(),
  }),
);
pdf(
  "PDF Font Inspector",
  "List declared base fonts",
  [],
  (d) =>
    unique(
      d.context
        .enumerateIndirectObjects()
        .map(([, x]) => x.get?.(PDFLib.PDFName.of("BaseFont"))?.toString())
        .filter(Boolean),
    ).join("\n") || "No named fonts found.",
);
pdf(
  "PDF Colour Spaces",
  "List declared colour spaces on PDF objects",
  [],
  (d) =>
    unique(
      d.context
        .enumerateIndirectObjects()
        .map(([, x]) =>
          (x.dict || x).get?.(PDFLib.PDFName.of("ColorSpace"))?.toString(),
        )
        .filter(Boolean),
    ).join("\n") || "No explicit colour spaces found.",
);
pdf(
  "Remove PDF Metadata",
  "Remove standard document info and XMP from the catalog",
  [],
  (d) => {
    delete d.context.trailerInfo.Info;
    d.catalog.delete(PDFLib.PDFName.of("Metadata"));
  },
);
file(
  "PDF",
  "PDF Version",
  "Check the PDF header version",
  [],
  async ([f]) =>
    ((await f.slice(0, 1024).text()).match(/%PDF-[0-9.]+/) || [
      "No version header",
    ])[0],
  pdfType,
);
pdf(
  "Interleave Scans",
  "Combine front and back PDFs in alternating order",
  [S("Back order", ["Same", "Reverse"])],
  async (d, p, [m], ds) => {
    check(ds.length === 2, "Choose two PDFs.");
    let o = await PDFLib.PDFDocument.create(),
      a = await o.copyPages(d, d.getPageIndices()),
      b = await o.copyPages(ds[1], ds[1].getPageIndices());
    if (m === "Reverse") b.reverse();
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i]) o.addPage(a[i]);
      if (b[i]) o.addPage(b[i]);
    }
    return o;
  },
);
many();
for (let book of [true, false])
  pdf(
    book ? "PDF Booklet" : "Pages Per Sheet",
    book
      ? "Impose pages for double-sided booklet printing"
      : "Arrange two or four pages on A4 sheets",
    book ? [] : [S("Pages per sheet", ["2", "4"])],
    async (d, p, [v]) => {
      let o = await PDFLib.PDFDocument.create(),
        ids = d.getPageIndices(),
        n = Number(v || 2);
      if (book) {
        while (ids.length % 4) ids.push(null);
        let a = [];
        while (ids.length)
          a.push(ids.pop(), ids.shift(), ids.shift(), ids.pop());
        ids = a;
      }
      let w = n === 2 ? 842 : 595,
        h = n === 2 ? 595 : 842,
        bw = w / 2,
        bh = (h * 2) / n,
        page;
      for (let [i, k] of ids.entries()) {
        if (i % n === 0) page = o.addPage([w, h]);
        if (k == null || !p[k].node.Contents()) continue;
        let im = await o.embedPage(p[k]),
          s = Math.min(bw / im.width, bh / im.height);
        page.drawPage(im, {
          x: (i % 2) * bw + (bw - im.width * s) / 2,
          y: h - (1 + Math.floor((i % n) / 2)) * bh + (bh - im.height * s) / 2,
          xScale: s,
          yScale: s,
        });
      }
      return o;
    },
  );
const readPDF = async (f, fn) => {
  let d = await (
    await paperLib()
  ).getDocument({ data: await f.arrayBuffer(), isEvalSupported: false })
    .promise;
  try {
    return await fn(d);
  } finally {
    await d.destroy();
  }
};
const readPages = async (d) => {
  let a = [];
  for (let i = 1; i <= d.numPages; i++)
    a.push(
      (await (await d.getPage(i)).getTextContent()).items
        .map((x) => x.str)
        .join(" "),
    );
  return a;
};
file(
  "PDF",
  "Compare PDFs",
  "Find changes in selectable text across two documents",
  [],
  async (fs) => {
    check(fs.length === 2, "Choose two PDFs.");
    return own("text-compare").run(
      ...(await Promise.all(
        fs.map((f) => readPDF(f, async (d) => (await readPages(d)).join("\n"))),
      )),
    );
  },
  pdfType,
);
many();
for (let [n, d, fn] of [
  [
    "PDF Word Count",
    "Count selectable words and characters",
    async (d) => count((await readPages(d)).join("\n")),
  ],
  [
    "PDF to HTML",
    "Export selectable text in HTML sections",
    async (d) =>
      asFile(
        "pages.html",
        '<!doctype html><meta charset="utf-8">' +
          (await readPages(d))
            .map((s) => "<section><p>" + esc(s) + "</p></section>")
            .join(""),
        "text/html",
      ),
  ],
  [
    "PDF Attachments",
    "Save embedded file attachments to a ZIP",
    async (d) => {
      let a = Object.values((await d.getAttachments()) || {});
      check(a.length, "No attachments found.");
      return zipOut(
        a.map((x, i) => [
          i + "-" + x.filename.replace(/[\\/]/g, "_"),
          x.content,
        ]),
      );
    },
  ],
])
  file("PDF", n, d, [], ([f]) => readPDF(f, fn), pdfType);
file(
  "PDF",
  "PDF Screenshot",
  "Render a page as PNG, JPG or WebP",
  [
    integer("Page", 1),
    S("Format", ["png", "jpeg", "webp"]),
    N("Scale", 2, 0.1, 5),
  ],
  ([f], n, t, scale) =>
    readPDF(f, async (d) => {
      let p = await d.getPage(n),
        viewport = p.getViewport({ scale }),
        c = canvas(viewport.width, viewport.height);
      await p.render({ canvasContext: c.getContext("2d"), viewport }).promise;
      return picture(c, "page." + t, "image/" + t);
    }),
  pdfType,
);
const pw = (l) => [l, "", "password"];
for (let [n, d, fields, mode] of [
  [
    "Protect PDF",
    "Require a password to open the exported PDF",
    [pw("New password")],
    0,
  ],
  [
    "Change PDF Password",
    "Enter the current owner password and a new password",
    [pw("Current owner password"), pw("New password")],
    1,
  ],
  [
    "PDF Permissions",
    "Set owner and reader passwords with viewer restrictions",
    [
      pw("Owner password"),
      pw("Reader password"),
      S("Allow printing", ["No", "Yes"]),
    ],
    2,
  ],
])
  file(
    "PDF",
    n,
    d,
    fields,
    wrapLib("pdfkit", async ([f], a, b, v) => {
      let doc = await coreLib.PDF.load(
        new Uint8Array(await f.arrayBuffer()),
        mode === 1 ? { credentials: a } : {},
      );
      let p = mode ? b : a;
      check(p.length >= 8, "Use at least eight characters.");
      if (mode === 2) check(a !== b, "Use distinct passwords.");
      doc.setProtection({
        userPassword: p,
        ownerPassword: mode === 2 ? a : p,
        algorithm: "AES-256",
        permissions:
          mode === 2
            ? { print: v === "Yes", copy: false, modify: false }
            : undefined,
      });
      return asFile("protected.pdf", await doc.save(), pdfType);
    }),
    pdfType,
  );
function printView(html) {
  let d = document.createElement("section");
  d.className = "writing";
  d.innerHTML = html;
  let b = document.createElement("button");
  b.type = "button";
  b.className = "btn";
  b.textContent = "Print / Save PDF";
  b.onclick = () => print();
  d.prepend(b);
  return { preview: d };
}
function cleanMarkup(s) {
  return DOMPurify.sanitize(s, {
    ALLOWED_TAGS:
      "h1 h2 h3 h4 h5 h6 p em strong blockquote pre code table tr td th thead tbody ul ol li br hr del b i u div".split(
        " ",
      ),
    ALLOWED_ATTR: [],
  });
}
for (let k of ["Text", "Markdown", "HTML"])
  add(
    "PDF",
    k + " to PDF",
    "Preview and print a formatted document",
    [T(k)],
    (s) =>
      printView(
        k === "Text"
          ? '<div style="white-space:pre-wrap">' + esc(s) + "</div>"
          : cleanMarkup(k === "HTML" ? s : marked.parse(s)),
      ),
  );
file(
  "PDF",
  "Word to PDF",
  "Print DOCX text and basic formatting, without embedded images",
  [],
  wrapLib("word", async ([f]) =>
    printView(
      cleanMarkup(
        (
          await mammoth.convertToHtml(
            { arrayBuffer: await f.arrayBuffer() },
            { convertImage: mammoth.images.imgElement(() => ({ src: "" })) },
          )
        ).value,
      ),
    ),
  ),
  ".docx",
);
file(
  "PDF",
  "Excel to PDF",
  "Print tables from workbook sheets",
  [],
  wrapLib("sheet", async ([f]) => {
    let w = XLSX.read(await f.arrayBuffer());
    return printView(
      w.SheetNames.map(
        (n) =>
          "<h2>" +
          esc(n) +
          "</h2>" +
          cleanMarkup(XLSX.utils.sheet_to_html(w.Sheets[n])),
      ).join(""),
    );
  }),
  ".xlsx,.xls",
);
file(
  "PDF",
  "Slides to PDF",
  "Print a text outline from PowerPoint slides",
  [],
  wrapLib("zip", async ([f]) => {
    let z = await JSZip.loadAsync(await f.arrayBuffer()),
      names = Object.keys(z.files)
        .filter((x) => /^ppt\/slides\/slide\d+.xml$/.test(x))
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    check(names.length);
    let a = [];
    for (let n of names) {
      let xml = new DOMParser().parseFromString(
        await z.file(n).async("string"),
        "application/xml",
      );
      a.push(
        '<section style="break-after:page">' +
          [...xml.getElementsByTagName("a:t")]
            .map((x) => "<p>" + esc(x.textContent) + "</p>")
            .join("") +
          "</section>",
      );
    }
    return printView(a.join(""));
  }),
  ".pptx",
);
const pixels = (b, fn) => {
  let c = draw(b),
    x = c.getContext("2d"),
    a = x.getImageData(0, 0, c.width, c.height),
    p = a.data;
  fn(p, b.width, b.height);
  x.putImageData(a, 0, 0);
  return c;
};
const effects = [
  [
    "Duotone",
    "Map shadows to blue and highlights to warm gold",
    (r, g, b, l) => [20 + 235 * l, 28 + 180 * l, 99 - 22 * l],
  ],
  [
    "Posterize",
    "Limit each channel to five levels",
    (r, g, b) => [r, g, b].map((x) => Math.round(x / 64) * 64),
  ],
  [
    "Threshold",
    "Convert pixels to pure black or white",
    (r, g, b, l) => Array(3).fill(l > 0.5 ? 255 : 0),
  ],
  [
    "Halftone",
    "Print a dot screen in black and white",
    (r, g, b, l, x, y) =>
      Array(3).fill(
        Math.hypot((x % 8) - 4, (y % 8) - 4) < 5 * (1 - l) ? 0 : 255,
      ),
  ],
  [
    "Vignette",
    "Darken the edges of a photograph",
    (r, g, b, l, x, y, w, h) =>
      [r, g, b].map(
        (v) => v * (1 - 0.55 * ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2) * 2),
      ),
  ],
  [
    "Film Grain",
    "Add subtle monochrome grain",
    (r, g, b) => {
      let n = 45 * (Math.random() - 0.5);
      return [r + n, g + n, b + n];
    },
  ],
  [
    "Solarize",
    "Invert brighter colour values",
    (r, g, b) => [r, g, b].map((x) => (x > 127 ? 255 - x : x)),
  ],
  [
    "Remove White Background",
    "Turn near-white pixels transparent",
    (r, g, b, l, x, y, w, h, a) => [
      r,
      g,
      b,
      Math.min(a, (255 - Math.min(r, g, b)) * 8),
    ],
  ],
  [
    "Green Screen",
    "Key out strongly green pixels",
    (r, g, b, l, x, y, w, h, a) => [
      r,
      g,
      b,
      g > 1.35 * Math.max(r, b) && g > 65 ? 0 : a,
    ],
  ],
  [
    "Signature Extractor",
    "Isolate dark ink on a light sheet",
    (r, g, b, l) => [20, 20, 32, (0.88 - l) * 500],
  ],
  [
    "Gamma Correction",
    "Adjust midtones while keeping black and white",
    (r, g, b, l, x, y, w, h, a, v) =>
      [r, g, b].map((x) => 255 * (x / 255) ** (1 / v)),
  ],
  [
    "Colourize",
    "Tint luminance with your chosen colour",
    (r, g, b, l, x, y, w, h, a, v) => v.map((x) => x * l),
  ],
  [
    "Image Colour Vision",
    "Approximate red-green colour blindness",
    (r, g, b) => [
      0.567 * r + 0.433 * g,
      0.558 * r + 0.442 * g,
      0.242 * g + 0.758 * b,
    ],
  ],
];
for (let [n, d, fn] of effects)
  img(
    n,
    d,
    n === "Gamma Correction"
      ? [N("Gamma", 1.5, 0.1, 5)]
      : n === "Colourize"
        ? [C]
        : [],
    (b, v) => {
      if (typeof v === "string") v = rgb(v);
      return pixels(b, (p, w, h) => {
        for (let i = 0; i < p.length; i += 4) {
          let r = p[i],
            g = p[i + 1],
            b = p[i + 2];
          p.set(
            fn(
              r,
              g,
              b,
              (0.299 * r + 0.587 * g + 0.114 * b) / 255,
              (i / 4) % w,
              Math.floor(i / 4 / w),
              w,
              h,
              p[i + 3],
              v,
            ),
            i,
          );
        }
      });
    },
    "Blend",
  );
for (let [name, k, bias] of [
  ["Sharpen", [0, -1, 0, -1, 5, -1, 0, -1, 0], 0],
  ["Emboss", [-2, -1, 0, -1, 1, 1, 0, 1, 2], 128],
  ["Edge Detection", [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0],
  ["Pencil Sketch", [0, 1, 0, 1, -4, 1, 0, 1, 0], 255],
])
  img(name, "Apply a " + name.toLowerCase() + " filter", [], (b) =>
    pixels(b, (p, w, h) => {
      let src = p.slice();
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++)
          for (let ch = 0; ch < 3; ch++) {
            let z = 0,
              i = (y * w + x) * 4 + ch;
            for (let j = 0; j < 9; j++)
              z +=
                k[j] * src[i + ((Math.floor(j / 3) - 1) * w + (j % 3) - 1) * 4];
            p[i] = bias === 255 ? 255 - Math.abs(z) * 3 : z + bias;
          }
    }),
  );
for (let [name, key, min, max, v, u] of [
  ["Blur Image", "blur", 0, 80, 5, "px"],
  ["Hue Shift", "hue-rotate", 0, 360, 125, "deg"],
])
  img(
    name,
    "Adjust " + name.toLowerCase() + " intensity",
    [N("Amount", v, min, max)],
    (b, k) =>
      draw(b, b.width, b.height, (x) => {
        check("filter" in x);
        x.filter = key + "(" + k + u + ")";
        x.drawImage(b, 0, 0);
      }),
  );
img(
  "Image to ASCII",
  "Render luminance as text characters",
  [N("Columns", 70, 10, 250)],
  (b, w) => {
    w = Math.floor(w);
    let c = draw(b, w, Math.max(1, ((w * b.height) / b.width) * 0.5)),
      p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data,
      s = "";
    for (let i = 0; i < p.length; i += 4)
      s +=
        "@%#*+=-:. "[Math.floor((p[i] + p[i + 1] + p[i + 2]) / 77)] +
        ((i / 4 + 1) % w ? "" : "\n");
    return s;
  },
);
img(
  "Image Splitter",
  "Slice a photo into a ZIP of tiles",
  [N("Columns", 3, 1, 12), N("Rows", 3, 1, 12)],
  async (b, w, h) => {
    check(Number.isInteger(w) && Number.isInteger(h));
    let a = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let l = Math.floor((x * b.width) / w),
          t = Math.floor((y * b.height) / h);
        a.push([
          y + "-" + x + ".png",
          await blob(
            draw(
              b,
              Math.floor(((x + 1) * b.width) / w) - l,
              Math.floor(((y + 1) * b.height) / h) - t,
              (c) => c.drawImage(b, -l, -t),
            ),
          ),
        ]);
      }
    return zipOut(a);
  },
  "Grid2X2",
);
file(
  "Images",
  "EXIF Viewer",
  "Inspect camera, date and location tags",
  [],
  wrapLib("visual", async ([f]) =>
    json(
      (await exifLib.parse(await f.arrayBuffer())) || {
        message: "No EXIF tags found.",
      },
    ),
  ),
  formats,
);
file(
  "Images",
  "HEIC to JPG",
  "Decode a HEIC photo to JPEG",
  [],
  wrapLib("heicpack", async ([f]) => {
    let b = await heicLib({ buffer: new Uint8Array(await f.arrayBuffer()) }),
      c = canvas(b.width, b.height);
    c.getContext("2d").putImageData(
      new ImageData(new Uint8ClampedArray(b.data), b.width, b.height),
      0,
      0,
    );
    return picture(c, "image.jpg", "image/jpeg");
  }),
  ".heic,.heif",
);
img(
  "Favicon Pack",
  "Create PNG website icons and a multi-size ICO",
  [],
  async (b) => {
    let a = [],
      images = [],
      dims = [16, 32, 48, 64, 128, 256];
    for (let s of [...dims, 180, 192, 512]) {
      let data = await blob(draw(b, s, s));
      a.push(["icon-" + s + ".png", data]);
      if (dims.includes(s)) images.push(data);
    }
    let start = 6 + 16 * images.length,
      buf = new ArrayBuffer(start),
      v = new DataView(buf);
    v.setUint16(2, 1, true);
    v.setUint16(4, images.length, true);
    images.forEach((im, i) => {
      let p = 6 + i * 16;
      v.setUint8(p, dims[i]);
      v.setUint8(p + 1, dims[i]);
      v.setUint16(p + 4, 1, true);
      v.setUint16(p + 6, 32, true);
      v.setUint32(p + 8, im.size, true);
      v.setUint32(p + 12, start, true);
      start += im.size;
    });
    a.push(["favicon.ico", new Blob([buf, ...images])]);
    return zipOut(a);
  },
  "AppWindow",
);
add(
  "Design",
  "Emoji Icon",
  "Create a square favicon from an emoji or letter",
  [["Symbol", "⚡"], C],
  (s, k) => {
    let c = canvas(256, 256),
      x = c.getContext("2d");
    x.fillStyle = k;
    x.roundRect(0, 0, 256, 256, 48);
    x.fill();
    x.font = "bold 168px sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = "white";
    x.fillText(s, 128, 136, 224);
    return picture(c, "icon.png");
  },
);
const fillFrame = (x, b, w, h, m = "Cover") => {
  let k = (m === "Cover" ? Math.max : Math.min)(w / b.width, h / b.height);
  x.drawImage(
    b,
    (w - k * b.width) / 2,
    (h - k * b.height) / 2,
    k * b.width,
    k * b.height,
  );
};
for (let [n, w, h] of [
  ["Instagram Post", 1080, 1080],
  ["Instagram Story", 1080, 1920],
  ["X Post", 1600, 900],
  ["X Header", 1500, 500],
  ["LinkedIn Post", 1200, 627],
  ["LinkedIn Banner", 1584, 396],
  ["YouTube Thumbnail", 1280, 720],
  ["YouTube Banner", 2560, 1440],
  ["Open Graph Image", 1200, 630],
  ["Profile Picture", 640, 640],
])
  file(
    "Social",
    n,
    "Fit a photo to " + w + " × " + h + " px",
    [
      S("Fit", ["Cover", "Contain"]),
      color("Background", "#ffffff"),
      opt("Title"),
    ],
    async ([f], m, k, t) => {
      let b = await createImageBitmap(f),
        c = draw(b, w, h, (x) => {
          x.fillStyle = k;
          x.fillRect(0, 0, w, h);
          fillFrame(x, b, w, h, m);
          if (t) {
            x.fillStyle = "#0009";
            x.fillRect(0, h * 0.7, w, h * 0.3);
            x.fillStyle = "white";
            x.textAlign = "center";
            x.font = "bold " + h * 0.1 + "px sans-serif";
            x.fillText(t, w / 2, h * 0.88, w * 0.92);
          }
        });
      b.close();
      return picture(c, slug(n) + ".png");
    },
    formats,
    "PanelsTopLeft",
  );
img(
  "Meme Generator",
  "Add outlined top and bottom captions",
  [opt("Top", "WHEN IT WORKS"), opt("Bottom", "ON THE FIRST TRY")],
  (b, t, z) =>
    draw(b, b.width, b.height, (x, w, h) => {
      x.drawImage(b, 0, 0);
      x.font = "900 " + w * 0.082 + "px Impact, sans-serif";
      x.fillStyle = "#fff";
      x.textAlign = "center";
      x.lineWidth = w * 0.008;
      [t, z].forEach((s, i) => {
        x.strokeText(s, w / 2, i ? h * 0.94 : h * 0.12, w * 0.9);
        x.fillText(s, w / 2, i ? h * 0.94 : h * 0.12, w * 0.9);
      });
    }),
);
for (let [n, k] of [
  ["Browser Frame", "Web"],
  ["Desktop Mockup", "Desktop"],
  ["Phone Mockup", "Phone"],
  ["Laptop Mockup", "Laptop"],
])
  img(
    n,
    "Place a screenshot in a " + n.toLowerCase(),
    [color("Backdrop", "#c4cef5")],
    (b, bg) => {
      let p = Math.max(b.width * 0.12, 50);
      return draw(b, b.width + 2 * p, b.height + 2 * p, (x, w, h) => {
        x.fillStyle = bg;
        x.fillRect(0, 0, w, h);
        x.fillStyle = "#181923";
        x.beginPath();
        x.roundRect(
          p - 12,
          p - (k === "Phone" ? 12 : 42),
          b.width + 24,
          b.height + (k === "Phone" ? 24 : 54),
          k === "Phone" ? 26 : 11,
        );
        x.fill();
        if (k === "Laptop" || k === "Desktop") {
          x.fillStyle = "#dedede";
          x.fillRect(
            k === "Laptop" ? p * 0.4 : w * 0.4,
            h - p + 12,
            k === "Laptop" ? w - p * 0.8 : w * 0.2,
            p * 0.4,
          );
        }
        if (k === "Web" || k === "Desktop")
          ["#ff7977", "#ffd975", "#84cf97"].forEach((v, i) => {
            x.fillStyle = v;
            x.beginPath();
            x.arc(p + 9 + i * 20, p - 21, 6, 0, 7);
            x.fill();
          });
        x.drawImage(b, p, p);
      });
    },
  );
for (let [n, d, fields, run] of [
  [
    "Batch Converter",
    "Export images in one format",
    [S("Format", ["png", "webp", "jpeg"])],
    (b, t) => blob(t === "jpeg" ? jpg(b) : draw(b), "image/" + t),
  ],
  [
    "Batch Compressor",
    "Adjust JPEG quality for multiple photos",
    [N("Quality", 70, 1, 100)],
    (b, q) => blob(jpg(b), "image/jpeg", q / 100),
  ],
  [
    "Batch Rotate",
    "Rotate a group of images",
    [S("Degrees", ["90", "180", "270"])],
    async (b, t) =>
      (await own("rotate-image").run([await blob(draw(b))], t)).blob,
  ],
  [
    "Batch Crop",
    "Apply the same crop ratio and dimensions",
    WH,
    (b, w, h) => blob(draw(b, w, h, (x) => fillFrame(x, b, w, h))),
  ],
]) {
  file(
    "Images",
    n,
    d,
    fields,
    async (fs, ...a) => {
      let arr = [];
      for (let f of fs) {
        let b = await createImageBitmap(f),
          v = await run(b, ...a);
        b.close();
        arr.push([
          arr.length + 1 + "-" + f.name + "." + v.type.split("/")[1],
          v,
        ]);
      }
      return zipOut(arr);
    },
    formats,
    "Images",
  );
  many();
}
for (let [n, d] of [
  ["Stitch Screenshots", "Stack screenshots vertically"],
  ["Join Images", "Place photos side by side"],
  ["Contact Sheet", "Lay out a grid of thumbnails"],
  ["Sprite Sheet", "Arrange sprites in a transparent grid"],
]) {
  file(
    "Images",
    n,
    d,
    n === "Contact Sheet" || n === "Sprite Sheet"
      ? [N("Columns", 3, 1, 25)]
      : [],
    async (fs, k) => {
      let a = await Promise.all(fs.map((f) => createImageBitmap(f))),
        v = n === "Stitch Screenshots",
        tw = n === "Contact Sheet" ? 240 : Math.max(...a.map((x) => x.width)),
        th = n === "Contact Sheet" ? 180 : Math.max(...a.map((x) => x.height)),
        w = k ? tw * k : v ? tw : sum(a.map((b) => b.width)),
        h = k
          ? th * Math.ceil(a.length / k)
          : v
            ? sum(a.map((b) => b.height))
            : th,
        c = canvas(w, h),
        x = c.getContext("2d"),
        off = 0;
      a.forEach((b, i) => {
        let z =
          n === "Contact Sheet" ? Math.min(230 / b.width, 170 / b.height) : 1;
        x.drawImage(
          b,
          k ? tw * (i % k) : v ? 0 : off,
          k ? th * Math.floor(i / k) : v ? off : 0,
          b.width * z,
          b.height * z,
        );
        off += v ? b.height : b.width;
        b.close();
      });
      return picture(c);
    },
    formats,
    "GalleryHorizontal",
  );
  many();
}
file(
  "Images",
  "Image Compare",
  "View the absolute pixel difference of two photos",
  [],
  async (fs) => {
    check(fs.length === 2, "Choose two pictures.");
    let [a, b] = await Promise.all(fs.map((x) => createImageBitmap(x)));
    let q = draw(b, a.width, a.height)
      .getContext("2d")
      .getImageData(0, 0, a.width, a.height).data;
    return picture(
      pixels(a, (p) => {
        for (let i = 0; i < p.length; i++)
          p[i] = i % 4 === 3 ? 255 : Math.abs(p[i] - q[i]);
      }),
    );
  },
  formats,
);
many();
const plus = (c, n, d, f, fn, k) => add(c, n, d, f, fn, k);
const devX = (n, d, f, fn) => plus("Developer", n, d, f, fn);
const devLib = (n, d, fn) => dev(n, d, wrapLib("devkit", fn));
for (let [n, d, f] of [
  [
    "Extract Mentions",
    "Collect distinct @handles",
    (s) => unique(s.match(/@[\w.]+/g) || []).join("\n"),
  ],
  [
    "Extract Phone Numbers",
    "Find likely phone numbers",
    (s) => unique(s.match(/\+?\d[\d ().-]{6,}\d/g) || []).join("\n"),
  ],
  [
    "Whitespace Visualizer",
    "Reveal tabs, spaces and newlines",
    (s) => s.replaceAll(" ", "·").replaceAll("\t", "⇥").replaceAll("\n", "↵\n"),
  ],
  [
    "Duplicate Words",
    "List words used more than once",
    (s) => own("repeated-lines").run(words(s.toLowerCase()).join("\n")),
  ],
  [
    "Sentence Counter",
    "Count sentence segments in a passage",
    (s) =>
      [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(s)]
        .length,
  ],
  [
    "Text Analyzer",
    "Inspect words, sentences, reading time and frequent terms",
    (s) =>
      count(s) +
      "\n" +
      own("reading-time").run(s) +
      "\n\nMost frequent words\n" +
      own("word-frequency").run(s).split("\n").slice(0, 12).join("\n"),
  ],
  [
    "Markdown to HTML",
    "Convert Markdown into HTML code",
    (s) => marked.parse(s),
  ],
  [
    "Markdown Contents",
    "Build a table of contents from headings",
    (s) =>
      lines(s)
        .filter((x) => /^#+ /.test(x))
        .map((x) => {
          let [k, ...a] = x.split(" "),
            h = a.join(" ");
          return "  ".repeat(k.length - 1) + "- [" + h + "](#" + slug(h) + ")";
        })
        .join("\n"),
  ],
  [
    "Markdown Links",
    "Extract link destinations",
    (s) => Array.from(s.matchAll(/\]\(([^)]+)\)/g), (m) => m[1]).join("\n"),
  ],
  [
    "Strikethrough Text",
    "Cross out text for social posts",
    (s) => [...s].map((c) => c + "\u0336").join(""),
  ],
  [
    "Upside Down Text",
    "Rotate letters for playful captions",
    (s) =>
      [...s.toLowerCase()]
        .reverse()
        .map(
          (x) =>
            "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz"[
              "abcdefghijklmnopqrstuvwxyz".indexOf(x)
            ] || x,
        )
        .join(""),
  ],
  [
    "Small Caps",
    "Style lowercase letters as compact capitals",
    (s) =>
      [...s.toLowerCase()]
        .map(
          (x) =>
            "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘQʀꜱᴛᴜᴠᴡxʏᴢ"[
              "abcdefghijklmnopqrstuvwxyz".indexOf(x)
            ] || x,
        )
        .join(""),
  ],
  [
    "Plain Text Restorer",
    "Normalize styled Unicode and remove strike marks",
    (s) => s.normalize("NFKC").replaceAll("\u0336", ""),
  ],
  [
    "Caption Formatter",
    "Remove odd spacing and excess blank lines",
    (s) =>
      s
        .trim()
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n"),
  ],
  [
    "Social Line Breaks",
    "Preserve blank lines with a zero-width space",
    (s) => s.replace(/^\s*?$/gm, "\u200b"),
  ],
  [
    "Hashtag Formatter",
    "Clean and deduplicate a tag list",
    (s) => unique(words(s).map((x) => "#" + x.toLowerCase())).join(" "),
  ],
])
  plus(
    n.includes("Social") || n.includes("Caption") || n.includes("Hashtag")
      ? "Social"
      : "Text",
    n,
    d,
    [T()],
    f,
  );
for (let [k, l, u] of [
  ["Bold", 119808, 119834],
  ["Italic", 119860, 119886],
  ["Bold Script", 120016, 120042],
  ["Bubble", 9398, 9424],
  ["Monospace", 120432, 120458],
  ["Bold Fraktur", 120172, 120198],
])
  text(k + " Text", "Style Latin letters for copy and paste", (s) =>
    s.replace(/[A-Za-z]/g, (c) =>
      k === "Italic" && c === "h"
        ? "ℎ"
        : String.fromCodePoint(
            c < "a" ? l + c.charCodeAt(0) - 65 : u + c.charCodeAt(0) - 97,
          ),
    ),
  );
plus(
  "Text",
  "Repeated Phrases",
  "Find common sequences of words",
  [T(), N("Words per phrase", 3, 2, 20)],
  (s, n) => {
    let w = words(s.toLowerCase()),
      m = new Map();
    for (let i = 0; i <= w.length - n; i++) {
      let k = w.slice(i, i + n).join(" ");
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m]
      .filter((x) => x[1] > 1)
      .map((x) => x.join(" × "))
      .join("\n");
  },
);
plus(
  "Text",
  "Lorem Ipsum",
  "Generate placeholder copy",
  [N("Paragraphs", 3, 1, 100)],
  (n) =>
    Array.from(
      { length: n },
      () =>
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Donec sagittis erat ut metus aliquam, ac dictum nunc sollicitudin. Fusce nec eros vel ligula fermentum luctus. Integer blandit interdum ipsum vitae commodo.",
    ).join("\n\n"),
);
plus(
  "Social",
  "Thread Splitter",
  "Divide a long post into numbered parts",
  [T(), N("Characters per post", 280, 30, 10000)],
  (s, n) => {
    let p = [],
      z = [...s];
    for (let i = 0; i < z.length; i += n - 16)
      p.push(z.slice(i, i + n - 16).join(""));
    return p
      .map((x, i) => "(" + (i + 1) + "/" + p.length + ") " + x)
      .join("\n\n");
  },
);
plus(
  "Social",
  "Social Character Counter",
  "Measure a draft against a chosen limit",
  [T(), N("Character limit", 280)],
  (s, n) => [...s].length + " used · " + (n - [...s].length) + " remaining",
);
devLib("HTML to Markdown", "Convert a markup snippet to Markdown", (s) =>
  new mdLib().turndown(cleanMarkup(s)),
);
devLib("YAML Formatter", "Reformat and validate YAML", (s) =>
  yamlLib.stringify(yamlLib.parse(s)),
);
devLib("YAML to JSON", "Read structured YAML as JSON", (s) =>
  json(yamlLib.parse(s)),
);
devLib("JSON to YAML", "Convert JSON into readable YAML", (s) =>
  yamlLib.stringify(JSON.parse(s)),
);
devLib("SQL Formatter", "Indent SQL statements", (s) => sqlLib.format(s));
devLib("Cron Helper", "Explain a scheduling expression", (s) =>
  cronLib.toString(s),
);
devLib(
  "MIME Lookup",
  "Find a content type by extension",
  (s) =>
    Object.entries(mimeLib)
      .filter(
        ([k, v]) =>
          v.extensions?.includes(s.trim().toLowerCase().split(".").pop()) ||
          k === s.trim(),
      )
      .map(([k, v]) => k + " " + (v.extensions || []).join(", "))
      .join("\n") || "Unknown extension",
);
devLib("SemVer Parser", "Inspect a semantic version string", (s) => {
  let a = verLib.parse(s.trim());
  check(a);
  return json(a);
});
devX(
  "Version Bump",
  "Calculate the next semantic version",
  [["Version", "1.2.3"], S("Bump", ["patch", "minor", "major", "prerelease"])],
  wrapLib("devkit", (s, k) => {
    let a = verLib.inc(s, k);
    check(a);
    return a;
  }),
);
devX(
  "JSONPath Tester",
  "Select JSON values with a path",
  [T("JSON", '{"items":[1,2]}'), ["Path", "$.items[*]"]],
  wrapLib("devkit", (s, p) =>
    json(jpLib.JSONPath({ json: JSON.parse(s), path: p, eval: false })),
  ),
);
for (let k of ["HTML", "CSS", "JavaScript"])
  dev(
    k + " Formatter",
    "Indent " + k + " source code",
    wrapLib("beauty", (s) =>
      beautifier[k === "JavaScript" ? "js" : k.toLowerCase()](s, {
        indent_size: 2,
      }),
    ),
  );
dev(
  "CSS Minifier",
  "Compress style rules and remove redundant syntax",
  wrapLib("minify", (s) => cssLib.minify(s).css),
);
dev(
  "SQL Minifier",
  "Compact SQL statements while preserving quoted values",
  wrapLib("minify", (s) => sqlminLib.minifySQL(s)),
);
dev("HTML Minifier", "Trim gaps between tags in simple HTML snippets", (s) =>
  s
    .replace(
      /<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1>|>\s+</gi,
      (x) => (x.startsWith(">") ? "><" : x),
    )
    .trim(),
);
dev("XML Validator", "Check markup for parsing errors", (s) => {
  let e = new DOMParser()
    .parseFromString(s, "application/xml")
    .querySelector("parsererror");
  return e?.textContent || "Valid XML";
});
dev(
  "URL Cleaner",
  "Remove tracking parameters from a URL",
  (s) => {
    let u = new URL(s);
    for (let k of [...u.searchParams.keys()])
      if (/^(utm_|fbclid|gclid|msclkid|mc_)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  },
  "Link",
);
dev("GitHub URL Parser", "Read the owner, project and path", (s) => {
  let u = new URL(s),
    [, owner, repo, ...rest] = u.pathname.split("/");
  check(u.hostname === "github.com" && repo);
  return json({ owner, repo, path: rest.join("/") });
});
dev("Regex Escape", "Escape punctuation for literal matching", (s) =>
  s.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&"),
);
for (let [n, k] of [
  ["Regex Tester", "test"],
  ["Regex Splitter", "split"],
  ["Match Extractor", "match"],
])
  devX(
    n,
    "Apply a JavaScript regular expression in an isolated worker",
    [
      T("Input", "Order 123, code 45"),
      ["Pattern", "\\d+"],
      ["Flags", "g", "optional"],
    ],
    (s, p, f) =>
      new Promise((resolve, reject) => {
        let w = new Worker("regex.js"),
          timer = setTimeout(() => {
            w.terminate();
            reject(Error("Pattern timed out."));
          }, 1800);
        w.onmessage = (e) => {
          clearTimeout(timer);
          w.terminate();
          if (e.data.error) reject(Error(e.data.error));
          else resolve(e.data.result);
        };
        w.postMessage({ s, p, f, k });
      }),
  );
dev("ASCII Table", "Look up character codes for your text", (s) =>
  [...s]
    .map(
      (x) =>
        x + "  " + x.codePointAt(0) + "  0x" + x.codePointAt(0).toString(16),
    )
    .join("\n"),
);
const direction = S("Direction", ["Encode", "Decode"]);
for (let [n, base] of [
  ["Octal", 8],
  ["Decimal Codes", 10],
  ["Unicode Escapes", 16],
])
  devX(
    "Text and " + n,
    "Translate between text and code values",
    [T(), direction],
    (s, d) =>
      d === "Encode"
        ? [...s]
            .map((x) =>
              base === 16
                ? "\\u{" + x.codePointAt(0).toString(16) + "}"
                : x.codePointAt(0).toString(base),
            )
            .join(" ")
        : s
            .trim()
            .split(/\s+/)
            .map((x) =>
              String.fromCodePoint(
                parseInt(x.replace(/^\\u\{?/, "").replace("}", ""), base),
              ),
            )
            .join(""),
  );
devX(
  "Base32",
  "Convert UTF-8 text to or from Base32",
  [T(), direction],
  wrapLib("devkit", (s, d) =>
    d === "Encode"
      ? baseLib.base32.encode(encode(s))
      : decode(baseLib.base32.decode(s.trim())),
  ),
);
dev("ROT13", "Rotate Latin letters by 13 places", (s) =>
  s.replace(/[a-z]/gi, (c) => {
    let n = c < "a" ? 65 : 97;
    return String.fromCharCode(n + ((c.charCodeAt(0) - n + 13) % 26));
  }),
);
devX(
  "Morse Code",
  "Translate letters, numbers and spaces",
  [T(), direction],
  (s, d) => {
    let a = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 "],
      b =
        ".- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --.. ----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----. /".split(
          " ",
        );
    return d === "Encode"
      ? [...s.toUpperCase()].map((x) => b[a.indexOf(x)] || "?").join(" ")
      : s
          .split(/\s+/)
          .map((x) => a[b.indexOf(x)] || "?")
          .join("");
  },
);
dev("JSON Unflatten", "Expand dotted keys into nested records", (s) => {
  let a = Object.create(null);
  for (let [k, v] of Object.entries(JSON.parse(s))) {
    let p = k.split("."),
      last = p.pop(),
      r = a;
    for (let x of [...p, last])
      check(!["__proto__", "prototype", "constructor"].includes(x));
    for (let x of p) r = r[x] ??= Object.create(null);
    r[last] = v;
  }
  return json(a);
});
dev("JSON to TypeScript", "Infer a type from a sample object", (s) => {
  function infer(v) {
    return v === null
      ? "null"
      : Array.isArray(v)
        ? "Array<" + (unique(v.map(infer)).join(" | ") || "unknown") + ">"
        : typeof v === "object"
          ? "{ " +
            Object.entries(v)
              .map(([k, x]) => JSON.stringify(k) + ": " + infer(x))
              .join("; ") +
            " }"
          : typeof v;
  }
  return "type RecordData = " + infer(JSON.parse(s)) + ";";
});
data(
  "JSON Schema Generator",
  "Infer a draft schema from the first array item",
  (s) => {
    function schema(v) {
      return v === null
        ? { type: "null" }
        : Array.isArray(v)
          ? { type: "array", items: v.length ? schema(v[0]) : {} }
          : typeof v === "object"
            ? {
                type: "object",
                properties: Object.fromEntries(
                  Object.entries(v).map(([k, x]) => [k, schema(x)]),
                ),
              }
            : { type: typeof v };
    }
    return json(schema(JSON.parse(s)));
  },
);
plus(
  "Data",
  "JSON Diff",
  "Compare formatted objects regardless of key order",
  [T("First JSON"), T("Second JSON")],
  (a, b) =>
    own("text-compare").run(
      ...[a, b].map((x) => own("json-key-sorter").run(x)),
    ),
);
devX(
  "Conventional Commit",
  "Format a short change description",
  [
    S("Type", ["feat", "fix", "docs", "refactor", "test", "perf", "chore"]),
    opt("Scope"),
    ["Summary", "Add export"],
  ],
  (k, s, t) => k + (s ? "(" + s + ")" : "") + ": " + t,
);
devX(
  "Git Branch Name",
  "Turn a task title into a branch",
  [
    S("Type", ["feature", "fix", "release", "docs"]),
    ["Title", "Improve search"],
  ],
  (k, s) => k + "/" + slug(s),
);
devX(
  "Gitignore Generator",
  "Create common ignore rules",
  [S("Project", ["Node", "Python", "Java", "Rust", "Go"])],
  (k) =>
    ".env\n.DS_Store\n*.log\n" +
    {
      Node: "node_modules/\ndist/\n.next/\ncoverage/",
      Python: "__pycache__/\n.venv/\n*.pyc\n.pytest_cache/",
      Java: "target/\n*.class\n.gradle/",
      Rust: "target/\n**/*.rs.bk",
      Go: "bin/\n*.test\n*.out",
    }[k],
);
const sqlQuote = (x) => "'" + String(x).replaceAll("'", "''") + "'";
dev(
  "SQL IN List",
  "Quote line-separated values for SQL",
  (s) => "IN (" + lines(s).map(sqlQuote).join(", ") + ")",
);
for (let k of ["CSV", "JSON"])
  devX(
    k + " to SQL",
    "Create INSERT statements from records",
    [T(k), ["Table", "items"]],
    (s, t) => {
      let a =
        k === "CSV" ? JSON.parse(own("csv-to-json").run(s)) : JSON.parse(s);
      check(Array.isArray(a) && /^[a-zA-Z_]\w*$/.test(t));
      return a
        .map(
          (r) =>
            "INSERT INTO " +
            t +
            " (" +
            Object.keys(r)
              .map((x) => '"' + x.replaceAll('"', '""') + '"')
              .join(", ") +
            ") VALUES (" +
            Object.values(r)
              .map((x) => (x == null ? "NULL" : sqlQuote(x)))
              .join(", ") +
            ");",
        )
        .join("\n");
    },
  );
devX(
  "File Permissions",
  "Calculate Unix permission digits",
  ["Owner", "Group", "Others"].map((k) =>
    S(k, ["r--", "rw-", "rwx", "r-x", "-wx", "--x", "-w-", "---"]),
  ),
  (...a) =>
    "chmod " +
    a
      .map((x) => parseInt([...x].map((v) => (v === "-" ? 0 : 1)).join(""), 2))
      .join("") +
    " filename",
);
plus(
  "Developer",
  "Browser Info",
  "Inspect browser properties on this device",
  [],
  () =>
    json({
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      viewport: [innerWidth, innerHeight],
      pixelRatio: devicePixelRatio,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
);
dev("User Agent Inspector", "Find platform and browser version tokens", (s) =>
  json({
    platform: s.match(/\(([^)]+)\)/)?.[1],
    products: s.match(/[\w.-]+\/[\w.-]+/g),
  }),
);
dev(
  "JWT Decoder",
  "Read header and claims without verifying a signature",
  (s) => {
    let [a, b] = s.split(".");
    return json(
      [a, b].map((x) =>
        JSON.parse(from64(x.replaceAll("-", "+").replaceAll("_", "/"))),
      ),
    );
  },
);
devX(
  "HTTP Status Lookup",
  "Read the browser’s HTTP status reference",
  [N("Status code", 404, 100, 599)],
  (v) => {
    let a = {
      100: "Continue",
      101: "Switching Protocols",
      200: "OK",
      201: "Created",
      202: "Accepted",
      204: "No Content",
      206: "Partial Content",
      301: "Moved Permanently",
      302: "Found",
      303: "See Other",
      304: "Not Modified",
      307: "Temporary Redirect",
      308: "Permanent Redirect",
      400: "Bad Request",
      401: "Unauthorized",
      403: "Forbidden",
      404: "Not Found",
      405: "Method Not Allowed",
      408: "Request Timeout",
      409: "Conflict",
      410: "Gone",
      413: "Content Too Large",
      415: "Unsupported Media Type",
      418: "I am a teapot",
      422: "Unprocessable Content",
      429: "Too Many Requests",
      500: "Internal Server Error",
      501: "Not Implemented",
      502: "Bad Gateway",
      503: "Service Unavailable",
      504: "Gateway Timeout",
    };
    return (
      a[v] ||
      [
        "",
        "Informational",
        "Success",
        "Redirection",
        "Client error",
        "Server error",
      ][Math.floor(v / 100)] + " range • exact status not listed"
    );
  },
);
add(
  "Developer",
  "Code to Image",
  "Create a PNG of a source snippet",
  [T(), color("Background", "#192338"), N("Font size", 20, 10, 80)],
  (s, v, k) => {
    let a = lines(s),
      c = canvas(
        Math.ceil(Math.max(...a.map((x) => x.length)) * k * 0.65) + 80,
        80 + a.length * k * 1.5,
      ),
      x = c.getContext("2d");
    x.fillStyle = v;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "white";
    x.font = k + "px monospace";
    a.forEach((z, i) => x.fillText(z, 40, 40 + k * (1 + i * 1.5)));
    return picture(c, "code.png");
  },
);
data("Missing Values", "Count missing values in each column", (s) => {
  let [h, ...a] = csv(s);
  return h
    .map((k, i) => k + ": " + a.filter((x) => !x[i]?.trim()).length)
    .join("\n");
});
data("Duplicate Rows", "Return repeated CSV rows only", (s) => {
  let [h, ...a] = csv(s),
    set = new Set();
  return out([h, ...a.filter((x) => set.has(json(x)) || !set.add(json(x)))]);
});
data("CSV Validator", "Report quoting and row-width errors", (s) => {
  let p = Papa.parse(s, { header: true, skipEmptyLines: true });
  return p.errors.length
    ? json(p.errors)
    : "Valid CSV • " + p.data.length + " rows";
});
data("CSV Formatter", "Quote every CSV value", (s) =>
  Papa.unparse(csv(s), { quotes: true, escapeFormulae: true }),
);
const dat = (n, d, a, f) =>
  add("Data", n, d, [T("CSV with headers"), ...a], (s, ...v) =>
    f(csv(s), ...v),
  );
dat(
  "Delimiter Converter",
  "Change the separator in a table",
  [S("Output", ["Comma", "Semicolon", "Tab", "Pipe"])],
  (a, k) =>
    Papa.unparse(a, {
      delimiter: { Comma: ",", Semicolon: ";", Tab: "\t", Pipe: "|" }[k],
      escapeFormulae: true,
    }),
);
dat(
  "Column Splitter",
  "Split a field into separate columns",
  [integer("Column", 1), ["Split on", " "]],
  (a, n, d) => {
    let k = Math.max(...a.map((r) => r[n - 1].split(d).length));
    return out(
      a.map((r, i) => {
        let s = r[n - 1].split(d);
        r.splice(
          n - 1,
          1,
          ...Array.from({ length: k }, (_, j) =>
            i ? s[j] || "" : r[n - 1] + " " + (j + 1),
          ),
        );
        return r;
      }),
    );
  },
);
dat(
  "Column Merger",
  "Append a combined field",
  [integer("First", 1), integer("Second", 2), ["Separator", " "]],
  (a, n, m, d) =>
    out(
      a.map((r) => {
        check(n <= r.length && m <= r.length);
        return [...r, r[n - 1] + d + r[m - 1]];
      }),
    ),
);
dat(
  "Filter Rows",
  "Keep rows containing a phrase",
  [["Contains", "A"]],
  ([h, ...a], q) =>
    out([
      h,
      ...a.filter((r) =>
        r.some((x) => x.toLowerCase().includes(q.toLowerCase())),
      ),
    ]),
);
dat(
  "CSV Chart",
  "Plot the first 30 rows as a bar chart",
  [integer("Label column", 1), integer("Numeric column", 2), C],
  ([h, ...a], i, j, k) => {
    let r = a.slice(0, 30),
      v = r.map((x) => +x[j - 1]);
    check(
      v.length && v.every((x) => isFinite(x) && x >= 0),
      "Use nonnegative numeric values.",
    );
    let c = canvas(1080, r.length * 45 + 110),
      x = c.getContext("2d");
    x.fillStyle = "white";
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#171717";
    x.font = "bold 24px sans-serif";
    x.fillText(h[j - 1], 30, 46);
    x.font = "18px sans-serif";
    r.forEach((o, l) => {
      let y = 80 + 45 * l,
        w = (680 * v[l]) / (Math.max(...v) || 1);
      x.fillStyle = k;
      x.fillRect(218, y, w, 28);
      x.fillStyle = "#171717";
      x.fillText(o[i - 1], 30, y + 20, 170);
      x.fillText(v[l], 230 + w, y + 20, 130);
    });
    return picture(c, "chart.png");
  },
);
for (let k of ["JSON", "CSV"])
  add(
    "Data",
    "Mock " + k,
    "Generate sample records for testing",
    [N("Rows", 10, 1, 5000)],
    (n) => {
      let a = Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        name: "Example " + (i + 1),
        email: "person" + (i + 1) + "@example.com",
        score: Math.floor(Math.random() * 101),
      }));
      return k === "JSON" ? json(a) : out(a);
    },
  );
add(
  "Data",
  "Percentile",
  "Interpolate a percentile from a list",
  [T("Numbers", "10 20 30 40 50"), pct("Percentile", 90)],
  (s, p) => {
    let a = numbers(s).sort((x, y) => x - y),
      i = ((a.length - 1) * p) / 100,
      j = Math.floor(i);
    return a[j] + (i - j) * ((a[j + 1] ?? a[j]) - a[j]);
  },
);
const fileList = (n, d, f) => {
  file("Files", n, d, [], f, "*");
  many();
};
fileList(
  "File Size Analyzer",
  "Sort files from largest to smallest",
  (fs) =>
    "Total: " +
    size(sum(fs.map((x) => x.size))) +
    "\n" +
    [...fs]
      .sort((a, b) => b.size - a.size)
      .map((x) => x.name + " • " + size(x.size))
      .join("\n"),
);
fileList(
  "Duplicate File Finder",
  "Group identical files by checksum",
  async (fs) => {
    let m = new Map();
    for (let f of fs) {
      let k = await own("file-checksum").run([f]);
      m.set(k, [...(m.get(k) || []), f.name]);
    }
    return (
      [...m.values()]
        .filter((a) => a.length > 1)
        .map((x) => x.join(" = "))
        .join("\n") || "No duplicates found."
    );
  },
);
fileList("File Compare", "Check two files byte for byte", async (fs) => {
  check(fs.length === 2, "Select two files.");
  let [a, b] = await Promise.all(
    fs.map(async (x) => new Uint8Array(await x.arrayBuffer())),
  );
  let i = a.findIndex((v, i) => v !== b[i]);
  return i < 0 && a.length === b.length
    ? "Identical files"
    : "First difference at byte " + ((i < 0 ? a.length : i) + 1);
});
file(
  "Files",
  "Hex Viewer",
  "Inspect the first 4 KiB in hexadecimal",
  [],
  async ([f]) =>
    hex(await f.slice(0, 4096).arrayBuffer())
      .match(/.{1,32}/g)
      ?.map(
        (x, i) =>
          (i * 16).toString(16).padStart(6, "0") +
          "   " +
          x.match(/../g).join(" "),
      )
      .join("\n") || "Empty file",
);
file(
  "Files",
  "File Type Detector",
  "Check signatures for common formats",
  [],
  async ([f]) => {
    let h = hex(await f.slice(0, 16).arrayBuffer());
    return (
      Object.entries({
        25504446: "PDF",
        "89504e47": "PNG",
        ffd8ff: "JPEG",
        47494638: "GIF",
        "504b0304": "ZIP or Office archive",
        "1f8b": "GZIP",
        52494646: "RIFF audio or image",
        "424d": "BMP",
        "49492a00": "TIFF",
        "4f676753": "Ogg",
        494433: "MP3",
        "664c6143": "FLAC",
      }).find(([k]) => h.startsWith(k))?.[1] ||
      "Unknown signature • reported as " + (f.type || "unknown")
    );
  },
);
const block = (name, desc, fields, run) =>
  add("Design", name, desc, fields, run, "Palette");
for (let [n, fields, style] of [
  [
    "Box Shadow",
    [N("Horizontal", 4, -100), N("Vertical", 8, -100), N("Blur", 20), C],
    (a, b, c, d) => "box-shadow: " + a + "px " + b + "px " + c + "px " + d,
  ],
  [
    "Text Shadow",
    [N("Offset", 2), N("Blur", 3), C],
    (a, b, c) => "text-shadow: " + a + "px " + a + "px " + b + "px " + c,
  ],
  [
    "Border Radius",
    ["Top left", "Top right", "Bottom right", "Bottom left"].map((s, i) =>
      N(s, i % 2 ? 8 : 26),
    ),
    (...a) => "border-radius: " + a.join("px ") + "px",
  ],
  [
    "CSS Button",
    [C, D, N("Radius", 12)],
    (a, b, r) =>
      "background:" +
      a +
      "; color:" +
      b +
      "; border:0; padding:12px 24px; border-radius:" +
      r +
      "px",
  ],
  [
    "Glass Effect",
    [pct("Opacity", 40), N("Blur", 14)],
    (a, b) =>
      "background:rgb(255 255 255 / " +
      a +
      "%); backdrop-filter:blur(" +
      b +
      "px); border:1px solid #ffffff88; border-radius:18px",
  ],
  [
    "Raised Surface",
    [N("Depth", 10, 1, 40)],
    (a) =>
      "background:#e8e8e8; border-radius:18px; box-shadow:" +
      a +
      "px " +
      a +
      "px " +
      a * 2 +
      "px #bebebe, -" +
      a +
      "px -" +
      a +
      "px " +
      a * 2 +
      "px white",
  ],
  [
    "Bold Outline",
    [C, N("Depth", 5)],
    (a, b) =>
      "border:2px solid black;background:" +
      a +
      ";box-shadow:" +
      b +
      "px " +
      b +
      "px black",
  ],
  [
    "CSS Blob",
    [C, pct("Curve", 65)],
    (a, b) =>
      "background:" +
      a +
      "; border-radius:" +
      b +
      "% " +
      (100 - b) +
      "% 68% 32% / 55% 70% 30% 45%",
  ],
  [
    "CSS Pattern",
    [C, D, N("Size", 12, 1, 80)],
    (a, b, k) =>
      "background:radial-gradient(" +
      a +
      " 2px, transparent 2px) 0 0 / " +
      k +
      "px " +
      k +
      "px " +
      b,
  ],
])
  block(n, "Preview the effect and copy its CSS", fields, (...v) => {
    let css = style(...v) + ";",
      d = document.createElement("div");
    d.innerHTML =
      '<div style="display:grid;place-items:center;background:linear-gradient(125deg,#e7dcfd,#dedede);padding:52px"><span style="display:grid;place-items:center;min-height:92px;min-width:160px;background:white;color:#222;' +
      css +
      '">NimKit</span></div><pre>' +
      esc(css) +
      "</pre>";
    return { preview: d };
  });
block(
  "Type Scale",
  "Create a modular size scale",
  [pos("Base", 16), pos("Ratio", 1.25)],
  (a, b) =>
    Array.from(
      { length: 9 },
      (_, i) =>
        "Step " + (i - 2) + " • " + (a * b ** (i - 2)).toFixed(2) + "px",
    ).join("\n"),
);
block(
  "Font Pairing",
  "Preview system display and body fonts",
  [
    S("Heading", ["Georgia", "Arial", "Courier New", "Inter"]),
    S("Body", ["Inter", "Georgia", "Arial", "monospace"]),
    ["Sample", "Everyday tools for creative work"],
  ],
  (a, b, t) => {
    let v = document.createElement("section");
    v.innerHTML =
      '<h2 style="font: bold 36px ' +
      a +
      '">' +
      esc(t) +
      '</h2><p style="font:18px ' +
      b +
      '">' +
      esc(t) +
      "</p>";
    return { preview: v };
  },
);
block(
  "Responsive Type",
  "Generate a fluid CSS clamp expression",
  [
    N("Minimum px", 16),
    N("Maximum px", 40),
    N("Small screen", 320),
    N("Large screen", 1200),
  ],
  (a, b, c, d) => {
    check(d > c && b >= a);
    let m = (b - a) / (d - c);
    return (
      "font-size: clamp(" +
      a +
      "px, " +
      (a - c * m).toFixed(3) +
      "px + " +
      (100 * m).toFixed(3) +
      "vw, " +
      b +
      "px);"
    );
  },
);
block("Random Palette", "Generate five hex colours", [], () => ({
  palette: Array.from({ length: 5 }, () =>
    toHex(crypto.getRandomValues(new Uint8Array(3))),
  ),
}));
for (let k of ["Mesh Gradient", "Pattern Background", "Noise Texture"])
  block(k, "Generate a downloadable PNG", [C, D, ...WH], (a, b, w, h) => {
    let c = canvas(w, h),
      x = c.getContext("2d");
    x.fillStyle = b;
    x.fillRect(0, 0, w, h);
    if (k === "Noise Texture") {
      let t = rgb(a),
        u = rgb(b);
      return picture(
        pixels(c, (p) => {
          for (let i = 0; i < p.length; i += 4) {
            let n = Math.random();
            for (let j = 0; j < 3; j++) p[i + j] = t[j] * n + u[j] * (1 - n);
          }
        }),
      );
    }
    if (k === "Pattern Background") {
      x.fillStyle = a;
      for (let i = 0; i < w; i += 22)
        for (let j = 0; j < h; j += 22) {
          x.beginPath();
          x.arc(i, j, 4, 0, 7);
          x.fill();
        }
    } else
      for (let [l, m, col] of [
        [0, 0, a],
        [w, h, a],
        [w * 0.6, h * 0.15, "#ffffff"],
      ]) {
        let g = x.createRadialGradient(l, m, 0, l, m, w * 0.72);
        g.addColorStop(0, col);
        g.addColorStop(1, col + "00");
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
      }
    return picture(c);
  });
const svgRead = async (f) => {
  let s = await f.text(),
    d = new DOMParser().parseFromString(s, "image/svg+xml");
  check(d.documentElement.localName === "svg", "Invalid SVG.");
  return d.documentElement;
};
for (let k of ["SVG Inspector", "SVG Optimizer", "SVG to PNG"])
  file(
    "Design",
    k,
    k === "SVG Inspector"
      ? "Read dimensions and element counts"
      : k === "SVG Optimizer"
        ? "Remove comments and editor metadata"
        : "Render a vector at a chosen width",
    k === "SVG to PNG" ? [N("Output width", 1024, 1, 6000)] : [],
    async ([f], w) => {
      let a = await svgRead(f);
      if (k === "SVG Inspector")
        return json({
          width: a.getAttribute("width"),
          height: a.getAttribute("height"),
          viewBox: a.getAttribute("viewBox"),
          paths: a.querySelectorAll("path").length,
          elements: a.querySelectorAll("*").length,
        });
      a.querySelectorAll("metadata,script,foreignObject").forEach((x) =>
        x.remove(),
      );
      let s = DOMPurify.sanitize(new XMLSerializer().serializeToString(a), {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: [
          "style",
          "a",
          "use",
          "animate",
          "set",
          "image",
          "foreignObject",
        ],
      });
      let r = asFile("optimized.svg", s, "image/svg+xml");
      if (!w) return r;
      let im = new Image();
      im.src = url(r.blob);
      await im.decode();
      return picture(draw(im, w, (w * im.height) / im.width));
    },
    ".svg",
  );
for (let [n, fields, fn] of [
  [
    "Pixels to Rem",
    ["Pixels", pos("Root size", 16)],
    (v, b) => fmt(v / b) + " rem",
  ],
  [
    "Viewport Units",
    ["Pixels", pos("Viewport width", 1440)],
    (v, b) => fmt((v * 100) / b) + " vw",
  ],
  [
    "Grid Spacing",
    ["Distance (px)", pos("Grid step", 8)],
    (v, b) => Math.round(v / b) * b + " px nearest grid line",
  ],
  ["Golden Ratio", ["Longer side"], (v) => v / ((1 + Math.sqrt(5)) / 2)],
  ["Resolution", ["Width", "Height"], (w, h) => fmt((w * h) / 1e6) + " MP"],
  [
    "Unit Price Comparison",
    ["Price A", pos("Quantity A"), "Price B", pos("Quantity B")],
    (a, b, c, d) => "A: " + fmt(a / b) + " • B: " + fmt(c / d) + " per unit",
  ],
  [
    "Tip Calculator",
    ["Bill", "Tip (%)"],
    (v, p) =>
      "Tip: " + fmt((v * p) / 100) + " • Total: " + fmt(v * (1 + p / 100)),
  ],
  ["Modulo", ["Dividend", pos("Divisor", 3)], (v, b) => v % b],
  [
    "Proportion",
    ["A", pos("B"), pos("C")],
    (a, b, c) => "A : B = C : " + fmt((c * b) / a),
  ],
  ["Root Calculator", ["Value", pos("Root", 2)], (n, k) => n ** (1 / k)],
  [
    "Average",
    [T("Values", "1, 2, 3")],
    (s) => sum(numbers(s)) / numbers(s).length,
  ],
  [
    "Weighted Average",
    [T("Numbers", "5,10"), T("Weights", "1,2")],
    (s, w) => own("weighted-gpa").run(s, w),
  ],
  [
    "Fraction Calculator",
    [
      "Numerator A",
      pos("Denominator A"),
      S("Operator", ["+", "−", "×", "÷"]),
      "Numerator B",
      pos("Denominator B"),
    ],
    (a, b, k, c, d) => {
      let [x, y] = {
        "+": [a * d + c * b, b * d],
        "−": [a * d - c * b, b * d],
        "×": [a * c, b * d],
        "÷": [a * d, b * c],
      }[k];
      check(y !== 0);
      let g = gcd(Math.abs(x), y);
      return x / g + "/" + y / g;
    },
  ],
  [
    "Week Number",
    [date("Date", today)],
    (s) => {
      let d = new Date(s);
      d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
      return (
        d.getUTCFullYear() +
        " W" +
        Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
      );
    },
  ],
  [
    "Working Days",
    [date("First day", today), date("Last day", today)],
    (s, e) => {
      let a = new Date(s),
        b = new Date(e),
        n = 0;
      check(b >= a && days(s, e) < 100000);
      for (; a <= b; a.setUTCDate(a.getUTCDate() + 1))
        if (a.getUTCDay() % 6) n++;
      return n + " weekdays including endpoints, before holidays";
    },
  ],
  [
    "Duration",
    ["Hours", "Minutes", "Seconds"],
    (a, b, c) => a * 3600 + b * 60 + c + " seconds",
  ],
  [
    "Relative Time",
    [date("Date", today)],
    (s) =>
      new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
        days(today, s),
        "day",
      ),
  ],
  [
    "ISO Date Formatter",
    [["Date and time", today + "T12:00:00Z"]],
    (s) => new Date(s).toISOString(),
  ],
  [
    "Dice and Coin",
    [S("Pick", ["Coin", "Die"])],
    (s) =>
      s === "Coin"
        ? Math.random() < 0.5
          ? "Heads"
          : "Tails"
        : Math.ceil(Math.random() * 6),
  ],
  [
    "Roman Numerals",
    [N("Whole number", 49, 1, 3999)],
    (v) => {
      check(Number.isInteger(v));
      let s = "";
      for (let [k, n] of Object.entries({
        M: 1000,
        CM: 900,
        D: 500,
        CD: 400,
        C: 100,
        XC: 90,
        L: 50,
        XL: 40,
        X: 10,
        IX: 9,
        V: 5,
        IV: 4,
        I: 1,
      }))
        while (v >= n) {
          s += k;
          v -= n;
        }
      return s;
    },
  ],
])
  calc(
    n,
    "Calculate from " +
      fields.map((x) => (typeof x === "string" ? x : x[0])).join(", "),
    fields,
    fn,
  );
add(
  "Calculators",
  "Number to Words",
  "Spell out an integer in English",
  [N("Whole number", 12345)],
  wrapLib("devkit", (v) => wordsLib.toWords(v)),
);
add(
  "Business",
  "Amount in Words",
  "Convert a currency amount into cheque text",
  [N("Amount", 1250.25), ["Currency", "Rupees"]],
  wrapLib("devkit", (v, k) => {
    let c = Math.round(v * 100);
    return (
      wordsLib.toWords(Math.floor(c / 100)) +
      " " +
      k +
      " and " +
      (c % 100) +
      "/100 only"
    );
  }),
);
for (let [n, d, f, fn] of [
  [
    "CAGR",
    "Annualized growth between two values",
    [pos("Start"), "End", pos("Years", 5)],
    (s, e, n) => fmt(((e / s) ** (1 / n) - 1) * 100) + "%",
  ],
  [
    "Inflation Calculator",
    "Estimate future cost at a fixed rate",
    ["Cost", "Annual inflation (%)", "Years"],
    (a, b, c) => a * (1 + b / 100) ** c,
  ],
  [
    "Savings Goal",
    "Monthly saving before interest",
    ["Goal", "Already saved", pos("Months")],
    (a, b, c) => Math.max(0, a - b) / c,
  ],
  [
    "Rule of 72",
    "Approximate years to double at a fixed rate",
    [pos("Annual rate (%)")],
    (r) => fmt(72 / r) + " years",
  ],
  [
    "Mortgage Payment",
    "Principal and interest excluding taxes",
    ["Home value", "Down payment", "Rate (%)", pos("Years", 30)],
    (a, b, r, n) => {
      check(a >= b);
      return own("emi-calculator").run(a - b, r, n * 12);
    },
  ],
  [
    "Revenue",
    "Calculate sales before deductions",
    ["Units sold", "Unit price"],
    (x, y) => x * y,
  ],
  [
    "Commission",
    "Calculate commission on sales",
    ["Sales", "Commission (%)"],
    (x, y) => (x * y) / 100,
  ],
  [
    "ROAS",
    "Revenue per unit of advertising spend",
    ["Revenue", pos("Spend")],
    (x, y) => fmt(x / y) + "×",
  ],
  [
    "Conversion Rate",
    "Share of visits that converted",
    ["Conversions", pos("Visits")],
    (x, y) => fmt((100 * x) / y) + "%",
  ],
  [
    "CTR",
    "Ad click-through rate",
    ["Clicks", pos("Impressions")],
    (x, y) => fmt((100 * x) / y) + "%",
  ],
  [
    "CPM",
    "Ad cost per thousand impressions",
    ["Cost", pos("Impressions")],
    (x, y) => (1000 * x) / y,
  ],
  [
    "CPC",
    "Average ad cost per click",
    ["Cost", pos("Clicks")],
    (x, y) => x / y,
  ],
  [
    "Freelance Rate",
    "Hourly fee to cover an income target",
    ["Target income", "Expenses", pos("Billable hours")],
    (a, b, c) => (a + b) / c,
  ],
])
  biz(n, d, f, fn);
for (let [name, label, example] of [
  ["Invoice", "Balance due", "Design,2,1200"],
  ["Receipt", "Amount received", "Purchase,1,100"],
  ["Quote", "Estimated total", "Development,3,500"],
  ["Purchase Order", "Order value", "Notebooks,20,80"],
  ["Credit Note", "Credit total", "Returned item,1,120"],
  ["Proforma Invoice", "Estimated balance", "Service,1,500"],
  ["Expense Report", "Expenses", "Travel,2,250"],
  ["Timesheet", "Total billed", "Monday,8,300"],
  ["Packing Slip", "Units", "Books,10"],
  ["Bill", "Total payable", "Lunch,2,100"],
]) {
  const pack = name === "Packing Slip";
  add(
    "Business",
    name + " Generator",
    "Prepare and print a " + name.toLowerCase() + " or save as PDF",
    [
      [name + " number", "001"],
      date("Issued", today),
      T("From", "Your name or business"),
      T("To", "Client name"),
      T(
        pack
          ? "Item, quantity"
          : name === "Timesheet"
            ? "Day, hours, rate"
            : "Item, quantity, unit price • one row per item",
        example,
      ),
      ...(pack ? [] : [["Currency", "INR"], pct("Tax (%)", 0)]),
      opt("Note"),
    ],
    (num, date, from, to, s, ...a) => {
      let [unit, tax, note] = pack ? ["", 0, a[0]] : a,
        total = 0,
        fmt = (x) => x.toFixed(2);
      let rows = csv(s)
        .map((r) => {
          let [item, q, p] = r;
          if (pack) p = 1;
          check(
            r.length === (pack ? 2 : 3) && item && q && p && isFinite(q * p),
            "Check the item, quantity and price in each row.",
          );
          total += q * p;
          return (
            "<tr><td>" +
            esc(item) +
            "</td><td>" +
            esc(q) +
            "</td>" +
            (pack
              ? ""
              : "<td>" + fmt(+p) + "</td><td>" + fmt(q * p) + "</td>") +
            "</tr>"
          );
        })
        .join("");
      let content =
        '<h1 style="margin:28px 0;font-size:36px">' +
        name +
        "</h1><p>#" +
        esc(num) +
        " · " +
        esc(date) +
        '</p><div style="display:flex;gap:15%;white-space:pre-line;margin:25px 0"><div><b>From</b><br>' +
        esc(from) +
        "</div><div><b>To</b><br>" +
        esc(to) +
        '</div></div><table style="width:100%;text-align:left"><tr><th>Item</th><th>' +
        (name === "Timesheet" ? "Hours" : "Qty") +
        "</th>" +
        (pack ? "" : "<th>Rate</th><th>Amount</th>") +
        "</tr>" +
        rows +
        "</table><br>" +
        (pack
          ? ""
          : "Subtotal " + fmt(total) + " · Tax " + fmt((tax * total) / 100)) +
        "<h2>" +
        label +
        " · " +
        esc(unit) +
        " " +
        fmt(total * (1 + tax / 100)) +
        "</h2><br>" +
        esc(note);
      return printView(content);
    },
    "ReceiptText",
  );
}
const qrValue = (s) => own("qr-code-generator").run(s, "M");
add(
  "Productivity",
  "Wi-Fi QR Code",
  "Create a scannable network card. Anyone with the code can read the password.",
  [["Network name", ""], pw("Network password"), S("Type", ["WPA", "WEP"])],
  (a, b, t) => {
    let clean = (v) => v.replace(/([\\;,:"])/g, "\\$1");
    return qrValue("WIFI:T:" + t + ";S:" + clean(a) + ";P:" + clean(b) + ";;");
  },
  "QrCode",
);
add(
  "Productivity",
  "Contact QR Code",
  "Share a vCard by scanning a QR code",
  [["Full name", ""], opt("Phone"), opt("Email"), opt("Company")],
  (n, p, e, o) =>
    qrValue(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:" + n,
        "ORG:" + o,
        "TEL:" + p,
        "EMAIL:" + e,
        "END:VCARD",
      ].join("\r\n"),
    ),
  "QrCode",
);
file(
  "Images",
  "QR Code Scanner",
  "Read a QR code from a photo",
  [],
  wrapLib("visual", async ([f]) => {
    let b = await createImageBitmap(f),
      c = draw(b),
      d = c.getContext("2d").getImageData(0, 0, c.width, c.height),
      v = qrLib(d.data, d.width, d.height);
    check(v, "No QR code detected. Try cropping closer.");
    return v.data;
  }),
  formats,
  "ScanLine",
);
for (let [n, k, v] of [
  ["Barcode Generator", "CODE128", "NIMKIT123"],
  ["EAN-13 Barcode", "EAN13", "400638133393"],
  ["UPC-A Barcode", "UPC", "03600029145"],
])
  add(
    "Business",
    n,
    "Render a " + k + " barcode as PNG",
    [["Value", v]],
    wrapLib("visual", (s) => {
      let c = canvas(10, 10);
      barcodeLib(c, s, { format: k, width: 3, height: 120, margin: 28 });
      return picture(c, "barcode.png");
    }),
    "Barcode",
  );
const randomChars = (n, chars) => {
  let a = "";
  while (a.length < n) {
    let r = crypto.getRandomValues(new Uint8Array(1))[0];
    if (r < 256 - (256 % chars.length)) a += chars[r % chars.length];
  }
  return a;
};
const alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const sec = (n, d, fields, f) =>
  add("Security", n, d, fields, f, "ShieldCheck");
sec("PIN Generator", "Create a numeric code", [N("Digits", 6, 4, 32)], (n) =>
  randomChars(n, "0123456789"),
);
sec(
  "Random String",
  "Choose your own character set",
  [N("Length", 24, 1, 2000), ["Characters", alpha]],
  (n, a) => {
    check(a.length <= 256);
    return randomChars(n, a);
  },
);
sec(
  "Random Hex",
  "Generate random bytes in hexadecimal",
  [N("Bytes", 32, 1, 4096)],
  (n) => hex(crypto.getRandomValues(new Uint8Array(n))),
);
sec(
  "Base64 Key Generator",
  "Make a random key encoded as Base64",
  [S("Bytes", ["32", "16", "24", "64"])],
  (n) =>
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(+n)))),
);
devX(
  "Nano ID Generator",
  "Produce a URL-friendly random identifier",
  [N("Length", 21, 1, 200)],
  (n) => randomChars(n, alpha + "_-"),
);
sec(
  "Text Redactor",
  "Mask emails, phone numbers and a phrase in plain text",
  [T(), opt("Also hide this phrase")],
  (s, k) => {
    let t = s
      .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
      .replace(/\+?\d[\d ().-]{6,}\d/g, "[number]");
    return k ? t.split(k).join("[hidden]") : t;
  },
);
sec(
  "Passphrase Generator",
  "Select random words from a 2,048-word dictionary",
  [N("Words", 12, 8, 30)],
  wrapLib("bonus", (n) =>
    Array.from(
      crypto.getRandomValues(new Uint16Array(n)),
      (x) => dictionaryLib.wordlist[x % 2048],
    ).join("-"),
  ),
);
async function cryptLocal(bytes, pwd, decrypt) {
  let rand = (n) => crypto.getRandomValues(new Uint8Array(n)),
    salt = decrypt ? bytes.slice(0, 16) : rand(16),
    iv = decrypt ? bytes.slice(16, 28) : rand(12),
    mode = decrypt ? "decrypt" : "encrypt",
    api = crypto.subtle;
  if (!decrypt)
    check(
      pwd.length >= 12,
      "Use at least 12 characters. Save your password separately.",
    );
  let material = await api.importKey("raw", encode(pwd), "PBKDF2", false, [
      "deriveKey",
    ]),
    key = await api.deriveKey(
      { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      [mode],
    );
  try {
    let b = await api[mode](
      { name: "AES-GCM", iv },
      key,
      decrypt ? bytes.slice(28) : bytes,
    );
    return decrypt
      ? new Uint8Array(b)
      : new Uint8Array(await new Blob([salt, iv, b]).arrayBuffer());
  } catch {
    throw Error("Check the password and NimKit input.");
  }
}
for (let d of [false, true]) {
  let verb = d ? "Decrypt" : "Encrypt";
  sec(
    verb + " Text",
    d
      ? "Read NimKit encrypted text with its password"
      : "Protect a message with AES-GCM",
    [T(), pw("Password")],
    async (s, p) => {
      let b = await cryptLocal(
        d ? Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0)) : encode(s),
        p,
        d,
      );
      return d
        ? decode(b)
        : btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
    },
  );
  file(
    "Security",
    verb + " File",
    d
      ? "Open a NimKit .nkit file with your password"
      : "Create a password-protected .nkit copy",
    [pw("Password")],
    async ([f], p) =>
      asFile(
        d ? f.name.replace(/\.nkit$/i, "") : f.name + ".nkit",
        await cryptLocal(new Uint8Array(await f.arrayBuffer()), p, d),
      ),
    d ? ".nkit" : "*",
  );
}
sec(
  "Key Pair Generator",
  "Export a new signing key pair as JWK. Keep the private key secret.",
  [S("Algorithm", ["ECDSA P-256", "RSA-PSS 3072"])],
  async (k) => {
    let api = crypto.subtle,
      pair = await api.generateKey(
        k.startsWith("RSA")
          ? {
              name: "RSA-PSS",
              modulusLength: 3072,
              publicExponent: new Uint8Array([1, 0, 1]),
              hash: "SHA-256",
            }
          : { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"],
      );
    return json({
      publicKey: await api.exportKey("jwk", pair.publicKey),
      privateKey: await api.exportKey("jwk", pair.privateKey),
    });
  },
);
add(
  "Calculators",
  "Scientific Calculator",
  "Evaluate numbers, roots and trigonometry in radians",
  [["Expression", "sqrt(81) + sin(pi / 2)"]],
  wrapLib("calcpack", (s) => {
    check(s.length <= 250 && /^[a-z0-9.*+\-^/() ,]+$/i.test(s));
    let node = mathLib.parse(s);
    node.traverse((x) => {
      check(
        [
          "ConstantNode",
          "OperatorNode",
          "ParenthesisNode",
          "SymbolNode",
          "FunctionNode",
        ].includes(x.type),
      );
      if (x.isSymbolNode)
        check(
          "pi e sin cos tan asin acos atan log log10 sqrt cbrt abs ceil floor round exp min max"
            .split(" ")
            .includes(x.name),
          "Use standard arithmetic, sin, cos, tan, sqrt or log.",
        );
    });
    return String(node.evaluate());
  }),
  "Calculator",
);
add(
  "Productivity",
  "World Clock",
  "Show current time across major cities",
  [],
  () =>
    [
      "Asia/Kolkata",
      "Asia/Tokyo",
      "Asia/Dubai",
      "Europe/London",
      "America/New_York",
      "America/Los_Angeles",
      "Australia/Sydney",
    ]
      .map(
        (z) => z + " • " + new Date().toLocaleString("en-GB", { timeZone: z }),
      )
      .join("\n"),
);
add(
  "Productivity",
  "Time Zone Converter",
  "Convert an ISO time with offset to a destination zone",
  [
    ["ISO input", today + "T12:00:00+05:30"],
    ["Destination", "Asia/Kolkata"],
  ],
  (s, z) => new Date(s).toLocaleString("en-GB", { timeZone: z }),
);
add(
  "Productivity",
  "Countdown to Date",
  "Display time remaining to a local date",
  [["Local time", today + "T23:59", "datetime-local"]],
  (s) => {
    let t = new Date(s) - Date.now();
    check(t > 0, "Choose a future date.");
    return { timer: t };
  },
  "Timer",
);
add(
  "Productivity",
  "Random Name Generator",
  "Generate sample names for projects",
  [N("Quantity", 10, 1, 100)],
  (n) => {
    let pick = (s) => s.split(" ")[Math.floor(Math.random() * 10)];
    return Array.from(
      { length: n },
      () =>
        pick("Sam Noor Sai Mira Emma Ryan Ria Kiran Lee Alex") +
        " " +
        pick("Patel Singh Kumar Chen Taylor Lopez Brown Das Joshi Sharma"),
    ).join("\n");
  },
);
add("Design", "Random Colour", "Pick a random hex colour", [], () => ({
  palette: [toHex(crypto.getRandomValues(new Uint8Array(3)))],
}));
const audioBuffer = async (f) => {
  let ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await f.arrayBuffer());
  } finally {
    await ctx.close();
  }
};
const makeWav = (s) => wav(s, 0, s.length, false, 1, false);
for (let [n, d, fields, fn] of [
  [
    "Normalize Audio",
    "Raise the peak level to 98%",
    [],
    (s) => {
      let peak = 0;
      for (let j = 0; j < s.numberOfChannels; j++)
        for (let x of s.getChannelData(j)) peak = Math.max(peak, Math.abs(x));
      return wav(s, 0, s.length, false, peak ? 0.98 / peak : 1, false);
    },
  ],
  [
    "Audio Fade",
    "Fade both ends of a clip",
    [N("In (s)", 1), N("Out (s)", 1)],
    (s, a, b) => {
      for (let j = 0; j < s.numberOfChannels; j++) {
        let p = s.getChannelData(j);
        for (let i = 0; i < p.length; i++)
          p[i] *= Math.min(
            a ? i / (a * s.sampleRate) : 1,
            b ? (p.length - 1 - i) / (b * s.sampleRate) : 1,
            1,
          );
      }
      return makeWav(s);
    },
  ],
  [
    "Trim Silence",
    "Remove quiet lead-in and trailing silence",
    [N("Threshold (%)", 1, 0, 100)],
    (s, v) => {
      let l = s.length,
        r = 0;
      for (let j = 0; j < s.numberOfChannels; j++) {
        let p = s.getChannelData(j);
        for (let i = 0; i < s.length; i++)
          if (Math.abs(p[i]) > v / 100) {
            l = Math.min(l, i);
            r = Math.max(r, i + 1);
          }
      }
      return wav(s, l, r, false, 1, false);
    },
  ],
  [
    "Audio Speed",
    "Resample a clip, changing its speed and pitch",
    [N("Speed", 1.25, 0.25, 4)],
    (s, k) => {
      let len = Math.floor(s.length / k);
      check(len * s.numberOfChannels < 55e6);
      let t = new AudioBuffer({
        length: len,
        sampleRate: s.sampleRate,
        numberOfChannels: s.numberOfChannels,
      });
      for (let i = 0; i < s.numberOfChannels; i++) {
        let a = s.getChannelData(i),
          b = t.getChannelData(i);
        for (let j = 0; j < len; j++) b[j] = a[Math.floor(j * k)];
      }
      return makeWav(t);
    },
  ],
  [
    "Waveform Viewer",
    "Draw a PNG waveform for the first channel",
    [],
    (s) => {
      let c = canvas(1440, 480),
        x = c.getContext("2d"),
        p = s.getChannelData(0);
      x.fillStyle = "#12223a";
      x.fillRect(0, 0, 1440, 480);
      x.fillStyle = "#8af6ca";
      for (let i = 0; i < 1440; i++) {
        let z = 0;
        for (
          let j = Math.floor((i * p.length) / 1440);
          j < ((i + 1) * p.length) / 1440;
          j++
        )
          z = Math.max(z, Math.abs(p[j]));
        x.fillRect(i, 240 - 220 * z, 1, Math.max(1, 440 * z));
      }
      return picture(c, "waveform.png");
    },
  ],
  [
    "Audio Spectrogram",
    "Map frequencies over time up to 8 kHz",
    [],
    (s) => {
      let c = canvas(800, 256),
        x = c.getContext("2d"),
        p = s.getChannelData(0);
      for (let j = 0; j < 800; j++) {
        let a = new Float64Array(512),
          b = new Float64Array(512);
        for (let i = 0; i < 512; i++) {
          let k = 0;
          for (let t = i, u = 0; u < 9; u++, t >>= 1) k = k * 2 + (t & 1);
          a[k] =
            (p[Math.floor((j * p.length) / 800) + i] || 0) *
            Math.sin((Math.PI * i) / 512) ** 2;
        }
        for (let l = 1; l < 512; l *= 2)
          for (let i = 0; i < 512; i += l * 2)
            for (let m = 0; m < l; m++) {
              let h = i + m,
                k = h + l,
                z = (-Math.PI * m) / l,
                r = a[k] * Math.cos(z) - b[k] * Math.sin(z),
                v = a[k] * Math.sin(z) + b[k] * Math.cos(z);
              a[k] = a[h] - r;
              b[k] = b[h] - v;
              a[h] += r;
              b[h] += v;
            }
        for (let y = 0; y < 256; y++) {
          let k = Math.min(255, Math.floor((y * 16000) / s.sampleRate)),
            v = Math.min(1, Math.log10(1 + Math.hypot(a[k], b[k]) * 50) / 3);
          x.fillStyle =
            "hsl(" + (265 - 245 * v) + " 85% " + (7 + 70 * v) + "%)";
          x.fillRect(j, 255 - y, 1, 1);
        }
      }
      return picture(c, "spectrum.png");
    },
  ],
])
  file(
    "Media",
    n,
    d,
    fields,
    async ([f], ...a) => fn(await audioBuffer(f), ...a),
    "audio/*",
    "AudioLines",
  );
file(
  "Media",
  "Extract Audio",
  "Save a decodable video soundtrack as WAV",
  [],
  async ([f]) => makeWav(await audioBuffer(f)),
  "video/*",
  "AudioLines",
);
file(
  "Media",
  "Audio Joiner",
  "Combine tracks sequentially in a WAV",
  [],
  async (fs) => {
    let a = [];
    for (let f of fs) a.push(await audioBuffer(f));
    let length = sum(a.map((x) => x.length)),
      channels = Math.max(...a.map((x) => x.numberOfChannels));
    check(length * channels < 55e6);
    let t = new AudioBuffer({
        length,
        sampleRate: a[0].sampleRate,
        numberOfChannels: channels,
      }),
      pos = 0;
    for (let s of a) {
      for (let i = 0; i < channels; i++)
        t.copyToChannel(s.getChannelData(i % s.numberOfChannels), i, pos);
      pos += s.length;
    }
    return makeWav(t);
  },
  "audio/*",
  "AudioLines",
);
many();
const hz = (label, v) => N(label, v, 1, 19000),
  duration = N("Duration (s)", 3, 0.1, 60),
  wave = (t, h) => Math.sin(2 * Math.PI * t * h);
for (let [n, d, fields, gen] of [
  [
    "Tone Generator",
    "Export a sine tone",
    [hz("Frequency (Hz)", 440)],
    (t, j, s, f) => wave(t, f),
  ],
  [
    "Frequency Sweep",
    "Sweep between two frequencies",
    [hz("Start Hz", 220), hz("End Hz", 880)],
    (t, j, s, a, b) => wave(t, a + ((b - a) * t) / (2 * s)),
  ],
  [
    "Binaural Beats",
    "Make a stereo pair of different tones",
    [hz("Left Hz", 220), hz("Right Hz", 226)],
    (t, j, s, a, b) => wave(t, j ? b : a),
  ],
  [
    "Noise Generator",
    "Create white, pink or brown noise",
    [S("Colour", ["White", "Pink", "Brown"])],
    null,
  ],
  [
    "Metronome",
    "Generate a click track",
    [N("BPM", 100, 30, 300)],
    (t, j, s, b) => {
      let v = t % (60 / b);
      return wave(v, 900) * Math.exp(-v * 80);
    },
  ],
  [
    "DTMF Tone Generator",
    "Create a keypad tone",
    [S("Key", [..."123456789*0#"])],
    (t, j, s, k) => {
      let i = "123456789*0#".indexOf(k);
      return (
        (wave(t, [697, 770, 852, 941][Math.floor(i / 3)]) +
          wave(t, [1209, 1336, 1477][i % 3])) /
        2
      );
    },
  ],
])
  add(
    "Media",
    n,
    d,
    [duration, ...fields],
    (s, ...a) => {
      let t = new AudioBuffer({
        length: Math.ceil(s * 44100),
        sampleRate: 44100,
        numberOfChannels: n === "Binaural Beats" ? 2 : 1,
      });
      for (let j = 0; j < t.numberOfChannels; j++) {
        let p = t.getChannelData(j),
          v = 0,
          u = 0,
          z = 0;
        for (let i = 0; i < p.length; i++) {
          let y = Math.random() * 2 - 1;
          v = 0.997 * v + 0.05 * y;
          u = 0.97 * u + 0.2 * y;
          z = 0.55 * z + 0.45 * y;
          p[i] =
            0.16 *
            (gen
              ? gen(i / 44100, j, s, ...a)
              : a[0] === "Brown"
                ? v
                : a[0] === "Pink"
                  ? (v + u + z) / 2
                  : y);
        }
      }
      return makeWav(t);
    },
    "AudioLines",
  );
const gifCreate = async (n, w, h, ms, get) => {
  await loadLib("visual");
  check(n * w * h < 60e6 && n > 0, "Choose fewer or smaller frames.");
  let enc = gifLib.GIFEncoder(),
    c = canvas(w, h),
    x = c.getContext("2d", { willReadFrequently: true });
  for (let i = 0; i < n; i++) {
    x.fillStyle = "#fff";
    x.fillRect(0, 0, w, h);
    let b = await get(i);
    x.drawImage(b, 0, 0, w, h);
    if (b.close) b.close();
    let data = x.getImageData(0, 0, w, h).data,
      palette = gifLib.quantize(data, 256);
    enc.writeFrame(gifLib.applyPalette(data, palette), w, h, {
      palette,
      delay: ms,
      repeat: 0,
    });
  }
  enc.finish();
  return asFile("animated.gif", enc.bytes(), "image/gif");
};
file(
  "Media",
  "GIF Maker",
  "Animate images in the order selected",
  [N("Width", 480, 10, 1200), N("Frame delay (ms)", 250, 30, 5000)],
  async (fs, w, d) => {
    let a = await createImageBitmap(fs[0]);
    let h = Math.round((w * a.height) / a.width);
    a.close();
    return gifCreate(fs.length, Math.round(w), h, d, (i) =>
      createImageBitmap(fs[i]),
    );
  },
  formats,
  "Film",
);
many();
file(
  "Media",
  "GIF Frame Extractor",
  "Download each GIF frame as a PNG in a ZIP",
  [],
  async ([f]) => {
    check(
      typeof ImageDecoder !== "undefined",
      "Try a browser with WebCodecs support.",
    );
    let decoder = new ImageDecoder({
      data: await f.arrayBuffer(),
      type: "image/gif",
    });
    await decoder.tracks.ready;
    let n = decoder.tracks.selectedTrack.frameCount;
    check(n <= 400, "Choose a GIF with fewer than 400 frames.");
    let a = [];
    for (let i = 0; i < n; i++) {
      let { image } = await decoder.decode({ frameIndex: i });
      a.push([
        "frame-" + String(i).padStart(4, "0") + ".png",
        await blob(draw(image, image.displayWidth, image.displayHeight)),
      ]);
      image.close();
    }
    decoder.close();
    return zipOut(a);
  },
  "image/gif",
);
async function movie(f, fn) {
  let v = document.createElement("video"),
    src = URL.createObjectURL(f);
  v.muted = true;
  v.playsInline = true;
  try {
    await new Promise((ok, no) => {
      v.onloadeddata = ok;
      v.onerror = () => no(Error("Unsupported video codec."));
      v.src = src;
    });
    let seek = (t) =>
      new Promise((ok, no) => {
        if (t === v.currentTime) return ok(v);
        v.onseeked = () => ok(v);
        v.onerror = no;
        v.currentTime = t;
      });
    return await fn(v, seek);
  } finally {
    v.pause();
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(src);
  }
}
file(
  "Media",
  "Video to GIF",
  "Turn a short clip into a looping animation",
  [N("Start (s)", 0), N("Seconds", 2, 0.2, 12), N("Width", 360, 10, 800)],
  ([f], start, s, w) =>
    movie(f, (v, seek) => {
      check(start < v.duration);
      return gifCreate(
        Math.ceil(Math.min(s, v.duration - start) * 10),
        Math.round(w),
        Math.round((w * v.videoHeight) / v.videoWidth),
        100,
        (i) => seek(start + i / 10),
      );
    }),
  "video/*",
  "Film",
);
file(
  "Media",
  "Video Thumbnails",
  "Save evenly spaced frames in a ZIP",
  [N("Frames", 6, 1, 30)],
  ([f], n) =>
    movie(f, async (v, seek) => {
      let a = [];
      for (let i = 0; i < n; i++) {
        await seek((v.duration * (i + 0.5)) / n);
        a.push([
          "frame-" + (i + 1) + ".jpg",
          await blob(draw(v, v.videoWidth, v.videoHeight), "image/jpeg"),
        ]);
      }
      return zipOut(a);
    }),
  "video/*",
  "Film",
);
const recType = (kind = "video") =>
  [kind + "/webm", kind + "/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
for (let [n, fields] of [
  ["Trim Video", [N("Start (seconds)", 0), pos("End (seconds)", 5)]],
  ["Compress Video", [N("Target bitrate (kbps)", 850, 150, 10000)]],
  ["Resize Video", [N("Target width", 720, 32, 3840)]],
  ["Crop Video", [...WH]],
  ["Mute Video", []],
  ["Video Speed", [N("Speed multiplier", 1.5, 0.25, 4)]],
  [
    "Rotate Video",
    [S("Transform", ["90°", "180°", "270°", "Flip horizontally"])],
  ],
  ["Video Converter", [S("Output", ["WebM", "MP4"])]],
]) {
  file(
    "Media",
    n,
    "Re-record in real time. Keep this tab active.",
    fields,
    ([f], a, b) =>
      movie(f, async (v, seek) => {
        check(
          window.MediaRecorder && v.captureStream,
          "Use current desktop Chrome for this tool.",
        );
        let type =
          n === "Video Converter" ? "video/" + a.toLowerCase() : recType();
        check(
          type && MediaRecorder.isTypeSupported(type),
          "That output format is unavailable in this browser.",
        );
        let start = n === "Trim Video" ? a : 0,
          end = n === "Trim Video" ? Math.min(v.duration, b) : v.duration;
        check(
          start < end && end - start <= 600,
          "Use a clip of up to 10 minutes.",
        );
        await seek(start);
        let w = v.videoWidth,
          h = v.videoHeight,
          spin =
            n === "Rotate Video" && a !== "Flip horizontally" ? parseInt(a) : 0;
        if (n === "Resize Video") {
          h = Math.round((a * h) / w);
          w = a;
        }
        if (n === "Crop Video") {
          w = a;
          h = b;
        }
        let c = canvas(spin % 180 ? h : w, spin % 180 ? w : h),
          x = c.getContext("2d"),
          stream = c.captureStream(30);
        v.playbackRate = n === "Video Speed" ? a : 1;
        function paint() {
          x.save();
          x.translate(c.width / 2, c.height / 2);
          x.rotate((spin * Math.PI) / 180);
          if (a === "Flip horizontally") x.scale(-1, 1);
          x.translate(-w / 2, -h / 2);
          if (n === "Crop Video") {
            let k = Math.max(w / v.videoWidth, h / v.videoHeight);
            x.drawImage(
              v,
              (w - v.videoWidth * k) / 2,
              (h - v.videoHeight * k) / 2,
              v.videoWidth * k,
              v.videoHeight * k,
            );
          } else x.drawImage(v, 0, 0, w, h);
          x.restore();
        }
        let audio = v.captureStream();
        if (n !== "Mute Video")
          audio.getAudioTracks().forEach((t) => stream.addTrack(t));
        let id = revision,
          rec = new MediaRecorder(stream, {
            mimeType: type,
            videoBitsPerSecond: n === "Compress Video" ? a * 1000 : 4000000,
          }),
          arr = [];
        try {
          return await new Promise((ok, no) => {
            let tick = () => {
              if (rec.state === "inactive") return;
              if (id !== revision || v.ended || v.currentTime >= end) {
                rec.stop();
                return;
              }
              paint();
              if ($("#run"))
                $("#run").textContent =
                  Math.floor((100 * (v.currentTime - start)) / (end - start)) +
                  "%";
              requestAnimationFrame(tick);
            };
            rec.ondataavailable = (e) => arr.push(e.data);
            rec.onerror = () => no(Error("Recording failed."));
            rec.onstop = () =>
              ok({
                blob: new Blob(arr, { type }),
                name: "video." + type.split("/")[1],
              });
            paint();
            rec.start(1000);
            v.play().then(tick, no);
          });
        } finally {
          [...stream.getTracks(), ...audio.getTracks()].forEach((t) =>
            t.stop(),
          );
        }
      }),
    "video/*",
    "Film",
  );
}
for (let tempo of [true, false])
  file(
    "Media",
    tempo ? "Change Tempo" : "Pitch Shifter",
    tempo
      ? "Change speed while keeping pitch"
      : "Transpose without changing duration",
    [tempo ? N("Speed", 1.2, 0.5, 2) : N("Semitones", 2, -12, 12)],
    wrapLib("bonus", async ([f], v) => {
      let s = await audioBuffer(f),
        processor = new soundLib.SoundTouch();
      if (tempo) processor.tempo = v;
      else processor.pitchSemitones = v;
      let a = new soundLib.WebAudioBufferSource(s),
        filter = new soundLib.SimpleFilter(
          {
            extract(dst, n, pos) {
              let l = a.extract(dst, n, pos);
              dst.fill(0, Math.max(0, l) * 2);
              return n;
            },
          },
          processor,
        ),
        length = Math.floor(s.length / (tempo ? v : 1));
      check(length < 24000000);
      let z = new AudioBuffer({
          length,
          numberOfChannels: 2,
          sampleRate: s.sampleRate,
        }),
        p = new Float32Array(8192);
      for (let i = 0; i < length; i += 4096) {
        filter.extract(p, 4096);
        for (let j = 0; j < 2; j++) {
          let ch = z.getChannelData(j);
          for (let k = 0; k < 4096 && i + k < length; k++)
            ch[i + k] = p[2 * k + j];
        }
      }
      return makeWav(z);
    }),
    "audio/*",
    "AudioLines",
  );
const ipv4ToNumber = (s) => {
  let a = s.trim().split(".");
  check(
    a.length === 4 && a.every((x) => /^\d{1,3}$/.test(x) && +x < 256),
    "Enter four IPv4 octets.",
  );
  return a.reduce((v, x) => v * 256 + Number(x), 0);
};
const address = (n) =>
  [3, 2, 1, 0].map((i) => Math.floor(n / 256 ** i) % 256).join(".");
devX(
  "IP Address Converter",
  "Convert IPv4 to decimal, binary and hexadecimal",
  [["IP", "192.0.2.1"]],
  (s) => {
    let a = ipv4ToNumber(s);
    return (
      a +
      "\n" +
      a.toString(2).padStart(32, "0") +
      "\n0x" +
      a.toString(16).padStart(8, "0")
    );
  },
);
devX(
  "IPv6 Calculator",
  "Expand an IPv6 address and show its network",
  [["CIDR", "2001:db8::1/64"]],
  wrapLib("bonus", (s) => {
    let [ip, p] = ipLib.IPv6.parseCIDR(s);
    return (
      ip.toNormalizedString() +
      "\nNetwork: " +
      ipLib.IPv6.networkAddressFromCIDR(s).toString() +
      "/" +
      p
    );
  }),
);
for (let split of [false, true])
  devX(
    split ? "Subnet Splitter" : "CIDR Calculator",
    "Calculate IPv4 network boundaries locally",
    [["CIDR", "192.0.2.0/24"], ...(split ? [N("New prefix", 26, 1, 32)] : [])],
    (s, k) => {
      let [v, p] = s.split("/"),
        n = +p;
      check(Number.isInteger(n) && n >= 0 && n <= 32);
      let b = 2 ** (32 - n),
        l = Math.floor(ipv4ToNumber(v) / b) * b;
      if (split) {
        check(k >= n && k - n <= 12 && Number.isInteger(k));
        return Array.from(
          { length: 2 ** (k - n) },
          (_, i) => address(l + i * 2 ** (32 - k)) + "/" + k,
        ).join("\n");
      }
      return (
        "Network: " +
        address(l) +
        "\nLast address: " +
        address(l + b - 1) +
        "\nMask: " +
        address(2 ** 32 - b) +
        "\nAddresses: " +
        b
      );
    },
  );
devX(
  "IP Range to CIDR",
  "Summarize an inclusive address range",
  [
    ["First", "192.0.2.0"],
    ["Last", "192.0.2.254"],
  ],
  (a, b) => {
    let x = ipv4ToNumber(a),
      y = ipv4ToNumber(b),
      r = [];
    check(x <= y);
    while (x <= y) {
      let n = 1;
      while (x % (2 * n) === 0 && x + 2 * n - 1 <= y) n *= 2;
      r.push(address(x) + "/" + (32 - Math.log2(n)));
      x += n;
    }
    return r.join("\n");
  },
);
devX(
  "Regex Patterns",
  "Copy a common starter expression",
  [
    S("Pattern", [
      "Email",
      "HTTP URL",
      "Date",
      "Hex colour",
      "Digits",
      "Whitespace",
    ]),
  ],
  (k) =>
    ({
      Email: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
      "HTTP URL": "^https?://\\S+$",
      Date: "^\\d{4}-\\d{2}-\\d{2}$",
      "Hex colour": "^#(?:[a-fA-F0-9]{3}){1,2}$",
      Digits: "\\d+",
      Whitespace: "\\s+",
    })[k],
);
devX(
  "Git Reference",
  "Look up routine project commands",
  [
    S("Task", [
      "Review changes",
      "Show history",
      "Create a branch",
      "List remotes",
      "Compare commits",
      "Stage a file",
      "Show branches",
      "Clone a repository",
    ]),
  ],
  (k) =>
    ({
      "Review changes": "git status\ngit diff",
      "Show history": "git log --oneline --graph",
      "Create a branch": "git switch -c feature/example",
      "List remotes": "git remote -v",
      "Compare commits": "git diff HEAD~1 HEAD",
      "Stage a file": "git add -- path/to/file",
      "Show branches": "git branch --all",
      "Clone a repository": "git clone <repository-url>",
    })[k],
);
devX(
  "HTTP Headers",
  "Inspect header lines and common meanings",
  [T("Headers", "Content-Type: application/json")],
  (s) =>
    lines(s)
      .map((x) => {
        let a = x.split(":")[0].toLowerCase();
        return (
          x +
          " — " +
          ({
            "content-type": "Media type",
            "content-length": "Body length in bytes",
            "cache-control": "Caching policy",
            accept: "Requested media types",
            "accept-language": "Preferred languages",
            location: "Redirect destination",
            origin: "Request origin",
            etag: "Resource version identifier",
            "user-agent": "Client identifier",
            referer: "Referring page",
            date: "Message creation time",
            server: "Server software",
          }[a] || "Unlisted header")
        );
      })
      .join("\n"),
);
for (let k of ["fetch", "Axios", "cURL", "HTTPie"])
  devX(
    k + " Generator",
    "Build a " + k + " request snippet without sending it",
    [
      ["HTTPS URL", "https://example.com/"],
      S("Method", ["GET", "POST", "PUT", "PATCH"]),
      opt("JSON body"),
    ],
    (s, m, b) => {
      let u = new URL(s);
      check(u.protocol === "https:" && !u.username && !u.password);
      let q = JSON.stringify(u.href),
        data = b ? JSON.parse(b) : undefined;
      if (b) check(m !== "GET", "Use POST, PUT or PATCH for a body.");
      let args = {
        method: m,
        ...(b
          ? { headers: { "Content-Type": "application/json" }, body: b }
          : {}),
      };
      if (k === "fetch") return "fetch(" + q + ", " + json(args) + ")";
      if (k === "Axios")
        return "axios(" + json({ method: m, url: u.href, data }) + ")";
      let quote = (x) => "'" + x.replaceAll("'", "'\\''") + "'";
      return k === "cURL"
        ? "curl -X " +
            m +
            " " +
            quote(u.href) +
            (b ? " --json " + quote(b) : "")
        : "http " +
            m +
            " " +
            quote(u.href) +
            (b ? " Content-Type:application/json --raw " + quote(b) : "");
    },
  );
dev(
  "cURL to Fetch",
  "Translate a simple HTTPS GET example into JavaScript",
  (s) => {
    let m = s.match(/^curl\s+['"]?(https:\/\/[^\s'"]+)['"]?\s*$/);
    check(m, "Use curl followed by one HTTPS URL.");
    return own("fetch-generator").run(m[1], "GET", "");
  },
);
add(
  "Developer",
  "LaTeX Preview",
  "Render a mathematical expression with KaTeX",
  [T("Expression", "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}")],
  wrapLib("typeset", (s) => {
    let d = document.createElement("div");
    d.style.overflow = "auto";
    katexLib.render(s, d, {
      displayMode: true,
      trust: false,
      throwOnError: true,
    });
    return { preview: d };
  }),
);
dev("JSON Tree", "Explore nested objects and arrays", (s) => {
  function tree(k, v) {
    let d = document.createElement(
      v && typeof v === "object" ? "details" : "p",
    );
    if (d.tagName === "DETAILS") {
      let h = document.createElement("summary");
      h.textContent = k + " (" + Object.keys(v).length + ")";
      d.append(h);
      for (let [i, x] of Object.entries(v)) d.append(tree(i, x));
    } else d.textContent = k + ": " + JSON.stringify(v);
    d.style.paddingLeft = "12px";
    return d;
  }
  let p = tree("JSON", JSON.parse(s));
  p.open = true;
  return { preview: p };
});
dev(
  "Markdown Formatter",
  "Normalize Markdown through HTML conversion",
  wrapLib("devkit", (s) =>
    new mdLib({ headingStyle: "atx" }).turndown(cleanMarkup(marked.parse(s))),
  ),
);
plus(
  "Text",
  "Markdown Diff",
  "Compare two rendered documents as plain text",
  [T("First document"), T("Second document")],
  (a, b) =>
    own("text-compare").run(
      ...[a, b].map((x) => own("html-to-text").run(marked.parse(x))),
    ),
);
const metrics = [pos("Weight (kg)", 65), pos("Height (cm)", 170)];
calc(
  "BMI Calculator",
  "Adult BMI estimate. A screening measure only.",
  metrics,
  (w, h) => fmt(w / (h / 100) ** 2) + " kg/m²",
);
calc(
  "Energy Expenditure",
  "Adult Mifflin–St Jeor estimate with an activity multiplier. Not a diet target.",
  [
    ...metrics,
    N("Age", 25, 20, 100),
    S("Equation", ["Male", "Female"]),
    N("Activity multiplier", 1.2, 1, 2.5),
  ],
  (w, h, a, k, m) => {
    let v = 10 * w + 6.25 * h - 5 * a + (k === "Male" ? 5 : -161);
    check(v > 0);
    return (
      "Estimated resting energy: " +
      Math.round(v) +
      " kcal/day\nEstimated daily expenditure: " +
      Math.round(v * m) +
      " kcal/day"
    );
  },
);
block(
  "Placeholder Image",
  "Export a custom labelled placeholder",
  [...WH, C, opt("Label")],
  (w, h, c, l) => {
    let a = canvas(w, h),
      x = a.getContext("2d");
    x.fillStyle = c;
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#fff";
    x.font = "bold " + Math.min(w, h) / 8 + "px sans-serif";
    x.textAlign = "center";
    x.fillText(l || w + " × " + h, w / 2, h * 0.55, w * 0.94);
    return picture(a);
  },
);
block(
  "Colour Vision Simulator",
  "Compare approximate colour perception",
  [C],
  (c) => {
    let [r, g, b] = rgb(c);
    return {
      palette: [
        c,
        toHex([
          r * 0.567 + 0.433 * g,
          r * 0.558 + 0.442 * g,
          g * 0.242 + b * 0.758,
        ]),
        toHex([r * 0.625 + g * 0.375, r * 0.7 + g * 0.3, g * 0.3 + b * 0.7]),
        toHex([
          r * 0.95 + 0.05 * g,
          g * 0.433 + b * 0.567,
          g * 0.475 + b * 0.525,
        ]),
      ],
    };
  },
);
block(
  "Spacing Calculator",
  "Distribute equal gaps between items",
  [pos("Container width", 1200), pos("Item width", 160), N("Items", 5, 2, 500)],
  (w, z, k) => fmt((w - k * z) / (k - 1)) + " px per gap",
);
block(
  "Font Preview",
  "Preview a local system typeface",
  [
    ["Typeface", "Georgia"],
    N("Font size", 46, 8, 200),
    T("Sample", "The quick brown fox jumps over the lazy dog."),
  ],
  (f, n, s) => {
    let d = document.createElement("div");
    d.style.fontFamily = f;
    d.style.fontSize = n + "px";
    d.textContent = s;
    return { preview: d };
  },
);
block(
  "CSS Noise",
  "Generate a tileable SVG noise texture as CSS",
  [pct("Opacity", 25), N("Frequency", 0.65, 0.01, 2)],
  (a, b) =>
    'background-image:url("data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="' +
        b +
        '" stitchTiles="stitch"/></filter><rect width="100%" height="100%" opacity="' +
        a / 100 +
        '" filter="url(#n)"/></svg>',
    ) +
    '");',
);
img(
  "Selective Blur",
  "Blur a rectangular area of a photo",
  [
    N("Left", 0),
    N("Top", 0),
    N("Width", 120, 1),
    N("Height", 80, 1),
    N("Blur radius", 12, 1, 100),
  ],
  (b, l, t, w, h, k) =>
    draw(b, b.width, b.height, (x) => {
      check(l < b.width && t < b.height && "filter" in x);
      x.drawImage(b, 0, 0);
      x.rect(l, t, w, h);
      x.clip();
      x.filter = "blur(" + k + "px)";
      x.drawImage(b, 0, 0);
    }),
);
img(
  "Image Optimizer",
  "Resize and convert a photo to WebP",
  [N("Maximum side", 1440, 1, 4096)],
  (b, n) => {
    let k = Math.min(1, n / Math.max(b.width, b.height));
    return picture(
      draw(b, b.width * k, b.height * k),
      "optimized.webp",
      "image/webp",
      0.8,
    );
  },
);
img(
  "Colour Sampler",
  "Read a pixel at given coordinates",
  [N("X", 0), N("Y", 0)],
  (b, i, j) => {
    check(i < b.width && j < b.height);
    return {
      palette: [
        toHex(
          draw(b).getContext("2d").getImageData(i, j, 1, 1).data.slice(0, 3),
        ),
      ],
    };
  },
  "Pipette",
);
file(
  "Images",
  "Batch Transform",
  "Rotate, mirror, resize and convert photos together",
  [
    N("Maximum width", 1080, 1, 4000),
    S("Rotate", ["0", "90", "180", "270"]),
    S("Mirror", ["No", "Yes"]),
    S("Format", ["png", "jpeg", "webp"]),
  ],
  async (fs, w, a, m, t) => {
    let list = [];
    for (let f of fs) {
      let b = await createImageBitmap(f),
        flip = a === "90" || a === "270",
        k = Math.min(w / (flip ? b.height : b.width), 1),
        c = draw(
          b,
          (flip ? b.height : b.width) * k,
          (flip ? b.width : b.height) * k,
          (x, w, h) => {
            x.translate(w / 2, h / 2);
            x.scale(m === "Yes" ? -k : k, k);
            x.rotate((+a * Math.PI) / 180);
            x.drawImage(b, -b.width / 2, -b.height / 2);
          },
        );
      list.push([
        list.length + 1 + "-" + f.name + "." + t,
        await blob(t === "jpeg" ? jpg(c) : c, "image/" + t),
      ]);
      b.close();
    }
    return zipOut(list);
  },
  formats,
);
many();
file(
  "Images",
  "Image Viewer",
  "Preview the original image with file size",
  [],
  ([f]) => ({ blob: f, name: f.name }),
  formats,
);
file(
  "Files",
  "Folder Overview",
  "Group selected files by extension and size",
  [],
  (fs) => {
    let a = new Map();
    for (let f of fs) {
      let e = f.name.split(".").pop().toLowerCase(),
        g = a.get(e) || [0, 0];
      g[0]++;
      g[1] += f.size;
      a.set(e, g);
    }
    return [...a]
      .map(([k, [n, b]]) => k + " • " + n + " files • " + size(b))
      .join("\n");
  },
);
many();
file(
  "PDF",
  "PDF Image Extractor",
  "Extract embedded raster images into a ZIP",
  [],
  async ([f]) => {
    let L = await paperLib();
    return readPDF(f, async (d) => {
      let a = [];
      for (let i = 1; i <= d.numPages; i++) {
        let p = await d.getPage(i),
          ops = await p.getOperatorList();
        for (let [j, k] of ops.fnArray.entries())
          if (
            k === L.OPS.paintImageXObject ||
            k === L.OPS.paintInlineImageXObject
          ) {
            let key = ops.argsArray[j][0],
              im =
                typeof key === "string"
                  ? await new Promise((ok) =>
                      (key.startsWith("g_") ? p.commonObjs : p.objs).get(
                        key,
                        ok,
                      ),
                    )
                  : key;
            let c = canvas(im.width, im.height),
              x = c.getContext("2d");
            if (im.bitmap) x.drawImage(im.bitmap, 0, 0);
            else if (im.data) {
              let data = x.createImageData(im.width, im.height);
              for (let l = 0; l < data.data.length / 4; l++) {
                let offset = l * 4;
                if (im.kind === 1) {
                  let bit =
                    im.data[
                      Math.floor(l / im.width) * Math.ceil(im.width / 8) +
                        Math.floor((l % im.width) / 8)
                    ] &
                    (128 >> ((l % im.width) % 8));
                  data.data.set(
                    bit ? [255, 255, 255, 255] : [0, 0, 0, 255],
                    offset,
                  );
                } else {
                  let n = im.kind === 3 ? 4 : 3;
                  data.data.set(im.data.slice(l * n, l * n + n), offset);
                  if (n === 3) data.data[offset + 3] = 255;
                }
              }
              x.putImageData(data, 0, 0);
            } else continue;
            a.push(["page-" + i + "-" + j + ".png", await blob(c)]);
          }
      }
      check(a.length, "No embedded raster images found.");
      return zipOut(a);
    });
  },
  pdfType,
);
file(
  "PDF",
  "Open Password PDF",
  "Save an unprotected copy using the correct password and document permissions",
  [pw("Document password")],
  wrapLib("pdfkit", async ([f], p) => {
    let d = await coreLib.PDF.load(new Uint8Array(await f.arrayBuffer()), {
      credentials: p,
    });
    d.removeProtection();
    return asFile("opened.pdf", await d.save(), pdfType);
  }),
  pdfType,
);
sec(
  "JWT Signer",
  "Sign test claims locally with HS256. Use a disposable development key.",
  [T("Claims", '{"sub":"example"}'), pw("Development key • at least 32 bytes")],
  wrapLib("authkit", (s, k) => {
    check(encode(k).length >= 32);
    return new joseLib.SignJWT(JSON.parse(s))
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(encode(k));
  }),
);
sec(
  "TOTP Generator",
  "Generate a six-digit code for a local test secret. Do not enter production credentials.",
  [pw("Test Base32 secret")],
  wrapLib("authkit", (s) =>
    new authLib.TOTP({
      secret: authLib.Secret.fromBase32(s.trim().toUpperCase()),
      digits: 6,
      period: 30,
      algorithm: "SHA1",
    }).generate(),
  ),
);
sec(
  "SSH Key Generator",
  "Generate an RSA signing pair for SSH. Keep the downloaded private key protected.",
  [],
  async () => {
    let api = crypto.subtle,
      pair = await api.generateKey(
        {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 3072,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["sign", "verify"],
      ),
      pub = await api.exportKey("jwk", pair.publicKey),
      priv = await api.exportKey("pkcs8", pair.privateKey),
      b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))),
      decode = (s) => atob(s.replaceAll("-", "+").replaceAll("_", "/")),
      pack = (s) =>
        String.fromCharCode(0, 0, s.length >> 8, s.length & 255) + s,
      n = decode(pub.n),
      key =
        "ssh-rsa " +
        btoa(
          pack("ssh-rsa") +
            pack(decode(pub.e)) +
            pack((n.charCodeAt(0) > 127 ? "\0" : "") + n),
        );
    return zipOut([
      ["id_rsa.pub", key + "\n"],
      [
        "id_rsa",
        "-----BEGIN PRIVATE KEY-----\n" +
          b64(priv)
            .match(/.{1,64}/g)
            .join("\n") +
          "\n-----END PRIVATE KEY-----\n",
      ],
    ]);
  },
);
devX(
  "JavaScript Playground",
  "Run small snippets in an isolated QuickJS worker without network or DOM access",
  [
    T(
      "Code",
      "const values = [1, 2, 3];\nconsole.log(values.map(n => n * n));",
    ),
  ],
  (s) =>
    new Promise((ok, no) => {
      let w = new Worker(new URL("sandbox.js", document.baseURI)),
        timer = setTimeout(() => {
          w.terminate();
          no(Error("Execution timed out."));
        }, 6000);
      w.onmessage = (e) => {
        clearTimeout(timer);
        w.terminate();
        ok(e.data);
      };
      w.onerror = () => {
        clearTimeout(timer);
        w.terminate();
        no(Error("Your browser could not load QuickJS."));
      };
      w.postMessage(s);
    }),
);
pdf(
  "Remove PDF Watermark",
  "Remove standard watermark annotations from your own PDFs. Embedded page artwork stays intact.",
  [S("Also remove stamp annotations?", ["No", "Yes"])],
  (d, p, [k]) => {
    let n = 0;
    for (let page of p) {
      let anns = page.node.Annots();
      if (!anns) continue;
      for (let i = anns.size() - 1; i >= 0; i--) {
        let a = anns.lookup(i);
        if (!(a instanceof PDFLib.PDFDict)) continue;
        let kind = a.lookup(PDFLib.PDFName.of("Subtype"))?.toString();
        if (kind === "/Watermark" || (kind === "/Stamp" && k === "Yes")) {
          anns.remove(i);
          n++;
        }
      }
    }
    check(
      n,
      "No matching annotations found. Use Cover in PDF Editor for visible artwork.",
    );
  },
);
img(
  "Photo Patch",
  "Blend a rectangular mark into a simple background on your own image",
  [N("Left", 15), N("Top", 15), N("Width", 64, 1), N("Height", 22, 1)],
  (b, l, t, w, h) => {
    check(
      l >= 1 &&
        t >= 1 &&
        l + w < b.width &&
        t + h < b.height &&
        [l, t, w, h].every(Number.isInteger),
      "Choose a rectangle at least one pixel inside every edge.",
    );
    return pixels(b, (p, W) => {
      let read = (x, y, j) => p[(y * W + x) * 4 + j];
      for (let i = 0; i < w; i++)
        for (let k = 0; k < h; k++) {
          let x = l + i,
            y = t + k,
            a = (i + 1) / (w + 1),
            z = (k + 1) / (h + 1),
            u = 1 / Math.min(i + 1, w - i),
            v = 1 / Math.min(k + 1, h - k);
          for (let j = 0; j < 4; j++)
            p[(y * W + x) * 4 + j] =
              ((read(l - 1, y, j) * (1 - a) + read(l + w, y, j) * a) * u +
                (read(x, t - 1, j) * (1 - z) + read(x, t + h, j) * z) * v) /
              (u + v);
        }
    });
  },
);

// Document and spreadsheet workflows
{
  const workbook = ".xlsx,.xls,.ods",
    xlsxType =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const readBook = async (f) =>
    XLSX.read(await f.arrayBuffer(), { cellFormula: false, cellHTML: false });
  const toBook = (arrays) => {
    const wb = XLSX.utils.book_new();
    arrays.forEach(([name, rows], i) => {
      check(rows.length, "Empty sheet");
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet(rows),
        (i + 1 + " " + name.replace(/[\\/?*:[\]']/g, " ")).slice(0, 31),
      );
    });
    return asFile(
      "workbook.xlsx",
      XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true }),
      xlsxType,
    );
  };
  const table = (book, n) => {
    const sheet = book.Sheets[n];
    check(sheet?.["!ref"], "No data on this sheet.");
    const { s, e } = XLSX.utils.decode_range(sheet["!ref"]);
    check(
      (1 + e.r - s.r) * (1 + e.c - s.c) <= 1000000,
      "Choose a sheet below one million cells.",
    );
    return XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      raw: false,
      blankrows: false,
    });
  };
  for (let [label, desc, convert] of [
    [
      "CSV",
      "Export a sheet as comma-separated values",
      (rows) => asFile("sheet.csv", "\ufeff" + out(rows), "text/csv"),
    ],
    [
      "JSON",
      "Export rows as objects using the first row as keys",
      ([h, ...rows]) => {
        check(
          h?.every((x) => String(x).trim()) && new Set(h).size === h.length,
          "Use unique nonblank headers.",
        );
        return json(
          rows.map((row) => Object.fromEntries(h.map((k, i) => [k, row[i]]))),
        );
      },
    ],
    [
      "Markdown",
      "Create a Markdown table for notes or a README",
      (rows) => own("csv-to-markdown").run(out(rows)),
    ],
  ])
    file(
      "Data",
      "Excel to " + label,
      desc,
      [N("Sheet number", 1, 1, 10000)],
      wrapLib("sheet", async ([f], i) => {
        let b = await readBook(f);
        check(
          b.SheetNames[i - 1],
          "Choose a sheet from 1 to " + b.SheetNames.length,
        );
        return convert(table(b, b.SheetNames[i - 1]));
      }),
      workbook,
    );
  file(
    "Data",
    "Workbook Summary",
    "List sheet names, used ranges and visibility",
    [],
    wrapLib("sheet", async ([f]) => {
      let b = await readBook(f);
      return b.SheetNames.map(
        (n, i) =>
          i +
          1 +
          ". " +
          n +
          " · " +
          (b.Sheets[n]["!ref"] || "empty") +
          (b.Workbook?.Sheets?.[i]?.Hidden ? " · hidden" : ""),
      ).join("\n");
    }),
    workbook,
  );
  file(
    "Data",
    "Merge Workbooks",
    "Combine visible sheets into one XLSX, keeping displayed values only",
    [],
    wrapLib("sheet", async (fs) => {
      let sheets = [];
      for (let f of fs) {
        let b = await readBook(f);
        b.SheetNames.forEach((n, i) => {
          if (!b.Workbook?.Sheets?.[i]?.Hidden && b.Sheets[n]["!ref"])
            sheets.push([n, table(b, n)]);
        });
      }
      check(sheets.length, "No visible data.");
      return toBook(sheets);
    }),
    workbook,
  );
  many();
  file(
    "Data",
    "Split Workbook",
    "Download each visible nonempty sheet as a CSV in one ZIP",
    [],
    wrapLib("sheet", async ([f]) => {
      let b = await readBook(f),
        a = [];
      b.SheetNames.forEach((n, i) => {
        if (!b.Workbook?.Sheets?.[i]?.Hidden && b.Sheets[n]["!ref"])
          a.push([
            i + 1 + "-" + n.replace(/[^a-z0-9_-]/gi, "_") + ".csv",
            "\ufeff" + out(table(b, n)),
          ]);
      });
      check(a.length, "No visible data.");
      return zipOut(a);
    }),
    workbook,
  );
  file(
    "Data",
    "CSV to Excel",
    "Put one or more CSV files into separate Excel sheets",
    [],
    wrapLib("sheet", async (fs) =>
      toBook(
        await Promise.all(
          fs.map(async (f) => [f.name.slice(0, -4), csv(await f.text())]),
        ),
      ),
    ),
    ".csv",
  );
  many();
  add(
    "Data",
    "JSON to Excel",
    "Create an XLSX from an array of records",
    [T("Records", '[{"item":"Notebook","quantity":3}]')],
    wrapLib("sheet", (s) => {
      let a = JSON.parse(s);
      check(
        Array.isArray(a) &&
          a.length &&
          a.every((x) => x && typeof x === "object" && !Array.isArray(x)),
        "Enter an array of records.",
      );
      let h = unique(a.flatMap(Object.keys));
      check(h.length && a.length * h.length <= 1e6);
      return toBook([
        [
          "Data",
          [
            h,
            ...a.map((r) =>
              h.map((k) =>
                !Object.hasOwn(r, k)
                  ? ""
                  : typeof r[k] === "object"
                    ? JSON.stringify(r[k])
                    : r[k],
              ),
            ),
          ],
        ],
      ]);
    }),
  );
  file(
    "Data",
    "Stack CSV Files",
    "Append rows from CSV files with matching column headers",
    [],
    async (fs) => {
      let a = [];
      for (let f of fs) {
        let [h, ...r] = csv(await f.text());
        if (!a.length) a.push(h);
        check(json(h) === json(a[0]), "Mismatched headers in " + f.name);
        for (const line of r) a.push(line);
      }
      return asFile("combined.csv", out(a), "text/csv");
    },
    ".csv",
  );
  many();
  file(
    "Data",
    "Split CSV File",
    "Create smaller CSV files with a header on each part",
    [N("Rows per file", 500, 1)],
    async ([f], n) => {
      let [h, ...r] = csv(await f.text());
      check(
        Number.isInteger(n) && r.length && Math.ceil(r.length / n) <= 500,
        "Choose a whole row count and up to 500 parts.",
      );
      let entries = [];
      for (let i = 0; i < r.length; i += n)
        entries.push([
          "part-" + (entries.length + 1) + ".csv",
          out([h, ...r.slice(i, i + n)]),
        ]);
      return zipOut(entries);
    },
    ".csv",
  );
  file(
    "Files",
    "Word to Text",
    "Extract plain text from a DOCX document",
    [],
    wrapLib(
      "word",
      async ([f]) =>
        (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() }))
          .value,
    ),
    ".docx",
  );
  file(
    "Files",
    "Word to Markdown",
    "Turn DOCX headings, lists and paragraphs into Markdown without images",
    [],
    wrapLib("word", async ([f]) => {
      await Promise.all(["devkit", "purify.min"].map(loadLib));
      let html = await mammoth.convertToHtml(
        { arrayBuffer: await f.arrayBuffer() },
        { convertImage: mammoth.images.imgElement(() => ({ src: "" })) },
      );
      return new mdLib().turndown(cleanMarkup(html.value));
    }),
    ".docx",
  );
  file(
    "Images",
    "Batch Photo Size Target",
    "Fit each photo under the same KB limit and download a ZIP",
    [N("Maximum KB per photo", 100, 1, 50000)],
    async (fs, k) => {
      const entries = [];
      for (let f of fs) {
        const result = await own("photo-size-target").run([f], k);
        entries.push([
          entries.length +
            1 +
            "-" +
            f.name.replace(/\.[^.]+$/, "").replace(/[^\w-]/g, "_") +
            ".jpg",
          result.blob,
        ]);
      }
      return zipOut(entries);
    },
    formats,
  );
  many();
  file(
    "Images",
    "Batch Watermark",
    "Stamp a credit in the bottom right corner of every photo",
    [["Credit", "© Studio"], N("Opacity (%)", 75, 1, 100)],
    async (fs, s, v) => {
      let a = [];
      for (let f of fs) {
        let b = await createImageBitmap(f);
        try {
          let c = draw(b),
            x = c.getContext("2d"),
            p = c.width / 30;
          x.font = "bold " + p + "px sans-serif";
          x.textAlign = "right";
          x.globalAlpha = v / 100;
          x.fillStyle = "white";
          x.shadowBlur = p / 6;
          x.shadowColor = "black";
          x.fillText(
            s,
            c.width - p,
            c.height - Math.min(p, c.height / 5),
            c.width * 0.9,
          );
          a.push([a.length + 1 + ".png", await blob(c)]);
        } finally {
          b.close();
        }
      }
      return zipOut(a);
    },
    formats,
  );
  many();
  pdf(
    "PDF Form Data",
    "Extract field names and current form values as JSON",
    [],
    (doc) =>
      json(
        Object.fromEntries(
          doc
            .getForm()
            .getFields()
            .map((f) => [
              f.getName(),
              f.getText?.() ?? f.isChecked?.() ?? f.getSelected?.() ?? null,
            ]),
        ),
      ),
  );
  pdf(
    "PDF Page Groups",
    "Split into files of a fixed page count inside a ZIP",
    [N("Pages in each group", 2, 1)],
    async (doc, p, [n]) => {
      check(
        Number.isInteger(n) && Math.ceil(p.length / n) <= 300,
        "Use a whole number with no more than 300 groups.",
      );
      let a = [];
      for (let i = 0; i < p.length; i += n) {
        let part = await copyPages(
          doc,
          p.slice(i, i + n).map((_, j) => i + j),
        );
        a.push([
          "pages-" + (i + 1) + "-" + (i + part.getPageCount()) + ".pdf",
          await part.save(),
        ]);
      }
      return zipOut(a);
    },
  );
  pdf(
    "PDF Print Copies",
    "Repeat a document in collated order for printing",
    [N("Copies", 2, 1, 50)],
    async (doc, p, [n]) => {
      check(
        Number.isInteger(n) && p.length * n <= 1000,
        "Limit the result to 1,000 pages.",
      );
      return copyPages(
        doc,
        Array.from({ length: n * p.length }, (_, i) => i % p.length),
      );
    },
  );
}

{
  // Adapted from ToolBox, Copyright 2026 Vishal Arora, MIT. See lib/credits.txt.
  const segmenterCache = /* @__PURE__ */ new Map();
  function getSegmenter(granularity, locale = "en") {
    const key = `${granularity}:${locale}`;
    if (segmenterCache.has(key)) {
      return segmenterCache.get(key) ?? null;
    }
    let instance = null;
    try {
      const IntlAny = Intl;
      if (typeof IntlAny.Segmenter === "function") {
        instance = new IntlAny.Segmenter(locale, { granularity });
      }
    } catch {
      instance = null;
    }
    segmenterCache.set(key, instance);
    return instance;
  }
  function segmentGraphemes(text) {
    if (!text) return [];
    const seg = getSegmenter("grapheme");
    if (seg) {
      const out = [];
      for (const part of seg.segment(text)) {
        out.push(part.segment);
      }
      return out;
    }
    return Array.from(text);
  }
  function countGraphemes(text) {
    if (!text) return 0;
    const seg = getSegmenter("grapheme");
    if (seg) {
      let count = 0;
      for (const _part of seg.segment(text)) {
        count++;
      }
      return count;
    }
    return Array.from(text).length;
  }
  function extractWordTokens(text, locale = "en") {
    if (!text) return [];
    const seg = getSegmenter("word", locale);
    if (seg) {
      const words = [];
      for (const part of seg.segment(text)) {
        if (part.isWordLike) {
          words.push(part.segment);
        }
      }
      return words;
    }
    return text.match(/[\p{L}\p{N}_]+/gu) ?? [];
  }
  function extractSentences(text, locale = "en") {
    if (!text.trim()) return [];
    const seg = getSegmenter("sentence", locale);
    if (seg) {
      const sentences = [];
      for (const part of seg.segment(text)) {
        const trimmed = part.segment.trim();
        if (trimmed.length > 0) {
          sentences.push(trimmed);
        }
      }
      return sentences;
    }
    return text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const textEncoder = new TextEncoder();
  function estimateSyllables(word) {
    const clean = word.toLowerCase().replace(/[^a-z]/g, "");
    if (!clean) return 1;
    if (clean.length <= 3) return 1;
    const stripped = clean
      .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
      .replace(/^y/, "");
    const groups = stripped.match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
  }
  const passage =
    "Simple ideas are easy to share. Test your draft with a short example before publishing.";
  const sampleText = T("Text", passage);
  add(
    "Text",
    "Reading Ease",
    "Estimate the Flesch reading ease and grade level of English prose",
    [sampleText],
    (s) => {
      const w = extractWordTokens(s).filter((v) => /[a-z]/i.test(v)),
        n = extractSentences(s).length;
      check(n && w.length, "Enter English sentences.");
      let ratio = w.reduce((a, x) => a + estimateSyllables(x), 0) / w.length,
        avg = w.length / n;
      return (
        "Reading ease  " +
        (206.835 - 1.015 * avg - 84.6 * ratio).toFixed(1) +
        "\nEstimated grade  " +
        Math.max(0, 0.39 * avg + 11.8 * ratio - 15.59).toFixed(1) +
        "\nWords per sentence  " +
        avg.toFixed(1)
      );
    },
  );
  add(
    "Text",
    "Long Sentence Finder",
    "Show sentences above a word limit",
    [sampleText, N("Word limit", 8, 1)],
    (s, n) =>
      extractSentences(s)
        .map((v) => [extractWordTokens(v).length, v])
        .filter(([l]) => l > n)
        .map(([l, x]) => l + " words — " + x)
        .join("\n\n") || "All sentences fit.",
  );
  add(
    "Text",
    "Sentence Splitter",
    "Put one sentence per line for translation or editing",
    [sampleText],
    (s) => extractSentences(s).join("\n"),
  );
  add(
    "Text",
    "Grapheme Trimmer",
    "Shorten text without splitting emoji or combined characters",
    [sampleText, N("Character limit", 50, 1)],
    (s, n) => segmentGraphemes(s).slice(0, n).join(""),
  );
  add(
    "Text",
    "Emoji Extractor",
    "Collect unique emoji including skin tones and joined sequences",
    [T("Text", "Hello 👋🏾 🌱")],
    (s) =>
      unique(
        segmentGraphemes(s).filter((v) =>
          /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(v),
        ),
      ).join(" "),
  );
  add(
    "Text",
    "Subtitle to Transcript",
    "Remove timestamps, cues and styling from SRT and WebVTT",
    [T("Subtitles", "1\n00:00:01,000 --> 00:00:04,000\nWelcome to NimKit.")],
    (s) =>
      s
        .trim()
        .split(/\r?\n\s*\r?\n/)
        .map((x) => {
          let l = lines(x),
            i = l.findIndex((t) => t.includes("-->"));
          return i < 0
            ? ""
            : l
                .slice(i + 1)
                .join(" ")
                .replace(/<[^>]*>/g, "");
        })
        .filter(Boolean)
        .join("\n"),
  );
  add(
    "Text",
    "List Comparison",
    "Find common items and differences between two lists",
    [T("First list", "Apple\nPear"), T("Second list", "Pear\nMango")],
    (a, b) => {
      let [x, y] = [a, b].map(
        (s) =>
          new Set(
            lines(s)
              .map((v) => v.trim())
              .filter(Boolean),
          ),
      );
      return [
        "Both",
        ...[...x].filter((v) => y.has(v)),
        "",
        "Only in first",
        ...[...x].filter((v) => !y.has(v)),
        "",
        "Only in second",
        ...[...y].filter((v) => !x.has(v)),
      ].join("\n");
    },
  );
  add(
    "Text",
    "Line Filter",
    "Keep or remove lines containing a word or phrase",
    [sampleText, ["Find", "draft"], S("Action", ["Keep", "Remove"])],
    (s, k, m) =>
      lines(s)
        .filter(
          (v) => v.toLowerCase().includes(k.toLowerCase()) === (m === "Keep"),
        )
        .join("\n"),
  );
  add(
    "Text",
    "Wrap Paragraphs",
    "Wrap prose to a chosen character width without breaking words",
    [sampleText, N("Characters", 40, 1)],
    (s, n) =>
      lines(s)
        .map((l) => {
          let a = [""];
          for (let w of l.trim().split(/\s+/)) {
            if (
              a.at(-1) &&
              countGraphemes(a.at(-1)) + 1 + countGraphemes(w) > n
            )
              a.push(w);
            else a[a.length - 1] = (a.at(-1) + " " + w).trim();
          }
          return a.join("\n");
        })
        .join("\n"),
  );
  add(
    "Students",
    "Resume Keyword Match",
    "Compare explicit skills with your résumé text. This is a word check, not a hiring prediction.",
    [
      T("Résumé text", "Built Python dashboards using SQL."),
      T("Skills, comma-separated", "Python, SQL, Power BI"),
    ],
    (s, k) => {
      let a = unique(
        k
          .split(/[,\n]/)
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean),
      );
      check(a.length && a.length < 501, "Enter 1 to 500 skills.");
      let t = s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
        .replace(/\.( |$)/g, "$1");
      let found = a.filter((x) => (" " + t + " ").includes(" " + x + " "));
      return (
        found.length +
        " of " +
        a.length +
        " phrases found\n\nPresent\n" +
        (found.join(", ") || "None") +
        "\n\nMissing\n" +
        (a.filter((x) => !found.includes(x)).join(", ") || "None")
      );
    },
  );
  add(
    "Students",
    "Speaking Time",
    "Plan a talk with a speaking pace and breaks",
    [sampleText, N("Words per minute", 130, 1), N("Breaks in seconds", 5)],
    (s, n, b) => {
      const sec = Math.ceil((extractWordTokens(s).length * 60) / n + b);
      return Math.floor(sec / 60) + " min " + (sec % 60) + " sec";
    },
  );
  add(
    "Students",
    "Attendance Recovery",
    "Find consecutive classes needed or how many you can miss",
    [
      N("Attended", 46),
      N("Classes held", 65, 1),
      N("Target percent", 75, 1, 100),
    ],
    (a, h, t) => {
      check(
        a <= h && [a, h].every(Number.isInteger),
        "Enter whole counts with attended ≤ held.",
      );
      if (100 * a >= t * h)
        return "Classes you can miss  " + Math.floor((100 * a - t * h) / t);
      return t === 100
        ? "100% is unreachable after an absence."
        : "Attend the next " +
            Math.ceil((t * h - 100 * a) / (100 - t)) +
            " classes.";
    },
  );
  add(
    "Students",
    "Semester GPA Target",
    "Estimate the next GPA needed for a cumulative target",
    [
      N("Current GPA", 7.6, 0, 10),
      N("Completed credits", 100, 1),
      N("Next credits", 24, 1),
      N("Target GPA", 8, 0, 10),
    ],
    (g, c, n, t) => {
      let v = (t * (c + n) - g * c) / n;
      return v > 10
        ? "Above 10. Highest possible cumulative GPA is " +
            fmt((10 * n + g * c) / (n + c))
        : "Required GPA  " + fmt(Math.max(0, v));
    },
  );
  add(
    "Students",
    "Exam Time Planner",
    "Budget writing time by question marks with review time set aside",
    [
      ["Question marks", "5 5 10 10 20"],
      N("Minutes", 120, 1),
      N("Review minutes", 10),
    ],
    (s, m, r) => {
      let a = numbers(s);
      check(a.every((v) => v > 0) && r < m);
      let rate = (m - r) / a.reduce((x, y) => x + y);
      return a
        .map((v, i) => "Q" + (i + 1) + "   " + (v * rate).toFixed(1) + " min")
        .join("\n");
    },
  );
  add(
    "Students",
    "Negative Marking",
    "Score an exam with a penalty for incorrect answers",
    [
      N("Correct", 40),
      N("Incorrect", 8),
      N("Marks each", 1),
      N("Penalty each", 0.25),
    ],
    (c, w, m, p) => fmt(c * m - w * p) + " marks",
  );
  add(
    "Students",
    "Revision Calendar",
    "Download spaced review dates for your calendar",
    [
      ["Topic", "Linear algebra"],
      ["Start date", new Date().toISOString().slice(0, 10), "date"],
      ["Days after start", "1, 3, 7, 14, 30"],
    ],
    (s, d, k) => {
      let days = unique(numbers(k));
      check(
        days.length <= 100 &&
          days.every((n) => Number.isInteger(n) && n >= 0 && n <= 3650),
      );
      let dt = (n) =>
          new Date(Date.parse(d) + n * 86400000)
            .toISOString()
            .slice(0, 10)
            .replaceAll("-", ""),
        stamp =
          new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
      return asFile(
        "revision.ics",
        [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//NimKit//Review//EN",
          ...days.flatMap((n) => [
            "BEGIN:VEVENT",
            "UID:" + crypto.randomUUID() + "@nimkit",
            "DTSTAMP:" + stamp,
            "DTSTART;VALUE=DATE:" + dt(n),
            "DTEND;VALUE=DATE:" + dt(n + 1),
            "SUMMARY:Review " +
              s.replace(/[\r\n]/g, " ").replace(/[\\;,]/g, "\\$&"),
            "END:VEVENT",
          ]),
          "END:VCALENDAR",
          "",
        ].join("\r\n"),
        "text/calendar",
      );
    },
  );
}
{
  const calcNew = (n, d, fields, f) =>
    add("Calculators", n, d, fields, (...args) => {
      let v = f(...args);
      return typeof v === "number" ? fmt(v) : v;
    });
  const xy = [
      ["X values", "1 2 3 4 5"],
      ["Y values", "2 4 5 8 10"],
    ],
    series = [["Values", "2 4 6 8 10"]];
  const sum = (a) => a.reduce((v, x) => v + x, 0),
    mean = (a) => sum(a) / a.length;
  const center = (a) => {
    let m = mean(a);
    return a.map((x) => x - m);
  };
  const dot = (a, b) => sum(a.map((x, i) => x * b[i]));
  function pairs(a, b) {
    let x = numbers(a),
      y = numbers(b);
    check(
      x.length === y.length && x.length >= 2,
      "Provide equal lists with at least two values.",
    );
    return [x, y];
  }
  calcNew(
    "Linear Regression",
    "Fit a straight line and predict a value",
    [...xy, N("Predict at X", 6, -1e12)],
    (a, b, n) => {
      let [x, y] = pairs(a, b),
        u = center(x),
        m = dot(u, center(y)) / dot(u, u),
        c = mean(y) - m * mean(x);
      return (
        "Slope  " +
        fmt(m) +
        "\nIntercept  " +
        fmt(c) +
        "\nPrediction  " +
        fmt(m * n + c)
      );
    },
  );
  calcNew(
    "Pearson Correlation",
    "Measure linear association between two numeric lists",
    xy,
    (a, b) => {
      let [x, y] = pairs(a, b).map(center);
      return dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y));
    },
  );
  calcNew(
    "Cosine Similarity",
    "Compare the direction of two numeric vectors",
    xy,
    (a, b) => {
      let [x, y] = pairs(a, b);
      return dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y));
    },
  );
  calcNew(
    "Prediction Error",
    "Measure MAE, MSE and RMSE for model outputs",
    [
      ["Actual", "1 2 3"],
      ["Predicted", "1.2 2 2.5"],
    ],
    (a, b) => {
      let [x, y] = pairs(a, b),
        d = x.map((v, i) => v - y[i]),
        m = mean(d.map((v) => v * v));
      return (
        "MAE  " +
        fmt(mean(d.map(Math.abs))) +
        "\nMSE  " +
        fmt(m) +
        "\nRMSE  " +
        fmt(Math.sqrt(m))
      );
    },
  );
  calcNew(
    "Classification Metrics",
    "Compute precision, recall, accuracy and F1 from a confusion matrix",
    [
      N("True positives", 45),
      N("False positives", 6),
      N("True negatives", 34),
      N("False negatives", 5),
    ],
    (a, b, c, d) => {
      let show = (x) =>
        Number.isFinite(x) ? (100 * x).toFixed(2) + "%" : "Undefined";
      return (
        "Precision  " +
        show(a / (a + b)) +
        "\nRecall  " +
        show(a / (a + d)) +
        "\nAccuracy  " +
        show((a + c) / (a + b + c + d)) +
        "\nF1  " +
        show((2 * a) / (2 * a + b + d))
      );
    },
  );
  calcNew(
    "Z Score",
    "Measure distance from a population mean in standard deviations",
    [
      N("Value", 75, -1e12),
      N("Mean", 65, -1e12),
      N("Standard deviation", 5, 0.000001),
    ],
    (x, m, s) => (x - m) / s,
  );
  calcNew(
    "Moving Average",
    "Smooth an ordered series using a trailing window",
    [...series, N("Window", 3, 1)],
    (s, k) => {
      let a = numbers(s);
      check(
        Number.isInteger(k) && k <= a.length,
        "Use a whole window within the series.",
      );
      let v = sum(a.slice(0, k)),
        r = [fmt(v / k)];
      for (let i = k; i < a.length; i++) {
        v += a[i] - a[i - k];
        r.push(fmt(v / k));
      }
      return r.join("\n");
    },
  );
  calcNew(
    "Outlier Finder",
    "Flag values outside the 1.5 IQR fences using interpolated quartiles",
    [["Values", "1 2 3 4 5 99"]],
    (s) => {
      let a = numbers(s).sort((x, y) => x - y);
      check(a.length >= 4, "Enter at least four values.");
      function q(t) {
        let i = (a.length - 1) * t,
          l = Math.floor(i);
        return a[l] + (i - l) * (a[Math.ceil(i)] - a[l]);
      }
      let l = q(0.25),
        h = q(0.75),
        v = 1.5 * (h - l);
      return (
        "Range  " +
        fmt(l - v) +
        " to " +
        fmt(h + v) +
        "\nOutliers  " +
        (a.filter((x) => x < l - v || x > h + v).join(", ") || "None")
      );
    },
  );
  calcNew(
    "Min Max Scaling",
    "Rescale a series into the interval from zero to one",
    series,
    (s) => {
      let a = numbers(s),
        l = a.reduce((x, y) => Math.min(x, y)),
        h = a.reduce((x, y) => Math.max(x, y));
      check(h > l, "Provide different values.");
      return a.map((v) => fmt((v - l) / (h - l))).join("\n");
    },
  );
  calcNew(
    "Permutations and Combinations",
    "Count ordered and unordered choices without repetition",
    [N("Items", 10, 1, 1000), N("Chosen", 3, 0, 1000)],
    (n, k) => {
      check(k <= n && [n, k].every(Number.isInteger));
      let a = 1n,
        b = 1n;
      for (let i = 0; i < k; i++) {
        a *= BigInt(n - i);
        b *= BigInt(i + 1);
      }
      return "Ordered  " + a + "\nUnordered  " + a / b;
    },
  );
  calcNew(
    "Arithmetic Sequence",
    "Find the nth term and sum of a sequence with a fixed difference",
    [N("First term", 2, -1e9), N("Difference", 3, -1e9), N("Term", 10, 1)],
    (a, d, n) => {
      check(Number.isInteger(n));
      let z = a + (n - 1) * d;
      return "Term  " + fmt(z) + "\nSum  " + fmt((n * (a + z)) / 2);
    },
  );
  calcNew(
    "Geometric Sequence",
    "Find the nth term and sum of a sequence with a fixed ratio",
    [N("First term", 2, -1e9), N("Ratio", 2, -1e9), N("Term", 8, 1)],
    (a, r, n) => {
      check(Number.isInteger(n));
      return (
        "Term  " +
        fmt(a * r ** (n - 1)) +
        "\nSum  " +
        fmt(r === 1 ? a * n : (a * (1 - r ** n)) / (1 - r))
      );
    },
  );
  calcNew(
    "Distance Between Points",
    "Calculate distance and midpoint in a coordinate plane",
    ["X1", "Y1", "X2", "Y2"].map((k, i) => N(k, [0, 0, 3, 4][i], -1e12)),
    (a, b, c, d) =>
      "Distance  " +
      fmt(Math.hypot(a - c, b - d)) +
      "\nMidpoint  (" +
      fmt((a + c) / 2) +
      ", " +
      fmt((b + d) / 2) +
      ")",
  );
  calcNew(
    "Linear System Solver",
    "Solve ax + by = c and dx + ey = f",
    Array.from("abcdef", (k, i) => N(k, [2, 3, 7, 1, -1, 1][i], -1e12)),
    (a, b, c, d, e, f) => {
      let det = a * e - b * d;
      check(det, "There is no unique solution.");
      return (
        "x = " +
        fmt((c * e - b * f) / det) +
        "\ny = " +
        fmt((a * f - c * d) / det)
      );
    },
  );
}
