const libs = {};
function loadLib(name) {
  return (libs[name] ??= new Promise((ok, bad) => {
    let s = document.createElement("script");
    s.src = "lib/" + name + ".js";
    s.onload = ok;
    s.onerror = () => {
      delete libs[name];
      bad(Error("Unable to load this tool. Reload and retry."));
    };
    document.head.append(s);
  }));
}
const canvas = (w, h) => {
  check(
    w >= 1 && h >= 1 && w * h <= 32e6 && w <= 16384 && h <= 16384,
    "Choose dimensions between 1 and 16,384 px and below 32 megapixels.",
  );
  let c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
};
const blob = (c, type = "image/png", q = 0.92) =>
  new Promise((ok, bad) =>
    c.toBlob(
      (b) =>
        b && b.type === type
          ? ok(b)
          : bad(Error("Format unavailable. Try PNG or a smaller image.")),
      type,
      q,
    ),
  );
const picture = async (c, name = "nimkit.png", type = "image/png", q) => ({
  blob: await blob(c, type, q),
  name,
  info: c.width + " × " + c.height + " px",
});
const size = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
const file = (cat, n, d, fields, run, accept = "*", icon) =>
  add(cat, n, d, fields, run, icon, accept);
const formats =
    "image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif",
  WH = [N("Width (px)", 800, 1, 16384), N("Height (px)", 600, 1, 16384)];
const img = (n, d, fields, f, i) =>
  file(
    "Images",
    n,
    d,
    fields,
    async (files, ...args) => {
      let b = await createImageBitmap(files[0]);
      try {
        let r = await f(b, ...args);
        return r?.getContext ? picture(r) : r;
      } finally {
        b.close();
      }
    },
    formats,
    i,
  );
