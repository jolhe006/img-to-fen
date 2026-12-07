import { detectBoard } from "../vision/detectBoard.js";
import { classifyBoard } from "../vision/classifyBoard.js";
import { screenCoordsToAlgebraic } from "../chess/chessCore.js";
import {
  PALETTE_PIECES,
  validateImageFile,
  resolveConversionOutput,
  pieceToUnicode,
  formatLowConfidenceMessage,
  applyManualPieceEdit,
  readImageFromClipboard,
} from "./appLogic.js";
import { loadConfig, saveConfig } from "./configStorage.js";
import { loadBrowserTemplates } from "./templateLoader.js";
import {
  shouldAutoOpenLichess,
  openPendingLichessTab,
  finalizeLichessTab,
  closePendingLichessTab,
} from "./lichessTab.js";
import {
  shouldRegisterServiceWorker,
  isStandaloneMode,
  getInstallCardView,
} from "./pwaInstall.js";

const BOARD_SIZE = 8;
const COPY_FEEDBACK_DURATION_MS = 1600;
const POPUP_BLOCKED_WARNING =
  "El navegador bloqueó la pestaña automática. Toca el botón resaltado «Analizar en Lichess» para abrirla.";

const elements = {
  dropZone: document.getElementById("drop-zone"),
  chooseButton: document.getElementById("choose-button"),
  pasteButton: document.getElementById("paste-button"),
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
  piecePalette: document.getElementById("piece-palette"),
  paletteTitle: document.getElementById("palette-title"),
  paletteGrid: document.getElementById("palette-grid"),
  paletteEmpty: document.getElementById("palette-empty"),
  paletteClose: document.getElementById("palette-close"),
  configFormat: document.getElementById("config-format"),
  configOrientation: document.getElementById("config-orientation"),
  configTurn: document.getElementById("config-turn"),
  configAction: document.getElementById("config-action"),
  configAutoCopy: document.getElementById("config-auto-copy"),
  installStatus: document.getElementById("install-status"),
  installButton: document.getElementById("install-button"),
};

