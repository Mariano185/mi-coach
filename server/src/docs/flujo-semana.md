# Flujo de la semana — leer datos, prescribir, modificar

## Paso 1 — Obtener datos

**Para dar la devolución de una Semana de programa**, hacé una sola consulta con su
`week_id` (`id` devuelto por `GET /api/program/weeks`):

```bash
curl -fsS -H "X-Coach-Key: $COACH_API_KEY" \
  "$MI_COACH_URL/api/coach/semana/$WEEK_ID" | jq .
```

- `semana` identifica el programa y `objetivo_nutricional` trae lo pautado en esa semana,
  con su Nota nutricional. Si el objetivo se heredó, se ve en el contexto de cada fecha.
- `dias` trae todas las sesiones programadas, incluso las que todavía no empezaron, con
  `notas_coach`, `notas_atleta`, `exercises` y sus `sets`. Cada serie trae los campos
  `target_*` y `real_*`, y `hecha` indica si se completó.
- `contexto` trae una fila por fecha de `rango` (inclusive), también en días de descanso.
  Incluye `ingesta`, `objetivo` vigente en esa fecha, `pasos`, `registro_corporal` y `trac`.
  Cada registro ausente aparece como `null`.

El rango empieza el día siguiente a la última sesión previa y termina en la última sesión
de esa semana, o hoy si está en curso (ADR 0003). Si todavía no hay sesión previa,
`rango.desde` es `null` (inicio abierto) y las filas de `contexto` empiezan en la primera
fecha disponible entre los registros, las sesiones de la semana y las fechas de creación
y de prescripción nutricional. Una Semana de programa intermedia sin sesiones
tiene `rango: null` y `contexto: []`. Un `week_id` inexistente devuelve 404.

