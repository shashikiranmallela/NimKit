// Run from this directory after changing tool names or descriptions.
const fs = require("fs");
const { tools: catalogue, cats } = Function(
  fs.readFileSync("dist/tools.js", "utf8") +
    "\n" +
    fs.readFileSync("dist/files.js", "utf8") +
    "\n" +
    fs.readFileSync("dist/extra.js", "utf8") +
    "\n" +
    fs.readFileSync("dist/studio.js", "utf8") +
    "\n return {tools,cats};",
)();
const { transformSync } = require("esbuild");
const compile = (name, source, loader = "js") =>
  fs.writeFileSync(
    "dist/" + name,
    transformSync(source, {
      loader,
      minify: true,
      target: "es2022",
      legalComments: "inline",
    }).code,
  );
const sources = (names, ext = "js") =>
  names
    .map((n) => fs.readFileSync("dist/" + n + "." + ext, "utf8"))
    .join(ext === "js" ? "\n;\n" : "\n");
compile("main.min.css", sources(["style", "theme"], "css"), "css");
compile("engine.min.js", sources(["tools", "files", "extra", "studio"]));
const entries = catalogue.map((t) => [
  t.name,
  t.cat,
  t.desc,
  t.icon,
  t.accept || "",
  t.many ? 1 : 0,
  t.studio ? 1 : 0,
  t.tag || "",
  t.id,
]);
const manifest =
  "const registry=" +
  JSON.stringify({
    entries,
    cats,
    cases: catalogue.find((t) => t.id === "case-converter").fields[1][2],
  }) +
  ";\n";
compile("directory.min.js", manifest + sources(["icons", "app"]));
const origin = process.argv[2] || "https://nimkit.mallelashashikiran.workers.dev";
const main = fs.readFileSync("kit/classic.html", "utf8");
let links = [];
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
for (let t of catalogue) {
  const dir = "dist/" + t.id,
    url = origin + "/" + t.id + "/";
  fs.mkdirSync(dir, { recursive: true });
  let page = main
    .replace("<head>", '<head><base href="../">')
    .replace("<body>", '<body data-tool="' + t.id + '">')
    .replace(
      /<title>.*?<\/title>/s,
      "<title>" + esc(t.name) + " — Free Online Tool | NimKit</title>",
    )
    .replace(
      /<meta\s+name="description"[^>]*>/,
      '<meta name="description" content="' +
        esc(t.desc) +
        ". Free " +
        esc(t.name) +
        ' from NimKit. Runs in your browser."><link rel="canonical" href="' +
        url +
        '">',
    )
    .replace(
      '<div id="view"></div>',
      '<div id="view"><h1>' +
        esc(t.name) +
        "</h1><p>" +
        esc(t.desc) +
        "</p></div>",
    );
  fs.writeFileSync(dir + "/index.html", page);
  links.push(url);
}
fs.writeFileSync(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    [origin + "/", ...links]
      .map((url) => "<url><loc>" + url + "</loc></url>")
      .join("\n") +
    "</urlset>",
);
fs.writeFileSync(
  "dist/robots.txt",
  "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml\n",
);
console.log("Built", links.length, "tool pages");
