# Pautas Técnicas — Diseño y Verificación de Columnas de Hormigón Armado (NEC-2015 / ACI 318-25)

Manual técnico de las calculadoras offline. Las tres páginas de cálculo cargan el archivo local `columnas_motor.js`. La memoria metodológica está en `manual_ejercicios.html`.
- **`columnas_examen.html`** — Modo Taller / Lección / Examen (verificación rápida y módulos activables).
- **`columnas_completo.html`** — Modo Diseño Integral (desde cargas de servicio $P_D, P_L$ hasta detallado y esbeltez, con soporte para estribos y espirales).
- **`columnas_diseno.html`** — Diseño automático, verificación manual, alzado y memoria de cálculo.
- **`manual_usuario.html`** — Manual de Usuario de las calculadoras (modo lectura `Read`, acceso directo y retorno inteligente `?from=examen|completo`).
- **`manual_ejercicios.html`** — Manual Metodológico con diccionario completo de símbolos, pasos en orden de cuaderno e interpretación de diagramas, conectado mediante anclas directas desde las ventanas flotantes de ayuda contextual.

Basado en *Diseño Básico de Elementos de Hormigón Armado* de M. Zárate Encalada, la norma ecuatoriana **NEC-2015** y **ACI 318-25**.

---

## 1. Constantes e Hipótesis Fundamentales

| Parámetro | Símbolo | Valor / Expresión | Referencia |
|---|---|---|---|
| Deformación última del concreto | $\varepsilon_{cu}$ | $0.003$ | ACI 318-25 §22.2.2.1 |
| Módulo de elasticidad del acero | $E_s$ | $200\,000\text{ MPa}$ | ACI 318-25 §20.2.2.2 |
| Deformación de fluencia del acero | $\varepsilon_y$ | $f_y / E_s$ ($0.00210$ para $f_y = 420\text{ MPa}$) | Elasto-plástico perfecto |
| Módulo de elasticidad del concreto | $E_c$ | $4700\sqrt{f'_c}\text{ (MPa)}$ | ACI 318-25 §19.2.2.1 |
| Factor del bloque rectangular | $\beta_1$ | $0.85$ si $f'_c \le 28\text{ MPa}$; $0.85 - \frac{0.05(f'_c - 28)}{7}$ si $28 < f'_c < 55\text{ MPa}$; $0.65$ si $f'_c \ge 55\text{ MPa}$ | ACI 318-25 Tabla 22.2.2.4.3 |

### Factor de Reducción de Resistencia $\phi$ (ACI 318-25 Tabla 21.2.2)

- **Columnas con Estribos** ($\alpha = 0.80$):
  $$\phi = \begin{cases} 0.65 & \text{si } \varepsilon_t \le \varepsilon_y \\ 0.65 + 0.25\dfrac{\varepsilon_t - \varepsilon_y}{0.003} & \text{si } \varepsilon_y < \varepsilon_t < \varepsilon_y + 0.003 \\ 0.90 & \text{si } \varepsilon_t \ge \varepsilon_y + 0.003 \end{cases}$$

- **Columnas con Espirales / Zunchadas** ($\alpha = 0.85$, disponible en `columnas_completo.html`):
  $$\phi = \begin{cases} 0.75 & \text{si } \varepsilon_t \le \varepsilon_y \\ 0.75 + 0.15\dfrac{\varepsilon_t - \varepsilon_y}{0.003} & \text{si } \varepsilon_y < \varepsilon_t < \varepsilon_y + 0.003 \\ 0.90 & \text{si } \varepsilon_t \ge \varepsilon_y + 0.003 \end{cases}$$

---

## 2. Reglas Estrictas de Redondeo de Talleres