**Para leer tendencias entre semanas**, usá `GET /api/coach/analisis?dias=N`:

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  "http://192.168.0.110:3001/api/coach/analisis?dias=42" | jq .
```

Usá `?dias=56` si querés más historial. El JSON incluye:
- `progresion_basicos` — una fila por combinación `(nombre, fecha, peso_kg, reps, RPE)`
  entrenada, no una fila por serie ni una por sesión. Trae `e1rm`, `e1rm_confianza`, `rpe_min`,
  `rpe_max` y `n_series`. **Por qué esta forma:** el e1RM sale de peso, reps **y RPE** (serie
  proyectada al fallo + tabla RTS, ver la sección de análisis). Un día de top set + back-off
  (ej. Bench 80×4 y después 75×4) produce **dos filas**, y la misma carga a RPE 7→8→8→8.5
  produce tres (@7, @8 con `n_series: 2`, @8,5): la fatiga que sube dentro de una misma carga
  se lee en filas consecutivas — esa es la señal para decidir si el peso está bien puesto.
  `rpe_min`/`rpe_max` quedan por compatibilidad (dentro de una fila son iguales). Las filas de
  confianza baja (RPE 5–6,5) también vienen, marcadas: no son una caída de fuerza. Las series
  sin e1RM (sin RPE, RPE < 5, > 10 reps proyectadas) no aparecen. El promedio de RPE por sesión,
  si lo necesitás aparte, ya está en `rpe_basicos`.
- `rpe_basicos` — RPE promedio por sesión (señal de fatiga)
- `mejor_e1rm_basicos` — mejor e1RM histórico por básico, **solo con confianza alta** (RPE ≥ 7),
  con la serie que lo dio: `fecha`, `week_id`, `dia`, `peso_kg`, `reps`, `rpe` y `dias_desde`
  (días desde esa fecha hasta hoy). Un PR viejo no es una referencia para cargar la semana que
  viene: mirá `dias_desde`, y para el nivel actual usá `mejor_e1rm_ventana`, el mejor dentro de
  `?dias=N` (`null` si en la ventana no hubo series de confianza alta de ese básico). Si dos
  series empatan en e1RM, viene la más reciente. `fecha`/`dias_desde` son `null` solo si ese día
  quedó sin fecha. Ojo: los e1RM históricos cambiaron con el método RTS (2026-11) — no compares
  contra números de análisis viejos.
- `peso_corporal` — el **Registro corporal** de cada fecha de la ventana `?dias=N` (solo las
  fechas con registro, orden ascendente; hasta noviembre de 2026 traía todo el historial sin
  importar `?dias`): `fecha`, `peso_kg`, `pm_7d` (promedio móvil de los últimos 7 registros,
  calculado sobre todo el historial: el primer día de la ventana ya promedia con los previos),
  los **Perímetros** `brazo_cm`, `pierna_cm` y `abdomen_cm` (en cm, `null` en las fechas en que
  no se midieron — lo normal es medirlos cada una o dos semanas, no todos los días) y `notas`
  (texto libre del atleta o `null`). En una recomposición los perímetros dicen más que el peso:
  peso estable con `abdomen_cm` que baja y `brazo_cm`/`pierna_cm` que se sostienen o suben es
  la recomposición funcionando. Compará perímetros solo entre fechas medidas con el Protocolo de
  medición (abajo). Para una fecha puntual: `GET /api/cuerpo?fecha=YYYY-MM-DD` (`null` si no
  hay registro); `GET /api/cuerpo` trae el historial completo. El registro es del atleta: no lo
  escribas vos salvo que te pida corregir un número. Ojo: `PUT /api/cuerpo` **reemplaza el
  registro entero** de esa fecha — si corregís solo el peso, mandá también los perímetros y las
  notas que ya tenía (leelos antes con `?fecha=`), o se borran.

  **Protocolo de medición** — la forma fija de tomar cada Perímetro, para que sean comparables
  entre fechas (es lo que el atleta ve en la app debajo de cada campo):
  - `brazo_cm` — brazo derecho flexionado y contraído en el punto más grueso del bíceps.
  - `pierna_cm` — muslo derecho a mitad entre ingle y rodilla, de pie.
  - `abdomen_cm` — abdomen a la altura del ombligo, relajado, tras exhalar, en ayunas.

  Si vas a pedirle al atleta que se mida, pedíselo con este protocolo (no "medite la cintura").
- `volumen_por_musculo` — series por semana de programa y músculo, fraccionado por rol (agonista
  suma 1.0, sinergista 0.5, estabilizador no suma). Cada fila trae `series_programadas` (todo lo
  prescrito, hecho o no) y `series_completadas` (solo lo que el atleta cerró) — compará las dos
  para ver adherencia de volumen por grupo muscular, pregunta que ningún otro bloque contesta
  directamente. También trae `semana_programa`, `mesociclo_id` y `week_id` (la clave real de la
  semana) además de la `semana` ISO — agrupa por semana de programa, no por ISO, porque las
  semanas duran 8-9 días y la ISO mezcla dos semanas de programa distintas la mayoría de las
  veces. No es directamente comparable con volumen viejo por categoría: una serie de remo aporta
  1.0 a dorsal Y 0.5 a bíceps, no "1 serie de espalda". Detalle completo en `analisis.md`.
- `ejercicios` — **opt-in, no viene por defecto.** Pedilo con `?incluir=ejercicios` (agregado a
  `?dias=`, ej. `?dias=42&incluir=ejercicios`; admite lista separada por comas si en el futuro
  hay más bloques opt-in). Es el catálogo completo (148 ejercicios) y pesa ~55% del payload —
  pedilo solo cuando vayas a elegir o dar de alta un ejercicio, no en cada `/analisis` de
  rutina. Trae `id`, `patron`, `implemento`, `mecanica`, `ejercicio_padre_id`, `tipo_variante`,
  `proposito`, `costo_fatiga`, `sesgo_longitud`, `rastrea_e1rm` (usá `id` al armar la semana).
  **Regla:** preferí el ejercicio canónico (`ejercicio_padre_id: null`) por defecto; usá una
  variante solo cuando su `proposito` responde a una necesidad real de la atleta (punto débil,
  meseta, bloque de fuerza específico) — nunca por variedad sola. Detalle completo de cuándo usar
  cada variante en `Variantes_y_ejercicios.md` (material de coach, fuera de esta API). Para ver
  la grilla muscular completa de un ejercicio (todos los músculos, ranking, rol), pedí
  `GET /api/exercises/:id` o `GET /api/exercises?detalle=full` — no hace falta `?incluir=` de
  `/analisis` para eso. Qué significa cada campo biomecánico y cuánto peso darle → sección
  `enciclopedia` de esta doc. `generado.analisis_bloques` de esta misma respuesta de `/coach/docs`
  marca qué bloques son opt-in (`opt_in: true`), por si necesitás confirmar qué existe.
- `accesorios` — **opt-in, no viene por defecto.** Pedilo con `?incluir=accesorios` cuando
  revises la doble progresión: series hechas (`[reps, peso, rpe]`) de cada accesorio sin e1RM,
  sesión por sesión con su `rango_objetivo`. Detalle y formato en `analisis.md`.
- `mesociclos` — lista de mesociclos existentes, cada uno con `id`, `nombre`, `objetivo`,
  `n_semanas` y `max_semana` (la semana más alta **dentro de ese mesociclo**). La numeración de
  semanas se reinicia por mesociclo: para numerar la próxima semana de un mesociclo dado, usá
  `max_semana + 1` de ESE mesociclo, no un contador global. Ver sección **Mesociclos** más abajo.
  **Si `mesociclos` viene vacío** (semanas viejas creadas antes de que existieran los mesociclos,
  todavía sin `mesociclo_id` asignado): no hay `max_semana` de dónde partir en este bloque. Usá
  el `semana` más alto que veas en `dias_programados` como referencia, y creá la semana nueva ya
  con un `mesociclo_id` (ver **Semanas sin mesociclo** más abajo si preferís asignar las viejas
  primero).
- `sesiones_realizadas` — días con al menos una serie real completada en la ventana, ordenados
  por fecha. Por día: `semana`, `dia`, `tipo`, `fecha`, `hora_inicio`, `hora_fin`, `duracion_min`,
  `series_hechas`, `notas_coach`, `notas_atleta`. La `fecha` y `hora_inicio` se autosetean solas en
  cuanto el atleta carga el primer valor (peso, reps o RPE) en una serie de ese día, aunque la
  serie todavía no esté completa; abrir el día para mirarlo no lo fecha — no hay paso manual de "registrar" (ese
  concepto ya no existe). La `hora_fin` también se completa sola: es la hora de la última serie
  completada ese mismo día (si el atleta carga series de un día viejo, no se toca), así que
  `duracion_min` ≈ primera → última serie, sin contar el warmup previo. Si entrenó sin
  señal, las series llegan más tarde pero con el momento en que las cargó: fecha y horas son las del
  entrenamiento, no las del envío. Hasta que el atleta vuelve a abrir la app con conexión no las vas
  a ver, así que un día que falta o quedó a medias puede ser eso: preguntale antes de concluir que no
  entrenó. **Usalo
  para analizar frecuencia real:** días consecutivos sin descanso, sesiones muy largas, horarios
  irregulares → todas señales de fatiga o adherencia. Ej: 3+ días seguidos o duraciones que se
  alargan progresivamente sugieren bajar volumen o intercalar descanso.

  **`notas_atleta` es el canal del atleta y hay que leerlo en cada sesión.** Es la caja de texto
  que el atleta escribe desde la app (`PATCH /program/days/:id`), separada de `notas_coach`, que
  es tu propio canal y el atleta no puede editar. Es donde aparecen dolor, molestias, ejercicios
  salteados y contexto que ningún número del análisis refleja: "rueda abdominal salteada por DOMS",
  "sentí muy liviana la barra", "no llegué a hacer el último ejercicio". **Léelo antes de
  interpretar los números de ese día** — una serie faltante con una nota que la explica no es
  falta de adherencia, y un RPE alto con una nota de mala noche no es estancamiento.

  Dos límites a tener presentes:
  - Solo viaja en `sesiones_realizadas`, así que **una nota en un día que el atleta no llegó a
    entrenar no aparece en ningún bloque del análisis** (`dias_programados` no trae este campo).
  - Antes de que existiera la caja separada, el atleta escribía sus notas dentro de `notas_coach`
    prefijadas con "Notas del atleta:". Si ves ese patrón en días viejos, es contenido del atleta
    en el campo equivocado, no algo que hayas escrito vos. **No repliques esa práctica**: no copies
    lo que dice el atleta dentro de `notas_coach`, ya llega por su canal propio.
- `trac_reciente` — **una fila por fecha de la ventana `?dias=N`** (hoy y los N días anteriores, la misma ventana que el resto de los bloques; orden ascendente), entrene o no el atleta ese día. Hasta noviembre de 2026 eran siempre los últimos 7 días, sin importar `?dias`. 7 dimensiones en escala 1-5 (1=peor, 5=mejor) por día:
  - `fatiga_pierna`, `fatiga_empuje`, `fatiga_traccion` — dolor muscular/fatiga por patrón de movimiento
  - `sueno` — cómo siente el atleta que durmió (percepción, no horas)
    > **Cambio de significado (noviembre de 2026):** antes este valor se llamaba `descanso_alimentacion` y mezclaba sueño y comida. Se renombró conservando los valores: todo lo cargado hasta el deploy de este cambio (mediados de noviembre de 2026; incluye las primeras semanas de noviembre) que veas en `sueno` es en realidad esa nota combinada, no sueño puro. Desde ese deploy es solo sueño; lo que comió el atleta va en `ingesta_diaria`.
  - `recuperacion` — nivel de frescura general
  - `motivacion` — ganas de entrenar (escala 1-5)
  - `tecnica` — comodidad técnica percibida

  Cualquier campo puede venir `null` si el atleta no cargó ese día o no completó esa dimensión (es normal, especialmente `tecnica`/`motivacion` en días sin entrenar — no lo trates como dato faltante grave, es esperable). **Usalo para cruzar con `sesiones_realizadas` y `rpe_basicos`:** una racha de `recuperacion` o `sueno` bajos (1-2) en los días previos a una sesión con RPE alto es una señal más directa de fatiga acumulada que el RPE solo. Fatiga alta y sostenida en un patrón específico (ej. `fatiga_traccion` bajo varios días) sugiere bajar volumen o intensidad en los ejercicios de ese patrón en la próxima semana, no en todos.
- `ingesta_diaria` — lo que el atleta **realmente comió** cada fecha de la ventana (`?dias=N`),
  cargado por él al cerrar el día con los totales de MyFitnessPal. Una fila por fecha cargada,
  orden ascendente: `fecha`, `kcal`, `proteina_g`, `carbohidratos_g`, `grasas_g` (enteros, gramos)
  y `comentario` (texto libre del atleta o `null`, ej. "la cena fue a ojo" → tomá esa fecha como
  estimación). Los cuatro valores vienen siempre juntos. **Una fecha que no aparece es "no
  cargado", no "0 kcal"**: no la promedies como cero ni la rellenes; promediá solo sobre las
  fechas cargadas y decí sobre cuántas. Un `0` explícito sí es un dato real. Para una fecha
  puntual o un rango arbitrario: `GET /api/ingesta?fecha=YYYY-MM-DD` (devuelve `null` si no hay
  carga) o `GET /api/ingesta?desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (solo las fechas cargadas). La
  carga es del atleta: no la escribas vos salvo que te pida corregir un número. Cada fila trae
  además `objetivo`: el Objetivo nutricional que regía esa fecha (`null` si todavía no había
  ninguno). Compará cada carga contra **su** objetivo. Cómo pautarlo y la regla de fechas →
  sección `nutricion` de esta doc.
