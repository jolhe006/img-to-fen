import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TEMPLATE_PIECE_MAP } from "../src/vision/classifyBoard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const MODULE_PATHS = [
  "src/chess/chessCore.js",
  "src/vision/detectBoard.js",
  "src/vision/classifyBoard.js",
  "src/ui/appLogic.js",
  "src/ui/configStorage.js",
  "src/ui/templateLoader.js",
  "src/ui/lichessTab.js",
  "src/ui/pwaInstall.js",
  "src/ui/app.js",
];

function resolveModuleKey(fromModule, relativeSpecifier) {
  const fromDir = path.posix.dirname(fromModule);
  return path.posix.normalize(path.posix.join(fromDir, relativeSpecifier));
}

function transpileModuleForBundle(moduleKey, source) {
  const exportedNames = [];
  let transformed = source.replace(
    /import\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["'];?/g,
    (_, bindings, specifier) => {
      const targetKey = resolveModuleKey(moduleKey, specifier);
      return `const {${bindings}} = __require("${targetKey}");`;
    }
  );

  transformed = transformed.replace(
    /export\s+(async\s+)?function\s+(\w+)/g,
    (_, asyncKw, name) => {
      exportedNames.push(name);
      return `${asyncKw ?? ""}function ${name}`;
    }
  );

  transformed = transformed.replace(
    /export\s+const\s+(\w+)/g,
    (_, name) => {
      exportedNames.push(name);
      return `const ${name}`;
    }
  );

  const exportLines = exportedNames.map((name) => `  exports.${name} = ${name};`).join("\n");
  return `  __modules["${moduleKey}"] = function (exports) {\n${transformed}\n${exportLines}\n  };`;
}

const TEMPLATE_SET_DIRS = {
  duolingo: "templates",
  classic: "templates/classic",
};

function buildTemplatesObjectFromDir(relativeDir) {
  const embedded = {};
  for (const templateName of Object.keys(TEMPLATE_PIECE_MAP)) {
    const filePath = path.join(ROOT_DIR, relativeDir, `${templateName}.png`);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const base64 = fs.readFileSync(filePath).toString("base64");
    embedded[templateName] = `data:image/png;base64,${base64}`;
  }
  return embedded;
}

function buildEmbeddedTemplateSets() {
  return Object.fromEntries(
    Object.entries(TEMPLATE_SET_DIRS).map(([setName, dir]) => [
      setName,
      buildTemplatesObjectFromDir(dir),
    ])
  );
}

const APP_VERSION_PLACEHOLDER = "<!-- APP_VERSION -->";

function readAppVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  return pkg.version;
}

export function buildSingleFileHtml() {
  const htmlTemplate = fs.readFileSync(
    path.join(ROOT_DIR, "src/ui/index.template.html"),
    "utf8"
  );
  const css = fs.readFileSync(path.join(ROOT_DIR, "src/ui/styles.css"), "utf8");
  const appVersion = readAppVersion();
  const embeddedTemplateSets = buildEmbeddedTemplateSets();

  const wrappedModules = MODULE_PATHS.map((moduleKey) => {
    const source = fs.readFileSync(path.join(ROOT_DIR, moduleKey), "utf8");
    return transpileModuleForBundle(moduleKey, source);
  }).join("\n\n");

  const bundleScript = [
    "<script>",
    "(function () {",
    `  globalThis.EMBEDDED_TEMPLATE_SETS = ${JSON.stringify(embeddedTemplateSets, null, 2)};`,
    "  globalThis.EMBEDDED_TEMPLATES = globalThis.EMBEDDED_TEMPLATE_SETS.duolingo;",
    "  const __modules = Object.create(null);",
    "  const __cache = Object.create(null);",
    "  function __require(id) {",
    "    if (!__cache[id]) {",
    "      const exports = {};",
    "      __cache[id] = exports;",
    "      __modules[id](exports);",
    "    }",
    "    return __cache[id];",
    "  }",
    wrappedModules,
    '  __require("src/ui/app.js");',
    "})();",
    "</script>",
  ].join("\n");

  return htmlTemplate
    .replace("<!-- INLINE_STYLES -->", `<style>\n${css}\n    </style>`)
    .replace("<!-- INLINE_SCRIPT -->", bundleScript)
    .replaceAll(APP_VERSION_PLACEHOLDER, appVersion);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const outputPath = path.join(ROOT_DIR, "index.html");
  fs.writeFileSync(outputPath, buildSingleFileHtml(), "utf8");
  console.log(`Built single-file HTML: ${outputPath}`);
}
