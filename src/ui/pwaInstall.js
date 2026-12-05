const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function shouldRegisterServiceWorker(locationLike) {
  if (!locationLike) {
    return false;
  }
  return (
    locationLike.protocol === "https:" ||
    (locationLike.protocol === "http:" && LOCAL_HOSTNAMES.has(locationLike.hostname))
  );
}

export function isStandaloneMode(win) {
  if (!win) {
    return false;
  }
  const matchesStandalone =
    typeof win.matchMedia === "function" &&
    win.matchMedia("(display-mode: standalone)").matches;
  return Boolean(matchesStandalone || win.navigator?.standalone === true);
}

export function getInstallCardView({ isInstalled, canPrompt, isFileProtocol }) {
  if (isInstalled) {
    return {
      showButton: false,
      statusText: "App instalada. Puedes usarla sin barra del navegador y sin conexión.",
    };
  }
  if (canPrompt) {
    return {
      showButton: true,
      statusText: "Instálala en tu teléfono para abrirla como app y convertir capturas sin internet.",
    };
  }
  if (isFileProtocol) {
    return {
      showButton: false,
      statusText: "Para instalarla como app, ábrela desde la URL alojada por HTTPS (no desde el archivo local).",
    };
  }
  return {
    showButton: false,
    statusText: "Desde la versión alojada por HTTPS puedes añadirla a la pantalla de inicio desde el menú de tu navegador.",
  };
}