- `pasos_diarios` — los **Pasos diarios** de la ventana (`?dias=N`): `{ fecha, pasos }`, una fila
  por fecha que llegó, orden ascendente. No los carga el atleta: un atajo de iOS manda el total de
  Apple Health de cada día a la madrugada siguiente, así que hoy nunca está todavía. **Una fecha
  que no aparece es "no llegó", no "0 pasos"**: promediá solo sobre las fechas que llegaron. Útil
  para leer el gasto fuera del gimnasio junto a `ingesta_diaria` y `peso_corporal`. Detalle →
  sección `analisis`.
- `dias_programados` — a diferencia de todos los bloques anteriores, **incluye días nunca
  entrenados** (`fecha: null`). Una fila por día del programa, con `mesociclo_id`,
  `mesociclo_nombre`, `semana`, `dia`, `titulo`, `tipo`, `fecha`, `series_programadas`,
  `series_completadas`. Es el bloque para responder "¿de qué día vino el faltante?" — un día
  con `series_completadas: 0` y `series_programadas` alto es un día entero saltado, distinto de
  varias sesiones con un par de series sueltas al final. Detalle de cómo arma su ventana (por
  `fecha_creada` de la semana, no por `pd.fecha`) → sección `analisis` de esta doc.

### Adherencia por posición en el día

