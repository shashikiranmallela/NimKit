const bundled = typeof registry !== "undefined",
  groups = bundled ? registry.cats : cats,
  directory = bundled
    ? registry.entries.map(
        ([name, cat, desc, icon, accept, many, studio, tag, id]) => ({
          name,
          cat,
          desc,
          icon,
          accept,
          many,
          studio,
          tag,
          id,
        }),
      )
    : tools,
  caseNames = bundled ? registry.cases : own("case-converter").fields[1][2],
  routeKey = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-$/, ""),
  dedup = (a) => [...new Set(a)];
let engineReady = !bundled,
  boot,
  autoTimer;
function startEngine() {
  return (boot ??= new Promise((ok, bad) => {
    let el = document.createElement("script");
    el.src = "engine.min.js";
    el.onerror = () => {
      boot = null;
      bad(Error("Could not load tools. Please retry."));
    };
    el.onload = () => {
      try {
        for (const tool of tools) Object.assign(lookup.get(tool.id), tool);
        engineReady = true;
        ok();
      } catch (e) {
        bad(e);
      }
    };
    document.head.append(el);
  }));
}
async function prepareTool(t) {
  const id = t.id,
    needed = [];
  if (
    t.cat === "Data" ||
    /csv|tsv|excel/.test(id) ||
    (t.cat === "Business" && id.endsWith("-generator"))
  )
    needed.push("papaparse.min");
  if (/markdown|html|text-editor|svg|^(word|excel)-to-pdf/.test(id))
    needed.push("purify.min", "marked.min");
  if (/qr-code/.test(id)) needed.push("qrcode");
  if (/diff|compare/.test(id)) needed.push("diff.min");
  if (id === "latex-preview" && !$("#mathstyle"))
    document.head.insertAdjacentHTML(
      "beforeend",
      '<link id="mathstyle" rel="stylesheet" href="lib/katex.min.css">',
    );
  await Promise.all(needed.map(loadLib));
}
const $ = (s) => document.querySelector(s),
  view = $("#view"),
  dialog = $("dialog"),
  pick = $("#pick"),
  body = document.body;
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const ic = (k) => ICONS[k] || ICONS.Wrench;
const get = (k, f) => {
  try {
    return JSON.parse(localStorage.getItem("nimkit." + k)) ?? f;
  } catch {
    return f;
  }
};
function put(k, v) {
  try {
    localStorage.setItem("nimkit." + k, JSON.stringify(v));
  } catch {
    toast("Local storage is unavailable.");
  }
}
let favorites = get("favorites", []),
  recent = get("recent", []),
  dark = (()=>{try{const m=localStorage.getItem("jk_theme");return m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)}catch{return get("dark",false)}})(),
  current,
  files = [],
  pending,
  route,
  urls = [],
  ticker,
  toastTime,
  revision = 0;
const navs = [
  ["home", "Home", "House"],
  ["all", "All tools", "LayoutGrid"],
  ["favorites", "Favorites", "Star"],
  ["recent", "Recent", "History"],
];
const popular = [
  "image-compressor",
  "merge-pdf",
  "sign-pdf",
  "qr-code-generator",
  "image-resizer",
  "compress-pdf",
  "word-counter",
  "json-formatter",
  "remove-white-background",
  "images-to-pdf",
  "invoice-generator",
  "password-generator",
];
const lookup = new Map(directory.map((t) => [t.id, t]));
const byId = (id) => lookup.get(id),
  category = (c) => directory.filter((t) => t.cat === c),
  fromIds = (ids) => ids.map(byId).filter(Boolean);
const btn = (act, k, title, cls = "icon") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  act +
  '" title="' +
  esc(title) +
  '" aria-label="' +
  esc(title) +
  '">' +
  ic(k) +
  "</button>";
const star = (t) =>
  btn(
    "star/" + t.id,
    "Star",
    favorites.includes(t.id) ? "Remove from favorites" : "Add to favorites",
    "icon star" + (favorites.includes(t.id) ? " saved" : ""),
  );
const card = (t) =>
  '<article class="card" data-c="' +
  t.cat +
  '"><a href="#' +
  t.id +
  '">' +
  ic(t.icon) +
  "<b>" +
  t.name +
  "</b><p>" +
  esc(t.desc) +
  "</p></a>" +
  star(t) +
  "</article>";
function moreItems(a, n = 36) {
  return a.length > n
    ? '<button type="button" class="chip moreItems" data-more="' +
        a
          .slice(n)
          .map((t) => t.id)
          .join(",") +
        '">Show more (' +
        (a.length - n) +
        " left)</button>"
    : "";
}
const grid = (a) =>
  '<div class="grid">' +
  a.slice(0, 36).map(card).join("") +
  "</div>" +
  moreItems(a);
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-more]");
  if (!b) return;
  let rest = fromIds(b.dataset.more.split(",")),
    list = b.previousElementSibling;
  list.insertAdjacentHTML(
    "beforeend",
    rest
      .slice(0, 36)
      .map(b.closest("dialog") ? matchLink : card)
      .join(""),
  );
  b.outerHTML = moreItems(rest);
});

