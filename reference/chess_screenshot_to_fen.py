#!/usr/bin/env python3
"""
Captura de ajedrez -> FEN (+ PGN de posicion inicial)

Uso:
    python chess_screenshot_to_fen.py captura.png
    python chess_screenshot_to_fen.py captura.png --orientation black-bottom --turn auto
    python chess_screenshot_to_fen.py captura.png --orientation white-bottom --turn w -o salida.pgn

Como funciona (sin IA, solo vision por plantillas):
  1. Detecta el tablero buscando las casillas de esta app:
     oscura (20,31,37) y clara (35,52,59). El tablero ocupa todo el
     ancho de la captura en este juego.
  2. Divide el tablero en 8x8.
  3. En cada casilla, los pixeles de pieza son mucho mas claros que
     el tablero (umbral de brillo > 75). Si casi no hay, casilla vacia.
  4. El color (blanca/negra) sale del brillo medio de la pieza.
  5. El tipo (torre/rey/dama/peon) sale comparando la silueta de la
     pieza con las plantillas de templates/ (recortadas de una captura
     real de esta misma app). Si ninguna plantilla se parece lo
     suficiente, la casilla queda como '?' para revisarla a mano.

Limitaciones honestas:
  - Solo conoce las 8 piezas que aparecen en la captura original:
    torre, rey, dama y peon, en blanco y negro. NO hay plantilla de
    caballo ni de alfil, porque en esa partida no habia ninguno.
    Si en otra captura aparece un caballo/alfil, el script lo marca
    '?' y hay que anadir su plantilla a templates/ (un recorte de
    104x104 centrado en la pieza, nombre black_knight.png, etc.)
    y anadirlo al diccionario TEMPLATES de abajo.
  - Una sola foto solo da la posicion actual, no la historia de la
    partida. Por eso el PGN que genera es un PGN de posicion inicial
    ([SetUp "1"] + [FEN "..."], sin jugadas). Para un PGN completo
    habria que ir acumulando las jugadas foto a foto, o jugarlas
    desde esa posicion en Lichess / chess.com y exportar alli.
  - Enroque, peon al paso y contadores no se ven en la foto: van
    como "- - 0 1".
"""
import argparse
import sys
from datetime import date
from pathlib import Path

import numpy as np
from PIL import Image

# Colores de casilla de esta app, medidos en las capturas.
# Tema 1 (azul oscuro, capturas de nov 2026) y tema 2 (vino oscuro,
# captura 2026-11-23): mismo juego, otra piel del tablero.
# El tercer valor es el umbral de brillo para separar pieza de
# casilla: en el tema 2 las piezas negras son mas oscuras (brillo
# ~65-75) y con el umbral 75 solo quedaban los bordes claros y el
# resto salia '?'; con 55 se leen todas bien. En el tema 1 el
# umbral 55 no sirve: la casilla resaltada tiene brillo ~80 y
# contaria como pieza.
THEMES = [
    (np.array([20, 31, 37], dtype=float), np.array([35, 52, 59], dtype=float), 75),
    (np.array([37, 22, 25], dtype=float), np.array([49, 37, 41], dtype=float), 55),
]

TEMPLATES = {
    # nombre plantilla -> letra FEN
    "white_rook": "R",
    "white_king": "K",
    "white_queen": "Q",
    "white_pawn": "P",
    "black_rook": "r",
    "black_king": "k",
    "black_queen": "q",
    "black_pawn": "p",
    "black_knight": "n",
    "black_bishop": "b",
    "white_knight": "N",
    "white_bishop": "B",
}


def piece_mask(arr, thresh=75):
    """Mascara binaria de 'hay pieza': brillo medio > thresh.
    El tablero esta entre 20 y 59, las piezas entre ~65 y ~200
    (en el tema 2 las negras bajan hasta ~65)."""
    brightness = arr.mean(axis=2)
    return brightness > thresh


def gray_masked(centre, thresh=75):
    """Brillo de la pieza, fondo a 0. Asi la comparacion ignora si la
    casilla es clara u oscura y se fija en la pieza en si."""
    bright = centre.mean(axis=2)
    mask = bright > thresh
    gray = bright.copy()
    gray[~mask] = 0
    return gray