Endpoint separado (no viene en `/analisis`):

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  "http://192.168.0.110:3001/api/coach/adherencia?dias=90" | jq .
```

Responde una pregunta distinta a "qué se completó": **¿el orden importa?** Si los últimos
ejercicios de un día se caen sistemáticamente, ¿es porque van tarde (día demasiado largo) o
porque son ejercicios puntuales que no gustan, sin importar dónde los pongas? Son diagnósticos
opuestos y piden ajustes distintos (acortar el día vs. cambiar el ejercicio).

Tres bloques sobre la misma base:
- `por_posicion` — % de series completadas agrupado por posición absoluta en el orden del día
  (1º, 2º, 3º...). Es la respuesta directa.
- `por_largo_de_dia` — lo mismo, pero cruzado con la cantidad de ejercicios del día
  (`n_ejercicios_dia`). **Usá este para confirmar el diagnóstico de `por_posicion`**: si el % cae
  en la posición 5 pero esa fila solo aparece en días de 6+ ejercicios, el problema es el largo
  del día, no la posición en sí — la conclusión accionable es programar días más cortos.
- `por_ejercicio` — % de series completadas por nombre de ejercicio (con su `posicion_prom`),
  ordenado de peor a mejor. Filtra ejercicios con menos de 3 series programadas (muestra
  insuficiente). Es el diagnóstico alternativo: un ejercicio puntual que se cae siempre,
  independientemente de dónde lo pongas.

Cada fila lleva `dias` (cuántos días distintos la sostienen) y la respuesta trae
`dias_analizados` — **no saques conclusiones de filas apoyadas en 1-2 días**, esperá a tener
más volumen de datos.

**Solo cuenta días efectivamente entrenados** (con `fecha`, no programados a futuro ni
saltados). Por eso `series_programadas` acá no va a coincidir con volúmenes de otras partes del
análisis — es un denominador distinto a propósito (adherencia condicional a "empezaste el día",
no adherencia global).

Ventana default 90 días (no 42): hacen falta varias semanas para que un patrón de posición
sea confiable, no ruido de una sola sesión mala.

### Progresión de un ejercicio puntual

Endpoint separado (no viene en `/analisis`):

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  "http://192.168.0.110:3001/api/coach/progresion/19?dias=180" | jq .
```

