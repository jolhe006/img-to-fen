import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CONFIG_STORAGE_KEY,
  DEFAULT_CONFIG,
  loadConfig,
  saveConfig,
} from "../src/ui/configStorage.js";

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    keys: () => [...store.keys()],
  };
}

describe("configStorage", () => {
  it("returns default config when storage is empty", () => {
    const storage = createMemoryStorage();
    assert.deepEqual(loadConfig(storage), {
      format: "fen",
      orientation: "auto",
      turn: "auto",
      action: "show",
      autoCopy: false,
    });
  });

  it("persists only the five allowed config fields under one versioned key", () => {
    const storage = createMemoryStorage();
    const saved = saveConfig(storage, {
      format: "pgn",
      orientation: "black",
      turn: "b",
      action: "lichess",
      autoCopy: true,
      image: "should-not-be-saved",
      result: "should-not-be-saved",
    });

    assert.deepEqual(storage.keys(), [CONFIG_STORAGE_KEY]);
    assert.deepEqual(saved, {
      format: "pgn",
      orientation: "black",
      turn: "b",
      action: "lichess",
      autoCopy: true,
    });
    assert.deepEqual(loadConfig(storage), saved);
  });

  it("recovers defaults when stored JSON is corrupted", () => {
    const storage = createMemoryStorage({
      [CONFIG_STORAGE_KEY]: "{not-valid-json",
    });
    assert.deepEqual(loadConfig(storage), DEFAULT_CONFIG);
  });

  it("fills missing or invalid fields with defaults without throwing", () => {
    const storage = createMemoryStorage({
      [CONFIG_STORAGE_KEY]: JSON.stringify({
        format: "pgn",
        orientation: "upside-down",
        autoCopy: "yes",
      }),
    });

    assert.deepEqual(loadConfig(storage), {
      format: "pgn",
      orientation: "auto",
      turn: "auto",
      action: "show",
      autoCopy: false,
    });
  });

  it("does not throw when storage access fails", () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error("QuotaExceededError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    assert.deepEqual(loadConfig(brokenStorage), DEFAULT_CONFIG);
    assert.deepEqual(saveConfig(brokenStorage, { format: "pgn" }), {
      ...DEFAULT_CONFIG,
      format: "pgn",
    });
  });
});
