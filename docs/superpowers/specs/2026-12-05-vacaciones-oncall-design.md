# Diseño: vacaciones por día y semanas on-call

Fecha: 2026-12-05 · Estado: borrador para aprobación · Versión objetivo: v23

## Intención

La empresa tiene políticas nuevas de asistencia a la oficina y la app debe contar la meta como la empresa:

1. **Vacaciones:** cada día de vacaciones resta **1 día de oficina** de la meta del mes. 6 días hábiles de vacaciones → la meta baja 6.
2. **On-call:** se está de soporte 24/7 **una semana completa**. Esa semana no hay que ir a la oficina y cuenta como si se hubiera cumplido. Cada semana la app vuelve a preguntar si se está de on-call.

Éxito: la tarjeta del mes muestra la meta y el avance que la empresa espera, sin tener que hacer cuentas a mano, y marcar el on-call cuesta un toque desde el aviso o desde la app.

## Metas, no metas y anti-metas

- **Metas:** regla de vacaciones por día desde diciembre 2026; marcar y quitar on-call por semana desde el aviso de las 10:00 y desde la app; el on-call llega a todos los dispositivos y queda en el historial y en la hoja.
- **No metas:** mostrar el on-call como evento en Google Calendar; importar on-call creado a mano en Calendar; un aviso aparte para preguntar por el on-call (se descartó, opción C); cambiar la regla de los festivos.
- **Anti-metas:** cambiar la meta de noviembre 2026 o de meses anteriores; que una semana on-call "regale" visitas para otras semanas; romper la sincronización de días existente (títulos de Calendar, `TYPE_LBL`, Firestore `days`).

## Reglas (lo que decidió el usuario)

### Vacaciones (cambia RN-03 y RN-04 desde 2026-12)

- Se usa el estado existente 🏖️ **Día libre** (`'vacation'`). No hay tipo nuevo.
- Desde **diciembre 2026**: cada 🏖️ en un día **de lunes a viernes** resta 1 de la meta del mes. La cuota de la semana también baja: `sem − (1 si la semana tiene festivo o 🏖️ en fin de semana) − días hábiles de vacaciones`, mínimo 0.
- **Festivos: sin cambio**, 1 menos por semana con festivo (cualquier día, también fin de semana). Un 🏖️ en sábado o domingo sigue contando como festivo de esa semana (como hoy).
- Meta = `base − semanas con festivo/🏖️ de fin de semana − días hábiles de vacaciones`, mínimo 0.
- Noviembre 2026 y antes: sin cambio (1 menos por semana con festivo o día libre).
- Ejemplo diciembre 2026 (festivos 8 y 25; vacaciones del 21 al 31 = 8 días hábiles): hoy la meta es 9 (12 − 3); con la regla nueva es 2 (12 − 2 − 8).
- Decisión mía: un día que es festivo **y** 🏖️ (solo puede pasar si llega así desde Calendar) cuenta solo como festivo; no se descuenta dos veces.

### On-call (reglas nuevas)

- Se marca **por semana** (lunes a domingo, RN-02).
- **Cuenta:** la semana on-call queda cubierta. Se acredita como visitas la cuota de esa semana en ese mes: `min(cuota de la semana, días de lunes a viernes de esa semana dentro del mes que no son festivo ni 🏖️)`. Normalmente 3; 2 con festivo; menos con vacaciones. Nunca regala visitas para otras semanas.
- **Semana que cruza de mes:** cada mes recibe su parte (misma fórmula). Ej.: semana 30 nov–6 dic → noviembre 1 (lunes 30), diciembre 3.
- **Visitas en semana on-call:** los 🏢 de esa semana cuentan como extra, además del crédito.
- **Avisos:** al marcar on-call se borran los avisos que quedan de esa semana y no se crean nuevos. Ningún día de una semana on-call es obligatorio (`must`) ni cuenta como día hábil libre (`open`).
- **Marcar desde el aviso:** el aviso de las **10:00** trae un enlace más, "📟 Estoy de on-call esta semana" (`a=oncall`), en cualquier día de una semana que aún no es on-call (si el lunes es festivo, pregunta el martes). Se registra con un toque solo si el código se verificó (RN-18), igual que las otras respuestas. La hoja de opciones del aviso también muestra el botón.
- **Marcar desde la app:** tocar el contador de la semana (el "2/3" a la izquierda de cada fila del calendario) abre una hoja: "📟 Estoy de on-call esta semana" o "Quitar on-call". Sirve para cualquier semana, pasada o futura. La fila on-call se ve así:
  ```
   L  M  M  J  V  S  D
   7  8  9 10 11 12 13   📟 3/3
  ```