El `exercise_id` sale del bloque `ejercicios` opt-in de `/analisis` (`?incluir=ejercicios`) o de
`GET /api/exercises`.

**Por qué existe, y en qué se diferencia de lo que ya hay:** `/adherencia` dice si un ejercicio
*se completa*; `progresion_basicos` (bloque de `/analisis`) dice si un *básico* (Squat, Bench,
Deadlift) progresa. **Ninguna de las dos dice si un accesorio progresa** — un accesorio con 100%
de adherencia y cinco semanas clavado en el mismo peso es invisible en ambas. Este endpoint es
el único que lo muestra, porque **no filtra por `rastrea_e1rm`**: funciona con cualquier
ejercicio de la library.

Devuelve `sesiones` en orden cronológico **ascendente** — cada elemento es un día calendario
distinto, con sus series reales y tres señales agregadas:
- `mejor_e1rm` — el mejor e1RM **de confianza alta** de la sesión (RPE + tabla RTS, de
  `v_program_sets_e1rm`). `null` si ninguna serie lo tuvo: sin RPE, RPE < 7 o más de 10 reps
  proyectadas — lo normal en accesorios de reps altas, cuya progresión se lee en peso, reps y
  tonelaje. Cada serie de `series` trae su `e1rm` (o `null`) y su `e1rm_confianza`.
- `mejor_tonelaje` / `tonelaje_total` — el mejor tonelaje de una sola serie y la suma de todas.
- `rpe_min` / `rpe_max` — el rango de esfuerzo dentro de la sesión.

**Cómo leerlo:**
- `mejor_e1rm` plano sesión tras sesión = estancamiento.
- `mejor_e1rm` plano con `rpe_max` que sube = **regresión disfrazada de meseta**: mismo peso,
  cada vez más esfuerzo.
- `tonelaje_total` cayendo con `mejor_e1rm` estable = se sostiene el top set pero se caen las
  series de atrás — el volumen real de la sesión está bajando aunque el número "estrella" no lo
  muestre.

**Advertencia:** `mejor_e1rm` y `mejor_tonelaje` son máximos **independientes** — pueden salir de
series distintas de la misma sesión (ej. el mejor e1RM de la primera serie, el mejor tonelaje de
la segunda). No son "los valores de la mejor serie"; para ver la sesión real, mirá `series`.

Ignora series no completadas y series sin peso o sin reps. Si el mismo ejercicio aparece dos
veces en un mismo día (dos `program_days` del mismo día calendario, o dos `program_exercises`
del mismo día), se fusiona en una sola sesión — `day_ids` muestra de qué días vino, útil para
verificar la fusión o ir al día concreto.

**Ventana default 180 días** (no 90 ni 42): un accesorio se entrena ~1x/semana, así que 42 días
son apenas 6 sesiones — insuficiente para leer una tendencia. **`sesiones: []` con la ventana
default significa "no se entrenó en 180 días", no "nunca se entrenó"** — si esa distinción
importa, subí `?dias`.

Los ejercicios con `nombre_libre` (sin `exercise_id` fijo, "a elección") quedan fuera por
diseño: sin id de library no hay progresión que seguir. `404` si el `exercise_id` no existe en
la library; `200` con `sesiones: []` y la metadata del ejercicio si existe pero no se entrenó.

---

## Paso 4 — Construir la semana

- 4 días (o los que decidas): organizá el volumen por patrón de movimiento como venías haciendo
  (ej. un día con Squat + Bench como main, otro con Deadlift + Bench), pero eso es solo tu criterio
  de programación — no hace falta codificarlo en el campo `tipo`.
- `tipo` de cada día es **texto libre y opcional**: podés dejarlo sin mandar (`null`), o ponerle
  cualquier etiqueta corta que te sirva como referencia (ej. `"Piernas"`, `"Push"`, `"A"`). Ya no
  está restringido a los valores `"A"`/`"B"` — usalo solo si te aporta claridad, no es obligatorio
  para crear un día.
- `seccion` válidas: `"main"` (básicos), `"accesorio"`, `"core"`
- Usá los `exercise_id` de `analisis.ejercicios`

### Prescripción por serie vs. por ejercicio

Cada ejercicio tiene **dos niveles de prescripción**:

**Nivel ejercicio** — se muestra como resumen en la pantalla del día y como fallback del objetivo de cada serie:
- `reps_text` — string libre de resumen, ej. `"6-8"` o `"3×5"`
- `carga_text` — string libre, ej. `"~82.5 kg"` o `"~70% 1RM"`
- `rpe_text` — string libre, ej. `"7-8"`

