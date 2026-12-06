const BOARD_SQUARES_PER_SIDE = 8;
const RGBA_CHANNELS = 4;
const COLOR_DISTANCE_THRESHOLD = 25;
const COLOR_DISTANCE_THRESHOLD_SQ = COLOR_DISTANCE_THRESHOLD * COLOR_DISTANCE_THRESHOLD;
const MIN_ROW_SQUARE_COLOR_RATIO = 0.15;
const MIN_VALID_BOARD_ROWS = 100;
const MAX_ROW_GAP_IN_SEGMENT = 5;
const MAX_FULL_WIDTH_EDGE_MARGIN = 4;

export const BOARD_THEMES = [
  {
    name: "azul",
    darkSquare: [20, 31, 37],
    lightSquare: [35, 52, 59],
    // Above 75 avoids counting highlighted squares (~80 brightness) as pieces.
    pieceBrightnessThreshold: 75,
    pieceMaskMode: "brightness",
    templateSet: "duolingo",
  },
  {
    name: "vino",
    darkSquare: [37, 22, 25],
    lightSquare: [49, 37, 41],
    // Black pieces in the wine theme drop to ~65 brightness, so 55 separates them cleanly.
    pieceBrightnessThreshold: 55,
    pieceMaskMode: "brightness",
    templateSet: "duolingo",
  },
  {
    name: "madera",
    darkSquare: [181, 136, 99],
    lightSquare: [240, 217, 181],
    // Light board: pieces are separated by RGB distance from each square's corner background.
    pieceBrightnessThreshold: 45,
    pieceMaskMode: "color-distance",
    templateSet: "classic",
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

function findMatchingBoardColumns(imageData, theme, top, bottom) {
  const { width, data } = imageData;
  const bandHeight = bottom - top + 1;
  const minMatchingPixels = bandHeight * MIN_ROW_SQUARE_COLOR_RATIO;
  const validCols = [];

  for (let x = 0; x < width; x += 1) {
    let darkCount = 0;
    let lightCount = 0;

    for (let y = top; y <= bottom; y += 1) {
      const idx = (y * width + x) * RGBA_CHANNELS;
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

    // A heavily occupied file can temporarily hide one square color, while sidebars/eval bars match neither.
    if (darkCount + lightCount > minMatchingPixels) {
      validCols.push(x);
    }
  }

  return validCols;
}

function findLongestContiguousSegment(indices) {
  let bestStart = indices[0];
  let bestEnd = indices[0];
  let currentStart = indices[0];
  let prev = indices[0];

  for (let i = 1; i < indices.length; i += 1) {
    const value = indices[i];
    if (value - prev > MAX_ROW_GAP_IN_SEGMENT) {
      if (prev - currentStart > bestEnd - bestStart) {
        bestStart = currentStart;
        bestEnd = prev;
      }
      currentStart = value;
    }
    prev = value;
  }

  if (prev - currentStart > bestEnd - bestStart) {
    bestStart = currentStart;
    bestEnd = prev;
  }

  return { start: bestStart, end: bestEnd };
}

function resolveHorizontalBounds(imageData, theme, top, bottom) {
  const validCols = findMatchingBoardColumns(imageData, theme, top, bottom);
  if (validCols.length < MIN_VALID_BOARD_ROWS) {
    return { left: 0, right: imageData.width - 1 };
  }
  const { start, end } = findLongestContiguousSegment(validCols);
  const touchesFullWidth =
    start <= MAX_FULL_WIDTH_EDGE_MARGIN &&
    imageData.width - 1 - end <= MAX_FULL_WIDTH_EDGE_MARGIN;

  return touchesFullWidth
    ? { left: 0, right: imageData.width - 1 }
    : { left: start, right: end };
}

function extendTopAcrossCrowdedRank(validRows, segmentTop, squareSize) {
  let top = segmentTop;
  // A crowded first rank (7+ pieces or highlights) can create a gap up to one square tall.
  for (let i = validRows.length - 1; i >= 0; i -= 1) {
    const row = validRows[i];
    if (row < top && top - row <= squareSize) {
      top = row;
    }
  }
  return top;
}

export function detectBoard(imageData) {
  validateImageData(imageData);

  for (const theme of BOARD_THEMES) {
    const validRows = findMatchingBoardRows(imageData, theme);
    if (validRows.length < MIN_VALID_BOARD_ROWS) {
      continue;
    }

    const { start: rawTop, end: bottom } = findLongestContiguousSegment(validRows);
    const { left, right } = resolveHorizontalBounds(imageData, theme, rawTop, bottom);
    const squareSize = (right - left + 1) / BOARD_SQUARES_PER_SIDE;
    const top = extendTopAcrossCrowdedRank(validRows, rawTop, squareSize);
    const verticalSquareSize = (bottom - top + 1) / BOARD_SQUARES_PER_SIDE;

    return {
      left,
      right,
      top,
      bottom,
      squareSize,
      verticalSquareSize,
      theme: theme.name,
      pieceBrightnessThreshold: theme.pieceBrightnessThreshold,
      pieceMaskMode: theme.pieceMaskMode,
      templateSet: theme.templateSet,
    };
  }

  const supportedNames = BOARD_THEMES.map((theme) => theme.name).join(", ");
  throw new Error(
    `No se detectó el tablero en la imagen con los temas conocidos (${supportedNames}). Verifica que la captura corresponda a la app soportada.`
  );
}
