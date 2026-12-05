# Imagen a FEN y PGN (`img-to-fen`)

PWA 100% cliente (sin backend y sin dependencias externas) que convierte una captura de un tablero de ajedrez en notación **FEN** o **PGN**, lista para analizar en Lichess incluso sin conexión a internet.

## URL pública y despliegue (HTTPS)

> **Estado del despliegue:** listo para publicar como sitio estático en la raíz del repositorio (`index.html`, `manifest.webmanifest`, `sw.js`, `icons/` y `.nojekyll`). Este entorno local no tiene credenciales de hosting configuradas, así que la URL pública quedará activa en cuanto subas el repo:
>
> - **GitHub Pages:** sube el repositorio a GitHub y activa **Settings → Pages → Deploy from a branch (`master`, carpeta `/root`)**. La URL quedará en `https://<tu-usuario>.github.io/img-to-fen/`.
> - **Netlify / Cloudflare Pages / Vercel:** arrastra la carpeta raíz del repo (o conecta el repositorio sin comando de build, usando `/` como directorio público).

## Cómo instalar la PWA en el teléfono

La instalación como app requiere abrir la página desde la **URL alojada por HTTPS** (no funciona desde el archivo `index.html` descargado y abierto con `file://`):

- **Android (Chrome / Edge):** abre la URL HTTPS y pulsa **"Instalar app"** en la tarjeta *"Instálala como app"* al final de la página (o en el menú `⋮` → *Instalar aplicación*).
- **iOS (Safari):** abre la URL HTTPS, toca el botón **Compartir** y elige **Añadir a pantalla de inicio**.

Una vez instalada, abre en modo `standalone` (sin barra del navegador) y el Service Worker (`sw.js`) cachea la página, el manifest y los iconos para convertir capturas **sin conexión a internet**.

### Uso sin servidor (archivo único descargado)

[index.html](index.html) incrusta todo el CSS, el JavaScript y las 12 plantillas en base64. Puedes descargarlo y abrirlo directamente desde el disco (`file://`) sin servidor y sin internet para convertir capturas localmente (sin instalación PWA).

## Cómo añadir la plantilla de una pieza nueva

Si aparece un estilo de pieza distinto o una variante nueva:

1. Recorta la pieza centrada desde una captura real a **`104×104` píxeles** en formato PNG y guárdala en `templates/` con el formato `<color>_<pieza>.png` (por ejemplo `white_knight.png` o `black_bishop.png`).
2. Verifica o añade la correspondencia nombre → letra FEN en `TEMPLATE_PIECE_MAP` dentro de [src/vision/classifyBoard.js](src/vision/classifyBoard.js).
3. Regenera el archivo único autocontenido (incrusta la plantilla en base64 dentro de `index.html`):
   ```bash
   npm run build
   ```
4. Ejecuta la suite de tests para confirmar que no hay regresiones:
   ```bash
   npm test
   ```

Si falta alguna plantilla, la app no inventa la pieza: la marca como dudosa (`?`) y te permite corregirla tocando la casilla en el tablero.

## Limitaciones conocidas

- **Una foto no da la historia de la partida:** a partir de una sola captura solo se conoce la posición actual, no las jugadas anteriores. Por eso el PGN generado es un PGN de posición inicial (`[SetUp "1"]` y `[FEN "..."]`, sin lista de movimientos).
- **Enroque, peón al paso y contadores:** estos datos no son visibles en una imagen, así que siempre se exportan como `"- - 0 1"`.
- **Temas soportados:** la detección automática está calibrada para los dos temas de tablero de la app de referencia (azul oscuro y vino oscuro). Otros temas o fotos con perspectiva requerirán añadir sus colores de casilla en `src/vision/detectBoard.js` y sus plantillas en `templates/`.
- **Instalación PWA:** solo disponible desde HTTPS (o `localhost`), no desde `file://`.

## Desarrollo y mantenimiento

Requisitos: **Node.js 20+** (probado en Node 24, sin `npm install` necesario: cero dependencias externas).

```bash
# Correr toda la suite de tests unitarios y de fixtures (node:test nativo)
npm test

# Reconstruir el archivo único autocontenido index.html desde src/ y templates/
npm run build
```

## Estructura del repositorio

```text
.
├── AGENTS.md                   # Reglas de trabajo XP, TDD y Clean Code
├── README.md                   # Documentación de uso, mantenimiento y despliegue
├── index.html                  # Archivo único autocontenido (generado por npm run build)
├── manifest.webmanifest        # Manifiesto PWA
├── sw.js                       # Service Worker cache-first (solo mismo origen)
├── icons/                      # Iconos PWA (180 iOS, 192, 512 y 512 maskable)
├── scripts/
│   └── buildSingleFile.mjs     # Empaquetador sin dependencias (CSS + JS + plantillas base64)
├── src/
│   ├── chess/chessCore.js      # Lógica pura de ajedrez (FEN, PGN, orientación, turno, Lichess)
│   ├── vision/                 # Detección de tablero (detectBoard.js) y clasificación (classifyBoard.js)
│   └── ui/                     # Plantilla HTML, estilos, lógica UI, persistencia, pestaña Lichess y PWA
├── templates/                  # 12 plantillas PNG 104×104
├── fixtures/                   # 7 capturas de prueba + EXPECTED_FEN.md
└── tests/                      # Suite completa en node:test
```