**Nivel serie** — se muestra en la pantalla del ejercicio, junto a lo que el atleta carga en esa serie:
- `target_reps` — número entero, la meta de reps de esa serie concreta
- `target_rpe` — número decimal, el RPE objetivo de esa serie concreta
- `target_peso` — número (kg), la **carga objetivo de esa serie concreta**

**Regla:** `target_reps`, `target_rpe` y `target_peso` tienen prioridad en la vista, cada uno por
separado. Si los seteás, la app los muestra por serie; si los omitís (null), la app cae al
`reps_text`/`rpe_text`/`carga_text` del ejercicio respectivamente, como fallback.

**Importante — no uses `carga_text` para expresar cargas distintas por serie** (ej. no escribas
`"90/85 kg (top set)"`). Ese campo es un solo string a nivel ejercicio: la app lo muestra igual en
las 3 filas, así que cualquier intento de codificar "serie 1 pesa distinto que la 2 y 3" ahí generó
justamente el bug que reportó el atleta (carga sugerida repetida en todas las filas). Para cargas
distintas por serie, usá `target_peso` en cada objeto de `sets[]`. Reservá `carga_text` para un
resumen genérico (ej. `"~82.5 kg"` cuando todas las series pesan igual, o `"~70% 1RM"` si es relativo).

**Cuándo usar reps/RPE/peso distintos por serie:**
- Top set + back-off (serie 1 más pesada, 2-3 más livianas) — **este es el patrón correcto para el
  caso "S1: 90kg, S2-S3: 85kg"**:
  ```json
  { "n_serie": 1, "target_reps": 5, "target_rpe": 8, "target_peso": 90 },
  { "n_serie": 2, "target_reps": 5, "target_rpe": 7, "target_peso": 85 },
  { "n_serie": 3, "target_reps": 5, "target_rpe": 7, "target_peso": 85 }
  ```
- Series de activación o rampa (primera más liviana, última más pesada)
  ```json
  { "n_serie": 1, "target_reps": 6, "target_rpe": 6, "target_peso": 70 },
  { "n_serie": 2, "target_reps": 6, "target_rpe": 7, "target_peso": 77.5 },
  { "n_serie": 3, "target_reps": 6, "target_rpe": 8, "target_peso": 82.5 }
  ```
- Series AMRAP al final (última serie con más reps objetivo)
  ```json
  { "n_serie": 1, "target_reps": 5, "target_rpe": 7, "target_peso": 80 },
  { "n_serie": 2, "target_reps": 5, "target_rpe": 7, "target_peso": 80 },
  { "n_serie": 3, "target_reps": 8, "target_rpe": 9, "target_peso": 75 }
  ```
- Todas iguales (caso estándar, `target_peso` opcional si `carga_text` ya alcanza):
  ```json
  { "n_serie": 1, "target_reps": 5, "target_rpe": 7, "target_peso": 82.5 },
  { "n_serie": 2, "target_reps": 5, "target_rpe": 7, "target_peso": 82.5 },
  { "n_serie": 3, "target_reps": 5, "target_rpe": 7, "target_peso": 82.5 }
  ```

**Convención para `reps_text`:** usá solo el rango de reps sin el número de series delante — la app sabe cuántas series hay. Ej: `"6-8"` en vez de `"4×6-8"`. El número de series lo determinan los objetos `sets[]`.

---

## Mesociclos

Las semanas se agrupan en **mesociclos** (ej. "Acumulación octubre", "Fuerza pre-test") para que
el atleta no tenga que scrollear un listado plano de todas las semanas históricas. Cada semana
pertenece a un mesociclo (`mesociclo_id`) o queda suelta (`null`, "sin mesociclo").

**Importante — la numeración de `semana` se reinicia por mesociclo**, no es un contador global.
La semana 1 de "Fuerza pre-test" y la semana 1 de "Acumulación octubre" coexisten sin problema.

Endpoints (`/api/mesociclos`, mismo header `X-Coach-Key`):

```bash
# Listar mesociclos existentes (con n_semanas y max_semana ya vienen en analisis.mesociclos)
curl -s -H "X-Coach-Key: $COACH_API_KEY" http://192.168.0.110:3001/api/mesociclos | jq .

# Crear un mesociclo nuevo
curl -s -X POST -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "nombre": "Fuerza pre-test", "objetivo": "fuerza máxima", "notas": "Bloque de 6 semanas antes del test de 1RM" }' \
  http://192.168.0.110:3001/api/mesociclos

# Reasignar/renumerar una semana ya creada (útil para acomodar semanas viejas sin mesociclo)
curl -s -X PATCH -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "mesociclo_id": 3, "semana": 1 }' \
  http://192.168.0.110:3001/api/program/weeks/<id_de_la_semana>
```