def template_grays(templates_dir, thresh=75):
    grays = {}
    for name, letter in TEMPLATES.items():
        path = Path(templates_dir) / f"{name}.png"
        if not path.exists():
            continue
        im = Image.open(path).convert("RGB")
        # Recorte central 72x72: ahi esta la pieza, fuera queda tablero.
        w, h = im.size
        cx, cy = w // 2, h // 2
        crop = np.asarray(im.crop((cx - 36, cy - 36, cx + 36, cy + 36)))
        grays[letter] = gray_masked(crop.astype(float), thresh)
    return grays


def detect_board(img):
    """Devuelve (left, top, square, thresh) del tablero. Prueba cada
    tema (color de casillas) hasta que uno encaje; thresh es el umbral
    de brillo de ese tema para separar pieza de casilla."""
    arr = np.asarray(img.convert("RGB")).astype(float)
    h, w, _ = arr.shape
    rows = None
    thresh = THEMES[0][2]
    for dark_sq, light_sq, theme_thresh in THEMES:
        # Distancia a alguno de los dos colores de casilla.
        d_dark = np.sqrt(((arr - dark_sq) ** 2).sum(axis=2))
        d_light = np.sqrt(((arr - light_sq) ** 2).sum(axis=2))
        is_dark = d_dark < 25
        is_light = d_light < 25
        # Una fila de tablero tiene ~50% casillas oscuras y ~50% claras.
        # El fondo de la app es oscuro uniforme: sin casillas claras,
        # asi que no lo confundimos con tablero.
        row_dark = is_dark.mean(axis=1)
        row_light = is_light.mean(axis=1)
        # Umbral 0.15, no 0.3: en capturas tipo Duolingo las piezas son
        # grandes y tapan gran parte de la casilla, asi que en las filas
        # con piezas solo queda ~20% de cada color visible. El fondo
        # fuera del tablero es oscuro uniforme (sin casillas claras),
        # asi que sigue sin confundirse.
        rows = np.where((row_dark > 0.15) & (row_light > 0.15))[0]
        if len(rows) >= 100:
            thresh = theme_thresh
            break
    if rows is None or len(rows) < 100:
        raise SystemExit(
            "No detecte el tablero: no encontre filas con los colores "
            "de casilla de ninguno de los temas conocidos. Revisa que "
            "la captura sea de la misma app/tema."
        )
    # El segmento contiguo mas largo: el tablero. Filas sueltas
    # (barra de estado, avatar) no cuentan.
    segments, start, prev = [], int(rows[0]), int(rows[0])
    for r in rows[1:]:
        r = int(r)
        if r - prev > 5:
            segments.append((start, prev))
            start = r
        prev = r
    segments.append((start, prev))
    top, bottom = max(segments, key=lambda s: s[1] - s[0])
    # En esta app el tablero ocupa todo el ancho.
    square = w / 8.0
    # Ajustar top/bottom al multiplo de casilla mas cercano.
    board_h = bottom - top + 1
    square_y = board_h / 8.0
    # Usar el tamano medio; si difiere mucho del ancho, avisar.
    if abs(square_y - square) > 6:
        print(
            f"Aviso: casilla vertical {square_y:.1f}px vs horizontal "
            f"{square:.1f}px; uso la horizontal.",
            file=sys.stderr,
        )
    return 0, top, square, thresh


