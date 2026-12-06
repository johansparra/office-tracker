// ═══════════════════════════════════════════════════════════
// MARCAR UNA SEMANA ON-CALL (RN-32, RN-33): desde el contador de la semana o desde el aviso de las 10:00.
// Es un registro del historial en el lunes (lo comparten Firestore y la hoja); qué semanas están on-call lo decide nucleo/oncall.js.
// ═══════════════════════════════════════════════════════════
import { S } from '../../estado/estado.js';
import { save, online } from '../../estado/almacenamiento.js';
import { NOTA_ONCALL, NOTA_SIN_ONCALL } from '../../nucleo/constantes.js';
import { toKey, fromKey, addD, fmtDay } from '../../nucleo/fechas.js';
import { lunesDe, semanasOnCall } from '../../nucleo/oncall.js';
import { IC } from '../../ui/iconos.js';
import { openSheet, closeSheet } from '../../ui/movimiento.js';
import { render } from '../../ui/render.js';
import { avisoConDeshacer } from './marcar.js';
import { logChange, deleteLog } from '../historial/registro.js';
import { enqueue } from '../sincronizacion/sincronizar.js';
import { syncRemindersForDate } from '../avisos/programar.js';

// on: true marca, false quita. Como «Hoy no fui»: el estado del lunes no cambia (from = to) y Deshacer oculta el registro.
export function marcarOnCall(key,on,src='manual',meta={}){
  const lun=lunesDe(key), cur=S.data[lun]||null;
  const e=logChange({d:lun,from:cur,to:cur,src,note:on?NOTA_ONCALL:NOTA_SIN_ONCALL,...meta});
  save(); render();
  // Los avisos de lun–vie de esa semana se borran (on-call) o se vuelven a crear (sin on-call o al deshacer)
  const avisos=()=>{ if(online()) enqueue(async()=>{ for(let i=0;i<5;i++) await syncRemindersForDate(toKey(addD(fromKey(lun),i))); }).then(render); };
  avisoConDeshacer(`${IC.oncall}${on?'On-call':'Sin on-call'} <small>semana del ${fmtDay(lun)}</small>`,()=>{ deleteLog([e.id]); avisos(); });
  avisos();
}
// Hoja de la semana (tocar su contador en el calendario): marcar o quitar el on-call de cualquier semana
export function openWeekSheet(lun){
  const on=!!semanasOnCall(S.log)[lun];
  openSheet(`
    <h2>Semana del ${fmtDay(lun)} al ${fmtDay(toKey(addD(fromKey(lun),6)))}</h2>
    <p>${on?'Estás de on-call: esta semana cuenta como cumplida.':'Si estás de soporte 24/7 esta semana, no tienes que ir: cuenta como cumplida.'}</p>
    <div class="sheet-btns">
      ${on?'<button class="btn-s press" data-oc="off">Quitar on-call</button>':`<button class="btn-p press" data-oc="on">${IC.oncall}Estoy de on-call esta semana</button>`}
      <button class="btn-s btn-ghost press" data-oc="close">Cerrar</button>
    </div>`);
  document.querySelectorAll('[data-oc]').forEach(b=>b.addEventListener('click',()=>{ closeSheet(); if(b.dataset.oc!=='close') marcarOnCall(lun,b.dataset.oc==='on'); }));
}