function draw(b, w = b.width, h = b.height, fn) {
  let c = canvas(w, h),
    x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  if (fn) fn(x, c.width, c.height);
  else x.drawImage(b, 0, 0, c.width, c.height);
  return c;
}
function jpg(b) {
  return draw(b, b.width, b.height, (x, w, h) => {
    x.fillStyle = "white";
    x.fillRect(0, 0, w, h);
    x.drawImage(b, 0, 0);
  });
}
img(
  "Image Compressor",
  "Reduce image size with quality control",
  [
    N("Quality (%)", 75, 1, 100),
    N("Maximum width (px)", 1920, 1, 16384),
    S("Output", ["JPEG", "WebP"]),
  ],
  (b, q, w, t) => {
    w = Math.min(b.width, w);
    let c = draw(b, w, Math.max(1, (b.height * w) / b.width));
    return picture(
      t === "JPEG" ? jpg(c) : c,
      t === "JPEG" ? "compressed.jpg" : "compressed.webp",
      "image/" + t.toLowerCase(),
      q / 100,
    );
  },
  "ImageDown",
);
img(
  "Photo Size Target",
  "Fit a photo under a specific KB limit",
  [N("Maximum KB", 50, 1, 50000)],
  async (b, k) => {
    let c = jpg(b);
    while (c.width > 1 && c.height > 1) {
      let lo = 0.1,
        hi = 0.99,
        best;
      for (let i = 0; i < 8; i++) {
        let q = (lo + hi) / 2,
          r = await blob(c, "image/jpeg", q);
        if (r.size <= k * 1024) {
          best = r;
          lo = q;
        } else hi = q;
      }
      if (best)
        return {
          blob: best,
          name: "photo.jpg",
          info: c.width + " × " + c.height + " px",
        };
      c = draw(c, Math.floor(c.width * 0.75), Math.floor(c.height * 0.75));
    }
    throw Error("Try a larger target.");
  },
  "Minimize2",
);
img(
  "Image Resizer",
  "Resize by pixels or preserve proportions",
  [...WH, S("Mode", ["Fit inside", "Exact dimensions", "Fill and crop"])],
  (b, w, h, m) => {
    let k = (m === "Fit inside" ? Math.min : Math.max)(
      w / b.width,
      h / b.height,
    );
    return m === "Exact dimensions"
      ? draw(b, w, h)
      : m === "Fit inside"
        ? draw(b, Math.max(1, k * b.width), Math.max(1, k * b.height))
        : draw(b, w, h, (x) =>
            x.drawImage(
              b,
              (w - k * b.width) / 2,
              (h - k * b.height) / 2,
              k * b.width,
              k * b.height,
            ),
          );
  },
  "Scaling",
);
img(
  "Image Converter",
  "Convert between PNG, JPG and WebP",
  [S("Format", ["PNG", "JPEG", "WebP"])],
  (b, t) =>
    picture(
      t === "JPEG" ? jpg(b) : draw(b),
      "converted." + t.toLowerCase(),
      "image/" + t.toLowerCase(),
    ),
  "Images",
);
img(
  "Crop Image",
  "Crop a rectangle from the top left",
  [N("Left", 0), N("Top", 0), ...WH],
  (b, l, t, w, h) => {
    check(
      l + w <= b.width && t + h <= b.height,
      "Crop exceeds " + b.width + " × " + b.height + " px.",
    );
    return draw(b, w, h, (x) => x.drawImage(b, -l, -t));
  },
  "Crop",
);
img(
  "Rotate Image",
  "Rotate by a quarter or half turn",
  [S("Clockwise", ["90", "180", "270"])],
  (b, s) =>
    draw(
      b,
      s === "180" ? b.width : b.height,
      s === "180" ? b.height : b.width,
      (x, w, h) => {
        x.translate(w / 2, h / 2);
        x.rotate((+s * Math.PI) / 180);
        x.drawImage(b, -b.width / 2, -b.height / 2);
      },
    ),
  "RotateCw",
);
img(
  "Flip Image",
  "Mirror horizontally or vertically",
  [S("Axis", ["Horizontal", "Vertical"])],
  (b, s) =>
    draw(b, b.width, b.height, (x, w, h) => {
      let a = s === "Horizontal";
      x.translate(a ? w : 0, a ? 0 : h);
      x.scale(a ? -1 : 1, a ? 1 : -1);
      x.drawImage(b, 0, 0);
    }),
  "FlipHorizontal",
);
img("Image Details", "Read dimensions and aspect ratio", [], (b) => {
  let d = gcd(b.width, b.height);
  return (
    b.width +
    " × " +
    b.height +
    " px • " +
    b.width / d +
    ":" +
    b.height / d +
    " • " +
    ((b.width * b.height) / 1e6).toFixed(2) +
    " MP"
  );
});
img(
  "Strip Photo Metadata",
  "Rebuild pixels as a fresh PNG",
  [],
  (b) => draw(b),
  "ShieldCheck",
);
img(
  "Image Filter",
  "Apply grayscale, sepia or negative",
  [S("Filter", ["grayscale", "sepia", "invert"])],
  (b, t) =>
    draw(b, b.width, b.height, (x) => {
      check("filter" in x, "This browser lacks canvas filters.");
      x.filter = t + "(1)";
      x.drawImage(b, 0, 0);
    }),
  "Blend",
);
img(
  "Photo Adjustments",
  "Tune brightness, contrast and saturation",
  [
    N("Brightness (%)", 110, 0, 300),
    N("Contrast (%)", 100, 0, 300),
    N("Saturation (%)", 100, 0, 300),
  ],
  (b, a, c, s) =>
    draw(b, b.width, b.height, (x) => {
      check("filter" in x);
      x.filter =
        "brightness(" + a + "%) contrast(" + c + "%) saturate(" + s + "%)";
      x.drawImage(b, 0, 0);
    }),
);
img(
  "Pixelate Image",
  "Create a block mosaic",
  [N("Block size", 12, 1, 500)],
  (b, s) =>
    draw(b, b.width, b.height, (x, w, h) => {
      x.imageSmoothingEnabled = false;
      x.drawImage(draw(b, Math.max(1, w / s), Math.max(1, h / s)), 0, 0, w, h);
    }),
  "Grid2X2",
);
img(
  "Image Border",
  "Add a solid frame",
  [N("Padding (px)", 32), color("Frame", "#161616")],
  (b, p, v) =>
    draw(b, b.width + 2 * p, b.height + 2 * p, (x, w, h) => {
      x.fillStyle = v;
      x.fillRect(0, 0, w, h);
      x.drawImage(b, p, p);
    }),
);
img(
  "Round Corners",
  "Cut a transparent corner radius",
  [N("Radius (px)", 40)],
  (b, r) =>
    draw(b, b.width, b.height, (x, w, h) => {
      x.beginPath();
      x.roundRect(0, 0, w, h, r);
      x.clip();
      x.drawImage(b, 0, 0);
    }),
);
img(
  "Circle Avatar",
  "Make a round profile picture",
  [],
  (b) => {
    let s = Math.min(b.width, b.height);
    return draw(b, s, s, (x) => {
      x.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
      x.clip();
      x.drawImage(b, (s - b.width) / 2, (s - b.height) / 2);
    });
  },
  "CircleUser",
);
img(
  "Watermark Image",
  "Add a caption at the bottom right",
  [
    ["Watermark", "© NimKit"],
    color("Text colour", "#ffffff"),
    N("Font size", 32, 1, 500),
  ],
  (b, t, c, s) =>
    draw(b, b.width, b.height, (x, w, h) => {
      x.drawImage(b, 0, 0);
      x.font = "bold " + s + "px sans-serif";
      x.textAlign = "right";
      x.fillStyle = c;
      x.shadowBlur = 6;
      x.shadowColor = "black";
      x.fillText(t, w * 0.96, h * 0.94, w * 0.92);
    }),
  "Stamp",
);
img(
  "Screenshot Studio",
  "Frame a screenshot on a soft gradient",
  [
    color("Start", "#e0e9ff"),
    color("End", "#e9d8f8"),
    N("Padding", 80, 1, 2000),
  ],
  (b, a, c, p) =>
    draw(b, b.width + 2 * p, b.height + 2 * p, (x, w, h) => {
      let g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, a);
      g.addColorStop(1, c);
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.shadowColor = "#0005";
      x.shadowBlur = p * 0.6;
      x.shadowOffsetY = p * 0.15;
      x.fillStyle = "white";
      x.roundRect(p, p, b.width, b.height, 16);
      x.fill();
      x.clip();
      x.drawImage(b, p, p);
    }),
  "PanelsTopLeft",
);
img(
  "Colour Key",
  "Make a solid colour transparent",
  [color("Remove", "#ffffff"), N("Tolerance", 24, 0, 255)],
  (b, c, t) => {
    let a = draw(b),
      x = a.getContext("2d"),
      v = x.getImageData(0, 0, b.width, b.height),
      p = v.data,
      [r, g, z] = rgb(c);
    for (let i = 0; i < p.length; i += 4)
      if (
        Math.max(
          Math.abs(p[i] - r),
          Math.abs(p[i + 1] - g),
          Math.abs(p[i + 2] - z),
        ) <= t
      )
        p[i + 3] = 0;
    x.putImageData(v, 0, 0);
    return a;
  },
);
img(
  "Photo Palette",
  "Sample the five most common colour groups",
  [],
  (b) => {
    let p = draw(b, 80, 80).getContext("2d").getImageData(0, 0, 80, 80).data,
      m = {};
    for (let i = 0; i < p.length; i += 4)
      if (p[i + 3]) {
        let k = toHex(
          [...p.slice(i, i + 3)].map((x) => Math.round(x / 17) * 17),
        );
        m[k] = (m[k] || 0) + 1;
      }
    return {
      palette: Object.keys(m)
        .sort((x, y) => m[y] - m[x])
        .slice(0, 5),
    };
  },
  "Pipette",
);
const zipOut = async (entries) => {
  await loadLib("zip");
  let z = new JSZip();
  for (let [name, b] of entries)
    z.file(name, b instanceof Blob ? await b.arrayBuffer() : b);
  return { blob: await z.generateAsync({ type: "blob" }), name: "nimkit.zip" };
};
file(
  "Images",
  "Batch Resize",
  "Resize multiple images into a ZIP",
  [N("Maximum width", 1080, 1, 16384)],
  async (fs, w) => {
    let a = [];
    for (let f of fs) {
      let b = await createImageBitmap(f),
        k = Math.min(w / b.width, 1);
      a.push([
        a.length + 1 + "-" + f.name + ".png",
        await blob(draw(b, k * b.width, Math.max(1, k * b.height))),
      ]);
      b.close();
    }
    return zipOut(a);
  },
  formats,
  "GalleryHorizontal",
);
const rgb = (c) =>
    c
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16)),
  toHex = (a) => "#" + hex(Uint8Array.from(a)),
  C = color("Colour", "#5578ec"),
  D = color("Second colour", "#ffbd76");