- **Deshacer** durante 5 s al marcar o quitar, como con los días.
- **Historial:** queda registrado con origen (Manual / Aviso ✓…) y dispositivo, en la app y en la hoja.

## Enfoques considerados (para guardar el on-call)

| | Cómo | A favor | En contra |
|---|---|---|---|
| A | Registro propio por semana: `S.oncall`, colección Firestore `weeks`, sincronización propia | Modelo más limpio | Hay que republicar las reglas de Firestore a mano; sin Firebase igual hay que llevarlo por la hoja; casi el doble de código |
| **B (elegido)** | Por el historial compartido, como «Hoy no fui»: registro con nota en el lunes de la semana; gana el más reciente | Reusa Firestore `log`, la hoja y `pullSheet()`; sin cambios en reglas de Firestore ni en `save()/load()`; Deshacer = `deleteLog()` | Borrar el registro con 🗑 quita el on-call; hay que proteger estos registros del recorte de 1000 |
| C | Un estado de día `'oncall'` de lunes a viernes | Reusa la sincronización de días | Choca con 🏢/🏖️ en la misma semana; las versiones viejas rechazan el estado; 5 eventos por semana en Calendar |

El usuario delegó el cómo; elegí B.

## Diseño técnico (B)

### Datos

- Nuevas constantes en `nucleo/constantes.js`: `NOTA_ONCALL='📟 On-call'`, `NOTA_SIN_ONCALL='Sin on-call'` (≤ 32 caracteres: las reglas de Firestore ya aceptan cualquier `note` de hasta 32).
- Registro de on-call: `logChange({d:<lunes AAAA-MM-DD>, from:cur, to:cur, src, note:NOTA_ONCALL|NOTA_SIN_ONCALL, ...metaDelAviso})`, con `cur = S.data[lunes]||null` (igual que «Hoy no fui», para que `explained()` no se confunda).
- Estado derivado, función pura nueva en el núcleo: `semanasOnCall(log)` → `{ 'lunes': true }` con el registro más reciente (por `ts`) de cada lunes; si es `NOTA_SIN_ONCALL`, la semana no está on-call. Ignora claves que no son lunes.
- `entradaValida()` (`nucleo/registro.js`): `note` acepta `NOTA_NO_FUI`, `NOTA_ONCALL`, `NOTA_SIN_ONCALL`.
- `recortar()` (`funcionalidades/historial/registro.js`): al pasar de `MAX_LOG`, quita los más viejos **sin quitar** registros de on-call (son ≤ 52 al año). Decisión mía. La auditoría de seguridad (run-5) agregó un tope: solo se protegen los 200 más nuevos, para que filas de on-call de la hoja no salten `MAX_LOG`.
- `parseRow()` (`adaptadores/google-sheets.js`): las filas nuevas traen la columna W (JSON) con `note`, así que no hace falta más; la columna «Acción» debe decir "On-call" / "Sin on-call" para que la hoja se lea bien. Decisión mía.
- Borrar con 🗑 un registro de on-call lo oculta en todos los dispositivos y la semana vuelve al registro anterior (como «Hoy no fui»). Decisión mía.

### Meta (`nucleo/meta.js`, `nucleo/constantes.js`)

- `METAS` agrega la fila `{desde:'2026-12',base:12,sem:3,vacPorDia:true}`. `calcularMes()` usa `vacPorDia` de la regla del mes.
- `calcularMes(data,year,month,now,onCall={})` (parámetro nuevo con valor por defecto, para no romper llamadas existentes ni la paridad con v15):
  - por semana: `vacDias` (🏖️ lun–vie dentro del mes, que no son festivo), `hasAdj` (festivo o 🏖️ en fin de semana; con la regla vieja, también 🏖️ entre semana), `quota`, `oncall` (bool), `credito`, `visited` (🏢 + crédito);
  - `adjN` se mantiene como "semanas con festivo/día libre" para la regla vieja; agregar `vacN` (días de vacaciones descontados) y `oncallN`/créditos para la vista;
  - `open` excluye los días de semanas on-call;
  - mover a núcleo la fórmula de `cuota()` de `funcionalidades/mes/vista.js` (cuota visible de la semana en el mes) y usarla para el crédito; la vista la lee del resultado.