1. **Deformaciones unitarias** ($\varepsilon_s, \varepsilon'_s, \varepsilon_i, \varepsilon_y$): **5 cifras decimales** (ej. `0.00210`).
2. **Cuantía longitudinal** ($\rho_g$): **4 cifras decimales** en fracción (ej. `0.0113`) y **2 cifras decimales** en porcentaje (ej. `1.13%`).
3. **Resto de magnitudes** ($c, a, f_s, C_c, C_s, T_s, P_n, M_n, \phi P_n, \phi M_n, L_o, s, l_{dc}, l_{sc}$): **2 cifras decimales**.

---

## 3. Armado Simétrico Multicapa y Equilibrio

### Peraltes Efectivos por Defecto
Con recubrimiento libre $r = 40\text{ mm}$ y diámetro de estribo $\phi_e = 10\text{ mm}$ (ambos editables):
$$d' = r + \phi_e + \frac{\phi_1}{2}, \qquad d = h - d'$$

### Distribución de Capas
- **2 caras:** 2 capas horizontales en $y_1 = d'$ y $y_2 = d$.
- **4 caras (perimetral simétrico hasta 12 barras):**
  - Las 4 esquinas llevan siempre el refuerzo principal $\phi_1$.
  - **6 u 8 barras:** 3 capas horizontales en $d'$, $h/2$ y $d$.
  - **10 o 12 barras:** 4 capas horizontales en $d'$, $d' + \frac{d-d'}{3}$, $d' + \frac{2(d-d')}{3}$ y $d$.

### Ecuaciones de Equilibrio para un Eje Neutro $c$
Para cada capa $i$ ubicada a distancia $y_i$ desde la fibra extrema en compresión:
$$\varepsilon_i = 0.003\frac{c - y_i}{c}, \qquad f_{s,i} = \text{clamp}(\varepsilon_i E_s,\; -f_y,\; f_y)$$
$$a = \min(\beta_1 c,\; h), \qquad C_c = 0.85 f'_c a b$$
$$P_n = C_c + \sum C_{s,i} - \sum T_{s,i}$$
$$M_n = C_c\left(\frac{h}{2} - \frac{a}{2}\right) + \sum F_{s,i}\left(\frac{h}{2} - y_i\right)$$

### Estructura de la Tabla de 20 Puntos
- **Pt 1 (Compresión pura):** $P_o = 0.85 f'_c (A_g - A_{st}) + A_{st} f_y$, $\phi P_o = \phi_{\text{comp}} P_o$, $P_{\max} = \alpha \phi_{\text{comp}} P_o$.
- **Pts 2–11 (Compresión):** 10 valores uniformes entre $c = d$ y $c_b$.
- **Pt 12 (Falla balanceada):** $c_b = d\frac{0.003}{0.003 + \varepsilon_y}$ (fila resaltada).
- **Pts 13–19 (Transición / Tracción):** 7 valores entre $c_b$ y $\max(c_{\text{puro}}, d' + 10\text{ mm})$.
- **Pt 20 (Flexión pura):** $M_o = A_{s,\text{tracc}} f_y d$ y $\phi M_o = 0.90 M_o$; al desplegar la fila se reporta además el valor exacto por equilibrio $P_n = 0$.

---

## 4. Criterios Normativos NEC-2015 / ACI 318-25

### Cuantía Longitudinal (NEC-2015)
$$0.01 \le \rho_g = \frac{A_{st}}{A_g} \le 0.03$$

### Verificación de Solicitación $(P_u, M_u)$
$$e_{\min} = 15 + 0.03 h\text{ (mm)}, \qquad e_{\text{dis}} = \max\!\left(\frac{M_u}{P_u},\; e_{\min}\right), \qquad M_{u,\text{dis}} = P_u \cdot e_{\text{dis}}$$
La capacidad $\phi P_n(e_{\text{dis}})$ se resuelve por bisección sobre el diagrama de interacción (limitada a $P_{\max}$). La relación Demanda/Capacidad es $\text{D/C} = P_u / \phi P_n \le 1.00$.

### Separación de Barras y Confinamiento (ACI 18.7.5.3 / NEC)
- Separación libre mínima: $s_{\text{libre}} \ge \max\!\left(40\text{ mm},\; 1.5 d_{b,\max},\; \frac{4}{3} d_{agg}\right)$.
- Separación centro a centro máxima: $h_x \le 350\text{ mm}$ ($\le 200\text{ mm}$ si $P_u > 0.30 A_g f'_c$).
- Longitud de confinamiento: $L_o = \max(h,\; b,\; l_u/6,\; 450\text{ mm})$.
- Parámetro $s_o = \text{clamp}\!\left(100 + \frac{350 - h_x}{3},\; 100,\; 150\right)$.
- Estribos en $L_o$: $s_{\text{conf}} \le \min(h_{\min}/4,\; 6 d_{b,\min},\; s_o,\; 100\text{ mm})$.
- Estribos en zona central: $s_{\text{central}} \le \min(6 d_{b,\min},\; 150\text{ mm})$.

### Esbeltez, Pandeo y Columna Corta
- Radio de giro: $r_h = 0.30h,\quad r_b = 0.30b$; esbeltez $\lambda = k l_u / r$.
- Límite de esbeltez: $\lambda \le 22$ (no arriostrada) o $\lambda \le \min(40,\; 34 + 12 M_1/M_2)$ (arriostrada).
- Carga crítica de Euler: $P_c = \frac{\pi^2 (0.40 E_c I_g)/(1+\beta_{dns})}{(k l_u)^2}$.
- **Columna cautiva.** La baja relación de altura a peralte pide revisar la presencia de muros interrumpidos. La aplicación de NEC §4.3.5 depende de ese dato y de la dirección sísmica.

### Desarrollo y Traslapo a Compresión (ACI 25.4.9 / 25.5.5)
$$l_{dc} = \max\!\left(\frac{0.24 f_y \psi_r}{\lambda\sqrt{f'_c}} d_b,\; 0.043 f_y \psi_r d_b,\; 200\text{ mm}\right)$$
Para $f_y \le 420$ MPa,
$$l_{sc} = \max(0.071 f_y d_b,\; 300\text{ mm}) \quad \text{(incrementar } 1/3 \text{ si } f'_c < 21\text{ MPa)}$$

### Predimensionamiento Axial (`columnas_completo.html`)
$$P_u = 1.2 P_D + 1.6 P_L, \qquad P_{n,\text{req}} = \frac{P_u}{\alpha\phi}$$
$$f_p = 0.985(0.85 f'_c) + 0.015 f_y, \qquad A_{g,\text{req}} = \frac{P_{n,\text{req}}}{f_p}$$
$$A_{st,c} = \frac{P_{n,\text{req}} - 0.85 f'_c A_g}{f_y - 0.85 f'_c}$$

---

## 5. Guía de Uso de la Barra de Entrada Rápida

La barra superior acepta valores numéricos separados por espacios y se sincroniza en tiempo real en ambos sentidos con las casillas individuales.

### En `columnas_examen.html` (12 valores — 1 a 1 con Bloques A, B y C)
```text
h b f'c fy lu caras n_cara Ø1 n_interm Ø2 Pu Mu
```
Ejemplo (*Caso Diapositiva 6Ø20 — 2 caras, 3 barras por cara*):
```text
360 300 30 420 3000 2 3 20 0 20 0 0
```

### En `columnas_completo.html` (13 valores — 1 a 1 con Bloques A, B y C)
```text
PD PL Mu h b f'c fy lu caras n_cara Ø1 n_interm Ø2
```
Ejemplo (*Ejercicio Clase 18*):
```text
400 1000 65 360 360 30 420 3200 4 3 18 1 16
```

### Atajos y Controles Útiles
- **Disposición de Armado:** Selector rápido para `2 caras` (2 capas), `4 caras (6 u 8 barras, 3 capas)`, `4 caras (10 o 12 barras, 4 capas)` y modo **Personalizado** indicando barras por cara $b$ (`nb`, incluyendo esquinas) y barras intermedias por cara $h$ (`nh`) para cualquier armado simétrico adicional.
- **Vista Paso a Paso vs Vista Desarrollo Completo (de largo):** La *Vista Paso a Paso* (activa por defecto) muestra un solo paso a la vez en el orden exacto del cálculo a mano, con barra de progreso (`Paso X de Y`), botones numerados de salto directo, botones grandes `← Anterior` / `Siguiente →` y navegación con flechas del teclado (`ArrowLeft` / `ArrowRight`). La *Vista Desarrollo Completo* despliega todos los pasos de largo en cuadros grandes claramente delimitados, cada uno con cuadrados pequeños independientes para todas las respuestas. **No se utilizan gestos de deslizamiento táctil (*swipe*)** para cambiar de paso, evitando interferencias con el desplazamiento natural en teléfono.
- **Diagrama en Cascada de Compatibilidad (Corte + Deformaciones + Fuerzas):** Muestra tres paneles alineados verticalmente (corte transversal acostado con $h$ horizontal, diagrama lineal de deformaciones $\varepsilon$ a 5 decimales y fuerzas internas $C_c, C_{s,i}, T_{s,i}$ en $\text{kN}$). Puede controlarse desde su selector de estado, deslizador de eje neutro $c$, o haciendo tap/clic en cualquier fila de la **Tabla de 20 Puntos**.
- **Modo Presentación:** Oculta los formularios de entrada y muestra fichas compactas con los parámetros del ejercicio; presionar `Escape` sale del modo presentación.
- **Imprimir / PDF:** Aplica estilos `@media print` limpios para entregar o exportar la memoria de cálculo completa.

---

## 6. Tabla de Casos de Prueba Verificados (Presets)

| Preset | Entrada Principal | Capas | Resultados Verificados |
|---|---|---|---|
| **1. Apuntes de Clase (2 caras)** | `h=300, b=300, f'c=21, fy=420, 4Ø18, r=40, Øe=10` | 2 capas | $d'=59.00\text{ mm}$, $d=241.00\text{ mm}$, $c_b=141.76\text{ mm}$, $P_o=2015.84\text{ kN}$, $0.65 P_o=1310.30\text{ kN}$, $P_{\max}=1048.24\text{ kN}$, $M_o=51.51\text{ kN}\cdot\text{m}$ |
| **2. Ejercicio Clase 18 (Predim.)** | `PD=400, PL=1000, f'c=30, fy=420, h=360, b=360, 4 caras, 4Ø18+4Ø16` | 3 capas | $P_u=2080.00\text{ kN}$, $P_{n,\text{req}}=4000.00\text{ kN}$, $f_p=31.42\text{ MPa}$, $A_{g,\text{req}}=127\,317.58\text{ mm}^2$, $A_{st,c}=1762.23\text{ mm}^2$ ($A_{st}=1822.12\text{ mm}^2$ OK) |
| **3. Taller 4 Caras · 8 Barras** | `h=350, b=300, f'c=28, fy=420, 4 caras, 4Ø16+4Ø14` | 3 capas ($58, 175, 292\text{ mm}$) | $A_{st}=1420.00\text{ mm}^2$, $\rho_g=0.0135$ ($1.35\%$), $c_b=171.76\text{ mm}$, $P_o=3061.60\text{ kN}$, $P_{\max}=1592.03\text{ kN}$ |
| **4. Taller 4 Caras · 12 Barras** | `h=450, b=350, f'c=28, fy=420, 4 caras, 4Ø20+8Ø16` | 4 capas ($60, 170, 280, 390\text{ mm}$) | $A_{st}=2865.13\text{ mm}^2$, $\rho_g=0.0182$ ($1.82\%$), $c_b=229.41\text{ mm}$, $P_o=4883.67\text{ kN}$, $P_{\max}=2539.51\text{ kN}$ |

> **Nota sobre áreas nominales:** El motor calcula el área de cada barra con la expresión exacta $A_b = \pi d_b^2 / 4$ (p. ej. $\emptyset 18 = 254.47\text{ mm}^2$), lo que coincide dentro de $<0.08\%$ con los valores redondeados a mano de los apuntes de clase.

---

## 7. Estándares de Claridad Visual y Legibilidad Numérica

Reglas permanentes de interfaz aplicadas en todas las herramientas del proyecto (`columnas_examen.html`, `columnas_completo.html` y futuras extensiones):

1. **Un cuadro grande por paso y un cuadrado pequeño por respuesta con unidad explícita:**
   - En el desarrollo de resultados, cada paso de cálculo va encerrado en su propio **cuadro grande** claramente delimitado, y cada respuesta, parámetro de entrada o verificación se muestra en su propio **cuadrado/ficha pequeña independiente** (`display: flex; flex-wrap: wrap; gap: 8px`), indicando siempre **símbolo o etiqueta + valor numérico + unidad explícita** (p. ej. `[ d' = 60.00 mm ]`, `[ d = 390.00 mm ]`, `[ r = 40 mm ]`).
   - Queda **prohibido encadenar parámetros distintos** en una sola línea separados por punto medio (`·`) o barra vertical (`|`).
   - Esto aplica de forma uniforme a: bloques de resultados de las tarjetas paso a paso y desarrollo completo, resumen del **Modo Presentación**, fichas técnicas debajo del SVG de sección transversal, badges de cabecera y desglose por capas de la tabla de 20 puntos.

2. **Uso exclusivo del punto medio (`·`) y navegación móvil sin *swipe*:**
   - El símbolo `·` queda reservado exclusivamente para **producto matemático** y **unidades compuestas** (como `kN·m`). Nunca debe emplearse como separador visual de texto, títulos o listas de datos.
   - **Prohibido el cambio de paso por deslizamiento táctil (*swipe*):** la navegación entre pasos se realiza exclusivamente mediante botones explícitos (`← Anterior`, `Siguiente →`, saltos numerados) o flechas del teclado (`ArrowLeft` / `ArrowRight`), preservando un desplazamiento vertical y horizontal limpio en pantallas táctiles.

3. **Tipografía numérica, contraste y legibilidad en móvil (`360px` – `430px`) y proyección:**
   - **Alineación tabular:** `font-variant-numeric: tabular-nums` obligatorio en tablas, campos numéricos, recuadros de valores, Modo Presentación y gráficos SVG.
   - **Tamaños mínimos estrictos:**
     - Valores numéricos principales en recuadros/resultados: mínimo `0.95rem`–`1.05rem` (`font-weight: 700`) con alto contraste sobre fondo claro (`#0f172a` sobre `#edf1f6` / `#ffffff`).
     - Etiquetas de parámetros, unidades y badges: mínimo `0.78rem`–`0.82rem` (sin microtexto).
     - En pantallas móviles (`max-width: 640px`): entradas y selectores con mínimo `16px` (evita zoom automático en navegadores móviles) y altura táctil mínima de `44px`.
   - **Tablas y SVG responsivos:**
     - Cero desbordamiento horizontal en el `body` a `360px`.
     - Tabla resumen apilada limpiamente en móvil para no comprimir las fichas de valores.
     - Tabla de 20 puntos con scroll horizontal fluido, indicador visual de desplazamiento y primera columna (`Pt`) fija (`position: sticky; left: 0`).
     - Etiquetas y ejes de los gráficos SVG dimensionados para lectura cómoda en teléfono y proyección en aula sin solapamiento ni recortes.

---

## 8. Sistema de Ayuda Contextual y Mapa de Anclas

Ambas calculadoras incluyen enlaces directos a `manual_usuario.html` y `manual_ejercicios.html` en su cabecera, además de botones **`Qué significa`** en cada tarjeta de paso, en la tabla de 20 puntos y en cada uno de los 3 diagramas SVG. Cada botón abre un modal accesible (foco atrapado, cierre por botón `Cerrar`, clic en el fondo o tecla `Escape`) con un enlace directo a la sección exacta de `manual_ejercicios.html`:

| Apartado en Calculadora | Ancla en `manual_ejercicios.html` |
|---|---|
| Diccionario de símbolos | `#diccionario` (`#dic-geom`, `#dic-mat`, `#dic-def`, `#dic-fuerzas`, `#dic-det`) |
| Paso 1 — Mayoración y Predimensionamiento (`columnas_completo.html`) | `#paso-predim` |
| Paso 2 — Geometría, Capas y Constantes | `#paso-geometria` |
| Paso 3 — Cuantía Longitudinal NEC-2015 | `#paso-cuantia` |
| Paso 4 — Compresión Pura y Tope Máximo | `#paso-compresion` |
| Paso 5 — Condición de Falla Balanceada | `#paso-balanceado` |
| Paso 6 — Flexión Pura | `#paso-flexion` |
| Paso 7 — Verificación de Solicitación $(P_u, M_u)$ | `#paso-solicitacion` |
| Paso 8 — Detallado Transversal y Confinamiento | `#paso-detallado` |
| Paso 9 — Esbeltez, Pandeo y Columna Corta | `#paso-esbeltez` |
| Paso 10 — Anclaje y Traslapo a Compresión | `#paso-anclaje` |
| Tabla de 20 Puntos | `#tabla-20` |
| Diagrama en Cascada de Compatibilidad | `#diag-cascada` |
| Diagrama de Interacción $(M, P)$ | `#diag-interaccion` |
| Sección Transversal Acotada | `#diag-seccion` |
| Comparador con Ábacos Adimensionales ACI (`R3-60.6` a `R3-60.9`) | `#abacos-aci` |

## 9. Comparador con Ábacos Adimensionales ACI (`R3-60.6` a `R3-60.9`)

Ambas calculadoras incorporan al final el módulo **Comparador con Diagramas Adimensionales ACI** basado en las curvas adimensionales ACI SP-17 para $f'_c = 21\text{ MPa}$ [3 ksi], $f_y = 420\text{ MPa}$ [60 ksi], $E_s = 200\,000\text{ MPa}$ y $\beta_1 = 0.85$ con refuerzo simétrico en 4 caras (3 filas de barras):

- $\gamma_{\text{real}} = \dfrac{h - 2d'}{h}$, $\dfrac{e}{h} = \dfrac{e_{\text{diseño}}}{h}$
- $K_{n,\text{req}} = \dfrac{P_u}{\phi \cdot f'_c \cdot A_g}$, $R_{n,\text{req}} = \dfrac{P_u \cdot e_{\text{diseño}}}{\phi \cdot f'_c \cdot A_g \cdot h}$, $K_{n,\text{cap}} = \dfrac{\phi P_n}{\phi \cdot f'_c \cdot A_g}$
- Selección múltiple independiente de `R3-60.6` ($\gamma=0.6$), `R3-60.7` ($\gamma=0.7$), `R3-60.8` ($\gamma=0.8$) y `R3-60.9` ($\gamma=0.9$) con botones rápidos (`Seleccionar según mi γ`, `Marcar los 4`, `Limpiar selección`).
- Superposición de la curva adimensional de la columna, la recta radial $e/h$ y el punto de demanda $[R_{n,\text{req}}, K_{n,\text{req}}]$, junto con comparación numérica de $K_n$, $\rho_g$ leída, diferencia porcentual vs. el cálculo exacto e interpolación lineal cuando se seleccionan los dos $\gamma$ que enmarcan a $\gamma_{\text{real}}$.

## 10. Taller de Diseño Completo (`columnas_diseno.html`)

Herramienta 100% offline orientada a resolver talleres de diseño desde solicitaciones últimas $(P_u, M_u)$ y límite de cuantía $\rho_{\max,\text{taller}}$:

- **Entrada rápida (9 valores):** `Pu Mu f'c fy H rho_max r phi_est d_agg` (caso base: `2800 95 21 420 3500 1.5 40 10 19`).
- **Flujo en 5 pasos:**
  1. Predimensionamiento (axial con $\rho_{\max,\text{taller}}$, sísmico $0.44 f'_c$ y rápido $0.50 f'_c$) e iteración de secciones cuadradas y rectangulares dentro de la malla permitida.
  2. Diseño por ábacos ACI (`R3-60.x` si $f'_c \le 24\text{ MPa}$, `R4-60.x` si $f'_c > 24\text{ MPa}$) con interpolación en $\gamma$ y control de meseta $\rho_{K_{\max}}$.
  3. Selección comercial simétrica en 4 caras (4 a 16 varillas $\phi 12\text{–}\phi 32$) ordenada por el criterio seleccionado.
  4. Verificación exacta multicapa por compatibilidad de deformaciones (centroide ponderado $y_1$, holgura de $\phi P_{n,\max}$ frente a $P_u$, punto balanceado y capacidad en $e_{\text{dis}}$).
  5. Esbeltez, umbral axial $P_u > 0.3 A_g f'_c$, área transversal de confinamiento $A_{sh}$ (NEC / ACI 18.7.5.4), vinchas suplementarias, despiece exacto en altura $H$, $l_{dc}$, $l_{sc}$ y gancho sísmico a $135^\circ$.
- **4 gráficos SVG:** Ábacos ACI seleccionados, Diagrama de Interacción con zoom en $\phi P_{n,\max}$, Sección Transversal Confinada y Alzado Longitudinal con Gancho $135^\circ$.

## 11. Navegación Unificada y Transferencia de Parámetros

Las tres calculadoras (`columnas_examen.html`, `columnas_diseno.html` y `columnas_completo.html`) comparten un selector segmentado en `<header class="topbar">` (`role="navigation"`, `aria-label="Cambiar tipo de programa"`). Al alternar entre programas, la URL destino recibe `?transfer=1&...` con geometría, materiales, detallado, armado y solicitaciones (`Pu` se convierte a $P_D = P_L = P_u / 2.8$ al pasar a `Diseño Integral`, y viceversa usando $P_u = 1.2 P_D + 1.6 P_L$), rellenando los campos automáticamente y mostrando el aviso *"Datos importados desde el programa anterior"*.




## 12. Auditoría de la segunda etapa

| Control | NEC-SE-HM 2015 | ACI 318-25 y modo ordinario |
|---|---|---|
| Material y sección | Hormigón normal desde 21 MPa. §4.3.1 exige lado menor ≥ 300 mm. La condición geométrica es lado menor/mayor > 0,40, o luz libre > 4 veces el lado mayor. §4.3.3 limita la cuantía a 1–3 %. La aplicación presupone que se ha seleccionado el sistema y la combinación sísmica de §4.3.1. Cuando la fluencia supera 420 MPa se debe revisar la ubicación de rótulas conforme a §9.2.5. | En pórtico especial, §18.7.2.1 exige 300 mm y razón ≥ 0,40. §18.7.4.1 limita la cuantía a 1–6 %. Para el detallado ordinario se admite 1–8 % y se omiten los controles de pórtico especial. El usuario puede estrechar el intervalo. |
| Estribo | La tabla 13 especifica diámetros de 10 a 16 mm. | §25.7.2.2 exige barra No. 10 para longitudinales hasta No. 32 y No. 13 para barras mayores. En esta herramienta los números se representan mediante diámetros métricos nominales. Comprobar la equivalencia comercial del producto real. |
| Extremos | §4.3.4, figura 9. En cada extremo se toma el mayor de b, h, lu/6 y 450 mm. El paso máximo es el menor de lado mínimo/4, 6 db menor, so y 100 mm. | §§18.7.5.1–3. Para grado 420 se comparan lado mínimo/4, 6 db menor y so. Para grado 550 se emplean 5 db menor. Se calcula so = 100 + (350 − hx)/3, limitado al intervalo 100–150 mm. |
| Centro | §4.3.4, figura 9 y texto posterior. El párrafo fuera de Lo da 150 mm y el resumen siguiente menciona 200 mm. Se aplica la condición más restrictiva junto con seis veces el diámetro menor. | §18.7.5.5. Máximo de 150 mm, limitado además por 6 db menor para grado 420 o 5 db menor para grado 550. Las exigencias de cortante y traslapo pueden gobernar. En ordinario §25.7.2 se usa min(16 db menor, 48 Øe, lado menor). |
| Apoyo y área | Las dos expresiones de §4.3.4 son 0,30 s bc (f′c/fyt)(Ag/Ach−1) y 0,09 s bc f′c/fyt. En una cara de 500 mm o más se exige amarre suplementario (§4.3.4). Se conserva como hipótesis adicional del programa el apoyo de cada barra y un máximo de 200 mm para Pu > 0,30 Ag f′c. | §§18.7.5.2 y 18.7.5.4. Si Pu > 0,30 Ag f′c o f′c > 70 MPa, se requiere apoyo de todas las barras, hx ≤ 200 mm y comprobar 0,20 kf kn Pu s bc/(fyt Ach), con Pu en N. kf = max(1, f′c/175 + 0,6). kn = nl/(nl−2), donde nl cuenta barras efectivamente apoyadas. En ordinario se revisan las esquinas, barras alternas y distancia libre de 150 mm a las apoyadas. |
| Anclajes y ganchos | §4.3.4 impide traslapos en zonas de confinamiento especial. El dibujo identifica una zona central de referencia. | Definición de gancho sísmico y §25.3. En el rango usual Øe ≤ 16 mm, doblado interior mínimo 4 Øe y extensión max(6 Øe, 75 mm). Para los diámetros superiores admitidos se usa 6 Øe de doblado. §§25.4.9, 25.5.5 dan longitudes a compresión con λ = ψr = 1. Para desarrollo se limita √f′c a 8,3. Para 420 < fy ≤ 550 se usa max[(0,13 fy−24)db, 300 mm] antes del recargo por baja resistencia. Para fy > 550 falta la comprobación a tracción. |

La geometría se representa en milímetros. El perímetro abraza las cuatro esquinas. Cada vincha une barras enfrentadas en una misma posición de cara. El motor conserva centros, tangencias, arcos de 135°, colas y eje del tramo recto. Para NEC mide hx entre ejes de ramas y para ACI entre centros de las barras lateralmente apoyadas. Las dos orientaciones son capas de un juego de estribos. El SVG representa su proyección. Los diámetros de mandril disponibles, el escalonamiento vertical del juego, las interferencias con armaduras de nudos y las tolerancias de fabricación requieren un detalle de obra.

El primer estribo se sitúa a min(50, s extremo/2) de la cara. Cada extremo cubre al menos Lo o llega al centro si las zonas se unen. Para un tramo central de longitud L, el número de intervalos es ceil(L/s adoptada) y el paso real es L dividido por ese número. Se cuentan una sola vez las fronteras. Un hueco residual demasiado pequeño se absorbe extendiendo las regiones extremas. En modo ordinario se distribuyen juegos uniformes con medio paso a cada cara. Los límites se comprueban sobre la especificación adoptada y las cotas se calculan sin redondear.

**Estabilidad.** Para el plano h se emplea Ig = b h³/12. En el plano b se intercambian las dimensiones. El formulario presupone la misma luz, k y condición lateral en ambas direcciones. Se compara cada λ con 22 en pórticos desplazables o con min(40, 34 + 12 M1/M2) en los arriostrados. El cociente firmado usa el menor momento en valor absoluto en el numerador, negativo en curvatura simple. Sin relación de momentos se prueba primero el límite conservador 22. El motor aplica Mc = δns max(Mu, Pu emin) en el plano h, con unidades compatibles, EI = 0,40 Ec Ig/(1+βdns), Cm = 0,60−0,40 M1/M2 y δns ≥ 1. Toma Cm = 1 cuando gobierna M2 mínimo o hay carga transversal entre apoyos. Se adopta βdns = 0,60 salvo valor explícito en el motor. El dominio uniaxial de la interfaz presupone cargas de extremo. Si Pu alcanza 0,75 Pc en la dirección que requiere amplificación, falla el método. Un factor local mayor que 1,40 requiere comparar los momentos de extremo del análisis conforme a §6.2.5.3. Si el cribado perpendicular no es concluyente o falta análisis del entrepiso desplazable, el estado del elemento queda pendiente. Véanse §§6.2.5 y 6.6.4.

**Búsqueda.** El catálogo predeterminado contiene diámetros 12, 14, 16, 18, 20, 22, 25, 28 y 32 mm y diez distribuciones simétricas de 4 a 16 barras. Las esquinas admiten diámetro igual o mayor al intermedio con diferencia de hasta 6 mm. El ancho fijo es explícito. El resto de las dimensiones sigue la malla anclada al mínimo. El corte axial, el máximo Ast del catálogo y la cota inferior ρmín Ag permiten descartar secciones. Se compara el mejor armado viable de cada sección para el criterio activo. Las alternativas de una sección se materializan al consultarla. Un resultado «Sin solución» se refiere a esa malla, catálogo, diámetro de estribo y condiciones del ejercicio.

**Alcance.** El estado global reúne las verificaciones obligatorias modeladas y conserva la prioridad de fallo sobre pendiente. La mayoración de cargas sísmicas del edificio, cortante por capacidad, nudos, rótulas interiores, pisos irregulares o elementos discontinuos, resistencia biaxial, longitudes disponibles de anclaje y empalme a tracción deben verificarse por separado. En ACI §18.7.4.4 el empalme de columna especial se diseña a tracción en la mitad central con confinamiento. Las cifras de lsc a compresión son referencias de cálculo. Un material fuera del grado cotejado o un detalle en espiral requiere verificación específica. La resistencia axial de espirales se mantiene en Diseño Integral.

**Fuentes primarias consultadas.** [NEC-SE-HM del ministerio, capítulos 3 y 4](https://www.mit.gob.ec/wp-content/uploads/downloads/2026/03/5.-NEC-SE-HM-Estructuras-de-Hormigon-Armado.pdf) · [Ficha de ACI CODE-318-25](https://www.concrete.org/store/productdetail.aspx?ItemID=318U25) · [Texto de ACI 318-25, capítulo 18](https://www.cozing.com.bo/uploads/document/file/17/1743943769.9478.pdf#page=340) · [Guía técnica NIST, 2.ª edición, esquema de apoyo y despiece](https://nvlpubs.nist.gov/nistpubs/gcr/2016/NIST.GCR.16-917-40.pdf). Las constantes de cálculo se expresan en SI. El taller universitario proporciona el ejercicio para contrastar magnitudes.

Los resultados de las corridas y los criterios de aceptación se encuentran en el [manual de validación](VALIDACION.md).
