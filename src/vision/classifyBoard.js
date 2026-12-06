const BOARD_SIZE = 8;
const RGBA_CHANNELS = 4;
const RGB_CHANNELS = 3;
const ALPHA_CHANNEL_OFFSET = 3;
const OPAQUE_ALPHA = 255;

const NORMALIZED_CELL_SIZE = 104;
const CENTRE_CROP_SIZE = 72;
const CENTRE_OFFSET = (NORMALIZED_CELL_SIZE - CENTRE_CROP_SIZE) / 2;
const HALF_CELL_SIZE = NORMALIZED_CELL_SIZE / 2;
const HALF_CENTRE_SIZE = CENTRE_CROP_SIZE / 2;

const CORNER_SAMPLE_SIZE = 10;
const CORNER_BACKGROUND_PERCENTILE = 0.25;
const CORNER_MEDIAN_PERCENTILE = 0.5;
const HIGHLIGHT_THRESHOLD_OFFSET = 15;
const MIN_PIECE_PIXEL_RATIO = 0.03;
const WHITE_PIECE_BRIGHTNESS_THRESHOLD = 150;
// On light boards, black pieces average ~12-56 brightness while white pieces (with black outlines) average ~98-190.
const WHITE_PIECE_COLOR_DISTANCE_BRIGHTNESS = 78;
const MASK_MODE_COLOR_DISTANCE = "color-distance";
const COLOR_DISTANCE_MAX_SIGNAL = 255;

const SHIFT_SEARCH_TRIGGER_MSE = 600;
const COARSE_SHIFT_LIMIT_HALF = 8;
const COARSE_SHIFT_STEP_HALF = 4;
const FINE_SHIFT_RADIUS = 4;
const FINE_SHIFT_STEP = 2;
const TOP_REFINEMENT_COUNT = 2;

const MAX_ACCEPTABLE_MSE = 4000;
const MIN_CONFIDENCE_RATIO = 1.25;
const SCORE_ROUNDING_FACTOR = 10;
const DOUBTFUL_PIECE_SYMBOL = "?";

export const TEMPLATE_PIECE_MAP = {
  white_rook: "R",
  white_king: "K",
  white_queen: "Q",
  white_pawn: "P",
  white_bishop: "B",
  white_knight: "N",
  black_rook: "r",
  black_king: "k",
  black_queen: "q",
  black_pawn: "p",
  black_bishop: "b",
  black_knight: "n",
};

