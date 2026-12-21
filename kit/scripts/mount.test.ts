import { test, expect } from "vitest";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createElement } from "react";
import { getAllTools } from "../src/tools/registry";
import { setTheme, toggleLightDarkTheme } from "../src/state/preferences";
import { createRequire } from "node:module";
const { createCanvas, ImageData } = createRequire(import.meta.url)(
  "@napi-rs/canvas",
);
globalThis.ImageData = ImageData;
const backing = function () {
  if (
    !this.native ||
    this.native.width !== this.width ||
    this.native.height !== this.height
  )
    this.native = createCanvas(this.width || 1, this.height || 1);
  return this.native;
};
HTMLCanvasElement.prototype.getContext = function (kind) {
  return kind === "2d" ? backing.call(this).getContext(kind) : null;
};
HTMLCanvasElement.prototype.toDataURL = function (...args) {
  return backing.call(this).toDataURL(...args);
};
URL.createObjectURL = () => "blob:sample";
URL.revokeObjectURL = () => {};
const interactions = [];
test("mount catalogue in both themes", async () => {
  const issues = [],
    results = {};
  for (const mode of ["dark", "light"]) {
    setTheme(mode as any);
    toggleLightDarkTheme();
    expect(toggleLightDarkTheme()).toBe(mode);
    expect(document.documentElement.dataset.theme).toBe(mode);
    for (const tool of getAllTools()) {
      let d = document.createElement("div");
      document.body.append(d);
      const root = createRoot(d, {
        onUncaughtError: (e) => issues.push([tool.slug, String(e)]),
      });
      try {
        const m = await tool.load();
        flushSync(() =>
          root.render(
            createElement(m.default, { tool, onClearInitialFile: () => {} }),
          ),
        );
        const sample = [...d.querySelectorAll("button")].find(
          (b) =>
            /^(Load Sample|Sample|Use Sample|Load Example|Example)$/i.test(
              b.textContent.trim(),
            ) && !b.disabled,
        );
        if (
          sample &&
          !["media", "images", "pdf", "design", "files"].includes(tool.category)
        ) {
          const before = d.innerHTML;
          flushSync(() => sample.click());
          await new Promise((r) => setTimeout(r, 2));
          interactions.push([tool.slug, before !== d.innerHTML]);
        }
        if (!d.childElementCount) issues.push([tool.slug, "empty"]);
        results[tool.slug] =
          [...d.querySelectorAll("button")]
            .map((b) => b.textContent)
            .slice(0, 10)
            .join("|") || d.innerHTML.slice(0, 70);
      } catch (e) {
        issues.push([tool.slug, String(e)]);
      } finally {
        root.unmount();
        d.remove();
      }
    }
  }
  console.log(
    "Interactions",
    interactions.length,
    interactions.filter((x) => x[1]).length,
    Object.keys(results).length,
  );
  expect(issues).toEqual([]);
}, 180000);
