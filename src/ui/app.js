import { detectBoard } from "../vision/detectBoard.js";
import { classifyBoard } from "../vision/classifyBoard.js";
import {
  validateImageFile,
  resolveConversionOutput,
  pieceToUnicode,
  formatLowConfidenceMessage,
} from "./appLogic.js";
import { loadConfig, saveConfig } from "./configStorage.js";
import { loadBrowserTemplates } from "./templateLoader.js";

const BOARD_SIZE = 8;
const COPY_FEEDBACK_DURATION_MS = 1600;

const elements = {
  dropZone: document.getElementById("drop-zone"),
  fileInput: document.getElementById("file-input"),
  previewImage: document.getElementById("preview-image"),
  previewPlaceholder: document.getElementById("preview-placeholder"),
  indicatorLoaded: document.getElementById("indicator-loaded"),
  indicatorConverted: document.getElementById("indicator-converted"),
  feedbackBanner: document.getElementById("feedback-banner"),
  lichessButton: document.getElementById("lichess-button"),
  orientationStatus: document.getElementById("orientation-status"),
  resultOutput: document.getElementById("result-output"),
  copyButton: document.getElementById("copy-button"),
  downloadButton: document.getElementById("download-button"),
  boardGrid: document.getElementById("board-grid"),
  boardMeta: document.getElementById("board-meta"),
  configFormat: document.getElementById("config-format"),
  configOrientation: document.getElementById("config-orientation"),
  configTurn: document.getElementById("config-turn"),
  configAction: document.getElementById("config-action"),
  configAutoCopy: document.getElementById("config-auto-copy"),
};

const appState = {
  board: null,
  lowConfidence: [],
  detection: null,
  currentOutput: null,
  previewObjectUrl: null,
};

function setIndicatorState(indicatorElement, state) {
  indicatorElement.dataset.state = state;
}

function showFeedback(message, level) {
  if (!message) {
    elements.feedbackBanner.hidden = true;
    elements.feedbackBanner.textContent = "";
    delete elements.feedbackBanner.dataset.level;
    return;
  }
  elements.feedbackBanner.textContent = message;
  elements.feedbackBanner.dataset.level = level;
  elements.feedbackBanner.hidden = false;
}

function readConfig() {
  return {
    format: elements.configFormat.value,
    orientation: elements.configOrientation.value,
    turn: elements.configTurn.value,
    action: elements.configAction.value,
    autoCopy: elements.configAutoCopy.checked,
  };
}

function applyConfigToControls(config) {
  elements.configFormat.value = config.format;
  elements.configOrientation.value = config.orientation;
  elements.configTurn.value = config.turn;
  elements.configAction.value = config.action;
  elements.configAutoCopy.checked = config.autoCopy;
}

function setResultControlsEnabled(enabled) {
  elements.lichessButton.disabled = !enabled;
  elements.copyButton.disabled = !enabled;
  elements.downloadButton.disabled = !enabled;
}

function renderBoard(board, lowConfidence) {
  const doubtfulSet = new Set(lowConfidence.map((entry) => `${entry.row},${entry.col}`));
  elements.boardGrid.innerHTML = "";

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const square = document.createElement("div");
      const isLight = (row + col) % 2 === 0;
      square.className = `board-square ${isLight ? "is-light" : "is-dark"}`;
      if (doubtfulSet.has(`${row},${col}`)) {
        square.classList.add("is-doubtful");
      }

      const piece = board ? board[row][col] : null;
      if (piece) {
        const span = document.createElement("span");
        span.textContent = pieceToUnicode(piece);
        span.className = piece === piece.toUpperCase() ? "piece-white" : "piece-black";
        square.appendChild(span);
      }
      elements.boardGrid.appendChild(square);
    }
  }
}

function updateOutputFromState() {
  if (!appState.board) {
    return;
  }
  const config = readConfig();
  const resolved = resolveConversionOutput({
    board: appState.board,
    orientation: config.orientation,
    turnMode: config.turn,
    format: config.format,
  });

  appState.currentOutput = resolved;
  elements.orientationStatus.textContent = resolved.orientationLabel;
  elements.orientationStatus.hidden = false;
  elements.resultOutput.value = resolved.output;
  elements.boardMeta.textContent = appState.detection
    ? `Tema ${appState.detection.theme}`
    : "";
  setResultControlsEnabled(true);
  renderBoard(appState.board, appState.lowConfidence);
}