add(
  "Design",
  "Colour Picker",
  "Read HEX, RGB and HSL values",
  [C],
  (c) => {
    let a = rgb(c),
      [r, g, b] = a.map((x) => x / 255),
      m = Math.max(r, g, b),
      l = Math.min(r, g, b),
      d = m - l,
      h = !d
        ? 0
        : m === r
          ? (g - b) / d
          : m === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d;
    return (
      c +
      "\nrgb(" +
      a.join(", ") +
      ")\nhsl(" +
      Math.round((h * 60 + 360) % 360) +
      ", " +
      Math.round(d ? (d / (1 - Math.abs(m + l - 1))) * 100 : 0) +
      "%, " +
      Math.round((m + l) * 50) +
      "%)"
    );
  },
  "Pipette",
);
add(
  "Design",
  "RGB to HEX",
  "Convert three channels to a colour",
  ["Red", "Green", "Blue"].map((s, i) => N(s, [12, 58, 178][i], 0, 255)),
  (...a) => ({ palette: [toHex(a)] }),
);
add(
  "Design",
  "Contrast Checker",
  "Measure the contrast between colours",
  [color("Text", "#111111"), color("Background", "#ffffff")],
  (...a) => {
    let [x, y] = a
        .map((c) =>
          sum(
            rgb(c).map((v, i) => {
              v /= 255;
              return (
                (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) *
                [0.2126, 0.7152, 0.0722][i]
              );
            }),
          ),
        )
        .sort((a, b) => b - a),
      r = (x + 0.05) / (y + 0.05);
    return (
      r.toFixed(2) +
      ":1 • " +
      (r >= 4.5 ? "Meets" : "Below") +
      " AA for regular text"
    );
  },
);
add(
  "Design",
  "Colour Scale",
  "Blend two colours into a palette",
  [C, D, N("Steps", 6, 2, 20)],
  (a, b, n) => ({
    palette: Array.from({ length: n }, (_, i) =>
      toHex(
        rgb(a).map((x, j) => Math.round(x + ((rgb(b)[j] - x) * i) / (n - 1))),
      ),
    ),
  }),
);
add(
  "Design",
  "Gradient Generator",
  "Generate a CSS gradient with preview",
  [C, D, N("Angle", 135, 0, 360)],
  (a, b, n) => ({
    gradient: "linear-gradient(" + n + "deg, " + a + ", " + b + ")",
  }),
  "Blend",
);
add(
  "Design",
  "Solid Wallpaper",
  "Export a single-colour PNG",
  [C, ...WH],
  (a, w, h) => {
    let c = canvas(w, h),
      x = c.getContext("2d");
    x.fillStyle = a;
    x.fillRect(0, 0, w, h);
    return picture(c);
  },
);
add(
  "Design",
  "Aspect Ratio",
  "Calculate proportional image height",
  [
    pos("Original width", 1920),
    pos("Original height", 1080),
    pos("New width", 800),
  ],
  (w, h, n) => n + " × " + Math.round((h * n) / w) + " px",
  "Ratio",
);
add(
  "Design",
  "Print Size",
  "Calculate printed dimensions",
  [...WH, pos("DPI", 300)],
  (w, h, d) => fmt((w / d) * 2.54) + " × " + fmt((h / d) * 2.54) + " cm",
);
add(
  "Design",
  "Pixel Density",
  "Calculate screen pixels per inch",
  [...WH, pos("Diagonal (inches)", 15)],
  (w, h, d) => fmt(Math.hypot(w, h) / d) + " ppi",
);
file(
  "Files",
  "Create ZIP",
  "Bundle files into an archive",
  [],
  (fs) => zipOut(fs.map((f, i) => [i + 1 + "-" + f.name, f])),
  "*",
  "FileArchive",
);
file(
  "Files",
  "File Inspector",
  "Check file types, sizes and timestamps",
  [],
  (fs) =>
    fs
      .map(
        (f) =>
          f.name +
          " • " +
          size(f.size) +
          " • " +
          (f.type || "unknown") +
          " • " +
          new Date(f.lastModified).toLocaleString(),
      )
      .join("\n"),
);
file(
  "Files",
  "File Checksum",
  "Compute a local SHA-256 file digest",
  [],
  async ([f]) =>
    hex(await crypto.subtle.digest("SHA-256", await f.arrayBuffer())),
);
file(
  "Files",
  "File to Data URL",
  "Encode a file for embedding",
  [],
  ([f]) =>
    new Promise((ok, bad) => {
      check(f.size < 4e6, "Choose a file under 4 MB.");
      let r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = bad;
      r.readAsDataURL(f);
    }),
);
file(
  "Files",
  "Batch Rename",
  "Number files and download as ZIP",
  [["Prefix", "file"]],
  (fs, p) => {
    check(/^[\w -]+$/.test(p));
    return zipOut(
      fs.map((f, i) => [
        p +
          "-" +
          String(i + 1).padStart(3, "0") +
          (f.name.match(/\.[^.]+$/)?.[0] || ""),
        f,
      ]),
    );
  },
);
file(
  "Files",
  "Join Text Files",
  "Combine documents with line breaks",
  [],
  async (fs) => ({
    name: "joined.txt",
    blob: new Blob([(await Promise.all(fs.map((f) => f.text()))).join("\n")], {
      type: "text/plain",
    }),
  }),
  "text/*",
);
file(
  "Files",
  "Open ZIP",
  "List and download individual entries",
  [],
  async ([f]) => {
    await loadLib("zip");
    let a = Object.values(
      (await JSZip.loadAsync(await f.arrayBuffer())).files,
    ).filter((x) => !x.dir);
    check(a.length && a.length < 2000, "Empty or very large archive.");
    return { archive: a };
  },
  ".zip",
  "FolderOpen",
);
const pdf = (n, d, fields, f, i) =>
  file(
    "PDF",
    n,
    d,
    fields,
    async (fs, ...args) => {
      await loadLib("pdf");
      let docs = [];
      for (let b of fs)
        docs.push(await PDFLib.PDFDocument.load(await b.arrayBuffer()));
      let doc = docs[0],
        result = await f(doc, doc.getPages(), args, docs);
      if (typeof result === "string" || result?.blob) return result;
      return savePDF(result || doc);
    },
    "application/pdf",
    i,
  );
