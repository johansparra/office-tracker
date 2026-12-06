# Vacaciones por día y semanas on-call — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Desde diciembre 2026 cada día hábil de vacaciones resta 1 de la meta, y una semana marcada on-call (desde la app o desde el aviso de las 10:00) cuenta como cumplida y no tiene avisos.

**Architecture:** La regla de vacaciones es una fila nueva en `METAS` (`vacPorDia`) que `calcularMes()` lee. El on-call se guarda como registro del historial con nota en el lunes de la semana (como «Hoy no fui»); `semanasOnCall(log)` (núcleo, puro) deriva qué semanas están on-call y se pasa a `calcularMes()`, `tituloAviso()` y a la lista de días sin aviso. La pantalla y el aviso solo escriben registros con `logChange()`.

**Tech Stack:** JavaScript con módulos ES sin compilación; pruebas con `node:test` + jsdom (`cd tests && npm test`, Node ≥ 22).

**Spec:** [docs/superpowers/specs/2026-12-05-vacaciones-oncall-design.md](../specs/2026-12-05-vacaciones-oncall-design.md)

## Global Constraints

- Sin dependencias nuevas ni paso de compilación. Estilo de `js/` y `css/`: líneas densas, comentarios en español, banners `═══`.
- Capas: `nucleo/` puro (sin DOM, red, almacenamiento ni reloj; lo verifica `estructura.test.mjs`). Las capas solo dependen hacia adentro.
- Todo archivo nuevo de `js/` va en la lista `JS` de `sw.js`.
- No cambiar `TYPE_LBL`. No tocar `tests/referencia-v15/`.
- Cambio de comportamiento a propósito → prueba en `reglas.test.mjs` y, si la equivalencia falla, actualizar `de` de la entrada existente en `tests/entorno/como-v15.mjs` (o agregar una entrada nueva). Cada `de` debe aparecer exactamente una vez.
- Errores: `reportar()` / `seguro()`; nunca `catch` vacío.
- Pantalla: colores solo con tokens de `:root`; animar solo `transform`/`opacity`; hover dentro de `@media (hover:hover) and (pointer:fine)`.
- Textos fijos: `NOTA_ONCALL='📟 On-call'`, `NOTA_SIN_ONCALL='Sin on-call'`, `RESPUESTAS.oncall='📟 Estoy de on-call esta semana'`, botones de la hoja de semana `📟 Estoy de on-call esta semana` / `Quitar on-call`, KPI con la regla nueva `Descuentos por festivo y vacaciones`, `#bk-sub` con la regla nueva `cuota 3 · 1 menos por festivo y por cada día de vacaciones`.
- Fila nueva exacta: `{desde:'2026-12',base:12,sem:3,vacPorDia:true}`.
- Versión **v23**: `VERSION` en `sw.js` y `APP_VER` en `js/nucleo/constantes.js`.
- **Commits:** el hook `.githooks/pre-commit` bloquea todo commit que toque `js/`, `css/`, `sw.js` o `index.html` sin una auditoría de seguridad registrada para ese código exacto. Por eso no hay commits por tarea: se trabaja en una rama y se hace **un solo commit en la Tarea 6**, después de la auditoría. Nunca `--no-verify`. No hacer push sin que el usuario lo pida.

## Review Focus

- Un mes entero de vacaciones: la meta no baja de 0 y la tarjeta dice «Meta cumplida» sin errores → prueba en Tarea 1.
- Semana que cruza de mes: marcarla desde la primera fila de diciembre guarda el lunes de noviembre (`2026-11-30`) y suma en los dos meses → pruebas en Tareas 2 y 5.
- Borrar con 🗑 el registro de on-call: al terminar el Deshacer la semana deja de estar on-call → prueba en Tarea 4.
- Enlace `a=oncall` con un código que no se pudo verificar o de otro día: no marca nada y muestra las opciones → prueba en Tarea 4.
- On-call marcado en otro dispositivo (llega por el historial): este dispositivo borra los avisos de esa semana y no los vuelve a crear → prueba en Tarea 3.

---

### Tarea 0: Rama

- [ ] **Paso 1:** `git switch -c feat/vacaciones-oncall` y `git config core.hooksPath .githooks` (por si este clon no lo tiene).
- [ ] **Paso 2:** `cd tests && npm install && npm test` → todo en verde antes de empezar (línea base).

### Tarea 1: Vacaciones por día (RN-31)

**Files:**
- Modify: `js/nucleo/constantes.js` (`METAS`)
- Modify: `js/nucleo/meta.js` (`calcularMes`)
- Test: `tests/reglas.test.mjs`

