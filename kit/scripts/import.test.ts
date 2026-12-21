import { test, expect } from "vitest";
import { getAllTools } from "../src/tools/registry";
test("load each registered tool component", async () => {
  const errors = [];
  for (const t of getAllTools())
    try {
      const mod = await t.load();
      expect(typeof mod.default).toBe("function");
    } catch (e) {
      errors.push([t.slug, e.message]);
    }
  console.log("Import errors", errors.length, errors.slice(0, 3));
  expect(errors.length).toBe(0);
}, 120000);
