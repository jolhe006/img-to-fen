import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { detectBoard } from "../src/vision/detectBoard.js";
import { decodeImageToImageData } from "./helpers/imageDecoder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, "../fixtures");

const EXPECTED_FIXTURES = [
  {
    file: "Screenshot_20261122-192506_Duolingo_1_irfj.png",
    theme: "azul",
    pieceBrightnessThreshold: 75,
  },
  {
    file: "Screenshot_20261122-194143_Duolingo_3_mlc9.png",
    theme: "azul",
    pieceBrightnessThreshold: 75,
  },
  {
    file: "Screenshot_20261122-200708_Duolingo_4_sy4g.png",
    theme: "azul",
    pieceBrightnessThreshold: 75,
  },
  {
    file: "Screenshot_20261123-024055_Duolingo_6_dcoh.png",
    theme: "vino",
    pieceBrightnessThreshold: 55,
  },
  {
    file: "Screenshot_20261123-024433_Duolingo_7_fd28.png",
    theme: "vino",
    pieceBrightnessThreshold: 55,
  },
  {
    file: "Screenshot_20261123-024320_Duolingo_9_pyr3.png",
    theme: "vino",
    pieceBrightnessThreshold: 55,
  },
  {
    file: "Screenshot_20261123-024433_Duolingo_10_5yj5.png",
    theme: "vino",
    pieceBrightnessThreshold: 55,
  },
];

function createUniformDarkImage(width, height, rgb = [18, 28, 34]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return { width, height, data };
}

describe("detectBoard", () => {
  it("throws an actionable error when the image has only uniform dark background", () => {
    const uniformImage = createUniformDarkImage(160, 320);
    assert.throws(() => detectBoard(uniformImage), /tablero/i);
  });

  for (const fixture of EXPECTED_FIXTURES) {
    it(`detects board and theme (${fixture.theme}) in ${fixture.file}`, () => {
      const imageData = decodeImageToImageData(path.join(FIXTURES_DIR, fixture.file));
      const detected = detectBoard(imageData);

      assert.equal(detected.theme, fixture.theme);
      assert.equal(detected.pieceBrightnessThreshold, fixture.pieceBrightnessThreshold);
      assert.equal(detected.left, 0);
      assert.equal(detected.squareSize, imageData.width / 8);
      assert.ok(
        Math.abs(detected.verticalSquareSize - detected.squareSize) <= 6,
        `Expected verticalSquareSize (${detected.verticalSquareSize}) within 6px of squareSize (${detected.squareSize})`
      );
    });
  }

  it("detects wood theme and skips left evaluation bar in wood_chess_1.jpg", () => {
    const imageData = decodeImageToImageData(path.join(FIXTURES_DIR, "wood_chess_1.jpg"));
    const detected = detectBoard(imageData);

    assert.equal(detected.theme, "madera");
    assert.equal(detected.templateSet, "classic");
    assert.equal(detected.pieceMaskMode, "color-distance");
    assert.ok(detected.left >= 45 && detected.left <= 58, `Unexpected left=${detected.left}`);
    assert.ok(
      Math.abs(detected.squareSize - 121.5) <= 2,
      `Expected squareSize ~121.5, got ${detected.squareSize}`
    );
  });
});