**Interfaces:**
- Produces: `reglaMes(y,mo)` devuelve `{desde,base,sem,vacPorDia?}`; `calcularMes(data,year,month,now,onCall={})` (el parámetro `onCall` se usa en la Tarea 2; aquí solo se agrega con su valor por defecto). `adjN` pasa a significar **descuentos**: semanas con festivo (o 🏖️ en fin de semana) + días hábiles de vacaciones con la regla nueva. No se agregan campos nuevos al resultado (la paridad con v15 compara el objeto completo).

- [ ] **Paso 1: Pruebas que fallan** — en `reglas.test.mjs`, junto a RN-01…RN-10, con `const DIC=(data={},hoy=d(2026,12,1),oc)=>calcularMes(data,2026,11,hoy,oc);` y `const habiles=(desde,hasta)=>…` (claves lun–vie entre dos fechas, solo para armar datos):

```js
test('RN-31 desde diciembre 2026 cada día hábil de vacaciones resta 1 de la meta y de la cuota de su semana',()=>{
  assert.deepEqual(reglaMes(2026,11),{desde:'2026-12',base:12,sem:3,vacPorDia:true});
  assert.deepEqual(reglaMes(2026,10),{desde:'2026-11',base:12,sem:3});              // noviembre sigue con la regla anterior
  assert.equal(DIC().target,10); assert.deepEqual(DIC().ws.map(w=>w.quota),[3,2,3,2,3]);   // festivos mar 8 y vie 25
  const vac=Object.fromEntries(['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-28','2026-12-29','2026-12-30','2026-12-31'].map(k=>[k,'vacation']));
  assert.equal(DIC(vac).target,2); assert.equal(DIC(vac).adjN,10); assert.deepEqual(DIC(vac).ws.map(w=>w.quota),[3,2,3,0,0]);   // ejemplo del diseño
  const seis=Object.fromEntries(['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-21'].map(k=>[k,'vacation']));
  assert.equal(DIC(seis).target,4);                                               // 6 días seguidos: de 10 a 4
  assert.equal(DIC({'2026-12-16':'vacation'}).target,9); assert.equal(DIC({'2026-12-16':'vacation'}).ws[2].quota,2);
  assert.equal(DIC({'2026-12-19':'vacation','2026-12-20':'vacation'}).target,9);  // 🏖️ en fin de semana = festivo de la semana (una vez)
  assert.equal(DIC({'2026-12-08':'vacation'}).target,10);                         // festivo y 🏖️ el mismo día: no se descuenta dos veces
  assert.equal(calcularMes({'2026-11-11':'vacation','2026-11-12':'vacation'},2026,10,d(2026,11,2)).target,9);   // noviembre: 1 por semana
});
test('RN-31 un mes entero de vacaciones deja la meta en 0, nunca negativa',()=>{
  const todo={}; for(let i=1;i<=31;i++) todo[`2026-12-${String(i).padStart(2,'0')}`]='vacation';
  const s=DIC(todo); assert.equal(s.target,0); assert.ok(s.ws.every(w=>w.quota===0)); assert.equal(s.remaining,0); assert.equal(s.done,true);
});
```

- [ ] **Paso 2:** `cd tests && node --test reglas.test.mjs` → FALLA (`reglaMes(2026,11)` no tiene `vacPorDia`, la meta de diciembre con vacaciones es 9).
- [ ] **Paso 3: Implementar** — agregar la fila a `METAS` (y su comentario: «desde dic. 2026 cada día hábil de vacaciones resta 1, RN-31»). En `calcularMes()`, por semana: `hasAdj` = festivo, o 🏖️ en fin de semana, o (sin `vacPorDia`) 🏖️ entre semana; con `vacPorDia`, cada 🏖️ lun–vie que no es festivo suma a `vac`; `quota=Math.max(0,sem-(hasAdj?1:0)-vac)`; `adjN` = semanas con `hasAdj` + total de `vac`. Sin `vacPorDia` el resultado debe ser idéntico al de hoy.
- [ ] **Paso 4:** `node --test reglas.test.mjs paridad.test.mjs equivalencia.test.mjs` → PASA (la equivalencia carga `METAS` como en la v15 por la entrada RN-01 de `como-v15.mjs`; la paridad compara hasta octubre 2026).

### Tarea 2: On-call en el núcleo (RN-32)

