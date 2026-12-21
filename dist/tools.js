"use strict";
const tools = [],
  cats = {
    Images: "Image",
    PDF: "FileText",
    Text: "Type",
    Developer: "CodeXml",
    Data: "Database",
    Design: "Palette",
    Calculators: "Calculator",
    Converters: "ArrowLeftRight",
    Files: "Folder",
    Media: "Clapperboard",
    Productivity: "ListChecks",
    Students: "GraduationCap",
    Business: "BriefcaseBusiness",
  };
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
const add = (cat, name, desc, fields, run, icon = cats[cat], accept = "") =>
  tools.push({ cat, name, desc, fields, run, icon, accept, id: slug(name) });
const T = (label = "Input", v = "") => [label, v, "textarea"],
  N = (label, v = 1, min = 0, max = 1e15) => [label, v, "number", min, max],
  S = (label, options) => [label, options[0], options],
  color = (label, v) => [label, v, "color"];
const check = (ok, msg = "Check your input and try again.") => {
  if (!ok) throw Error(msg);
};
const lines = (s) => s.split(/\r?\n/),
  words = (s) => s.match(/[\p{L}\p{M}\p{N}]+/gu) || [],
  unique = (a) => [...new Set(a)],
  json = (x) => JSON.stringify(x, null, 2),
  fmt = (n) => {
    check(Number.isFinite(n), "The result is undefined. Check the values.");
    return Number(n.toPrecision(12)).toLocaleString("en-US", {
      maximumSignificantDigits: 12,
      useGrouping: false,
    });
  },
  sum = (a) => a.reduce((x, y) => x + y, 0);
const text = (name, desc, run, icon) =>
  add("Text", name, desc, [T()], run, icon);
const count = (s) =>
  "Words: " +
  words(s).length +
  "\nCharacters: " +
  [...s].length +
  "\nWithout spaces: " +
  [...s.replace(/\s/g, "")].length +
  "\nLines: " +
  lines(s).length +
  "\nParagraphs: " +
  s.trim().split(/\n\s*\n/).length;
text("Word Counter", "Count words, characters and lines", count, "WholeWord");
text(
  "Reading Time",
  "Estimate silent reading and speech time",
  (s) =>
    "Reading at 220 wpm: " +
    Math.ceil((words(s).length * 60) / 220) +
    " seconds\nSpeaking at 140 wpm: " +
    Math.ceil((words(s).length * 60) / 140) +
    " seconds",
);
const caps = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(),
  tokens = (s) =>
    words(s.replace(/([a-z])([A-Z])/g, "$1 $2")).map((x) => x.toLowerCase());
