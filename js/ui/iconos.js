// ═══════════════════════════════════════════════════════════
// ÍCONOS DE LA INTERFAZ (SVG en línea) y chips de estado
// Los emojis de TYPE_LBL no se tocan: classify() los usa en Calendar.
// ═══════════════════════════════════════════════════════════
import { TYPE_UI, NOTA_ONCALL } from '../nucleo/constantes.js';

const svg=d=>`<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
export const IC={
  office:svg('<path d="M3.5 14V3a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v11M10.5 6.5h1.5a1 1 0 0 1 1 1V14M2 14h12M6 5h2M6 7.5h2M6 10h2"/>'),
  vacation:svg('<circle cx="8" cy="8" r="2.7"/><path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1"/>'),
  null:svg('<circle cx="8" cy="8" r="5.5"/><path d="M4.2 11.8l7.6-7.6"/>'),
  check:svg('<path d="M3.5 8.5 6.5 11.5 12.5 4.5"/>'),
  ok:svg('<circle cx="8" cy="8" r="6.2"/><path d="M5.3 8.2 7.2 10l3.5-3.8"/>'),
  warn:svg('<path d="M8 2.2 14.2 13H1.8z"/><path d="M8 6.5v3M8 11.2v.1"/>'),
  clock:svg('<circle cx="8" cy="8" r="6.2"/><path d="M8 4.8V8l2.2 1.4"/>'),
  cal:svg('<rect x="2" y="3" width="12" height="11" rx="2.2"/><path d="M2 6.5h12M5.5 1.8v2.4M10.5 1.8v2.4"/>'),
  sync:svg('<path d="M13.2 6.2A5.4 5.4 0 0 0 3.4 4.8M2.8 9.8a5.4 5.4 0 0 0 9.8 1.4"/><path d="M13.4 2.8v3.6H9.8M2.6 13.2V9.6h3.6"/>'),
  link:svg('<path d="M6.8 9.2a2.8 2.8 0 0 0 4 0l2-2a2.8 2.8 0 0 0-4-4l-.9.9M9.2 6.8a2.8 2.8 0 0 0-4 0l-2 2a2.8 2.8 0 0 0 4 4l.9-.9"/>'),
  x:svg('<path d="M4 4l8 8M12 4l-8 8"/>'),
  chev:svg('<path d="M4.5 6.2 8 9.8l3.5-3.6"/>'),
  trash:svg('<path d="M2.8 4.3h10.4M6.3 4.3V2.8h3.4v1.5M4.2 4.3l.6 8.9h6.4l.6-8.9M6.8 6.8v4M9.2 6.8v4"/>'),
  bolt:svg('<path d="M9 1.8 3.6 9h4l-.8 5.2L12.4 7H8.4z"/>'),
  sheet:svg('<rect x="2.5" y="2" width="11" height="12" rx="1.8"/><path d="M2.5 6h11M2.5 10h11M6.5 6v8"/>'),
  oncall:svg('<rect x="2" y="5" width="12" height="8.5" rx="1.8"/><path d="M4.6 8h6.8M4.6 10.8h3.6M10.2 1.8a3.4 3.4 0 0 1 2.7 1.6"/>'),   // buscapersonas (RN-33)
};
export const FLAG='<i class="co" aria-label="Festivo Colombia"></i>';
// Estado de un día solo de los valores conocidos: nunca se arma una clase o un ícono con un texto que llegó de afuera
const est=t=>t==='office'||t==='vacation'?t:'null';
export const tchip=t=>`<span class="tchip t-${est(t)}">${IC[est(t)]}${TYPE_UI[est(t)]}</span>`;
export const tico=t=>`<span class="t-${est(t)}">${IC[est(t)]}</span>`;
// Registro de on-call en el historial (RN-33): en vez de «estado → estado»
export const tOnCall=e=>`${IC.oncall}${e.note===NOTA_ONCALL?'On-call':'Sin on-call'} · semana completa`;
// ═══ Escapar texto para innerHTML (seguridad): todo dato que no sea de la app pasa por aquí ═══
const ENT={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>ENT[c]);
