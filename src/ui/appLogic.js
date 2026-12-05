import {
  buildFen,
  buildPgn,
  detectOrientation,
  lichessAnalysisUrl,
  lichessEditorUrl,
} from "../chess/chessCore.js";

const IMAGE_MIME_PREFIX = "image/";
const FORMAT_PGN = "pgn";
const AUTO_VALUE = "auto";
const ORIENTATION_BLACK = "black";
const DOWNLOAD_BASENAME = "posicion";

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

export function formatLowConfidenceMessage(lowConfidence) {
  if (!Array.isArray(lowConfidence) || lowConfidence.length === 0) {
    return "";
  }
  const count = lowConfidence.length;
  const label = count === 1 ? "1 casilla dudosa" : `${count} casillas dudosas`;
  return `Revisa ${label} resaltada(s) en el tablero antes de analizar la posición.`;
}
