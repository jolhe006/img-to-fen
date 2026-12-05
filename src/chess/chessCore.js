const BOARD_SIZE = 8;
const ALGEBRAIC_FILES = "abcdefgh";
const ORIENTATION_WHITE = "white";
const ORIENTATION_BLACK = "black";
const VALID_ORIENTATIONS = new Set([ORIENTATION_WHITE, ORIENTATION_BLACK]);

const TURN_WHITE = "w";
const TURN_BLACK = "b";
const VALID_TURNS = new Set([TURN_WHITE, TURN_BLACK]);

const DEFAULT_FEN_SUFFIX = "- - 0 1";
const PGN_SETUP_HEADER = '[SetUp "1"]';
const LICHESS_ANALYSIS_BASE_URL = "https://lichess.org/analysis/";
const LICHESS_EDITOR_BASE_URL = "https://lichess.org/editor/";
const FEN_SPACE_REPLACEMENT = "_";

const BLACK_KING_HOME_ROW = 0;
const WHITE_KING_HOME_ROW = 7;
const BLACK_PAWN_SIDE_MIN_ROW = 1;
const BLACK_PAWN_SIDE_MAX_ROW = 3;
const WHITE_PAWN_SIDE_MIN_ROW = 4;
const WHITE_PAWN_SIDE_MAX_ROW = 6;
const KING_HOME_RANK_SCORE = 4;
const PAWN_HOME_SIDE_SCORE = 2;

const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const KING_OFFSETS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

const ORTHOGONAL_DIRECTIONS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

const DIAGONAL_DIRECTIONS = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

const ATTACKERS_BY_DEFENDER = {
  [TURN_WHITE]: {
    king: "K",
    pawn: new Set(["p"]),
    // Black pawns advance downward (increasing row), so they attack from one row above.
    pawnAttackRowOffset: -1,
    knight: new Set(["n"]),
    enemyKing: new Set(["k"]),
    orthogonal: new Set(["r", "q"]),
    diagonal: new Set(["b", "q"]),
  },
  [TURN_BLACK]: {
    king: "k",
    pawn: new Set(["P"]),
    // White pawns advance upward (decreasing row), so they attack from one row below.
    pawnAttackRowOffset: 1,
    knight: new Set(["N"]),
    enemyKing: new Set(["K"]),
    orthogonal: new Set(["R", "Q"]),
    diagonal: new Set(["B", "Q"]),
  },
};

function validateBoard(board) {
  const isValidMatrix =
    Array.isArray(board) &&
    board.length === BOARD_SIZE &&
    board.every((row) => Array.isArray(row) && row.length === BOARD_SIZE);

  if (!isValidMatrix) {
    throw new Error(
      `El tablero debe ser una matriz de ${BOARD_SIZE}x${BOARD_SIZE} casillas.`
    );
  }
}

function validateOrientation(orientation) {
  if (!VALID_ORIENTATIONS.has(orientation)) {
    throw new Error(
      `Orientación inválida "${orientation}". Usa "${ORIENTATION_WHITE}" o "${ORIENTATION_BLACK}".`
    );
  }
}

function validateFenString(fen) {
  if (typeof fen !== "string" || fen.trim().length === 0) {
    throw new Error("El FEN debe ser una cadena de texto no vacía.");
  }
  return fen.trim();
}

function orientBoardToCanonical(board, orientation) {
  if (orientation === ORIENTATION_WHITE) {
    return board;
  }
  // Black at the bottom is a 180-degree rotation of canonical rank-8-to-1, a-to-h order.
  return [...board].reverse().map((rank) => [...rank].reverse());
}

function serializeRank(rank) {
  let result = "";
  let emptyCount = 0;

  for (const square of rank) {
    if (!square) {
      emptyCount += 1;
      continue;
    }
    if (emptyCount > 0) {
      result += String(emptyCount);
      emptyCount = 0;
    }
    result += square;
  }

  if (emptyCount > 0) {
    result += String(emptyCount);
  }
  return result;
}

export function boardToFenPlacement(board, orientation = ORIENTATION_WHITE) {
  validateBoard(board);
  validateOrientation(orientation);

  const canonicalBoard = orientBoardToCanonical(board, orientation);
  return canonicalBoard.map(serializeRank).join("/");
}

function scoreCanonicalOrientation(canonicalBoard) {
  let score = 0;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = canonicalBoard[row][col];
      if (piece === "K" && row === WHITE_KING_HOME_ROW) {
        score += KING_HOME_RANK_SCORE;
      } else if (piece === "k" && row === BLACK_KING_HOME_ROW) {
        score += KING_HOME_RANK_SCORE;
      } else if (piece === "P" && row >= WHITE_PAWN_SIDE_MIN_ROW && row <= WHITE_PAWN_SIDE_MAX_ROW) {
        score += PAWN_HOME_SIDE_SCORE;
      } else if (piece === "p" && row >= BLACK_PAWN_SIDE_MIN_ROW && row <= BLACK_PAWN_SIDE_MAX_ROW) {
        score += PAWN_HOME_SIDE_SCORE;
      }
    }
  }
  return score;
}

