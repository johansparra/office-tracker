// ═══════════════════════════════════════════════════════════
// SEMANAS ON-CALL (RN-32, RN-33): una semana de soporte 24/7 cuenta como cumplida.
// Se guarda como registro del historial en el lunes de la semana (nota «📟 On-call» o «Sin on-call»),
// así llega a los otros dispositivos con el historial compartido. Gana el registro más reciente de cada lunes.
// ═══════════════════════════════════════════════════════════
import { NOTA_ONCALL, NOTA_SIN_ONCALL } from './constantes.js';
import { toKey, fromKey, addD, monday, esClave } from './fechas.js';

export const esRegistroOnCall=e=>e?.note===NOTA_ONCALL||e?.note===NOTA_SIN_ONCALL;
// Clave del lunes de la semana de un día
export const lunesDe=key=>toKey(monday(fromKey(key)));
// { lunes: true } de las semanas cuyo último registro (por hora; empate: el que va después) es «📟 On-call»
export function semanasOnCall(log){
  const ult={};
  for(const e of log) if(esRegistroOnCall(e)&&esClave(e.d)&&fromKey(e.d).getDay()===1&&(!ult[e.d]||e.ts>=ult[e.d].ts)) ult[e.d]=e;
  return Object.fromEntries(Object.keys(ult).filter(k=>ult[k].note===NOTA_ONCALL).map(k=>[k,true]));
}
// Los 7 días (lun–dom) de cada semana on-call: no tienen avisos (RN-33)
export function diasOnCall(onCall){
  const out={};
  for(const k of Object.keys(onCall)) for(let i=0;i<7;i++) out[toKey(addD(fromKey(k),i))]=true;
  return out;
}
