import {
  buildFen,
  buildPgn,
  detectOrientation,
  lichessAnalysisUrl,
  lichessEditorUrl,
  screenCoordsToAlgebraic,
} from "../chess/chessCore.js";

const IMAGE_MIME_PREFIX = "image/";
const FORMAT_PGN = "pgn";
const AUTO_VALUE = "auto";
const ORIENTATION_WHITE = "white";
const ORIENTATION_BLACK = "black";
const DOWNLOAD_BASENAME = "posicion";

export const PALETTE_PIECES = Object.freeze([
  "K", "Q", "R", "B", "N", "P",
  "k", "q", "r", "b", "n", "p",
]);

const PIECE_UNICODE_MAP = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
  "?": "?",
};

export function validateImageFile(file) {
  if (!file || typeof file.type !== "string" || !file.type.startsWith(IMAGE_MIME_PREFIX)) {
    throw new Error(
      "El archivo seleccionado no es una imagen. Elige, suelta o pega una captura en formato PNG, JPG o WebP."
    );
  }
  return file;
}

function formatOrientationLabel(resolvedOrientation, configuredOrientation) {
  const sideLabel = resolvedOrientation === ORIENTATION_BLACK ? "negras abajo" : "blancas abajo";
  const prefix =
    configuredOrientation === AUTO_VALUE ? "Orientación detectada" : "Orientación manual";
  return `${prefix}: ${sideLabel}`;
}

export function resolveConversionOutput({ board, orientation, turnMode, format }) {
  const resolvedOrientation =
    orientation === AUTO_VALUE ? detectOrientation(board) : orientation;
  const explicitTurn = turnMode === AUTO_VALUE ? undefined : turnMode;
  const fen = buildFen(board, resolvedOrientation, explicitTurn);
  const isPgn = format === FORMAT_PGN;

  return {
    fen,
    output: isPgn ? buildPgn(fen) : fen,
    filename: `${DOWNLOAD_BASENAME}.${isPgn ? "pgn" : "fen"}`,
    analysisUrl: lichessAnalysisUrl(fen),
    editorUrl: lichessEditorUrl(fen),
    resolvedOrientation,
    orientationLabel: formatOrientationLabel(resolvedOrientation, orientation),
  };
}

export function pieceToUnicode(piece) {
  if (!piece) {
    return "";
  }
  return PIECE_UNICODE_MAP[piece] ?? piece;
}

export function formatLowConfidenceMessage(lowConfidence, orientation = ORIENTATION_WHITE) {
  if (!Array.isArray(lowConfidence) || lowConfidence.length === 0) {
    return "";
  }
  const squares = [
    ...new Set(
      lowConfidence.map((entry) =>
        screenCoordsToAlgebraic(entry.row, entry.col, orientation)
      )
    ),
  ];
  return `Revisa: ${squares.join(", ")}`;
}

export function applyManualPieceEdit({ board, lowConfidence, row, col, piece }) {
  const nextBoard = board.map((rank, rankIndex) =>
    rankIndex === row
      ? rank.map((cell, colIndex) => (colIndex === col ? piece : cell))
      : [...rank]
  );

  const nextLowConfidence = (lowConfidence ?? []).filter(
    (entry) => !(entry.row === row && entry.col === col)
  );

  return { board: nextBoard, lowConfidence: nextLowConfidence };
}

export async function readImageFromClipboard(clipboard) {
  if (!clipboard || typeof clipboard.read !== "function") {
    throw new Error(
      "Tu navegador no permite leer el portapapeles aquí (requiere HTTPS). Usa «Elegir imagen» o Ctrl+V."
    );
  }

  let items;
  try {
    items = await clipboard.read();
  } catch (error) {
    if (error?.name === "NotAllowedError") {
      throw new Error(
        "Permiso de portapapeles denegado. Permite el acceso en el navegador o usa «Elegir imagen»."
      );
    }
    throw new Error("No se pudo leer el portapapeles. Intenta de nuevo o usa «Elegir imagen».");
  }

  for (const item of items) {
    const imageType = item.types?.find((type) => type.startsWith(IMAGE_MIME_PREFIX));
    if (imageType) {
      return item.getType(imageType);
    }
  }

  throw new Error(
    "No hay ninguna imagen en el portapapeles. Copia una captura primero o usa «Elegir imagen»."
  );
}