**Al crear una semana nueva**: preguntale al atleta si sigue dentro del mesociclo actual o si
arranca uno nuevo (ej. terminó un bloque de acumulación y empieza uno de fuerza). Si sigue en el
mismo, mandá el `mesociclo_id` existente y numerá con `max_semana + 1` de ese mesociclo. Si es un
mesociclo nuevo, creálo primero (POST `/api/mesociclos`) y arrancá esa semana en `1`.

**Semanas sin mesociclo**: si el atleta te pide asignar semanas viejas (creadas antes de que
existieran los mesociclos) a un mesociclo, usá `PATCH /api/program/weeks/:id` con el
`mesociclo_id` correspondiente — no hace falta recrear la semana.

---

## Paso 5 — Guardar la semana

```bash
curl -s -X POST \
  -H "X-Coach-Key: $COACH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "semana": <max_semana_del_mesociclo+1>,
    "mesociclo_id": <id_del_mesociclo>,
    "nombre": "Acumulación semana 2",
    "bloque": "Acumulación · Semana 2 de 6",
    "notas": "Nota general del coach (opcional)",
    "days": [
      {
        "dia": 1,
        "tipo": "Piernas",
        "titulo": "Squat + Bench",
        "warmup": "5 min bici + movilidad cadera",
        "notas": "Foco en velocidad de la barra hoy. Si el squat sale liviano, sumá 2.5 kg.",
        "exercises": [
          {
            "exercise_id": 1,
            "seccion": "main",
            "reps_text": "3×5",
            "carga_text": "~82.5 kg",
            "rpe_text": "7",
            "notas": "Pausa 1s abajo. Codos pegados.",
            "sets": [
              { "n_serie": 1, "target_reps": 5, "target_rpe": 7 },
              { "n_serie": 2, "target_reps": 5, "target_rpe": 7 },
              { "n_serie": 3, "target_reps": 5, "target_rpe": 7 }
            ]
          },
          {
            "exercise_id": 3,
            "seccion": "main",
            "reps_text": "3×5",
            "carga_text": "~67.5 kg",
            "rpe_text": "7",
            "sets": [
              { "n_serie": 1, "target_reps": 5, "target_rpe": 7 },
              { "n_serie": 2, "target_reps": 5, "target_rpe": 7 },
              { "n_serie": 3, "target_reps": 5, "target_rpe": 7 }
            ]
          }
        ]
      }
    ]
  }' \
  http://192.168.0.110:3001/api/program/weeks
```

Respuesta exitosa: `{ "id": <week_id> }` con status 201.
Error 409 = semana con ese número ya existe.

**No mandes `fecha_plan`** — se eliminó (nunca se usaba en la práctica). La `fecha` real de cada
día se autosetea sola en el server apenas el atleta carga la primera serie, así que no hace falta
planificarla al crear la semana.

---

## Modificar ejercicios de una semana ya creada

Control completo ejercicio por ejercicio. Primero obtené los IDs del día:

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  http://192.168.0.110:3001/api/program/days/<day_id>
# → lista de exercises con su id, seccion, nombre, reps_text, rpe_text
```

### Agregar ejercicio a un día

```bash
curl -s -X POST \
  -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{
    "exercise_id": 22,
    "seccion": "accesorio",
    "reps_text": "3x10-12",
    "carga_text": "~60 kg",
    "rpe_text": "8",
    "sets": [
      { "n_serie": 1, "target_reps": 10, "target_rpe": 8 },
      { "n_serie": 2, "target_reps": 10, "target_rpe": 8 },
      { "n_serie": 3, "target_reps": 10, "target_rpe": 8 }
    ]
  }' \
  http://192.168.0.110:3001/api/program/days/<day_id>/exercises
```

### Eliminar ejercicio de un día

```bash
curl -s -X DELETE \
  -H "X-Coach-Key: $COACH_API_KEY" \
  http://192.168.0.110:3001/api/program/exercises/<exercise_id>
```

### Reordenar ejercicios de un día

```bash
curl -s -X POST \
  -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "ids": [12, 8, 5] }' \
  http://192.168.0.110:3001/api/program/days/<day_id>/exercises/reorder
```

`ids` tiene que traer **todos** los ejercicios del día (no un subconjunto), en el orden nuevo
deseado. Devuelve la lista ya reordenada. Usalo si sospechás (o confirmaste con
`GET /coach/adherencia`) que un día está mal ordenado — mové lo importante al principio.

### Borrar semana completa

```bash
curl -s -X DELETE \
  -H "X-Coach-Key: $COACH_API_KEY" \
  http://192.168.0.110:3001/api/program/weeks/<week_id>
