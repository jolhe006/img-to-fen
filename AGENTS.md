# AGENTS.md

Reglas obligatorias para trabajar en este repositorio.

## Flujo de iteración (XP)

1. **Una historia por iteración**: implementar únicamente la historia aprobada en curso. No mezclar trabajo de historias futuras.
2. **TDD estricto**: escribir los tests que definan el comportamiento esperado y verlos fallar (**rojo**) antes de escribir la implementación que los hace pasar (**verde**), seguido de refactorización si aporta claridad.
3. **Cierre en verde y commit**: una iteración solo termina cuando toda la suite de tests pasa en verde y los cambios quedan en un commit atómico y descriptivo.

## Reglas de diseño

- **Lógica de ajedrez pura (`src/chess/`)**: escribir toda la lógica de ajedrez como funciones puras, pequeñas y deterministas, sin estado global mutable, sin I/O y sin dependencias del DOM.
- **Separación de capas**: mantener `src/chess/` (reglas y formatos), `src/vision/` (análisis de imagen) y `src/ui/` (interfaz y PWA) desacoplados mediante estructuras de datos simples.
- **100% cliente**: toda la funcionalidad corre en el navegador sin backend ni llamadas a servicios externos.

## Política de dependencias

- **Plataforma estándar primero**: usar JavaScript/HTML/CSS y APIs estándar del navegador y del runtime de tests por defecto.
- **Ningún framework ni dependencia sin justificación previa**: antes de añadir cualquier paquete, librería o modelo externo, documentar qué problema concreto resuelve, por qué la plataforma estándar no basta y obtener aprobación explícita.

## Clean Code

- **Nombres claros**: usar nombres que digan qué hace la cosa, sin abreviaturas crípticas.
- **Funciones pequeñas**: una sola responsabilidad por función, máximo ~30 líneas.
- **Sin números mágicos**: colores de casilla, umbrales y tamaños van como constantes con nombre al inicio del módulo.
- **Sin duplicación**: si algo se repite dos veces, se extrae a la tercera.
- **Errores visibles y accionables**: mostrar los errores al usuario con un mensaje accionable; nunca tragarlos en silencio.
- **Comentarios con propósito**: comentar solo para explicar un *porqué* no obvio, nunca el *qué*.