add(
  "Text",
  "Case Converter",
  "Change capitalization or naming style",
  [
    T(),
    S("Style", [
      "UPPERCASE",
      "lowercase",
      "Title Case",
      "Sentence case",
      "camelCase",
      "PascalCase",
      "snake_case",
      "kebab-case",
      "Toggle",
      "CONSTANT_CASE",
      "dot.case",
      "path/case",
    ]),
  ],
  (s, k) =>
    ({
      CONSTANT_CASE: () => tokens(s).join("_").toUpperCase(),
      "dot.case": () => tokens(s).join("."),
      "path/case": () => tokens(s).join("/"),
      UPPERCASE: () => s.toUpperCase(),
      lowercase: () => s.toLowerCase(),
      "Title Case": () => s.replace(/[\p{L}]+/gu, caps),
      "Sentence case": () =>
        s
          .toLowerCase()
          .replace(/(^|[.!?]\s+|\n)\p{L}/gu, (x) => x.toUpperCase()),
      camelCase: () =>
        tokens(s)
          .map((w, i) => (i ? caps(w) : w))
          .join(""),
      PascalCase: () => tokens(s).map(caps).join(""),
      snake_case: () => tokens(s).join("_"),
      "kebab-case": () => tokens(s).join("-"),
      Toggle: () =>
        [...s]
          .map((c) =>
            c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase(),
          )
          .join(""),
    })[k](),
  "CaseSensitive",
);
for (const [name, desc, fn] of [
  ["Remove Duplicate Lines", "Keep the first copy of each line", unique],
  [
    "Remove Empty Lines",
    "Delete blank and space-only lines",
    (a) => a.filter((x) => x.trim()),
  ],
  [
    "Trim Lines",
    "Remove leading and trailing spaces",
    (a) => a.map((x) => x.trim()),
  ],
  [
    "Number Lines",
    "Add a line number to each row",
    (a) => a.map((x, i) => i + 1 + ". " + x),
  ],
  ["Reverse Lines", "Put the last line first", (a) => a.reverse()],
  [
    "Shuffle Lines",
    "Randomize the order of a list",
    (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  ],
  [
    "Bullet List",
    "Turn lines into bullet points",
    (a) => a.map((x) => "• " + x),
  ],
  [
    "Repeated Lines",
    "Find lines that occur more than once",
    (a) => {
      let s = new Set();
      return unique(a.filter((x) => s.has(x) || !s.add(x)));
    },
  ],
  [
    "Quote Lines",
    "Wrap each line in double quotes",
    (a) => a.map((x) => JSON.stringify(x)),
  ],
])
  text(name, desc, (s) => fn(lines(s)).join("\n"));
add(
  "Text",
  "Sort Lines",
  "Order lines alphabetically or by length",
  [T(), S("Order", ["A–Z", "Z–A", "Shortest first", "Longest first"])],
  (s, m) =>
    lines(s)
      .sort((a, b) =>
        m.length === 3
          ? (m[0] === "A" ? 1 : -1) *
            a.localeCompare(b, undefined, { numeric: true })
          : (m[0] === "S" ? 1 : -1) * (a.length - b.length),
      )
      .join("\n"),
  "ListOrdered",
);
for (const [name, desc, f] of [
  [
    "Reverse Text",
    "Reverse the characters in a string",
    (s) =>
      Array.from(new Intl.Segmenter().segment(s), (x) => x.segment)
        .reverse()
        .join(""),
  ],
  [
    "Clean Spaces",
    "Collapse repeated spaces and line breaks",
    (s) => s.trim().replace(/\s+/g, " "),
  ],
  [
    "Remove Accents",
    "Strip combining accents from text",
    (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
  ],
  [
    "Remove Punctuation",
    "Keep words and remove punctuation marks",
    (s) => s.replace(/\p{P}/gu, ""),
  ],
  [
    "Remove Numbers",
    "Strip digits from a paragraph",
    (s) => s.replace(/\p{N}/gu, ""),
  ],
  [
    "Extract Numbers",
    "List signed decimal values in text",
    (s) => (s.match(/-?\d+(?:\.\d+)?/g) || []).join("\n"),
  ],
  [
    "Extract Emails",
    "Collect distinct email addresses",
    (s) => unique(s.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || []).join("\n"),
  ],
  [
    "Extract Links",
    "Find HTTP and HTTPS links",
    (s) => unique(s.match(/https?:\/\/[^\s<>"']+/gi) || []).join("\n"),
  ],
  [
    "Extract Hashtags",
    "Collect unique social tags",
    (s) => unique(s.match(/#[\p{L}\p{N}_]+/gu) || []).join("\n"),
  ],
  [
    "Hashtag Maker",
    "Create a hashtag from each line",
    (s) =>
      lines(s)
        .map((x) => "#" + words(x).map(caps).join(""))
        .join(" "),
  ],
  [
    "Slug Generator",
    "Turn a title into a URL path",
    (s) => tokens(s).join("-"),
  ],
  [
    "Initials Maker",
    "Shorten names to their initials",
    (s) =>
      lines(s)
        .map((x) =>
          words(x)
            .map((w) => w[0])
            .join("")
            .toUpperCase(),
        )
        .join("\n"),
  ],
  [
    "Word Frequency",
    "Rank words by number of uses",
    (s) =>
      Object.entries(
        words(s.toLowerCase()).reduce(
          (a, w) => ((a[w] = (a[w] || 0) + 1), a),
          Object.create(null),
        ),
      )
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => k + " × " + v)
        .join("\n"),
  ],
  [
    "Palindrome Checker",
    "Compare text forwards and backwards",
    (s) => {
      let a = words(s.toLowerCase()).join("");
      return a && a === [...a].reverse().join("")
        ? "Palindrome"
        : "Not a palindrome";
    },
  ],
  [
    "Smart Quote Cleaner",
    "Replace typographic quotes and dashes",
    (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-"),
  ],
  [
    "Unicode Inspector",
    "Read the code point of every character",
    (s) =>
      [...s]
        .map(
          (c) =>
            c +
            "  U+" +
            c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"),
        )
        .join("\n"),
  ],
  [
    "UTF-8 Size",
    "Measure text in bytes and KiB",
    (s) => {
      let n = new TextEncoder().encode(s).length;
      return n + " bytes • " + fmt(n / 1024) + " KiB";
    },
  ],
])
  text(name, desc, f);
add(
  "Text",
  "Find and Replace",
  "Replace all literal matches",
  [T(), ["Find", ""], ["Replace with", "", "optional"]],
  (s, f, r) => s.split(f).join(r),
  "Replace",
);
add(
  "Text",
  "Join Lines",
  "Combine rows with a separator",
  [T(), ["Separator", ", ", "optional"]],
  (s, d) => lines(s).join(d),
);
add(
  "Text",
  "Split Text",
  "Put each delimited part on a new line",
  [T(), ["Delimiter", ","]],
  (s, d) => s.split(d).join("\n"),
);
add(
  "Text",
  "Repeat Text",
  "Make multiple copies of a phrase",
  [T(), N("Copies", 3, 1, 5000)],
  (s, n) => {
    check(s.length * n < 2e6);
    return Array.from({ length: n }, () => s).join("\n");
  },
);
add(
  "Text",
  "Text Compare",
  "Highlight inserted and deleted words",
  [T("Original"), T("Revised")],
  (a, b) => ({
    diff:
      Diff.diffWordsWithSpace(a, b, { timeout: 1500 }) ||
      (() => {
        throw Error("Try a shorter comparison.");
      })(),
  }),
  "Columns2",
);
const dev = (n, d, f, i) => add("Developer", n, d, [T()], f, i);
dev(
  "JSON Formatter",
  "Format and validate JSON",
  (s) => json(JSON.parse(s)),
  "Braces",
);
dev("JSON Minifier", "Remove unnecessary JSON whitespace", (s) =>
  JSON.stringify(JSON.parse(s)),
);
dev("JSON Key Sorter", "Sort object keys recursively", (s) =>
  JSON.stringify(
    JSON.parse(s),
    (k, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(
            Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
          )
        : v,
    2,
  ),
);
dev("JSON String Escape", "Quote and escape a string", (s) =>
  JSON.stringify(s),
);
dev("JSON String Unescape", "Decode a quoted JSON string", (s) => {
  let v = JSON.parse(s);
  check(typeof v === "string");
  return v;
});
const encode = (s) => new TextEncoder().encode(s),
  decode = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b),
  to64 = (s) =>
    btoa(Array.from(encode(s), (x) => String.fromCharCode(x)).join("")),
  from64 = (s) => decode(Uint8Array.from(atob(s), (x) => x.charCodeAt(0)));
for (let [name, f, g] of [
  ["Base64", to64, from64],
  ["URL Component", encodeURIComponent, decodeURIComponent],
  [
    "HTML Entity",
    (s) =>
      s
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;"),
    (s) => {
      let d = document.createElement("textarea");
      d.innerHTML = s.replaceAll("<", "&lt;");
      return d.value;
    },
  ],
  [
    "Hex",
    (s) =>
      Array.from(encode(s), (x) => x.toString(16).padStart(2, "0")).join(" "),
    (s) => {
      s = s.replace(/\s/g, "");
      check(/^([a-f0-9]{2})+$/i.test(s));
      return decode(Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16)));
    },
  ],
  [
    "Binary",
    (s) =>
      Array.from(encode(s), (x) => x.toString(2).padStart(8, "0")).join(" "),
    (s) => {
      s = s.replace(/\s/g, "");
      check(/^([01]{8})+$/.test(s));
      return decode(Uint8Array.from(s.match(/.{8}/g), (x) => parseInt(x, 2)));
    },
  ],
]) {
  dev(name + " Encoder", "Encode plain text as " + name, f);
  dev(name + " Decoder", "Read " + name + " as plain text", g);
}
dev(
  "URL Parser",
  "Inspect a link and its parameters",
  (s) => {
    let u = new URL(s);
    return json({
      protocol: u.protocol,
      host: u.host,
      path: u.pathname,
      query: [...u.searchParams],
      hash: u.hash,
    });
  },
  "Link",
);
dev("Query to JSON", "Extract key-value pairs from a query string", (s) =>
  json(Object.fromEntries(new URLSearchParams(s))),
);
dev("JSON to Query", "Build a query from a flat object", (s) =>
  new URLSearchParams(JSON.parse(s)).toString(),
);
dev(
  "Markdown Preview",
  "Render headings, lists and tables",
  (s) => ({
    html: DOMPurify.sanitize(marked.parse(s), {
      ALLOWED_TAGS:
        "h1 h2 h3 h4 h5 h6 p em strong blockquote pre code table tr td th thead tbody ul ol li br hr del".split(
          " ",
        ),
      ALLOWED_ATTR: [],
    }),
  }),
  "Notebook",
);
dev("HTML to Text", "Strip markup from HTML snippets", (s) => {
  let t = document.createElement("template");
  t.innerHTML = s;
  t.content.querySelectorAll("script,style").forEach((x) => x.remove());
  return t.content.textContent;
});
dev("XML Formatter", "Validate and indent XML elements", (s) => {
  let d = new DOMParser().parseFromString(s, "application/xml");
  check(!d.querySelector("parsererror"), "Invalid XML");
  let i = 0;
  return new XMLSerializer()
    .serializeToString(d)
    .replace(/>\s*</g, ">\n<")
    .split("\n")
    .map((x) => {
      if (/^<\//.test(x)) i--;
      let r = "  ".repeat(Math.max(i, 0)) + x;
      if (/^<[\w:]/.test(x) && !/(<\/|\/>)/.test(x)) i++;
      return r;
    })
    .join("\n");
});
add(
  "Developer",
  "UUID Generator",
  "Create random version 4 IDs",
  [N("Quantity", 1, 1, 500)],
  (n) => Array.from({ length: n }, () => crypto.randomUUID()).join("\n"),
  "Fingerprint",
);
add(
  "Developer",
  "Password Generator",
  "Generate a random password locally",
  [
    N("Length", 20, 8, 256),
    S("Characters", ["Letters, digits & symbols", "Letters & digits"]),
  ],
  (n, m) => {
    let a =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789" +
      (m.includes("symbols") ? "!@#$%&*-_+" : "");
    let s = "";
    while (s.length < n) {
      let r = crypto.getRandomValues(new Uint8Array(1))[0];
      if (r < 256 - (256 % a.length)) s += a[r % a.length];
    }
    return s;
  },
  "KeyRound",
);
add(
  "Developer",
  "Text Checksum",
  "Calculate a SHA digest of text",
  [T(), S("Algorithm", ["SHA-256", "SHA-384", "SHA-512"])],
  async (s, k) => hex(await crypto.subtle.digest(k, encode(s))),
);
const hex = (b) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
dev("Unix Timestamp", "Convert seconds or milliseconds to UTC", (s) =>
  new Date(Number(s) * (Math.abs(Number(s)) < 1e11 ? 1000 : 1)).toISOString(),
);
dev("Date to Epoch", "Convert ISO dates to Unix seconds", (s) =>
  fmt(new Date(s).getTime() / 1000),
);
add(
  "Developer",
  "Number Base Converter",
  "Convert integers across bases 2 to 36",
  [["Integer", "FF"], N("From base", 16, 2, 36), N("To base", 10, 2, 36)],
  (s, a, b) => {
    check(Number.isInteger(a) && Number.isInteger(b) && /^[a-z0-9]+$/i.test(s));
    return [...s]
      .reduce((v, c) => {
        let x = parseInt(c, 36);
        check(x < a);
        return v * BigInt(a) + BigInt(x);
      }, 0n)
      .toString(b)
      .toUpperCase();
  },
);
const data = (n, d, f) => add("Data", n, d, [T()], f);
const csv = (s) => {
    let p = Papa.parse(s.trim(), { skipEmptyLines: true });
    check(!p.errors.some((x) => x.type === "Quotes"), "Invalid CSV quotes");
    return p.data;
  },
  out = (a) => Papa.unparse(a, { escapeFormulae: true }),
  tab = (a) => Papa.unparse(a, { delimiter: "\t", escapeFormulae: true });
data("CSV to JSON", "Use column names as object keys", (s) => {
  let [h, ...a] = csv(s);
  check(unique(h).length === h.length, "Duplicate headings");
  return json(
    a.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]))),
  );
});
data("JSON to CSV", "Convert an array of flat records", (s) => {
  let a = JSON.parse(s);
  check(Array.isArray(a) && a.length, "Enter a JSON array of records.");
  return out(a);
});
data("CSV to TSV", "Make tab-separated rows", (s) => tab(csv(s)));
data("TSV to CSV", "Convert spreadsheet text to CSV", (s) =>
  out(Papa.parse(s, { delimiter: "\t" }).data),
);
data("Transpose CSV", "Swap rows and columns", (s) => {
  let a = csv(s);
  return out(
    Array.from({ length: Math.max(...a.map((x) => x.length)) }, (_, i) =>
      a.map((r) => r[i] || ""),
    ),
  );
});
data("CSV to Markdown", "Build a Markdown table", (s) => {
  let a = csv(s);
  a.splice(
    1,
    0,
    a[0].map(() => "---"),
  );
  return a
    .map(
      (r) => "| " + r.map((v) => v.replaceAll("|", "\\|")).join(" | ") + " |",
    )
    .join("\n");
});
data("Clean CSV", "Trim whitespace in each field", (s) =>
  out(csv(s).map((r) => r.map((x) => x.trim()))),
);
data("CSV Inspector", "Count rows, columns and empty cells", (s) => {
  let a = csv(s);
  return (
    "Rows including header: " +
    a.length +
    "\nColumns in first row: " +
    a[0].length +
    "\nBlank cells: " +
    a.flat().filter((x) => x === "").length +
    "\nUneven rows: " +
    a.filter((x) => x.length !== a[0].length).length
  );
});
data("JSON to JSON Lines", "Write one array item per line", (s) =>
  JSON.parse(s)
    .map((x) => JSON.stringify(x))
    .join("\n"),
);
data("JSON Lines to JSON", "Combine one record per line into an array", (s) =>
  json(
    lines(s)
      .filter(Boolean)
      .map((x) => JSON.parse(x)),
  ),
);
data("Flatten JSON", "Show nested keys as dotted paths", (s) => {
  let a = [];
  function walk(o, k) {
    if (o && typeof o === "object" && Object.keys(o).length)
      Object.entries(o).forEach(([x, v]) => walk(v, k ? k + "." + x : x));
    else a.push([k, o]);
  }
  walk(JSON.parse(s), "");
  return json(Object.fromEntries(a));
});
for (let [n, f] of [
  ["Extract Column", (a, i) => a.map((r) => r[i]).join("\n")],
  ["Remove Column", (a, i) => out(a.map((r) => r.filter((_, j) => i !== j)))],
  [
    "Sort CSV",
    (a, i) =>
      out([
        a[0],
        ...a
          .slice(1)
          .sort((x, y) =>
            x[i].localeCompare(y[i], undefined, { numeric: true }),
          ),
      ]),
  ],
  [
    "Deduplicate CSV",
    (a, i) => {
      let keys = new Set();
      return out(a.filter((r, j) => !j || (!keys.has(r[i]) && keys.add(r[i]))));
    },
  ],
])
  add(
    "Data",
    n,
    "Work with CSV by column number",
    [T("CSV including headers"), N("Column number", 1, 1)],
    (s, i) => {
      let a = csv(s);
      check(
        a.every((r) => r[i - 1] !== undefined),
        "Column missing in one or more rows.",
      );
      return f(a, i - 1);
    },
  );
const units = {
  Length: {
    m: 1,
    cm: 0.01,
    mm: 0.001,
    km: 1000,
    inch: 0.0254,
    foot: 0.3048,
    yard: 0.9144,
    mile: 1609.344,
    "nautical mile": 1852,
    micrometre: 1e-6,
    nanometre: 1e-9,
  },
  Mass: {
    kg: 1,
    g: 0.001,
    mg: 1e-6,
    lb: 0.45359237,
    oz: 0.028349523125,
    tonne: 1000,
    stone: 6.35029318,
    carat: 0.0002,
  },
  Area: {
    "m²": 1,
    "ft²": 0.09290304,
    "km²": 1e6,
    "cm²": 0.0001,
    hectare: 1e4,
    acre: 4046.8564224,
    "yd²": 0.83612736,
    "mi²": 2589988.110336,
  },
  Volume: {
    litre: 1,
    ml: 0.001,
    "m³": 1000,
    "ft³": 28.316846592,
    "US gal": 3.785411784,
    "UK gal": 4.54609,
    "US fl oz": 0.0295735295625,
    "US cup": 0.2365882365,
  },
  Time: {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    week: 604800,
    ms: 0.001,
    "365-day year": 31536000,
  },
  Speed: { "km/h": 1, "m/s": 3.6, mph: 1.609344, knot: 1.852, "ft/s": 1.09728 },
  "Digital Storage": {
    MB: 1e6,
    MiB: 1048576,
    bit: 0.125,
    byte: 1,
    kB: 1000,
    KiB: 1024,
    GB: 1e9,
    GiB: 1073741824,
    TB: 1e12,
    TiB: 1099511627776,
  },
  "Data Rate": {
    Mbps: 1,
    "MB/s": 8,
    Gbps: 1000,
    kbps: 0.001,
    "GB/s": 8000,
    "KiB/s": 0.008192,
  },
  Energy: {
    joule: 1,
    kJ: 1000,
    kcal: 4184,
    Wh: 3600,
    kWh: 36e5,
    BTU: 1055.05585,
    eV: 1.602176634e-19,
  },
  Power: { watt: 1, kW: 1000, MW: 1e6, hp: 745.699872, "BTU/h": 0.29307107 },
  Pressure: {
    bar: 1e5,
    psi: 6894.75729,
    atm: 101325,
    Pa: 1,
    kPa: 1000,
    mmHg: 133.322387415,
  },
  Force: { newton: 1, kN: 1000, dyne: 0.00001, lbf: 4.448221615, kgf: 9.80665 },
  Angle: {
    degree: 1,
    radian: 180 / Math.PI,
    turn: 360,
    gradian: 0.9,
    arcminute: 1 / 60,
    arcsecond: 1 / 3600,
  },
  Frequency: { Hz: 1, kHz: 1000, MHz: 1e6, GHz: 1e9, rpm: 1 / 60 },
  "Cooking Measures": {
    "US cup": 236.5882365,
    ml: 1,
    "US tsp": 4.92892159375,
    "US tbsp": 14.78676478125,
    "metric cup": 250,
    litre: 1000,
  },
  Density: { "kg/m³": 1, "g/cm³": 1000, "lb/ft³": 16.018463374, "g/L": 1 },
  Torque: {
    "N·m": 1,
    "lb·ft": 1.355817948,
    "lb·in": 0.112984829,
    "kgf·m": 9.80665,
  },
  "Fuel Economy": {
    "km/L": 1,
    "US mpg": 0.425143707,
    "UK mpg": 0.35400619,
    "L/100 km": 1,
  },
  "Flow Rate": {
    "L/min": 1,
    "L/s": 60,
    "m³/h": 1000 / 60,
    "US gal/min": 3.785411784,
  },
  "Electric Current": { A: 1, mA: 0.001, µA: 1e-6, kA: 1000 },
  Voltage: { V: 1, mV: 0.001, kV: 1000, µV: 1e-6 },
  Resistance: { Ω: 1, kΩ: 1000, MΩ: 1e6, mΩ: 0.001 },
  Capacitance: { F: 1, µF: 1e-6, nF: 1e-9, pF: 1e-12, mF: 0.001 },
  "CSS Units": {
    px: 1,
    pt: 96 / 72,
    inch: 96,
    cm: 96 / 2.54,
    mm: 96 / 25.4,
    pc: 16,
  },
  Acceleration: { "m/s²": 1, g: 9.80665, "ft/s²": 0.3048 },
  Illuminance: { lux: 1, "foot-candle": 10.76391042, phot: 1e4 },
  Temperature: { "°C": 1, "°F": 1, K: 1 },
};
for (let [n, u] of Object.entries(units)) {
  let k = Object.keys(u);
  add(
    "Converters",
    n + " Converter",
    k.join(" · "),
    [N("Value", 1, -1e15), S("From", k), S("To", [...k.slice(1), k[0]])],
    (v, a, b) => {
      let x = (v * u[a]) / u[b];
      if (n === "Temperature") {
        let c = a === "K" ? v - 273.15 : a === "°F" ? (v - 32) / 1.8 : v;
        check(c >= -273.1500001, "Below absolute zero.");
        x = b === "K" ? c + 273.15 : b === "°F" ? c * 1.8 + 32 : c;
      } else if (n === "Fuel Economy") {
        check(v > 0);
        let base = a === "L/100 km" ? 100 / v : v * u[a];
        x = b === "L/100 km" ? 100 / base : base / u[b];
      }
      return fmt(x) + " " + b;
    },
  );
}
const calc = (n, d, fields, f, c = "Calculators") =>
  add(
    c,
    n,
    d,
    fields.map((x) => (typeof x === "string" ? N(x, 10) : x)),
    (...a) => {
      let v = f(...a);
      return typeof v === "number" ? fmt(v) : v;
    },
  );
const pos = (s, v = 10) => N(s, v, 1e-10),
  pct = (s, v = 10) => N(s, v, 0, 100),
  integer = (s, v = 10) => N(s, v, 1, 1e7);
calc(
  "Percentage Calculator",
  "Find a percentage of any number",
  ["Percent", "Number"],
  (p, n) => (n * p) / 100,
);
calc(
  "Percentage Change",
  "Compare an old and new value",
  [pos("Original"), "New"],
  (a, b) => fmt(((b - a) * 100) / a) + "%",
);
calc(
  "Ratio Simplifier",
  "Reduce an integer ratio",
  [integer("First"), integer("Second", 15)],
  (a, b) => {
    let d = gcd(a, b);
    return a / d + ":" + b / d;
  },
);
function gcd(a, b) {
  check(Number.isInteger(a) && Number.isInteger(b), "Enter whole numbers.");
  while (b) [a, b] = [b, a % b];
  return a;
}
calc(
  "GCD and LCM",
  "Find common divisors and multiples",
  [integer("First"), integer("Second", 15)],
  (a, b) => "GCD: " + gcd(a, b) + "\nLCM: " + (a * b) / gcd(a, b),
);
calc(
  "Prime Checker",
  "Test a positive whole number",
  [integer("Number", 17)],
  (n) => {
    check(Number.isInteger(n));
    for (let i = 2; i * i <= n; i++)
      if (n % i === 0) return "Composite • divisible by " + i;
    return n > 1 ? "Prime" : "Neither prime nor composite";
  },
);
calc(
  "Factor Finder",
  "List positive integer divisors",
  [integer("Integer", 36)],
  (n) => {
    check(Number.isInteger(n));
    let a = [];
    for (let i = 1; i * i <= n; i++) if (n % i === 0) a.push(i, n / i);
    return unique(a)
      .sort((a, b) => a - b)
      .join(", ");
  },
);
calc("Factorial", "Calculate n factorial", [N("Integer", 5, 0, 1000)], (n) => {
  check(Number.isInteger(n));
  let v = 1n;
  for (let i = 2; i <= n; i++) v *= BigInt(i);
  return String(v);
});
calc(
  "Power Calculator",
  "Raise a number to an exponent",
  [N("Base", 2, -1e9), N("Exponent", 8, -1e6)],
  (a, b) => a ** b,
);
calc(
  "Logarithm",
  "Find a logarithm in a chosen base",
  [pos("Value", 100), pos("Base")],
  (x, b) => Math.log(x) / Math.log(b),
);
calc(
  "Pythagoras",
  "Find the hypotenuse of a right triangle",
  [pos("Side A", 3), pos("Side B", 4)],
  Math.hypot,
);
calc(
  "Quadratic Solver",
  "Solve ax² + bx + c = 0",
  ["a", "b", "c"].map((x, i) => N(x, [1, -3, 2][i], -1e9)),
  (a, b, c) => {
    check(a !== 0);
    let d = b * b - 4 * a * c;
    return d < 0
      ? "No real roots"
      : fmt((-b + Math.sqrt(d)) / (2 * a)) +
          ", " +
          fmt((-b - Math.sqrt(d)) / (2 * a));
  },
);
calc(
  "Circle Calculator",
  "Find area and circumference",
  ["Radius"],
  (r) =>
    "Area: " +
    fmt(Math.PI * r * r) +
    "\nCircumference: " +
    fmt(2 * Math.PI * r),
);
calc(
  "Rectangle Calculator",
  "Area, perimeter and diagonal",
  ["Width", "Height"],
  (a, b) =>
    "Area: " +
    fmt(a * b) +
    "\nPerimeter: " +
    fmt(2 * (a + b)) +
    "\nDiagonal: " +
    fmt(Math.hypot(a, b)),
);
calc(
  "Triangle Area",
  "Use the base and perpendicular height",
  ["Base", "Height"],
  (a, b) => (a * b) / 2,
);
calc(
  "Cylinder Volume",
  "Calculate volume in cubic units",
  ["Radius", "Height"],
  (r, h) => Math.PI * r * r * h,
);
calc(
  "Sphere Volume",
  "Calculate volume from a radius",
  ["Radius"],
  (r) => (4 * Math.PI * r ** 3) / 3,
);
calc(
  "Box Volume",
  "Find the volume of a rectangular box",
  ["Length", "Width", "Height"],
  (a, b, c) => a * b * c,
);
calc(
  "Speed Calculator",
  "Average speed for a journey",
  ["Distance (km)", pos("Time (minutes)", 60)],
  (d, t) => fmt((d * 60) / t) + " km/h",
);
calc(
  "Travel Time",
  "Estimate journey duration",
  ["Distance (km)", pos("Average speed (km/h)", 40)],
  (d, v) => fmt((d / v) * 60) + " minutes",
);
calc(
  "Trip Fuel Cost",
  "Estimate the cost of a drive",
  ["Distance (km)", pos("Mileage (km/L)", 15), "Price per litre"],
  (d, m, p) => (d / m) * p,
);
calc(
  "Electricity Cost",
  "Estimate energy usage and cost",
  ["Watts", N("Hours/day", 5, 0, 24), "Days", "Cost per kWh"],
  (w, h, d, p) =>
    fmt((w * h * d) / 1000) + " kWh • Cost: " + fmt((w * h * d * p) / 1000),
);
calc(
  "Download Time",
  "Estimate transfer time at a steady speed",
  ["File size (MB)", pos("Speed (Mbps)")],
  (s, v) => fmt((8 * s) / v) + " seconds",
);
calc(
  "Bill Splitter",
  "Include a tip and split equally",
  ["Bill", "Tip (%)", integer("People", 2)],
  (b, t, n) => fmt((b * (1 + t / 100)) / n) + " per person",
);
calc(
  "Pace Calculator",
  "Find minutes per kilometre",
  [pos("Distance (km)", 5), "Total minutes"],
  (d, m) => fmt(m / d) + " min/km",
);
calc(
  "Random Number",
  "Pick an integer in an inclusive range",
  [N("Minimum", 1, -1e9, 1e9), N("Maximum", 100, -1e9, 1e9)],
  (a, b) => {
    check(a <= b && Number.isInteger(a) && Number.isInteger(b));
    return Math.floor(Math.random() * (b - a + 1)) + a;
  },
);
const numbers = (s) => {
  let a = s
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  check(
    a.every(Number.isFinite),
    "Enter numbers separated by commas or spaces.",
  );
  return a;
};
calc(
  "Statistics",
  "Mean, median, range and population deviation",
  [T("Numbers", "1, 2, 3, 4, 5")],
  (s) => {
    let a = numbers(s).sort((x, y) => x - y),
      n = a.length,
      m = sum(a) / n;
    return (
      "Sum: " +
      fmt(sum(a)) +
      "\nMean: " +
      fmt(m) +
      "\nMedian: " +
      fmt((a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2) +
      "\nRange: " +
      fmt(a[n - 1] - a[0]) +
      "\nStandard deviation: " +
      fmt(Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / n))
    );
  },
);
const biz = (...a) => calc(...a, "Business");
biz(
  "Discount Calculator",
  "Find sale price and savings",
  ["Price", pct("Discount (%)")],
  (p, d) =>
    "Final price: " + fmt(p * (1 - d / 100)) + "\nSaved: " + fmt((p * d) / 100),
);
biz(
  "GST Calculator",
  "Add or remove a specified tax rate",
  ["Amount", "Tax (%)", S("Mode", ["Add tax", "Remove tax"])],
  (a, r, m) => {
    let b = m === "Add tax" ? a : a / (1 + r / 100);
    return (
      "Base: " +
      fmt(b) +
      "\nTax: " +
      fmt((b * r) / 100) +
      "\nTotal: " +
      fmt(b * (1 + r / 100))
    );
  },
);
biz(
  "Profit Margin",
  "Calculate gross profit and margin",
  ["Cost", pos("Sale price", 15)],
  (c, p) =>
    "Profit: " + fmt(p - c) + "\nMargin: " + fmt(((p - c) * 100) / p) + "%",
);
biz(
  "Markup Calculator",
  "Set a selling price using markup",
  ["Cost", "Markup (%)"],
  (c, m) => c * (1 + m / 100),
);
biz(
  "Break-even Point",
  "Minimum whole units to cover costs",
  ["Fixed costs", "Unit cost", pos("Sale price", 15)],
  (f, v, p) => {
    check(p > v, "Price must exceed unit cost.");
    return Math.ceil(f / (p - v)) + " units";
  },
);
biz(
  "Simple Interest",
  "Estimate interest on a principal",
  ["Principal", "Annual rate (%)", "Years"],
  (p, r, t) => (p * r * t) / 100,
);
biz(
  "Compound Interest",
  "Estimate a balance after compounding",
  ["Principal", "Annual rate (%)", "Years", pos("Compounds per year", 12)],
  (p, r, t, n) => p * (1 + r / 100 / n) ** (t * n),
);
biz(
  "EMI Calculator",
  "Estimate fixed monthly loan payments",
  ["Principal", "Annual rate (%)", integer("Months", 12)],
  (p, r, n) => (r ? (p * r) / 1200 / (1 - (1 + r / 1200) ** -n) : p / n),
);
biz(
  "SIP Calculator",
  "Estimate monthly investments made in advance",
  ["Monthly deposit", "Assumed annual rate (%)", integer("Months", 60)],
  (p, r, n) => {
    let i = r / 1200;
    return i ? (p * ((1 + i) ** n - 1) * (1 + i)) / i : p * n;
  },
);
biz(
  "Return on Investment",
  "Compare proceeds to cost",
  [pos("Initial cost"), "Final value"],
  (p, v) => fmt((v / p - 1) * 100) + "%",
);
biz(
  "Hourly Rate",
  "Convert annual pay to hourly pay",
  ["Annual pay", pos("Hours/week", 40), pos("Paid weeks", 52)],
  (a, h, w) => a / h / w,
);
biz(
  "Freelance Quote",
  "Estimate a quote with a contingency",
  ["Hours", "Hourly rate", "Expenses", "Contingency (%)"],
  (h, r, e, c) => (h * r + e) * (1 + c / 100),
);
biz(
  "Ad Metrics",
  "Calculate click rate and cost per click",
  ["Ad spend", pos("Impressions", 1000), pos("Clicks", 30)],
  (s, i, c) => "CTR: " + fmt((c * 100) / i) + "%\nCPC: " + fmt(s / c),
);
biz(
  "UTM Link Builder",
  "Tag a campaign link",
  [
    ["URL", "https://example.com"],
    ["Source", "newsletter"],
    ["Medium", "email"],
    ["Campaign", "launch"],
  ],
  (s, ...v) => {
    let u = new URL(s);
    check(/^https?:$/.test(u.protocol));
    v.forEach((x, i) =>
      u.searchParams.set("utm_" + ["source", "medium", "campaign"][i], x),
    );
    return u.href;
  },
);
const edu = (...a) => calc(...a, "Students");
edu(
  "Attendance Calculator",
  "Check attendance and classes needed",
  [N("Attended", 33), pos("Held", 50), N("Target (%)", 75, 0.01, 100)],
  (a, b, t) => {
    check(a <= b);
    let m = (a / b) * 100;
    return (
      fmt(m) +
      "% attended\n" +
      (m >= t
        ? "Can miss " + Math.floor((a * 100) / t - b + 1e-9) + " classes"
        : t === 100
          ? "100% is unreachable with existing absences."
          : "Attend the next " +
            Math.ceil((b * t - 100 * a) / (100 - t) - 1e-9) +
            " classes")
    );
  },
);
edu(
  "CGPA to Percentage",
  "Use your institution’s multiplier",
  ["CGPA", pos("Multiplier", 9.5)],
  (a, b) => fmt(a * b) + "%",
);
edu(
  "Weighted GPA",
  "Calculate a credit-weighted average",
  [
    T("Grade points, one per subject or comma separated", "8,9,7"),
    T("Credits in the same order", "3,4,2"),
  ],
  (s, t) => {
    let a = numbers(s),
      b = numbers(t);
    check(a.length === b.length && b.every((x) => x > 0));
    return sum(a.map((x, i) => x * b[i])) / sum(b);
  },
);
edu(
  "Marks Percentage",
  "Calculate your score as a percentage",
  ["Marks received", pos("Maximum marks", 100)],
  (a, b) => fmt((100 * a) / b) + "%",
);
edu(
  "Final Grade Needed",
  "Find the exam score for a target grade",
  [
    pct("Current average", 80),
    pct("Target grade", 85),
    N("Exam weight (%)", 40, 1, 100),
  ],
  (a, b, c) => fmt((b * 100 - a * (100 - c)) / c) + "% needed",
);
edu(
  "Study Planner",
  "Divide revision time across days",
  ["Chapters", integer("Days", 5), "Minutes per chapter"],
  (a, b, c) =>
    "Average: " +
    fmt(a / b) +
    " chapters and " +
    fmt((a * c) / b) +
    " minutes per day",
);
edu(
  "Reading Planner",
  "Plan daily pages and reading time",
  ["Pages remaining", integer("Days", 5), pos("Pages per hour", 20)],
  (a, d, p) =>
    Math.ceil(a / d) +
    " pages per day • " +
    fmt((Math.ceil(a / d) / p) * 60) +
    " minutes",
);
const date = (n, v) => [n, v, "date"],
  today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10),
  days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
calc(
  "Age Calculator",
  "Completed years and total days",
  [date("Date of birth", "2000-01-01"), date("As of", today)],
  (a, b) => {
    check(b >= a);
    return (
      Number(b.slice(0, 4)) -
      Number(a.slice(0, 4)) -
      (b.slice(5) < a.slice(5)) +
      " years • " +
      days(a, b) +
      " days"
    );
  },
);
calc(
  "Date Difference",
  "Count calendar days between dates",
  [date("First", today), date("Second", today)],
  (a, b) => Math.abs(days(a, b)) + " days",
);
calc(
  "Date Offset",
  "Add or subtract calendar days",
  [date("Start", today), N("Days", 7, -100000, 100000)],
  (a, b) => new Date(Date.parse(a) + 86400000 * b).toISOString().slice(0, 10),
);
calc(
  "Weekday Finder",
  "Find the weekday for any date",
  [date("Date", today)],
  (a) =>
    new Date(a).toLocaleDateString("en", { weekday: "long", timeZone: "UTC" }),
);
add(
  "Productivity",
  "Random Picker",
  "Choose one entry from a list",
  [T("One choice per line")],
  (s) => {
    let a = lines(s).filter((x) => x.trim());
    return a[Math.floor(Math.random() * a.length)];
  },
  "Shuffle",
);
add(
  "Productivity",
  "Team Generator",
  "Shuffle names into balanced teams",
  [T("Names, one per line"), N("Teams", 2, 2, 100)],
  (s, n) => {
    let a = lines(tools.find((x) => x.id === "shuffle-lines").run(s)).filter(
      Boolean,
    );
    check(a.length >= n);
    return Array.from(
      { length: n },
      (_, i) =>
        "Team " + (i + 1) + ": " + a.filter((x, j) => j % n === i).join(", "),
    ).join("\n");
  },
);
add(
  "Productivity",
  "Time Zone Clock",
  "Show the current time in another city",
  [
    S("Time zone", [
      "UTC",
      ...(Intl.supportedValuesOf?.("timeZone") || [
        "Asia/Kolkata",
        "Europe/London",
        "America/New_York",
      ]),
    ]),
  ],
  (z) => new Date().toLocaleString("en-GB", { timeZone: z }),
  "Clock",
);
add(
  "Productivity",
  "Focus Timer",
  "Run a distraction-free countdown",
  [N("Minutes", 25, 0.01, 1440)],
  (v) => ({ timer: v * 60000 }),
  "Timer",
);
add(
  "Productivity",
  "Stopwatch",
  "Track elapsed time and pause",
  [],
  () => ({ timer: 0 }),
  "Timer",
);
add(
  "Productivity",
  "Quick Notes",
  "Save a note in this browser only",
  [],
  () => {},
  "NotebookPen",
);
add(
  "Productivity",
  "QR Code Generator",
  "Turn a link or text into a QR code",
  [T("Text or URL"), S("Error correction", ["M", "L", "Q", "H"])],
  (s, k) => {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    let q = qrcode(0, k);
    q.addData(s);
    q.make();
    let n = q.getModuleCount(),
      c = canvas((n + 8) * 10, (n + 8) * 10),
      ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#000";
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (q.isDark(i, j)) ctx.fillRect((j + 4) * 10, (i + 4) * 10, 10, 10);
    return picture(c, "qr.png");
  },
  "QrCode",
);
