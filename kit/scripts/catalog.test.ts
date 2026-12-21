import { test, expect } from "vitest";
import { getAllTools } from "../src/tools/registry";
import { getToolMeta } from "../src/i18n";
import { writeFileSync } from "node:fs";
test("all routes have an implementation", async () => {
  const all = getAllTools();
  const manifest = all.map(({ slug, category }) => ({
    slug,
    category,
    ...getToolMeta(slug, "en"),
  }));
  writeFileSync("catalog.json", JSON.stringify(manifest, null, 2));
  console.log(manifest.length);
  expect(manifest.length).toBeGreaterThan(550);
  for (let t of all) {
    expect(typeof t.load).toBe("function");
    expect(t.slug).toMatch(/^[a-z0-9-]+$/);
  }
});