export function detectOrientation(board) {
  validateBoard(board);
  const whiteBottomScore = scoreCanonicalOrientation(
    orientBoardToCanonical(board, ORIENTATION_WHITE)
  );
  const blackBottomScore = scoreCanonicalOrientation(
    orientBoardToCanonical(board, ORIENTATION_BLACK)
  );
  return blackBottomScore > whiteBottomScore ? ORIENTATION_BLACK : ORIENTATION_WHITE;
}

export function screenCoordsToAlgebraic(row, col, orientation = ORIENTATION_WHITE) {
  validateOrientation(orientation);
  if (!isInsideBoard(row, col)) {
    throw new Error(`Coordenadas fuera de tablero: (${row}, ${col}).`);
  }

  const fileIndex = orientation === ORIENTATION_BLACK ? BOARD_SIZE - 1 - col : col;
  const rankNumber = orientation === ORIENTATION_BLACK ? row + 1 : BOARD_SIZE - row;
  return `${ALGEBRAIC_FILES[fileIndex]}${rankNumber}`;
}

function parseFenPlacement(fen) {
  const placement = validateFenString(fen).split(/\s+/)[0];
  const ranks = placement.split("/");

  if (ranks.length !== BOARD_SIZE) {
    throw new Error(
      `El FEN debe contener exactamente ${BOARD_SIZE} filas separadas por "/".`
    );
  }

  return ranks.map((rankText) => {
    const row = [];
    for (const symbol of rankText) {
      const emptySquares = Number(symbol);
      if (Number.isInteger(emptySquares) && emptySquares >= 1 && emptySquares <= BOARD_SIZE) {
        row.push(...Array(emptySquares).fill(null));
      } else {
        row.push(symbol);
      }
    }
    return row;
  });
}

function toCanonicalBoard(position) {
  if (typeof position === "string") {
    const parsedBoard = parseFenPlacement(position);
    validateBoard(parsedBoard);
    return parsedBoard;
  }
  validateBoard(position);
  return position;
}

function isInsideBoard(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function findKingSquare(board, kingSymbol) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (board[row][col] === kingSymbol) {
        return { row, col };
      }
    }
  }
  return null;
}

function isAttackedByOffsets(board, origin, offsets, targetPieces) {
  return offsets.some(([rowDelta, colDelta]) => {
    const targetRow = origin.row + rowDelta;
    const targetCol = origin.col + colDelta;
    return isInsideBoard(targetRow, targetCol) && targetPieces.has(board[targetRow][targetCol]);
  });
}

function isAttackedAlongDirections(board, origin, directions, sliderPieces) {
  return directions.some(([rowStep, colStep]) => {
    let row = origin.row + rowStep;
    let col = origin.col + colStep;

    while (isInsideBoard(row, col)) {
      const piece = board[row][col];
      if (piece) {
        return sliderPieces.has(piece);
      }
      row += rowStep;
      col += colStep;
    }
    return false;
  });
}

function isKingInCheck(board, defenderTurn) {
  const profile = ATTACKERS_BY_DEFENDER[defenderTurn];
  const kingSquare = findKingSquare(board, profile.king);
  if (!kingSquare) {
    return false;
  }

  const pawnOffsets = [
    [profile.pawnAttackRowOffset, -1],
    [profile.pawnAttackRowOffset, 1],
  ];

  return (
    isAttackedByOffsets(board, kingSquare, pawnOffsets, profile.pawn) ||
    isAttackedByOffsets(board, kingSquare, KNIGHT_OFFSETS, profile.knight) ||
    isAttackedByOffsets(board, kingSquare, KING_OFFSETS, profile.enemyKing) ||
    isAttackedAlongDirections(board, kingSquare, ORTHOGONAL_DIRECTIONS, profile.orthogonal) ||
    isAttackedAlongDirections(board, kingSquare, DIAGONAL_DIRECTIONS, profile.diagonal)
  );
}

export function detectTurn(position) {
  const board = toCanonicalBoard(position);

  if (isKingInCheck(board, TURN_WHITE)) {
    return TURN_WHITE;
  }
  if (isKingInCheck(board, TURN_BLACK)) {
    return TURN_BLACK;
  }
  return TURN_WHITE;
}

export function buildFen(board, orientation = ORIENTATION_WHITE, turn) {
  const placement = boardToFenPlacement(board, orientation);
  const resolvedTurn = turn ?? detectTurn(orientBoardToCanonical(board, orientation));

  if (!VALID_TURNS.has(resolvedTurn)) {
    throw new Error(
      `Turno inválido "${resolvedTurn}". Usa "${TURN_WHITE}" o "${TURN_BLACK}".`
    );
  }

  return `${placement} ${resolvedTurn} ${DEFAULT_FEN_SUFFIX}`;
}

export function buildPgn(fen) {
  const cleanFen = validateFenString(fen);
  return `${PGN_SETUP_HEADER}\n[FEN "${cleanFen}"]`;
}

function formatFenForLichess(fen) {
  return validateFenString(fen).replaceAll(" ", FEN_SPACE_REPLACEMENT);
}

export function lichessAnalysisUrl(fen) {
  return `${LICHESS_ANALYSIS_BASE_URL}${formatFenForLichess(fen)}`;
}

export function lichessEditorUrl(fen) {
  return `${LICHESS_EDITOR_BASE_URL}${formatFenForLichess(fen)}`;
}
