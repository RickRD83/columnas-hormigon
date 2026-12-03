# Historial de cambios

## 2026-12-03 — Segunda etapa, revisión local

- Se validan campos, dominios físicos, enteros, geometría y valores no finitos antes del análisis. Un error de entrada retira los resultados anteriores.
- La búsqueda de secciones recorre la malla permitida con descartes por capacidad y cuantía. Compara los cuatro criterios de optimización y distingue soluciones verificadas, provisionales y búsquedas sin solución.
- La separación central usa el menor diámetro longitudinal. El detallado distingue NEC, ACI especial y ACI ordinario, concreta el apoyo de las ramas y calcula el paso real del alzado.
- Se evalúan ambos planos de esbeltez con estados propios. Se revisaron la convención de curvatura, la amplificación, los grados de acero, las longitudes a compresión y el alcance del empalme sísmico.
- Se corrigieron el clic en una alternativa después de editar un campo, el arrastre de restricciones entre presets y la conservación de datos de cálculo al cambiar de programa.
- Se conservan las capacidades de las dos secciones de referencia. Se añadieron regresiones, un recorrido reproducible de Chrome y las guías de validación y mantenimiento. [Resultados](VALIDACION.md)