**Files:**
- Create: `js/nucleo/oncall.js`
- Modify: `js/nucleo/constantes.js` (notas), `js/nucleo/meta.js` (`calcularMes`), `js/nucleo/registro.js` (`entradaValida`), `sw.js` (lista `JS`: `'nucleo/oncall'`)
- Test: `tests/reglas.test.mjs`, `tests/seguridad.test.mjs`

**Interfaces:**
- Consumes: `calcularMes(...,onCall)` de la Tarea 1.
- Produces:
  - `NOTA_ONCALL='📟 On-call'`, `NOTA_SIN_ONCALL='Sin on-call'` en `constantes.js`.
  - `lunesDe(key:string):string` — clave del lunes de la semana de `key`.
  - `semanasOnCall(log:Array):{[lunes:string]:true}` — por cada lunes, el registro con nota on-call/sin on-call de `ts` mayor (empate: el que va después en el arreglo); solo quedan los que terminan en `NOTA_ONCALL`. Ignora claves inválidas o que no son lunes.
  - `diasOnCall(onCall):{[dia:string]:true}` — los 7 días (lun–dom) de cada semana on-call.
  - `esRegistroOnCall(e):boolean` — `e.note` es `NOTA_ONCALL` o `NOTA_SIN_ONCALL`.
  - `calcularMes(data,year,month,now,onCall)`: en una semana on-call `w.visited` = 🏢 de la semana + crédito, con crédito = `min(w.quota, días lun–vie de esa semana dentro del mes que no son festivo ni 🏖️)`; sus días no cuentan en `openDays` ni en `open` (y por eso nunca en `must`).

- [ ] **Paso 1: Pruebas que fallan** (`reglas.test.mjs`, importando `../js/nucleo/oncall.js`):

```js
test('RN-32 una semana on-call cuenta como cumplida: suma la cuota de esa semana en el mes',()=>{
  const oc=k=>({[k]:true});
  assert.equal(DIC({},d(2026,12,1),oc('2026-12-14')).visited,3);
  assert.equal(DIC({},d(2026,12,1),oc('2026-12-07')).visited,2);                     // semana con festivo
  assert.equal(DIC({'2026-12-16':'vacation'},d(2026,12,1),oc('2026-12-14')).remaining,7);   // meta 9, crédito 2
  assert.equal(DIC({'2026-12-15':'office'},d(2026,12,1),oc('2026-12-14')).visited,4);  // la visita en semana on-call es extra
  assert.equal(calcularMes({},2026,10,d(2026,11,2),oc('2026-11-30')).visited,1);       // cruza de mes: noviembre recibe 1 (lun 30)
  assert.equal(DIC({},d(2026,12,1),oc('2026-11-30')).visited,3);                       // …y diciembre 3
});
test('RN-32 los días de una semana on-call no son días libres ni obligatorios',()=>{
  const s=DIC({},d(2026,12,1),{'2026-12-14':true});
  assert.equal(DIC().open.length,21); assert.equal(s.open.length,16); assert.ok(!s.open.some(k=>k>='2026-12-14'&&k<='2026-12-18'));
  const t=DIC({},d(2026,12,14),{'2026-12-21':true,'2026-12-28':true});              // crédito 2 + 3 → faltan 5 en 5 días
  assert.deepEqual(t.must,['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18']);
  assert.deepEqual(DIC({},d(2026,12,14)).must,[]);                                      // sin on-call hay margen
});
test('RN-32 semanasOnCall: gana el registro más reciente de cada lunes',()=>{
  const log=[{id:'a1',ts:1,d:'2026-12-14',note:'📟 On-call'},{id:'a2',ts:2,d:'2026-12-21',note:'📟 On-call'},{id:'a3',ts:3,d:'2026-12-21',note:'Sin on-call'},
    {id:'a4',ts:4,d:'2026-12-16',note:'📟 On-call'},{id:'a5',ts:5,d:'2026-12-28',note:'Hoy no fui'},
    {id:'a6',ts:7,d:'2027-01-04',note:'Sin on-call'},{id:'a7',ts:6,d:'2027-01-04',note:'📟 On-call'},{id:'a8',ts:8,d:'mal',note:'📟 On-call'}];
  assert.deepEqual(O.semanasOnCall(log),{'2026-12-14':true});
  assert.deepEqual(Object.keys(O.diasOnCall({'2026-12-14':true})),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
  assert.equal(O.lunesDe('2026-12-16'),'2026-12-14'); assert.equal(O.lunesDe('2026-12-20'),'2026-12-14'); assert.equal(O.lunesDe('2026-12-01'),'2026-11-30');
});
```

