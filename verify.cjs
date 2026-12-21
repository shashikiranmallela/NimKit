const fs = require("node:fs"),
  assert = require("node:assert/strict");
const read = (n) => fs.readFileSync("dist/" + n, "utf8");
const { tools, cats, ICONS } = Function(
  ["icons", "tools", "files", "extra", "studio"]
    .map((n) => read(n + ".js"))
    .join("\n;\n") + ";return {tools,cats,ICONS}",
)();
const ids = new Set();
for (const t of tools) {
  assert(!ids.has(t.id), t.id);
  ids.add(t.id);
  assert(cats[t.cat] && ICONS[t.icon], t.name);
  assert(typeof (t.studio || t.run) === "function");
  const html = read(t.id + "/index.html");
  assert(html.includes('data-tool="' + t.id + '"'));
  assert(fs.existsSync("dist/"+t.id+"/index.html"));
  for (let m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (m[1].startsWith("https:") || m[1].startsWith("#") || m[1] === "../")
      continue;
    assert(fs.existsSync("dist/" + m[1]), m[1]);
  }
}
const run = (n, ...args) => tools.find((t) => t.id === n).run(...args);
assert.equal(
  run("case-converter", "Hello world", "CONSTANT_CASE"),
  "HELLO_WORLD",
);
assert.equal(run("temperature-converter", 32, "°F", "°C"), "0 °C");
assert.equal(run("percentage-calculator", 20, 200), "40");
assert.equal(run("roman-numerals", 2026), "MMXXVI");
assert.equal(run("remove-duplicate-lines", "one\ntwo\none"), "one\ntwo");
assert.equal(run("base64-decoder", run("base64-encoder", "తెలుగు")), "తెలుగు");
assert.equal(
  run("file-permissions", "rwx", "r-x", "r-x"),
  "chmod 755 filename",
);
console.log(
  "Checked",
  ids.size,
  "pages and",
  Object.keys(cats).length,
  "categories",
);
console.log(
  Object.fromEntries(
    Object.keys(cats).map((c) => [c, tools.filter((t) => t.cat === c).length]),
  ),
);
assert.equal(
  run("attendance-recovery", 46, 65, 75),
  "Attend the next 11 classes.",
);
assert.equal(run("grapheme-trimmer", "👋🏾abc", 1), "👋🏾");
assert.equal(run("moving-average", "1,2,3,4", 2), "1.5\n2.5\n3.5");
assert.equal(run("pearson-correlation", "1 2 3", "2 4 6"), "1");
assert.equal(run("negative-marking", 40, 8, 1, 0.25), "38 marks");
assert.match(
  run("resume-keyword-match", "Python and SQL.", "SQL,Python,Java"),
  /2 of 3/,
);
const directory = Function(
  read("directory.min.js")
    .split("const ICONS")[0]
    .replace(/,ICONS=.*/s, ";") + ";return registry",
)();
assert.deepEqual(
  directory.entries.map((t) => t[8]),
  tools.map((t) => t.id),
);

const manifest=require('./kit/catalog.json')
const index=read('index.html')
for(const file of index.matchAll(/(?:src|href)="\/([^"]+)"/g))assert(fs.existsSync('dist/'+file[1]),file[1])
assert.equal(new Set(manifest.map(x=>x.slug)).size,manifest.length)
for(const x of manifest){
 assert(read('tools/'+x.slug+'/index.html').includes('rel="canonical"'),x.slug)
 assert(read('sitemap.xml').includes('/tools/'+x.slug+'/</loc>'))
}
console.log('Checked public dashboard and',manifest.length,'tool entries')
