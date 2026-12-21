// @vitest-environment node
import { test, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import * as pdf from "../src/engines/pdf-assembly";
import {
  UNIT_FAMILIES,
  convertUnitValue,
} from "../src/engines/unit-converters";
import {
  calculateBmi,
  evaluateExpression,
  gcdNumber,
} from "../src/engines/math-calculators";
import {
  encodeBase64,
  decodeBase64,
  encodeBase32,
  decodeBase32,
} from "../src/engines/encoding-base";
import { formatJson, csvToJson } from "../src/engines/csv-json-engine";
import { createPixelBuffer, applyInvert } from "../src/engines/image-filters";
import { unzipSync } from "fflate";
for (const n of [2, 4]) {
  test("PDF output " + n, async () => {
    const doc = await PDFDocument.create();
    for (let i = 1; i <= n; i++) doc.addPage([100 * i, 400]);
    const bytes = await doc.save();
    const widths = async (b) =>
      (await PDFDocument.load(b)).getPages().map((p) => p.getWidth());
    expect(
      await widths(
        await pdf.mergePdfs([
          { bytes, pageRange: "2 – 1" },
          { bytes, pageRange: "1" },
        ]),
      ),
    ).toEqual([200, 100, 100]);
    await expect(pdf.mergePdfs([{ bytes, pageRange: "99" }])).rejects.toThrow();
    await expect(
      pdf.splitPdf(bytes, { mode: "ranges", rangesText: "1,99" }),
    ).rejects.toThrow();
    const files = await pdf.splitPdf(bytes, { mode: "single" });
    const extracted = Object.values(unzipSync(pdf.zipSplitOutputs(files)));
    expect(extracted.length).toBe(n);
    for (let i = 0; i < n; i++)
      expect(await widths(extracted[i])).toEqual([(i + 1) * 100]);
    expect(await widths(await pdf.extractPdfPages(bytes, [1]))).toEqual([200]);
    expect(await widths(await pdf.reversePdfPages(bytes))).toEqual(
      (await widths(bytes)).reverse(),
    );
    expect((await widths(await pdf.deletePdfPages(bytes, [0]))).length).toBe(
      n - 1,
    );
  });
  test("calculations and conversions " + n, () => {
    for (const f of Object.values(UNIT_FAMILIES))
      for (const u of f.units) {
        const v = convertUnitValue(n, f.id, u.id, f.baseUnitId);
        expect(convertUnitValue(v, f.id, f.baseUnitId, u.id)).toBeCloseTo(n, 6);
      }
    expect(convertUnitValue(1000, "length", "m", "km")).toBe(1);
    expect(gcdNumber(n * 3, n * 5)).toBe(n);
    expect(evaluateExpression("2+3*" + n).value).toBe(2 + 3 * n);
    expect(calculateBmi(100, 200).bmi).toBeCloseTo(25);
    const s = "తెలుగు 😀 " + n;
    expect(decodeBase64(encodeBase64(s))).toBe(s);
    expect(decodeBase32(encodeBase32(s))).toBe(s);
    expect(JSON.parse(formatJson(JSON.stringify({ s })).output)).toEqual({ s });
    expect(csvToJson('name,id\n"A,B",' + n).output).toContain("A,B");
    expect(formatJson("{bad").error).toBeTruthy();
    const pixel = createPixelBuffer(
      1,
      1,
      new Uint8ClampedArray([n, 255, 0, 150]),
    );
    expect([...applyInvert(pixel).data]).toEqual([255 - n, 0, 255, 150]);
  });
}
