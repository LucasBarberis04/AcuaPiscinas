/* =========================================================
   Acua Piscinas · landing
   JavaScript puro, sin librerías.

   Estructura:
     1. Utilidades (esc, h)
     2. Datos y constructores SVG (catálogo, planificador, olas)
     3. App (estado, lógica y valores que usan las vistas)
     4. Vistas (HTML de las zonas dinámicas de index.html)
     5. Motor de render (morph del DOM, eventos delegados)
   ========================================================= */
'use strict';

/* ---------- 1. Utilidades ---------- */

const esc = v => (v == null || v === false || v === true) ? '' :
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Los handlers de cada pasada de render se guardan acá; el HTML solo lleva su índice (data-click="12", etc.)
const HANDLERS = [];
const H = fn => HANDLERS.push(fn) - 1;

// Constructor de HTML/SVG como texto: h('rect', { x: 1, style: { opacity: .5 } }, hijos...)
const UNITLESS = new Set(['opacity', 'flex', 'flexGrow', 'flexShrink', 'fontWeight', 'lineHeight', 'zIndex', 'order', 'strokeWidth', 'strokeOpacity', 'fillOpacity', 'zoom']);
const KEEP_CASE = new Set(['viewBox', 'preserveAspectRatio', 'patternUnits', 'gradientUnits']);
const EVENT_ATTR = { onClick: 'data-click', onPointerDown: 'data-pointerdown', onPointerMove: 'data-pointermove', onPointerUp: 'data-pointerup', onPointerCancel: 'data-pointercancel' };
const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
function styleText(o) {
  return Object.keys(o).filter(k => o[k] != null && o[k] !== false).map(k => {
    const v = o[k];
    return kebab(k) + ':' + (typeof v === 'number' && v !== 0 && !UNITLESS.has(k) ? v / 16 + 'rem' : v);
  }).join(';');
}
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
function h(tag, props, ...kids) {
  let a = '';
  for (const k in props || {}) {
    const v = props[k];
    if (k === 'key' || k === 'ref' || v == null || v === false) continue;
    if (EVENT_ATTR[k]) a += ` ${EVENT_ATTR[k]}="${H(v)}"`;
    else if (k === 'style') a += ` style="${esc(styleText(v))}"`;
    else a += ` ${KEEP_CASE.has(k) || k.indexOf('-') > -1 ? k : kebab(k)}="${esc(v)}"`;
  }
  const inner = kids.flat(Infinity).map(c => c instanceof Raw ? c.s : esc(c)).join('');
  return new Raw(`<${tag}${a}>${inner}</${tag}>`);
}

/* ---------- 2. Datos y constructores SVG ---------- */
const WA = '5493515171412';
const wa = t => 'https://wa.me/' + WA + '?text=' + encodeURIComponent(t);
const m2 = cm => (cm / 100).toFixed(2).replace('.', ',');
const lts = n => n.toLocaleString('es-AR');
// Pasa una medida de diseño (en px a escala 100%) a los px reales según la escala de styles.css
const rem = n => n / 16 * parseFloat(getComputedStyle(document.documentElement).fontSize);
const NAVY = '#0A2A5E', BLUE = '#1565C0', CEL = '#19C3E6', RED = '#E4202E';

/* ---------- Datos: piletas, insumos, líneas y obras ----------
   Se leen de data/*.csv. Si pegás acá abajo el link CSV de cada pestaña de tu Google Sheet
   (Archivo → Compartir → Publicar en la web → pestaña → CSV), el sitio usa el Sheet.
   La página nunca espera al Sheet: arranca con la última respuesta guardada en el navegador
   (o con data/*.csv si es la primera visita) y se actualiza sola cuando el Sheet contesta. */
const DATA_SOURCES = {
  lineas: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQl5E6pkYqYzFwkmDoYaKlc48nd1p-FNf7sPEfuCUqVnXdatcp0RdHcnFcDTA9QVtdw6OmEPeYK_0IE/pub?gid=791967148&single=true&output=csv',
  piletas: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQl5E6pkYqYzFwkmDoYaKlc48nd1p-FNf7sPEfuCUqVnXdatcp0RdHcnFcDTA9QVtdw6OmEPeYK_0IE/pub?gid=1659544930&single=true&output=csv',
  insumos: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQl5E6pkYqYzFwkmDoYaKlc48nd1p-FNf7sPEfuCUqVnXdatcp0RdHcnFcDTA9QVtdw6OmEPeYK_0IE/pub?gid=465721467&single=true&output=csv',
  obras: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQl5E6pkYqYzFwkmDoYaKlc48nd1p-FNf7sPEfuCUqVnXdatcp0RdHcnFcDTA9QVtdw6OmEPeYK_0IE/pub?gid=1181463895&single=true&output=csv'
};
let PALETTES = {}, LINE_DEFS = [], LINE_LABEL = {}, WARRANTY = {}, MODELS = [], SHOP = { pileta: [] }, OBRAS = [];

