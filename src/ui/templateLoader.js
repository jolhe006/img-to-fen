const TEMPLATE_DECODE_TIMEOUT_MS = 2000;
const DEFAULT_TEMPLATE_SET = "duolingo";
const cachedTemplatesBySet = new Map();

function decodeDataUrlInBrowser(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(img, 0, 0);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.onerror = () => reject(new Error("No se pudo decodificar la plantilla embebida."));
    img.src = dataUrl;
  });
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timerId = setTimeout(() => {
      reject(new Error("Tiempo de espera agotado al decodificar plantilla."));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timerId);
        resolve(value);
      },
      (error) => {
        clearTimeout(timerId);
        reject(error);
      }
    );
  });
}

export async function decodeTemplateEntries(
  entries,
  decodeFn = decodeDataUrlInBrowser,
  timeoutMs = TEMPLATE_DECODE_TIMEOUT_MS
) {
  const templates = {};
  const failedTemplates = [];

  await Promise.all(
    Object.entries(entries ?? {}).map(async ([templateName, dataUrl]) => {
      try {
        templates[templateName] = await withTimeout(decodeFn(dataUrl), timeoutMs);
      } catch {
        failedTemplates.push(templateName);
      }
    })
  );

  return { templates, failedTemplates };
}

export function loadBrowserTemplates(templateSet = DEFAULT_TEMPLATE_SET) {
  if (!cachedTemplatesBySet.has(templateSet)) {
    const embeddedSets = globalThis.EMBEDDED_TEMPLATE_SETS;
    const embedded =
      embeddedSets?.[templateSet] ?? globalThis.EMBEDDED_TEMPLATES ?? {};
    cachedTemplatesBySet.set(templateSet, decodeTemplateEntries(embedded));
  }
  return cachedTemplatesBySet.get(templateSet);
}