# week_id viene de GET /api/program/weeks
```

---

## Editar un ejercicio ya prescrito (swap / cambio puntual)

Si el atleta pide cambiar un ejercicio de un día ya creado, **no recrees la semana**.
Primero obtené el `id` del ejercicio en ese día:

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  http://192.168.0.110:3001/api/program/days/<day_id>
```

Luego aplicá el cambio:

```bash
curl -s -X PATCH \
  -H "X-Coach-Key: $COACH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "exercise_id": 22, "reps_text": "8-10", "rpe_text": "8" }' \
  http://192.168.0.110:3001/api/program/exercises/<exercise_id>
```

Campos editables: `exercise_id` (swap), `nombre_libre`, `seccion`, `reps_text`, `carga_text`, `rpe_text`, `notas`.
Solo pisás los campos que mandás. Las series target/real no se tocan.

---

## Corregir la prescripción de una serie ya creada (target_reps/rpe/peso)

Si necesitás ajustar la meta de **una serie puntual** de un ejercicio ya prescrito (ej. corregir el
`target_peso` de la serie 1 porque te equivocaste, o subir el RPE objetivo de la última serie), no
hace falta borrar y recrear el ejercicio. Primero obtené el `id` de la serie:

```bash
curl -s -H "X-Coach-Key: $COACH_API_KEY" \
  http://192.168.0.110:3001/api/program/exercises/<exercise_id>
# → objeto con sets[], cada uno con su id, n_serie, target_reps, target_rpe, target_peso
```

Luego aplicá el cambio a esa serie:

```bash
curl -s -X PATCH \
  -H "X-Coach-Key: $COACH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "target_peso": 92.5 }' \
  http://192.168.0.110:3001/api/program/sets/<set_id>/target
```

Campos editables: `target_reps`, `target_rpe`, `target_peso`. Solo pisás los que mandás.
**No confundir con `PATCH /program/sets/<set_id>` (sin `/target`)** — ese es el endpoint que usa el
atleta para completar sus valores *reales* (`real_peso`/`real_reps`/`real_rpe`); este otro, con
`/target`, es el que usás vos para corregir lo *prescripto*.

---

## Notas del coach (3 niveles)

Podés dejarle notas al atleta en **tres niveles**, cada uno se muestra en su pantalla:

| Nivel | Campo | Dónde lo ve el atleta | Para qué |
|-------|-------|------------------------|----------|
| **Semana** | `notas` en el body de la semana | Pantalla de la semana, panel "Notas del coach" | Resumen del microciclo, objetivo del bloque, avisos generales |
| **Día** | `notas` en cada objeto `days[]` | Pantalla del día, panel "Notas del día" | Foco de la sesión, autorregulación ("si X sale liviano, sumá Y") |
| **Ejercicio** | `notas` en cada objeto `exercises[]` | Pantalla del ejercicio, panel "Notas del coach" | Técnica, tempo, cue específico, recordatorio de progresión |

Las notas aceptan **markdown mínimo**: `**negrita**` y listas con `-` al inicio de línea. Nada más (no headings, no links).

### Setear notas al crear la semana

Incluí el campo `notas` en el nivel que corresponda dentro del JSON de `POST /program/weeks` (ver ejemplo del Paso 5: día y ejercicio ya lo muestran).

### Editar/agregar notas en una semana ya creada

**Nota de la semana** — `PATCH /api/program/weeks/:id` con el campo `notas` (el mismo endpoint
que se usa para reasignar mesociclo/renumerar, ver sección **Mesociclos** arriba):

```bash
curl -s -X PATCH \
  -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "notas": "Semana de deload: bajamos volumen 40%, mantené la intensidad." }' \
  http://192.168.0.110:3001/api/program/weeks/<week_id>
```

**Nota de un día** — `PATCH /program/days/:id`:

```bash
curl -s -X PATCH \
  -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "notas": "Hoy priorizá descanso entre series pesadas: 3 min mínimo." }' \
  http://192.168.0.110:3001/api/program/days/<day_id>
```

Campos editables del día: `titulo`, `warmup`, `notas`. Solo pisás los que mandás; no toca ejercicios ni series. El `<day_id>` sale de `GET /program/weeks/<week_id>`.

**Nota de un ejercicio** — usá el `PATCH /program/exercises/:id` de la sección anterior con el campo `notas`:

```bash
curl -s -X PATCH \
  -H "X-Coach-Key: $COACH_API_KEY" -H "Content-Type: application/json" \
  -d '{ "notas": "**Tempo 3-1-1.** Si llegás a RPE 9 antes de la última serie, frená." }' \
  http://192.168.0.110:3001/api/program/exercises/<exercise_id>
```

Para **borrar** una nota, mandá `"notas": null`.