const normKey = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
function parseCsv(t) {
  const rows = []; let r = [], f = '', q = false;
  t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; rows.push(r); r = []; }
    else f += c;
  }
  if (f !== '' || r.length) { r.push(f); rows.push(r); }
  if (!rows.length) return [];
  const head = rows.shift().map(normKey);
  return rows.filter(x => x.some(v => v.trim() !== '')).map(x => Object.fromEntries(head.map((k, i) => [k, (x[i] || '').trim()])));
}
async function fetchText(url, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const txt = await res.text();
    if (/^\s*<(!doctype|html)/i.test(txt)) throw new Error('la respuesta no es un CSV');
    return txt;
  } finally { clearTimeout(t); }
}
const csvNum = v => {
  let s = String(v == null ? '' : v).replace(/[^\d,.\-]/g, '');
  if (!s) return null;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
};
const csvYes = v => /^(si|sí|s|yes|y|true|1|x)$/i.test(String(v || '').trim());
const csvNo = v => /^(no|n|false|0)$/i.test(String(v || '').trim());
const csvList = v => String(v || '').split('|').map(x => x.trim()).filter(Boolean);
// Links que abren una página y no una foto: ibb.co, Google Fotos, carpetas de Drive, panel o videos de Cloudinary
const NO_ES_FOTO = /\/\/(?:www\.)?ibb\.co\/|photos\.app\.goo\.gl|photos\.google\.com|goo\.gl\/photos|drive\.google\.com\/(?:drive\/|.*folders\/)|console\.cloudinary\.com|res\.cloudinary\.com\/[^/]+\/video\//i;
const avisados = new Set();
// Acepta ruta del sitio, link https, link de Google Drive o solo el nombre del archivo (se busca en `dir`)
function imgUrl(v, dir) {
  v = (v || '').trim(); if (!v) return '';
  if (NO_ES_FOTO.test(v) && !avisados.has(v)) { avisados.add(v); console.warn('Este link no es de una imagen, así que la foto no se va a ver (copiá el link directo de la foto):', v); }
  const d = v.match(/drive\.google\.com\/(?:u\/\d+\/)?(?:file\/(?:u\/\d+\/)?d\/|(?:open|uc)\?(?:[^#\s]*&)?id=)([\w-]+)/);
  if (d) return 'https://drive.google.com/thumbnail?id=' + d[1] + '&sz=w1600';
  if (/^(https?:)?\/\//.test(v) || v.indexOf('/') >= 0) return v;
  return dir + v;
}
// Pide las fotos de Cloudinary achicadas a `w` px y en el formato más liviano para cada navegador. Las demás quedan igual.
// Si el link ya trae transformaciones (antes de /v123/), se respetan. Los firmados (s--...) no se pueden tocar.
function fotoAncho(url, w) {
  const c = url.match(/^((?:https?:)?\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!s--)(.*?\/(?=v\d+\/))?(.+)$/);
  return c ? c[1] + (c[2] || '') + 'f_auto,q_auto,c_limit,w_' + w + '/' + c[3] : url;
}
// Fotos de assets/img/cat/ que tienen una imagen por color en assets/img/cat/c/ (nombre-1.webp, nombre-2.webp...) y cuántas son.
// Las que no están acá usan la misma foto para todos los colores.
const VARIANTES = {};
'clasica-s clasica-m clasica-xl clasica-max solarium-m solarium-l solarium-xl solarium-spa solarium-max mini-m mini-m-b mini-260 mini-330 mini-360 mini-360d'.split(' ').forEach(n => { VARIANTES['assets/img/cat/e-' + n + '.webp'] = 3; });
'x300 r460 r700 s530 s601 eco700 s701 s650 s702 s800 s950 m400 m465 m710'.split(' ').forEach(n => { VARIANTES['assets/img/cat/p-' + n + '.webp'] = 1; });
const HOJAS = ['lineas', 'piletas', 'insumos', 'obras'];
// Arma los datos a partir del texto de los 4 CSV, sin tocar los que están en uso. Si no sirven, tira error.
function armarDatos(textos) {
  const [lin, pil, ins, obr] = HOJAS.map(n => parseCsv(textos[n]));
  const PALETTES = {}, LINE_DEFS = [], LINE_LABEL = {}, WARRANTY = {}, MODELS = [];
  lin.forEach(r => {
    if (!r.linea) return;
    const cols = (r.colores || '').split(/[\s,;|]+/).filter(c => /^#[0-9a-f]{3,8}$/i.test(c));
    PALETTES[r.linea] = cols.length ? cols : ['#19C3E6'];
    LINE_LABEL[r.linea] = r.nombre_visible || r.linea.toUpperCase();
    WARRANTY[r.linea] = csvNum(r.garantia_anios) || 0;
    LINE_DEFS.push({ id: r.linea, label: LINE_LABEL[r.linea], cats: csvList(r.categorias) });
  });
  const ids = new Set();
  pil.forEach((r, i) => {
    if (csvNo(r.visible)) return;
    const L = csvNum(r.largo_cm), W = csvNum(r.ancho_cm), D = csvNum(r.prof_cm), def = LINE_DEFS.find(l => l.id === r.linea);
    if (!r.nombre || !L || !W || !D || !def) { console.warn('Fila ' + (i + 2) + ' de piletas ignorada (falta nombre, medidas o la línea no existe):', r); return; }
    const cat = r.categoria || 'Otras';
    if (def.cats.indexOf(cat) < 0) def.cats.push(cat);
    let id = r.id || 'm-' + normKey(r.nombre); while (ids.has(id)) id += '-' + i; ids.add(id);
    const m = { id, line: def.id, cat, name: r.nombre, L, W, D, steps: csvNum(r.escalones), cap: csvNum(r.capacidad_l), sol: r.solarium_med || null,
      photos: csvList(r.fotos).map(f => imgUrl(f, 'assets/img/cat/')) };
    if (csvYes(r.solarium)) m.solarium = true;
    if (csvYes(r.mini)) m.mini = true;
    if (r.extras) m.extras = csvList(r.extras);
    if (r.foto_real) { m.img = imgUrl(r.foto_real, 'assets/img/'); m.imgCaption = r.foto_real_leyenda || ''; }
    if (csvNum(r.precio)) m.price = csvNum(r.precio);
    if (!m.photos.length) m.photos = ['assets/img/sin-foto.svg'];
    MODELS.push(m);
  });
  const SHOP = { pileta: ins.filter(r => r.nombre && !csvNo(r.visible)).map(r => ({ name: r.nombre, desc: r.descripcion || '', img: fotoAncho(imgUrl(r.foto, 'assets/img/insumos/'), 800), alt: r.texto_alternativo || r.nombre })) };
  const OBRAS = obr.filter((r, i) => {
    if (csvNo(r.visible)) return false;
    if (!r.foto && !r.titulo) { console.warn('Fila ' + (i + 2) + ' de obras ignorada (falta la foto y el título):', r); return false; }
    return true;
  }).map(r => ({ img: fotoAncho(imgUrl(r.foto, 'assets/img/'), 1400), place: r.lugar || '', title: r.titulo || '', extras: r.extras || '' }));
  if (!LINE_DEFS.length || !MODELS.length) throw new Error('Las planillas no tienen líneas o piletas válidas');
  return { PALETTES, LINE_DEFS, LINE_LABEL, WARRANTY, MODELS, SHOP, OBRAS };
}
function usarDatos(d) { ({ PALETTES, LINE_DEFS, LINE_LABEL, WARRANTY, MODELS, SHOP, OBRAS } = d); }
// Lo mínimo para dibujar el header, el hero y el planificador antes de tener el catálogo
const DATOS_INICIALES = {
  lineas: 'linea,nombre_visible,garantia_anios,colores,categorias\nEcoLine,ECO LINE,5,#0DB2E4 #F4F5EC #F2DCB2 #C1F27C,\nPremium,PREMIUM,8,#58C0E0 #E0D8C8,Solárium',
  piletas: 'id,linea,categoria,nombre,largo_cm,ancho_cm,prof_cm,escalones,capacidad_l,solarium,solarium_med,fotos\np-m400,Premium,Solárium,M400,400,230,140,4,8000,si,"1,40 m",assets/img/cat/p-m400.webp',
  insumos: '',
  obras: ''
};
// Modelo que usa el planificador y el hero cuando nadie eligió otro
const DEFAULT_MODEL_ID = () => (MODELS.find(m => m.id === 'p-m400') || MODELS.find(m => m.solarium) || MODELS[0]).id;
const SORTS = [
  { id: 'cat-asc', label: 'Orden del catálogo' },
  { id: 'largo-asc', label: 'Largo ↑' }, { id: 'largo-desc', label: 'Largo ↓' },
  { id: 'cap-asc', label: 'Capacidad ↑' }, { id: 'cap-desc', label: 'Capacidad ↓' }
];
// Medida exterior (catálogo) incluye alero de 20 cm por lado.
// Espejo de agua = exterior − 40 cm. Loseta de 50 cm desde el borde del agua → sobresale 30 cm del exterior.
const ALERO = 20, LOSETA = 50;
const GAP = LOSETA - ALERO; // 30 cm por lado: loseta a loseta = exterior + 60 cm

// Piso del patio: plano (cuadrícula), piedra o césped — todo en cm
const FLOORS = [
  { id: 'plano', label: 'Plano', sw: 'linear-gradient(rgba(158,233,248,.35) 1px, transparent 1px) 0 0/9px 9px, linear-gradient(90deg, rgba(158,233,248,.35) 1px, transparent 1px) 0 0/9px 9px, #0D3572' },
  { id: 'piedra', label: 'Piedra', sw: 'linear-gradient(#8E877A 1px, transparent 1px) 0 0/11px 11px, linear-gradient(90deg, #8E877A 1px, transparent 1px) 0 0/11px 11px, linear-gradient(135deg, #C2BBAE, #ABA394)' },
  { id: 'cesped', label: 'Césped', sw: 'repeating-linear-gradient(90deg, #5FA344 0 7px, #56993C 7px 14px)' }
];
function floorG(PL, PW, kind, fs) {
  const border = h('rect', { key: 'bd', x: 0, y: 0, width: PL, height: PW, fill: 'none', stroke: '#fff', strokeWidth: fs * 0.14, rx: 4 });
  if (kind !== 'piedra' && kind !== 'cesped') return h('g', null, h('rect', { x: 0, y: 0, width: PL, height: PW, fill: 'rgba(158,233,248,.07)', rx: 4 }), border);
  let pat;
  if (kind === 'piedra') {
    const tones = ['#C2BBAE', '#B4AC9E', '#ABA394', '#BDB5A7', '#B8B0A2', '#C6BFB2'];
    const tiles = [];
    for (let r = 0; r < 2; r++) for (let c = -1; c < 3; c++) {
      const x = c * 50 + (r ? 25 : 0), y = r * 50;
      tiles.push(h('rect', { key: r + '-' + c, x: x + 1.5, y: y + 1.5, width: 47, height: 47, rx: 3, fill: tones[(r * 3 + c + 6) % tones.length] }));
    }
    pat = h('pattern', { id: 'flr-piedra', width: 100, height: 100, patternUnits: 'userSpaceOnUse' }, h('rect', { width: 100, height: 100, fill: '#8E877A' }), tiles);
  } else {
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const blades = [];
    for (let i = 0; i < 70; i++) { const x = rnd() * 100, y = rnd() * 100, l = 3 + rnd() * 4, a = (rnd() - .5) * .8; blades.push(h('line', { key: i, x1: x, y1: y, x2: x + Math.sin(a) * l, y2: y - Math.cos(a) * l, stroke: i % 3 ? '#4A8A32' : '#7CBF5A', strokeWidth: 1.4, strokeLinecap: 'round' })); }
    pat = h('pattern', { id: 'flr-cesped', width: 100, height: 100, patternUnits: 'userSpaceOnUse' },
      h('rect', { width: 50, height: 100, fill: '#5FA344' }), h('rect', { x: 50, width: 50, height: 100, fill: '#56993C' }), blades);
  }
  const ov = [], oc = kind === 'piedra' ? 'rgba(10,42,94,.16)' : 'rgba(255,255,255,.16)';
  for (let x = 100; x < PL; x += 100) ov.push(h('line', { key: 'ox' + x, x1: x, y1: 0, x2: x, y2: PW, stroke: oc, strokeWidth: fs * 0.05 }));
  for (let y = 100; y < PW; y += 100) ov.push(h('line', { key: 'oy' + y, x1: 0, y1: y, x2: PL, y2: y, stroke: oc, strokeWidth: fs * 0.05 }));
  return h('g', null, h('defs', null, pat), h('rect', { x: 0, y: 0, width: PL, height: PW, fill: `url(#flr-${kind})`, rx: 4 }), ov, border);
}

function planPoolG(x, y, L, W, hex, sol, fs, bad, props, view) {
  const ox = x - GAP, oy = y - GAP, OL = L + 2 * GAP, OW = W + 2 * GAP;
  const wx = x + ALERO, wy = y + ALERO, WL = L - 2 * ALERO, WW = W - 2 * ALERO;
  const kids = [
    h('rect', { key: 'sh', x: ox + 6, y: oy + 10, width: OL, height: OW, rx: 6, fill: 'rgba(0,0,0,.25)' }),
    h('rect', { key: 'los', x: ox, y: oy, width: OL, height: OW, rx: 6, fill: '#E8E2D3', stroke: bad ? RED : '#C9BFA8', strokeWidth: bad ? fs * 0.14 : 2, style: { transition: 'stroke .3s' } })
  ];
  // juntas de loseta cada 50 cm
  const joint = { stroke: '#BFB49B', strokeWidth: Math.max(1.5, fs * 0.04) };
  for (let t = ox + LOSETA; t < ox + OL - 1; t += LOSETA) {
    kids.push(h('line', Object.assign({ key: 'jt' + t, x1: t, y1: oy, x2: t, y2: wy }, joint)));
    kids.push(h('line', Object.assign({ key: 'jb' + t, x1: t, y1: wy + WW, x2: t, y2: oy + OW }, joint)));
  }
  for (let t = oy + LOSETA; t < oy + OW - 1; t += LOSETA) {
    kids.push(h('line', Object.assign({ key: 'jl' + t, x1: ox, y1: t, x2: wx, y2: t }, joint)));
    kids.push(h('line', Object.assign({ key: 'jr' + t, x1: wx + WL, y1: t, x2: ox + OL, y2: t }, joint)));
  }
  const tr = { transition: 'all .35s ease' };
  // resaltado de loseta (vista "loseta a loseta")
  kids.push(h('rect', { key: 'loshl', x: ox, y: oy, width: OL, height: OW, rx: 6, fill: view === 'los' ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,0)', stroke: view === 'los' ? CEL : 'rgba(25,195,230,0)', strokeWidth: fs * 0.22, style: Object.assign({ filter: view === 'los' ? 'drop-shadow(0 0 10px rgba(25,195,230,.9))' : 'none' }, tr), pointerEvents: 'none' }));
  // franja del alero (vista "medida exterior")
  kids.push(h('rect', { key: 'alero', x: x + ALERO / 2, y: y + ALERO / 2, width: L - ALERO, height: W - ALERO, rx: 8, fill: 'none', stroke: view === 'ext' ? 'rgba(25,195,230,.35)' : 'rgba(25,195,230,0)', strokeWidth: ALERO, style: tr, pointerEvents: 'none' }));
  // borde exterior de la pileta (alero, bajo la loseta)
  kids.push(h('rect', { key: 'ext', x, y, width: L, height: W, rx: 8, fill: 'none', stroke: view === 'ext' ? CEL : 'rgba(25,195,230,0)', strokeWidth: view === 'ext' ? fs * 0.16 : Math.max(1.5, fs * 0.05), strokeDasharray: `${fs * 0.4} ${fs * 0.22}`, style: Object.assign({ filter: view === 'ext' ? 'drop-shadow(0 0 8px rgba(25,195,230,.9))' : 'none' }, tr), pointerEvents: 'none' }));
  // espejo de agua
  kids.push(h('rect', { key: 'wt', x: wx, y: wy, width: WL, height: WW, rx: 10, fill: hex, stroke: view === 'agua' ? '#fff' : 'rgba(255,255,255,0)', strokeWidth: fs * 0.14, style: Object.assign({ filter: view === 'agua' ? 'drop-shadow(0 0 10px rgba(25,195,230,.95))' : 'none' }, tr, { transition: 'fill .5s ease, stroke .35s ease' }) }));
  const sw = Math.min(32, WL * 0.08);
  for (let i = 0; i < 3; i++) kids.push(h('rect', { key: 'st' + i, x: wx + i * sw, y: wy, width: sw, height: WW * 0.5, fill: '#fff', opacity: 0.32 - i * 0.09, rx: i === 0 ? 8 : 0 }));
  if (sol) kids.push(h('rect', { key: 'sol', x: wx + WL * 0.76, y: wy, width: WL * 0.24, height: WW, fill: '#fff', opacity: 0.28, rx: 10 }));
  kids.push(h('rect', { key: 'gl', x: wx, y: wy, width: WL, height: WW, rx: 10, fill: 'url(#gwplan)' }));
  return h('g', Object.assign({ key: 'planpool' }, props || {}),
    h('defs', { key: 'd' }, h('linearGradient', { id: 'gwplan', x1: 0, y1: 0, x2: 1, y2: 1 },
      h('stop', { offset: '0%', stopColor: '#fff', stopOpacity: 0.45 }), h('stop', { offset: '55%', stopColor: '#fff', stopOpacity: 0.05 }), h('stop', { offset: '100%', stopColor: '#000', stopOpacity: 0.12 }))),
    kids);
}

function poolG(k, x, y, L, W, hex, sol, props) {
  const c = Math.max(10, Math.min(16, W * 0.07));
  const iw = L - 2 * c, ih = W - 2 * c;
  const sw = Math.min(32, iw * 0.08);
  const kids = [
    h('defs', { key: 'd' },
      h('linearGradient', { id: 'gw' + k, x1: 0, y1: 0, x2: 1, y2: 1 },
        h('stop', { offset: '0%', stopColor: '#fff', stopOpacity: 0.45 }),
        h('stop', { offset: '55%', stopColor: '#fff', stopOpacity: 0.05 }),
        h('stop', { offset: '100%', stopColor: '#000', stopOpacity: 0.12 }))),
    h('rect', { key: 'sh', x: x + 4, y: y + 8, width: L, height: W, rx: 22, fill: 'rgba(0,0,0,.18)' }),
    h('rect', { key: 'cp', x, y, width: L, height: W, rx: 22, fill: '#F6F3EC', stroke: '#DCD5C4', strokeWidth: 2 }),
    h('rect', { key: 'wt', x: x + c, y: y + c, width: iw, height: ih, rx: 14, fill: hex, style: { transition: 'fill .5s ease' } })
  ];
  for (let i = 0; i < 3; i++) kids.push(h('rect', { key: 's' + i, x: x + c + i * sw, y: y + c, width: sw, height: ih * 0.5, fill: '#fff', opacity: 0.32 - i * 0.09, rx: i === 0 ? 10 : 0 }));
  if (sol) kids.push(h('rect', { key: 'sol', x: x + c + iw * 0.76, y: y + c, width: iw * 0.24, height: ih, fill: '#fff', opacity: 0.28, rx: 12 }));
  kids.push(h('rect', { key: 'gl', x: x + c, y: y + c, width: iw, height: ih, rx: 14, fill: 'url(#gw' + k + ')' }));
  return h('g', Object.assign({ key: k }, props || {}), kids);
}

function catalogSvg(m, hex) {
  const VW = 1000, VH = 420, lines = [];
  for (let gx = 0; gx <= VW; gx += 100) lines.push(h('line', { key: 'x' + gx, x1: gx, y1: 0, x2: gx, y2: VH, stroke: '#C9DFEE', strokeWidth: 2 }));
  for (let gy = 10; gy <= VH; gy += 100) lines.push(h('line', { key: 'y' + gy, x1: 0, y1: gy, x2: VW, y2: gy, stroke: '#C9DFEE', strokeWidth: 2 }));
  return h('svg', { viewBox: `0 0 ${VW} ${VH}`, style: { width: '100%', height: 'auto', display: 'block' } },
    lines, poolG('c' + m.id, (VW - m.L) / 2, (VH - m.W) / 2, m.L, m.W, hex, m.solarium));
}

function wave(top, bottom, i, flip) {
  const per = 720, amp = 18 + (i % 3) * 6;
  let d = `M0 40 Q${per / 4} ${40 - amp} ${per / 2} 40`;
  for (let x = per / 2; x < 2880; x += per / 2) d += ` T${x + per / 2} 40`;
  d += ' V80 H0 Z';
  let d2 = `M0 46 Q${per / 4} ${46 + amp} ${per / 2} 46`;
  for (let x = per / 2; x < 2880; x += per / 2) d2 += ` T${x + per / 2} 46`;
  d2 += ' V66 H0 Z'; // la onda celeste termina antes del borde, tapada por la de adelante
  const svg = (dd, op, dur, rev) => h('svg', { viewBox: '0 0 2880 80', preserveAspectRatio: 'none', style: { position: 'absolute', left: 0, bottom: 0, width: '200%', height: '100%', animation: `acuaWave ${dur}s linear infinite${rev ? ' reverse' : ''}` } }, h('path', { d: dd, fill: op }));
  // Para que no quede una línea en el corte con medidas fraccionarias (escala, zoom): la base es un bloque liso del color
  // de la sección que sigue, y la onda se monta 2px sobre la sección de arriba y la de abajo.
  return h('div', { style: { position: 'relative', zIndex: 1, height: 'calc(4.5rem + 4px)', margin: '-2px 0', background: `linear-gradient(${top} 78%, ${bottom} 78%)`, overflow: 'hidden', lineHeight: 0 } },
    svg(d2, CEL, 22 + i * 2, true),
    h('div', { style: { position: 'absolute', inset: 0, opacity: 1 } }, svg(d, bottom, 16 + i * 3, false)));
}

const ICONS = {
  dig: h('svg', { width: '1.75rem', height: '1.75rem', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M3 20h18' }), h('path', { d: 'M6 20v-5h12v5' }), h('path', { d: 'M14 4l4 4-6 6' })),
  pool: h('svg', { width: '1.75rem', height: '1.75rem', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('rect', { x: 3, y: 5, width: 18, height: 12, rx: 3 }), h('path', { d: 'M3 13c2 0 2-1.5 4.5-1.5S10 13 12 13s2-1.5 4.5-1.5S19 13 21 13' }), h('path', { d: 'M8 17v3M16 17v3' })),
  check: h('svg', { width: '1.75rem', height: '1.75rem', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2' }), h('path', { d: 'M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2' }), h('path', { d: 'M8 7l3 3 5-6' }))
};


// Años de garantía según la planilla (el número de respaldo se usa si la línea no está cargada)
const garantia = (linea, respaldo) => WARRANTY[linea] || respaldo;

const FAQS = [
  { q: '¿Cuánto tarda la instalación?', a: 'Depende del modelo, del tipo de pileta (fibra u hormigón) y de las condiciones del terreno. Te damos el plazo estimado junto con el presupuesto. Plazo de referencia: a completar.' },
  { q: '¿Qué pasa si tengo poco patio?', a: 'La Mini Piscina M (3,50 × 2,00 m) viene con equipamiento completo instalado y lista para usar, y la Premium X300 mide 3,00 × 2,00 m. Probá el planificador de esta página: cargás las medidas de tu patio y ves qué modelos entran, a escala.' },
  { q: '¿Qué diferencia hay entre EcoLine y Premium?', a: () => `Solo la garantía: EcoLine tiene ${garantia('EcoLine', 5)} años y Premium, ${garantia('Premium', 8)} años. La calidad es la misma en las dos líneas.` },
  { q: '¿En qué colores vienen?', a: 'Según el catálogo, la línea ECO LINE está disponible en 4 colores y la línea PREMIUM en 2. Podés verlos en la ficha de cada modelo.' },
  { q: '¿Puedo instalar si alquilo?', a: 'Sí. Las minipiscinas son una opción pensada para quienes alquilan o tienen poco espacio. Consultanos por WhatsApp y vemos juntos cuál te conviene.' },
  { q: '¿Cómo cuido mi pileta?', a: 'Hacé funcionar el filtro todos los días, controlá el pH y el cloro con un kit de medición, limpiá el fondo con el barrefondos y sacá hojas con el sacahojas. En el local tenés todos los insumos y te asesoramos.' }
];

/* ---------- 3. App ---------- */

class Landing {
  state = {
    w: typeof window !== 'undefined' ? window.innerWidth : 1200,
    scrolled: false, menu: false,
    colorIdx: Object.fromEntries(LINE_DEFS.map(l => [l.id, 0])), line: LINE_DEFS[0].id, cat: 'Todas', sort: 'cat-asc', fichaPhoto: 0,
    patioL: 7, patioW: 4.5, planModel: DEFAULT_MODEL_ID(), pos: null,
    ficha: null, shopAll: false, faq: 0, ba: 50,
    form: { nombre: '', localidad: '', modelo: 'Todavía no sé', mensaje: '' }
  };

  setState(patch) { Object.assign(this.state, patch); this.schedule(); }
  // Agrupa varios setState del mismo evento en un único render
  schedule() {
    if (this._q) return;
    this._q = true;
    queueMicrotask(() => { this._q = false; render(); });
  }

  start() {
    try { const c = JSON.parse(localStorage.getItem('acua-cart') || '{}'); if (c && typeof c === 'object') this.state.cart = c; } catch (_) {}
    render();
    this._onScroll = () => { const s = window.scrollY > 40; if (s !== this.state.scrolled) this.setState({ scrolled: s }); };
    this._onResize = () => this.setState({ w: window.innerWidth });
    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('resize', this._onResize);
    this._onScroll(); this._onResize();
    this.io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.style.opacity = 1; en.target.style.transform = 'none'; this.io.unobserve(en.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    this.scan(true);
    this._t = setTimeout(() => this.scan(), 400);
  }

  // Cambia los datos con la app andando y acomoda solo lo que ya no existe; el resto del estado queda igual
  cambiarDatos(d) {
    const s = this.state, viejas = PALETTES, planAntes = MODELS.find(m => m.id === s.planModel);
    const pedido = MODELS.find(m => this.modelLabel(m) === s.form.modelo);
    const obraAbierta = s.lb != null && OBRAS.filter(x => x.img)[s.lb];
    usarDatos(d);
    const busca = id => MODELS.find(m => m.id === id), p = {};
    // El color elegido se sigue por su valor, por si en la planilla cambió el orden
    const color = (linea, i) => {
      const hex = (viejas[linea] || [])[i], pal = PALETTES[linea] || [];
      return pal[i] === hex ? i : Math.max(0, pal.indexOf(hex));
    };
    p.colorIdx = Object.fromEntries(LINE_DEFS.map(l => [l.id, color(l.id, s.colorIdx[l.id] || 0)]));
    p.modelColor = {};
    Object.keys(s.modelColor || {}).forEach(id => { const m = busca(id); if (m) p.modelColor[id] = color(m.line, s.modelColor[id]); });
    const def = LINE_DEFS.find(l => l.id === s.line);
    if (!def) { p.line = LINE_DEFS[0].id; p.cat = 'Todas'; }
    else if (def.cats.indexOf(s.cat) < 0) p.cat = 'Todas';
    const plan = busca(s.planModel);
    if (!plan) p.planModel = DEFAULT_MODEL_ID();
    if (!plan || !planAntes || plan.L !== planAntes.L || plan.W !== planAntes.W) p.pos = null;
    if (s.ficha && !busca(s.ficha)) p.ficha = null;
    if (obraAbierta) { const i = OBRAS.filter(x => x.img).findIndex(x => x.img === obraAbierta.img); p.lb = i < 0 ? null : i; }
    if (pedido) { const m = busca(pedido.id); p.form = { ...s.form, modelo: m ? this.modelLabel(m) : 'Todavía no sé' }; }
    this.setState(p);
  }

  // Animaciones de entrada: elementos con data-reveal aparecen al entrar en pantalla
  // (salvo lo que ya se ve al cargar: esconderlo para animarlo haría parpadear la página)
  scan(inicio) {
    if (!this.io) return;
    document.querySelectorAll('[data-reveal]:not([data-rv])').forEach(el => {
      el.setAttribute('data-rv', '1');
      if (inicio) { const r = el.getBoundingClientRect(); if (r.top < window.innerHeight && r.bottom > 0) return; }
      const d = +(el.getAttribute('data-delay') || 0), k = el.getAttribute('data-reveal');
      el.style.opacity = 0;
      el.style.transform = k === 'left' ? 'translateX(-32px)' : k === 'scale' ? 'scale(.94)' : 'translateY(32px)';
      el.style.transition = `opacity .9s cubic-bezier(.2,.7,.2,1) ${d}ms, transform .9s cubic-bezier(.2,.7,.2,1) ${d}ms`;
      this.io.observe(el);
    });
  }

  model(id) { return MODELS.find(m => m.id === id) || MODELS.find(m => m.id === DEFAULT_MODEL_ID()); }
  cIdx(m) { const o = (this.state.modelColor || {})[m.id]; return o != null ? o : (this.state.colorIdx[m.line] || 0); }
  hex(m) { m = m || this.model(this.state.planModel); return PALETTES[m.line][this.cIdx(m)]; }
  photoSrc(src, i) { return i && i <= VARIANTES[src] ? src.replace('assets/img/cat/', 'assets/img/cat/c/').replace('.webp', '-' + i + '.webp') : src; }
  setModelColor(id, i) { this.setState({ modelColor: { ...(this.state.modelColor || {}), [id]: i } }); }
  // Aplica un color a un grupo de modelos (categoría visible o línea completa)
  setGroupColor(line, models, i, wholeLine) {
    const mc = { ...(this.state.modelColor || {}) };
    models.forEach(m => { if (wholeLine) delete mc[m.id]; else mc[m.id] = i; });
    const upd = { modelColor: mc };
    if (wholeLine) upd.colorIdx = { ...this.state.colorIdx, [line]: i };
    this.setState(upd);
  }
  colorsFor(line, dark, m) {
    const pal = PALETTES[line], sel = m ? this.cIdx(m) : (this.state.colorIdx[line] || 0);
    return pal.map((hex, i) => ({
      hex, name: `Color ${i + 1} de ${pal.length}`,
      pick: m ? () => this.setModelColor(m.id, i) : () => this.setState({ colorIdx: { ...this.state.colorIdx, [line]: i } }),
      ring: i === sel ? (dark ? `0 0 0 3px ${CEL}` : `0 0 0 3px ${BLUE}, 0 6px 14px -4px rgba(10,42,94,.4)`) : (dark ? '0 0 0 1px rgba(255,255,255,.25)' : '0 0 0 1px rgba(10,42,94,.18)')
    }));
  }
  colorLabel(line, m) { const n = PALETTES[line].length; return `Color ${(m ? this.cIdx(m) : (this.state.colorIdx[line] || 0)) + 1} de ${n}`; }
  dims() {
    const cl = (v, a, b) => Math.min(b, Math.max(a, isNaN(v) ? a : v));
    return { PL: Math.round(cl(+this.state.patioL, 2, 40) * 100), PW: Math.round(cl(+this.state.patioW, 2, 40) * 100) };
  }
  // Modelo con medidas según orientación (rotada = largo y ancho intercambiados)
  planM() { const m = this.model(this.state.planModel); return this.state.planRot ? { ...m, L: m.W, W: m.L, rot: true, oL: m.L, oW: m.W } : m; }
  centered(m, PL, PW) { return { x: Math.round((PL - m.L) / 10) * 5, y: Math.round((PW - m.W) / 10) * 5 }; }
  pos() {
    const m = this.planM(), { PL, PW } = this.dims();
    return this.state.pos || this.centered(m, PL, PW);
  }
  toSvg(e) {
    const svg = this.svgEl; if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  goPlan(id) {
    this.setState({ planModel: id, pos: null, ficha: null });
    const el = document.getElementById('patio'), plano = this.state.w < 1100 && document.querySelector('.patio-7'); // en el celular va directo al plano
    if (plano) window.scrollTo({ top: plano.getBoundingClientRect().top + window.scrollY - rem(70), behavior: 'smooth' });
    else if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - rem(70), behavior: 'smooth' });
  }

  buildPlan() {
    const m = this.planM(), { PL, PW } = this.dims(), hex = this.hex(m);
    const BL = Math.max(PL, m.L), BW = Math.max(PW, m.W), fs = Math.max(20, (Math.max(BL, BW) + 200) / 30);
    const M = Math.ceil(fs * 2), CW = BL + 2 * M, CH = BW + 2 * M; // M: margen alrededor del patio, lo justo para los rótulos
    const p = this.pos();
    const zx = p.x - GAP, zy = p.y - GAP, zw = m.L + 2 * GAP, zh = m.W + 2 * GAP;
    const bad = zx < 0 || zy < 0 || zx + zw > PL || zy + zh > PW;
    const grid = [];
    // El fondo y la cuadrícula siguen más allá del patio para llenar el recuadro, sea cual sea su proporción
    const cien = v => Math.ceil(v / 100) * 100, EX = cien(M + Math.max(0, (this.state.w < 1100 ? 5 : 2.6) * CH - CW) / 2), EY = cien(M + Math.max(0, CW - CH) / 2);
    const X0 = -EX, X1 = BL + EX, Y0 = -EY, Y1 = BW + EY;
    for (let gx = X0; gx <= X1; gx += 100) grid.push(h('line', { key: 'gx' + gx, x1: gx, y1: Y0, x2: gx, y2: Y1, stroke: 'rgba(158,233,248,.14)', strokeWidth: fs * 0.06 }));
    for (let gy = Y0; gy <= Y1; gy += 100) grid.push(h('line', { key: 'gy' + gy, x1: X0, y1: gy, x2: X1, y2: gy, stroke: 'rgba(158,233,248,.14)', strokeWidth: fs * 0.06 }));
    const gaps = [
      { k: 'l', v: zx, x1: 0, y1: p.y + m.W / 2, x2: zx, y2: p.y + m.W / 2 },
      { k: 'r', v: PL - zx - zw, x1: zx + zw, y1: p.y + m.W / 2, x2: PL, y2: p.y + m.W / 2 },
      { k: 't', v: zy, x1: p.x + m.L / 2, y1: 0, x2: p.x + m.L / 2, y2: zy },
      { k: 'b', v: PW - zy - zh, x1: p.x + m.L / 2, y1: zy + zh, x2: p.x + m.L / 2, y2: PW }
    ].filter(g => g.v >= fs * 2.2);
    const guide = gaps.map(g => {
      const col = g.v < 0 ? '#FF8A93' : 'rgba(255,255,255,.75)';
      const tx = (g.x1 + g.x2) / 2, ty = (g.y1 + g.y2) / 2;
      return h('g', { key: 'gd' + g.k, pointerEvents: 'none' },
        h('line', { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, stroke: col, strokeWidth: fs * 0.07, strokeDasharray: `${fs * 0.3} ${fs * 0.25}` }),
        h('rect', { x: tx - fs * 1.7, y: ty - fs * 0.62, width: fs * 3.4, height: fs * 1.24, rx: fs * 0.62, fill: NAVY, stroke: col, strokeWidth: fs * 0.05 }),
        h('text', { x: tx, y: ty + fs * 0.32, fill: col, fontSize: fs * 0.82, fontWeight: 800, textAnchor: 'middle', fontFamily: 'Archivo' }, m2(g.v) + ' m'));
    });
    const onDown = e => {
      e.preventDefault();
      const s = this.toSvg(e), cur = this.pos();
      this.drag = { dx: s.x - cur.x, dy: s.y - cur.y };
      try { this.svgEl.setPointerCapture(e.pointerId); } catch (_) {}
      this.setState({ dragging: true });
    };
    const onMove = e => {
      if (!this.drag) return;
      const s = this.toSvg(e);
      let x = Math.round((s.x - this.drag.dx) / 5) * 5, y = Math.round((s.y - this.drag.dy) / 5) * 5;
      x = Math.min(CW - M - m.L, Math.max(-M, x)); y = Math.min(CH - M - m.W, Math.max(-M, y));
      this.setState({ pos: { x, y } });
    };
    const onUp = () => { if (this.drag) { this.drag = null; this.setState({ dragging: false }); } };
    return h('svg', {
      'data-plan': '', viewBox: `${-M} ${-M} ${CW} ${CH}`,
      onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp,
      style: { width: '100%', height: 'var(--plano-alto, auto)', maxHeight: 'var(--plano-max, 72vh)', display: 'block', borderRadius: 12, touchAction: 'none', userSelect: 'none' }
    },
      h('rect', { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: '#0D3572' }),
      grid,
      floorG(PL, PW, this.state.floor || 'plano', fs),
      h('text', { x: PL / 2, y: -fs * 0.9, fill: '#fff', fontSize: fs * 0.95, fontWeight: 800, textAnchor: 'middle', fontFamily: 'Archivo' }, 'Largo ' + m2(PL) + ' m'),
      h('text', { x: -fs * 0.9, y: PW / 2, fill: '#fff', fontSize: fs * 0.95, fontWeight: 800, textAnchor: 'middle', fontFamily: 'Archivo', transform: `rotate(-90 ${-fs * 0.9} ${PW / 2})` }, 'Ancho ' + m2(PW) + ' m'),
      guide,
      m.rot
        ? h('g', { key: 'rotg', transform: `rotate(90 ${p.x + m.L / 2} ${p.y + m.W / 2})` }, planPoolG(p.x + m.L / 2 - m.oL / 2, p.y + m.W / 2 - m.oW / 2, m.oL, m.oW, hex, m.solarium, fs, bad, { onPointerDown: onDown, style: { cursor: this.state.dragging ? 'grabbing' : 'grab' } }, this.state.planView || null))
        : planPoolG(p.x, p.y, m.L, m.W, hex, m.solarium, fs, bad, { onPointerDown: onDown, style: { cursor: this.state.dragging ? 'grabbing' : 'grab' } }, this.state.planView || null),
      this.state.planView ? [
      h('text', { key: 'lbl', x: p.x + m.L / 2, y: p.y + m.W / 2 - fs * 0.05, fill: '#fff', fontSize: fs * 0.62, fontWeight: 800, letterSpacing: '.08em', textAnchor: 'middle', fontFamily: 'Archivo', pointerEvents: 'none', style: { paintOrder: 'stroke', stroke: 'rgba(10,42,94,.45)', strokeWidth: fs * 0.1 } }, this.planDims(m).find(d => d.id === this.state.planView).k.toUpperCase()),
      h('text', { key: 'val', x: p.x + m.L / 2, y: p.y + m.W / 2 + fs * 0.85, fill: '#fff', fontSize: fs * 0.9, fontWeight: 900, textAnchor: 'middle', fontFamily: 'Archivo', pointerEvents: 'none', style: { paintOrder: 'stroke', stroke: 'rgba(10,42,94,.45)', strokeWidth: fs * 0.12 } }, this.planDims(m).find(d => d.id === this.state.planView).v)
      ] : null
    );
  }

  modelLabel(m) { return LINE_LABEL[m.line] + ' · ' + m.cat + ' · ' + m.name + ' (' + m2(m.L) + ' × ' + m2(m.W) + ' m)'; }
  // Lleva al formulario de presupuesto con el modelo (y opcionalmente un mensaje) precargado
  goContact(modelo, mensaje) {
    return e => {
      if (e && e.preventDefault) e.preventDefault();
      const form = { ...this.state.form };
      if (modelo) form.modelo = modelo;
      if (mensaje != null) form.mensaje = mensaje;
      this.setState({ form, ficha: null, menu: false });
      setTimeout(() => {
        const el = document.getElementById('contacto');
        if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - rem(70), behavior: 'smooth' });
        setTimeout(() => { const n = document.getElementById('form-nombre'); if (n) n.focus({ preventScroll: true }); }, 700);
      }, 30);
    };
  }

  planDims(m) {
    return [
      { id: 'agua', k: 'Espejo de agua', corto: 'Agua', v: m2(m.L - 2 * ALERO) + ' × ' + m2(m.W - 2 * ALERO) + ' m' },
      { id: 'ext', k: 'Medida exterior', corto: 'Exterior', v: m2(m.L) + ' × ' + m2(m.W) + ' m' },
      { id: 'los', k: 'Loseta a loseta aprox.', corto: 'Con loseta', v: m2(m.L + 2 * GAP) + ' × ' + m2(m.W + 2 * GAP) + ' m' }
    ];
  }

  lightbox() {
    const imgs = OBRAS.filter(x => x.img), i = this.state.lb;
    const open = i != null && i >= 0 && i < imgs.length, n = imgs.length;
    const go = d => e => { e && e.stopPropagation(); this.setState({ lb: (i + d + n) % n }); };
    if (open && !this._lbKey) {
      this._lbKey = e => {
        if (this.state.lb == null) return;
        const n = OBRAS.filter(x => x.img).length; // las obras pueden cambiar cuando contesta el Sheet
        if (e.key === 'Escape') this.setState({ lb: null });
        if (e.key === 'ArrowRight') this.setState({ lb: (this.state.lb + 1) % n });
        if (e.key === 'ArrowLeft') this.setState({ lb: (this.state.lb - 1 + n) % n });
      };
      window.addEventListener('keydown', this._lbKey);
    }
    const o = open ? imgs[i] : {};
    return {
      lbOpen: open, lbMulti: n > 1, lbClose: () => this.setState({ lb: null }), lbPrev: go(-1), lbNext: go(1),
      lb: { place: o.place || '', hasPlace: !!o.place, title: o.title || '', extras: o.extras || '', hasExtras: !!o.extras },
      lbCount: open ? (i + 1) + ' / ' + n : '',
      lbImg: open ? h('img', { key: o.img, src: o.img, alt: o.title, onClick: e => e.stopPropagation(),
        style: { maxWidth: 'min(75rem, 100%)', maxHeight: 'calc(100vh - 12.5rem)', objectFit: 'contain', borderRadius: 18, boxShadow: '0 40px 100px -20px rgba(0,0,0,.7)', animation: 'acuaZoom .45s cubic-bezier(.2,.7,.2,1)' } }) : null
    };
  }

  desc(m) {
    if (m.mini) return m.cap ? 'Lista para usar · ' + lts(m.cap) + ' L · profundidad ' + m2(m.D) + ' m.' : 'Con equipamiento completo instalado. ¡Lista para usar!';
    const p = [];
    if (m.solarium) p.push('Con solárium' + (m.sol ? ' de ' + m.sol : ''));
    else p.push('Sin solárium');
    if (m.steps) p.push(m.steps + ' escalones');
    p.push('profundidad ' + m2(m.D) + ' m');
    return p.join(' · ') + '.';
  }

  status() {
    const m = this.planM(), { PL, PW } = this.dims(), p = this.pos();
    const needL = m.L + 2 * GAP, needW = m.W + 2 * GAP;
    const fitsAll = PL >= needL && PW >= needW;
    const fitsPos = p.x - GAP >= 0 && p.y - GAP >= 0 && p.x + m.L + GAP <= PL && p.y + m.W + GAP <= PW;
    const okS = { bg: 'rgba(25,195,230,.14)', bd: 'rgba(25,195,230,.5)', fg: CEL };
    const badS = { bg: 'rgba(228,32,46,.16)', bd: 'rgba(228,32,46,.6)', fg: '#FF8A93' };
    if (!fitsAll) {
      const alt = [...MODELS].sort((a, b) => b.L * b.W - a.L * a.W).find(x => PL >= x.L + 2 * GAP && PW >= x.W + 2 * GAP);
      return Object.assign({}, badS, {
        title: 'No entra en tu patio', corto: alt ? '' : 'Consultanos por hormigón',
        text: `El ${m.name} necesita ${m2(needL)} × ${m2(needW)} m de loseta a loseta.` + (alt ? ` En tu patio entra el ${alt.name}.` : ' Consultanos por una pileta de hormigón a medida.'),
        hasSuggest: !!alt, suggestLabel: alt ? 'Probar con ' + alt.name : '',
        onSuggest: () => alt && this.setState({ planModel: alt.id, pos: null })
      });
    }
    if (!fitsPos) return Object.assign({}, badS, { title: 'Se sale del espacio', text: 'La pileta entra, pero en esta posición la loseta se sale del patio. Arrastrala hacia adentro.', hasSuggest: true, suggestLabel: 'Ubicar en el centro', onSuggest: () => this.setState({ pos: null }) });
    return Object.assign({}, okS, { title: '¡Entra en tu patio!', corto: `Quedan ${((PL * PW - needL * needW) / 10000).toFixed(1).replace('.', ',')} m²`, text: `Ocupa ${m2(needL)} × ${m2(needW)} m de loseta a loseta. Te quedan libres ${((PL * PW - needL * needW) / 10000).toFixed(1).replace('.', ',')} m² aprox. de patio.`, hasSuggest: false, suggestLabel: '', onSuggest: null });
  }

  renderVals() {
    const s = this.state, hex = this.hex(), isMobile = s.w < 1100;
    const navLinks = [
      { label: 'Catálogo', href: '#catalogo' }, { label: 'Tu patio', href: '#patio' }, { label: 'Proceso', href: '#proceso' },
      { label: 'Obras', href: '#obras' }, { label: 'Insumos', href: '#insumos' }, { label: 'Dónde estamos', href: '#donde' }, { label: 'Contacto', href: '#contacto' }
    ];
    const lineDef = LINE_DEFS.find(l => l.id === s.line) || LINE_DEFS[0];
    const lineTabs = LINE_DEFS.map(l => {
      const on = l.id === lineDef.id;
      return {
        label: l.label, count: MODELS.filter(m => m.line === l.id).length + ' modelos', cats: l.cats.length + ' categorías',
        colorsTxt: PALETTES[l.id].length + ' colores disponibles', years: String(WARRANTY[l.id]),
        wBg: on ? 'rgba(25,195,230,.14)' : '#F3F8FC', wBd: on ? 'rgba(25,195,230,.45)' : '#DCE9F5',
        wIconBg: on ? '#19C3E6' : '#0A2A5E', wIconFg: on ? '#0A2A5E' : '#19C3E6', wNum: on ? '#19C3E6' : '#1565C0',
        dots: PALETTES[l.id].map(hx => ({ hex: hx })),
        pick: () => this.setState({ line: l.id, cat: 'Todas', showAll: false }),
        bg: on ? NAVY : '#fff', fg: on ? '#fff' : NAVY, sub: on ? 'rgba(255,255,255,.75)' : '#3C5477',
        bd: on ? NAVY : '#DCE9F5', shadow: on ? '0 24px 40px -24px rgba(10,42,94,.7)' : 'none', dotRing: on ? 'rgba(255,255,255,.6)' : 'rgba(10,42,94,.2)'
      };
    });
    const inLineModels = MODELS.filter(m => m.line === lineDef.id);
    const catChips = ['Todas', ...lineDef.cats].map(c => ({
      label: c === 'Todas' ? 'Todas las categorías' : c,
      count: c === 'Todas' ? inLineModels.length : inLineModels.filter(m => m.cat === c).length,
      pick: () => this.setState({ cat: c, showAll: false }),
      bg: s.cat === c ? '#19C3E6' : 'transparent', fg: NAVY, bd: s.cat === c ? '#19C3E6' : '#CFE2F5'
    }));
    const [key, dir] = s.sort.split('-');
    const catOrder = m => lineDef.cats.indexOf(m.cat) * 100 + MODELS.indexOf(m);
    const list = inLineModels.filter(m => s.cat === 'Todas' || m.cat === s.cat)
      .sort((a, b) => {
        if (key === 'cat') return catOrder(a) - catOrder(b);
        if (key === 'cap') { if (a.cap == null && b.cap == null) return a.L - b.L; if (a.cap == null) return 1; if (b.cap == null) return -1; return (a.cap - b.cap) * (dir === 'asc' ? 1 : -1); }
        return (a.L - b.L || a.W - b.W) * (dir === 'asc' ? 1 : -1);
      });
    const pal = PALETTES[lineDef.id], whole = s.cat === 'Todas';
    const groupSel = list.length && list.every(m => this.cIdx(m) === this.cIdx(list[0])) ? this.cIdx(list[0]) : -1;
    const lineColors = pal.map((hx, i) => ({
      hex: hx, name: `Color ${i + 1} de ${pal.length}`,
      pick: () => this.setGroupColor(lineDef.id, whole ? inLineModels : list, i, whole),
      ring: i === groupSel ? `0 0 0 3px ${BLUE}, 0 6px 14px -4px rgba(10,42,94,.4)` : '0 0 0 1px rgba(10,42,94,.18)'
    }));
    const groupLabel = whole ? 'Colores ' + lineDef.label : 'Colores ' + s.cat;
    const nColors = PALETTES[lineDef.id].length;
    const cols = Math.max(1, Math.floor((Math.min(s.w - rem(40), rem(1240)) + rem(22)) / rem(362)));
    const limit = cols * 3, hasMore = list.length > limit;
    const shown = s.showAll ? list : list.slice(0, limit);
    const toggleAll = () => {
      if (s.showAll) { const el = document.getElementById('catalogo'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - rem(70), behavior: 'smooth' }); }
      this.setState({ showAll: !s.showAll });
    };
    this._more = { hasMore, label: s.showAll ? 'Ver menos' : `Ver más piletas (${list.length - limit})`, toggleAll };
    const catalog = shown.map(m => ({
      name: m.name, desc: this.desc(m), lineName: LINE_LABEL[m.line], catName: m.cat, warranty: 'Garantía ' + WARRANTY[m.line] + ' años', photo: fotoAncho(this.photoSrc(m.photos[0], this.cIdx(m)), 800),
      cdots: PALETTES[m.line].map((hx, i) => ({ hex: hx, name: `Color ${i + 1} de ${PALETTES[m.line].length}`, pick: () => this.setModelColor(m.id, i), ring: i === this.cIdx(m) ? `0 0 0 2px #fff, 0 0 0 4px ${BLUE}` : '0 0 0 1px rgba(10,42,94,.25)' })),
      hasPrice: !!m.price, price: m.price ? '$ ' + lts(m.price) : '',
      dims: m2(m.L) + ' × ' + m2(m.W) + ' m', depth: (m.D < 100 ? m.D + ' cm' : m2(m.D) + ' m'),
      capLabel: m.cap ? 'Capacidad' : 'Profundidad', cap: m.cap ? lts(m.cap) + ' L' : (m.D < 100 ? m.D + ' cm' : m2(m.D) + ' m'),
      colorsTxt: nColors + ' colores', dots: PALETTES[m.line].map(hx => ({ hex: hx })),
      openFicha: () => this.setState({ ficha: m.id, fichaPhoto: 0, fichaPlano: false }), tryPlan: () => this.goPlan(m.id), goContact: this.goContact(this.modelLabel(m)),
      wa: wa(`Hola Acua Piscinas! Quiero información y presupuesto de la pileta ${LINE_LABEL[m.line]} · ${m.cat} · ${m.name}.`)
    }));

    let ficha = {};
    if (s.ficha) {
      const m = this.model(s.ficha);
      const specs = [
        { k: 'Largo', v: m2(m.L) + ' m' }, { k: 'Ancho', v: m2(m.W) + ' m' }, { k: 'Profundidad', v: m.D < 100 ? m.D + ' cm' : m2(m.D) + ' m' }
      ];
      if (m.cap) specs.push({ k: 'Capacidad', v: lts(m.cap) + ' L' });
      if (m.sol) specs.push({ k: 'Solárium (H)', v: m.sol });
      if (m.steps) specs.push({ k: 'Escalones', v: String(m.steps) });
      (m.extras || []).forEach(x => { const i = x.indexOf(':'); specs.push(i > 0 ? { k: x.slice(0, i), v: x.slice(i + 1).trim() } : { k: x, v: '✓' }); });
      if (m.price) specs.unshift({ k: 'Precio', v: '$ ' + lts(m.price) });
      specs.push({ k: 'Terreno mínimo sugerido', v: m2(m.L + 60) + ' × ' + m2(m.W + 60) + ' m' });
      const cIdx = this.cIdx(m);
      const gallery = [...m.photos.map(p => ({ src: this.photoSrc(p, cIdx), cap: 'Imagen del catálogo' + (cIdx <= VARIANTES[p] ? ' · color ' + (cIdx + 1) + ' de ' + PALETTES[m.line].length : '') })), ...(m.img ? [{ src: m.img, cap: 'Instalación real · ' + (m.imgCaption || '') }] : [])];
      const pi = Math.min(s.fichaPhoto || 0, gallery.length - 1), mhex = this.hex(m);
      specs.unshift({ k: 'Línea', v: LINE_LABEL[m.line] }, { k: 'Categoría', v: m.cat });
      specs.push({ k: 'Colores disponibles', v: String(PALETTES[m.line].length) });
      specs.push({ k: 'Garantía', v: WARRANTY[m.line] + ' años' });
      ficha = {
        name: m.name, desc: this.desc(m), lineLabel: LINE_LABEL[m.line] + ' · ' + m.cat, warranty: WARRANTY[m.line] + ' años de garantía',
        svgBig: catalogSvg(m, mhex), photo: fotoAncho(gallery[pi].src, 1400), photoCap: gallery[pi].cap,
        thumbs: gallery.map((g, i) => ({ src: fotoAncho(g.src, 200), pick: () => this.setState({ fichaPhoto: i }), bd: i === pi ? '#19C3E6' : '#DCE9F5' })),
        hasThumbs: gallery.length > 1,
        colors: this.colorsFor(m.line, false, m), colorLabel: this.colorLabel(m.line, m),
        photoNote: m.photos.some(p => VARIANTES[p]) ? 'El color se aplica solo a este modelo. La imagen es una representación del color sobre el render del catálogo.' : 'La foto es de referencia; el color elegido se ve en el plano a escala.',
        // En el celular los datos van en cuadritos: los de nombre largo ocupan toda la fila y los que ya están en el encabezado no se repiten
        specs: specs.map(x => ({ ...x, tag: '', cls: ['Línea', 'Categoría', 'Garantía', 'Colores disponibles'].indexOf(x.k) >= 0 ? ' ficha-repetida' : x.k.length > 16 ? ' ficha-ancha' : '' })),
        verPlano: !!s.fichaPlano, vistas: [['Foto', false], ['Plano a escala', true]].map(([label, v]) => ({ label, on: !!s.fichaPlano === v, pick: () => this.setState({ fichaPlano: v }) })),
        tryPlan: () => this.goPlan(m.id), goContact: this.goContact(this.modelLabel(m), `Color elegido: ${cIdx + 1} de ${PALETTES[m.line].length} del catálogo.`),
        wa: wa(`Hola Acua Piscinas! Quiero presupuesto de la pileta ${LINE_LABEL[m.line]} · ${m.cat} · ${m.name}, color ${cIdx + 1} de ${PALETTES[m.line].length} del catálogo.`)
      };
    }

    const pm = this.model(s.planModel), { PL, PW } = this.dims();
    const setNum = k => e => { const v = parseFloat(String(e.target.value).replace(',', '.')); if (!isNaN(v)) this.setState({ [k]: v, pos: null }); };

    const faqs = FAQS.map((f, i) => ({
      ...f, a: typeof f.a === 'function' ? f.a() : f.a, delay: i * 80, toggle: () => this.setState({ faq: s.faq === i ? -1 : i }),
      rows: s.faq === i ? '1fr' : '0fr', rot: s.faq === i ? 45 : 0,
      bg: s.faq === i ? 'rgba(25,195,230,.12)' : 'rgba(255,255,255,.04)'
    }));

    const tints = ['#19C3E6', '#1565C0', '#5ED6F0', '#0A2A5E', '#19C3E6', '#1565C0'];
    const cart = s.cart || {};
    const setCart = c => { this.setState({ cart: c }); try { localStorage.setItem('acua-cart', JSON.stringify(c)); } catch (_) {} };
    const keyOf = (g, n) => g + '|' + n;
    const addQ = (k, d) => { const c = { ...(this.state.cart || {}) }; const q = (c[k] || 0) + d; if (q <= 0) delete c[k]; else c[k] = q; setCart(c); };
    const SHOP_LIMIT = 8;
    const shopList = s.shopAll ? SHOP.pileta : SHOP.pileta.slice(0, SHOP_LIMIT);
    const shopItems = shopList.map((p, i) => {
      const k = keyOf('pileta', p.name), q = cart[k] || 0, on = q > 0;
      return { ...p, tint: tints[i % tints.length], on, qty: q, anim: i >= SHOP_LIMIT ? `acuaCardIn .5s cubic-bezier(.2,.7,.2,1) ${(i - SHOP_LIMIT) * 90}ms both` : 'none', hasPhoto: !!p.img, noPhoto: !p.img, slot: '', ph: p.name, img: p.img || '', alt: p.alt || p.name,
        bg: on ? '#F0FAFE' : '#fff', bd: on ? '#19C3E6' : '#DCE9F5',
        btnLabel: on ? 'Quitar' : '+ Agregar', btnBg: on ? 'transparent' : '#0A2A5E', btnFg: on ? '#E4202E' : '#fff',
        toggle: () => { const c = { ...(this.state.cart || {}) }; if (c[k]) delete c[k]; else c[k] = 1; setCart(c); },
        inc: () => addQ(k, 1), dec: () => addQ(k, -1) };
    });
    const GROUP = { pileta: 'Para tu pileta' };
    const cartKeys = Object.keys(cart).filter(k => k.indexOf('pileta|') === 0);
    const cartItems = cartKeys.map(k => { const [g, n] = k.split('|'); return { name: n, group: GROUP[g], qty: cart[k], inc: () => addQ(k, 1), dec: () => addQ(k, -1), remove: () => addQ(k, -cart[k]) }; });
    const cartCount = cartItems.reduce((a, c) => a + c.qty, 0);
    const cartMsg = 'Hola Acua Piscinas! Quiero consultar precio y promociones de:\n' +
      cartItems.map(c => `• ${c.name} ×${c.qty}`).join('\n') +
      ((s.cartName || '').trim() ? `\nNombre: ${s.cartName.trim()}` : '') +
      ((s.cartNote || '').trim() ? `\nComentario: ${s.cartNote.trim()}` : '');
    this._cart = {
      cartBar: cartItems.length > 0 && !s.cartOpen, cartOpen: !!s.cartOpen, cartEmpty: cartItems.length === 0, cartItems,
      cartCount: String(cartItems.length), cartTxt: cartItems.length === 1 ? 'producto seleccionado' : 'productos seleccionados',
      openCart: () => this.setState({ cartOpen: true }), closeCart: () => this.setState({ cartOpen: false }),
      cartWa: wa(cartMsg), cartName: s.cartName || '', cartNote: s.cartNote || '',
      onCartName: e => this.setState({ cartName: e.target.value }), onCartNote: e => this.setState({ cartNote: e.target.value }),
      cartSent: () => setTimeout(() => setCart({}), 300) && this.setState({ cartOpen: false })
    };
    const shopToggle = () => {
      if (this.state.shopAll) { const el = document.getElementById('insumos'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - rem(70), behavior: 'smooth' }); }
      this.setState({ shopAll: !this.state.shopAll });
    };
    this._shopMore = { shopHasMore: SHOP.pileta.length > SHOP_LIMIT, shopExpanded: s.shopAll ? 'true' : 'false', shopMoreLabel: s.shopAll ? 'Ver menos' : 'Ver más insumos', shopArrowRot: s.shopAll ? 180 : 0, shopToggle };

    const baSet = e => {
      const r = e.currentTarget.getBoundingClientRect();
      this.setState({ ba: Math.max(2, Math.min(98, ((e.clientX - r.left) / r.width) * 100)) });
    };

    const setForm = k => e => this.setState({ form: { ...this.state.form, [k]: e.target.value } });

    const bubbles = h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' } },
      [8, 18, 30, 44, 58, 70, 82, 92].map((l, i) => h('span', { key: i, style: {
        position: 'absolute', bottom: -30, left: l + '%', width: 8 + (i % 4) * 6, height: 8 + (i % 4) * 6, borderRadius: '50%',
        border: '1.5px solid rgba(158,233,248,.55)', background: 'rgba(25,195,230,.08)',
        animation: `acuaRise ${11 + (i % 5) * 3}s ease-in ${i * 1.4}s infinite`
      } })));

    const heroPlanM = this.model(DEFAULT_MODEL_ID());
    const hx = (600 - heroPlanM.L) / 2, hy = (400 - heroPlanM.W) / 2;
    const teaserLines = [];
    for (let gx = -100; gx <= 700; gx += 100) teaserLines.push(h('line', { key: 'x' + gx, x1: gx, y1: -100, x2: gx, y2: 500, stroke: 'rgba(158,233,248,.16)', strokeWidth: 3 }));
    for (let gy = -100; gy <= 500; gy += 100) teaserLines.push(h('line', { key: 'y' + gy, x1: -100, y1: gy, x2: 700, y2: gy, stroke: 'rgba(158,233,248,.16)', strokeWidth: 3 }));
    const heroCard = h('a', { href: '#patio', style: { display: 'block', textDecoration: 'none', color: '#fff', animation: 'acuaFloat 7s ease-in-out infinite' } },
      h('div', { style: { position: 'relative', overflow: 'hidden', background: 'rgba(10,42,94,.62)', backdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,.18)', borderRadius: 28, padding: 18, boxShadow: '0 40px 80px -30px rgba(0,0,0,.6)' } },
        h('div', { style: { position: 'absolute', top: 0, bottom: 0, width: '40%', background: 'linear-gradient(90deg,transparent,rgba(255,255,255,.12),transparent)', animation: 'acuaShine 6s ease-in-out infinite', pointerEvents: 'none' } }),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, padding: '0 .25rem' } },
          h('span', { style: { fontWeight: 800, fontSize: 'max(var(--fs-min), .75rem)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#9EE9F8' } }, 'Tu patio · a escala'),
          h('span', { style: { fontWeight: 800, fontSize: 'max(var(--fs-min), .75rem)', background: CEL, color: NAVY, borderRadius: 999, padding: '.3125rem .625rem' } }, '¡Entra!')),
        h('svg', { viewBox: '-100 -100 800 600', style: { width: '100%', display: 'block', borderRadius: 16, background: '#0D3572' } },
          teaserLines,
          h('rect', { x: 0, y: 0, width: 600, height: 400, fill: 'rgba(158,233,248,.07)', stroke: '#fff', strokeWidth: 5 }),
          h('rect', { x: hx - 30, y: hy - 30, width: heroPlanM.L + 60, height: heroPlanM.W + 60, rx: 24, fill: 'rgba(25,195,230,.1)', stroke: CEL, strokeWidth: 5, strokeDasharray: '16 10' }),
          poolG('hero', hx, hy, heroPlanM.L, heroPlanM.W, hex, true)),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 14, padding: '0 .25rem' } },
          h('div', null,
            h('div', { style: { fontWeight: 900, fontStretch: '115%', fontSize: 22, textTransform: 'uppercase' } }, 'Premium · M400'),
            h('div', { style: { fontSize: 13, color: 'rgba(255,255,255,.7)' } }, 'En un patio de 6,00 × 4,00 m')),
          h('span', { style: { fontWeight: 800, fontSize: 14, color: CEL } }, 'Probá el tuyo →'))));

    const waFab = h('a', { href: wa('Hola Acua Piscinas! Quería hacer una consulta.'), target: '_blank', rel: 'noopener', 'aria-label': 'WhatsApp',
      style: { position: 'fixed', right: 20, bottom: 20, zIndex: 60, width: 62, height: 62, borderRadius: '50%', background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'acuaPulse 2.2s ease-out infinite' } },
      h('svg', { width: '2rem', height: '2rem', viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('path', { d: 'M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z' }),
        h('path', { d: 'M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8c-1-.4-2.4-1.8-2.8-2.8l.8-1-1-2z', fill: '#fff', strokeWidth: 1 })));

    const fichaM = s.ficha ? this.model(s.ficha) : null;
    return {
      isMobile, isDesktop: !isMobile, navLinks,
      navBg: s.scrolled || s.menu ? 'rgba(10,42,94,.96)' : 'transparent',
      navShadow: s.scrolled ? '0 10px 30px -12px rgba(0,0,0,.45)' : 'none',
      navPad: s.scrolled ? '.5rem 0' : '1rem 0',
      logoH: s.scrolled ? 'var(--logo-s)' : 'var(--logo)',
      menuVisible: isMobile && s.menu, menuIcon: s.menu ? '✕' : '☰',
      toggleMenu: () => this.setState({ menu: !s.menu }), closeMenu: () => this.setState({ menu: false }),
      waGeneral: wa('Hola Acua Piscinas! Quiero pedir un presupuesto.'),
      waHormigon: wa('Hola Acua Piscinas! Quiero consultar por una pileta de hormigón.'),
      waRenov: wa('Hola Acua Piscinas! Quiero consultar por la renovación con revestimiento símil Bali.'),
      waPlan: wa(`Hola Acua Piscinas! Mi patio mide ${m2(PL)} × ${m2(PW)} m y me interesa la ${pm.name}. ¿Me pasan presupuesto?`),
      bubbles, heroCard, waFab,
      waveHero: wave('transparent', '#fff', 0), waveCatalog: wave('#F3F8FC', NAVY, 1), wavePlan: wave(NAVY, '#fff', 2),
      waveProceso: wave('#fff', NAVY, 3), waveRenov: wave(NAVY, '#fff', 4), waveShop: wave('#F3F8FC', NAVY, 5),
      waveFaq: wave(NAVY, '#fff', 6), waveContact: wave('#F3F8FC', NAVY, 7),
      lineTabs, catChips, lineColors, groupLabel, lineColorLabel: this.colorLabel(lineDef.id), lineName: lineDef.label, nColors,
      resultTxt: list.length === 1 ? '1 modelo' : list.length + ' modelos',
      planDims: this.planDims(pm).map(d => {
        const on = d.id === s.planView;
        return { ...d, pick: () => this.setState({ planView: on ? null : d.id }), hl: on ? '#19C3E6' : 'rgba(255,255,255,.06)', fg: on ? '#0A2A5E' : '#fff', bd: on ? '#19C3E6' : 'rgba(255,255,255,.14)', shadow: on ? '0 12px 28px -12px rgba(25,195,230,.8)' : 'none' };
      }),
      planColors: this.colorsFor(pm.line, true, pm), planColorLabel: this.colorLabel(pm.line, pm),
      floorOpts: FLOORS.map(fl => { const on = fl.id === (s.floor || 'plano'); return { ...fl, pick: () => this.setState({ floor: fl.id }), bg: on ? 'rgba(25,195,230,.16)' : 'rgba(255,255,255,.04)', bd: on ? '#19C3E6' : 'rgba(255,255,255,.18)', fg: on ? '#19C3E6' : '#fff' }; }),
      sorts: SORTS, sort: s.sort, onSort: e => this.setState({ sort: e.target.value }), catalog,
      hasMore: this._more.hasMore, moreLabel: this._more.label, toggleAll: this._more.toggleAll,
      ...this.lightbox(),
      fichaOpen: !!s.ficha, ficha, closeFicha: () => this.setState({ ficha: null }), stop: e => e.stopPropagation(),
      patioL: s.patioL, patioW: s.patioW, onPatioL: setNum('patioL'), onPatioW: setNum('patioW'),
      planModel: s.planModel, onPlanModel: e => this.setState({ planModel: e.target.value, pos: null }),
      modelOptions: MODELS.map(m => ({ id: m.id, label: `${LINE_LABEL[m.line]} · ${m.name} · ${m2(m.L)} × ${m2(m.W)} m` })),
      planSvg: this.buildPlan(), planInfo: !!s.planInfo, toggleInfo: () => this.setState({ planInfo: !s.planInfo }), status: this.status(), centerPool: () => this.setState({ pos: null }),
      rotatePool: () => this.setState({ planRot: !s.planRot, pos: null }), rotLabel: s.planRot ? 'Vertical' : 'Horizontal',
      steps: [
        { n: '01', delay: 0, icon: ICONS.dig, title: 'Excavación', text: 'Marcamos el terreno según el modelo elegido y hacemos la excavación con las medidas exactas.' },
        { n: '02', delay: 120, icon: ICONS.pool, title: 'Colocación y filtrado', text: 'Colocamos y nivelamos la pileta, e instalamos el sistema de filtrado y sus conexiones.' },
        { n: '03', delay: 240, icon: ICONS.check, title: 'Terminación y entrega', text: 'Hacemos la terminación del borde, llenamos la pileta y te explicamos cómo mantenerla.' }
      ],
      ba: s.ba, baRight: 100 - s.ba,
      baDown: e => { this.baDrag = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} baSet(e); },
      baMove: e => { if (this.baDrag) baSet(e); }, baUp: () => { this.baDrag = false; },
      obras: OBRAS.map((o, i) => ({ ...o, delay: i * 90, rows: isMobile ? 'span 1' : 'span 2', hasExtras: !!o.extras, hasPlace: !!o.place,
        hasImg: !!o.img, noImg: !o.img, cursor: o.img ? 'zoom-in' : 'default',
        open: () => { if (o.img) this.setState({ lb: OBRAS.filter(x => x.img).indexOf(o) }); } })),
      shopItems, faqs, ...this._cart, ...this._shopMore,
      form: s.form, formOptions: ['Todavía no sé', ...MODELS.map(m => this.modelLabel(m)), 'Pileta de hormigón', 'Renovación símil Bali'],
      goContactGeneral: this.goContact(null), goContactHormigon: this.goContact('Pileta de hormigón'),
      goContactRenov: this.goContact('Renovación símil Bali'),
      goHeroHormigon: this.goContact('Pileta de hormigón', 'Quiero presupuesto de una pileta de hormigón.'),
      goContactPlan: this.goContact(this.modelLabel(pm), `Mi patio mide ${m2(PL)} m de largo × ${m2(PW)} m de ancho (lo cargué en el planificador).`),
      onNombre: setForm('nombre'), onLocalidad: setForm('localidad'), onModelo: setForm('modelo'), onMensaje: setForm('mensaje'),
      onSubmit: e => {
        e.preventDefault(); const f = this.state.form;
        const miss = !f.nombre.trim() ? 'form-nombre' : !f.localidad.trim() ? 'form-localidad' : null;
        if (miss) { const el = document.getElementById(miss); if (el) { el.focus(); el.reportValidity && el.reportValidity(); } return; }
        const t = `Hola Acua Piscinas! Quiero pedir un presupuesto.\nNombre: ${f.nombre.trim()}\nLocalidad: ${f.localidad.trim()}\nModelo de interés: ${f.modelo}` + (f.mensaje.trim() ? `\nMensaje: ${f.mensaje.trim()}` : '');
        window.open(wa(t), '_blank');
      }
    };
  }
}

/* ---------- 4. Vistas ---------- */
// Una función por zona dinámica de index.html (<span class="region" data-region="...">).

const VIEWS = {
  header(V, H) {
    return `<header class="header-1" style="background:${esc(V.navBg)};box-shadow:${esc(V.navShadow)};padding:${esc(V.navPad)}">
  <div class="header-2">
    <a class="header-3" href="#inicio"><img class="header-4" src="assets/img/logo-acua-header.webp" alt="Acua Piscinas" style="height:${esc(V.logoH)}"></a>
    ${V.isDesktop ? `
      <nav class="header-5">
        ${(V.navLinks || []).map((l, $i0) => `
          <a class="header-6" href="${esc(l.href)}">${esc(l.label)}</a>
        `).join('')}
      </nav>
    ` : ''}
    <div class="header-7">
      <a class="header-8" href="#contacto" data-click="${H(V.goContactGeneral)}">Pedir presupuesto</a>
      ${V.isMobile ? `
        <button class="header-9" data-click="${H(V.toggleMenu)}" aria-label="Menú"><span>${esc(V.menuIcon)}</span></button>
      ` : ''}
    </div>
  </div>
  ${V.menuVisible ? `
    <nav class="header-10">
      ${(V.navLinks || []).map((l, $i1) => `
        <a class="header-11" href="${esc(l.href)}" data-click="${H(V.closeMenu)}">${esc(l.label)}</a>
      `).join('')}
    </nav>
  ` : ''}
</header>`;
  },

  hero_bubbles(V, H) {
    return `
  ${(V.bubbles || '')}
  `;
  },

  hero_opciones(V, H) {
    return `<a class="inicio-12" href="#catalogo"><span>Fibra de vidrio <span class="inicio-13">→</span></span><span class="inicio-26">Modelos listos para instalar</span></a>
          <a class="inicio-24" href="#contacto" data-click="${H(V.goHeroHormigon)}"><span>Hormigón <span class="inicio-13">→</span></span><span class="inicio-26">A la medida de tu terreno</span></a>`;
  },

  hero_card(V, H) {
    return `${V.isDesktop ? `
      <div class="inicio-21" data-reveal="scale" data-delay="300">${(V.heroCard || '')}</div>
    ` : ''}`;
  },

  wave_hero(V, H) {
    return `${(V.waveHero || '')}`;
  },

  tipos_goContactHormigon(V, H) {
    return `<a class="tipos-27" href="#contacto" data-click="${H(V.goContactHormigon)}">Consultar por hormigón →</a>`;
  },

  catalogo_lineTabs(V, H) {
    return `${(V.lineTabs || []).map((t, $i0) => `
          <button class="catalogo-17" data-click="${H(t.pick)}" style="border:2px solid ${esc(t.bd)};background:${esc(t.bg)};color:${esc(t.fg)};box-shadow:${esc(t.shadow)}">
            <span class="catalogo-18">
              <span class="catalogo-19">${esc(t.label)}</span>
              <span class="catalogo-20" style="color:${esc(t.sub)}">${esc(t.count)}<span> · ${esc(t.cats)}</span></span>
            </span>
            <span class="catalogo-21">
              <span class="catalogo-22">
                ${(t.dots || []).map((d, $i1) => `<span class="catalogo-23" style="background:${esc(d.hex)};box-shadow:0 0 0 2px ${esc(t.dotRing)}"></span>`).join('')}
              </span>
              <span class="catalogo-24" style="color:${esc(t.sub)}">${esc(t.colorsTxt)}</span>
            </span>
            <span class="catalogo-25" style="background:${esc(t.wBg)};border:1px solid ${esc(t.wBd)}">
              <span class="catalogo-26" style="background:${esc(t.wIconBg)};color:${esc(t.wIconFg)}"><svg width="1.5rem" height="1.5rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"></path><path d="M9 12l2 2 4-4"></path></svg></span>
              <span class="catalogo-27">
                <span class="catalogo-28" style="color:${esc(t.wNum)}">${esc(t.years)}</span>
                <span class="catalogo-29">años de garantía</span>
              </span>
            </span>
          </button>
        `).join('')}`;
  },

  catalogo_lineNote(V, H) {
    return `<p class="catalogo-53"><span class="catalogo-54"><svg width="1.375rem" height="1.375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"></path><path d="M9 12l2 2 4-4"></path></svg></span><span><strong class="tipos-9">Las dos líneas tienen la misma calidad.</strong> Lo único que cambia es la garantía: EcoLine, ${esc(garantia('EcoLine', 5))} años; Premium, ${esc(garantia('Premium', 8))} años.</span></p>`;
  },

  catalogo_lineName(V, H) {
    return `2 · Categoría de ${esc(V.lineName)}`;
  },

  catalogo_catChips(V, H) {
    return `${(V.catChips || []).map((c, $i0) => `
          <button class="catalogo-30" data-click="${H(c.pick)}" style="border:2px solid ${esc(c.bd)};background:${esc(c.bg)};color:${esc(c.fg)}"><span>${esc(c.label)}</span> <span class="catalogo-31">${esc(c.count)}</span></button>
        `).join('')}`;
  },

  catalogo_resultTxt(V, H) {
    return `${esc(V.resultTxt)}`;
  },

  catalogo_groupLabel(V, H) {
    return `${esc(V.groupLabel)}`;
  },

  catalogo_lineColors(V, H) {
    return `${(V.lineColors || []).map((c, $i0) => `
            <button class="catalogo-32" data-click="${H(c.pick)}" title="${esc(c.name)}" aria-label="${esc(c.name)}" style="background:${esc(c.hex)};box-shadow:${esc(c.ring)}"></button>
          `).join('')}`;
  },

  catalogo_onSort(V, H) {
    return `<select class="catalogo-33" data-input="${H(V.onSort)}" value="${esc(V.sort)}">
          ${(V.sorts || []).map((s, $i0) => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('')}
        </select>`;
  },

  catalogo_catalog(V, H) {
    return `${(V.catalog || []).map((m, $i0) => `
        <article class="catalogo-34">
          <button class="catalogo-35" data-click="${H(m.openFicha)}" aria-label="Ver detalles">
            <img class="catalogo-36" src="${esc(m.photo)}" alt="${esc(m.name)}" loading="lazy">
            <span class="catalogo-37">${esc(m.lineName)}</span>
            <span class="catalogo-38"><span class="catalogo-39"><svg width=".9375rem" height=".9375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"></path><path d="M9 12l2 2 4-4"></path></svg></span><span>${esc(m.warranty)}</span></span>
          </button>
          <div class="catalogo-40">
            <div class="catalogo-18">
              <span class="app-13">${esc(m.catName)}</span>
              <h3 class="catalogo-41">${esc(m.name)}</h3>
              <p class="catalogo-42">${esc(m.desc)}</p>
            </div>
            <div class="catalogo-43">
              <div class="catalogo-44"><span class="catalogo-45">Medidas</span><span class="contacto-9">${esc(m.dims)}</span></div>
              <div class="catalogo-44"><span class="catalogo-45">${esc(m.capLabel)}</span><span class="contacto-9">${esc(m.cap)}</span></div>
              ${m.hasPrice ? `<div class="catalogo-44 catalogo-price"><span class="catalogo-45">Precio</span><span class="contacto-9">${esc(m.price)}</span></div>` : ''}
            </div>
            <div class="patio-19">
              <div class="catalogo-46">
                ${(m.cdots || []).map((d, $i1) => `<button class="catalogo-47" data-click="${H(d.pick)}" title="${esc(d.name)}" aria-label="${esc(d.name)}" style="background:${esc(d.hex)};box-shadow:${esc(d.ring)}"></button>`).join('')}
              </div>
              <span class="catalogo-48">${esc(m.colorsTxt)}</span>
            </div>
            <div class="catalogo-49">
              <button class="catalogo-50" data-click="${H(m.openFicha)}">Ver detalles</button>
              <a class="catalogo-51" href="#contacto" data-click="${H(m.goContact)}" aria-label="Pedir presupuesto"><svg width="1.375rem" height="1.375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z"></path></svg></a>
            </div>
          </div>
        </article>
      `).join('')}`;
  },

  catalogo_hasMore(V, H) {
    return `${V.hasMore ? `
      <button class="catalogo-52" data-click="${H(V.toggleAll)}"><span>${esc(V.moreLabel)}</span></button>
    ` : ''}`;
  },

  wave_catalog(V, H) {
    return `${(V.waveCatalog || '')}`;
  },

  patio_patioL(V, H) {
    return `<input class="patio-24" type="number" step="0.1" min="2" max="40" value="${esc(V.patioL)}" data-input="${H(V.onPatioL)}">`;
  },

  patio_patioL2(V, H) {
    return `<input class="patio-25" type="range" min="2" max="40" step="0.1" value="${esc(V.patioL)}" data-input="${H(V.onPatioL)}" data-input="${H(V.onPatioL)}">`;
  },

  patio_patioW(V, H) {
    return `<input class="patio-24" type="number" step="0.1" min="2" max="40" value="${esc(V.patioW)}" data-input="${H(V.onPatioW)}">`;
  },

  patio_patioW2(V, H) {
    return `<input class="patio-25" type="range" min="2" max="40" step="0.1" value="${esc(V.patioW)}" data-input="${H(V.onPatioW)}" data-input="${H(V.onPatioW)}">`;
  },

  patio_onPlanModel(V, H) {
    return `<select class="patio-26" aria-label="Modelo" data-input="${H(V.onPlanModel)}" value="${esc(V.planModel)}">
            ${(V.modelOptions || []).map((o, $i0) => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')}
          </select>`;
  },

  patio_planColorLabel(V, H) {
    return `Color · ${esc(V.planColorLabel)}`;
  },

  patio_planColors(V, H) {
    return `${(V.planColors || []).map((c, $i0) => `
              <button class="patio-27" data-click="${H(c.pick)}" title="${esc(c.name)}" aria-label="${esc(c.name)}" style="background:${esc(c.hex)};box-shadow:${esc(c.ring)}"></button>
            `).join('')}`;
  },

  patio_floorOpts(V, H) {
    return `${(V.floorOpts || []).map((o, $i0) => `
              <button class="patio-28" data-click="${H(o.pick)}" style="background:${esc(o.bg)};border:2px solid ${esc(o.bd)};color:${esc(o.fg)}">
                <span class="patio-29" style="background:${esc(o.sw)}"></span>
                <span>${esc(o.label)}</span>
              </button>
            `).join('')}`;
  },

  patio_status_bg(V, H) {
    return `<div class="patio-30" style="background:${esc(V.status.bg)};border:1px solid ${esc(V.status.bd)}">
          <span class="patio-31" style="color:${esc(V.status.fg)}">${esc(V.status.title)}</span>
          <span class="patio-32">${esc(V.status.text)}</span>
          ${V.status.hasSuggest ? `
            <button class="patio-33" data-click="${H(V.status.onSuggest)}">${esc(V.status.suggestLabel)}</button>
          ` : ''}
        </div>`;
  },

  patio_rotatePool(V, H) {
    return `<button class="patio-34" data-click="${H(V.rotatePool)}" title="Rotar pileta"><svg width="1.125rem" height="1.125rem" viewBox="0 0 24 24" fill="none" stroke="#19C3E6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"></path><path d="M21 4v5h-5"></path></svg>Rotar · <span>${esc(V.rotLabel)}</span></button>`;
  },

  patio_centerPool(V, H) {
    return `<button class="patio-35" data-click="${H(V.centerPool)}">Centrar pileta</button>`;
  },

  patio_goContactPlan(V, H) {
    return `<a class="patio-36" href="#contacto" data-click="${H(V.goContactPlan)}">Pedir presupuesto</a>`;
  },

  patio_planDims(V, H) {
    return `${(V.planDims || []).map((d, $i0) => `
            <button class="patio-37" role="tab" data-click="${H(d.pick)}" style="background:${esc(d.hl)};color:${esc(d.fg)};border:1px solid ${esc(d.bd)};box-shadow:${esc(d.shadow)}">
              <span class="patio-38">${esc(V.isMobile ? d.corto : d.k)}</span>
              <span class="patio-39">${esc(d.v)}</span>
            </button>
          `).join('')}`;
  },

  patio_planSvg(V, H) {
    return `${(V.planSvg || '')}`;
  },

  // Solo celular: lo que va encima del plano (Rotar, Centrar, leyenda) y el aviso de una línea pegado abajo
  patio_hud(V, H) {
    const ico = d => `<svg width="1.25rem" height="1.25rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    return !V.isMobile ? '' : `<div class="patio-42">
          <button class="patio-43" data-click="${H(V.rotatePool)}" aria-label="Rotar pileta" title="Rotar">${ico('<path d="M21 12a9 9 0 1 1-3-6.7"></path><path d="M21 4v5h-5"></path>')}</button>
          <button class="patio-43" data-click="${H(V.centerPool)}" aria-label="Centrar pileta" title="Centrar">${ico('<circle cx="12" cy="12" r="6"></circle><path d="M12 2v5M12 17v5M2 12h5M17 12h5"></path>')}</button>
        </div>
        ${V.planInfo ? `<div class="patio-44" id="plano-info" data-click="${H(V.toggleInfo)}">
          <strong>${esc(V.status.text)}</strong>
          <span class="patio-19"><span class="patio-20"></span>Cuadrícula de 1 m</span>
          <span class="patio-19"><span class="patio-21"></span>Loseta de 50 cm</span>
          <span class="patio-19"><span class="patio-22"></span>Borde exterior (tocá "Exterior")</span>
          <span class="patio-19"><span class="patio-23"></span>No entra / se sale</span>
          <span>Espejo de agua: medida exterior − 40 cm, por los aleros de 20 cm.</span>
        </div>` : ''}
        <div class="patio-45" style="background:linear-gradient(${esc(V.status.bg)},${esc(V.status.bg)}),#0A2A5E;border-color:${esc(V.status.bd)}">
          <span class="patio-46" role="status"><b style="color:${esc(V.status.fg)}">${esc(V.status.title)}</b>${V.status.corto ? ` <span>${esc(V.status.corto)}</span>` : ''}</span>
          ${V.status.hasSuggest ? `<button class="patio-47" data-click="${H(V.status.onSuggest)}">${esc(V.status.suggestLabel)}</button>` : ''}
          <button class="patio-48" data-click="${H(V.toggleInfo)}" aria-expanded="${V.planInfo}" aria-label="Referencias del plano">${V.planInfo ? '✕' : 'i'}</button>
        </div>`;
  },

  wave_plan(V, H) {
    return `${(V.wavePlan || '')}`;
  },

  proceso_steps(V, H) {
    return `${(V.steps || []).map((s, $i0) => `
        <div data-reveal="up" data-delay="${esc(s.delay)}">
          <article class="proceso-3">
            <span class="proceso-4">${esc(s.n)}</span>
            <div class="proceso-5">
              <span class="proceso-6">${(s.icon || '')}</span>
              <span class="proceso-7">Etapa ${esc(s.n)}</span>
            </div>
            <h3 class="catalogo-41">${esc(s.title)}</h3>
            <p class="tipos-25">${esc(s.text)}</p>
          </article>
        </div>
      `).join('')}`;
  },

  wave_proceso(V, H) {
    return `${(V.waveProceso || '')}`;
  },

  renovaciones_goContactRenov(V, H) {
    return `<a class="renovaciones-10" href="#contacto" data-click="${H(V.goContactRenov)}">Consultar renovación</a>`;
  },

  renovaciones_baDown(V, H) {
    return `<div class="renovaciones-11" data-pointerdown="${H(V.baDown)}" data-pointermove="${H(V.baMove)}" data-pointerup="${H(V.baUp)}" data-pointercancel="${H(V.baUp)}">
        <div class="inicio-2"><img class="inicio-3" src="assets/img/renov-despues.webp" width="1000" height="810" loading="lazy" alt="Pileta renovada con revestimiento símil Bali" draggable="false"></div>
        <div class="inicio-2" style="clip-path:inset(0 ${esc(V.baRight)}% 0 0)">
          <img class="inicio-3" src="assets/img/renov-antes-real.webp" width="1000" height="810" loading="lazy" alt="Pileta pintada antes de la renovación" draggable="false">
        </div>
        <span class="renovaciones-12">ANTES</span>
        <span class="renovaciones-13">DESPUÉS</span>
        <div class="renovaciones-14" style="left:${esc(V.ba)}%">
          <div class="renovaciones-15">◂ ▸</div>
        </div>
      </div>`;
  },

  wave_renov(V, H) {
    return `${(V.waveRenov || '')}`;
  },

  obras_obras(V, H) {
    return `${(V.obras || []).map((o, $i0) => `
        <div data-reveal="up" data-delay="${esc(o.delay)}" style="grid-row:${esc(o.rows)}">
          <figure class="obras-4" data-click="${H(o.open)}" style="cursor:${esc(o.cursor)}">
            ${o.hasImg ? `
              <img class="obras-5" src="${esc(o.img)}" loading="lazy" alt="${esc(o.title)}">
              <span class="obras-6"><svg width="1.125rem" height="1.125rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path></svg></span>
            ` : ''}
            ${o.noImg ? `
              <img class="inicio-3" alt>
            ` : ''}
            <div class="obras-7"></div>
            <figcaption class="obras-8">
              ${o.hasPlace ? `<span class="obras-9"><svg width=".75rem" height=".875rem" viewBox="0 0 12 14" fill="#19C3E6"><path d="M6 0a6 6 0 0 0-6 6c0 4.2 6 8 6 8s6-3.8 6-8a6 6 0 0 0-6-6zm0 8.2A2.2 2.2 0 1 1 6 3.8a2.2 2.2 0 0 1 0 4.4z"></path></svg><span>${esc(o.place)}</span></span>` : ''}
              <span class="obras-10">${esc(o.title)}</span>
              ${o.hasExtras ? `<span class="obras-11">${esc(o.extras)}</span>` : ''}
            </figcaption>
          </figure>
        </div>
      `).join('')}`;
  },

  insumos_shopItems(V, H) {
    return `${(V.shopItems || []).map((p, $i0) => `
        <article class="insumos-7" style="background:${esc(p.bg)};border:2px solid ${esc(p.bd)};animation:${esc(p.anim)}">
          ${p.on ? `
            <span class="insumos-8">✓</span>
          ` : ''}
          ${p.hasPhoto ? `
            <div class="insumos-9">
              <img class="inicio-3" src="${esc(p.img)}" alt="${esc(p.alt)}" loading="lazy">
            </div>
          ` : ''}
          ${p.noPhoto ? `
            <span class="insumos-10" style="background:${esc(p.tint)}"></span>
          ` : ''}
          <h3 class="insumos-11">${esc(p.name)}</h3>
          <p class="insumos-12">${esc(p.desc)}</p>
          <div class="insumos-13">
            ${p.on ? `
              <div class="insumos-14">
                <button class="insumos-15" data-click="${H(p.dec)}" aria-label="Restar">−</button>
                <span class="insumos-16">${esc(p.qty)}</span>
                <button class="insumos-15" data-click="${H(p.inc)}" aria-label="Sumar">+</button>
              </div>
            ` : ''}
            <button class="insumos-17" data-click="${H(p.toggle)}" style="background:${esc(p.btnBg)};color:${esc(p.btnFg)}">${esc(p.btnLabel)}</button>
          </div>
        </article>
      `).join('')}`;
  },

  insumos_shopHasMore(V, H) {
    return `${V.shopHasMore ? `
      <button class="catalogo-52" data-click="${H(V.shopToggle)}" aria-expanded="${esc(V.shopExpanded)}" aria-controls="insumos"><span>${esc(V.shopMoreLabel)}</span><span class="insumos-18" style="transform:rotate(${esc(V.shopArrowRot)}deg)">↓</span></button>
    ` : ''}`;
  },

  wave_shop(V, H) {
    return `${(V.waveShop || '')}`;
  },

  faq_faqs(V, H) {
    return `${(V.faqs || []).map((f, $i0) => `
        <div data-reveal="up" data-delay="${esc(f.delay)}">
          <div class="faq-4" style="background:${esc(f.bg)}">
            <button class="faq-5" data-click="${H(f.toggle)}">
              <span>${esc(f.q)}</span>
              <span class="faq-6" style="transform:rotate(${esc(f.rot)}deg)">+</span>
            </button>
            <div class="faq-7" style="grid-template-rows:${esc(f.rows)}">
              <div class="faq-8"><p class="faq-9">${esc(f.a)}</p></div>
            </div>
          </div>
        </div>
      `).join('')}`;
  },

  wave_faq(V, H) {
    return `${(V.waveFaq || '')}`;
  },

  contacto_onSubmit(V, H) {
    return `<form class="contacto-18" data-reveal="up" data-submit="${H(V.onSubmit)}">
        <label class="contacto-19">Nombre
          <input class="contacto-20" id="form-nombre" value="${esc(V.form.nombre)}" data-input="${H(V.onNombre)}" required placeholder="Tu nombre">
        </label>
        <label class="contacto-19">Localidad o barrio
          <input class="contacto-20" id="form-localidad" value="${esc(V.form.localidad)}" data-input="${H(V.onLocalidad)}" required placeholder="Ej: Argüello, Mendiolaza…">
        </label>
        <label class="contacto-19">Modelo de interés
          <select class="contacto-21" value="${esc(V.form.modelo)}" data-input="${H(V.onModelo)}">
            ${(V.formOptions || []).map((o, $i0) => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}
          </select>
        </label>
        <label class="contacto-19">Mensaje (opcional)
          <textarea class="contacto-22" value="${esc(V.form.mensaje)}" data-input="${H(V.onMensaje)}" rows="3" placeholder="Medidas de tu patio, dudas…"></textarea>
        </label>
        <button class="contacto-23" type="submit">Enviar por WhatsApp</button>
      </form>`;
  },

  contacto_waGeneral(V, H) {
    return `<a class="contacto-24" href="${esc(V.waGeneral)}" target="_blank" rel="noopener">
            <span class="contacto-25"><svg width="1.375rem" height="1.375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z"></path></svg></span>
            <span class="inicio-16"><span class="contacto-26">WhatsApp directo</span><span class="contacto-16">351 517 1412</span></span>
          </a>`;
  },

  wave_contact(V, H) {
    return `${(V.waveContact || '')}`;
  },

  footer_navLinks(V, H) {
    return `${(V.navLinks || []).map((l, $i0) => `<a class="footer-9" href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}`;
  },

  whatsapp(V, H) {
    return `

${(V.waFab || '')}

`;
  },

  cart_bar(V, H) {
    return `${V.cartBar ? `
  <div class="cart-bar-1">
    <span class="cart-bar-2"><span class="cart-bar-3"><span>${esc(V.cartCount)}</span></span><span>${esc(V.cartTxt)}</span></span>
    <div class="catalogo-14">
      <button class="cart-bar-4" data-click="${H(V.openCart)}">Ver lista</button>
      <a class="cart-bar-5" href="${esc(V.cartWa)}" target="_blank" rel="noopener" data-click="${H(V.cartSent)}">Consultar por WhatsApp</a>
    </div>
  </div>
` : ''}`;
  },

  cart_drawer(V, H) {
    return `${V.cartOpen ? `
  <div class="cart-drawer-1" data-click="${H(V.closeCart)}">
    <aside class="cart-drawer-2" data-click="${H(V.stop)}">
      <div class="cart-drawer-3">
        <div class="inicio-16">
          <span class="contacto-6">Tu consulta</span>
          <span class="cart-drawer-4">Lista de insumos</span>
        </div>
        <button class="cart-drawer-5" data-click="${H(V.closeCart)}" aria-label="Cerrar">✕</button>
      </div>
      <div class="cart-drawer-6">
        ${V.cartEmpty ? `
          <p class="cart-drawer-7">Todavía no agregaste productos.</p>
        ` : ''}
        ${(V.cartItems || []).map((c, $i0) => `
          <div class="cart-drawer-8">
            <div class="cart-drawer-9">
              <span class="app-7">${esc(c.name)}</span>
              <span class="cart-drawer-10">${esc(c.group)}</span>
            </div>
            <div class="cart-drawer-11">
              <button class="cart-drawer-12" data-click="${H(c.dec)}" aria-label="Restar">−</button>
              <span class="cart-drawer-13">${esc(c.qty)}</span>
              <button class="cart-drawer-12" data-click="${H(c.inc)}" aria-label="Sumar">+</button>
            </div>
            <button class="cart-drawer-14" data-click="${H(c.remove)}" aria-label="Quitar">✕</button>
          </div>
        `).join('')}
      </div>
      <div class="cart-drawer-15">
        <label class="cart-drawer-16">Nombre
          <input class="cart-drawer-17" value="${esc(V.cartName)}" data-input="${H(V.onCartName)}" placeholder="Tu nombre">
        </label>
        <label class="cart-drawer-16">Comentario
          <textarea class="cart-drawer-18" value="${esc(V.cartNote)}" data-input="${H(V.onCartNote)}" rows="3" placeholder="(Por ejemplo: tamaño de la pileta 6 × 3 m, de fibra, el agua está verde…)"></textarea>
        </label>
        <a class="cart-drawer-19" href="${esc(V.cartWa)}" target="_blank" rel="noopener" data-click="${H(V.cartSent)}">Consultar precio por WhatsApp</a>
      </div>
    </aside>
  </div>
` : ''}`;
  },

  lightbox(V, H) {
    return `${V.lbOpen ? `
  <div class="lightbox-1" data-click="${H(V.lbClose)}">
    <button class="lightbox-2" data-click="${H(V.lbClose)}" aria-label="Cerrar">✕</button>
    ${V.lbMulti ? `
      <button class="lightbox-3" data-click="${H(V.lbPrev)}" aria-label="Anterior">‹</button>
      <button class="lightbox-4" data-click="${H(V.lbNext)}" aria-label="Siguiente">›</button>
    ` : ''}
    ${(V.lbImg || '')}
    <div class="lightbox-5" data-click="${H(V.stop)}">
      ${V.lb.hasPlace ? `<span class="lightbox-6">📍 ${esc(V.lb.place)}</span>` : ''}
      <span class="lightbox-7">${esc(V.lb.title)}</span>
      ${V.lb.hasExtras ? `<span class="lightbox-8">${esc(V.lb.extras)}</span>` : ''}
      <span class="lightbox-9">${esc(V.lbCount)}</span>
    </div>
  </div>
` : ''}`;
  },

  ficha(V, H) {
    return `${V.fichaOpen ? `
  <div class="ficha-1" data-click="${H(V.closeFicha)}">
    <div class="ficha-2${V.ficha.verPlano ? ' ficha-plano' : ''}" data-click="${H(V.stop)}">
      <button class="ficha-3" data-click="${H(V.closeFicha)}" aria-label="Cerrar">✕</button>
      <div class="ficha-4">
        <div class="ficha-25">${(V.ficha.vistas || []).map(v => `<button class="ficha-26" data-click="${H(v.pick)}" aria-pressed="${v.on}">${esc(v.label)}</button>`).join('')}</div>
        <div class="ficha-5"><img class="ficha-6" src="${esc(V.ficha.photo)}" alt="${esc(V.ficha.name)}"></div>
        <span class="catalogo-48">${esc(V.ficha.photoCap)}</span>
        ${V.ficha.hasThumbs ? `
          <div class="patio-14">
            ${(V.ficha.thumbs || []).map((t, $i0) => `
              <button class="ficha-7" data-click="${H(t.pick)}" style="border:3px solid ${esc(t.bd)}"><img class="inicio-3" src="${esc(t.src)}" alt></button>
            `).join('')}
          </div>
        ` : ''}
        <div class="ficha-8">
          <span class="app-13">Plano a escala · color elegido</span>
          ${(V.ficha.svgBig || '')}
        </div>
      </div>
      <div class="ficha-9">
        <div class="ficha-10">
          <div class="ficha-11"><span class="ficha-12">${esc(V.ficha.lineLabel)}</span><span class="ficha-13"><span class="catalogo-39"><svg width=".9375rem" height=".9375rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"></path><path d="M9 12l2 2 4-4"></path></svg></span><span>${esc(V.ficha.warranty)}</span></span></div>
          <h3 class="ficha-14">${esc(V.ficha.name)}</h3>
          <p class="ficha-15">${esc(V.ficha.desc)}</p>
        </div>
        <div class="app-10">
          ${(V.ficha.specs || []).map((s, $i1) => `
            <div class="ficha-16${s.cls}">
              <span class="catalogo-13">${esc(s.k)}</span>
              <span class="ficha-17"><span>${esc(s.v)}</span>
                ${s.tag ? `<span class="ficha-18">${esc(s.tag)}</span>` : ''}
              </span>
            </div>
          `).join('')}
        </div>
        <div class="tipos-18 ficha-27">
          <span class="ficha-19">Color · ${esc(V.ficha.colorLabel)}</span>
          <div class="patio-12">
            ${(V.ficha.colors || []).map((c, $i2) => `
              <button class="ficha-20" data-click="${H(c.pick)}" title="${esc(c.name)}" aria-label="${esc(c.name)}" style="background:${esc(c.hex)};box-shadow:${esc(c.ring)}"></button>
            `).join('')}
          </div>
          <span class="ficha-21">${esc(V.ficha.photoNote)}</span>
        </div>
        <div class="ficha-22">
          <button class="ficha-23" data-click="${H(V.ficha.tryPlan)}">Probar en mi patio</button>
          <a class="ficha-24" href="#contacto" data-click="${H(V.ficha.goContact)}">Pedir presupuesto</a>
        </div>
      </div>
    </div>
  </div>
` : ''}`;
  }
};

/* ---------- 5. Motor de render ---------- */

// Parchea el DOM existente con el HTML nuevo (conserva foco, transiciones y animaciones).
function parseStyle(s) {
  const m = {};
  (s || '').split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) m[d.slice(0, i).trim()] = d.slice(i + 1).trim(); });
  return m;
}
function patchStyle(el, next) {
  const prev = parseStyle(el._ts), cur = parseStyle(next);
  for (const k in cur) if (prev[k] !== cur[k]) el.style.setProperty(k, cur[k]);
  for (const k in prev) if (!(k in cur)) el.style.removeProperty(k);
  el._ts = next;
}
function patchAttrs(o, n) {
  const ns = n.getAttribute('style');
  if (ns !== null || o._ts) patchStyle(o, ns || '');
  for (const a of [...n.attributes]) {
    if (a.name === 'style' || (a.name === 'src' && o._fallo === a.value)) continue;
    if (a.name === 'src') o._fallo = null;
    if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  }
  for (const a of [...o.attributes]) {
    if (a.name === 'style' || a.name === 'data-rv') continue;
    if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
  }
}
function patchNode(o, n) {
  if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || o.namespaceURI !== n.namespaceURI) {
    o.replaceWith(n.cloneNode(true));
    return;
  }
  if (n.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
  if (n.nodeType !== 1) return;
  patchAttrs(o, n);
  patchChildren(o, n);
}
function patchChildren(o, n) {
  const a = [...o.childNodes], b = [...n.childNodes];
  b.forEach((nb, i) => { if (i < a.length) patchNode(a[i], nb); else o.appendChild(nb.cloneNode(true)); });
  for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
}
// Inputs controlados: el valor del estado manda sobre lo que haya en el DOM.
function syncForms(root) {
  root.querySelectorAll('input[value],textarea[value],select[value]').forEach(el => {
    const want = el.getAttribute('value');
    if (el.type === 'number') { if (parseFloat(el.value) !== parseFloat(want)) el.value = want; }
    else if (el.value !== want) el.value = want;
  });
}
function mount(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchChildren(el, t.content);
  syncForms(el);
}

// Si una foto no carga (en cualquier parte del sitio), se muestra "Foto próximamente".
// _fallo guarda la dirección que falló para que el próximo render no la vuelva a pedir.
const SIN_FOTO = 'assets/img/sin-foto.svg';
function fotoCaida(img) {
  const src = img.getAttribute('src');
  if (!src || src === SIN_FOTO) return;
  console.warn('No se pudo cargar la foto:', src);
  img._fallo = src;
  img.setAttribute('src', SIN_FOTO);
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') fotoCaida(e.target); }, true);
document.querySelectorAll('img').forEach(i => { if (i.complete && !i.naturalWidth) fotoCaida(i); }); // las que fallaron antes de cargar este archivo

let app, enPantalla = null, sinDatos = false; // enPantalla: datos reales que se están mostrando (textos y su versión armada)
function render() {
  HANDLERS.length = 0;
  const V = app.renderVals();
  document.querySelectorAll('[data-region]').forEach(el => {
    const k = el.dataset.region;
    // Catálogo, insumos y obras esperan a los datos reales; todo lo demás se dibuja enseguida
    if (!enPantalla && /^(catalogo|insumos|obras)_/.test(k)) {
      if (sinDatos && k === 'catalogo_catalog') el.innerHTML = '<p class="catalogo-55">No pudimos cargar el catálogo. Probá recargar la página o escribinos por WhatsApp.</p>';
      return;
    }
    const html = String(VIEWS[k](V, H));
    if (html !== el._html) { mount(el, html); el._html = html; }
  });
  app.svgEl = document.querySelector('[data-plan]');
  app.scan();
}

/* Eventos delegados: el HTML lleva data-click / data-input / data-submit / data-pointer* con el índice del handler. */
function dispatch(e, attr) {
  let el = e.target.closest ? e.target.closest(`[${attr}]`) : null;
  while (el) {
    const fn = HANDLERS[+el.getAttribute(attr)];
    if (fn) {
      Object.defineProperty(e, 'currentTarget', { value: el, configurable: true });
      fn(e);
    }
    if (e.cancelBubble) break;
    el = el.parentElement ? el.parentElement.closest(`[${attr}]`) : null;
  }
}
['click', 'input', 'submit', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(type =>
  document.addEventListener(type, e => dispatch(e, 'data-' + type)));

/* Arranque: dibuja ya con lo que haya a mano y, en paralelo, le pide los datos al Sheet. */
const CACHE_KEY = 'acua-datos-v2';
const leerHojas = (url, ms) => Promise.allSettled(HOJAS.map(async n => fetchText(url(n), ms))).then(rs => {
  const ok = {};
  rs.forEach((r, i) => { if (r.status === 'fulfilled') ok[HOJAS[i]] = r.value; else console.warn('No se pudo leer ' + url(HOJAS[i]) + ':', r.reason.message); });
  return ok;
});
const completas = t => !!t && HOJAS.every(n => typeof t[n] === 'string');

function mostrarDatos(textos) {
  const datos = armarDatos(textos), firma = JSON.stringify(datos);
  if (enPantalla && enPantalla.firma === firma) return;
  enPantalla = { textos, firma };
  app.cambiarDatos(datos);
  const n = document.getElementById('count-modelos'); if (n) n.textContent = MODELS.length;
}
async function cargarLocales() {
  const t = (await window.csvLocales) || await leerHojas(n => 'data/' + n + '.csv', 15000); // csvLocales: ver el <head> de index.html
  if (!enPantalla && completas(t)) mostrarDatos(t);
}
async function actualizarDesdeSheet(locales) {
  if (!HOJAS.some(n => DATA_SOURCES[n])) return;
  const t = await leerHojas(n => DATA_SOURCES[n] || 'data/' + n + '.csv', 20000);
  if (completas(t)) {
    mostrarDatos(t);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(t)); } catch (_) {}
  } else if (Object.keys(t).length) { // contestó una parte: se completa con lo que ya está en pantalla
    await locales;
    if (enPantalla) mostrarDatos({ ...enPantalla.textos, ...t });
  }
}

usarDatos(armarDatos(DATOS_INICIALES));
app = new Landing();
try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (completas(c)) mostrarDatos(c); } catch (_) {}
app.start();
const avisar = e => console.warn('No se pudieron usar los datos:', e.message);
const locales = enPantalla ? Promise.resolve() : cargarLocales().catch(avisar);
Promise.all([locales, actualizarDesdeSheet(locales).catch(avisar)]).then(() => {
  if (!enPantalla) { sinDatos = true; render(); }
});
