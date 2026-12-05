import {
  buildFen,
  buildPgn,
  lichessAnalysisUrl,
  lichessEditorUrl,
} from "../chess/chessCore.js";

const IMAGE_MIME_PREFIX = "image/";
const FORMAT_PGN = "pgn";
const AUTO_VALUE = "auto";
const DEFAULT_ORIENTATION = "white";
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

export function resolveConversionOutput({ board, orientation, turnMode, format }) {
  const resolvedOrientation = orientation === AUTO_VALUE ? DEFAULT_ORIENTATION : orientation;
  const explicitTurn = turnMode === AUTO_VALUE ? undefined : turnMode;
  const fen = buildFen(board, resolvedOrientation, explicitTurn);
  const isPgn = format === FORMAT_PGN;

  return {
    fen,
    output: isPgn ? buildPgn(fen) : fen,
    filename: `${DOWNLOAD_BASENAME}.${isPgn ? "pgn" : "fen"}`,
    analysisUrl: lichessAnalysisUrl(fen),
    editorUrl: lichessEditorUrl(fen),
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
