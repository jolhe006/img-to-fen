# Captura de ajedrez → FEN y PGN

Script en Python, sin IA y sin internet: detecta el tablero en una
captura como la que compartiste, clasifica las piezas por plantillas
y genera el FEN y un PGN de posición inicial.

## Uso

```bash
pip install pillow numpy   # python-chess es opcional, solo para detectar el turno
python chess_screenshot_to_fen.py captura.png
python chess_screenshot_to_fen.py captura.png -o partida.pgn
python chess_screenshot_to_fen.py captura.png --orientation white-bottom
```

Con tu captura original, probado, da exactamente:

```
6k1/p4p1p/3Q4/4r3/8/2r1q3/PP1R2PP/2K4R w - - 0 1
```

Cada conversión tarda ~0,5 s: el gris de cada casilla se calcula una sola vez, las piezas bien centradas se aceptan sin buscar desplazamiento, y la búsqueda gruesa va a media resolución.

El script conoce dos temas de tablero (azul oscuro y vino oscuro) y ajusta el umbral de pieza por tema y por casilla, para que las piezas negras oscuras y las casillas resaltadas por el último movimiento se lean bien.

También funciona si la captura viene a la mitad de resolución.

## Qué genera

- **FEN completo**: posición + turno (auto: si un rey está en jaque,
  ese mueve) + `- - 0 1`. Enroque y peón al paso no se ven en la foto.
- **PGN**: solo la posición inicial, con `[SetUp "1"]` y `[FEN "..."]`,
  sin jugadas.

## El límite del PGN, en serio

Una sola foto solo da la posición actual, no la historia. Un PGN
completo necesita la lista de jugadas desde el inicio. Este script
no puede inventarla. Lo que sí puedes hacer: pegar el FEN en
Lichess → Análisis / chess.com → Análisis, jugar desde ahí y
exportar el PGN completo desde esa posición.

## Piezas que conoce

Plantillas en `templates/`, las 12 piezas: torre, caballo, alfil,
rey, dama y peón, en blanco y negro. Las de caballo y alfil se
sacaron de una captura de Duolingo en posición inicial
(2026-11-22), que el script también mapea perfecto:
`rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1`.

Si en otra captura aparece una pieza con otro estilo, el script
la marca `?` en el tablero y avisa en qué casilla. Para añadirla:

1. Recorta la pieza centrada, 104×104 px, y guárdala como
   `templates/black_knight.png`, `white_bishop.png`, etc.
2. Añade su letra al diccionario `TEMPLATES` del script
   (`"black_knight": "n"`, `"white_bishop": "B"`, …).

## Orientación

Por defecto `--orientation black-bottom`: tus piezas (negras) abajo,
como en tu captura. Con `--orientation white-bottom` el tablero se
lee al revés (blancas abajo, el FEN sale rotado 180°).

El script está calibrado para esta app/tema (casillas
`(20,31,37)` y `(35,52,59)`). En otra app con otros colores o
piezas, habría que recalibrar colores y plantillas.
