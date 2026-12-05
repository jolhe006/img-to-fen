# FEN esperados de las capturas de prueba

Verificados contra `reference/chess_screenshot_to_fen.py` el 2026-12-02. Tu implementación en JavaScript debe dar exactamente estos FEN.

| Captura | Orientación | Tema | FEN esperado |
|---|---|---|---|
| `Screenshot_20261122-192506_Duolingo_1_irfj.png` | Blancas abajo | Azul | `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1` |
| `Screenshot_20261122-194143_Duolingo_3_mlc9.png` | Negras abajo | Azul | `3r4/2k1pp1p/pN4p1/B6n/3P4/7P/PP3PP1/R4RK1 w - - 0 1` |
| `Screenshot_20261122-200708_Duolingo_4_sy4g.png` | Blancas abajo | Azul | `r4rk1/pq3ppp/4p3/7N/4P3/2b2P2/P4P1P/5RK1 w - - 0 1` |
| `Screenshot_20261123-024055_Duolingo_6_dcoh.png` | Negras abajo | Vino | `8/1p1k1ppp/pBrbpn2/3p4/8/2PP1N2/PP3PPP/R4RK1 w - - 0 1` |
| `Screenshot_20261123-024433_Duolingo_7_fd28.png` | Negras abajo | Vino | `8/7p/p2k1p2/3p2p1/3P4/2P4P/P3RPPK/8 w - - 0 1` |
| `Screenshot_20261123-024433_Duolingo_10_5yj5.png` | Negras abajo | Vino | `8/7p/p2k1p2/3p2p1/3P4/2P4P/P3RPPK/8 w - - 0 1` |
| `Screenshot_20261123-024320_Duolingo_9_pyr3.png` | Negras abajo | Vino | `8/5ppp/p2k4/3pR3/3P4/2P4P/P4PP1/6K1 w - - 0 1` |

Nota sobre `_9_pyr3`: el script entrega tal cual `.../2r4P/...` y marca la casilla como dudosa (un peón blanco en casilla resaltada que lee como torre). El FEN correcto, con el peón, es el de la tabla (`2P4P`). Es el caso que prueba el manejo de casillas dudosas.