En `seguridad.test.mjs`, en la prueba de `entradaValida`: `note:'📟 On-call'` y `note:'Sin on-call'` → `true`; `note:'otra'` → `false`.

- [ ] **Paso 2:** `node --test reglas.test.mjs seguridad.test.mjs` → FALLA (no existe `nucleo/oncall.js`).
- [ ] **Paso 3: Implementar** `nucleo/oncall.js` (banner `═══ SEMANAS ON-CALL (RN-32, RN-33)`; importa solo `constantes.js` y `fechas.js`), las notas en `constantes.js`, `entradaValida()` acepta las tres notas, `'nucleo/oncall'` en `JS` de `sw.js`. En `calcularMes()`, dentro de cada semana: `const oc=!!onCall[toKey(w.mon)]`; contar `hab` (lun–vie del mes sin festivo ni 🏖️); `openDays` solo si `!oc`; `visited:visited+(oc?Math.min(quota,hab):0)`. En el bucle de `open` (RN-07) saltar días con `onCall[toKey(monday(d))]` (importar `monday` de `fechas.js`).
- [ ] **Paso 4:** `npm test` (todo) → PASA. `estructura.test.mjs` confirma la lista de `sw.js`.

### Tarea 3: Avisos con on-call (RN-33, parte avisos)

**Files:**
- Modify: `js/nucleo/constantes.js` (`RESPUESTAS`), `js/nucleo/avisos.js` (`textoAviso`, `cuerpoAviso`, `tituloAviso`), `js/funcionalidades/avisos/programar.js`
- Modify: `tests/entorno/como-v15.mjs` (entradas «RN-18 enlaces para responder con un toque» y «RN-18 poner los enlaces nuevos en los avisos que ya existían»: actualizar `de` a las líneas nuevas)
- Test: `tests/reglas.test.mjs`

**Interfaces:**
- Consumes: `semanasOnCall`, `diasOnCall` (Tarea 2).
- Produces:
  - `RESPUESTAS.oncall='📟 Estoy de on-call esta semana'` (último; `readDeepLink()` ya acepta toda clave de `RESPUESTAS`).
  - `textoAviso(link, conOnCall=false)` — incluye la línea de on-call (antes de «Ver todas las opciones») solo con `conOnCall`.
  - `cuerpoAviso(...)` pasa `slot==='r10'`.
  - `tituloAviso(key,slot,data,now,onCall={})` — pasa `onCall` a `calcularMes()`.
  - En `programar.js`: `noFui()` devuelve también `diasOnCall(semanasOnCall(S.log))` (los días de semanas on-call no tienen avisos y los existentes sobran); `titulo()` pasa `semanasOnCall(S.log)`; el PATCH de `reconcileReminders()` actualiza una vez los `r10` sin `&a=oncall`:
    ```js
    if(p.nonce&&(!ev.description?.includes('&a=')||p.slot==='r10'&&!ev.description.includes('&a=oncall'))){ const r=await actualizarEvento(ev.id,{description:textoAviso(`${APP_URL}?d=${p.date}&r=${p.slot}&n=${p.nonce}`,p.slot==='r10')}); if(r?.notFound) delete fresh[k]; }
    ```

- [ ] **Paso 1: Pruebas que fallan** (`reglas.test.mjs`):

