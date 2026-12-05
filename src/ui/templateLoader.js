import { TEMPLATE_PIECE_MAP } from "../vision/classifyBoard.js";

const TEMPLATES_BASE_PATH = "./templates";
let cachedTemplatesPromise = null;

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la plantilla ${src}.`));
    img.src = src;
  });
}

function imageElementToImageData(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(img, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function fetchAllTemplates() {
  const entries = await Promise.all(
    Object.keys(TEMPLATE_PIECE_MAP).map(async (templateName) => {
      try {
        const img = await loadImageElement(`${TEMPLATES_BASE_PATH}/${templateName}.png`);
        return [templateName, imageElementToImageData(img)];
      } catch {
        // Missing templates are skipped so those pieces are flagged as doubtful instead of failing.
        return null;
      }
    })
  );
  return Object.fromEntries(entries.filter(Boolean));
}

export function loadBrowserTemplates() {
  if (!cachedTemplatesPromise) {
    cachedTemplatesPromise = fetchAllTemplates();
  }
  return cachedTemplatesPromise;
}
