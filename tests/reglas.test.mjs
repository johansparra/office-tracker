// REGLAS DE NEGOCIO RN-01..RN-30 (README §1): cada regla con valores esperados escritos a mano.
// Las reglas puras se prueban directo contra js/nucleo; las que dependen de Google o de la pantalla,
// con la app completa en el navegador simulado.

import './entorno/zona.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './entorno/cargar.mjs';
import { eventoDia, CID, SCOPE } from './escenarios.mjs';

const C=await import('../js/nucleo/constantes.js');
const F=await import('../js/nucleo/fechas.js');
const { holidays, getHol, easter }=await import('../js/nucleo/festivos.js');
const { calcularMes, estadoMes, weeks, reglaMes }=await import('../js/nucleo/meta.js');
const { siguienteEstado, tipoValido }=await import('../js/nucleo/marcado.js');
const { avisosDeseados, avisoSobra, diasNoFui, tituloAviso, cuerpoAviso }=await import('../js/nucleo/avisos.js');
const K=await import('../js/nucleo/conflictos.js');
const R=await import('../js/nucleo/registro.js');
const O=await import('../js/nucleo/oncall.js');

const d=(y,m,dd,h=0,mi=0)=>new Date(y,m-1,dd,h,mi);
const OCT=(data={},hoy=d(2026,10,7))=>calcularMes(data,2026,9,hoy);
const DIC=(data={},hoy=d(2026,12,1),oc)=>calcularMes(data,2026,11,hoy,oc);    // diciembre 2026: festivos mar 8 y vie 25
const vacs=ks=>Object.fromEntries(ks.map(k=>[k,'vacation']));
const ms=s=>new Date(s).getTime();
const plano=x=>JSON.parse(JSON.stringify(x));   // objetos del navegador simulado → objetos normales para comparar
const tok=(inicio='2026-10-07T09:00:00')=>({token:'tok-pre',exp:ms(inicio)+50*60*1000,scope:SCOPE});
const app=(op={})=>cargarApp({impl:'nueva',...op});
async function conSesion(op={},eventos=[],{conocido=true}={}){
  return app({...op,ls:{'ot-gcal-cid':CID,'ot-gcal-token':tok(op.inicio),...(op.ls||{})},antes:x=>{
    x.google.tokens.add('tok-pre');
    if(eventos!==null){ const c=x.google.crearCalendario('Office Tracker'); for(const ev of eventos) x.google.crearEvento(c,ev); if(conocido) x.w.localStorage.setItem('ot-cal-id',c); }
    op.antes?.(x);
  }});
}

