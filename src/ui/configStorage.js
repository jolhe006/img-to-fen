export const CONFIG_STORAGE_KEY = "img-to-fen:config:v1";

export const DEFAULT_CONFIG = Object.freeze({
  format: "fen",
  orientation: "auto",
  turn: "auto",
  action: "show",
  autoCopy: false,
});

const VALID_FORMATS = new Set(["fen", "pgn"]);
const VALID_ORIENTATIONS = new Set(["auto", "white", "black"]);
const VALID_TURNS = new Set(["auto", "w", "b"]);
const VALID_ACTIONS = new Set(["show", "lichess", "editor"]);

function sanitizeConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CONFIG };
  }

  return {
    format: VALID_FORMATS.has(raw.format) ? raw.format : DEFAULT_CONFIG.format,
    orientation: VALID_ORIENTATIONS.has(raw.orientation)
      ? raw.orientation
      : DEFAULT_CONFIG.orientation,
    turn: VALID_TURNS.has(raw.turn) ? raw.turn : DEFAULT_CONFIG.turn,
    action: VALID_ACTIONS.has(raw.action) ? raw.action : DEFAULT_CONFIG.action,
    autoCopy: typeof raw.autoCopy === "boolean" ? raw.autoCopy : DEFAULT_CONFIG.autoCopy,
  };
}

export function loadConfig(storage) {
  try {
    const serialized = storage?.getItem(CONFIG_STORAGE_KEY);
    if (!serialized) {
      return { ...DEFAULT_CONFIG };
    }
    return sanitizeConfig(JSON.parse(serialized));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(storage, config) {
  const sanitized = sanitizeConfig(config);
  try {
    storage?.setItem(CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage errors (e.g. private browsing quota) so the UI keeps working.
  }
  return sanitized;
}