def classify_board(img, templates_dir):
    left, top, sq, thresh = detect_board(img)
    arr = np.asarray(img.convert("RGB")).astype(float)
    templates = template_grays(templates_dir, thresh)
    templates_half = {l: g[::2, ::2] for l, g in templates.items()}
    board = []  # board[screen_row][screen_col] = letra FEN o '.' o '?'
    low_confidence = []
    for r in range(8):
        row = []
        for c in range(8):
            x0 = int(round(left + c * sq))
            y0 = int(round(top + r * sq))
            x1 = int(round(left + (c + 1) * sq))
            y1 = int(round(top + (r + 1) * sq))
            cell = arr[y0:y1, x0:x1]
            if cell.size == 0:
                row.append(".")
                continue
            # Normalizar la casilla a 104x104 (tamano de las plantillas):
            # asi el script funciona aunque la captura venga a otra
            # resolucion o recortada.
            cell = np.asarray(
                Image.fromarray(cell.astype(np.uint8)).resize((104, 104))
            ).astype(float)
            ch, cw = cell.shape[0], cell.shape[1]
            centre = cell[ch // 2 - 36 : ch // 2 + 36, cw // 2 - 36 : cw // 2 + 36]
            # Si la casilla esta resaltada (ultimo movimiento), el fondo
            # mismo supera el umbral y contaminaria la comparacion: se
            # sube el umbral local por encima del fondo, medido en las
            # esquinas de la casilla (ahi casi nunca llega la pieza).
            # Percentil 25, no mediana: estima el fondo aunque hasta
            # un 75% de los pixeles de esquina sean de la pieza.
            corners = np.concatenate([
                cell[:10, :10].reshape(-1, 3),
                cell[:10, -10:].reshape(-1, 3),
                cell[-10:, :10].reshape(-1, 3),
                cell[-10:, -10:].reshape(-1, 3),
            ])
            bg_bright = float(np.percentile(corners.mean(axis=1), 25))
            local_thresh = thresh
            if bg_bright > thresh:
                local_thresh = bg_bright + 15
            mask = piece_mask(centre, local_thresh)
            frac = mask.mean()
            if frac < 0.03:
                row.append(".")
                continue
            bright = centre.mean(axis=2)[mask]
            is_white = bright.mean() > 150
            candidates = [l for l in templates if l.isupper() == is_white]
            # Comparar en grises (pieza, fondo a 0), probando
            # desplazamientos: la pieza no siempre esta centrada en
            # su casilla (en la captura original el rey negro esta
            # ~16 px por debajo del centro). Busqueda en dos pasos:
            # gruesa +-16 px y fina alrededor del mejor. Sin esto,
            # dama y rey se confunden, y el rey negro salia como
            # caballo al anadir la plantilla de caballo.
            # Para ir rapido: el gris de la casilla se calcula una
            # sola vez y cada desplazamiento solo recorta ese gris
            # (antes se recalculaba en cada comparacion); primero se
            # prueba el centro (la mayoria de las piezas estan
            # centradas) y si el mejor ya es bueno, no se busca mas;
            # si no, la gruesa va a media resolucion (4x mas barata
            # por evaluacion) y la fina solo para los 2 mejores.
            gray_cell = gray_masked(cell, local_thresh)
            gray_half = gray_cell[::2, ::2]
            hh, hw = gray_half.shape[0], gray_half.shape[1]

            def mse_at(tmpl, dx, dy):
                shifted = gray_cell[
                    ch // 2 - 36 + dy : ch // 2 + 36 + dy,
                    cw // 2 - 36 + dx : cw // 2 + 36 + dx,
                ]
                if shifted.shape != (72, 72):
                    return float("inf")
                return ((shifted - tmpl) ** 2).mean()

            def mse_half(tmpl_half, dx, dy):
                # dx, dy en pixeles de media resolucion (x2 = full-res)
                shifted = gray_half[
                    hh // 2 - 18 + dy : hh // 2 + 18 + dy,
                    hw // 2 - 18 + dx : hw // 2 + 18 + dx,
                ]
                if shifted.shape != (36, 36):
                    return float("inf")
                return ((shifted - tmpl_half) ** 2).mean()

            centre_scores = sorted(
                (mse_at(templates[letter], 0, 0), letter) for letter in candidates
            )
            best_mse, best_letter = centre_scores[0]
            second_mse = (
                centre_scores[1][0] if len(centre_scores) > 1 else float("inf")
            )
            if best_mse >= 600:
                coarse = []
                for letter in candidates:
                    tmpl_half = templates_half[letter]
                    best_c, bx, by = float("inf"), 0, 0
                    for dy in range(-8, 9, 4):
                        for dx in range(-8, 9, 4):
                            m = mse_half(tmpl_half, dx, dy)
                            if m < best_c:
                                best_c, bx, by = m, dx, dy
                    coarse.append((best_c, letter, bx * 2, by * 2))
                coarse.sort()
                refined = []
                for _, letter, bx, by in coarse[:2]:
                    best_f = float("inf")
                    for dy in range(by - 4, by + 5, 2):
                        for dx in range(bx - 4, bx + 5, 2):
                            m = mse_at(templates[letter], dx, dy)
                            if m < best_f:
                                best_f = m
                    refined.append((best_f, letter))
                refined.sort()
                best_mse, best_letter = refined[0]
                second_mse = refined[1][0] if len(refined) > 1 else float("inf")
            if best_mse > 4000:
                row.append("?")
                low_confidence.append((r, c, best_letter, round(float(best_mse), 1)))
            elif second_mse < best_mse * 1.25:
                # Llamada cerrada entre dos piezas (p. ej. dama en
                # casilla resaltada por el ultimo movimiento): se queda
                # la mejor, pero se avisa para revisarla a mano.
                row.append(best_letter)
                low_confidence.append((r, c, best_letter, round(float(best_mse), 1)))
            else:
                row.append(best_letter)
        board.append(row)
    return board, low_confidence


def board_to_fen_placement(board, orientation):
    """board es en coordenadas de pantalla (fila 0 = arriba).
    black-bottom: arriba = fila 1, izquierda = columna h (como en la
    captura: negras abajo). white-bottom: arriba = fila 8, izquierda = a."""
    ranks = []
    if orientation == "black-bottom":
        # fila de pantalla 7 (abajo) = fila 8, fila 0 (arriba) = fila 1
        for screen_row in range(7, -1, -1):
            # columna de pantalla 0 (izquierda) = columna h
            rank = [board[screen_row][7 - c] for c in range(8)]
            ranks.append(rank)
    else:
        for screen_row in range(8):
            ranks.append(list(board[screen_row]))
    parts = []
    for rank in ranks:
        empty = 0
        out = ""
        for p in rank:
            if p == ".":
                empty += 1
            else:
                if empty:
                    out += str(empty)
                    empty = 0
                out += p
        if empty:
            out += str(empty)
        parts.append(out)
    return "/".join(parts)


def detect_turn(placement):
    """Si un rey esta en jaque, ese es el turno. Si no, 'w' por defecto.
    Usa python-chess si esta instalado; si no, devuelve 'w'."""
    try:
        import chess

        for turn in ("w", "b"):
            b = chess.Board(f"{placement} {turn} - - 0 1")
            if b.is_check():
                return turn
    except Exception:
        pass
    return "w"


def main():
    ap = argparse.ArgumentParser(description="Captura de ajedrez -> FEN y PGN")
    ap.add_argument("image", help="captura PNG/JPG del tablero")
    ap.add_argument(
        "--orientation",
        choices=["black-bottom", "white-bottom"],
        default="black-bottom",
        help="black-bottom: tus piezas (negras) abajo, como en la captura "
        "original. white-bottom: blancas abajo (tablero normal).",
    )
    ap.add_argument(
        "--turn",
        choices=["w", "b", "auto"],
        default="auto",
        help="quien mueve. auto: si un rey esta en jaque, ese mueve.",
    )
    ap.add_argument(
        "--templates",
        default=str(Path(__file__).parent / "templates"),
        help="carpeta con las plantillas de piezas",
    )
    ap.add_argument("-o", "--output", help="guardar el PGN en este archivo")
    args = ap.parse_args()

    img = Image.open(args.image)
    board, low = classify_board(img, args.templates)
    if low:
        print("Aviso: casillas para revisar a mano:", file=sys.stderr)
        for r, c, letter, score in low:
            print(
                f"  pantalla fila {r+1} col {c+1}: mejor {letter} "
                f"({score}); revisala a mano.",
                file=sys.stderr,
            )
    placement = board_to_fen_placement(board, args.orientation)
    turn = detect_turn(placement) if args.turn == "auto" else args.turn
    fen = f"{placement} {turn} - - 0 1"

    print("Tablero (desde arriba de la pantalla):")
    for row in board:
        print(" ".join(row))
    print()
    print("FEN:")
    print(fen)
    print()
    pgn = (
        '[Event "Partida desde captura"]\n'
        '[Site "?"]\n'
        f'[Date "{date.today().isoformat().replace("-", ".")}"]\n'
        '[White "?"]\n'
        '[Black "?"]\n'
        '[Result "*"]\n'
        '[SetUp "1"]\n'
        f'[FEN "{fen}"]\n'
        "\n*\n"
    )
    print("PGN (posicion inicial, sin jugadas: una foto no da la historia):")
    print(pgn)
    if args.output:
        Path(args.output).write_text(pgn, encoding="utf-8")
        print(f"PGN guardado en {args.output}")


if __name__ == "__main__":
    main()
