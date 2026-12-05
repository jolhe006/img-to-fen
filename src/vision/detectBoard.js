const BOARD_SQUARES_PER_SIDE = 8;
const RGBA_CHANNELS = 4;
const COLOR_DISTANCE_THRESHOLD = 25;
const COLOR_DISTANCE_THRESHOLD_SQ = COLOR_DISTANCE_THRESHOLD * COLOR_DISTANCE_THRESHOLD;
const MIN_ROW_SQUARE_COLOR_RATIO = 0.15;
const MIN_VALID_BOARD_ROWS = 100;
const MAX_ROW_GAP_IN_SEGMENT = 5;

export const BOARD_THEMES = [
  {
    name: "azul",
    darkSquare: [20, 31, 37],
    lightSquare: [35, 52, 59],
    // Above 75 avoids counting highlighted squares (~80 brightness) as pieces.
    pieceBrightnessThreshold: 75,
  },
  {
    name: "vino",
    darkSquare: [37, 22, 25],
    lightSquare: [49, 37, 41],
    // Black pieces in the wine theme drop to ~65 brightness, so 55 separates them cleanly.
    pieceBrightnessThreshold: 55,
  },
];

function validateImageData(imageData) {
  const hasDimensions =
    imageData &&
    Number.isInteger(imageData.width) &&
    imageData.width > 0 &&
    Number.isInteger(imageData.height) &&
    imageData.height > 0;

  const expectedLength = hasDimensions
    ? imageData.width * imageData.height * RGBA_CHANNELS
    : 0;

  if (!hasDimensions || !imageData.data || imageData.data.length !== expectedLength) {
    throw new Error(
      "imageData inválido: se espera { width, height, data } en formato RGBA de 4 bytes por píxel."
    );
  }
}

function isColorClose(red, green, blue, targetRgb) {
  const dr = red - targetRgb[0];
  const dg = green - targetRgb[1];
  const db = blue - targetRgb[2];
  return dr * dr + dg * dg + db * db < COLOR_DISTANCE_THRESHOLD_SQ;
}

function findMatchingBoardRows(imageData, theme) {
  const { width, height, data } = imageData;
  const minMatchingPixels = width * MIN_ROW_SQUARE_COLOR_RATIO;
  const validRows = [];

  for (let y = 0; y < height; y += 1) {
    let darkCount = 0;
    let lightCount = 0;
    const rowOffset = y * width * RGBA_CHANNELS;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x * RGBA_CHANNELS;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      if (isColorClose(r, g, b, theme.darkSquare)) {
        darkCount += 1;
      }
      if (isColorClose(r, g, b, theme.lightSquare)) {
        lightCount += 1;
      }
    }

    if (darkCount > minMatchingPixels && lightCount > minMatchingPixels) {
      validRows.push(y);
    }
  }

  return validRows;
}

function findLongestContiguousSegment(rows) {
  let bestStart = rows[0];
  let bestEnd = rows[0];
  let currentStart = rows[0];
  let prevRow = rows[0];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row - prevRow > MAX_ROW_GAP_IN_SEGMENT) {
      if (prevRow - currentStart > bestEnd - bestStart) {
        bestStart = currentStart;
        bestEnd = prevRow;
      }
      currentStart = row;
    }
    prevRow = row;
  }

  if (prevRow - currentStart > bestEnd - bestStart) {
    bestStart = currentStart;
    bestEnd = prevRow;
  }

  return { top: bestStart, bottom: bestEnd };
}

export function detectBoard(imageData) {
  validateImageData(imageData);

  for (const theme of BOARD_THEMES) {
    const validRows = findMatchingBoardRows(imageData, theme);
    if (validRows.length < MIN_VALID_BOARD_ROWS) {
      continue;
    }

    const { top, bottom } = findLongestContiguousSegment(validRows);
    const squareSize = imageData.width / BOARD_SQUARES_PER_SIDE;
    const verticalSquareSize = (bottom - top + 1) / BOARD_SQUARES_PER_SIDE;

    return {
      left: 0,
      top,
      bottom,
      squareSize,
      verticalSquareSize,
      theme: theme.name,
      pieceBrightnessThreshold: theme.pieceBrightnessThreshold,
    };
  }

  const supportedNames = BOARD_THEMES.map((theme) => theme.name).join(", ");
  throw new Error(
    `No se detectó el tablero en la imagen con los temas conocidos (${supportedNames}). Verifica que la captura corresponda a la app soportada.`
  );
}