// ── 1.1 Meta mensual ──
test('RN-01 la meta base es 8 visitas al mes hasta octubre 2026 y 12 desde noviembre 2026',()=>{
  assert.deepEqual(reglaMes(2026,9),{desde:'0000-01',base:8,sem:2});
  assert.deepEqual(reglaMes(2026,10),{desde:'2026-11',base:12,sem:3});
  assert.equal(reglaMes(2027,0).base,12); assert.equal(reglaMes(2020,5).base,8);
  assert.equal(calcularMes({},2026,1,d(2026,1,1)).target,8);   // febrero 2026: sin festivos
  assert.equal(calcularMes({},2027,1,d(2027,2,1)).target,12);  // febrero 2027: sin festivos
});
test('RN-01 desde noviembre 2026: 3 por semana, 2 en semanas con festivo o día libre',()=>{
  const nov=calcularMes({},2026,10,d(2026,11,2));               // festivos: lunes 2 (Todos los Santos) y lunes 16 (Cartagena)
  assert.deepEqual(nov.ws.map(w=>F.toKey(w.mon)),['2026-10-26','2026-11-02','2026-11-09','2026-11-16','2026-11-23','2026-11-30']);
  assert.deepEqual(nov.ws.map(w=>w.quota),[3,2,3,2,3,3]);
  assert.equal(nov.adjN,2); assert.equal(nov.target,10);
  assert.equal(calcularMes({'2026-11-11':'vacation'},2026,10,d(2026,11,2)).target,9);
  assert.equal(OCT().target,7);                                // octubre 2026 sigue con la regla anterior
});
test('RN-02 semanas de lunes a domingo; lo ideal son 2 por semana',()=>{
  const ws=weeks(2026,9);
  assert.equal(ws.length,5);
  assert.deepEqual(ws.map(w=>F.toKey(w.mon)),['2026-09-28','2026-10-05','2026-10-12','2026-10-19','2026-10-26']);
  assert.ok(ws.every(w=>w.mon.getDay()===1&&w.sun.getDay()===0));
  assert.deepEqual(OCT().ws.map(w=>w.quota),[2,2,1,2,2]);
});
test('RN-03 una semana con festivo o día libre tiene una visita menos (1 hasta oct. 2026, 2 desde nov.); el festivo cuenta aunque caiga en fin de semana',()=>{
  assert.equal(OCT().ws[2].quota,1);                                      // festivo lunes 12
  assert.equal(OCT({'2026-10-21':'vacation'}).ws[3].quota,1);             // día libre miércoles 21
  assert.equal(OCT({'2026-10-24':'vacation'}).ws[3].quota,1);             // día libre en sábado
  const ago=calcularMes({},2027,7,d(2027,8,1));                           // agosto 2027: Boyacá cae sábado 7
  assert.equal(getHol(d(2027,8,7)),'Batalla de Boyacá');
  assert.equal(ago.ws.find(w=>F.toKey(w.mon)==='2027-08-02').quota,2);  // desde nov. 2026: 3 − 1
});
test('RN-04 meta ajustada = base − semanas con festivo o día libre (nunca negativa)',()=>{
  assert.equal(OCT().target,7);
  assert.equal(OCT({'2026-10-21':'vacation'}).target,6);
  assert.equal(calcularMes({},2027,7,d(2027,8,1)).target,10);             // agosto 2027 (base 12): Boyacá (sáb 7) y Asunción (lun 16)
  const todo={}; for(let i=1;i<=31;i++) todo[`2026-10-${String(i).padStart(2,'0')}`]='vacation';
  const s=OCT(todo); assert.equal(s.adjN,5); assert.equal(s.target,3); assert.ok(s.target>=0);
});
test('RN-31 desde diciembre 2026 cada día hábil de vacaciones resta 1 de la meta y de la cuota de su semana',()=>{
  assert.deepEqual(reglaMes(2026,11),{desde:'2026-12',base:12,sem:3,vacPorDia:true});
  assert.deepEqual(reglaMes(2026,10),{desde:'2026-11',base:12,sem:3});              // noviembre sigue con la regla anterior
  assert.equal(DIC().target,10); assert.deepEqual(DIC().ws.map(w=>w.quota),[3,2,3,2,3]);
  const vac=vacs(['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-28','2026-12-29','2026-12-30','2026-12-31']);
  assert.equal(DIC(vac).target,2); assert.equal(DIC(vac).adjN,10); assert.deepEqual(DIC(vac).ws.map(w=>w.quota),[3,2,3,0,0]);   // ejemplo del diseño
  assert.equal(DIC(vacs(['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-21'])).target,4);   // 6 días seguidos: de 10 a 4
  assert.equal(DIC(vacs(['2026-12-16'])).target,9); assert.equal(DIC(vacs(['2026-12-16'])).ws[2].quota,2);
  assert.equal(DIC(vacs(['2026-12-19','2026-12-20'])).target,9);                  // 🏖️ en fin de semana = festivo de la semana (una vez)
  assert.equal(DIC(vacs(['2026-12-08'])).target,10);                              // festivo y 🏖️ el mismo día: no se descuenta dos veces
  assert.equal(calcularMes(vacs(['2026-11-11','2026-11-12']),2026,10,d(2026,11,2)).target,9);   // noviembre: 1 por semana
});
test('RN-31 un mes entero de vacaciones deja la meta en 0, nunca negativa',()=>{
  const todo={}; for(let i=1;i<=31;i++) todo[`2026-12-${String(i).padStart(2,'0')}`]='vacation';
  const s=DIC(todo); assert.equal(s.target,0); assert.ok(s.ws.every(w=>w.quota===0)); assert.equal(s.remaining,0); assert.equal(s.done,true);
});
test('RN-32 una semana on-call cuenta como cumplida: suma la cuota de esa semana en el mes',()=>{
  const oc=k=>({[k]:true});
  assert.equal(DIC({},d(2026,12,1),oc('2026-12-14')).visited,3);
  assert.equal(DIC({},d(2026,12,1),oc('2026-12-07')).visited,2);                     // semana con festivo
  assert.equal(DIC(vacs(['2026-12-16']),d(2026,12,1),oc('2026-12-14')).remaining,7);  // meta 9, crédito 2
  assert.equal(DIC({'2026-12-15':'office'},d(2026,12,1),oc('2026-12-14')).visited,4); // la visita en semana on-call es extra
  assert.equal(calcularMes({},2026,10,d(2026,11,2),oc('2026-11-30')).visited,1);      // cruza de mes: noviembre recibe 1 (lun 30)
  assert.equal(DIC({},d(2026,12,1),oc('2026-11-30')).visited,3);                      // …y diciembre 3
});
test('RN-32 los días de una semana on-call no son días libres ni obligatorios',()=>{
  const s=DIC({},d(2026,12,1),{'2026-12-14':true});
  assert.equal(DIC().open.length,21); assert.equal(s.open.length,16); assert.ok(!s.open.some(k=>k>='2026-12-14'&&k<='2026-12-18'));
  const t=DIC({},d(2026,12,14),{'2026-12-21':true,'2026-12-28':true});             // crédito 2 + 3 → faltan 5 en 5 días
  assert.deepEqual(t.must,['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18']);
  assert.deepEqual(DIC({},d(2026,12,14)).must,[]);                                     // sin on-call hay margen
});
test('RN-32 semanasOnCall: gana el registro más reciente de cada lunes',()=>{
  const log=[{id:'a1',ts:1,d:'2026-12-14',note:'📟 On-call'},{id:'a2',ts:2,d:'2026-12-21',note:'📟 On-call'},{id:'a3',ts:3,d:'2026-12-21',note:'Sin on-call'},
    {id:'a4',ts:4,d:'2026-12-16',note:'📟 On-call'},{id:'a5',ts:5,d:'2026-12-28',note:'Hoy no fui'},
    {id:'a6',ts:7,d:'2027-01-04',note:'Sin on-call'},{id:'a7',ts:6,d:'2027-01-04',note:'📟 On-call'},{id:'a8',ts:8,d:'mal',note:'📟 On-call'}];
  assert.deepEqual(O.semanasOnCall(log),{'2026-12-14':true});
  assert.deepEqual(Object.keys(O.diasOnCall({'2026-12-14':true})),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
  assert.equal(O.lunesDe('2026-12-16'),'2026-12-14'); assert.equal(O.lunesDe('2026-12-20'),'2026-12-14'); assert.equal(O.lunesDe('2026-12-01'),'2026-11-30');
  assert.equal(O.esRegistroOnCall({note:'Sin on-call'}),true); assert.equal(O.esRegistroOnCall({note:'Hoy no fui'}),false);
});
test('RN-05 en semanas que cruzan de mes solo cuentan los días del mes visible',()=>{
  const data={'2026-09-30':'office','2026-09-29':'vacation'};
  const oct=OCT(data);
  assert.equal(oct.visited,0); assert.equal(oct.ws[0].quota,2); assert.equal(oct.ws[0].hasAdj,false);
  const sep=calcularMes(data,2026,8,d(2026,9,1));
  assert.equal(sep.visited,1); assert.equal(sep.ws.at(-1).hasAdj,true);
});
test('RN-06 una visita es un día 🏢, incluido un festivo entre semana; lo de más es extra',()=>{
  assert.equal(OCT({'2026-10-12':'office'}).visited,1);
  const ocho={}; ['01','02','05','06','07','08','09','13'].forEach(x=>ocho[`2026-10-${x}`]='office');
  const s=OCT(ocho); assert.equal(s.visited,8); assert.equal(s.done,true); assert.equal(s.remaining,0); assert.equal(s.pct,100);
});
// ── 1.2 Alertas ──
test('RN-07 días hábiles libres: lun–vie desde hoy, sin festivo ni marcados',()=>{
  assert.deepEqual(OCT({},d(2026,10,26)).open,['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30']);
  assert.deepEqual(OCT({'2026-10-27':'office','2026-10-28':'vacation'},d(2026,10,26)).open,['2026-10-26','2026-10-29','2026-10-30']);
  assert.ok(!OCT({},d(2026,10,9)).open.includes('2026-10-12'));            // festivo
  assert.ok(!OCT({},d(2026,10,9)).open.includes('2026-10-10'));            // sábado
  assert.ok(!OCT({},d(2026,10,9)).open.includes('2026-10-08'));            // ya pasó
});
test('RN-08 margen = días hábiles libres − visitas que faltan',()=>{
  const s=OCT({},d(2026,10,19));   // 7 faltan · quedan 19..23 y 26..30 = 10
  assert.equal(s.remaining,7); assert.equal(s.open.length,10); assert.equal(s.slack,3);
});
test('RN-09 mensaje según el margen',()=>{
  const e=(x)=>estadoMes({active:[1],slack:0,done:false,...x}).tipo;
  assert.equal(e({done:true}),'cumplida');
  assert.equal(e({active:[]}),'cerrado');
  assert.equal(e({slack:-1}),'no-alcanza');
  assert.equal(e({slack:0}),'si-o-si');
  assert.equal(e({slack:1}),'poco-margen');
  assert.equal(e({slack:2}),'poco-margen');
  assert.equal(e({slack:3}),'vas-bien');
  assert.equal(estadoMes({active:[1],slack:3,done:false}).tone,'go');
  assert.equal(estadoMes({active:[1],slack:2,done:false}).tone,'warn');
  assert.equal(estadoMes({active:[],slack:9,done:true}).tone,'ok');
});
test('RN-10 ejemplo del README: el 26 de octubre con 2 visitas, los 5 días que quedan son obligatorios',()=>{
  const s=OCT({'2026-10-05':'office','2026-10-06':'office'},d(2026,10,26));
  assert.equal(s.remaining,5); assert.equal(s.slack,0);
  assert.deepEqual(s.must,['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30']);
  assert.equal(tituloAviso('2026-10-27','r10',{'2026-10-05':'office','2026-10-06':'office'},d(2026,10,26)),'⚠️ Hoy tienes que ir a la oficina');
  assert.equal(tituloAviso('2026-10-27','r16',{'2026-10-05':'office','2026-10-06':'office'},d(2026,10,26)),'¿Fuiste a la oficina hoy?');
  assert.equal(tituloAviso('2026-10-27','r10',{},d(2026,10,7)),'¿Vas a la oficina hoy?');
  assert.deepEqual(OCT({},d(2026,10,7)).must,[]);                          // con margen no hay obligatorios
});
test('RN-10 en pantalla: borde punteado y alerta «sí o sí»',async()=>{
  const a=await app({inicio:'2026-10-26T08:00:00',ls:{'ot-data-v2':{v:3,data:{'2026-10-05':'office','2026-10-06':'office'}}}});
  try{
    assert.match(a.$('#stats').innerHTML,/Tienes que ir sí o sí/);
    assert.equal(a.w.document.querySelectorAll('.day-cell.must').length,5);
  }finally{ a.cerrar(); }
});
// ── 1.3 Marcar días ──
test('RN-11 ciclo de toques según el tipo de día',()=>{
  const ciclo=(fecha)=>{ const r=[]; let c=null; for(let i=0;i<4;i++){ c=siguienteEstado(fecha,c); r.push(c); } return r; };
  assert.deepEqual(ciclo(d(2026,10,7)),['office','vacation',null,'office']);    // hábil
  assert.deepEqual(ciclo(d(2026,10,12)),['office',null,'office',null]);         // festivo entre semana
  assert.deepEqual(ciclo(d(2026,10,10)),['vacation',null,'vacation',null]);     // sábado
  assert.deepEqual(ciclo(d(2026,10,11)),['vacation',null,'vacation',null]);     // domingo
  assert.equal(siguienteEstado(d(2026,10,12),'vacation'),'office');             // festivo con día libre (datos viejos)
});
test('RN-12 el cambio espera 5 s (con Deshacer) antes de subirse a Google',async()=>{
  const a=await conSesion();
  try{
    await a.avanzar(1000);
    const antes=a.google.log.length;
    await a.tocarDia('2026-10-08');
    assert.equal(a.$('#toast').className,'toast show');
    await a.avanzar(4900); assert.equal(a.google.log.filter(x=>x.m==='POST'&&x.b?.extendedProperties?.private?.kind==='day').length,0,'no debe subir antes de 5 s');
    await a.avanzar(200);
    assert.equal(a.google.log.slice(antes).filter(x=>x.m==='POST'&&x.b?.extendedProperties?.private?.kind==='day').length,1);
    assert.equal(a.$('#toast').className,'toast');
  }finally{ a.cerrar(); }
});
test('RN-12 deshacer revierte el día y queda registrado como «Deshecho»',async()=>{
  const a=await app();
  try{
    await a.tocarDia('2026-10-08'); await a.clic('#toast-undo');
    assert.equal(a.getS().data['2026-10-08'],undefined);
    assert.deepEqual(plano(a.getS().log.map(e=>e.src)),['manual','undo']);
  }finally{ a.cerrar(); }
});
test('RN-13 sin Google todo funciona y queda guardado en el dispositivo',async()=>{
  const a=await app({conGoogle:false,conGIS:false});
  let guardado;
  try{
    await a.tocarDia('2026-10-08'); await a.tocarDia('2026-10-09'); await a.tocarDia('2026-10-09');
    guardado=a.w.localStorage.getItem('ot-data-v2');
    assert.match(a.$('#sync-chip').innerHTML,/Solo local/);
  }finally{ a.cerrar(); }
  const b=await app({conGoogle:false,ls:{'ot-data-v2':guardado}});
  try{ assert.deepEqual(plano(b.getS().data),{'2026-10-08':'office','2026-10-09':'vacation'}); }finally{ b.cerrar(); }
});
// ── 1.4 Festivos ──
test('RN-14 festivos oficiales de Colombia 2026',()=>{
  assert.deepEqual(Object.keys(holidays(2026)).sort(),['2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03','2026-05-01','2026-05-18',
    '2026-06-08','2026-06-15','2026-06-29','2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02','2026-11-16','2026-12-08','2026-12-25']);
  assert.equal(F.toKey(easter(2026)),'2026-04-05');
  assert.equal(F.toKey(easter(2025)),'2025-04-20');
  assert.equal(F.toKey(easter(2024)),'2024-03-31');
});
test('RN-14 Ley Emiliani: se mueven al lunes; si coinciden dos, queda uno (2025: San Pedro y Sagrado Corazón el 30 de junio)',()=>{
  const h=holidays(2025);
  assert.equal(h['2025-01-06'],'Reyes Magos');        // ya era lunes
  assert.equal(h['2025-03-24'],'San José');           // 19 mié → lun 24
  assert.equal(h['2025-10-13'],'Día de la Raza');     // 12 dom → lun 13
  assert.equal(h['2025-06-30'],'Sagrado Corazón');
  assert.equal(Object.keys(h).length,17);
  assert.equal(h['2025-07-20'],'Independencia');      // fijo aunque sea domingo
});
// ── 1.5 Avisos ──
test('RN-15 dos avisos: 10:00 y 4:30 p. m., hora de Bogotá',()=>{
  assert.deepEqual(C.SLOTS.map(s=>[s.id,s.h,s.m]),[['r10',10,0],['r16',16,30]]);
  const ev=cuerpoAviso('2026-10-08','r16','abcd1234','t','https://x/');
  assert.equal(ev.start.dateTime,'2026-10-08T16:30:00'); assert.equal(ev.start.timeZone,'America/Bogota');
});
test('RN-16 solo lun–vie, sin festivo, sin marcar, sin «Hoy no fui» y horas que no pasaron; 21 días',()=>{
  assert.equal(C.HORIZON,21);
  const A=(k,ahora,data={},skip={})=>avisosDeseados(k,data,skip,ahora);
  assert.deepEqual(A('2026-10-08',d(2026,10,7,9)),['r10','r16']);
  assert.deepEqual(A('2026-10-07',d(2026,10,7,9)),['r10','r16']);
  assert.deepEqual(A('2026-10-07',d(2026,10,7,12)),['r16']);
  assert.deepEqual(A('2026-10-07',d(2026,10,7,17)),[]);
  assert.deepEqual(A('2026-10-10',d(2026,10,7,9)),[]);                       // sábado
  assert.deepEqual(A('2026-10-12',d(2026,10,7,9)),[]);                       // festivo
  assert.deepEqual(A('2026-10-08',d(2026,10,7,9),{'2026-10-08':'office'}),[]);
  assert.deepEqual(A('2026-10-08',d(2026,10,7,9),{},{'2026-10-08':true}),[]);
});
test('RN-16/17 en Google: se programan 21 días de avisos y al marcar un día se borran los suyos',async()=>{
  const a=await conSesion();
  try{
    const cal=a.getS().calId;
    const avisos=()=>a.google.vivos(cal).filter(e=>e.extendedProperties?.private?.kind==='reminder');
    const dias=new Set(avisos().map(e=>e.extendedProperties.private.date));
    assert.ok(dias.has('2026-10-07')&&dias.has('2026-10-28')&&!dias.has('2026-10-29'),'hasta hoy + 21 días');
    assert.ok(!dias.has('2026-10-10')&&!dias.has('2026-10-12'),'sin fines de semana ni festivos');
    assert.equal(avisos().filter(e=>e.extendedProperties.private.date==='2026-10-08').length,2);
    await a.tocarDia('2026-10-08'); await a.avanzar(6000);
    assert.equal(avisos().filter(e=>e.extendedProperties.private.date==='2026-10-08').length,0);
  }finally{ a.cerrar(); }
});
test('RN-17 un aviso sobra si su día se respondió, si el día ya pasó o si no es hábil; el de hoy sin responder se queda',()=>{
  const X=(k,data={},skip={})=>avisoSobra(k,data,skip,'2026-10-07');
  assert.equal(X('2026-10-07'),false);                                     // hoy sin responder, aunque ya haya sonado
  assert.equal(X('2026-10-08'),false);
  assert.equal(X('2026-10-06'),true);                                      // ayer
  assert.equal(X('2026-09-01'),true);                                      // hace más de 7 días
  assert.equal(X('2026-10-07',{'2026-10-07':'office'}),true);
  assert.equal(X('2026-10-08',{'2026-10-08':'vacation'}),true);
  assert.equal(X('2026-10-08',{},{'2026-10-08':true}),true);                // «Hoy no fui»
  assert.equal(X('2026-10-10'),true); assert.equal(X('2026-10-12'),true);   // sábado · festivo
  assert.equal(X('2026-02-30'),true); assert.equal(X(undefined),true);      // fecha que no existe
});
test('RN-17 en Google: se borran los avisos de días que pasaron (sin límite de fecha); los de hoy esperan respuesta',async()=>{
  const av=(k,slot,n)=>cuerpoAviso(k,slot,n,C.slotOf(slot).title,'http://localhost:8765/');
  const a=await conSesion({inicio:'2026-10-07T11:00:00'},
    [av('2026-09-15','r10','aaaa0001'),av('2026-10-06','r16','aaaa0002'),av('2026-10-07','r10','aaaa0003'),av('2026-10-07','r16','aaaa0004')]);
  try{
    const cal=a.getS().calId;
    const de=k=>a.google.vivos(cal).filter(e=>e.extendedProperties?.private?.kind==='reminder'&&e.extendedProperties.private.date===k);
    assert.equal(de('2026-09-15').length,0,'de hace 22 días');
    assert.equal(de('2026-10-06').length,0,'de ayer');
    assert.deepEqual(de('2026-10-07').map(e=>e.extendedProperties.private.slot).sort(),['r10','r16'],'el de las 10:00 ya sonó, pero aún no respondes');
    assert.ok(!Object.keys(a.getS().rem).some(k=>k<'2026-10-07'),'tampoco quedan guardados');
    await a.tocarDia('2026-10-07'); await a.avanzar(6000);
    assert.equal(de('2026-10-07').length,0,'respondido: se borran los dos');
    const dia=a.google.vivos(cal).filter(e=>e.extendedProperties?.private?.kind==='day'&&e.start?.date==='2026-10-07');
    assert.deepEqual(dia.map(e=>e.summary),['🏢 Oficina'],'el día queda en el calendario como registro');
  }finally{ a.cerrar(); }
});
test('RN-18 el código del aviso se verifica: ✓ verificado, ⚠ de otro día, ? sin verificar',async()=>{
  const casos=[['abcdef12','2026-10-07',/código verificado ✓/],['abcdef12','2026-10-08',/no coincide/],['99999999','2026-10-07',/sin verificar/]];
  for(const [n,dia,re] of casos){
    const a=await app({url:`http://localhost:8765/?d=${dia}&r=r10&n=${n}`,ls:{'ot-data-v2':{v:3,data:{},nonces:{abcdef12:{d:'2026-10-07',slot:'r10'}}}}});
    try{ assert.match(a.$('#sheet-body').innerHTML,re); assert.equal(a.w.location.search,'','la URL queda limpia'); }finally{ a.cerrar(); }
  }
});
test('RN-19 «Hoy no fui» no cambia el día, cancela los avisos que quedan y queda registrado',async()=>{
  const a=await conSesion({url:'http://localhost:8765/?d=2026-10-08&r=r10&n=0123abcd'});
  try{
    await a.clic('[data-pick="none"]'); await a.avanzar(100);
    const S=a.getS();
    assert.equal(S.data['2026-10-08'],undefined); assert.equal(S.skip['2026-10-08'],true);
    assert.equal(S.log.at(-1).note,'Hoy no fui'); assert.equal(S.log.at(-1).src,'notif');
    assert.equal(a.google.vivos(S.calId).filter(e=>e.extendedProperties?.private?.date==='2026-10-08').length,0);
  }finally{ a.cerrar(); }
});
test('RN-18 el aviso trae un enlace por respuesta y uno que abre todas las opciones',()=>{
  const ev=cuerpoAviso('2026-10-08','r16','abcd1234','t','https://x/'), u='https://x/?d=2026-10-08&r=r16&n=abcd1234';
  assert.equal(ev.description,`Responde con un toque:\n\n🏢 Fui a la oficina\n${u}&a=office\n\n❌ Hoy no fui\n${u}&a=none\n\n🏖️ Día libre\n${u}&a=vacation\n\nVer todas las opciones:\n${u}`);
});
test('RN-18 los avisos que ya estaban en el calendario reciben los enlaces nuevos una sola vez',async()=>{
  const nuevo=cuerpoAviso('2026-10-08','r16','aaaa0005',C.slotOf('r16').title,'http://localhost:8765/');
  const viejo={...nuevo,description:'Toca el enlace para registrar el día:\nhttp://localhost:8765/?d=2026-10-08&r=r16&n=aaaa0005'};
  const a=await conSesion({},[viejo]);
  try{
    const ev=a.google.vivos(a.getS().calId).find(e=>e.extendedProperties?.private?.nonce==='aaaa0005');
    assert.equal(ev.description,nuevo.description);
    const parches=()=>a.google.log.filter(l=>l.m==='PATCH'&&l.b?.description).length;
    const lecturas=()=>a.google.log.filter(l=>l.m==='GET'&&l.u.includes(encodeURIComponent('kind=reminder'))).length;
    assert.equal(parches(),1); const antes=lecturas();
    await a.evento('online'); await a.avanzar(1000);                    // otra sincronización completa
    assert.ok(lecturas()>antes,'se volvieron a leer los avisos');
    assert.equal(parches(),1,'no se vuelve a escribir');
  }finally{ a.cerrar(); }
});
test('RN-18/19 responder con un toque: se registra sin abrir las opciones; con código de otro día, se piden',async()=>{
  const ls={'ot-data-v2':{v:3,data:{},nonces:{abcdef12:{d:'2026-10-07',slot:'r10'}}}};
  const abrir=q=>app({url:`http://localhost:8765/?${q}`,ls});
  let a=await abrir('d=2026-10-07&r=r10&n=abcdef12&a=none');
  try{
    const S=a.getS(), e=S.log.at(-1);
    assert.equal(S.data['2026-10-07'],undefined); assert.equal(S.skip['2026-10-07'],true);
    assert.deepEqual([e.src,e.ok,e.note,e.slot,e.ref],['notif','ok','Hoy no fui','r10','abcdef12']);
    assert.equal(a.$('#sheet').style.display,'none','sin hoja de opciones');
    assert.ok(a.$('#toast').classList.contains('show')); assert.match(a.$('#toast-txt').innerHTML,/Hoy no fui/);
    assert.equal(a.$('#toast-undo').hidden,false,'«Hoy no fui» se puede deshacer');
    assert.equal(a.w.location.search,'','la URL queda limpia');
  }finally{ a.cerrar(); }
  a=await abrir('d=2026-10-07&r=r10&n=abcdef12&a=office');
  try{
    const S=a.getS();
    assert.equal(S.data['2026-10-07'],'office'); assert.deepEqual([S.log.at(-1).src,S.log.at(-1).ok],['notif','ok']);
    assert.equal(a.$('#sheet').style.display,'none'); assert.equal(a.$('#toast-undo').hidden,false,'se puede deshacer');
  }finally{ a.cerrar(); }
  a=await abrir('d=2026-10-07&r=r10&n=abcdef12&a=vacation');
  try{ assert.equal(a.getS().data['2026-10-07'],'vacation'); }finally{ a.cerrar(); }
  a=await abrir('d=2026-10-08&r=r10&n=abcdef12&a=office');           // el código es de otro día
  try{
    assert.equal(a.getS().data['2026-10-08'],undefined); assert.equal(a.getS().log.length,0);
    assert.match(a.$('#sheet-body').innerHTML,/no coincide/); assert.ok(a.$('[data-pick="office"]'));
  }finally{ a.cerrar(); }
  a=await abrir('d=2026-10-07&r=r10&n=abcdef12&a=borrar');           // respuesta desconocida
  try{ assert.equal(a.getS().log.length,0); assert.ok(a.$('[data-pick="none"]')); }finally{ a.cerrar(); }
});
test('RN-19 «Hoy no fui» se puede deshacer: quita la marca, oculta el registro y vuelven los avisos',async()=>{
  const a=await conSesion({url:'http://localhost:8765/?d=2026-10-08&r=r10&n=0123abcd'});
  try{
    const av=()=>a.google.vivos(a.getS().calId).filter(e=>e.extendedProperties?.private?.kind==='reminder'&&e.extendedProperties.private.date==='2026-10-08');
    await a.clic('[data-pick="none"]'); await a.avanzar(100);
    const id=a.getS().log.at(-1).id;
    assert.equal(a.getS().skip['2026-10-08'],true); assert.equal(av().length,0);
    assert.equal(a.$('#toast-undo').hidden,false,'desde la hoja de opciones también se puede deshacer');
    await a.clic('#toast-undo'); await a.avanzar(6000);
    const S=a.getS();
    assert.equal(S.skip['2026-10-08'],undefined); assert.ok(!S.log.some(e=>e.id===id)); assert.equal(S.hidden[id],1,'oculto como un borrado manual');
    assert.equal(av().length,2,'los avisos de ese día se vuelven a crear');
  }finally{ a.cerrar(); }
});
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
    assert.equal(a.$('.hc-num').textContent,'2');                     // crédito de la semana del 5 oct (regla de octubre: cuota 2)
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
test('RN-30/33 miles de registros de on-call (p. ej. filas de la hoja) no saltan el tope ni sacan los cambios nuevos',async()=>{
  const log=Array.from({length:1200},(_,i)=>({id:`oc${i}`,ts:1000+i,d:'2026-09-07',from:null,to:null,src:'manual',note:'Sin on-call',dev:'x'}));
  const a=await app({ls:{'ot-data-v2':{v:3,data:{},log}}});
  try{
    await a.tocarDia('2026-10-08'); const l=a.getS().log;
    assert.ok(l.length<=1000,`quedaron ${l.length}`); assert.equal(l.at(-1).d,'2026-10-08');   // el cambio nuevo no se pierde
  }finally{ a.cerrar(); }
});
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
    assert.equal(a.mod('adaptadores/google-sheets.js').logRow({...e,note:'Sin on-call'},1.8e12)[4],'QUITAR ON-CALL');
    assert.match(a.$('#history').textContent,/On-call · semana completa/);
    a.mod('funcionalidades/historial/historial-dia.js').openDaySheet('2026-12-14');
    assert.match(a.$('#sheet-body').textContent,/On-call · semana completa/);
  }finally{ a.cerrar(); }
});
test('RN-33 con tiempo real: marcar on-call no borra el lunes que otro dispositivo marcó',async()=>{
  const oc={id:'oc05',ts:5,d:'2026-10-05',from:null,to:null,src:'notif',note:'📟 On-call'};
  assert.equal(K.ultimoRegistro([oc],'2026-10-05'),0); assert.equal(K.explained([oc],'2026-10-05',null),false);   // no es un cambio del día
  const ls={'ot-data-v2':{v:3,data:{},nonces:{abcdef12:{d:'2026-10-07',slot:'r10'}}}};
  const a=await app({conFirebase:true,inicio:'2026-10-07T10:01:00',ls,url:'http://localhost:8765/?d=2026-10-07&r=r10&n=abcdef12&a=oncall',
    antes:({fb})=>{ fb.iniciarSesion(); fb.sembrar('users/u1/days/2026-10-05',{type:'office',ts:ms('2026-10-05T09:00:00'),dev:'otro'}); }});
  try{
    await a.avanzar(1000);
    assert.equal(a.getS().data['2026-10-05'],'office'); assert.equal(a.fb.st.docs.get('users/u1/days/2026-10-05').type,'office');
    assert.equal(a.getS().log.at(-1).note,'📟 On-call');
  }finally{ a.cerrar(); }
});
test('RN-30/33 con tiempo real: al recortar el historial tampoco se pierden los registros de on-call',async()=>{
  const log=[{id:'oc06',ts:999,d:'2026-09-07',from:null,to:null,src:'manual',note:'📟 On-call',dev:'x'},
    ...Array.from({length:1005},(_,i)=>({id:`id${i}`,ts:1000+i,d:'2026-09-01',from:null,to:'office',src:'manual',dev:'x'}))];
  const a=await app({conFirebase:true,ls:{'ot-data-v2':{v:3,data:{},log}},antes:({fb})=>fb.iniciarSesion()});
  try{ await a.avanzar(1000); assert.ok(a.getS().log.length<=1000); assert.ok(a.getS().log.some(e=>e.id==='oc06')); }finally{ a.cerrar(); }
});
test('RN-28/33 «Borrar todos» no quita el on-call: los días y semanas marcados no cambian',async()=>{
  const log=[{id:'oc07',ts:ms('2026-10-06T08:00:00'),d:'2026-10-05',from:null,to:null,src:'manual',note:'📟 On-call',dev:'x'},
    {id:'m001',ts:ms('2026-10-06T09:00:00'),d:'2026-10-06',from:null,to:'office',src:'manual',dev:'x'}];
  const a=await app({ls:{'ot-data-v2':{v:3,data:{'2026-10-06':'office'},log}}});
  try{
    a.confirmar(true); await a.clic('#btn-log-clear');
    assert.ok(!a.getS().log.some(e=>e.id==='m001')); assert.ok(a.getS().log.some(e=>e.id==='oc07'));
    assert.equal(a.$('.hc-num').textContent,'3');                     // 🏢 del 6 (extra) + crédito 2 de la semana on-call
  }finally{ a.cerrar(); }
});
test('RN-31/32 en pantalla: la cuota de una semana partida descuenta los días de vacaciones',async()=>{
  const a=await app({inicio:'2027-04-01T08:00:00',ls:{'ot-data-v2':{v:3,data:{'2027-04-01':'vacation'}}}});
  try{ assert.match(a.$('.week-ind').textContent,/\/1$/,'29 mar – 4 abr: en abril solo queda hábil el viernes 2'); }finally{ a.cerrar(); }
});
test('RN-18 un evento con ese código que no es un aviso de esta app no verifica: se muestran las opciones',async()=>{
  const ev=cuerpoAviso('2026-10-08','r10','abcd9999',C.slotOf('r10').title,'http://localhost:8765/'), url='http://localhost:8765/?d=2026-10-08&r=r10&n=abcd9999&a=office';
  const ajeno={...ev,summary:'Reunión',extendedProperties:{private:{date:'2026-10-08',slot:'r10',nonce:'abcd9999'}}};   // sin kind ni appId
  let a=await conSesion({url},[ajeno]);
  try{
    assert.ok(!a.getS().log.some(e=>e.src==='notif'),'el enlace no cambió nada (otro evento del calendario cuenta como oficina por RN-20, no por el enlace)');
    assert.match(a.$('#sheet-body').innerHTML,/sin verificar/); assert.ok(a.$('[data-pick="office"]'));
  }finally{ a.cerrar(); }
  a=await conSesion({url},[ev]);                                     // control: el mismo evento con kind y appId sí verifica
  try{ const e=a.getS().log.find(e=>e.src==='notif'); assert.deepEqual([e?.to,e?.ok],['office','ok']); assert.equal(a.$('#sheet').style.display,'none'); }finally{ a.cerrar(); }
});
test('RN-19 «Hoy no fui» llega a los otros dispositivos con el historial: no se crean ni se dejan avisos de ese día',async()=>{
  assert.deepEqual(diasNoFui([{d:'2026-10-07',note:'Hoy no fui'},{d:'2026-10-08',note:'otra'},{d:'mal',note:'Hoy no fui'}],{'2026-10-01':true}),
    {'2026-10-01':true,'2026-10-07':true});
  const otro={id:'x001',ts:ms('2026-10-07T08:30:00'),d:'2026-10-07',from:null,to:null,src:'notif',note:'Hoy no fui',slot:'r10',ok:'ok',dev:'otro',up:true};
  const a=await conSesion({ls:{'ot-data-v2':{v:3,data:{},log:[otro]}}},
    [cuerpoAviso('2026-10-07','r16','aaaa0004',C.slotOf('r16').title,'http://localhost:8765/')]);
  try{
    const S=a.getS(), de=k=>a.google.vivos(S.calId).filter(e=>e.extendedProperties?.private?.date===k);
    assert.equal(S.skip['2026-10-07'],undefined,'aquí no se tocó «Hoy no fui»…');
    assert.equal(de('2026-10-07').length,0,'…pero el aviso de las 4:30 se borra y no se vuelve a crear');
    assert.equal(de('2026-10-08').length,2,'los demás días sí tienen avisos');
  }finally{ a.cerrar(); }
});
// ── 1.6 Sincronización y conflictos ──
test('RN-20 un solo calendario por cuenta: se unen los duplicados en el de id menor',async()=>{
  const a=await app({ls:{'ot-gcal-cid':CID,'ot-gcal-token':tok()},antes:({google})=>{ google.tokens.add('tok-pre');
    const c1=google.crearCalendario('Office Tracker'), c2=google.crearCalendario('Office Tracker');
    google.crearEvento(c2,eventoDia('2026-10-02','vacation')); google.crearEvento(c1,eventoDia('2026-10-01','office')); }});
  try{
    const ot=[...a.google.calendarios.values()].filter(c=>c.summary==='Office Tracker');
    assert.equal(ot.length,1); assert.equal(ot[0].id,'c001@group.calendar.google.com');
    assert.deepEqual(plano(a.getS().data),{'2026-10-01':'office','2026-10-02':'vacation'});
  }finally{ a.cerrar(); }
});
test('RN-21 qué representa un evento según su título',()=>{
  const c=(summary,extra={})=>K.classify({summary,...extra});
  assert.equal(c('🏢 Oficina'),'office'); assert.equal(c('Fui a la OFICINA'),'office'); assert.equal(c('office day'),'office');
  assert.equal(c('🏖️ Día libre'),'vacation'); assert.equal(c('Libre'),'vacation'); assert.equal(c('Vacaciones'),'vacation'); assert.equal(c('vacación'),'vacation');
  assert.equal(c('Reunión'),'office');                                        // cualquier otro evento = oficina
  assert.equal(c('',{extendedProperties:{private:{type:'vacation'}}}),'vacation');
  assert.equal(c('🏢 Oficina',{status:'cancelled'}),null);
  assert.equal(c('Oficina libre'),'vacation');                                // libre tiene prioridad
});
test('RN-22 sin Firebase: pendiente en el dispositivo gana; si no, gana Calendar',async()=>{
  assert.equal(K.importarDeCalendar({pendiente:true,local:'office',calendario:'vacation'}),false);
  assert.equal(K.importarDeCalendar({pendiente:false,local:'office',calendario:'vacation'}),true);
  assert.equal(K.importarDeCalendar({pendiente:false,local:'office',calendario:'office'}),false);
  const a=await conSesion({ls:{'ot-data-v2':{v:3,data:{'2026-10-01':'office','2026-10-02':'office'},evIds:{},pending:{'2026-10-01':true}}}},
    [eventoDia('2026-10-01','vacation'),eventoDia('2026-10-02','vacation')]);
  try{
    assert.equal(a.getS().data['2026-10-01'],'office','pendiente: gana el dispositivo');
    assert.equal(a.getS().data['2026-10-02'],'vacation','sin pendiente: gana Calendar');
    assert.equal(a.getS().log.find(e=>e.d==='2026-10-02').src,'calendar');
  }finally{ a.cerrar(); }
});
test('RN-23 con Firebase gana el cambio más reciente',()=>{
  const base={calendario:'office',local:'vacation',pendiente:false,enVentana:false,tsFirestore:1000,tenia:true,ultimaSync:0};
  assert.equal(K.decidirDiaConFirebase({...base,evento:{upd:7000}}),'importar');      // editado en Calendar después
  assert.equal(K.decidirDiaConFirebase({...base,evento:{upd:5000}}),'corregir');      // dentro del margen de 5 s
  assert.equal(K.decidirDiaConFirebase({...base,calendario:'vacation',evento:{upd:9e9}}),'nada');
  assert.equal(K.decidirDiaConFirebase({...base,pendiente:true,evento:{upd:9e9}}),'nada');
  assert.equal(K.decidirDiaConFirebase({...base,enVentana:true,evento:{upd:9e9}}),'nada');
  assert.equal(K.decidirDiaConFirebase({...base,calendario:null,evento:undefined,ultimaSync:2000}),'importar');   // lo borraron en Calendar
  assert.equal(K.decidirDiaConFirebase({...base,calendario:null,evento:undefined,ultimaSync:500}),'corregir');
  assert.equal(K.decidirDiaRemoto({local:'office',remoto:{type:'vacation',ts:100},enVentana:false,ultimoLog:50}),'aplicar');
  assert.equal(K.decidirDiaRemoto({local:'office',remoto:{type:'vacation',ts:100},enVentana:false,ultimoLog:150}),'reescribir');
  assert.equal(K.decidirDiaRemoto({local:'office',remoto:{type:'vacation',ts:100},enVentana:true,ultimoLog:0}),'reescribir');
  assert.equal(K.decidirDiaRemoto({local:'office',remoto:{type:'office',ts:100},enVentana:true,ultimoLog:999}),'aplicar');
});
test('RN-24 al unirse a un calendario existente gana Google; solo se suben los días que no tiene',async()=>{
  assert.deepEqual([...K.diasEnCalendario([{summary:'🏢',start:{date:'2026-10-01'}},{summary:'x',status:'cancelled',start:{date:'2026-10-02'}},
    {start:{dateTime:'2026-10-03T10:00:00'},extendedProperties:{private:{kind:'reminder'}}}])],['2026-10-01']);
  const a=await conSesion({ls:{'ot-data-v2':{v:3,data:{'2026-10-01':'vacation','2026-10-02':'office'},evIds:{},pending:{'2026-10-01':true}}}},[eventoDia('2026-10-01','office')],{conocido:false});
  try{
    assert.equal(a.getS().data['2026-10-01'],'office','Google gana aunque el día estaba pendiente en el dispositivo');
    const dias=a.google.vivos(a.getS().calId).filter(e=>e.start?.date).map(e=>e.start.date).sort();
    assert.deepEqual(dias,['2026-10-01','2026-10-02'],'se subió solo el día que faltaba');
  }finally{ a.cerrar(); }
});
test('RN-25 si un día tiene varios eventos se deja uno (el conocido o el primero)',async()=>{
  assert.equal(K.elegirEvento([{id:'a'},{id:'b'}],'b').id,'b');
  assert.equal(K.elegirEvento([{id:'a'},{id:'b'}],'z').id,'a');
  const a=await conSesion({},[eventoDia('2026-10-05','office'),eventoDia('2026-10-05','office'),eventoDia('2026-10-05','vacation')]);
  try{ assert.equal(a.google.vivos(a.getS().calId).filter(e=>e.start?.date==='2026-10-05').length,1); }finally{ a.cerrar(); }
});
// ── 1.7 Historial y auditoría ──
test('RN-26 cada cambio se registra con id, hora, día, antes/después, origen y dispositivo',async()=>{
  const a=await app();
  try{
    await a.tocarDia('2026-10-08');
    const e=a.getS().log[0];
    assert.match(e.id,/^[0-9a-f]{8}$/); assert.equal(e.ts,a.reloj.ahora); assert.equal(e.d,'2026-10-08');
    assert.equal(e.from,null); assert.equal(e.to,'office'); assert.equal(e.src,'manual'); assert.equal(e.dev,a.getS().dev);
    assert.deepEqual(R.srcBadge({src:'notif',ok:'ok'}),['b-ok','Aviso ✓']);
    assert.deepEqual(R.srcBadge({src:'notif',ok:'bad'}),['b-bad','Aviso ⚠']);
    assert.deepEqual(R.srcBadge({src:'notif'}),['b-unk','Aviso ?']);
    assert.deepEqual(R.srcBadge({src:'calendar'}),['b-calendar','Calendar']);
    assert.deepEqual(R.srcBadge({src:'undo'}),['b-undo','Deshecho']);
  }finally{ a.cerrar(); }
});
test('RN-27 la hoja es solo de agregar: nunca se borran ni cambian filas',async()=>{
  const a=await conSesion();
  try{
    const filas=()=>a.google.hojas.get(a.getS().sheetId).tabs.find(t=>t.title==='Historial').filas.map(f=>JSON.stringify(f));
    await a.tocarDia('2026-10-08'); await a.avanzar(6000);
    const antes=filas();
    await a.tocarDia('2026-10-08'); await a.avanzar(6000);
    await a.clic('#history .log-del'); await a.avanzar(5100);
    a.confirmar(true); await a.clic('#btn-log-clear'); await a.avanzar(100);
    const despues=filas();
    assert.deepEqual(despues.slice(0,antes.length),antes,'las filas anteriores siguen iguales');
    assert.equal(despues.length,antes.length+1);
    assert.ok(!a.google.log.some(x=>x.u.includes('sheets')&&(x.m==='DELETE'||/clear|deleteDimension/.test(JSON.stringify(x.b||'')))));
  }finally{ a.cerrar(); }
});
test('RN-28 (v21) borrar un registro se puede deshacer durante 5 s; si no, se borra',async()=>{
  const a=await conSesion();
  try{
    await a.tocarDia('2026-10-08'); await a.avanzar(6000); const id=a.getS().log[0].id;
    await a.clic('#history .log-del');
    assert.equal(a.$(`#history [data-del="${id}"]`),null,'se oculta al instante');
    assert.equal(a.getS().hidden[id],undefined,'todavía no se borra');
    await a.clic('#toast-undo'); await a.avanzar(6000);
    assert.equal(a.getS().log.length,1); assert.equal(a.getS().hidden[id],undefined);
    assert.ok(a.$(`#history [data-del="${id}"]`),'vuelve a la lista');
    await a.clic('#history .log-del'); await a.tocarDia('2026-10-09');   // otro aviso confirma el borrado pendiente
    assert.equal(a.getS().hidden[id],1);
  }finally{ a.cerrar(); }
});
test('RN-28 borrar un registro solo lo oculta (también en «Ocultos») y no cambia los días',async()=>{
  const a=await conSesion();
  try{
    await a.tocarDia('2026-10-08'); const id=a.getS().log[0].id;
    await a.clic('#history .log-del'); await a.avanzar(5100);   // se borra cuando se va el aviso con «Deshacer»
    const S=a.getS();
    assert.equal(S.data['2026-10-08'],'office'); assert.equal(S.hidden[id],1); assert.equal(S.log.length,0);
    const oc=a.google.hojas.get(S.sheetId).tabs.find(t=>t.title==='Ocultos').filas;
    assert.equal(oc.at(-1)[0],id);
    const hist=a.google.hojas.get(S.sheetId).tabs.find(t=>t.title==='Historial').filas;
    assert.ok(hist.some(f=>f[2]===id),'el registro igual llegó a la hoja');
  }finally{ a.cerrar(); }
});
test('RN-29 un cambio ya explicado por el último registro del día no se registra dos veces',()=>{
  const log=[{d:'2026-10-01',ts:1,to:'office'},{d:'2026-10-01',ts:5,to:'vacation'},{d:'2026-10-02',ts:9,to:null}];
  assert.equal(K.explained(log,'2026-10-01','vacation'),true);
  assert.equal(K.explained(log,'2026-10-01','office'),false);
  assert.equal(K.explained(log,'2026-10-02',null),true);
  assert.equal(K.explained(log,'2026-10-03','office'),false);
  assert.equal(K.ultimoRegistro(log,'2026-10-01'),5);
});
test('RN-29 en la app: lo que otro dispositivo ya registró no se duplica como «Calendar»; lo editado en Calendar sí queda',async()=>{
  const fila=(id,d,to)=>['','',id,'INFO','MARCAR','Manual',d,'','','','','','','','','','otro','','','','','',JSON.stringify({id,ts:ms('2026-10-06T08:00:00'),d,from:null,to,src:'manual',dev:'otro'})];
  const a=await conSesion({antes:({google})=>{
    google.archivos.set('f070',{id:'f070',name:'Office Tracker · Historial',mimeType:'application/vnd.google-apps.spreadsheet',modifiedTime:'2026-10-01T00:00:00.000Z',trashed:false});
    google.hojas.set('f070',{tabs:[{sheetId:1,title:'Historial',filas:[['t'],fila('o1','2026-10-09','office')]},{sheetId:2,title:'Ocultos',filas:[['t']]}]});
  }},[eventoDia('2026-10-09','office'),eventoDia('2026-10-13','vacation')]);
  try{
    const log=plano(a.getS().log);
    assert.deepEqual(log.filter(e=>e.d==='2026-10-09').map(e=>e.src),['manual'],'solo el registro original del otro dispositivo');
    assert.deepEqual(log.filter(e=>e.d==='2026-10-13').map(e=>e.src),['calendar'],'editado directo en Calendar');
    assert.equal(a.getS().data['2026-10-09'],'office');
  }finally{ a.cerrar(); }
});
test('RN-23 en la app: con tiempo real, marcar un día lo escribe al instante en Firestore',async()=>{
  const a=await app({conFirebase:true});
  try{
    await a.clic('#btn-fb-in'); await a.avanzar(100);
    await a.tocarDia('2026-10-08');
    const w=plano(a.fb.st.escrituras).filter(([t,p])=>t==='set'&&p==='users/u1/days/2026-10-08');
    assert.equal(w.length,1); assert.equal(w[0][2].type,'office'); assert.equal(w[0][2].ts,a.reloj.ahora);
  }finally{ a.cerrar(); }
});
test('RN-30 el historial guarda hasta 1000 registros y el evento de Calendar los últimos 10 del día',async()=>{
  const log=Array.from({length:1005},(_,i)=>({id:`id${i}`,ts:1000+i,d:'2026-09-01',from:null,to:'office',src:'manual',dev:'x'}));
  const a=await conSesion({ls:{'ot-data-v2':{v:3,data:{},log}}});
  try{
    await a.tocarDia('2026-10-08');
    assert.equal(a.getS().log.length,1000);
    for(let i=0;i<11;i++) await a.tocarDia('2026-10-09');
    await a.avanzar(6000);
    const ev=a.google.vivos(a.getS().calId).find(e=>e.start?.date==='2026-10-09');
    assert.equal(ev.description.split('\n').filter(l=>/ · disp\. /.test(l)).length,10);
  }finally{ a.cerrar(); }
});
// ── Utilidades de fechas que usan las reglas ──
test('fechas: claves, semana ISO y formato ISO con zona',()=>{
  assert.equal(F.toKey(d(2026,1,5)),'2026-01-05');
  assert.equal(F.toKey(F.fromKey('2028-02-29')),'2028-02-29');
  assert.ok(F.esClave('2026-10-07')); assert.ok(!F.esClave('2026-02-30')); assert.ok(!F.esClave('2026-13-01')); assert.ok(!F.esClave('7/10/2026')); assert.ok(!F.esClave(null));
  assert.equal(F.isoWeek('2026-10-07'),'2026-W41'); assert.equal(F.isoWeek('2021-01-03'),'2020-W53'); assert.equal(F.isoWeek('2024-12-30'),'2025-W01');
  assert.equal(F.isoTs(ms('2026-10-03T21:29:05.123')),'2026-10-03T21:29:05.123-05:00');
  assert.equal(tipoValido('office'),true); assert.equal(tipoValido(null),true); assert.equal(tipoValido('otro'),false);
});

