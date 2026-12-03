# Columnas de hormigón armado

Calculadoras académicas de flexocompresión uniaxial y detallado en unidades SI. [Abrir el programa en el navegador](https://rickrd83.github.io/columnas-hormigon/).

Para usarlo sin conexión, abre una página HTML desde esta carpeta y conserva a su lado `columnas_motor.js`.

| Página | Uso |
|---|---|
| [Diseño por ábacos](columnas_diseno.html) | Predimensionar con Pu y Mu, comparar armados comerciales, comprobar una sección manual y obtener su memoria y alzado. |
| [Modo Examen](columnas_examen.html) | Resolver un ejercicio por pasos, escoger módulos e inspeccionar compatibilidad y tabla de interacción. |
| [Diseño Integral](columnas_completo.html) | Mayorar PD y PL, seguir el desarrollo y comparar resistencia con estribos o espiral. |

El modo transversal se selecciona en Diseño por Ábacos. Un estado **Pendiente de evaluación** identifica datos o análisis necesarios para concluir. Las hipótesis de estabilidad y el alcance por norma están en el manual técnico.

- [Manual de usuario](manual_usuario.html)
- [Manual de cálculo y ejercicios](manual_ejercicios.html)
- [Manual técnico y decisiones de diseño](PAUTAS_COLUMNAS.md)
- [Validación y tabla de hallazgos](VALIDACION.md)
- [Historial de cambios](CHANGELOG.md)
- [Guía para agentes](AGENTS.md)

Para comprobar el motor ejecuta `node tests/etapa2.js`. Para la suite completa abre [las regresiones](tests_regresion.html) en un navegador. Los comandos de comprobación de la interfaz y su evidencia están en el [manual de validación](VALIDACION.md).
