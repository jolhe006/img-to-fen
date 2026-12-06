import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildFen, detectOrientation } from "../src/chess/chessCore.js";
import { detectBoard } from "../src/vision/detectBoard.js";
import { classifyBoard, TEMPLATE_PIECE_MAP } from "../src/vision/classifyBoard.js";
import { decodeImageToImageData } from "./helpers/imageDecoder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, "../fixtures");
const TEMPLATES_DIR = path.resolve(__dirname, "../templates");

function loadTemplatesFromDir(dirPath) {
  const templates = {};
  for (const templateName of Object.keys(TEMPLATE_PIECE_MAP)) {
    const filePath = path.join(dirPath, `${templateName}.png`);
    templates[templateName] = decodeImageToImageData(filePath);
  }
  return templates;
}

const EXACT_FIXTURES = [
  {
    file: "Screenshot_20261122-192506_Duolingo_1_irfj.png",
    orientation: "white",
    expectedFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1",
  },
  {
    file: "Screenshot_20261122-194143_Duolingo_3_mlc9.png",
    orientation: "black",
    expectedFen: "3r4/2k1pp1p/pN4p1/B6n/3P4/7P/PP3PP1/R4RK1 w - - 0 1",
  },
  {
    file: "Screenshot_20261122-200708_Duolingo_4_sy4g.png",
    orientation: "white",
    expectedFen: "r4rk1/pq3ppp/4p3/7N/4P3/2b2P2/P4P1P/5RK1 w - - 0 1",
  },
  {
    file: "Screenshot_20261123-024055_Duolingo_6_dcoh.png",
    orientation: "black",
    expectedFen: "8/1p1k1ppp/pBrbpn2/3p4/8/2PP1N2/PP3PPP/R4RK1 w - - 0 1",
  },
  {
    file: "Screenshot_20261123-024433_Duolingo_7_fd28.png",
    orientation: "black",
    expectedFen: "8/7p/p2k1p2/3p2p1/3P4/2P4P/P3RPPK/8 w - - 0 1",
  },
  {
    file: "Screenshot_20261123-024433_Duolingo_10_5yj5.png",
    orientation: "black",
    expectedFen: "8/7p/p2k1p2/3p2p1/3P4/2P4P/P3RPPK/8 w - - 0 1",
  },
];

describe("classifyBoard", () => {
  const allTemplates = loadTemplatesFromDir(TEMPLATES_DIR);
  const classicTemplates = loadTemplatesFromDir(path.join(TEMPLATES_DIR, "classic"));

  for (const fixture of EXACT_FIXTURES) {
    it(`classifies all 64 squares to match EXPECTED_FEN for ${fixture.file}`, () => {
      const imageData = decodeImageToImageData(path.join(FIXTURES_DIR, fixture.file));
      const detection = detectBoard(imageData);
      const { board } = classifyBoard(imageData, detection, allTemplates);
      const fen = buildFen(board, fixture.orientation);

      assert.equal(fen, fixture.expectedFen);
    });
  }

  it("flags low-confidence square instead of failing on _9_pyr3", () => {
    const filePath = path.join(FIXTURES_DIR, "Screenshot_20261123-024320_Duolingo_9_pyr3.png");
    const imageData = decodeImageToImageData(filePath);
    const detection = detectBoard(imageData);
    const { board, lowConfidence } = classifyBoard(imageData, detection, allTemplates);
    const fen = buildFen(board, "black");

    const acceptedFens = new Set([
      "8/5ppp/p2k4/3pR3/3P4/2P4P/P4PP1/6K1 w - - 0 1",
      "8/5ppp/p2k4/3pR3/3P4/2r4P/P4PP1/6K1 w - - 0 1",
    ]);
    assert.ok(acceptedFens.has(fen), `Unexpected FEN for _9_pyr3: ${fen}`);
    assert.ok(lowConfidence.length >= 1, "Expected at least one low-confidence square on _9_pyr3");
  });

  it("automatically detects orientation on real white-bottom and black-bottom captures", () => {
    const whiteCapture = path.join(FIXTURES_DIR, "Screenshot_20261122-200708_Duolingo_4_sy4g.png");
    const blackCapture = path.join(FIXTURES_DIR, "Screenshot_20261122-194143_Duolingo_3_mlc9.png");

    const whiteImg = decodeImageToImageData(whiteCapture);
    const whiteBoard = classifyBoard(whiteImg, detectBoard(whiteImg), allTemplates).board;
    const whiteOrientation = detectOrientation(whiteBoard);
    assert.equal(whiteOrientation, "white");
    assert.equal(
      buildFen(whiteBoard, whiteOrientation),
      "r4rk1/pq3ppp/4p3/7N/4P3/2b2P2/P4P1P/5RK1 w - - 0 1"
    );

    const blackImg = decodeImageToImageData(blackCapture);
    const blackBoard = classifyBoard(blackImg, detectBoard(blackImg), allTemplates).board;
    const blackOrientation = detectOrientation(blackBoard);
    assert.equal(blackOrientation, "black");
    assert.equal(
      buildFen(blackBoard, blackOrientation),
      "3r4/2k1pp1p/pN4p1/B6n/3P4/7P/PP3PP1/R4RK1 w - - 0 1"
    );
  });

  it("classifies light wood board with left eval bar (wood_chess_1.jpg) accurately", () => {
    const imageData = decodeImageToImageData(path.join(FIXTURES_DIR, "wood_chess_1.jpg"));
    const detection = detectBoard(imageData);
    const { board, lowConfidence } = classifyBoard(imageData, detection, classicTemplates);
    const orientation = detectOrientation(board);
    const fen = buildFen(board, orientation);

    assert.equal(orientation, "black");
    // a8 (row 7, col 7) has a bright video overlay icon on top of the black rook, so flagging it doubtful is valid.
    const acceptedFens = new Set([
      "rn1qkb1r/ppp1pppp/5n2/3p1b2/3P4/P4N2/1PP1PPPP/RNBQKBR1 w - - 0 1",
      "?n1qkb1r/ppp1pppp/5n2/3p1b2/3P4/P4N2/1PP1PPPP/RNBQKBR1 w - - 0 1",
    ]);
    assert.ok(acceptedFens.has(fen), `Unexpected FEN for wood_chess_1.jpg: ${fen}`);
    if (fen.startsWith("?")) {
      assert.ok(
        lowConfidence.some((entry) => entry.row === 7 && entry.col === 7),
        "Expected occluded a8 square (7,7) to be reported in lowConfidence"
      );
    }
  });

  it("marks pieces as doubtful when templates for their color are missing", () => {
    const filePath = path.join(FIXTURES_DIR, "Screenshot_20261122-192506_Duolingo_1_irfj.png");
    const imageData = decodeImageToImageData(filePath);
    const detection = detectBoard(imageData);

    const blackOnlyTemplates = Object.fromEntries(
      Object.entries(allTemplates).filter(([name]) => name.startsWith("black_"))
    );

    const { board, lowConfidence } = classifyBoard(imageData, detection, blackOnlyTemplates);
    const whiteBackRank = board[7];

    assert.ok(whiteBackRank.every((cell) => cell === "?"));
    assert.ok(lowConfidence.length >= 16);
  });
});