```js
test('RN-33 el aviso de las 10:00 trae el enlace de on-call; el de las 4:30 no',()=>{
  const u='https://x/?d=2026-12-14&r=r10&n=abcd1234';
  assert.equal(cuerpoAviso('2026-12-14','r10','abcd1234','t','https://x/').description,
    `Responde con un toque:\n\n🏢 Fui a la oficina\n${u}&a=office\n\n❌ Hoy no fui\n${u}&a=none\n\n🏖️ Día libre\n${u}&a=vacation\n\n📟 Estoy de on-call esta semana\n${u}&a=oncall\n\nVer todas las opciones:\n${u}`);
  assert.ok(!cuerpoAviso('2026-12-14','r16','abcd1234','t','https://x/').description.includes('oncall'));
});
test('RN-33 el crédito on-call cambia qué días son obligatorios en el aviso',()=>{
  const oc={'2026-12-21':true,'2026-12-28':true};
  assert.equal(tituloAviso('2026-12-15','r10',{},d(2026,12,14),oc),'⚠️ Hoy tienes que ir a la oficina');
  assert.equal(tituloAviso('2026-12-15','r10',{},d(2026,12,14)),C.slotOf('r10').title);
});
test('RN-33 una semana on-call (también marcada en otro dispositivo) no tiene avisos; los r10 viejos reciben el enlace una vez',async()=>{
  const otro={id:'oc01',ts:ms('2026-10-06T08:00:00'),d:'2026-10-19',from:null,to:null,src:'manual',note:'📟 On-call',dev:'otro',up:true};
  const u='http://localhost:8765/?d=2026-10-08&r=r10&n=aaaa0006';   // aviso r10 con el texto de v19–v22 (sin on-call)
  const viejo={...cuerpoAviso('2026-10-08','r10','aaaa0006',C.slotOf('r10').title,'http://localhost:8765/'),
    description:`Responde con un toque:\n\n🏢 Fui a la oficina\n${u}&a=office\n\n❌ Hoy no fui\n${u}&a=none\n\n🏖️ Día libre\n${u}&a=vacation\n\nVer todas las opciones:\n${u}`};
  const a=await conSesion({ls:{'ot-data-v2':{v:3,data:{},log:[otro]}}},[cuerpoAviso('2026-10-20','r16','aaaa0007',C.slotOf('r16').title,'http://localhost:8765/'),viejo]);
  try{
    const S=a.getS(), de=k=>a.google.vivos(S.calId).filter(e=>e.extendedProperties?.private?.date===k);
    for(const k of ['2026-10-19','2026-10-20','2026-10-21','2026-10-22','2026-10-23']) assert.equal(de(k).length,0,k);
    assert.equal(de('2026-10-26').length,2);
    assert.match(de('2026-10-08').find(e=>e.extendedProperties.private.slot==='r10').description,/&a=oncall/);
    const parches=()=>a.google.log.filter(l=>l.m==='PATCH'&&l.b?.description).length, n=parches();
    await a.evento('online'); await a.avanzar(1000);
    assert.equal(parches(),n,'no se vuelve a escribir');
  }finally{ a.cerrar(); }
});
```

- [ ] **Paso 2:** `node --test reglas.test.mjs` → FALLA.
- [ ] **Paso 3: Implementar** según Interfaces. Actualizar el comentario del PATCH («RN-18/33: … y los r10 sin el enlace de on-call, una vez»).
- [ ] **Paso 4:** `npm test` → PASA. Si `equivalencia.test.mjs` falla con «comoV15 … se esperaba 1 coincidencia», poner en `de` el texto nuevo exacto de esas dos entradas; `a` no cambia. `paridad.test.mjs` sigue pasando porque la línea de on-call va antes de «Ver todas las opciones» (la descripción termina igual).

### Tarea 4: Marcar on-call desde el aviso; recorte del historial (RN-33)

**Files:**
- Create: `js/funcionalidades/marcar-dia/oncall.js` (y `'funcionalidades/marcar-dia/oncall'` en `JS` de `sw.js`)
- Modify: `js/funcionalidades/avisos/enlace.js` (`registrar`, botón en la hoja de opciones), `js/funcionalidades/historial/registro.js` (`recortar`), `js/ui/render.js` (pasa `semanasOnCall(S.log)` a `calcularMes`), `js/ui/iconos.js` (`IC.oncall`)
- Modify: `tests/entorno/como-v15.mjs` (entrada nueva: la línea del botón on-call de la hoja de opciones de `enlace.js` → `a:""`)
- Test: `tests/reglas.test.mjs`

**Interfaces:**
- Consumes: `lunesDe`, `NOTA_ONCALL`, `NOTA_SIN_ONCALL`, `esRegistroOnCall` (Tarea 2); `syncRemindersForDate` (programar.js).
- Produces:
  - `marcarOnCall(key:string, on:boolean, src:'manual'|'notif'='manual', meta={}):void` — escribe `logChange({d:lunesDe(key),from:cur,to:cur,src,note:on?NOTA_ONCALL:NOTA_SIN_ONCALL,...meta})` con `cur=S.data[lunes]||null` (como «Hoy no fui», para que `explained()` no se confunda); `save(); render()`; si `online()`, `enqueue` de `syncRemindersForDate` para lun–vie de esa semana y luego `render`; toast con `avisoConDeshacer(\`${IC.oncall}${on?'On-call':'Sin on-call'} <small>semana del ${fmtDay(lunes)}</small>\`, deshacer)`, donde deshacer = `deleteLog([e.id])`, `render()` y la misma resincronización.
  - `openWeekSheet(lunes:string):void` — se implementa en la Tarea 5 en este mismo archivo.
  - `IC.oncall` — SVG 16×16 en el estilo de `IC` (por ejemplo, un buscapersonas o un teléfono con ondas).
  - `registrar(link,'oncall',ok)` → `marcarOnCall(link.d,true,'notif',{slot,ref,ok})`.
  - `recortar()` quita los más viejos **sin quitar** registros con `esRegistroOnCall`.