- Todos los que llaman a `calcularMes()` deben pasar `semanasOnCall(S.log)`: `renderMes()`, `tituloAviso()`, y cualquier otro (buscar con grep).

### Avisos (`nucleo/avisos.js`, `funcionalidades/avisos/`)

- `avisosDeseados()` y `avisoSobra()` reciben las semanas on-call: no se desean y sobran los avisos de días en semanas on-call.
- `RESPUESTAS` / `textoAviso(link, slot, onCall)`: el aviso `r10` de un día cuya semana no es on-call agrega "📟 Estoy de on-call esta semana" con `a=oncall`. El `r16` no cambia.
- Avisos ya creados: `reconcileReminders()` hoy hace un PATCH una sola vez a los que no tienen `&a=`. Debe hacer también PATCH a los `r10` que no tienen `a=oncall` (y no son de semana on-call), una sola vez cada uno.
- `readDeepLink()` acepta `a=oncall`. `registrar(link,'oncall',ok)` marca la semana de `link.d` (src `notif`, con `slot/ref/ok`), muestra Deshacer y llama a `syncRemindersForDate` para los días que quedan de esa semana.

### Pantalla (`funcionalidades/mes/vista.js`, `ui/`)

- El contador de la semana (`.week-ind`) pasa a ser un botón (accesible: `aria-label` "Semana del 7 al 13 de diciembre: 2 de 3. Marcar on-call") que abre una hoja con `showOv()`; en semanas on-call muestra 📟 y el crédito.
- Icono nuevo `IC.oncall` (SVG inline, como los demás).
- El desglose de semanas (`.bk-row`) muestra 📟 en semanas on-call.
- KPIs: con la regla nueva, "Meta 12−N" debe sumar semanas con festivo + días de vacaciones, y la etiqueta "Semanas con festivo o libre" cambia a algo como "Descuentos (festivos y vacaciones)". Con la regla vieja queda como hoy. El texto exacto lo decide quien construye.
- El historial del día (`openDaySheet`) del lunes muestra los registros de on-call con su nota ("📟 On-call · semana del 7 dic").
- La celda del día y su toque no cambian.

### Lo que no cambia

`TYPE_LBL`, `classify()`, Firestore `days` y sus reglas, `save()/load()`, la sincronización de días con Calendar, la regla de festivos.

## Pruebas

- `reglas.test.mjs`: reglas nuevas
  - vacaciones por día desde 2026-12 (ejemplo de diciembre: meta 2), noviembre sin cambio, festivo + 🏖️ no se descuenta dos veces, 🏖️ en fin de semana = festivo de la semana;
  - on-call: crédito 3, 2 con festivo, con vacaciones; cruce de mes (30 nov–6 dic → 1 y 3); 🏢 extra en semana on-call; `open`/`must` sin días de semanas on-call;
  - `semanasOnCall()`: el más reciente gana, «Sin on-call» quita, registros ocultos no cuentan, claves que no son lunes se ignoran;
  - avisos: sin avisos en semana on-call; enlace `a=oncall` solo en `r10`; `entradaValida()` acepta las notas nuevas y rechaza otras;
  - `recortar()` conserva los registros de on-call.
- `equivalencia.test.mjs`: escenarios con fechas desde diciembre 2026 con 🏖️ entre semana cambiarán (meta) y cambiará el texto de los avisos `r10`. Revisar que la diferencia sea la esperada y agregar las líneas a `tests/entorno/como-v15.mjs`. No tocar `tests/referencia-v15/`.
- `estructura.test.mjs`: si se agrega un archivo en `js/`, agregarlo a `JS` en `sw.js`.

## Publicación

- Subir `VERSION` (sw.js) y `APP_VER` a **v23**.
- README: actualizar RN-03, RN-04 y RN-18/RN-19; agregar las reglas de on-call (RN-31 en adelante) con su ubicación en el código; actualizar diagramas o tablas que mencionen la meta.
- Auditoría de seguridad obligatoria antes del commit (CLAUDE.md). Punto a revisar: el enlace `a=oncall` debe pasar por la misma verificación de código que las otras respuestas.
- Actualizar la app en **todos** los dispositivos: una v22 descarta (con aviso en consola) los registros con las notas nuevas.

## Lo que queda a criterio de quien construye

Textos exactos de la hoja de semana y de los KPIs, el dibujo del icono 📟, el estilo de la fila on-call (con los tokens de `:root`), y cómo partir las funciones mientras respete las capas.