// ── Pantalla v21 (crítica de diseño): textos que salen de la regla del mes, semanas partidas y «Volver a hoy» ──
test('v21 la pantalla usa la cuota del mes, no números fijos; una semana sin días hábiles del mes no pide visitas',async()=>{
  const a=await app({inicio:'2026-11-16T08:00:00'});
  try{
    assert.equal(a.$('#bk-sub').textContent,'cuota 3 · 2 con festivo o libre');
    assert.match(a.$('#festivos').textContent,/esa semana: 2/);
    const ind=a.w.document.querySelectorAll('.week-ind');
    assert.ok(ind[0].classList.contains('none'),'26 oct – 1 nov: solo domingo en noviembre');
    assert.match(ind.at?.(-1)?.textContent??ind[ind.length-1].textContent,/\/1/,'30 nov: un solo día hábil');
    assert.equal(a.w.document.querySelectorAll('#breakdown .bk-row').length,5);
    assert.equal(a.$('#btn-hoy').hidden,true);
    await a.clic('#btn-next'); await a.clic('#btn-next');
    assert.equal(a.$('#btn-hoy').hidden,false);
    await a.clic('#btn-hoy');
    assert.equal(a.$('#nav-title').textContent,'Noviembre 2026'); assert.equal(a.$('#btn-hoy').hidden,true);
  }finally{ a.cerrar(); }
});