async function decodeFileToCanvas(file) {
  const objectUrl = URL.createObjectURL(file);
  if (appState.previewObjectUrl) {
    URL.revokeObjectURL(appState.previewObjectUrl);
  }
  appState.previewObjectUrl = objectUrl;

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("No se pudo leer la imagen. Prueba con otra captura en PNG o JPG."));
    image.src = objectUrl;
  });

  elements.previewImage.src = objectUrl;
  elements.previewImage.hidden = false;
  elements.previewPlaceholder.hidden = true;

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(img, 0, 0);
  return { canvas, imageData: context.getImageData(0, 0, canvas.width, canvas.height) };
}

async function copyCurrentOutput() {
  if (!appState.currentOutput) {
    return;
  }
  try {
    await navigator.clipboard.writeText(appState.currentOutput.output);
    elements.copyButton.textContent = "Copiado";
    window.setTimeout(() => {
      elements.copyButton.textContent = "Copiar";
    }, COPY_FEEDBACK_DURATION_MS);
  } catch {
    showFeedback("No se pudo acceder al portapapeles. Selecciona y copia el texto manualmente.", "warn");
  }
}

function downloadCurrentOutput() {
  if (!appState.currentOutput) {
    return;
  }
  const blob = new Blob([appState.currentOutput.output], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = appState.currentOutput.filename;
  link.click();
  URL.revokeObjectURL(url);
}

function openInLichess() {
  if (!appState.currentOutput) {
    return;
  }
  window.open(appState.currentOutput.analysisUrl, "_blank", "noopener,noreferrer");
}

async function runPostConversionAction() {
  const { action, autoCopy } = readConfig();
  if (autoCopy) {
    await copyCurrentOutput();
  }
  if (action === "lichess") {
    openInLichess();
  } else if (action === "editor" && appState.currentOutput) {
    window.open(appState.currentOutput.editorUrl, "_blank", "noopener,noreferrer");
  }
}

async function handleImageFile(file) {
  showFeedback("", "");
  setResultControlsEnabled(false);
  elements.orientationStatus.hidden = true;
  elements.orientationStatus.textContent = "";
  elements.resultOutput.value = "";
  setIndicatorState(elements.indicatorConverted, "idle");

  try {
    validateImageFile(file);
    setIndicatorState(elements.indicatorLoaded, "loading");
    const { canvas, imageData } = await decodeFileToCanvas(file);
    setIndicatorState(elements.indicatorLoaded, "ok");

    setIndicatorState(elements.indicatorConverted, "loading");
    const detection = detectBoard(imageData);
    const templates = await loadBrowserTemplates();
    const { board, lowConfidence } = classifyBoard(canvas, detection, templates);

    appState.detection = detection;
    appState.board = board;
    appState.lowConfidence = lowConfidence;

    updateOutputFromState();
    setIndicatorState(elements.indicatorConverted, "ok");

    const lowConfidenceWarning = formatLowConfidenceMessage(lowConfidence);
    if (lowConfidenceWarning) {
      showFeedback(lowConfidenceWarning, "warn");
    }
    await runPostConversionAction();
  } catch (error) {
    const failedBeforeLoad = elements.indicatorLoaded.dataset.state !== "ok";
    setIndicatorState(
      failedBeforeLoad ? elements.indicatorLoaded : elements.indicatorConverted,
      "error"
    );
    showFeedback(error.message || "Ocurrió un error al procesar la imagen.", "error");
  }
}

function wireUploadEvents() {
  elements.dropZone.addEventListener("click", () => elements.fileInput.click());
  elements.dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      elements.fileInput.click();
    }
  });

  elements.fileInput.addEventListener("change", () => {
    const [file] = elements.fileInput.files;
    if (file) {
      handleImageFile(file);
    }
    elements.fileInput.value = "";
  });

  elements.dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropZone.classList.add("is-dragover");
  });

  elements.dropZone.addEventListener("dragleave", () => {
    elements.dropZone.classList.remove("is-dragover");
  });

  elements.dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("is-dragover");
    const [file] = event.dataTransfer.files;
    if (file) {
      handleImageFile(file);
    }
  });

  window.addEventListener("paste", (event) => {
    const items = event.clipboardData?.items ?? [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          handleImageFile(file);
          return;
        }
      }
    }
  });
}

function handleConfigChange() {
  saveConfig(window.localStorage, readConfig());
  updateOutputFromState();
}

function wireControls() {
  elements.lichessButton.addEventListener("click", openInLichess);
  elements.copyButton.addEventListener("click", copyCurrentOutput);
  elements.downloadButton.addEventListener("click", downloadCurrentOutput);

  const configControls = [
    elements.configFormat,
    elements.configOrientation,
    elements.configTurn,
    elements.configAction,
    elements.configAutoCopy,
  ];
  for (const control of configControls) {
    control.addEventListener("change", handleConfigChange);
  }
}

applyConfigToControls(loadConfig(window.localStorage));
renderBoard(null, []);
wireUploadEvents();
wireControls();
