const { JSDOM } = require("jsdom"),
  fs = require("fs"),
  read = (f) => fs.readFileSync("../dist/" + f, "utf8");
const entries = JSON.parse(
  fs
    .readFileSync("src/tools/utilities/batch-mNim.ts", "utf8")
    .split("=")[1]
    .split("; export")[0],
);
const w = new JSDOM(read("classic/index.html"), {
  url: "https://example.org/classic/?embed=1#quick-notes",
  runScripts: "outside-only",
}).window;
Object.assign(w, { TextEncoder, TextDecoder });
w.scrollTo = () => {};
w.HTMLDialogElement.prototype.close = () => {};
const run = w.Function(
  read("directory.min.js") +
    ";" +
    read("engine.min.js") +
    ";engineReady=true;for(let t of tools)Object.assign(lookup.get(t.id),t);return render",
);
const render = run();
for (const mode of ["dark", "light"]) {
  w.document.body.classList.toggle("dark", mode === "dark");
  for (const entry of entries) {
    const slug = entry.original || entry.slug;
    w.history.replaceState(null, "", "/classic/?embed=1#" + slug);
    render();
    if (
      !w.document.querySelector(
        "#view input,#view button,#view textarea,#view select",
      ) ||
      w.location.hash !== "#" + slug
    )
      throw Error(slug);
  }
}
console.log(entries.length, "embedded panels in two themes");
w.close();