const appState = {
  board: null,
  lowConfidence: [],
  failedTemplates: [],
  detection: null,
  currentOutput: null,
  previewObjectUrl: null,
  selectedSquare: null,
  deferredInstallPrompt: null,
  isInstalled: false,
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

function closePiecePalette() {
  appState.selectedSquare = null;
  elements.piecePalette.hidden = true;
  renderBoard(appState.board, appState.lowConfidence);
}

function openPiecePalette(row, col) {
  if (!appState.board) {
    return;
  }
  appState.selectedSquare = { row, col };
  const orientation = appState.currentOutput?.resolvedOrientation ?? "white";
  const squareName = screenCoordsToAlgebraic(row, col, orientation);
  elements.paletteTitle.textContent = `Editar casilla ${squareName}`;
  elements.piecePalette.hidden = false;
  renderBoard(appState.board, appState.lowConfidence);
}

function selectPalettePiece(piece) {
  if (!appState.board || !appState.selectedSquare) {
    return;
  }
  const { row, col } = appState.selectedSquare;
  const updated = applyManualPieceEdit({
    board: appState.board,
    lowConfidence: appState.lowConfidence,
    row,
    col,
    piece,
  });
  appState.board = updated.board;
  appState.lowConfidence = updated.lowConfidence;
  appState.selectedSquare = null;
  elements.piecePalette.hidden = true;
  updateOutputFromState();
}

function renderBoard(board, lowConfidence) {
  const doubtfulSet = new Set(lowConfidence.map((entry) => `${entry.row},${entry.col}`));
  const orientation = appState.currentOutput?.resolvedOrientation ?? "white";
  elements.boardGrid.innerHTML = "";

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const square = document.createElement("button");
      square.type = "button";
      const isLight = (row + col) % 2 === 0;
      square.className = `board-square ${isLight ? "is-light" : "is-dark"}`;
      square.dataset.row = String(row);
      square.dataset.col = String(col);
      square.ariaLabel = `Editar casilla ${screenCoordsToAlgebraic(row, col, orientation)}`;
      square.disabled = !board;

      if (doubtfulSet.has(`${row},${col}`)) {
        square.classList.add("is-doubtful");
      }
      if (appState.selectedSquare?.row === row && appState.selectedSquare?.col === col) {
        square.classList.add("is-selected");
      }

      const piece = board ? board[row][col] : null;
      if (piece) {
        const span = document.createElement("span");
        span.textContent = pieceToUnicode(piece);
        span.className = piece === piece.toUpperCase() ? "piece-white" : "piece-black";
        square.appendChild(span);
      }
      square.addEventListener("click", () => openPiecePalette(row, col));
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

  const warnings = [];
  if (appState.failedTemplates.length > 0) {
    warnings.push(
      `No se decodificaron ${appState.failedTemplates.length} plantilla(s); esas piezas se marcarán como dudosas.`
    );
  }
  const lowConfidenceWarning = formatLowConfidenceMessage(
    appState.lowConfidence,
    resolved.resolvedOrientation
  );
  if (lowConfidenceWarning) {
    warnings.push(lowConfidenceWarning);
  }
  showFeedback(warnings.join(" "), warnings.length > 0 ? "warn" : "");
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
  elements.lichessButton.classList.remove("is-highlighted");
  const { action } = readConfig();
  const targetUrl =
    action === "editor"
      ? appState.currentOutput.editorUrl
      : appState.currentOutput.analysisUrl;
  window.open(targetUrl, "_blank", "noopener,noreferrer");
}

async function runPostConversionAction(pendingTab) {
  const { action, autoCopy } = readConfig();
  if (autoCopy) {
    await copyCurrentOutput();
  }
  if (!shouldAutoOpenLichess(action) || !appState.currentOutput) {
    return;
  }

  const targetUrl =
    action === "editor"
      ? appState.currentOutput.editorUrl
      : appState.currentOutput.analysisUrl;
  const { blocked } = finalizeLichessTab(pendingTab, targetUrl);
  if (blocked) {
    elements.lichessButton.classList.add("is-highlighted");
    const existing = elements.feedbackBanner.hidden ? "" : elements.feedbackBanner.textContent;
    const message = existing ? `${existing} ${POPUP_BLOCKED_WARNING}` : POPUP_BLOCKED_WARNING;
    showFeedback(message, "warn");
  }
}

async function handleImageFile(file) {
  showFeedback("", "");
  elements.lichessButton.classList.remove("is-highlighted");
  setResultControlsEnabled(false);
  appState.selectedSquare = null;
  elements.piecePalette.hidden = true;
  elements.orientationStatus.hidden = true;
  elements.orientationStatus.textContent = "";
  elements.resultOutput.value = "";
  setIndicatorState(elements.indicatorConverted, "idle");

  let pendingTab = null;

  try {
    validateImageFile(file);
    const { action } = readConfig();
    if (shouldAutoOpenLichess(action)) {
      pendingTab = openPendingLichessTab(window.open.bind(window));
    }

    setIndicatorState(elements.indicatorLoaded, "loading");
    const { canvas, imageData } = await decodeFileToCanvas(file);
    setIndicatorState(elements.indicatorLoaded, "ok");

    setIndicatorState(elements.indicatorConverted, "loading");
    const detection = detectBoard(imageData);
    const { templates, failedTemplates } = await loadBrowserTemplates(detection.templateSet);
    const { board, lowConfidence } = classifyBoard(canvas, detection, templates);

    appState.detection = detection;
    appState.board = board;
    appState.lowConfidence = lowConfidence;
    appState.failedTemplates = failedTemplates;

    updateOutputFromState();
    setIndicatorState(elements.indicatorConverted, "ok");
    await runPostConversionAction(pendingTab);
  } catch (error) {
    closePendingLichessTab(pendingTab);
    const failedBeforeLoad = elements.indicatorLoaded.dataset.state !== "ok";
    setIndicatorState(
      failedBeforeLoad ? elements.indicatorLoaded : elements.indicatorConverted,
      "error"
    );
    showFeedback(error.message || "Ocurrió un error al procesar la imagen.", "error");
  }
}

async function handlePasteButtonClick() {
  showFeedback("", "");
  try {
    const blob = await readImageFromClipboard(navigator.clipboard);
    await handleImageFile(blob);
  } catch (error) {
    showFeedback(
      error.message || "No se pudo pegar la imagen desde el portapapeles.",
      "warn"
    );
  }
}

function wireUploadEvents() {
  elements.chooseButton.addEventListener("click", (event) => {
    event.stopPropagation();
    elements.fileInput.click();
  });

  elements.pasteButton.addEventListener("click", (event) => {
    event.stopPropagation();
    handlePasteButtonClick();
  });

  elements.dropZone.addEventListener("click", () => elements.fileInput.click());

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

function buildPiecePalette() {
  elements.paletteGrid.innerHTML = "";
  for (const piece of PALETTE_PIECES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `palette-piece-btn ${piece === piece.toUpperCase() ? "piece-white" : "piece-black"}`;
    button.dataset.piece = piece;
    button.textContent = pieceToUnicode(piece);
    button.ariaLabel = `Colocar pieza ${piece}`;
    button.addEventListener("click", () => selectPalettePiece(piece));
    elements.paletteGrid.appendChild(button);
  }
  elements.paletteEmpty.addEventListener("click", () => selectPalettePiece(null));
  elements.paletteClose.addEventListener("click", closePiecePalette);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.piecePalette.hidden) {
      closePiecePalette();
    }
  });
}

function updateInstallCard() {
  const view = getInstallCardView({
    isInstalled: appState.isInstalled || isStandaloneMode(window),
    canPrompt: Boolean(appState.deferredInstallPrompt),
    isFileProtocol: window.location.protocol === "file:",
  });
  elements.installStatus.textContent = view.statusText;
  elements.installButton.hidden = !view.showButton;
}

function wirePwaInstallation() {
  appState.isInstalled = isStandaloneMode(window);
  updateInstallCard();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    appState.deferredInstallPrompt = event;
    updateInstallCard();
  });

  window.addEventListener("appinstalled", () => {
    appState.isInstalled = true;
    appState.deferredInstallPrompt = null;
    updateInstallCard();
  });

  elements.installButton.addEventListener("click", async () => {
    if (!appState.deferredInstallPrompt) {
      return;
    }
    const promptEvent = appState.deferredInstallPrompt;
    appState.deferredInstallPrompt = null;
    await promptEvent.prompt();
    updateInstallCard();
  });

  if ("serviceWorker" in navigator && shouldRegisterServiceWorker(window.location)) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Service worker registration is progressive; conversion still works locally without it.
    });
  }
}

applyConfigToControls(loadConfig(window.localStorage));
buildPiecePalette();
renderBoard(null, []);
wireUploadEvents();
wireControls();
wirePwaInstallation();
