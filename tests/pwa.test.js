import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getInstallCardView, shouldRegisterServiceWorker } from "../src/ui/pwaInstall.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

describe("PWA manifest and icons", () => {
  it("defines manifest.webmanifest with required metadata and knight icons", () => {
    const manifestPath = path.join(ROOT_DIR, "manifest.webmanifest");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    assert.equal(manifest.name, "Imagen a FEN y PGN");
    assert.ok(manifest.short_name && manifest.short_name.length > 0);
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.theme_color, "#0f171c");
    assert.equal(manifest.background_color, "#0f171c");

    const sizesAndPurpose = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose ?? "any"}`);
    assert.ok(sizesAndPurpose.includes("192x192:any"));
    assert.ok(sizesAndPurpose.includes("512x512:any"));
    assert.ok(sizesAndPurpose.includes("512x512:maskable"));

    for (const icon of manifest.icons) {
      const iconFile = path.join(ROOT_DIR, icon.src.replace(/^\.\//, ""));
      assert.ok(fs.existsSync(iconFile), `Missing icon file: ${icon.src}`);
    }
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, "icons/apple-touch-icon-180.png")),
      "Missing iOS 180x180 icon"
    );
  });
});

describe("Service Worker", () => {
  it("precaches local assets with cache-first and ignores external origins like Lichess", () => {
    const swPath = path.join(ROOT_DIR, "sw.js");
    const swCode = fs.readFileSync(swPath, "utf8");

    assert.ok(swCode.includes("manifest.webmanifest"));
    assert.ok(swCode.includes("icons/icon-192.png"));
    assert.ok(swCode.includes("icons/icon-512.png"));
    assert.ok(swCode.includes("icons/icon-512-maskable.png"));
    assert.ok(swCode.includes("icons/apple-touch-icon-180.png"));
    assert.ok(swCode.includes("self.location.origin"), "SW must restrict caching to same-origin requests");
    assert.ok(swCode.includes("caches.match"), "SW must implement cache-first lookup");
  });
});

describe("pwaInstall view logic", () => {
  it("shows install button when browser offers installation prompt", () => {
    const view = getInstallCardView({
      isInstalled: false,
      canPrompt: true,
      isFileProtocol: false,
    });
    assert.equal(view.showButton, true);
  });

  it("hides button and shows installed state when already installed", () => {
    const view = getInstallCardView({
      isInstalled: true,
      canPrompt: true,
      isFileProtocol: false,
    });
    assert.equal(view.showButton, false);
    assert.match(view.statusText, /instalada/i);
  });

  it("explains HTTPS requirement when opened via file://", () => {
    const view = getInstallCardView({
      isInstalled: false,
      canPrompt: false,
      isFileProtocol: true,
    });
    assert.equal(view.showButton, false);
    assert.match(view.statusText, /HTTPS/i);
  });

  it("only registers service worker on HTTPS or localhost", () => {
    assert.equal(shouldRegisterServiceWorker({ protocol: "https:", hostname: "example.com" }), true);
    assert.equal(shouldRegisterServiceWorker({ protocol: "http:", hostname: "localhost" }), true);
    assert.equal(shouldRegisterServiceWorker({ protocol: "http:", hostname: "127.0.0.1" }), true);
    assert.equal(shouldRegisterServiceWorker({ protocol: "file:", hostname: "" }), false);
  });
});