function extractImageData(source) {
  if (source && typeof source.getContext === "function") {
    const context = source.getContext("2d");
    return context.getImageData(0, 0, source.width, source.height);
  }
  if (source && source.width > 0 && source.height > 0 && source.data) {
    return source;
  }
  throw new Error(
    "Se esperaba un elemento <canvas> o un objeto ImageData válido ({ width, height, data })."
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function pixelBrightness(rgba, offset) {
  return (rgba[offset] + rgba[offset + 1] + rgba[offset + 2]) / RGB_CHANNELS;
}

function colorDistance(rgba, offset, targetRgb) {
  const dr = rgba[offset] - targetRgb[0];
  const dg = rgba[offset + 1] - targetRgb[1];
  const db = rgba[offset + 2] - targetRgb[2];
  return Math.hypot(dr, dg, db);
}

function sampleBilinearChannel(data, width, x0, y0, x1, y1, fx, fy, channel) {
  const topLeft = data[(y0 * width + x0) * RGBA_CHANNELS + channel];
  const topRight = data[(y0 * width + x1) * RGBA_CHANNELS + channel];
  const bottomLeft = data[(y1 * width + x0) * RGBA_CHANNELS + channel];
  const bottomRight = data[(y1 * width + x1) * RGBA_CHANNELS + channel];

  const top = topLeft + (topRight - topLeft) * fx;
  const bottom = bottomLeft + (bottomRight - bottomLeft) * fx;
  return Math.round(top + (bottom - top) * fy);
}

function resizeCellToNormalized(imageData, x0, y0, x1, y1) {
  const srcWidth = x1 - x0;
  const srcHeight = y1 - y0;
  const output = new Uint8ClampedArray(NORMALIZED_CELL_SIZE * NORMALIZED_CELL_SIZE * RGBA_CHANNELS);

  for (let dstY = 0; dstY < NORMALIZED_CELL_SIZE; dstY += 1) {
    const sourceY = y0 + ((dstY + 0.5) * srcHeight) / NORMALIZED_CELL_SIZE - 0.5;
    const yFloor = clamp(Math.floor(sourceY), y0, y1 - 1);
    const yCeil = clamp(yFloor + 1, y0, y1 - 1);
    const yWeight = clamp(sourceY - yFloor, 0, 1);

    for (let dstX = 0; dstX < NORMALIZED_CELL_SIZE; dstX += 1) {
      const sourceX = x0 + ((dstX + 0.5) * srcWidth) / NORMALIZED_CELL_SIZE - 0.5;
      const xFloor = clamp(Math.floor(sourceX), x0, x1 - 1);
      const xCeil = clamp(xFloor + 1, x0, x1 - 1);
      const xWeight = clamp(sourceX - xFloor, 0, 1);
      const dstIdx = (dstY * NORMALIZED_CELL_SIZE + dstX) * RGBA_CHANNELS;

      for (let channel = 0; channel < RGB_CHANNELS; channel += 1) {
        output[dstIdx + channel] = sampleBilinearChannel(
          imageData.data, imageData.width, xFloor, yFloor, xCeil, yCeil, xWeight, yWeight, channel
        );
      }
      output[dstIdx + ALPHA_CHANNEL_OFFSET] = OPAQUE_ALPHA;
    }
  }
  return output;
}

function computePercentile(sortedValues, percentile) {
  const index = (sortedValues.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) {
    return sortedValues[lower];
  }
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (index - lower);
}

function getCornerOrigins() {
  const far = NORMALIZED_CELL_SIZE - CORNER_SAMPLE_SIZE;
  return [[0, 0], [far, 0], [0, far], [far, far]];
}

function measureCornerBackgroundBrightness(cellRgba) {
  const brightnessSamples = [];
  for (const [startX, startY] of getCornerOrigins()) {
    for (let y = startY; y < startY + CORNER_SAMPLE_SIZE; y += 1) {
      for (let x = startX; x < startX + CORNER_SAMPLE_SIZE; x += 1) {
        brightnessSamples.push(pixelBrightness(cellRgba, (y * NORMALIZED_CELL_SIZE + x) * RGBA_CHANNELS));
      }
    }
  }
  brightnessSamples.sort((a, b) => a - b);
  return computePercentile(brightnessSamples, CORNER_BACKGROUND_PERCENTILE);
}

function measureCornerBackgroundRgb(cellRgba) {
  const reds = [];
  const greens = [];
  const blues = [];
  for (const [startX, startY] of getCornerOrigins()) {
    for (let y = startY; y < startY + CORNER_SAMPLE_SIZE; y += 1) {
      for (let x = startX; x < startX + CORNER_SAMPLE_SIZE; x += 1) {
        const offset = (y * NORMALIZED_CELL_SIZE + x) * RGBA_CHANNELS;
        reds.push(cellRgba[offset]);
        greens.push(cellRgba[offset + 1]);
        blues.push(cellRgba[offset + 2]);
      }
    }
  }
  reds.sort((a, b) => a - b);
  greens.sort((a, b) => a - b);
  blues.sort((a, b) => a - b);
  return [
    computePercentile(reds, CORNER_MEDIAN_PERCENTILE),
    computePercentile(greens, CORNER_MEDIAN_PERCENTILE),
    computePercentile(blues, CORNER_MEDIAN_PERCENTILE),
  ];
}

function measureCentreStats(cellRgba, isPiecePixel) {
  let piecePixelCount = 0;
  let brightnessSum = 0;
  const totalPixels = CENTRE_CROP_SIZE * CENTRE_CROP_SIZE;

  for (let y = CENTRE_OFFSET; y < CENTRE_OFFSET + CENTRE_CROP_SIZE; y += 1) {
    for (let x = CENTRE_OFFSET; x < CENTRE_OFFSET + CENTRE_CROP_SIZE; x += 1) {
      const offset = (y * NORMALIZED_CELL_SIZE + x) * RGBA_CHANNELS;
      if (isPiecePixel(offset)) {
        piecePixelCount += 1;
        brightnessSum += pixelBrightness(cellRgba, offset);
      }
    }
  }

  return {
    pixelRatio: piecePixelCount / totalPixels,
    meanBrightness: piecePixelCount > 0 ? brightnessSum / piecePixelCount : 0,
  };
}

function buildMaskedGrayscale(rgba, size, threshold) {
  const gray = new Float32Array(size * size);
  for (let i = 0; i < gray.length; i += 1) {
    const brightness = pixelBrightness(rgba, i * RGBA_CHANNELS);
    gray[i] = brightness > threshold ? brightness : 0;
  }
  return gray;
}

function buildColorDistanceGrayscale(rgba, size, bgRgb, threshold, isWhite) {
  const gray = new Float32Array(size * size);
  for (let i = 0; i < gray.length; i += 1) {
    const offset = i * RGBA_CHANNELS;
    if (colorDistance(rgba, offset, bgRgb) > threshold) {
      const brightness = pixelBrightness(rgba, offset);
      // Invert dark pieces so both white and black silhouettes produce high positive signal vs 0 background.
      gray[i] = isWhite ? brightness : COLOR_DISTANCE_MAX_SIGNAL - brightness;
    }
  }
  return gray;
}

function cropGrayscale(gray, fullSize, startX, startY, cropSize) {
  const cropped = new Float32Array(cropSize * cropSize);
  for (let y = 0; y < cropSize; y += 1) {
    const srcRowStart = (startY + y) * fullSize + startX;
    cropped.set(gray.subarray(srcRowStart, srcRowStart + cropSize), y * cropSize);
  }
  return cropped;
}

function downsampleHalf(gray, size) {
  const halfSize = size / 2;
  const half = new Float32Array(halfSize * halfSize);
  for (let y = 0; y < halfSize; y += 1) {
    for (let x = 0; x < halfSize; x += 1) {
      half[y * halfSize + x] = gray[(y * 2) * size + x * 2];
    }
  }
  return half;
}

function prepareTemplates(templateImages, detection) {
  const { pieceBrightnessThreshold, pieceMaskMode } = detection;
  const isColorDistance = pieceMaskMode === MASK_MODE_COLOR_DISTANCE;
  const prepared = [];

  for (const [key, source] of Object.entries(templateImages ?? {})) {
    if (!source) {
      continue;
    }
    const letter = TEMPLATE_PIECE_MAP[key] ?? key;
    const isWhite = letter === letter.toUpperCase();
    const imageData = extractImageData(source);
    const cellRgba =
      imageData.width === NORMALIZED_CELL_SIZE && imageData.height === NORMALIZED_CELL_SIZE
        ? imageData.data
        : resizeCellToNormalized(imageData, 0, 0, imageData.width, imageData.height);

    const grayFullCell = isColorDistance
      ? buildColorDistanceGrayscale(
          cellRgba,
          NORMALIZED_CELL_SIZE,
          measureCornerBackgroundRgb(cellRgba),
          pieceBrightnessThreshold,
          isWhite
        )
      : buildMaskedGrayscale(cellRgba, NORMALIZED_CELL_SIZE, pieceBrightnessThreshold);

    const full = cropGrayscale(
      grayFullCell, NORMALIZED_CELL_SIZE, CENTRE_OFFSET, CENTRE_OFFSET, CENTRE_CROP_SIZE
    );
    prepared.push({ letter, isWhite, full, half: downsampleHalf(full, CENTRE_CROP_SIZE) });
  }
  return prepared;
}

function computeShiftedMse(grayCell, cellSize, templateGray, cropSize, dx, dy) {
  const offset = (cellSize - cropSize) / 2;
  const startX = offset + dx;
  const startY = offset + dy;
  if (startX < 0 || startY < 0 || startX + cropSize > cellSize || startY + cropSize > cellSize) {
    return Number.POSITIVE_INFINITY;
  }

  let squaredErrorSum = 0;
  for (let y = 0; y < cropSize; y += 1) {
    const cellRowOffset = (startY + y) * cellSize + startX;
    const templateRowOffset = y * cropSize;
    for (let x = 0; x < cropSize; x += 1) {
      const diff = grayCell[cellRowOffset + x] - templateGray[templateRowOffset + x];
      squaredErrorSum += diff * diff;
    }
  }
  return squaredErrorSum / (cropSize * cropSize);
}

function searchCoarseHalfRes(grayHalf, template) {
  let bestMse = Number.POSITIVE_INFINITY;
  let bestDx = 0;
  let bestDy = 0;

  for (let dy = -COARSE_SHIFT_LIMIT_HALF; dy <= COARSE_SHIFT_LIMIT_HALF; dy += COARSE_SHIFT_STEP_HALF) {
    for (let dx = -COARSE_SHIFT_LIMIT_HALF; dx <= COARSE_SHIFT_LIMIT_HALF; dx += COARSE_SHIFT_STEP_HALF) {
      const mse = computeShiftedMse(
        grayHalf, HALF_CELL_SIZE, template.half, HALF_CENTRE_SIZE, dx, dy
      );
      if (mse < bestMse) {
        bestMse = mse;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }
  return { mse: bestMse, template, dxFull: bestDx * 2, dyFull: bestDy * 2 };
}

function searchFineFullRes(grayCell, template, centerDx, centerDy) {
  let bestMse = Number.POSITIVE_INFINITY;
  for (let dy = centerDy - FINE_SHIFT_RADIUS; dy <= centerDy + FINE_SHIFT_RADIUS; dy += FINE_SHIFT_STEP) {
    for (let dx = centerDx - FINE_SHIFT_RADIUS; dx <= centerDx + FINE_SHIFT_RADIUS; dx += FINE_SHIFT_STEP) {
      const mse = computeShiftedMse(
        grayCell, NORMALIZED_CELL_SIZE, template.full, CENTRE_CROP_SIZE, dx, dy
      );
      if (mse < bestMse) {
        bestMse = mse;
      }
    }
  }
  return { mse: bestMse, letter: template.letter };
}

function runCoarseToFineSearch(grayCell, candidates) {
  const grayHalf = downsampleHalf(grayCell, NORMALIZED_CELL_SIZE);
  const coarseTop = candidates
    .map((template) => searchCoarseHalfRes(grayHalf, template))
    .sort((a, b) => a.mse - b.mse)
    .slice(0, TOP_REFINEMENT_COUNT);

  const refined = coarseTop
    .map(({ template, dxFull, dyFull }) => searchFineFullRes(grayCell, template, dxFull, dyFull))
    .sort((a, b) => a.mse - b.mse);

  return {
    bestLetter: refined[0].letter,
    bestMse: refined[0].mse,
    secondMse: refined[1]?.mse ?? Number.POSITIVE_INFINITY,
  };
}

function matchCandidateTemplates(grayCell, candidates) {
  const centreScores = candidates
    .map((template) => ({
      mse: computeShiftedMse(grayCell, NORMALIZED_CELL_SIZE, template.full, CENTRE_CROP_SIZE, 0, 0),
      letter: template.letter,
    }))
    .sort((a, b) => a.mse - b.mse);

  if (centreScores[0].mse < SHIFT_SEARCH_TRIGGER_MSE) {
    return {
      bestLetter: centreScores[0].letter,
      bestMse: centreScores[0].mse,
      secondMse: centreScores[1]?.mse ?? Number.POSITIVE_INFINITY,
    };
  }
  return runCoarseToFineSearch(grayCell, candidates);
}

function evaluateCandidateConfidence(row, col, { bestLetter, bestMse, secondMse }) {
  const score = Math.round(bestMse * SCORE_ROUNDING_FACTOR) / SCORE_ROUNDING_FACTOR;

  if (bestMse > MAX_ACCEPTABLE_MSE) {
    return {
      piece: DOUBTFUL_PIECE_SYMBOL,
      lowConfidenceEntry: { row, col, bestCandidate: bestLetter, score },
    };
  }
  if (secondMse < bestMse * MIN_CONFIDENCE_RATIO) {
    return {
      piece: bestLetter,
      lowConfidenceEntry: { row, col, bestCandidate: bestLetter, score },
    };
  }
  return { piece: bestLetter, lowConfidenceEntry: null };
}

function extractSquareSignal(cellRgba, detection) {
  const { pieceBrightnessThreshold, pieceMaskMode } = detection;

  if (pieceMaskMode === MASK_MODE_COLOR_DISTANCE) {
    const bgRgb = measureCornerBackgroundRgb(cellRgba);
    const stats = measureCentreStats(
      cellRgba,
      (offset) => colorDistance(cellRgba, offset, bgRgb) > pieceBrightnessThreshold
    );
    const isWhite = stats.meanBrightness > WHITE_PIECE_COLOR_DISTANCE_BRIGHTNESS;
    return {
      pixelRatio: stats.pixelRatio,
      isWhite,
      buildGray: () =>
        buildColorDistanceGrayscale(cellRgba, NORMALIZED_CELL_SIZE, bgRgb, pieceBrightnessThreshold, isWhite),
    };
  }

  const backgroundBrightness = measureCornerBackgroundBrightness(cellRgba);
  const localThreshold =
    backgroundBrightness > pieceBrightnessThreshold
      ? backgroundBrightness + HIGHLIGHT_THRESHOLD_OFFSET
      : pieceBrightnessThreshold;
  const stats = measureCentreStats(
    cellRgba,
    (offset) => pixelBrightness(cellRgba, offset) > localThreshold
  );
  return {
    pixelRatio: stats.pixelRatio,
    isWhite: stats.meanBrightness > WHITE_PIECE_BRIGHTNESS_THRESHOLD,
    buildGray: () => buildMaskedGrayscale(cellRgba, NORMALIZED_CELL_SIZE, localThreshold),
  };
}

function classifySingleSquare(imageData, row, col, detection, preparedTemplates) {
  const { left, top, squareSize } = detection;
  const x0 = clamp(Math.round(left + col * squareSize), 0, imageData.width);
  const y0 = clamp(Math.round(top + row * squareSize), 0, imageData.height);
  const x1 = clamp(Math.round(left + (col + 1) * squareSize), 0, imageData.width);
  const y1 = clamp(Math.round(top + (row + 1) * squareSize), 0, imageData.height);

  if (x1 <= x0 || y1 <= y0) {
    return { piece: null, lowConfidenceEntry: null };
  }

  const cellRgba = resizeCellToNormalized(imageData, x0, y0, x1, y1);
  const signal = extractSquareSignal(cellRgba, detection);
  if (signal.pixelRatio < MIN_PIECE_PIXEL_RATIO) {
    return { piece: null, lowConfidenceEntry: null };
  }

  const candidates = preparedTemplates.filter((template) => template.isWhite === signal.isWhite);
  if (candidates.length === 0) {
    return {
      piece: DOUBTFUL_PIECE_SYMBOL,
      lowConfidenceEntry: { row, col, bestCandidate: DOUBTFUL_PIECE_SYMBOL, score: Number.POSITIVE_INFINITY },
    };
  }

  const matchResult = matchCandidateTemplates(signal.buildGray(), candidates);
  return evaluateCandidateConfidence(row, col, matchResult);
}

export function classifyBoard(canvas, detection, templateImages) {
  const imageData = extractImageData(canvas);
  const preparedTemplates = prepareTemplates(templateImages, detection);
  const board = [];
  const lowConfidence = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const rank = [];
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const { piece, lowConfidenceEntry } = classifySingleSquare(
        imageData, row, col, detection, preparedTemplates
      );
      rank.push(piece);
      if (lowConfidenceEntry) {
        lowConfidence.push(lowConfidenceEntry);
      }
    }
    board.push(rank);
  }

  return { board, lowConfidence };
}
