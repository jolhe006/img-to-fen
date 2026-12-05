export const PENDING_TAB_MESSAGE = "Convirtiendo tu captura…";

const AUTO_OPEN_ACTIONS = new Set(["lichess", "editor"]);

const PENDING_TAB_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${PENDING_TAB_MESSAGE}</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #0f171c;
        color: #eef4f7;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 1.05rem;
      }
    </style>
  </head>
  <body>
    <p>${PENDING_TAB_MESSAGE}</p>
  </body>
</html>`;

export function shouldAutoOpenLichess(action) {
  return AUTO_OPEN_ACTIONS.has(action);
}

export function openPendingLichessTab(openWindowFn) {
  let tab = null;
  try {
    tab = openWindowFn("", "_blank");
  } catch {
    return { tab: null, blocked: true };
  }

  if (!tab) {
    return { tab: null, blocked: true };
  }

  try {
    tab.document.open();
    tab.document.write(PENDING_TAB_HTML);
    tab.document.close();
  } catch {
    // Keep the handle even if a browser restricts document writes on the new window.
  }
  return { tab, blocked: false };
}

export function finalizeLichessTab(tabHandle, targetUrl) {
  if (!tabHandle || tabHandle.blocked || !tabHandle.tab || tabHandle.tab.closed) {
    return { navigated: false, blocked: true };
  }
  tabHandle.tab.location.href = targetUrl;
  return { navigated: true, blocked: false };
}

export function closePendingLichessTab(tabHandle) {
  if (tabHandle?.tab && !tabHandle.tab.closed) {
    tabHandle.tab.close();
  }
}
