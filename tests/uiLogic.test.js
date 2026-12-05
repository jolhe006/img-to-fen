import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  validateImageFile,
  resolveConversionOutput,
  pieceToUnicode,
  formatLowConfidenceMessage,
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
    assert.equal(formatLowConfidenceMessage([]), "");
  });

  it("describes doubtful squares in a clear actionable message", () => {
    const message = formatLowConfidenceMessage([{ row: 5, col: 2, bestCandidate: "r", score: 1200 }]);
    assert.match(message, /1 casilla dudosa/i);
  });
});