- [ ] **Paso 1: Pruebas que fallan** (`reglas.test.mjs`):

```js
test('RN-33 desde el aviso: «on-call» verificado marca la semana con un toque y se puede deshacer',async()=>{
  const ls={'ot-data-v2':{v:3,data:{},nonces:{abcdef12:{d:'2026-10-07',slot:'r10'}}}};
  let a=await app({url:'http://localhost:8765/?d=2026-10-07&r=r10&n=abcdef12&a=oncall',ls});
  try{
    const e=a.getS().log.at(-1);
    assert.deepEqual([e.d,e.note,e.src,e.ok,e.slot,e.ref],['2026-10-05','📟 On-call','notif','ok','r10','abcdef12']);
    assert.equal(a.$('#sheet').style.display,'none'); assert.equal(a.$('#toast-undo').hidden,false);
    await a.clic('#toast-undo'); await a.avanzar(100);
    assert.ok(!a.getS().log.some(x=>x.id===e.id),'deshacer oculta el registro');
  }finally{ a.cerrar(); }
  a=await app({url:'http://localhost:8765/?d=2026-10-08&r=r10&n=abcdef12&a=oncall',ls});   // código de otro día
  try{ assert.equal(a.getS().log.length,0); assert.ok(a.$('[data-pick="oncall"]')); }finally{ a.cerrar(); }
});
test('RN-33 desde la hoja de opciones: on-call borra los avisos que quedan de la semana; al deshacer vuelven',async()=>{
  const a=await conSesion({url:'http://localhost:8765/?d=2026-10-07&r=r10&n=0123abcd'});
  try{
    const av=k=>a.google.vivos(a.getS().calId).filter(e=>e.extendedProperties?.private?.kind==='reminder'&&e.extendedProperties.private.date===k);
    await a.clic('[data-pick="oncall"]'); await a.avanzar(100);
    for(const k of ['2026-10-07','2026-10-08','2026-10-09']) assert.equal(av(k).length,0,k);
    assert.equal(av('2026-10-13').length,2);                          // lunes 12 es festivo; la semana siguiente sigue igual
    await a.clic('#toast-undo'); await a.avanzar(6000);
    assert.equal(av('2026-10-08').length,2,'vuelven los avisos');
  }finally{ a.cerrar(); }
});
test('RN-33 borrar con 🗑 el registro de on-call quita el on-call al terminar el Deshacer',async()=>{
  const r={id:'oc02',ts:ms('2026-10-06T08:00:00'),d:'2026-10-05',from:null,to:null,src:'manual',note:'📟 On-call',dev:'x'};
  const a=await app({ls:{'ot-data-v2':{v:3,data:{},log:[r]}}});
  try{
    assert.equal(a.$('.hc-num').textContent,'2');                     // crédito de la semana del 5 oct (regla v15: cuota 2)
    await a.clic('[data-del="oc02"]'); await a.avanzar(6000);
    assert.equal(a.$('.hc-num').textContent,'0');
  }finally{ a.cerrar(); }
});
test('RN-30/33 al recortar el historial no se pierden los registros de on-call',async()=>{
  const log=[{id:'oc03',ts:999,d:'2026-09-07',from:null,to:null,src:'manual',note:'📟 On-call',dev:'x'},
    ...Array.from({length:1005},(_,i)=>({id:`id${i}`,ts:1000+i,d:'2026-09-01',from:null,to:'office',src:'manual',dev:'x'}))];
  const a=await app({ls:{'ot-data-v2':{v:3,data:{},log}}});
  try{ await a.tocarDia('2026-10-08'); assert.equal(a.getS().log.length,1000); assert.ok(a.getS().log.some(e=>e.id==='oc03')); }finally{ a.cerrar(); }
});
```

- [ ] **Paso 2:** `node --test reglas.test.mjs` → FALLA.
- [ ] **Paso 3: Implementar** según Interfaces. En la hoja de opciones de `openNotifSheet`, agregar `<button class="btn-s opt press" data-pick="oncall">${IC.oncall}<span>Estoy de on-call esta semana</span></button>` antes de «Cerrar». Actualizar el comentario de cabecera de `enlace.js` (`a=office|none|vacation|oncall`).
- [ ] **Paso 4:** `npm test` → PASA (con la entrada nueva de `como-v15.mjs` para el botón, si la equivalencia la necesita; si la entrada no se aplica en ningún archivo, `verificarComoV15` lo dice).