const heading = (s, l = "") =>
  '<div class="section row"><h2>' + s + "</h2>" + l + "</div>";
const allLink =
  '<a class="push link" href="#all">View all tools ' +
  ic("ArrowRight") +
  "</a>";
const search = (id) =>
  '<div class="row search">' +
  ic("Search") +
  '<input type="search" aria-label="Search tools" autocomplete="off" id="' +
  id +
  '" placeholder="Search ' +
  directory.length +
  ' tools…"><kbd>Ctrl K</kbd></div>';
const drop = (manual = false) =>
  '<button type="button" class="drop" data-act="choose">' +
  ic("CloudUpload") +
  "<span><b>" +
  (manual
    ? "Drop " + (multi() ? "files" : "a file") + " here"
    : "Drop files here") +
  "</b><small>" +
  (manual
    ? esc(
        current.accept === "*"
          ? "Any file type"
          : current.accept
              .replaceAll("image/", "")
              .replaceAll("application/", "")
              .replaceAll(",", ", ")
              .toUpperCase(),
      )
    : "We’ll suggest the right tools for your files.") +
  '</small></span><strong class="btn">Browse files</strong></button>';
const logo = '<img src="logo.svg" alt="">NimKit';
function toast(s) {
  clearTimeout(toastTime);
  $("#toast").textContent = s;
  toastTime = setTimeout(() => ($("#toast").textContent = ""), 2850);
}
function renderNav() {
  body.classList.toggle("dark", dark);
  let nav = (id, n, k, count = "") =>
    '<a class="' +
    (route === id || (current && current.cat === n) ? "active" : "") +
    '" href="#' +
    id +
    '">' +
    (groups[n]
      ? '<span class="badge" data-c="' + n + '">' + ic(k) + "</span>"
      : ic(k)) +
    n +
    "<small>" +
    count +
    "</small></a>";
  $("aside").innerHTML =
    '<a class="logo" href="#home">' +
    logo +
    "</a><nav>" +
    navs
      .map(([id, n, k]) => nav(id, n, k, id === "all" ? directory.length : ""))
      .join("") +
    '<div class="label">Categories</div>' +
    Object.entries(groups)
      .map(([c, k]) => nav(routeKey(c), c, k, category(c).length))
      .join("") +
    '</nav><div class="bottom">' +
    nav("about", "About NimKit", "Info") +
    "</div>";
  let n =
    navs.find((x) => x[0] === route)?.[1] ||
    current?.cat ||
    Object.keys(groups).find((x) => routeKey(x) === route) ||
    "About";
  $("header").innerHTML =
    btn("side", "PanelLeft", "Toggle sidebar", "icon desktop") +
    btn("side", "Menu", "Open menu", "icon mobile") +
    '<a class="mobile logo" style="padding:0;height:auto;font-size:19px" href="#home">NimKit</a><a class="desktop" href="#' +
    (current ? routeKey(n) : route) +
    '">' +
    n +
    '</a><div class="push status row" title="Your files stay on this device"><span class="dot"></span><span>' +
    (route === "http-client" ? "Network tool" : "Runs locally") +
    "</span></div>" +
    btn("search", "Search", "Search tools") +
    btn("theme", dark ? "Sun" : "Moon", dark ? "Light mode" : "Dark mode");
}

