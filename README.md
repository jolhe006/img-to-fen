# img-to-fen

PWA 100% cliente (sin backend) que convierte una captura o foto de un tablero de ajedrez en notación **FEN** o **PGN**.

## Objetivo

Permitir a cualquier usuario subir, pegar o capturar una imagen de un tablero de ajedrez (2D o foto real), reconocer la posición directamente en el navegador, corregir posibles ambigüedades de forma rápida y exportar el resultado en FEN o PGN — funcionando incluso sin conexión.

## Principios

- **Sin backend**: todo el procesamiento de imagen, lógica de ajedrez y exportación ocurre localmente en el navegador.
- **Desarrollo iterativo (XP)**: una historia de usuario por iteración, empezando por el menor riesgo hacia el mayor riesgo técnico.
- **TDD estricto**: tests antes que implementación en cada historia.
- **Lógica de ajedrez pura**: funciones pequeñas, puras y desacopladas de la UI y del procesamiento de imagen.
- **Sin dependencias injustificadas**: plataforma web estándar primero; cualquier librería o modelo externo requiere justificación explícita.

## Estructura del repositorio

```text
.
├── AGENTS.md         # Reglas de trabajo para agentes y colaboradores
├── README.md         # Objetivo y visión del proyecto
├── src/
│   ├── chess/        # Lógica pura de ajedrez (tablero, FEN, PGN, validación)
│   ├── vision/       # Procesamiento de imagen y reconocimiento de tablero/piezas
│   └── ui/           # Interfaz web, editor manual y capacidades PWA
└── tests/            # Suite de tests (escritos antes de la implementación)
```
