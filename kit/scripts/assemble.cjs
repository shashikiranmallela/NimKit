const fs = require("fs"),
  path = require("path");
const root = "../dist/",
  read = (p) => fs.readFileSync(p, "utf8"),
  out = (p, s) => {
    fs.mkdirSync(path.dirname(root + p), { recursive: true });
    fs.writeFileSync(root + p, s);
  };
const old = read("classic.html")
  .replace("<head>", '<head><base href="/">')
  .replace(
    "<body>",
    `<body><script>
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a){e.preventDefault();location.hash=a.getAttribute('href')}})
if(new URLSearchParams(location.search).has("embed")){document.body.classList.add("inset")}
window.addEventListener("message",event=>{
 if(event.origin!==location.origin||event.source!==parent||event.data?.type!=="classic")return;
 dark=event.data.theme==="dark"; document.body.classList.toggle("dark",dark);
 if(event.data.file instanceof File)receive([event.data.file])
})
</script><style>.inset aside,.inset header,.inset footer,.inset .title,.inset #view>.grid,.inset #view>h2{display:none!important}.inset main{margin:0!important;padding:4px!important;width:100%!important;max-width:none!important}.inset #view{padding:0!important}</style>`,
  );
out(
  "classic/index.html",
  old
    .replace("<body>", '<body data-tool="home">')
    .replace(/document.addEventListener\('click'.*?\n/, "\n"),
);
for (const dir of ["assets", "pdfjs", "tex"])
  fs.rmSync(root + dir, { force: true, recursive: true });
fs.cpSync("dist-web", root, { recursive: true });
const wasm = root + "tex/wasm/busytex.wasm",
  data = fs.readFileSync(wasm);
for (let i = 0; i < 2; i++)
  fs.writeFileSync(
    wasm + "." + i,
    data.subarray(i * 16777216, (i + 1) * 16777216),
  );
fs.unlinkSync(wasm);
let page = read(root + "index.html");
const manifest = require("../catalog.json");
let pages = [
  "about",
  "blog",
  "contact",
  "settings",
  "privacy",
  "favorites",
  "recent",
  "tools",
  ...new Set(manifest.map((x) => x.category)),
];
let urls = [],
  origin = "https://nimkit.mallelashashikiran.workers.dev";
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
for (let { slug, name, shortDesc } of [
  ...pages.map((x) => ({
    slug: x,
    name: x[0].toUpperCase() + x.slice(1),
    shortDesc: "NimKit browser tools",
  })),
  ...manifest.map((x) => ({ ...x, slug: "tools/" + x.slug })),
]) {
  const url = origin + "/" + slug + "/";
  urls.push(url);
  out(
    slug + "/index.html",
    page
      .replace(
        /<title>.*?<\/title>/,
        "<title>" +
          escape(name) +
          ' · NimKit</title><link rel="canonical" href="' +
          url +
          '">',
      )
      .replace(
        /<meta\s+name="description"[^>]*>/,
        '<meta name="description" content="' + escape(shortDesc) + '">',
      )
      .replace(
        '<div id="root"></div>',
        '<div id="root"><h1>' +
          escape(name) +
          "</h1><p>" +
          escape(shortDesc) +
          "</p></div>",
      ),
  );
}
out(
  "sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    [origin + "/", ...urls]
      .map((url) => "<url><loc>" + url + "</loc></url>")
      .join("\n") +
    "</urlset>",
);
let credits =
  read("LICENSE") +
  "\nNimKit uses adapted ToolBox components.\n" +
  read(root + "lib/credits.txt");
for (let n of Object.keys(require("../package.json").dependencies)) {
  let dir = "node_modules/" + n;
  for (let f of fs.readdirSync(dir))
    if (
      /^(licen[cs]e|ofl|notice)(\.(txt|md))?$/i.test(f) &&
      fs.statSync(dir + "/" + f).isFile()
    )
      credits += "\n" + n + "\n" + read(dir + "/" + f);
}
out("credits.txt", credits);
console.log(urls.length + " routes built");