const synonyms = {
  "photo-patch": "remove watermark image mark patch",
  "pdf-blackout": "redact pdf redaction hide text",
  "pdf-presentation": "pdf presentation mode fullscreen",
  "image-converter": "convert png jpg jpeg bmp avif webp gif image format",
  "image-filter": "grayscale grey sepia invert negative image filters",
  "pdf-editor":
    "edit pdf text pdf studio signature annotate redact cover add text erase remove watermark",
  "pdf-page-organizer": "reorder delete rotate duplicate pages PDF",
  "pdf-screenshot": "pdf jpeg png webp jpg",
  "pdf-viewer": "pdf presentation mode",
  "pdf-details": "page count metadata",
  "photo-editor":
    "edit photo image add text draw cover remove watermark caption",
  "gif-maker": "images to gif animation",
  "image-to-ascii": "art",
  "exif-viewer": "photo metadata",
  "strip-photo-metadata": "remove exif gps",
  "colour-key": "remove solid background",
  "favicon-pack": "favicon generator app icon image to ico",
  "image-details": "dimensions metadata",
  "word-counter": "paragraph character line count",
  statistics: "standard deviation median",
  "file-to-data-url": "image base64",
  "open-zip": "extract archive browser unzip",
  "create-zip": "zip creator",
  "clean-spaces": "text cleaner remove extra spaces",
  "text-compare": "diff checker text",
  "case-converter": caseNames.join(" "),
  "mass-converter": "weight",
  "digital-storage-converter": "bytes",
  "file-permissions": "chmod calculator",
  "url-cleaner": "utm tracking",
  "qr-code-generator": "qr generator",
  "json-formatter": "json validate validator",
  "json-tree": "json viewer",
  "text-checksum": "hash generator sha256",
  "focus-timer": "pomodoro countdown",
  "return-on-investment": "roi",
  "energy-expenditure": "calorie calculator tdee",
  "emi-calculator": "loan",
  "gst-calculator": "sales tax vat",
  "text-editor": "rich text editor notepad wordpad",
  "slides-to-pdf": "powerpoint pptx pdf",
  "open-password-pdf": "unlock pdf",
  "noise-generator": "white pink brown",
  "key-pair-generator": "rsa key generator",
  "audio-speed": "change pitch tempo",
  "trim-audio": "audio trimmer",
  "merge-pdf": "merge combine join pdf",
  "interleave-scans": "merge front back scans",
  "colour-picker": "color rgb hex",
  "csv-studio": "edit csv spreadsheet table sort filter",
  "pdf-attachments": "attachment extractor",
  "pdf-screenshot": "pdf jpeg png webp jpg",
  "svg-optimizer": "clean svg",
  "photo-size-target": "compress resize signature photo image reduce size kb",
  "photo-palette": "extract colour image",
  "remove-pdf-pages": "delete pages range",
  "pages-per-sheet": "n-up pdf",
};
let requestedPreset;
function preset(text) {
  let q = text.trim().toLowerCase();
  let m = q.match(/(?:to|into|as|→) *(png|jpe?g|webp)$/);
  if (m) {
    let format = m[1] === "jpg" ? "jpeg" : m[1];
    return q.includes("pdf")
      ? ["pdf-screenshot", 1, format]
      : [
          "image-converter",
          0,
          format === "webp" ? "WebP" : format.toUpperCase(),
        ];
  }
  let k = caseNames.find((s) => s.toLowerCase() === q);
  if (k) return ["case-converter", 1, k];
  let z = q.match(/(\d+)\s*kb/);
  if (z) return ["photo-size-target", 0, z[1]];
}
const searchIndex = new Map(
  directory.map((t) => {
    let s = (
      t.name +
      " " +
      (synonyms[t.id] || "") +
      " " +
      (t.cat === "Social" ? "image resize social maker" : "") +
      " " +
      t.cat +
      " " +
      t.desc +
      " " +
      (t.accept || "") +
      " " +
      (t.id === "photo-size-target"
        ? "compress image resize reduce kb jpg photo signature"
        : "") +
      (t.id === "image-converter" ? " jpeg jpg webp png" : "")
    ).toLowerCase();
    return [t, s];
  }),
);
function find(q, a = directory) {
  if (!q.trim()) return a;
  let keys = q
    .toLowerCase()
    .replace(/(\d+)\s+kb/g, "$1kb")
    .trim()
    .split(/\s+/)
    .filter(
      (k) => !["a", "to", "my", "the", "an", "of", "and", "for"].includes(k),
    )
    .map(
      (k) =>
        ({
          jpg: "jpeg",
          picture: "image",
          photos: "photo",
          join: "merge",
          combine: "merge",
          reduce: "compress",
          size: "size",
          color: "colour",
          colors: "colour",
          pdfs: "pdf",
          images: "image",
          count: "count",
        })[k] || (/^[0-9]+kb$/.test(k) ? "kb" : k),
    );
  let chosen = preset(q),
    exact = q.trim().toLowerCase();
  function score(t) {
    if (t.name.toLowerCase() === exact) return 3000;
    if (chosen?.[0] === t.id) return 2000;
    let s = searchIndex.get(t);
    return keys.reduce(
      (v, k) =>
        v + (t.name.toLowerCase().includes(k) ? 5 : s.includes(k) ? 2 : -100),
      0,
    );
  }
  return a
    .map((t) => [t, score(t)])
    .filter((x) => x[1] >= 0)
    .sort((x, y) => y[1] - x[1])
    .map((x) => x[0]);
}
const empty = (s) =>
  '<div class="empty">' +
  s +
  '<br><br><a class="chip" href="#all">Browse all tools</a></div>';
