const fs = require("fs");
const tools = Function(
  ["tools", "files", "extra", "studio"]
    .map((x) => fs.readFileSync("../dist/" + x + ".js", "utf8"))
    .join("\n;\n") + ";return tools",
)();
let keys = new Set(require("../specs/routes.json")),
  added = [],
  dict = {};
const extras =
  "photo-size-target photo-patch remove-pdf-watermark heic-to-jpg pdf-blackout text-editor quick-notes study-planner reading-planner attendance-calculator weighted-gpa cgpa-to-percentage marks-percentage final-grade-needed pdf-page-organizer".split(
    " ",
  );
for (let [i, t] of tools.entries()) {
  if (
    i < tools.findIndex((x) => x.id === "excel-to-csv") &&
    !extras.includes(t.id) &&
    t.id !== "pdf-form-filler" &&
    t.id !== "pdf-editor"
  )
    continue;
  const slug =
    t.id === "pdf-editor"
      ? "edit-pdf-text"
      : t.id === "photo-patch"
        ? "remove-watermark-from-image"
        : t.id;
  if (keys.has("/tools/" + slug + "/")) continue;
  const category = ["Students", "Productivity", "Calculators"].includes(t.cat)
    ? "utilities"
    : t.cat.toLowerCase();
  const name =
    slug === "edit-pdf-text"
      ? "Edit Existing PDF Text"
      : t.id === "photo-patch"
        ? "Remove Watermark from Image"
        : t.name;
  added.push({
    slug,
    category,
    original: t.id,
    milestone: "NimKit",
    keywords: [name, t.id],
    ...(!t.accept || t.accept === "*"
      ? {}
      : {
          accepts: {
            extensions: t.accept.split(",").map((v) => v.replace(/^.*\//, ".")),
            mimes: t.accept.split(",").filter((x) => x.includes("/")),
          },
        }),
  });
  dict[slug] = { name, shortDesc: t.desc };
}
fs.writeFileSync(
  "src/tools/utilities/batch-mNim.ts",
  "const list=" +
    JSON.stringify(added, null, 2) +
    '; export default list.map(t=>({...t,load:()=>import("../Classic")}))',
);
fs.writeFileSync("src/i18n/tools/nim.json", JSON.stringify(dict, null, 2));
console.log(added.length);
