import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  boardToFenPlacement,
  detectOrientation,
  detectTurn,
  buildFen,
  buildPgn,
  lichessAnalysisUrl,
  lichessEditorUrl,
  screenCoordsToAlgebraic,
} from "../src/chess/chessCore.js";

function createEmptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(null));
}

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

function createAfterE4Board() {
  const board = createStartingBoard();
  board[6][4] = null;
  board[4][4] = "P";
  return board;
}

function rotateBoard180(board) {
  return [...board].reverse().map((rank) => [...rank].reverse());
}

describe("boardToFenPlacement", () => {
  it("serializes the starting position with white at the bottom", () => {
    const placement = boardToFenPlacement(createStartingBoard(), "white");
    assert.equal(placement, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
  });

  it("serializes the starting position after 1. e4", () => {
    const placement = boardToFenPlacement(createAfterE4Board(), "white");
    assert.equal(placement, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR");
  });

  it("serializes an empty board", () => {
    const placement = boardToFenPlacement(createEmptyBoard(), "white");
    assert.equal(placement, "8/8/8/8/8/8/8/8");
  });

  it("rotates screen coordinates 180 degrees when black is at the bottom", () => {
    const screenBoard = rotateBoard180(createAfterE4Board());
    const placement = boardToFenPlacement(screenBoard, "black");
    assert.equal(placement, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR");
  });
});

describe("detectOrientation", () => {
  it("detects white at the bottom for the starting position", () => {
    assert.equal(detectOrientation(createStartingBoard()), "white");
  });

  it("detects black at the bottom when the same position is rotated 180 degrees", () => {
    const rotated = rotateBoard180(createAfterE4Board());
    const detected = detectOrientation(rotated);

    assert.equal(detected, "black");
    assert.equal(
      buildFen(rotated, detected, "b"),
      buildFen(createAfterE4Board(), "white", "b")
    );
  });

  it("defaults to white on an empty board", () => {
    assert.equal(detectOrientation(createEmptyBoard()), "white");
  });
});

describe("detectTurn", () => {
  it("returns white when neither king is in check", () => {
    assert.equal(detectTurn(createStartingBoard()), "w");
    assert.equal(detectTurn(createEmptyBoard()), "w");
  });

  it("returns white when the white king is in check", () => {
    const board = createEmptyBoard();
    board[0][4] = "k";
    board[4][4] = "r";
    board[7][4] = "K";

    assert.equal(detectTurn(board), "w");
  });

  it("returns black when the black king is in check", () => {
    const board = createEmptyBoard();
    board[0][4] = "k";
    board[3][7] = "B";
    board[7][4] = "K";

    assert.equal(detectTurn(board), "b");
  });

  it("detects check from knights and pawns and respects blocking pieces", () => {
    const blockedBoard = createEmptyBoard();
    blockedBoard[0][4] = "k";
    blockedBoard[2][4] = "p";
    blockedBoard[7][4] = "R";
    blockedBoard[7][0] = "K";
    assert.equal(detectTurn(blockedBoard), "w");

    const knightCheckBoard = createEmptyBoard();
    knightCheckBoard[0][4] = "k";
    knightCheckBoard[2][5] = "N";
    knightCheckBoard[7][4] = "K";
    assert.equal(detectTurn(knightCheckBoard), "b");

    const pawnCheckBoard = createEmptyBoard();
    pawnCheckBoard[3][4] = "k";
    pawnCheckBoard[4][3] = "P";
    pawnCheckBoard[7][4] = "K";
    assert.equal(detectTurn(pawnCheckBoard), "b");
  });

  it("accepts a FEN placement string as position", () => {
    assert.equal(detectTurn("4k3/8/8/8/8/8/4R3/4K3"), "b");
  });
});

describe("buildFen", () => {
  it("builds a complete FEN with default castling, en passant and counters", () => {
    const fen = buildFen(createAfterE4Board(), "white", "b");
    assert.equal(
      fen,
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b - - 0 1"
    );
  });

  it("builds a complete FEN for an empty board with black orientation", () => {
    const fen = buildFen(createEmptyBoard(), "black", "w");
    assert.equal(fen, "8/8/8/8/8/8/8/8 w - - 0 1");
  });
});

describe("buildPgn", () => {
  it("builds a PGN header with SetUp and FEN and no moves", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b - - 0 1";
    const expected = [
      '[SetUp "1"]',
      `[FEN "${fen}"]`,
    ].join("\n");

    assert.equal(buildPgn(fen), expected);
  });
});

describe("screenCoordsToAlgebraic", () => {
  it("maps screen coordinates with white at the bottom", () => {
    assert.equal(screenCoordsToAlgebraic(0, 0, "white"), "a8");
    assert.equal(screenCoordsToAlgebraic(4, 4, "white"), "e4");
    assert.equal(screenCoordsToAlgebraic(7, 7, "white"), "h1");
  });

  it("maps screen coordinates with black at the bottom", () => {
    assert.equal(screenCoordsToAlgebraic(0, 0, "black"), "h1");
    assert.equal(screenCoordsToAlgebraic(2, 5, "black"), "c3");
    assert.equal(screenCoordsToAlgebraic(7, 7, "black"), "a8");
  });
});

describe("Lichess URLs", () => {
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b - - 0 1";
  const encodedFen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR_b_-_-_0_1";

  it("builds the Lichess analysis URL replacing spaces with underscores", () => {
    assert.equal(
      lichessAnalysisUrl(fen),
      `https://lichess.org/analysis/${encodedFen}`
    );
  });

  it("builds the Lichess editor URL replacing spaces with underscores", () => {
    assert.equal(
      lichessEditorUrl(fen),
      `https://lichess.org/editor/${encodedFen}`
    );
  });
});
