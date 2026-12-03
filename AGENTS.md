# Guía de mantenimiento

## Antes de editar

1. Revisa `git status --short --branch`, las diferencias locales y los archivos sin seguimiento. El proyecto incluye trabajo previo de Antigravity. Usa la copia de trabajo como línea base y conserva los cambios ajenos a la tarea.
2. Lee [README](README.md), [pautas técnicas](PAUTAS_COLUMNAS.md), [manual de cálculo](manual_ejercicios.html), [manual de usuario](manual_usuario.html) e [informe de validación](VALIDACION.md). Consulta el [historial](CHANGELOG.md) para identificar qué comportamiento cambió y por qué.
3. Ejecuta las pruebas relevantes antes de modificar los cálculos. Usa `Taller_MB.pdf` para reproducir el ejercicio. Contrasta cada criterio con la norma y la edición citadas.

## Cálculo e interfaz

- Mantén la suite offline. El motor compartido está en `columnas_motor.js`. El modelo usa mm, mm², MPa, kN y kN·m. Las cuantías se pasan al motor como fracciones y se introducen en Diseño por Ábacos como porcentajes.
- Mantén separadas la resistencia de la sección, la estabilidad del elemento y la revisión del pórtico. Al añadir una condición, identifica su modo normativo, datos exigidos y estado si faltan.
- Valida antes de construir capas, recorrer candidatos o generar cotas. Un valor obligatorio vacío y un cero físicamente válido requieren tratamientos distintos. Comprueba los caminos de entrada directa, barra rápida, preset y URL.
- Trabaja con magnitudes sin redondear. Los límites, el paso adoptado y la geometría dibujada deben proceder del mismo resultado. Conserva los puntos y aproximaciones docentes identificados en las dos calculadoras de aula.
- Las navegaciones de ida y vuelta, ayuda contextual, impresión selectiva, navegación por botones y visualización móvil son parte de los recorridos existentes.

## Verificación y entrega

Ejecuta `node tests/etapa2.js` y la suite offline [tests_regresion.html](tests_regresion.html). Las pruebas de navegador se ejecutan con `node tests/interfaz.cjs` en un entorno con Playwright y Chrome. Pasar un directorio de salida guarda las evidencias. Incluye un caso que falle antes de cada corrección numérica y verifica capturas, cotas y textos si cambió la presentación.

Actualiza la documentación que corresponda y registra las limitaciones observadas. La entrada pública de GitHub Pages es `index.html` y abre el modo Diseño Automático.