function connect(input, a) {
  function update() {
    let q = input.value.trim(),
      v = find(q, a);
    $("#results").innerHTML = q
      ? heading(v.length + " results") +
        (v.length ? grid(v) : empty("No match. Try “image” or “PDF”."))
      : "";
    $("#base").hidden = !!q;
  }
  input.oninput = update;
  input.onkeydown = (e) => {
    if (e.key === "Enter") $("#results a")?.click();
    if (e.key === "Escape") {
      input.value = "";
      update();
    }
  };
}
function home() {
  let selections = ["pdf-editor", "photo-editor", "text-editor", "csv-studio"];
  let group = (title, items) => heading(title, allLink) + grid(fromIds(items));
  return `<section class="hero"><div class="dots"></div><img class="art" src="kit.svg" alt=""><div class="copy"><h1>One kit. <em>Every tool.</em></h1><p>${directory.length} free tools for files, photos, text and code. No sign-up.</p>${search("query")}</div></section><div id="results"></div><div id="base">
${drop()}
${heading("Editors", allLink)}
<div class="grid studios">${fromIds(selections)
    .map(
      (t) =>
        `<a href="#${t.id}" data-c="${t.cat}"><span>${ic(t.icon)}${ic("ArrowUpRight")}</span><b>${t.name}</b><small>${t.tag}</small></a>`,
    )
    .join("")}</div>
${favorites.length ? group("Favorites", favorites.slice(0, 4)) : ""}
${heading("New in NimKit")}<div class="row wrap">${fromIds([
    "batch-photo-size-target",
    "excel-to-csv",
    "word-to-text",
    "merge-workbooks",
    "resume-keyword-match",
    "pdf-form-filler",
  ])
    .map(
      (t) =>
        '<a class="chip" href="#' +
        t.id +
        '">' +
        ic(t.icon) +
        esc(t.name) +
        "</a>",
    )
    .join("")}</div>
${heading("Quick access", '<button class="push link" data-act="search">' + ic("Search") + " Find a tool</button>")}<div class="quick">${grid(fromIds(popular))}</div>
${recent.length ? group("Recently used", recent.slice(0, 4)) : ""}
${heading("Browse by category")}<div class="grid cats">${Object.entries(groups)
    .map(
      ([c, k]) =>
        `<a href="#${routeKey(c)}" data-c="${c}">${ic(k)} ${c}<span class="push count">${category(c).length}</span></a>`,
    )
    .join("")}</div></div>`;
}
function clearResult() {
  clearInterval(ticker);
  urls.forEach((x) => URL.revokeObjectURL(x));
  urls = [];
  revision++;
}
function render() {
  if (engineReady) disposeStudio();
  clearTimeout(autoTimer);
  clearResult();
  dialog.close();
  body.classList.remove("open");
  route = location.hash.slice(1) || document.body.dataset.tool || "home";
  current = byId(route);
  if (current && !engineReady) {
    const start = revision;
    view.innerHTML =
      '<section class="title"><h1>' +
      esc(current.name) +
      '</h1><p role="status">Opening tool…</p></section>';
    startEngine()
      .then(() => {
        if (start === revision) render();
      })
      .catch((err) => {
        if (start === revision)
          view.innerHTML =
            "<p>" +
            esc(err.message) +
            '</p><button class="chip" data-act="resetform">Retry</button>';
      });
    return;
  }
  files = current && pending ? pending : [];
  pending = null;
  let c = Object.keys(groups).find((x) => routeKey(x) === route),
    n = c || navs.find((x) => x[0] === route)?.[1];
  if (!current && !n && route !== "about") {
    location.hash = "home";
    return;
  }
  if (current) {
    recent = dedup([route, ...recent]).slice(0, 32);
    put("recent", recent);
  }
  renderNav();
  document.title =
    route === "home"
      ? "NimKit — " + directory.length + " free browser tools"
      : (current?.name || n || "About") + " · NimKit";
  if (current?.studio) openStudio();
  else if (current) toolView();
  else if (route === "about")
    view.innerHTML =
      '<div class="title"><h1>About NimKit</h1></div><div class="panel"><h2>One kit for everyday work</h2><p>NimKit is a collection of free tools for images, documents, code, text and numbers. Use the search bar or drop a file on Home to get started. Press Ctrl K or ⌘ K anywhere to search.</p><h2>Privacy</h2><p>NimKit processes files in this tab. HTTP Client sends a GET request to the address you enter only when you click Send. NimKit has no file-upload backend. Use disposable test credentials when exploring security directory. The hosting provider handles normal web requests. Favorites, recent tool names, theme and Quick Notes are stored in this browser. Anyone using the same browser profile may see them.</p><button class="chip" data-act="reset">Clear saved preferences, history and notes</button><h2>Limits</h2><p>Keep original files. Editing can remove document features, signatures, animation or metadata. Image tools export still frames. Large tasks depend on available device memory. Calculators provide estimates.</p><a href="lib/licenses.txt">Open-source licenses ↗</a></div>';
  else if (route === "home") {
    view.innerHTML = home();
    connect($("#query"), directory);
  } else {
    let a = c
      ? category(c)
      : route === "favorites"
        ? fromIds(favorites)
        : route === "recent"
          ? fromIds(recent)
          : directory;
    view.innerHTML =
      '<div class="title row"><h1>' +
      n +
      '</h1><span class="count">' +
      a.length +
      "</span>" +
      (route === "recent" && a.length
        ? '<button class="push chip" data-act="clear">Clear history</button>'
        : "") +
      "</div>" +
      search("query") +
      '<div id="results"></div><div id="base" style="margin-top:24px">' +
      (a.length
        ? grid(a)
        : empty(
            route === "recent"
              ? "Tools you open will appear here."
              : "Use the star on a tool to save it here.",
          )) +
      "</div>";
    connect($("#query"), a);
  }
  window.scrollTo(0, 0);
}
function field([label, v, k, min, max], i) {
  let h = ' id="f' + i + '" ' + (k === "optional" ? "" : "required") + " ",
    s = esc(v);
  return (
    '<label class="' +
    (k === "textarea" ? "wide" : "") +
    '">' +
    esc(label) +
    (Array.isArray(k)
      ? "<select" +
        h +
        ">" +
        k.map((x) => "<option>" + esc(x) + "</option>").join("") +
        "</select>"
      : k === "textarea"
        ? "<textarea" +
          h +
          ' spellcheck="false" placeholder="Paste or type here…">' +
          s +
          "</textarea>"
        : "<input" +
          h +
          ' type="' +
          (k === "optional" || !k ? "text" : k) +
          '" value="' +
          s +
          '" ' +
          (k === "number"
            ? 'step="any" min="' + min + '" max="' + max + '"'
            : "") +
          ">") +
    "</label>"
  );
}
const multi = () =>
  current?.many ||
  [
    "merge-pdf",
    "images-to-pdf",
    "batch-resize",
    "file-inspector",
    "create-zip",
    "join-text-files",
    "batch-rename",
  ].includes(route);