### Tarea 5: Pantalla — botón de semana, hoja on-call, textos e historial

**Files:**
- Modify: `js/funcionalidades/marcar-dia/oncall.js` (`openWeekSheet`), `js/funcionalidades/mes/vista.js`, `js/funcionalidades/historial/historial-dia.js`, `js/funcionalidades/historial/tarjeta.js`, `js/nucleo/registro.js` (`srcText`), `js/adaptadores/google-sheets.js` (`logRow`), `css/styles.css`
- Modify: `tests/entorno/como-v15.mjs` (actualizar `de` de: «Pantalla v21: «Semanas con festivo o libre»», «Pantalla v21: cuota por semana…», «Pantalla v21: semana a semana plegable…»)
- Test: `tests/reglas.test.mjs`, `tests/paridad.test.mjs` (no debería cambiar; verificar)

**Interfaces:**
- Consumes: `marcarOnCall` (Tarea 4), `semanasOnCall`, `esRegistroOnCall`, `reglaMes().vacPorDia`.
- Produces:
  - `.week-ind` es un `<button>` en **todas** las filas, con `data-lun="${toKey(w.mon)}"`, clases actuales (`none`/`done`/`adj`) más `oncall` si la semana está on-call; contenido `${oc?IC.oncall:wD?IC.check:w.visited}<small>/${q}</small>` (vacío si `q===0` y no es on-call); `aria-label` «Semana del {fmtDay(lunes)}: {visited} de {q}{, on-call}. Toca para marcar on-call».
  - `openWeekSheet(lunes)`: `openSheet()` con título «Semana del {fmtDay(lunes)} al {fmtDay(domingo)}», un párrafo (on-call: «📟 Estás de on-call: esta semana cuenta como cumplida.»; si no: «Si estás de soporte 24/7 esta semana, no tienes que ir: cuenta como cumplida.»), y botones `data-oc="on"` («📟 Estoy de on-call esta semana», `btn-p`) **o** `data-oc="off"` («Quitar on-call»), más `data-oc="close"` («Cerrar», `btn-ghost`). Elegir cierra la hoja y llama a `marcarOnCall(lunes,on)`.
  - `#bk-row`: ícono `IC.oncall` en semanas on-call (antes que check/festivo).
  - Con `vacPorDia`: KPI `Descuentos por festivo y vacaciones` y `#bk-sub` `cuota ${sem} · 1 menos por festivo y por cada día de vacaciones`; sin `vacPorDia`, los textos de hoy.
  - Historial (hoja del día y tarjeta): un registro on-call muestra `${IC.oncall}${esc(e.note)} · semana completa` en lugar de «estado → estado».
  - `srcText()`: el origen manual agrega `· ${e.note}` si hay nota. `logRow()`: «Acción» = `ON-CALL` / `QUITAR ON-CALL` para registros on-call.
  - CSS: `button.week-ind` sin borde ni fondo de botón del navegador, `font:inherit`, ancho completo, `cursor:pointer`; `.week-ind.oncall` con tokens existentes; estado presionado/foco como los otros botones; hover solo en el media query.

- [ ] **Paso 1: Pruebas que fallan** (`reglas.test.mjs`):

