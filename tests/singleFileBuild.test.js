import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { decodeTemplateEntries } from "../src/ui/templateLoader.js";
import { buildSingleFileHtml } from "../scripts/buildSingleFile.mjs";
import { TEMPLATE_PIECE_MAP } from "../src/vision/classifyBoard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_VERSION = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8")
).version;

describe("decodeTemplateEntries", () => {
  it("decodes all provided template data URLs without external fetch", async () => {
    const fakeDecode = async (src) => ({ width: 104, height: 104, data: new Uint8ClampedArray(4), src });
    const result = await decodeTemplateEntries(
      {
        white_king: "data:image/png;base64,AAA=",
        black_king: "data:image/png;base64,BBB=",
      },
      fakeDecode,
      500
    );

    assert.deepEqual(Object.keys(result.templates).sort(), ["black_king", "white_king"]);
    assert.deepEqual(result.failedTemplates, []);
  });

  it("never hangs indefinitely and reports failed or timed-out templates", async () => {
    const fakeDecode = (src) => {
      if (src.includes("BROKEN")) {
        return Promise.reject(new Error("corrupt base64"));
      }
      if (src.includes("HANG")) {
        return new Promise(() => {});
      }
      return Promise.resolve({ width: 104, height: 104, data: new Uint8ClampedArray(4) });
    };

    const result = await decodeTemplateEntries(
      {
        white_pawn: "data:image/png;base64,OK",
        white_rook: "data:image/png;base64,BROKEN",
        black_queen: "data:image/png;base64,HANG",
      },
      fakeDecode,
      40
    );

    assert.deepEqual(Object.keys(result.templates), ["white_pawn"]);
    assert.deepEqual(result.failedTemplates.sort(), ["black_queen", "white_rook"]);
  });
});

describe("buildSingleFileHtml", () => {
  it("embeds CSS, JS, and all 12 base64 PNG templates with no external module or fetch", () => {
    const html = buildSingleFileHtml();

    assert.ok(html.includes("<style>"), "Expected inlined <style>");
    assert.ok(
      html.includes("grid-template-columns: repeat(8, minmax(0, 1fr));") &&
        html.includes("grid-template-rows: repeat(8, minmax(0, 1fr));"),
      "Board grid must lock all 8 rows and 8 columns to equal square tracks"
    );
    assert.ok(!html.includes('type="module"'), "Single-file HTML must not rely on ES module CORS on file://");
    assert.ok(!html.includes('href="./src/ui/styles.css"'), "CSS must be inlined");
    assert.ok(!html.includes('src="./src/ui/app.js"'), "JS must be inlined");

    for (const templateName of Object.keys(TEMPLATE_PIECE_MAP)) {
      assert.ok(
        html.includes(`"${templateName}": "data:image/png;base64,`),
        `Expected embedded base64 template for ${templateName}`
      );
    }
  });

  it("renders a minimal footer starting with the SemVer package version", () => {
    const html = buildSingleFileHtml();

    assert.match(PKG_VERSION, /^\d+\.\d+\.\d+$/, "Version in package.json must follow SemVer");
    assert.ok(html.includes('<footer class="app-footer">'), "Expected minimal app footer");
    assert.ok(
      html.includes(`<span id="app-version">v${PKG_VERSION}</span>`),
      `Expected footer to display v${PKG_VERSION}`
    );
    assert.ok(!html.includes("<!-- APP_VERSION -->"), "Version placeholder must be replaced");
  });
});
