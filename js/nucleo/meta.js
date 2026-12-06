// ═══════════════════════════════════════════════════════════
// META DEL MES (RN-01..RN-10). Funciones puras: dependen solo de sus argumentos.
// Solo cuentan los días del mes visible.
// ═══════════════════════════════════════════════════════════
import { METAS } from './constantes.js';
import { p2, toKey, fromKey, addD, monday, isWeekend, inMonth } from './fechas.js';
import { holidays, getHol } from './festivos.js';

// RN-02: semanas de lunes a domingo que tocan el mes
export function weeks(y,mo){
  const last=new Date(y,mo+1,0),ws=[];
  let m=monday(new Date(y,mo,1));
  while(m<=last){ ws.push({mon:new Date(m),sun:addD(m,6)}); m=addD(m,7); }
  return ws;
}
// RN-01: regla vigente para el mes (mo: 0–11) → { base, sem }
export function reglaMes(y,mo){ const k=`${y}-${p2(mo+1)}`; return METAS.filter(r=>r.desde<=k).at(-1); }
// data: { 'AAAA-MM-DD': 'office'|'vacation' } · now: hoy a las 00:00 · onCall: { lunes: true } (RN-32)
export function calcularMes(data,year,month,now,onCall={}){
  const {base,sem,vacPorDia}=reglaMes(year,month);
  let vacN=0;
  const ws=weeks(year,month).map(w=>{
    const oc=!!onCall[toKey(w.mon)];
    let hasAdj=false,vac=0,visited=0,openDays=0,hab=0;
    for(let d=new Date(w.mon);d<=w.sun;d=addD(d,1)){
      if(!inMonth(d,year,month)) continue;                    // RN-05
      const st=data[toKey(d)], h=getHol(d), we=isWeekend(d);
      if(h||st==='vacation'&&(we||!vacPorDia)) hasAdj=true;   // RN-03 (🏖️ en fin de semana = festivo de la semana)
      else if(st==='vacation') vac++;                         // RN-31: cada día hábil de vacaciones resta 1
      if(!we&&!h&&st!=='vacation') hab++;
      if(st==='office') visited++;                            // RN-06
      else if(!oc&&d>=now&&!we&&!h&&st!=='vacation') openDays++;
    }
    vacN+=vac;
    const quota=Math.max(0,sem-(hasAdj?1:0)-vac);
    return{...w,hasAdj,quota,visited:visited+(oc?Math.min(quota,hab):0),openDays};   // RN-32: on-call suma la cuota de la semana
  });
  const adjN=ws.filter(w=>w.hasAdj).length+vacN;              // descuentos: semanas con festivo + días de vacaciones (RN-31)
  const target=Math.max(0,base-adjN);                         // RN-04
  const visited=ws.reduce((s,w)=>s+w.visited,0);
  const remaining=Math.max(0,target-visited);
  const pct=target>0?Math.min(100,Math.round(visited/target*100)):100;
  const done=visited>=target;
  const active=ws.filter(w=>w.sun>=now);
  const canMax=active.reduce((s,w)=>s+Math.min(Math.max(0,w.quota-w.visited),w.openDays),0);
  const mHols=Object.entries(holidays(year)).filter(([k])=>k.startsWith(`${year}-${p2(month+1)}`)).sort();
  const upHols=mHols.map(([k,n])=>({date:fromKey(k),name:n})).filter(h=>h.date>now);
  // RN-07: días hábiles que quedan (lun–vie, sin festivo, sin marcar, desde hoy). Lo ideal es la cuota de cada semana,
  // pero lo que manda es la meta del mes: si los días que faltan ≥ los que quedan, todos son obligatorios.
  const open=[];
  for(let d=new Date(Math.max(now,new Date(year,month,1)));inMonth(d,year,month);d=addD(d,1)){
    const k=toKey(d); if(!isWeekend(d)&&!getHol(d)&&!data[k]&&!onCall[toKey(monday(d))]) open.push(k);   // RN-32: semana on-call no pide días
  }
  const slack=open.length-remaining;                        // RN-08: días hábiles que aún puedes faltar
  const must=!done&&remaining>0&&slack<=0?open:[];          // RN-10
  return{ws,adjN,target,visited,remaining,pct,done,active,canMax,upHols,mHols,open,slack,must};
}
// RN-09: qué mensaje corresponde al resumen del mes
//   tipo: cumplida · cerrado (mes pasado) · no-alcanza · si-o-si · poco-margen · vas-bien
export function estadoMes(s){
  const past=s.active.length===0, ok=s.slack>2;
  const tone=s.done?'ok':past||!ok?'warn':'go';
  const tipo=s.done?'cumplida':past?'cerrado':s.slack<0?'no-alcanza':s.slack===0?'si-o-si':!ok?'poco-margen':'vas-bien';
  return {past,ok,tone,tipo};
}