```js
test('RN-33 en pantalla: tocar el contador de la semana marca y quita el on-call',async()=>{
  const a=await app({inicio:'2026-12-01T08:00:00'});
  try{
    assert.equal(a.$('.week-ind').dataset.lun,'2026-11-30','la primera fila de diciembre es la semana del 30 nov');
    assert.equal(a.$('#bk-sub').textContent,'cuota 3 · 1 menos por festivo y por cada día de vacaciones');
    assert.match(a.$('#stats').textContent,/Descuentos por festivo y vacaciones/);
    await a.clic('.week-ind[data-lun="2026-12-14"]'); await a.clic('[data-oc="on"]'); await a.avanzar(100);
    const w=a.$('.week-ind[data-lun="2026-12-14"]');
    assert.ok(w.classList.contains('oncall')); assert.match(w.getAttribute('aria-label'),/on-call/);
    assert.equal(a.$('.hc-num').textContent,'3');
    await a.clic('.week-ind[data-lun="2026-12-14"]'); assert.ok(a.$('[data-oc="off"]'));
    await a.clic('[data-oc="off"]'); await a.avanzar(100);
    assert.equal(a.$('.hc-num').textContent,'0');
    const e=a.getS().log.at(-1); assert.deepEqual([e.d,e.note,e.src],['2026-12-14','Sin on-call','manual']);
  }finally{ a.cerrar(); }
});
test('RN-33 el registro de on-call se lee bien en el historial y en la hoja',async()=>{
  const e={id:'oc04',ts:ms('2026-12-01T08:00:00'),d:'2026-12-14',from:null,to:null,src:'manual',note:'📟 On-call',dev:'x'};
  assert.equal(R.srcText(e),'Manual (toque en la app) · 📟 On-call');
  const a=await app({inicio:'2026-12-01T08:00:00',ls:{'ot-data-v2':{v:3,data:{},log:[e]}}});
  try{
    assert.equal(a.mod('adaptadores/google-sheets.js').logRow(e,1.8e12)[4],'ON-CALL');
    a.mod('funcionalidades/historial/historial-dia.js').openDaySheet('2026-12-14');
    assert.match(a.$('#sheet-body').textContent,/On-call · semana completa/);
  }finally{ a.cerrar(); }
});
```

- [ ] **Paso 2:** `node --test reglas.test.mjs` → FALLA.
- [ ] **Paso 3: Implementar** según Interfaces. En `renderMes()`: `const oc=semanasOnCall(S.log)` al inicio y, al final, `document.querySelectorAll('.week-ind[data-lun]').forEach(el=>el.addEventListener('click',()=>openWeekSheet(el.dataset.lun)))`.
- [ ] **Paso 4:** `npm test` → PASA. La prueba «v21 la pantalla usa la cuota del mes…» (noviembre) debe seguir pasando sin cambios: `none` en la primera fila y textos de la regla anterior. Si la equivalencia falla, actualizar `de` de las tres entradas de `vista.js` en `como-v15.mjs` con el texto nuevo exacto; `a` no cambia.
- [ ] **Paso 5: Revisión visual** — `python -m http.server 8000` desde la raíz, abrir `http://localhost:8000` a 390 px de ancho: la fila on-call se ve distinta, el botón de semana es fácil de tocar (≥ 44 px de alto), la hoja se abre y se cierra con su animación, y con `prefers-reduced-motion` no hay animación.

### Tarea 6: Documentación, versión, auditoría y commit

**Files:**
- Modify: `README.md` (RN-03 y RN-04: «hasta noviembre 2026; desde diciembre ver RN-31»; RN-18/RN-19: respuesta on-call; RN-31, RN-32, RN-33 nuevas con ubicación en el código; árbol de archivos con `nucleo/oncall.js` y `funcionalidades/marcar-dia/oncall.js`; conteo de pruebas de `reglas.test.mjs`; «RN-01…RN-30» → «RN-01…RN-33»), `CLAUDE.md` (mismo rango de reglas; una línea sobre el on-call en «Quota logic» y «Reminders»), `sw.js` (`VERSION='v23'`), `js/nucleo/constantes.js` (`APP_VER='v23'`)
- Add: `docs/superpowers/specs/2026-12-05-vacaciones-oncall-design.md`, `docs/superpowers/plans/2026-12-05-vacaciones-oncall.md`

- [ ] **Paso 1:** Subir la versión en los dos lugares; actualizar README y CLAUDE.md.
- [ ] **Paso 2:** `cd tests && npm test` → todo PASA (incluida la paridad de versión en `estructura.test.mjs`).
- [ ] **Paso 3:** Skill `security-audit` en modo auditoría completa, salida fuera del repo (`~/security-audit-skill/office-tracker/run-N`); validar con `node seguridad/auditoria.mjs validar <run-dir>`. Punto a revisar: `a=oncall` pasa por la misma verificación de código que las otras respuestas; los textos de notas llegan escapados a la pantalla.
- [ ] **Paso 4:** Corregir hallazgos confirmados y re-auditar lo corregido (corrida acotada que lee la anterior).
- [ ] **Paso 5:** `node seguridad/auditoria.mjs registrar <run-dir>` y `git add seguridad/ultima-auditoria.json`.
- [ ] **Paso 6: Commit** (un solo commit con código, pruebas, docs y la auditoría):

```bash
git add js css sw.js tests README.md CLAUDE.md docs/superpowers seguridad/ultima-auditoria.json
git commit -m "v23: vacaciones por día y semanas on-call"
```

Expected: el hook acepta el commit. Push solo si el usuario lo pide.
