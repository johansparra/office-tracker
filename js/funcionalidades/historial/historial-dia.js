// ═══════════════════════════════════════════════════════════
// HISTORIAL DE UN DÍA (mantener presionado un día o tocar una fila del historial)
// ═══════════════════════════════════════════════════════════
import { S } from '../../estado/estado.js';
import { TYPE_UI } from '../../nucleo/constantes.js';
import { fromKey, fmtDayLong, fmtTs } from '../../nucleo/fechas.js';
import { getHol } from '../../nucleo/festivos.js';
import { srcBadge, srcText } from '../../nucleo/registro.js';
import { sheetUrl } from '../../adaptadores/google-sheets.js';
import { esRegistroOnCall } from '../../nucleo/oncall.js';
import { IC, FLAG, tchip, tico, tOnCall, esc } from '../../ui/iconos.js';
import { openSheet, closeSheet } from '../../ui/movimiento.js';
import { borrando, borrarConDeshacer } from './registro.js';
import { render } from '../../ui/render.js';

export function openDaySheet(key){
  const es=S.log.filter(e=>e.d===key&&!borrando.has(e.id)).slice().reverse();
  const st=S.data[key]||null;
  const sync=!S.cid?'Solo en este dispositivo':S.pending[key]?'<span class="sync-t">Pendiente por subir</span>':
    S.evIds[key]?'<span class="ok-t">Guardado en Google Calendar ✓</span>':'—';
  const hol=getHol(fromKey(key));
  openSheet(`
    <h2>${fmtDayLong(key)}</h2>
    ${hol?`<p>${FLAG} ${hol}</p>`:''}
    <div class="state-row">${tchip(st)} ${sync}</div>
    <div class="day-log">${es.length?es.map(e=>{const [c,l]=srcBadge(e);return `
      <div class="dl-row">
        <div class="dl-top"><span class="badge ${c}">${esc(l)}</span><span class="dl-ts">${fmtTs(e.ts)}</span>
          <button class="log-del press" data-del="${esc(e.id)}" aria-label="Borrar este registro">${IC.trash}</button></div>
        <div class="dl-chg">${esRegistroOnCall(e)?tOnCall(e):`${tico(e.from)}${esc(TYPE_UI[e.from])} <span class="t-null">→</span> ${tico(e.to)}${esc(TYPE_UI[e.to])}`}</div>
        <div class="dl-meta">${esc(srcText(e))} · disp. ${esc(e.dev)}${e.dev===S.dev?' (este)':''} · id ${esc(e.id)}</div>
      </div>`;}).join(''):'<p>Sin cambios registrados para este día.</p>'}</div>
    ${S.sheetId?`<p><a class="card-link" href="${sheetUrl()}" target="_blank" rel="noopener">${IC.sheet}Ver el log completo en Google Sheets</a></p>`:''}
    <div class="sheet-btns"><button class="btn-s press" id="sheet-close">Cerrar</button></div>`);
  document.getElementById('sheet-close').addEventListener('click',closeSheet);
  document.querySelectorAll('#sheet-body .log-del').forEach(el=>el.addEventListener('click',()=>borrarConDeshacer([el.dataset.del],()=>{ render(); if(document.getElementById('sheet').style.display!=='none') openDaySheet(key); })));
}