async function savePDF(doc) {
  return {
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
    name: "nimkit.pdf",
    info: doc.getPageCount() + " page(s)",
  };
}
async function copyPages(doc, ids) {
  check(ids.length, "Select at least one page.");
  let o = await PDFLib.PDFDocument.create();
  for (let p of await o.copyPages(doc, ids)) o.addPage(p);
  return o;
}
function ranges(s, l) {
  let a = [];
  for (let part of s.split(",")) {
    let m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    check(m, "Use page numbers like 1,3-5.");
    let i = +m[1],
      j = +(m[2] || i);
    check(
      i >= 1 && j <= l && j >= i && a.length + j - i < 5000,
      "Check the range. This document has " + l + " pages.",
    );
    for (; i <= j; i++) a.push(i - 1);
  }
  return a;
}
pdf(
  "Merge PDF",
  "Combine PDFs into one document",
  [],
  async (d, p, a, docs) => {
    check(docs.length > 1, "Select two or more PDFs.");
    for (let s of docs.slice(1))
      for (let x of await d.copyPages(s, s.getPageIndices())) d.addPage(x);
  },
  "Files",
);
pdf(
  "Split PDF",
  "Save each page as a separate PDF",
  [],
  async (d, p) => {
    let a = [];
    for (let i = 0; i < p.length; i++)
      a.push([
        "page-" + (i + 1) + ".pdf",
        await (await copyPages(d, [i])).save(),
      ]);
    return zipOut(a);
  },
  "Scissors",
);
pdf(
  "Extract PDF Pages",
  "Select and reorder page ranges",
  [["Pages in output order, e.g. 2,1,3-5", "1"]],
  (d, p, [s]) => copyPages(d, ranges(s, p.length)),
  "FileOutput",
);
pdf(
  "Remove PDF Pages",
  "Delete specified pages",
  [["Pages, e.g. 1,3-5", "1"]],
  (d, p, [s]) => {
    let ids = new Set(ranges(s, p.length));
    return copyPages(
      d,
      d.getPageIndices().filter((i) => !ids.has(i)),
    );
  },
);
pdf("Reverse PDF", "Reverse the order of all pages", [], (d) =>
  copyPages(d, d.getPageIndices().reverse()),
);
pdf(
  "Rotate PDF",
  "Turn every page clockwise",
  [S("Degrees", ["90", "180", "270"])],
  (d, p, [r]) =>
    p.forEach((x) =>
      x.setRotation(PDFLib.degrees((x.getRotation().angle + Number(r)) % 360)),
    ),
  "RotateCw",
);
pdf(
  "Number PDF Pages",
  "Add page numbers to the footer",
  [N("First page label", 1)],
  (d, p, [n]) =>
    p.forEach((x, i) =>
      x.drawText(String(i + n), { x: x.getWidth() / 2, y: 18, size: 11 }),
    ),
);
pdf(
  "Watermark PDF",
  "Stamp a diagonal label on each page",
  [["Label (Latin characters)", "DRAFT"]],
  (d, p, [s]) =>
    p.forEach((x) =>
      x.drawText(s, {
        x: x.getWidth() * 0.18,
        y: x.getHeight() * 0.32,
        opacity: 0.2,
        size: Math.min(80, x.getWidth() / (s.length + 1)),
        rotate: PDFLib.degrees(35),
      }),
    ),
  "Stamp",
);
pdf("PDF Details", "Inspect page count, title and author", [], (d, p) =>
  json({
    pages: p.length,
    title: d.getTitle() || "",
    author: d.getAuthor() || "",
    subject: d.getSubject() || "",
    creator: d.getCreator() || "",
    firstPagePoints: p[0].getSize(),
  }),
);
pdf(
  "PDF Metadata Editor",
  "Set title, subject and author",
  [
    ["Title", "", "optional"],
    ["Subject", "", "optional"],
    ["Author", "", "optional"],
  ],
  (d, p, [a, b, c]) => {
    d.setTitle(a);
    d.setSubject(b);
    d.setAuthor(c);
  },
);
pdf("Flatten PDF Forms", "Make filled form fields read-only", [], (d) => {
  d.getForm().flatten();
});
pdf(
  "Insert Blank Page",
  "Add a blank page before a position",
  [integer("Position", 1)],
  (d, p, [n]) => {
    check(n <= p.length + 1);
    d.insertPage(n - 1, [p[0].getWidth(), p[0].getHeight()]);
  },
);
pdf(
  "PDF Margins",
  "Add whitespace around each page",
  [N("Margin (points)", 25, 0, 500)],
  (d, p, [n]) =>
    p.forEach((x) => {
      x.setSize(x.getWidth() + n * 2, x.getHeight() + n * 2);
      x.translateContent(n, n);
    }),
);
file(
  "PDF",
  "Images to PDF",
  "Turn photos into a PDF document",
  [],
  async (fs) => {
    await loadLib("pdf");
    let d = await PDFLib.PDFDocument.create();
    for (let f of fs) {
      let b = await createImageBitmap(f),
        im = await d.embedJpg(
          await (await blob(jpg(b), "image/jpeg")).arrayBuffer(),
        );
      b.close();
      d.addPage([im.width, im.height]).drawImage(im, {
        x: 0,
        y: 0,
        width: im.width,
        height: im.height,
      });
    }
    return savePDF(d);
  },
  formats,
  "FileImage",
);
for (let mode of ["PDF to Text", "PDF to Images", "Compress PDF"])
  file(
    "PDF",
    mode,
    {
      "PDF to Text": "Extract selectable text from each page",
      "PDF to Images": "Export pages as a ZIP of JPEGs",
      "Compress PDF":
        "Rebuild as images. Removes selectable text, links and forms.",
    }[mode],
    mode === "Compress PDF" ? [N("JPEG quality (%)", 65, 10, 95)] : [],
    async ([f], q) => {
      let lib = await import("./lib/pdf.min.mjs");
      lib.GlobalWorkerOptions.workerSrc = new URL(
        "lib/pdf.worker.min.mjs",
        document.baseURI,
      ).href;
      let doc = await lib.getDocument({
          data: await f.arrayBuffer(),
          isEvalSupported: false,
        }).promise,
        a = [],
        o;
      if (q) {
        await loadLib("pdf");
        o = await PDFLib.PDFDocument.create();
      }
      try {
        for (let i = 1; i <= doc.numPages; i++) {
          let p = await doc.getPage(i);
          if (mode === "PDF to Text") {
            a.push(
              (await p.getTextContent()).items
                .map((x) => x.str + (x.hasEOL ? "\n" : " "))
                .join(""),
            );
            continue;
          }
          let viewport = p.getViewport({ scale: q ? 1.2 : 2 }),
            c = canvas(viewport.width, viewport.height);
          await p.render({ canvasContext: c.getContext("2d"), viewport })
            .promise;
          let bytes = await (
            await blob(c, "image/jpeg", q ? q / 100 : 0.9)
          ).arrayBuffer();
          if (q) {
            let { width, height } = p.getViewport({ scale: 1 });
            o.addPage([width, height]).drawImage(await o.embedJpg(bytes), {
              x: 0,
              y: 0,
              width,
              height,
            });
          } else a.push(["page-" + i + ".jpg", bytes]);
          p.cleanup();
        }
        if (q) {
          let r = await savePDF(o);
          check(
            r.blob.size < f.size,
            "The original is smaller. Try a lower quality.",
          );
          return r;
        }
        return mode === "PDF to Text" ? a.join("\n\n") : zipOut(a);
      } finally {
        await doc.destroy();
      }
    },
    "application/pdf",
    "FileText",
  );