function toolView() {
  let t = current;
  view.innerHTML =
    '<section class="title"><div class="row"><h1>' +
    t.name +
    '</h1><div style="position:relative;width:50px;height:50px;margin-left:auto">' +
    star(t) +
    "</div>" +
    btn("share", "Link", "Copy tool link") +
    "</div><p>" +
    esc(t.desc) +
    '</p></section><form class="panel">' +
    (t.accept ? drop(true) + '<div id="chosen" hidden></div>' : "") +
    (t.id === "quick-notes"
      ? '<label>Notes<textarea id="notes" rows="12"></textarea></label><p>Changes save automatically on this device.</p>'
      : '<div class="form">' +
        t.fields.map(field).join("") +
        '</div><div class="row wrap"><button class="btn" id="run">' +
        (t.cat === "Calculators"
          ? "Calculate"
          : t.cat === "Converters"
            ? "Convert"
            : t.id === "stopwatch" || t.id === "focus-timer"
              ? "Start"
              : t.accept
                ? "Process files"
                : "Run tool") +
        ic("ArrowRight") +
        '</button><button type="button" class="chip" data-act="resetform">Reset</button></div>') +
    '<div class="result" aria-live="polite" hidden></div></form>' +
    heading("Related tools") +
    grid(
      category(t.cat)
        .filter((x) => x !== t)
        .slice(0, 4),
    );
  if ($("#notes")) {
    $("#notes").value = get("notes", "");
    $("#notes").oninput = (e) => put("notes", e.target.value);
  }
  $("form").onsubmit = run;
  if (
    !t.accept &&
    t.id !== "revision-calendar" &&
    (["Converters", "Students", "Calculators"].includes(t.cat) ||
      /^(case-converter|json-formatter|json-minifier|slug-generator|remove-duplicate-lines|clean-spaces|reading-time|text-analyzer|percentage-change|sentence-counter|word-frequency)$/.test(
        t.id,
      )) &&
    !/random|factorial|prime|factor-finder|scientific|dice/.test(t.id)
  ) {
    let form = $("form");
    form.oninput = () => {
      clearTimeout(autoTimer);
      clearResult();
      $(".result").hidden = true;
      autoTimer = setTimeout(() => {
        if (
          form.isConnected &&
          form.checkValidity() &&
          !$("#run").disabled &&
          [...form.elements].every((x) => x.value.length < 60000)
        )
          form.requestSubmit();
      }, 300);
    };
  }
  if (requestedPreset?.[0] === t.id)
    $("#f" + requestedPreset[1]).value = requestedPreset[2];
  requestedPreset = null;
  if (t.accept && t.accept !== "*")
    $("#run").firstChild.textContent = t.name + " ";
  if (route === "image-converter")
    $("#run").firstChild.textContent = "Convert image ";
  if (route === "image-resizer")
    $("#run").firstChild.textContent = "Resize image ";
  if (route === "image-compressor")
    $("#run").firstChild.textContent = "Compress image ";
  if (route === "pdf-screenshot")
    $("#run").firstChild.textContent = "Export page ";
  if (route === "javascript-playground")
    $("#run").firstChild.textContent = "Run code ";

  if (files.length && t.accept) chosen();
  else if (files.length && $("#f0")) {
    let el = $("#f0");
    files[0].text().then((s) => {
      el.value = s;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    files = [];
  }
  if (route === "word-counter")
    $("#f0").oninput = () => {
      if ($("#f0").value) output(count($("#f0").value));
      else $(".result").hidden = true;
    };
}
function chosen() {
  let d = $("#chosen");
  d.hidden = !files.length;
  d.innerHTML = files
    .map(
      (f, i) =>
        '<div class="row" style="padding:5px 0"><span style="overflow-wrap:anywhere">' +
        esc(f.name) +
        '</span><small class="push">' +
        size(f.size) +
        "</small>" +
        (i ? btn("up/" + i, "ArrowUp", "Move up") : "") +
        btn("remove/" + i, "X", "Remove file") +
        "</div>",
    )
    .join("");
}
async function run(e) {
  clearTimeout(autoTimer);
  e.preventDefault();
  clearResult();
  let version = revision,
    b = $("#run"),
    orig = b.innerHTML;
  b.disabled = true;
  b.textContent = "Working…";
  $(".result").hidden = true;
  try {
    if (current.accept) check(files.length, "Choose a file first.");
    let a = current.fields.map(([l, v, k], i) => {
      let r = $("#f" + i).value;
      if (k === "number") {
        if (
          /^(Integer|People|Position|Steps|Teams|Column number|Copies|Quantity|Length|First page label|Months|Minimum|Maximum)$/.test(
            l,
          )
        )
          check(Number.isInteger(+r), l + " must be a whole number.");
        return +r;
      }
      return r;
    });
    await prepareTool(current);
    if (version !== revision) return;
    let r = await current.run(...(current.accept ? [files, ...a] : a));
    if (version === revision) output(r);
  } catch (err) {
    if (version === revision) {
      let d = $(".result");
      d.hidden = false;
      d.innerHTML = '<p class="error">' + esc(err.message || err) + "</p>";
    }
  } finally {
    b.disabled = false;
    b.innerHTML = orig;
  }
}
function url(b) {
  let s = URL.createObjectURL(b);
  urls.push(s);
  return s;
}
function output(r) {
  let d = $(".result");
  d.hidden = false;
  let title = '<div class="row"><b>Result</b>';
  if (r?.preview) {
    d.innerHTML = "";
    d.append(r.preview);
    return;
  }
  if (r?.blob) {
    let u = url(r.blob);
    d.innerHTML =
      title +
      '<a class="btn push" href="' +
      u +
      '" download="' +
      esc(r.name) +
      '">' +
      ic("Download") +
      "Download</a></div><p>" +
      esc(r.name) +
      " · " +
      size(r.blob.size) +
      (files.length === 1 &&
      files[0].size > r.blob.size &&
      /compress|optimizer|size-target/.test(route)
        ? " · " +
          (100 * (1 - r.blob.size / files[0].size)).toFixed(1) +
          "% smaller than " +
          size(files[0].size)
        : "") +
      (r.info ? " · " + esc(r.info) : "") +
      "</p>" +
      (r.blob.type.startsWith("image/")
        ? '<img alt="Output preview" src="' + u + '">'
        : r.blob.type.startsWith("audio/")
          ? '<audio controls style="max-width:100%" src="' + u + '"></audio>'
          : r.blob.type.startsWith("video/")
            ? '<video controls src="' + u + '"></video>'
            : "");
    let next = document.createElement("button");
    next.type = "button";
    next.className = "chip";
    next.textContent = "Use file in another tool →";
    next.onclick = () =>
      receive([new File([r.blob], r.name, { type: r.blob.type })], true);
    d.append(next);
    if (r.blob.type.startsWith("image/") || r.blob.type === "application/pdf") {
      let bar = document.createElement("div");
      bar.className = "row wrap";
      for (let id of r.blob.type.startsWith("image/")
        ? ["photo-editor", "image-compressor", "image-resizer", "images-to-pdf"]
        : ["pdf-editor", "merge-pdf", "sign-pdf", "compress-pdf"]) {
        if (id === route) continue;
        let link = document.createElement("a");
        link.className = "chip";
        link.href = "#" + id;
        link.textContent = byId(id).name;
        link.onclick = () =>
          (pending = [new File([r.blob], r.name, { type: r.blob.type })]);
        bar.append(link);
      }
      d.append(bar);
    }
    return;
  }
  if (r?.archive) {
    d.innerHTML = "<b>Archive contents</b>";
    r.archive.forEach((x) => {
      let a = document.createElement("button");
      a.type = "button";
      a.className = "chip";
      a.textContent = x.name;
      a.onclick = async () => {
        try {
          check(x._data.uncompressedSize < 100e6, "Entry exceeds 100 MB.");
          download(await x.async("blob"), x.name.split("/").pop());
        } catch (e) {
          toast(e.message);
        }
      };
      d.append(a);
    });
    return;
  }
  if (r?.timer !== undefined) {
    let value = r.timer,
      last = Date.now(),
      on = true;
    d.innerHTML =
      '<h2 style="font-size:42px;font-variant-numeric:tabular-nums"></h2><button type="button" class="chip">Pause</button>';
    let b = d.querySelector("button");
    b.onclick = () => {
      last = Date.now();
      on = !on;
      b.textContent = on ? "Pause" : "Resume";
    };
    function tick() {
      let now = Date.now();
      if (on) value += (now - last) * (r.timer ? -1 : 1);
      last = now;
      let s = Math.max(
        0,
        r.timer ? Math.ceil(value / 1000) : Math.floor(value / 1000),
      );
      d.querySelector("h2").textContent = [
        Math.floor(s / 3600),
        Math.floor((s % 3600) / 60),
        s % 60,
      ]
        .map((x) => String(x).padStart(2, "0"))
        .join(":");
      if (r.timer && value <= 0) {
        clearInterval(ticker);
        b.hidden = true;
        toast("Time’s up!");
      }
    }
    ticker = setInterval(tick, 100);
    tick();
    return;
  }
  if (r?.html !== undefined) {
    d.innerHTML = '<div class="preview">' + r.html + "</div>";
    return;
  }
  if (r?.diff) {
    d.innerHTML =
      '<div style="white-space:pre-wrap">' +
      r.diff
        .map((x) => {
          let k = x.added ? "ins" : x.removed ? "del" : "span";
          return "<" + k + ">" + esc(x.value) + "</" + k + ">";
        })
        .join("") +
      "</div>";
    return;
  }
  let s = String(r?.gradient ?? r?.palette?.join(" ") ?? r ?? "");
  d.innerHTML =
    title +
    '<button class="chip push" type="button" data-act="copy">' +
    ic("Copy") +
    "Copy</button>" +
    btn("download", "Download", "Download result") +
    "</div>" +
    (r?.gradient
      ? '<div style="height:140px;border-radius:9px;background:' +
        r.gradient +
        '"></div>'
      : r?.palette
        ? '<div class="row">' +
          r.palette
            .map(
              (c) =>
                '<div style="height:84px;flex:1;background:' + c + '"></div>',
            )
            .join("") +
          "</div>"
        : "") +
    '<textarea id="out" readonly aria-label="Result"></textarea>';
  $("#out").value = s;
  if (s.length && s.length <= 1000000) {
    const next = document.createElement("button");
    next.type = "button";
    next.className = "chip";
    next.textContent = "Use text in another tool →";
    next.onclick = () =>
      popup(
        directory.filter(
          (t) =>
            t !== current && !t.accept && t.fields?.[0]?.[2] === "textarea",
        ),
        [new File([s], "result.txt", { type: "text/plain" })],
      );
    d.append(next);
  }
  $("#out").style.minHeight =
    s.length < 100 && !s.includes("\n") ? "50px" : "160px";
  $("#out").placeholder = "Empty result";
}
function download(b, n) {
  let a = document.createElement("a");
  a.href = url(b);
  a.download = n;
  a.click();
}
async function copy(v) {
  try {
    await navigator.clipboard.writeText(v);
    toast("Copied");
  } catch {
    prompt("Copy this text", v);
  }
}
function match(f, t) {
  return (
    t.accept &&
    t.accept
      .split(",")
      .some(
        (x) =>
          x === "*" ||
          x === f.type ||
          (x.endsWith("/*") && f.type.startsWith(x.slice(0, -1))) ||
          f.name
            .toLowerCase()
            .endsWith(x.startsWith(".") ? x : "." + x.split("/")[1]),
      )
  );
}
function receive(fs, choose = false) {
  if (!choose) {
    if (!fs.length) return;
    if (current && !engineReady) {
      pending = fs;
      return;
    }
    if (current?.studio) {
      if (current.accept && match(fs[0], current)) {
        clearResult();
        openStudio(fs[0]);
      } else toast("Choose a supported file.");
      return;
    }
    if (current?.accept) {
      if (!fs.every((f) => match(f, current)))
        return toast("Unsupported file type for this tool.");
      if (!multi() && fs.length > 1)
        return toast("Choose one file for this tool.");
      files = multi() ? [...files, ...fs] : fs;
      chosen();
      clearResult();
      $(".result").hidden = true;
      return;
    }
    if (
      current?.fields[0]?.[2] === "textarea" &&
      fs[0].size < 4000000 &&
      fs[0].type.startsWith("text/")
    ) {
      let dest = $("#f0");
      fs[0].text().then((s) => {
        if ($("#f0") === dest) {
          dest.value = s;
          dest.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      return;
    }
  }
  let a = [...directory]
    .sort((a, b) => Number(!!b.studio) - Number(!!a.studio))
    .filter(
      (t) =>
        t.accept &&
        fs.every((f) => match(f, t)) &&
        (t.many ||
          fs.length === 1 ||
          [
            "merge-pdf",
            "images-to-pdf",
            "batch-resize",
            "file-inspector",
            "create-zip",
            "join-text-files",
            "batch-rename",
          ].includes(t.id)),
    )
    .sort((x, y) => (x.accept === "*") - (y.accept === "*"));
  if (fs.length === 1 && fs[0].size <= 4000000) {
    const sets = {
      json: ["json-formatter", "json-minifier", "json-to-csv"],
      csv: [
        "csv-studio",
        "csv-inspector",
        "csv-to-json",
        "csv-to-markdown",
        "clean-csv",
      ],
      txt: [
        "text-editor",
        "word-counter",
        "case-converter",
        "remove-duplicate-lines",
      ],
      md: ["markdown-preview", "word-counter"],
      xml: ["xml-formatter"],
      tsv: ["tsv-to-csv"],
    };
    let list = sets[fs[0].name.split(".").pop().toLowerCase()];
    if (Array.isArray(list)) a = dedup([...fromIds(list), ...a]);
  }
  const first = [
    "pdf-editor",
    "photo-editor",
    "csv-studio",
    "merge-pdf",
    "text-editor",
    "image-compressor",
    "image-converter",
    "image-resizer",
    "pdf-viewer",
    "split-pdf",
    "compress-pdf",
  ];
  a.sort(
    (x, y) =>
      (first.indexOf(x.id) + 1 || 500) - (first.indexOf(y.id) + 1 || 500),
  );
  popup(a, fs);
}
const matchLink = (t) =>
  '<a href="#' +
  t.id +
  '">' +
  ic(t.icon) +
  esc(t.name) +
  '<small class="push">' +
  esc(t.cat) +
  "</small></a>";
function popup(a = directory, fs) {
  dialog.innerHTML =
    '<div class="row"><h2>' +
    (fs ? "Choose a tool" : "Search tools") +
    "</h2>" +
    btn("close", "X", "Close", "icon push") +
    "</div>" +
    (fs
      ? "<p>" +
        esc(fs[0].name) +
        (fs.length > 1 ? " + " + (fs.length - 1) : "") +
        "</p>"
      : "") +
    search("filter") +
    '<div id="matches"></div>';
  dialog.showModal();
  let e = $("#filter");
  e.focus();
  e.oninput = () => {
    let options = find(e.value, a);
    $("#matches").innerHTML =
      options.slice(0, 36).map(matchLink).join("") ||
      "<p>No matching tools</p>";
    dialog.querySelector("[data-more]")?.remove();
    $("#matches").insertAdjacentHTML("afterend", moreItems(options));
  };
  e.oninput();
  e.onkeydown = (x) => {
    if (x.key === "Enter") $("#matches a")?.click();
    if (x.key === "ArrowDown") $("#matches a")?.focus();
  };
  $("#matches").onkeydown = (e) => {
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      (e.key === "ArrowUp"
        ? e.target.previousElementSibling || $("#filter")
        : e.target.nextElementSibling || dialog.querySelector("[data-more]")
      )?.focus();
    }
  };
  $("#matches").onclick = (x) => {
    if (x.target.closest("a")) {
      pending = fs;
      dialog.close();
    }
  };
}
document.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
  let a = e.target.closest("a");
  if (a) {
    if (a.closest("#matches,#results"))
      requestedPreset = preset(
        $(a.closest("#matches") ? "#filter" : "#query").value,
      );
    body.classList.remove("open");
    if (
      a.hash &&
      a.getAttribute("href")?.startsWith("#") &&
      body.dataset.tool
    ) {
      e.preventDefault();
      history.pushState(null, "", location.pathname+location.search+a.hash);
      render();
      return;
    }
    if (a.hash === location.hash && a.hash) render();
    return;
  }
  let k = e.target.closest("[data-act]")?.dataset.act;
  if (!k) return;
  let [act, id] = k.split("/");
  switch (act) {
    case "star":
      favorites = favorites.includes(id)
        ? favorites.filter((x) => x !== id)
        : [id, ...favorites];
      put("favorites", favorites);
      document
        .querySelectorAll('[data-act="star/' + id + '"]')
        .forEach((b) => (b.outerHTML = star(byId(id))));
      if (route === "favorites" || (route === "home" && !$("#query").value)) {
        let y = scrollY;
        render();
        scrollTo(0, y);
      }
      toast(
        favorites.includes(id)
          ? "Added to favorites"
          : "Removed from favorites",
      );
      break;
    case "choose":
      pick.webkitdirectory = route === "folder-overview";
      pick.multiple = !current || multi();
      pick.accept =
        current?.accept && current.accept !== "*" ? current.accept : "";
      pick.value = "";
      pick.click();
      break;
    case "remove":
      files.splice(+id, 1);
      chosen();
      clearResult();
      $(".result").hidden = true;
      break;
    case "up":
      files.splice(+id - 1, 0, ...files.splice(+id, 1));
      chosen();
      clearResult();
      $(".result").hidden = true;
      break;
    case "side":
      body.classList.toggle(innerWidth <= 940 ? "open" : "closed");
      break;
    case "search":
      popup();
      break;
    case "close":
      dialog.close();
      break;
    case "theme":
      dark = !dark;
      put("dark", dark); try{ localStorage.setItem("jk_theme",dark?"dark":"light") }catch{}
      renderNav();
      break;
    case "share":
      copy(new URL(current.id + "/", document.baseURI).href);
      break;
    case "copy":
      copy($("#out").value);
      break;
    case "download":
      download(
        new Blob([$("#out").value], { type: "text/plain" }),
        route +
          (/csv$/.test(route)
            ? ".csv"
            : route.endsWith("json") || route === "json-formatter"
              ? ".json"
              : ".txt"),
      );
      break;
    case "clear":
      recent = [];
      put("recent", []);
      render();
      break;
    case "resetform":
      render();
      break;
    case "reset":
      if (confirm("Clear all saved NimKit data in this browser?")) {
        for (let x of ["dark", "recent", "favorites", "notes"])
          localStorage.removeItem("nimkit." + x);
        location.reload();
      }
      break;
  }
});
$("#shade").onclick = () => body.classList.remove("open");
pick.onchange = () => receive([...pick.files]);
document.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (!dialog.open) popup();
  }
  if (e.key === "Escape") body.classList.remove("open");
};
document.ondragover = (e) => {
  e.preventDefault();
  body.classList.add("over");
};
document.ondragleave = () => body.classList.remove("over");
document.ondrop = (e) => {
  e.preventDefault();
  body.classList.remove("over");
  receive([...e.dataTransfer.files]);
};
document.onpaste = (e) => {
  if (e.clipboardData.files.length && !dialog.open)
    receive([...e.clipboardData.files]);
};
window.onhashchange = render;
render();
