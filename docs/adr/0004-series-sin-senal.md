# ADR 0004 — Series cargadas sin señal: el teléfono las guarda y pone la hora

**Estado:** aceptado
**Fecha:** 2026-12-29

En el gimnasio puede no haber señal, y la UI nueva guarda sola, sin botón: una serie perdida pasaría
inadvertida. Decidimos que **el teléfono guarda las series pendientes hasta que el server las
confirma**, aunque se cierre la app, y que **cada serie viaja con el momento en que se cargó**. Hasta
ahora la fecha y las horas del día salían siempre del reloj del server al recibir la serie; con envíos
diferidos, una serie enviada al día siguiente habría fechado mal el entrenamiento.

Si al reconectar hay diferencias, **ganan los valores reales del teléfono**: los reales los escribe el
atleta y los objetivos el coach, así que casi nunca se pisan. Si la serie ya no existe en el server,
la app avisa cuál no se pudo guardar; no la descarta en silencio.

## Considered Options

- **Seguir guardando solo en memoria:** descartado. Al salir del ejercicio sin señal, lo cargado se
  perdía.
- **Guardar en el teléfono pero fechar al recibir:** descartado. La fecha del día define a qué Semana
  de programa pertenece cada fecha (ADR 0003), así que el error se propagaba al análisis del coach.
- **Calcular el e1RM en el cliente mientras no hay señal:** descartado. El e1RM sale siempre de la
  vista del server (ADR 0002); duplicar la tabla RTS en el cliente abría la puerta a dos números
  distintos para la misma serie.

## Consequences

- Sin señal, una serie se ve como guardada en el teléfono, sin e1RM ni aviso de Récord. El e1RM
  aparece al reconectar y el Récord se ve en el resumen del día.
- iOS no envía nada con la app cerrada: lo pendiente sale recién cuando se vuelve a abrir. Hasta
  entonces el coach no lo ve.
- El server pasa a confiar en el reloj del teléfono para fechar las series. Quien no mande el momento
  de carga sigue usando el reloj del server, como antes.
