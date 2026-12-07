import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  validateImageFile,
  resolveConversionOutput,
  pieceToUnicode,
  formatLowConfidenceMessage,
  applyManualPieceEdit,
  readImageFromClipboard,
} from "../src/ui/appLogic.js";

function createStartingBoard() {
  return [
    ["r", "n", "b", "q", "k", "b", "n", "r"],
    ["p", "p", "p", "p", "p", "p", "p", "p"],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ["P", "P", "P", "P", "P", "P", "P", "P"],
    ["R", "N", "B", "Q", "K", "B", "N", "R"],
  ];
}

describe("validateImageFile", () => {
  it("accepts files with an image MIME type", () => {
    const file = { name: "capture.png", type: "image/png" };
    assert.equal(validateImageFile(file), file);
  });

  it("throws an actionable error for non-image files", () => {
    assert.throws(
      () => validateImageFile({ name: "notes.txt", type: "text/plain" }),
      /imagen/i
    );
  });

  it("throws an actionable error when no file is provided", () => {
    assert.throws(() => validateImageFile(null), /imagen/i);
  });
});

describe("resolveConversionOutput", () => {
  it("returns FEN output, Lichess URLs, and .fen filename when format is fen", () => {
    const result = resolveConversionOutput({
      board: createStartingBoard(),
      orientation: "white",
      turnMode: "auto",
      format: "fen",
    });

    assert.equal(
      result.fen,
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1"
    );
    assert.equal(result.output, result.fen);
    assert.equal(result.filename, "posicion.fen");
    assert.equal(
      result.analysisUrl,
      "https://lichess.org/analysis/rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR_w_-_-_0_1"
    );
  });

  it("returns PGN output and .pgn filename when format is pgn", () => {
    const result = resolveConversionOutput({
      board: createStartingBoard(),
      orientation: "white",
      turnMode: "b",
      format: "pgn",
    });

    assert.equal(
      result.output,
      '[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b - - 0 1"]'
    );
    assert.equal(result.filename, "posicion.pgn");
  });
  it("detects orientation automatically and includes visible orientation label", () => {
    const rotated = [...createStartingBoard()].reverse().map((rank) => [...rank].reverse());
    const result = resolveConversionOutput({
      board: rotated,
      orientation: "auto",
      turnMode: "auto",
      format: "fen",
    });

    assert.equal(result.resolvedOrientation, "black");
    assert.equal(result.orientationLabel, "Orientación detectada: negras abajo");
    assert.equal(
      result.fen,
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1"
    );
  });

  it("keeps manual orientation untouched when user picks it explicitly", () => {
    const rotated = [...createStartingBoard()].reverse().map((rank) => [...rank].reverse());
    const result = resolveConversionOutput({
      board: rotated,
      orientation: "white",
      turnMode: "auto",
      format: "fen",
    });

    assert.equal(result.resolvedOrientation, "white");
    assert.equal(result.orientationLabel, "Orientación manual: blancas abajo");
    assert.equal(
      result.fen,
      "RNBKQBNR/PPPPPPPP/8/8/8/8/pppppppp/rnbkqbnr w - - 0 1"
    );
  });
});

describe("pieceToUnicode", () => {
  it("maps standard FEN pieces and doubtful marker to display symbols", () => {
    assert.equal(pieceToUnicode("K"), "♔");
    assert.equal(pieceToUnicode("q"), "♛");
    assert.equal(pieceToUnicode("?"), "?");
    assert.equal(pieceToUnicode(null), "");
  });
});

describe("formatLowConfidenceMessage", () => {
  it("returns empty string when there are no doubtful squares", () => {
    assert.equal(formatLowConfidenceMessage([], "white"), "");
  });

  it("lists doubtful squares by algebraic name according to orientation", () => {
    const messageWhite = formatLowConfidenceMessage(
      [
        { row: 4, col: 4, bestCandidate: "P", score: 1200 },
        { row: 1, col: 6, bestCandidate: "p", score: 1500 },
      ],
      "white"
    );
    assert.equal(messageWhite, "Revisa: e4, g7");

    const messageBlack = formatLowConfidenceMessage(
      [{ row: 2, col: 5, bestCandidate: "r", score: 1200 }],
      "black"
    );
    assert.equal(messageBlack, "Revisa: c3");
  });
});

describe("applyManualPieceEdit", () => {
  it("updates the square immutably, removes it from lowConfidence, and updates FEN", () => {
    const board = createStartingBoard();
    board[4][4] = "?";
    const lowConfidence = [
      { row: 4, col: 4, bestCandidate: "P", score: 4500 },
      { row: 1, col: 6, bestCandidate: "p", score: 1500 },
    ];

    const updated = applyManualPieceEdit({
      board,
      lowConfidence,
      row: 4,
      col: 4,
      piece: "P",
    });

    assert.equal(board[4][4], "?");
    assert.equal(updated.board[4][4], "P");
    assert.equal(updated.lowConfidence.length, 1);
    assert.equal(updated.lowConfidence[0].row, 1);
    assert.equal(updated.lowConfidence[0].col, 6);

    const output = resolveConversionOutput({
      board: updated.board,
      orientation: "white",
      turnMode: "auto",
      format: "fen",
    });
    assert.equal(output.fen, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPPPPPP/RNBQKBNR w - - 0 1");
  });

  it("allows clearing a square to empty (null)", () => {
    const board = createStartingBoard();
    const updated = applyManualPieceEdit({
      board,
      lowConfidence: [{ row: 6, col: 4, bestCandidate: "P", score: 1000 }],
      row: 6,
      col: 4,
      piece: null,
    });

    assert.equal(updated.board[6][4], null);
    assert.deepEqual(updated.lowConfidence, []);
  });
});

describe("readImageFromClipboard", () => {
  it("extracts the first image blob from clipboard items", async () => {
    const fakeBlob = { type: "image/png", size: 128 };
    const clipboard = {
      read: async () => [
        { types: ["text/plain"], getType: async () => ({ type: "text/plain" }) },
        { types: ["image/png"], getType: async () => fakeBlob },
      ],
    };

    const blob = await readImageFromClipboard(clipboard);
    assert.equal(blob, fakeBlob);
  });

  it("throws an actionable error when clipboard has no image", async () => {
    const clipboard = {
      read: async () => [{ types: ["text/plain"], getType: async () => ({ type: "text/plain" }) }],
    };

    await assert.rejects(() => readImageFromClipboard(clipboard), /portapapeles/i);
  });

  it("throws an actionable error when clipboard.read is not supported", async () => {
    await assert.rejects(() => readImageFromClipboard(null), /HTTPS|Elegir imagen/i);
  });

  it("throws an actionable permission error when access is denied", async () => {
    const deniedError = Object.assign(new Error("Denied"), { name: "NotAllowedError" });
    const clipboard = {
      read: async () => {
        throw deniedError;
      },
    };

    await assert.rejects(() => readImageFromClipboard(clipboard), /permiso/i);
  });
});