function wav(buffer, start, end, reverse, gain, mono) {
  let n = mono ? 1 : buffer.numberOfChannels,
    rate = buffer.sampleRate,
    l = end - start;
  check(l > 0 && l * n < 55e6, "Check the time range or use a shorter clip.");
  let a = new ArrayBuffer(44 + l * n * 2),
    v = new DataView(a),
    str = (p, t) =>
      [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))),
    w = (p, x) => v.setUint32(p, x, true),
    h = (p, x) => v.setUint16(p, x, true);
  str(0, "RIFF");
  w(4, a.byteLength - 8);
  str(8, "WAVEfmt ");
  w(16, 16);
  h(20, 1);
  h(22, n);
  w(24, rate);
  w(28, rate * n * 2);
  h(32, n * 2);
  h(34, 16);
  str(36, "data");
  w(40, l * n * 2);
  let channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  for (let i = 0; i < l; i++) {
    let j = reverse ? end - 1 - i : start + i;
    for (let k = 0; k < n; k++) {
      let s = mono
        ? channels.reduce((r, b) => r + b[j], 0) / channels.length
        : channels[k][j];
      v.setInt16(
        44 + 2 * (i * n + k),
        Math.max(-1, Math.min(1, s * gain)) * 32767,
        true,
      );
    }
  }
  return { blob: new Blob([a], { type: "audio/wav" }), name: "nimkit.wav" };
}
for (let [n, d, fields] of [
  [
    "Trim Audio",
    "Cut a time range into a WAV",
    [N("Start (s)", 0), N("End (s)", 10)],
  ],
  ["Reverse Audio", "Play a clip backwards as WAV", []],
  [
    "Audio Volume",
    "Adjust gain and save as WAV",
    [N("Volume (%)", 120, 0, 500)],
  ],
  ["Mono Mixer", "Mix channels down to one WAV track", []],
  ["Audio to WAV", "Decode browser-supported audio", []],
  ["Audio Details", "Check duration, sample rate and channels", []],
])
  file(
    "Media",
    n,
    d,
    fields,
    async ([f], a, b) => {
      let ctx = new AudioContext();
      try {
        let s = await ctx.decodeAudioData(await f.arrayBuffer());
        if (n === "Audio Details")
          return (
            fmt(s.duration) +
            " seconds • " +
            s.sampleRate +
            " Hz • " +
            s.numberOfChannels +
            " channels"
          );
        let t = n === "Trim Audio";
        return wav(
          s,
          t ? Math.floor(a * s.sampleRate) : 0,
          t ? Math.min(s.length, Math.floor(b * s.sampleRate)) : s.length,
          n === "Reverse Audio",
          n === "Audio Volume" ? a / 100 : 1,
          n === "Mono Mixer",
        );
      } finally {
        ctx.close();
      }
    },
    "audio/*",
    "AudioLines",
  );
for (let still of [true, false])
  file(
    "Media",
    still ? "Video Frame Grabber" : "Video Details",
    still ? "Save a video frame as PNG" : "Read video dimensions and duration",
    still ? [N("Time (seconds)", 0)] : [],
    async ([f], t) => {
      let v = document.createElement("video"),
        url = URL.createObjectURL(f);
      v.muted = true;
      try {
        await new Promise((ok, no) => {
          v.onloadeddata = ok;
          v.onerror = () => no(Error("Unsupported video."));
          v.src = url;
        });
        if (!still)
          return (
            v.videoWidth +
            " × " +
            v.videoHeight +
            " px • " +
            fmt(v.duration) +
            " seconds"
          );
        check(t < v.duration, "Choose a time before the end.");
        if (t)
          await new Promise((ok) => {
            v.onseeked = ok;
            v.currentTime = t;
          });
        return picture(draw(v, v.videoWidth, v.videoHeight));
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    "video/*",
    "Film",
  );
