'use strict';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

let accessToken = null;
let currentUserName = ''; // nombre de la cuenta de Google conectada, para el campo 'auto' "Añadida por"

let currentModule = null;
let currentBoard = null;
let navStack = [];         // pila de nodos "picker" (módulos con árbol, ej. Animales)
let items = [];            // filas ya parseadas del tablero actual
let facetState = {};       // valor seleccionado por cada facetFilter activo
let containsFilterState = {}; // valor seleccionado por cada containsFilter activo (ej. Época siembra)
let activeFilterIdx = 0;
let searchTerm = '';
let editingRow = null;     // null = alta nueva, número = edición de esa fila
let editingItem = null;    // el item original que se está editando (null en alta), para
                            // preservar el valor de los campos 'auto' (Añadida Por/Fecha
                            // añadida) al guardar una edición sin tocarlos
let sheetIdCache = {};     // `${spreadsheetId}:${sheetName}` -> sheetId numérico
let photoMap = null;       // tablero.photoLookup: {nombre -> fila de la hoja de fotos} del tablero actual

// ---------- Elementos ----------
const el = (id) => document.getElementById(id);
const loginBtnGate = el('loginBtnGate');
const logoutBtn = el('logoutBtn');
const backBtn = el('backBtn');
const topIcon = el('topIcon');
const topTitle = el('topTitle');
const loginGate = el('loginGate');
const modulesScreen = el('modulesScreen');
const boardsScreen = el('boardsScreen');
const boardScreen = el('boardScreen');
const electricidadScreen = el('electricidadScreen');
const elecPanel = el('elecPanel');
const elecPlanoTabs = el('elecPlanoTabs');
const elecPlanoImgWrap = el('elecPlanoImgWrap');
const elecPlanoImg = el('elecPlanoImg');
const elecHotspots = el('elecHotspots');
const elecNotes = el('elecNotes');
const elecAparatosBtn = el('elecAparatosBtn');
const elecAparatosOverlay = el('elecAparatosOverlay');
const elecAparatosClose = el('elecAparatosClose');
const elecAparatosImg = el('elecAparatosImg');
const elecAparatosLegend = el('elecAparatosLegend');

let elecMod = null;             // módulo actual (definición completa: controles/aparatos/planos)
let elecActivePlano = null;     // id del plano mostrado (ej. 'gallinero')
let elecSelectedControl = null; // id del automático seleccionado, o null si ninguno

const fontaneriaMenuScreen = el('fontaneriaMenuScreen');
const fontMenuList = el('fontMenuList');
const fontaneriaScreen = el('fontaneriaScreen');
const fontProximamenteScreen = el('fontProximamenteScreen');
const fontProximamenteIcon = el('fontProximamenteIcon');
const fontProximamenteTitle = el('fontProximamenteTitle');
const fontProximamenteText = el('fontProximamenteText');
const fontViewTabs = el('fontViewTabs');
const fontSvgLateral = el('fontSvgLateral');
const fontSvgPlanta = el('fontSvgPlanta');
const fontInfo = el('fontInfo');
const fontLeyendaBtn = el('fontLeyendaBtn');
const fontLeyendaOverlay = el('fontLeyendaOverlay');
const fontLeyendaClose = el('fontLeyendaClose');
const fontDepositoCasaScreen = el('fontDepositoCasaScreen');
const fontDCInfo = el('fontDCInfo');
const fontInteriorCasaScreen = el('fontInteriorCasaScreen');
const fontICInfo = el('fontICInfo');

let fontMod = null;          // módulo actual (definición completa: elementos)
let fontSelectedId = null;   // id del elemento seleccionado (clave de FONTANERIA_ELEMENTOS), o null
let fontDCSelectedId = null; // igual que fontSelectedId, pero para el tramo "Depósito a Casa"
let fontICSelectedId = null; // igual que fontSelectedId, pero para el tramo "Interior Casa"

const recetasMenuScreen = el('recetasMenuScreen');
const recetasMenuList = el('recetasMenuList');
const recetasSeccionScreen = el('recetasSeccionScreen');
const recetasSeccionList = el('recetasSeccionList');
const recetaFichaScreen = el('recetaFichaScreen');
const recetaFichaBody = el('recetaFichaBody');

let recetasMod = null;           // módulo actual (definición completa: secciones + recetasPorSeccion)
let recetasSeccionActual = null; // sección actual (objeto de RECETAS_SECCIONES), para el back y la lista

const guiasScreen = el('guiasScreen');
const guiasList = el('guiasList');
const guiaSubScreen = el('guiaSubScreen');
const guiaSubList = el('guiaSubList');
const guiaImagenScreen = el('guiaImagenScreen');
const guiaImagenImg = el('guiaImagenImg');
const guiaDocBody = el('guiaDocBody');

let guiasMod = null;   // módulo actual (definición completa: lista de guías)
let guiaActual = null; // guía actual (objeto de GUIAS_LISTA), para el back cuando tiene submenú de fotos (Multímetro)
const moduleList = el('moduleList');
const categoryScreen = el('categoryScreen');
const categoryModuleList = el('categoryModuleList');
let currentCategory = null; // categoría actual (objeto de MODULE_CATEGORIES), para el back y para volver tras cerrar un módulo
const boardList = el('boardList');
const boardSummaryEl = el('boardSummary');
const listEl = el('list');
const statusEl = el('status');
const searchInput = el('searchInput');
const filterChips = el('filterChips');
const facetFiltersEl = el('facetFilters');
const addBtn = el('addBtn');
const modalOverlay = el('modalOverlay');
const modalTitle = el('modalTitle');
const modalMeta = el('modalMeta');
const itemForm = el('itemForm');
const dynamicFields = el('dynamicFields');
const fichaContent = el('fichaContent');
const modalClose = el('modalClose');
const cancelBtn = el('cancelBtn');
const deleteBtn = el('deleteBtn');
const toastEl = el('toast');

// ---------- Autenticación ----------
// Login por redirección (flujo implícito de OAuth 2.0): en vez de la ventana
// emergente de Google Identity Services — que fallaba con "popup_closed" —, la
// propia pestaña va a accounts.google.com y Google nos devuelve a esta misma
// URL con el access token en el fragmento (#access_token=…). Requiere que
// REDIRECT_URI esté en "URIs de redireccionamiento autorizados" del cliente
// OAuth en Google Cloud (http://localhost:5500/ y la URL de GitHub Pages).
const loginError = el('loginError');
function showLoginError(msg) {
  console.error(msg);
  loginError.textContent = msg;
  loginError.classList.remove('hidden');
}

function redirectUri() {
  return location.origin + location.pathname;
}

function requestLogin() {
  loginError.classList.add('hidden');
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { sessionStorage.setItem('oauthState', state); } catch (e) { /* sin sessionStorage: no se valida el state */ }
  const params = new URLSearchParams({
    client_id: CONFIG.CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: CONFIG.SCOPES,
    include_granted_scopes: 'true',
    state,
  });
  // Si el intento anterior volvió sin todos los permisos, Google recuerda esa
  // autorización parcial y no vuelve a preguntar: se fuerza la pantalla de permisos.
  try {
    if (sessionStorage.getItem('oauthForceConsent')) {
      params.set('prompt', 'consent');
      sessionStorage.removeItem('oauthForceConsent');
    }
  } catch (e) { /* sin sessionStorage: no se fuerza */ }
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
}

// Al volver de Google: lee el resultado del fragmento de la URL, lo borra de la
// barra de direcciones y entra al menú (o muestra el error de Google).
function handleLoginRedirect() {
  if (!/access_token=|error=/.test(location.hash)) return;
  const resp = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  history.replaceState(null, '', location.pathname + location.search);
  let expected = null;
  try { expected = sessionStorage.getItem('oauthState'); sessionStorage.removeItem('oauthState'); } catch (e) { /* idem */ }
  if (expected && resp.state !== expected) {
    showLoginError('Respuesta de inicio de sesión no válida (state distinto). Vuelve a intentarlo.');
    return;
  }
  if (resp.error) {
    showLoginError('Google devolvió un error: ' + resp.error + (resp.error_description ? ' — ' + resp.error_description : ''));
    return;
  }
  const granted = (resp.scope || '').split(' ');
  const missing = CONFIG.SCOPES.split(' ').filter((s) => !granted.includes(s));
  if (missing.length) {
    try { sessionStorage.setItem('oauthForceConsent', '1'); } catch (e) { /* idem */ }
    showLoginError('Faltan permisos: en la pantalla de Google hay que dejar marcadas TODAS las casillas (sobre todo la de Hojas de cálculo). Pulsa de nuevo "Iniciar sesión" y márcalas. Faltan: ' + missing.join(', '));
    return;
  }
  accessToken = resp.access_token;
  onLogin().catch((err) => {
    console.error(err);
    showLoginError('Sesión iniciada pero falló al cargar el menú: ' + (err && err.message ? err.message : err));
  });
}

window.addEventListener('load', handleLoginRedirect);

loginBtnGate.addEventListener('click', requestLogin);

logoutBtn.addEventListener('click', () => {
  if (accessToken) {
    fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'token=' + encodeURIComponent(accessToken),
    }).catch(() => {});
  }
  accessToken = null;
  currentUserName = '';
  showGate();
});

// Nombre de la cuenta de Google conectada, para rellenar "Añadida por" solo
// (ver anadidaPorField en config.js). Se pide una única vez justo después del
// login, usando el mismo access token ya obtenido — requiere que CONFIG.SCOPES
// incluya userinfo.profile/userinfo.email (ver config.js). Si falla (sin red,
// endpoint caído…) currentUserName se queda vacío y "Añadida por" se guarda
// en blanco esa vez, sin bloquear el resto de la app.
async function fetchCurrentUserName() {
  try {
    const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) return;
    const data = await resp.json();
    currentUserName = data.name || data.given_name || data.email || '';
  } catch (err) {
    console.error(err);
  }
}

async function onLogin() {
  loginGate.classList.add('hidden');
  logoutBtn.classList.remove('hidden');
  await fetchCurrentUserName();
  showModules();
}

function showGate() {
  loginGate.classList.remove('hidden');
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  backBtn.classList.add('hidden');
  topIcon.textContent = '📋';
  topTitle.textContent = 'Mis-BBDDs';
}

// ---------- Navegación entre pantallas ----------
function showModules() {
  currentModule = null;
  currentBoard = null;
  currentCategory = null;
  navStack = [];
  modulesScreen.classList.remove('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.add('hidden');
  topIcon.textContent = '📋';
  topTitle.textContent = 'Mis-BBDDs';
  renderModules();
}

function showBoards(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.remove('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;
  renderPickerItems(mod.boards);
  renderBoardSummary(mod);
}

// Cuadro resumen encima del listado de pestañas de un módulo con `summary`
// (ej. Viajes: la pestaña TOTAL del Excel del viaje). Es solo de lectura: se
// leen los valores ya calculados por la hoja (rango `summary.range`; la primera
// fila son las cabeceras y la última, el total).
async function renderBoardSummary(mod) {
  if (!mod.summary) return;
  boardSummaryEl.innerHTML = '<div class="status">Cargando resumen…</div>';
  try {
    const s = mod.summary;
    const range = `${quoteSheet(s.sheetName)}!${s.range}`;
    const data = await sheetsFetch(mod.spreadsheetId, `/values/${encodeURIComponent(range)}`);
    // Si mientras tanto se ha salido de esta pantalla, no se pinta nada.
    if (currentModule !== mod || boardsScreen.classList.contains('hidden')) return;
    const rows = (data.values || []).filter((r) => r.some((c) => String(c).trim() !== ''));
    if (rows.length === 0) { boardSummaryEl.innerHTML = ''; return; }
    const cols = Math.max(...rows.map((r) => r.length));
    const cell = (r, i) => escapeHtml(r[i] == null ? '' : String(r[i]));
    const head = rows[0];
    const body = rows.slice(1);
    // La fila TOTAL se recalcula aquí sumando todas las filas de categorías: la
    // fórmula de la hoja puede dejar alguna fuera (en Navidades 2026 el total
    // pagado no incluía OTROS).
    const euros = (n) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })} €`;
    let totalRow = body.length ? body[body.length - 1] : null;
    if (totalRow && /total/i.test(String(totalRow[0]))) {
      const categorias = body.slice(0, -1);
      totalRow = Array.from({ length: cols }, (_, i) => (i
        ? euros(categorias.reduce((sum, r) => sum + Math.round(parseNum(r[i]) * 100), 0) / 100)
        : totalRow[0]));
      body[body.length - 1] = totalRow;
    }
    const aprox = totalRow ? parseNum(totalRow[1]) : 0;
    const pagado = totalRow ? parseNum(totalRow[2]) : 0;
    const pct = aprox > 0 ? Math.round((pagado / aprox) * 100) : 0;
    boardSummaryEl.innerHTML = `
      <div class="viaje-resumen">
        <h3>${escapeHtml(s.title || 'Resumen')}</h3>
        <div class="viaje-resumen-scroll">
          <table>
            <thead><tr>${Array.from({ length: cols }, (_, i) => `<th${i ? ' class="num"' : ''}>${cell(head, i)}</th>`).join('')}</tr></thead>
            <tbody>${body.map((r, idx) => `<tr${idx === body.length - 1 ? ' class="total"' : ''}>${Array.from({ length: cols }, (_, i) => `<${i ? 'td class="num"' : 'th'}>${cell(r, i)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
        ${aprox > 0 ? `<div class="viaje-progreso" title="Pagado sobre el importe aproximado"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div><p class="viaje-progreso-txt">Pagado ${euros(pagado)} de ${euros(aprox)} previstos (${pct}%)</p>` : ''}
      </div>`;
  } catch (err) {
    console.error(err);
    boardSummaryEl.innerHTML = '<div class="status">No se pudo cargar el resumen.</div>';
  }
}

// Pantalla de un nodo "picker" dentro de un módulo con árbol (ej. Animales: Año → Gastos/Población → Resumen/Detalle).
function showPicker() {
  const node = navStack[navStack.length - 1];
  currentBoard = null;
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.remove('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = node.icon || currentModule.icon;
  topTitle.textContent = node.title;
  renderPickerItems(node.items);
}

// Pantalla de un módulo con "árbol dinámico" (ej. Almacén Precios): en vez de
// una lista fija de nodos ya definida en config.js, primero se lee toda la
// hoja para ver qué valores hay en `groupField` (ej. las tiendas) y se
// construye un tablero por cada uno con `buildBoard`, antes de mostrarlos
// como si fueran los items de un picker normal.
async function openDynamicPicker(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.remove('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;
  boardList.innerHTML = '<div class="status">Cargando…</div>';
  try {
    const dyn = mod.dynamicTree;
    const rows = await fetchBoardItems(mod.spreadsheetId, {
      sheetName: dyn.sheetName,
      fields: dyn.fields,
      titleField: dyn.groupField,
      dataStartRow: dyn.dataStartRow,
    });
    const values = [...new Set(rows.map((r) => r[dyn.groupField]).filter(Boolean))]
      .sort((a, b) => String(a).localeCompare(String(b), 'es'));
    if (values.length === 0) {
      boardList.innerHTML = '<div class="status">No hay datos todavía en la hoja.</div>';
      return;
    }
    const nodes = values.map((v) => dyn.buildBoard(v));
    navStack = [{ type: 'picker', title: mod.title, icon: mod.icon, items: nodes }];
    renderPickerItems(nodes);
  } catch (err) {
    console.error(err);
    boardList.innerHTML = '';
    showToast(err.message, true);
  }
}

function showBoard(mod, board) {
  currentModule = mod;
  currentBoard = board;
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.remove('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = board.title;
  activeFilterIdx = 0;
  searchTerm = '';
  searchInput.value = '';
  facetState = {};
  facetFiltersEl.innerHTML = '';
  addBtn.classList.toggle('hidden', board.kind === 'resumen' || board.noAdd === true || board.readOnly === true);
  renderFilterChips();
  loadItems();
}

backBtn.addEventListener('click', () => {
  if (!electricidadScreen.classList.contains('hidden')) {
    backToModuleList();
    return;
  }
  // El esquema y el aviso "próximamente" vuelven al submenú de Fontanería
  // (no directamente a la lista de módulos de la categoría); el submenú en
  // sí sí vuelve a esa lista.
  if (!fontaneriaScreen.classList.contains('hidden') || !fontDepositoCasaScreen.classList.contains('hidden') || !fontInteriorCasaScreen.classList.contains('hidden') || !fontProximamenteScreen.classList.contains('hidden')) {
    openFontaneriaMenu(fontMod);
    return;
  }
  if (!fontaneriaMenuScreen.classList.contains('hidden')) {
    backToModuleList();
    return;
  }
  // Mismo patrón de navegación en tres niveles que Fontanería: la ficha de
  // una receta vuelve a la lista de su apartado, la lista vuelve al submenú
  // de Recetas, y el submenú en sí vuelve a la lista de módulos de la
  // categoría.
  if (!recetaFichaScreen.classList.contains('hidden')) {
    openRecetasSeccion(recetasMod, recetasSeccionActual);
    return;
  }
  if (!recetasSeccionScreen.classList.contains('hidden')) {
    openRecetasMenu(recetasMod);
    return;
  }
  if (!recetasMenuScreen.classList.contains('hidden')) {
    backToModuleList();
    return;
  }
  // Mismo patrón en el módulo Guías: la imagen vuelve al submenú de su guía
  // si tenía varios apartados (ej. Multímetro: Uso/Símbolos), o directamente
  // al listado principal si se abrió desde ahí; el submenú vuelve al
  // listado, y el listado vuelve a la lista de módulos de la categoría.
  if (!guiaImagenScreen.classList.contains('hidden')) {
    if (guiaActual && guiaActual.imagenes) openGuiaSub(guiasMod, guiaActual);
    else openGuiasMenu(guiasMod);
    return;
  }
  if (!guiaSubScreen.classList.contains('hidden')) {
    openGuiasMenu(guiasMod);
    return;
  }
  if (!guiasScreen.classList.contains('hidden')) {
    backToModuleList();
    return;
  }
  // La lista de módulos de una categoría vuelve a Módulos (las categorías).
  // currentModule ya es null aquí (openCategory lo pone a null), así que
  // este check tiene que ir antes del `if (!currentModule) return;` de
  // abajo o un backBtn en esta pantalla no haría nada.
  if (!categoryScreen.classList.contains('hidden')) {
    showModules();
    return;
  }
  if (!currentModule) return;
  if (currentBoard) {
    currentBoard = null;
    if (navStack.length > 0) showPicker();
    else if (currentModule.boards && currentModule.boards.length > 1) showBoards(currentModule);
    else backToModuleList();
  } else if (navStack.length > 1) {
    navStack.pop();
    showPicker();
  } else {
    backToModuleList();
  }
});

// ---------- Categorías de módulos (Módulos → categoría → módulo) ----------
// La pantalla "Módulos" (moduleList, arriba) ya no lista los módulos
// directamente: lista las CATEGORÍAS de MODULE_CATEGORIES (config.js).
// Tocar una categoría abre #categoryScreen (openCategory) con los módulos
// de esa categoría concretos (renderCategoryModules) — ahí es donde vive el
// dispatch por tipo de módulo (custom:'electricidad'/'fontaneria'/'recetas',
// dynamicTree, tree, boards) que antes estaba en esta misma función cuando
// renderModules() todavía listaba módulos sueltos.
function renderModules() {
  moduleList.innerHTML = '';
  for (const cat of MODULE_CATEGORIES) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${cat.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(cat.title)}</p>
        <div class="card-meta">${escapeHtml(cat.subtitle || '')}</div>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => openCategory(cat));
    moduleList.appendChild(card);
  }
}

function openCategory(cat) {
  currentCategory = cat;
  currentModule = null;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.remove('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = cat.icon;
  topTitle.textContent = cat.title;
  renderCategoryModules(cat);
}

// Vuelve a la pantalla de la que salió cualquier módulo: la lista de
// módulos de la categoría actual si venimos de una (caso normal, ya que
// todo módulo hoy vive dentro de una categoría), o Módulos (las categorías)
// como red de seguridad si por lo que sea no hay categoría activa.
function backToModuleList() {
  if (currentCategory) openCategory(currentCategory);
  else showModules();
}

function renderCategoryModules(cat) {
  categoryModuleList.innerHTML = '';
  const mods = cat.moduleIds.map((id) => MODULES.find((m) => m.id === id)).filter(Boolean);
  for (const mod of mods) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${mod.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(mod.title)}</p>
        <div class="card-meta">${escapeHtml(mod.subtitle || '')}</div>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => {
      if (mod.custom === 'electricidad') {
        openElectricidad(mod);
      } else if (mod.custom === 'fontaneria') {
        openFontaneriaMenu(mod);
      } else if (mod.custom === 'recetas') {
        openRecetasMenu(mod);
      } else if (mod.custom === 'guias') {
        openGuiasMenu(mod);
      } else if (mod.dynamicTree) {
        openDynamicPicker(mod);
      } else if (mod.tree) {
        currentModule = mod;
        navStack = [{ type: 'picker', title: mod.title, icon: mod.icon, items: mod.tree }];
        showPicker();
      } else if (mod.boards.length > 1) {
        showBoards(mod);
      } else {
        navStack = [];
        showBoard(mod, mod.boards[0]);
      }
    });
    categoryModuleList.appendChild(card);
  }
}

// Lista de tarjetas de un nivel de navegación: puede contener nodos "picker"
// (llevan a otro nivel) o tableros hoja (abren el listado).
function renderPickerItems(items) {
  boardList.innerHTML = '';
  boardSummaryEl.innerHTML = ''; // el resumen solo lo pinta showBoards (renderBoardSummary)
  const mod = currentModule;
  items.forEach((node, idx) => {
    const card = document.createElement('div');
    card.className = 'card module-card';
    const statsId = `stats-${idx}-${(node.id || node.title || '').replace(/[^a-z0-9]+/gi, '-')}`;
    card.innerHTML = `
      <div class="module-icon">${node.icon || mod.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(node.title)}</p>
        ${node.filterCounts || node.statBadge ? `<div class="board-stats" id="${statsId}">Cargando…</div>` : ''}
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => {
      if (node.type === 'picker') {
        navStack.push(node);
        showPicker();
      } else {
        showBoard(mod, node);
      }
    });
    boardList.appendChild(card);

    if (node.filterCounts && node.filters) {
      loadBoardStats(mod, node, card.querySelector(`#${statsId}`));
    } else if (node.statBadge) {
      loadNodeStat(mod, node, card.querySelector(`#${statsId}`));
    }
  });
}

// Estadística agregada (ej. "UGM total") mostrada en la tarjeta de un nodo
// "picker" (ej. Población), calculada a partir de otro tablero del árbol.
async function loadNodeStat(mod, node, statsEl) {
  try {
    const { board, key, compute, op, label, decimals, format } = node.statBadge;
    const rows = await fetchBoardItems(mod.spreadsheetId, board);
    let value = op === 'max' ? -Infinity : 0;
    for (const it of rows) {
      const n = compute ? compute(it) : parseNum(it[key]);
      value = op === 'max' ? Math.max(value, n) : value + n;
    }
    if (rows.length === 0 && op === 'max') value = 0;
    if (!statsEl) return;
    const display = format === 'euro' ? formatEuro(value) : formatAggValue(value, { decimals });
    statsEl.innerHTML = `<span class="board-stat"><b>${escapeHtml(display)}</b> ${escapeHtml(label)}</span>`;
  } catch (err) {
    console.error(err);
    if (statsEl) statsEl.textContent = 'Error al cargar';
  }
}

async function loadBoardStats(mod, board, statsEl) {
  try {
    const boardItems = await fetchBoardItems(mod.spreadsheetId, board);
    if (!statsEl) return;
    statsEl.innerHTML = board.filters
      .map((f) => {
        const count = boardItems.filter((it) => matchesFilter(it, f)).length;
        return `<span class="board-stat"><b>${count}</b> ${escapeHtml(f.label)}</span>`;
      })
      .join('');
  } catch (err) {
    console.error(err);
    if (statsEl) statsEl.textContent = 'Error al cargar';
  }
}

// La notación A1 de Sheets exige comillas simples si el nombre de la pestaña
// tiene espacios u otros caracteres especiales (ej. "Hoja 1", "2026 - GASTOS").
function quoteSheet(name) {
  return `'${String(name).replace(/'/g, "''")}'`;
}

// Normaliza texto para comparaciones tolerantes: sin espacios extra, sin
// distinguir mayúsculas/minúsculas ni acentos (ej. "Arbol"/"arbol "/"Árbol"
// deben considerarse el mismo valor). Usado por `fixedFilter` para que un
// typo de mayúscula/acento en la hoja no haga desaparecer filas enteras en
// silencio (ver también `lookupValue`, que ya era tolerante en mayúsculas).
function normalizeMatch(v) {
  return String(v || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Ruta de lectura de valores. Los tableros con `rawValues: true` (ej. Viajes)
// piden los valores SIN formato (fechas como número de serie, horas como
// fracción de día, importes como número) y parseRow los convierte: así no
// dependen de cómo muestre la hoja la fecha ("21 dic", "18/12/2026"…) ni del
// símbolo de moneda.
function valuesPath(board, range) {
  return `/values/${encodeURIComponent(range)}` + (board.rawValues ? '?valueRenderOption=UNFORMATTED_VALUE' : '');
}

async function fetchBoardItems(spreadsheetId, board) {
  const start = dataStartRow(board);
  const range = `${quoteSheet(board.sheetName)}!A${start}:${dataRangeEnd(board)}`;
  const data = await sheetsFetch(spreadsheetId, valuesPath(board, range));
  const rows = data.values || [];
  let boardItems = rows
    .map((r, i) => parseRow(board, r, i + start))
    .filter((it) => (it[board.titleField] || '').trim() !== '');
  if (board.fixedFilter) {
    boardItems = boardItems.filter((it) => normalizeMatch(it[board.fixedFilter.field]) === normalizeMatch(board.fixedFilter.value));
  }
  return boardItems;
}

// ---------- Utilidades de columnas ----------
function colToIndex(letter) { return letter.toUpperCase().charCodeAt(0) - 65; }
function indexToCol(i) { return String.fromCharCode(65 + i); }
function lastColIndex(board) { return Math.max(...board.fields.map((f) => colToIndex(f.col))); }
function lastColLetter(board) { return indexToCol(lastColIndex(board)); }

// La mayoría de hojas tienen la cabecera en la fila 1 y los datos desde la 2,
// pero alguna (ej. "Registro Incubaciones", "BBDD") tiene la cabecera más abajo.
function dataStartRow(board) { return board.dataStartRow || 2; }
function dataRangeEnd(board) {
  const col = lastColLetter(board);
  return board.dataEndRow ? `${col}${board.dataEndRow}` : col;
}

// ---------- Llamadas a la API de Sheets ----------
async function sheetsFetch(spreadsheetId, path, options = {}) {
  const res = await fetch(`${SHEETS_BASE}/${spreadsheetId}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Error API Sheets (${res.status}): ${body}`);
  }
  return res.json();
}

async function getSheetId(spreadsheetId, sheetName) {
  const cacheKey = `${spreadsheetId}:${sheetName}`;
  if (sheetIdCache[cacheKey] != null) return sheetIdCache[cacheKey];
  const meta = await sheetsFetch(spreadsheetId, '');
  const sheet = meta.sheets.find((s) => s.properties.title === sheetName);
  sheetIdCache[cacheKey] = sheet.properties.sheetId;
  return sheet.properties.sheetId;
}

// Número de serie de Google Sheets (días desde 30/12/1899) → dd/mm/aaaa.
function sheetSerialToDate(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
// Fracción de día (0,5833…) → HH:MM.
function sheetFractionToTime(n) {
  const m = Math.round((n % 1) * 1440);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function parseRow(board, rowArr, rowNumber) {
  const obj = { row: rowNumber };
  for (const f of board.fields) {
    const raw = rowArr[colToIndex(f.col)];
    if (board.rawValues) {
      if (raw == null) obj[f.key] = '';
      else if (typeof raw === 'number') {
        obj[f.key] = f.type === 'date' ? sheetSerialToDate(raw)
          : f.type === 'time' ? sheetFractionToTime(raw)
          : String(Math.round(raw * 1e6) / 1e6);
      } else {
        const s = String(raw);
        const t = f.type === 'time' ? /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(s.trim()) : null;
        obj[f.key] = t ? `${t[1].padStart(2, '0')}:${t[2]}` : s;
      }
    } else {
      obj[f.key] = raw || '';
    }
  }
  // Campos derivados (no son una columna: se calculan a partir de otros, ej. un
  // título "Ciudad · Turno" para filas que no tienen un campo de título propio).
  for (const d of board.derived || []) obj[d.key] = d.fn(obj);
  return obj;
}

async function loadItems() {
  setStatus('Cargando…');
  listEl.innerHTML = '';
  try {
    const start = dataStartRow(currentBoard);
    const range = `${quoteSheet(currentBoard.sheetName)}!A${start}:${dataRangeEnd(currentBoard)}`;
    const data = await sheetsFetch(currentModule.spreadsheetId, valuesPath(currentBoard, range));
    const rows = data.values || [];
    items = rows
      .map((r, i) => parseRow(currentBoard, r, i + start))
      .filter((it) => (it[currentBoard.titleField] || '').trim() !== '');
    if (currentBoard.fixedFilter) {
      items = items.filter((it) => normalizeMatch(it[currentBoard.fixedFilter.field]) === normalizeMatch(currentBoard.fixedFilter.value));
    }
    photoMap = currentBoard.photoLookup ? await fetchPhotoLookup(currentBoard) : null;
    renderFacetFilters();
    renderContainsFilters();
    updateFilterChipCounts();
    setStatus('');
    render();
  } catch (err) {
    console.error(err);
    setStatus('Error al cargar la hoja. Comprueba tu conexión o vuelve a iniciar sesión.');
    showToast(err.message, true);
  }
}

// `row` (número de fila de la hoja) solo hace falta para los campos calculados
// con `formula` (ej. Viajes: Diferencia = Precio − Pagado): se escriben como una
// fórmula de la hoja en esa fila, en vez de un valor fijo, para que la hoja
// siga calculándola sola. Sin `row` (alta nueva) se dejan vacíos y appendItem
// los rellena justo después, cuando ya se sabe en qué fila ha quedado.
function buildRowArray(board, values, row) {
  const arr = new Array(lastColIndex(board) + 1).fill('');
  for (const f of board.fields) {
    let v;
    if (f.type === 'computed') v = f.formula ? (row ? f.formula(row) : '') : f.compute(values);
    else v = values[f.key];
    if (f.type === 'date') v = fromDateInputValue(v);
    // Con `rawValues` los importes se envían como número real: un "12.5" como
    // texto, en una hoja con configuración regional española, no sería un número.
    if (board.rawValues && f.type === 'number' && v !== '' && v != null) v = parseNum(v);
    arr[colToIndex(f.col)] = v == null ? '' : v;
  }
  return arr;
}

// `appendMode: 'OVERWRITE'` en un tablero escribe en la primera fila vacía en
// vez de insertar una fila nueva: en las hojas de Viajes la fila 2 es un TOTAL
// con SUM(D3:D1000), y una fila insertada justo debajo de la 2 quedaría FUERA
// de esa suma.
async function appendItem(values) {
  const range = `${quoteSheet(currentBoard.sheetName)}!A:${lastColLetter(currentBoard)}`;
  const mode = currentBoard.appendMode || 'INSERT_ROWS';
  const res = await sheetsFetch(
    currentModule.spreadsheetId,
    `/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=${mode}`,
    { method: 'POST', body: JSON.stringify({ values: [buildRowArray(currentBoard, values)] }) }
  );
  if (currentBoard.fields.some((f) => f.formula)) {
    const m = /![A-Z]+(\d+)(?::[A-Z]+\d+)?$/.exec((res && res.updates && res.updates.updatedRange) || '');
    if (m) await updateItem(Number(m[1]), values);
  }
}

async function updateItem(row, values) {
  const range = `${quoteSheet(currentBoard.sheetName)}!A${row}:${lastColLetter(currentBoard)}${row}`;
  await sheetsFetch(
    currentModule.spreadsheetId,
    `/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    { method: 'PUT', body: JSON.stringify({ values: [buildRowArray(currentBoard, values, row)] }) }
  );
}

async function deleteItemRow(row) {
  const sheetId = await getSheetId(currentModule.spreadsheetId, currentBoard.sheetName);
  await sheetsFetch(currentModule.spreadsheetId, ':batchUpdate', {
    method: 'POST',
    body: JSON.stringify({
      requests: [{
        deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } },
      }],
    }),
  });
}

// ---------- Render del listado ----------
function matchesFilter(it, filter) {
  if (filter.match) return filter.match(it);
  if (!filter.field) return true;
  const val = it[filter.field] || '';
  const isMatch = val === filter.value;
  return filter.negate ? !isMatch : isMatch;
}

function ubicacionOrder(u) {
  return u === 'Nevera' ? 0 : u === 'Arcon' ? 1 : 2;
}

function buildResumenGroups(rows) {
  const map = new Map();
  for (const it of rows) {
    const qty = parseNum(it.congelada);
    if (qty <= 0) continue;
    if (!map.has(it.descripcion)) map.set(it.descripcion, { descripcion: it.descripcion, total: 0, rows: [] });
    const g = map.get(it.descripcion);
    g.total += qty;
    g.rows.push({ ubicacion: it.ubicacion, tamano: it.tamano, congelada: qty });
  }
  const groups = [...map.values()].sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es'));
  for (const g of groups) {
    g.rows.sort((a, b) => ubicacionOrder(a.ubicacion) - ubicacionOrder(b.ubicacion));
  }
  return groups;
}

function renderResumen(allGroups) {
  const term = searchTerm.trim().toLowerCase();
  const groups = term
    ? allGroups.filter((g) => g.descripcion.toLowerCase().includes(term))
    : allGroups;

  listEl.innerHTML = '';
  if (groups.length === 0) {
    setStatus('No hay productos congelados.');
    return;
  }
  setStatus('');

  for (const g of groups) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="card-main">
        <p class="card-title">${escapeHtml(g.descripcion)}</p>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => openFicha(g));
    listEl.appendChild(card);
  }
}

// Compara fechas dd/mm/aaaa cronológicamente (convirtiendo a aaaa-mm-dd).
function compareDateStrings(a, b) {
  return toDateInputValue(a).localeCompare(toDateInputValue(b));
}

// Agrupado en dos niveles con agregados (suma/máximo) por subgrupo.
// Ej. Gastos: agrupado por Animal, subgrupo por Tipo, suma de Importe y última Fecha.
function applyAgg(agg, aggregates, it) {
  for (const a of aggregates) {
    if (a.op === 'sum') {
      agg[a.key] = parseNum(agg[a.key]) + parseNum(it[a.key]);
    } else if (a.op === 'max') {
      if (a.type === 'date') {
        if (!agg[a.key] || compareDateStrings(it[a.key], agg[a.key]) > 0) agg[a.key] = it[a.key];
      } else if (agg[a.key] === '' || parseNum(it[a.key]) > parseNum(agg[a.key])) {
        agg[a.key] = it[a.key];
      }
    }
  }
}

// Si el tablero no define subGroupField, solo se calculan los totales por
// grupo (ej. Huerta: agrupado por Planta, sin desglose interno).
function buildAggResumenGroups(board, rows) {
  const map = new Map();
  const totalsMap = new Map(); // group -> agregados sobre todas las filas del grupo (no solo por subgrupo)
  for (const it of rows) {
    const g = it[board.groupField];
    if (!g) continue;
    if (!totalsMap.has(g)) {
      const t = {};
      for (const a of board.aggregates) t[a.key] = a.op === 'max' ? '' : 0;
      totalsMap.set(g, t);
    }
    applyAgg(totalsMap.get(g), board.aggregates, it);

    if (board.subGroupField) {
      if (!map.has(g)) map.set(g, new Map());
      const subMap = map.get(g);
      const sKey = it[board.subGroupField] || '—';
      if (!subMap.has(sKey)) {
        const agg = {};
        for (const a of board.aggregates) agg[a.key] = a.op === 'max' ? '' : 0;
        subMap.set(sKey, agg);
      }
      applyAgg(subMap.get(sKey), board.aggregates, it);
    }
  }
  const groups = [...totalsMap.entries()].map(([group, totals]) => ({
    group,
    totals,
    subgroups: board.subGroupField
      ? [...map.get(group).entries()]
          .map(([label, values]) => ({ label, values }))
          .sort((a, b) => a.label.localeCompare(b.label, 'es'))
      : [],
  }));
  groups.sort((a, b) => a.group.localeCompare(b.group, 'es'));
  return groups;
}

function formatAggValue(value, agg) {
  if (agg.type === 'date') return value || '—';
  const n = parseNum(value);
  if (agg.format === 'euro') return formatEuro(n);
  const dec = agg.decimals != null ? agg.decimals : 2;
  const factor = Math.pow(10, dec);
  return String(Math.round(n * factor) / factor);
}

function renderResumenAgg(allGroups) {
  const term = searchTerm.trim().toLowerCase();
  const groups = term
    ? allGroups.filter((g) => g.group.toLowerCase().includes(term))
    : allGroups;

  listEl.innerHTML = '';
  if (groups.length === 0) {
    setStatus('No hay datos.');
    return;
  }
  setStatus('');

  for (const g of groups) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    let badgeHtml = '';
    if (currentBoard.groupBadge) {
      const aggDef = currentBoard.aggregates.find((a) => a.key === currentBoard.groupBadge.key);
      const display = formatAggValue(g.totals[currentBoard.groupBadge.key], aggDef);
      badgeHtml = `
        <div class="card-qty">
          <div class="num">${escapeHtml(display)}</div>
          <div class="lbl">${escapeHtml(currentBoard.groupBadge.label)}</div>
        </div>`;
    }
    const tagValues = currentBoard.groupTags ? currentBoard.groupTags(g) : [];
    const photoExtraTag = photoLookupExtraText(currentBoard, g.group);
    if (photoExtraTag) tagValues.push(photoExtraTag);
    const tags = tagValues.map((v) => `<span class="tag">${escapeHtml(v)}</span>`).join('');
    const photoHtml = cardPhotoHtml(currentBoard, g.group);
    const hasDrilldown = !!currentBoard.subGroupField;
    card.innerHTML = `
      <div class="card-top">
        ${photoHtml}
        <div class="card-main">
          <p class="card-title">${escapeHtml(g.group)}</p>
          ${tags ? `<div class="card-meta">${tags}</div>` : ''}
        </div>
        ${badgeHtml}
        ${hasDrilldown ? '<div class="chevron">›</div>' : ''}
      </div>
    `;
    if (hasDrilldown) {
      card.addEventListener('click', () => openFichaAgg(g));
    } else {
      card.style.cursor = 'default';
    }
    listEl.appendChild(card);
  }
}

// Si el tablero tiene `photoLookup` y hay foto para ese nombre (buscada en
// photoMap, tolerando mayúsculas/espacios), la miniatura para la tarjeta del
// listado. Si no hay foto, no añade nada (la tarjeta se ve igual que antes de
// tener este campo). `name` es el valor a buscar: el campo del item
// (`it[board.photoLookup.matchField]`) en las tarjetas normales, o el propio
// nombre del grupo (`g.group`) en un Resumen agrupado por ese mismo campo.
function cardPhotoHtml(board, name) {
  if (!board.photoLookup || !photoMap || !name) return '';
  const match = lookupValue(photoMap, name);
  const url = match && match.imagen ? driveImageUrl(match.imagen) : '';
  return url ? `<img class="card-photo" src="${escapeHtml(url)}" alt="" loading="lazy" onerror="this.remove()">` : '';
}

// Si el `photoLookup` del tablero tiene `extraField` (ej. la época de siembra/
// poda, en la misma fila de la hoja de fotos que el enlace a la imagen) y hay
// texto para ese nombre, lo devuelve como "Etiqueta: texto" para mostrarlo
// como una etiqueta más junto a las demás (especie, fecha…). Mismo `name` que
// cardPhotoHtml.
function photoLookupExtraText(board, name) {
  const extra = board.photoLookup && board.photoLookup.extraField;
  if (!extra || !photoMap || !name) return '';
  const match = lookupValue(photoMap, name);
  const val = match && match[extra.key];
  return val ? `${extra.label}: ${val}` : '';
}

// El nombre a buscar en photoMap para una fila normal de un tablero con
// `photoLookup`: el valor de su `matchField` (ej. it.animales, it.arbol…).
function photoLookupName(board, it) {
  return board.photoLookup ? it[board.photoLookup.matchField] : null;
}

function render() {
  if (currentBoard.kind === 'resumen') {
    let baseItems = items;
    if (currentBoard.facetFilters) {
      baseItems = baseItems.filter((it) =>
        currentBoard.facetFilters.every((f) => !facetState[f.key] || String(f.value(it)) === facetState[f.key])
      );
    }
    if (currentBoard.containsFilters) {
      baseItems = baseItems.filter((it) =>
        currentBoard.containsFilters.every((f) =>
          !containsFilterState[f.key] || String(f.value(it) || '').toLowerCase().includes(containsFilterState[f.key].toLowerCase())
        )
      );
    }
    if (currentBoard.groupField) renderResumenAgg(buildAggResumenGroups(currentBoard, baseItems));
    else renderResumen(buildResumenGroups(baseItems));
    return;
  }

  const board = currentBoard;
  const term = searchTerm.trim().toLowerCase();
  const filter = (board.filters || [{ label: 'Todos' }])[activeFilterIdx];

  let filtered = items.filter((it) => matchesFilter(it, filter));
  if (term) {
    const fields = board.searchFields || [board.titleField];
    filtered = filtered.filter((it) => fields.some((f) => (it[f] || '').toLowerCase().includes(term)));
  }
  if (board.facetFilters) {
    filtered = filtered.filter((it) =>
      board.facetFilters.every((f) => !facetState[f.key] || String(f.value(it)) === facetState[f.key])
    );
  }
  if (board.containsFilters) {
    filtered = filtered.filter((it) =>
      board.containsFilters.every((f) =>
        !containsFilterState[f.key] || String(f.value(it) || '').toLowerCase().includes(containsFilterState[f.key].toLowerCase())
      )
    );
  }
  if (board.sort) {
    const { field, type, dir } = board.sort;
    filtered = filtered.slice().sort((a, b) => {
      let cmp;
      if (type === 'number') cmp = parseNum(a[field]) - parseNum(b[field]);
      else if (type === 'date') cmp = toDateInputValue(a[field]).localeCompare(toDateInputValue(b[field]));
      else cmp = (a[field] || '').localeCompare(b[field] || '', 'es');
      return dir === 'desc' ? -cmp : cmp;
    });
  }

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    setStatus('No hay elementos que coincidan.');
    return;
  }
  setStatus('');

  for (const it of filtered) {
    const card = document.createElement('div');
    const isDone = board.doneField && it[board.doneField] === 'Si';
    const extraClass = board.cardClass ? board.cardClass(it) : '';
    card.className = 'card' + (isDone ? ' done' : '') + (extraClass ? ' ' + extraClass : '');

    const tagValues = (board.subtitleFields || []).map((k) => it[k]).filter((v) => v);
    if (board.extraTags) tagValues.push(...board.extraTags(it));
    const photoExtraTag = photoLookupExtraText(board, photoLookupName(board, it));
    if (photoExtraTag) tagValues.push(photoExtraTag);
    // `progressBar`: en tableros de tipo "tarea", muestra el % de realización
    // como tag y rellena una parte del fondo de la tarjeta en verde clarito,
    // solo cuando `showWhen` se cumple (ej. la tarea está iniciada).
    if (board.progressBar && (!board.progressBar.showWhen || board.progressBar.showWhen(it))) {
      const pct = Math.max(0, Math.min(100, Math.round(parseNum(it[board.progressBar.key]))));
      tagValues.push(`${pct}% realizado`);
      if (pct > 0) {
        card.style.backgroundImage = `linear-gradient(to right, var(--progress-fill) ${pct}%, transparent ${pct}%)`;
      }
    }
    const tags = tagValues.map((v) => `<span class="tag">${escapeHtml(v)}</span>`).join('');

    let badgeHtml = '';
    if (board.badge) {
      const val = it[board.badge.key];
      if (val !== '' && val != null) {
        const display = board.badge.format === 'euro' ? formatEuro(val) : val;
        badgeHtml = `
          <div class="card-qty">
            <div class="num ${parseNum(val) <= 0 ? 'zero' : ''}">${escapeHtml(String(display))}</div>
            <div class="lbl">${escapeHtml(board.badge.label)}</div>
          </div>`;
      }
    }

    const visibleActions = (board.quickActions || []).filter((a) => !a.hideWhen || !a.hideWhen(it));
    const actionsHtml = visibleActions.length
      ? `<div class="card-actions">${visibleActions.map((a, i) => `<button type="button" class="quick-btn${a.variant ? ' quick-btn-' + a.variant : ''}" data-idx="${i}">${escapeHtml(a.label)}</button>`).join('')}</div>`
      : '';

    const photoHtml = cardPhotoHtml(board, photoLookupName(board, it));

    card.innerHTML = `
      <div class="card-top">
        ${photoHtml}
        <div class="card-main">
          <p class="card-title">${escapeHtml(it[board.titleField])}</p>
          <div class="card-meta">${tags}</div>
        </div>
        ${badgeHtml}
      </div>
      ${actionsHtml}
    `;
    card.addEventListener('click', () => (board.readOnly ? openInfoFicha(it) : openEditModal(it)));
    card.querySelectorAll('.quick-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        quickUpdate(it, visibleActions[Number(btn.dataset.idx)]);
      });
    });
    listEl.appendChild(card);
  }
}

function formValuesFromItem(board, it) {
  const values = {};
  for (const f of board.fields) {
    if (f.type === 'computed') continue;
    values[f.key] = f.type === 'date' ? toDateInputValue(it[f.key]) : it[f.key];
  }
  return values;
}

async function quickUpdate(it, action) {
  // "Cambiar ubicación" no guarda al instante: pide destino y unidades.
  if (action.move) { openMoveDialog(it, action.move); return; }
  const values = formValuesFromItem(currentBoard, it);
  if (action.apply) {
    action.apply(values, it);
  } else {
    const field = currentBoard.fields.find((f) => f.key === action.field);
    values[action.field] = action.value === 'today' && field && field.type === 'date' ? todayISO() : action.value;
  }
  try {
    await updateItem(it.row, values);
    showToast('Guardado', false);
    await loadItems();
  } catch (err) {
    console.error(err);
    showToast(err.message, true);
  }
}

// ---------- Cambiar ubicación (Congelador / Despensa) ----------
// Botón rápido definido en config.js (moverUbicacionAction). Un producto es una
// fila por ubicación (descripción + categoría + tamaño + ubicación) con su
// cantidad (metida − sacada), así que mover unidades es restarlas en la fila de
// origen y sumarlas en la de destino:
//  - se mueven TODAS y no existe en destino: se cambia la ubicación de la fila
//    (una sola escritura, conserva sus fechas y quién la añadió);
//  - en cualquier otro caso: en destino se suman a "metida" de la fila que ya
//    exista (o se crea una nueva solo con lo movido) y en origen se restan de
//    "metida". "Sacada" no se toca — sigue significando solo lo consumido.
// El destino se escribe antes que el origen: si falla a medias sobra stock en vez
// de perderse.
const moveOverlay = el('moveOverlay');
const moveForm = el('moveForm');
const moveInfo = el('moveInfo');
const moveDest = el('moveDest');
const moveQty = el('moveQty');
const moveHint = el('moveHint');
let moving = null; // { it, cfg } mientras el diálogo está abierto

function openMoveDialog(it, cfg) {
  const total = parseNum(it[cfg.countKey]);
  const actual = it[cfg.field];
  const etiqueta = (v) => (cfg.options.find((o) => normalizeMatch(o.value) === normalizeMatch(v)) || { label: v || 'sin ubicación' }).label;
  const destinos = cfg.options.filter((o) => normalizeMatch(o.value) !== normalizeMatch(actual));
  moving = { it, cfg, total };
  const detalle = [it.tamano, etiqueta(actual)].filter(Boolean).join(' · ');
  moveInfo.innerHTML = `<strong>${escapeHtml(it[currentBoard.titleField])}</strong><br>${escapeHtml(detalle)} · ${total} ${total === 1 ? 'unidad' : 'unidades'}`;
  moveDest.innerHTML = destinos.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
  moveQty.max = String(total);
  moveQty.value = String(total);
  moveOverlay.classList.remove('hidden');
  actualizarAvisoMover();
}

function closeMoveDialog() {
  moveOverlay.classList.add('hidden');
  moving = null;
}

// Cantidad válida (1…total) y aviso de lo que va a pasar.
function actualizarAvisoMover() {
  if (!moving) return;
  const q = parseNum(moveQty.value);
  const ok = q > 0 && q <= moving.total;
  moveHint.textContent = ok
    ? (q >= moving.total ? 'Se mueven todas las unidades.' : `Se mueven ${q} de ${moving.total}; el resto se queda donde está.`)
    : `Indica una cantidad entre 1 y ${moving.total}.`;
  moveForm.querySelector('button[type="submit"]').disabled = !ok;
}

async function moveItem(it, cfg, dest, qty) {
  const total = parseNum(it[cfg.countKey]);
  const hoy = todayISO();
  const mismo = (a, b) => normalizeMatch(a) === normalizeMatch(b);
  const enDestino = items.find((x) => x.row !== it.row
    && cfg.match.every((k) => mismo(x[k], it[k]))
    && mismo(x[cfg.field], dest));
  const origen = formValuesFromItem(currentBoard, it);

  if (qty >= total && !enDestino) {
    origen[cfg.field] = dest;
    origen[cfg.dateInKey] = hoy;
    await updateItem(it.row, origen);
    return;
  }
  if (enDestino) {
    const v = formValuesFromItem(currentBoard, enDestino);
    v[cfg.inKey] = String(parseNum(v[cfg.inKey]) + qty);
    v[cfg.dateInKey] = hoy;
    await updateItem(enDestino.row, v);
  } else {
    const v = formValuesFromItem(currentBoard, it);
    v[cfg.field] = dest;
    v[cfg.inKey] = String(qty);
    v[cfg.outKey] = '0';
    v[cfg.dateInKey] = hoy;
    v[cfg.dateOutKey] = '';
    v.anadidaPor = currentUserName;
    v.fechaAnadida = fromDateInputValue(hoy);
    await appendItem(v);
  }
  origen[cfg.inKey] = String(parseNum(origen[cfg.inKey]) - qty);
  await updateItem(it.row, origen);
}

moveQty.addEventListener('input', actualizarAvisoMover);
el('moveClose').addEventListener('click', closeMoveDialog);
el('moveCancel').addEventListener('click', closeMoveDialog);
moveOverlay.addEventListener('click', (e) => { if (e.target === moveOverlay) closeMoveDialog(); });
moveForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!moving) return;
  const { it, cfg, total } = moving;
  const dest = moveDest.value;
  const qty = parseNum(moveQty.value);
  if (!dest || !(qty > 0 && qty <= total)) return;
  const destLabel = moveDest.selectedOptions[0].textContent;
  const submitBtn = moveForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    await moveItem(it, cfg, dest, qty);
    closeMoveDialog();
    showToast(`Movido a ${destLabel}: ${qty} ${qty === 1 ? 'unidad' : 'unidades'}`, false);
    await loadItems();
  } catch (err) {
    console.error(err);
    showToast(err.message, true);
    submitBtn.disabled = false;
  }
});

function setStatus(msg) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('hidden', !msg);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// ---------- Filtros / búsqueda ----------
searchInput.addEventListener('input', (e) => {
  searchTerm = e.target.value;
  render();
});

function renderFilterChips() {
  filterChips.innerHTML = '';
  if (!currentBoard.filters || currentBoard.filters.length === 0) return;
  const filters = currentBoard.filters;
  filters.forEach((f, idx) => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (idx === 0 ? ' active' : '');
    btn.textContent = f.label;
    btn.dataset.label = f.label;
    btn.addEventListener('click', () => {
      activeFilterIdx = idx;
      [...filterChips.children].forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      render();
    });
    filterChips.appendChild(btn);
  });
}

// Desplegables de filtro por faceta (ej. Mes/Tipo/Animal en Gastos), con las
// opciones calculadas a partir de los valores presentes en los datos cargados.
function renderFacetFilters() {
  facetFiltersEl.innerHTML = '';
  facetState = {};
  if (!currentBoard.facetFilters) return;
  for (const facet of currentBoard.facetFilters) {
    const values = [...new Set(items.map((it) => facet.value(it)).filter((v) => v !== '' && v != null))];
    values.sort((a, b) => String(a).localeCompare(String(b), 'es', { numeric: true }));
    const sel = document.createElement('select');
    const optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = facet.label;
    sel.appendChild(optAll);
    for (const v of values) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = facet.optionLabel ? facet.optionLabel(v) : v;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      facetState[facet.key] = sel.value;
      render();
    });
    facetFiltersEl.appendChild(sel);
  }
}

// Como renderFacetFilters(), pero con una lista de opciones FIJA (no sacada de
// los datos) y coincidencia "contiene el texto" en vez de igualdad exacta —
// ej. el combo Época siembra (Primavera/Verano/Otoño/Invierno) de Huerta →
// Resumen, que filtra por si el texto de Siembra de esa hoja de fotos contiene
// la palabra elegida. Se añade al mismo contenedor que los facetFilters, justo
// después (renderFacetFilters ya limpió el contenedor al principio de la carga).
function renderContainsFilters() {
  containsFilterState = {};
  if (!currentBoard.containsFilters) return;
  for (const cf of currentBoard.containsFilters) {
    const sel = document.createElement('select');
    const optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = cf.label;
    sel.appendChild(optAll);
    for (const opt of cf.options) {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt.charAt(0) + opt.slice(1).toLowerCase();
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      containsFilterState[cf.key] = sel.value;
      render();
    });
    facetFiltersEl.appendChild(sel);
  }
}

function updateFilterChipCounts() {
  if (!currentBoard.filterCounts || !currentBoard.filters) return;
  const chips = [...filterChips.children];
  currentBoard.filters.forEach((f, idx) => {
    const count = items.filter((it) => matchesFilter(it, f)).length;
    if (chips[idx]) chips[idx].textContent = `${chips[idx].dataset.label} (${count})`;
  });
}

// ---------- Modal alta / edición ----------
addBtn.addEventListener('click', () => openAddModal());
modalClose.addEventListener('click', closeModal);
cancelBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

function buildFieldInput(f, value) {
  const wrap = document.createElement('label');
  wrap.textContent = f.label;
  let input;
  if (f.type === 'stars') {
    const row = document.createElement('div');
    row.className = 'stars-input';
    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    hidden.id = `f_${f.key}`;
    hidden.value = value != null && value !== '' ? value : '';
    const max = f.max || 5;
    const buttons = [];
    const refresh = () => {
      const v = Number(hidden.value) || 0;
      buttons.forEach((b, i) => {
        b.textContent = i < v ? '★' : '☆';
        b.classList.toggle('filled', i < v);
      });
    };
    for (let i = 0; i < max; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'star-btn';
      b.addEventListener('click', () => {
        hidden.value = Number(hidden.value) === i + 1 ? '' : i + 1;
        refresh();
      });
      buttons.push(b);
      row.appendChild(b);
    }
    refresh();
    wrap.appendChild(row);
    wrap.appendChild(hidden);
    return wrap;
  }
  if (f.type === 'select') {
    input = document.createElement('select');
    // Un valor ya guardado que no esté entre las opciones (ej. dato antiguo) se
    // conserva como opción extra para que editar la fila no lo pierda.
    const options = value && !f.options.includes(value) ? [...f.options, value] : f.options;
    for (const opt of options) {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt === 'Si' ? 'Sí' : opt === 'Arcon' ? 'Arcón' : opt;
      input.appendChild(o);
    }
    input.value = value != null ? value : (f.default || f.options[0]);
  } else if (f.type === 'textarea') {
    // Campos de texto largo (ej. Tema, Descripción): varias líneas visibles
    // en vez de un <input> de una sola línea, para que en móvil se pueda leer
    // todo el contenido sin desplazarse dentro de la caja.
    input = document.createElement('textarea');
    input.rows = f.rows || 4;
    if (f.placeholder) input.placeholder = f.placeholder;
    input.value = value != null ? value : (f.default != null ? f.default : '');
  } else {
    input = document.createElement('input');
    input.type = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'url' ? 'url' : 'text';
    if (f.placeholder) input.placeholder = f.placeholder;
    if (f.step != null) input.step = f.step;
    if (f.min != null) input.min = f.min;
    if (f.max != null) input.max = f.max;
    if (f.list) {
      const listId = `list_${f.key}`;
      input.setAttribute('list', listId);
      const dl = document.createElement('datalist');
      dl.id = listId;
      f.list.forEach((v) => {
        const o = document.createElement('option');
        o.value = v;
        dl.appendChild(o);
      });
      wrap.appendChild(dl);
    }
    if (f.type === 'date') {
      input.value = value != null ? value : (f.default === 'today' ? todayISO() : '');
    } else if (f.type === 'number') {
      input.value = value != null && value !== '' ? parseNum(value) : (f.default != null ? f.default : '');
    } else {
      input.value = value != null ? value : (f.default != null ? f.default : '');
    }
  }
  input.id = `f_${f.key}`;
  if (f.required) input.required = true;
  wrap.appendChild(input);
  // `type: 'url'` (ej. Documentos de Tareas): si ya hay un enlace guardado,
  // añade un acceso directo para abrirlo, aparte del input editable.
  if (f.type === 'url' && value) {
    const link = document.createElement('a');
    link.href = value;
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'doc-link';
    link.textContent = '🔗 Abrir documento';
    wrap.appendChild(link);
  }
  return wrap;
}

// Para tableros con `speciesLookup`: trae los datos del tablero de referencia
// (ej. Información de Incubaciones) indexados por el campo clave (ej. especie).
// Busca en un lookup {clave: fila} tolerando espacios/mayúsculas distintas
// entre lo que escribe/elige el usuario y lo que hay en la hoja.
function lookupValue(lookup, key) {
  if (!lookup || !key) return null;
  if (lookup[key] != null) return lookup[key];
  const norm = String(key).trim().toLowerCase();
  const foundKey = Object.keys(lookup).find((k) => k.trim().toLowerCase() === norm);
  return foundKey ? lookup[foundKey] : null;
}

async function fetchLookup(board) {
  const src = board.speciesLookup;
  if (!src) return null;
  // Algunos tableros no tienen una hoja de referencia aparte: el valor típico
  // por especie se deduce de las filas ya cargadas de este mismo tablero.
  if (src.fromItems) {
    const map = {};
    for (const it of items) {
      if (it[src.keyField] && !(it[src.keyField] in map)) map[it[src.keyField]] = it;
    }
    return map;
  }
  try {
    const rows = await fetchBoardItems(currentModule.spreadsheetId, src.board);
    const map = {};
    // `keyFn` permite una clave compuesta (ej. Animal + Especie) en vez de un solo campo.
    for (const r of rows) map[src.keyFn ? src.keyFn(r) : r[src.keyField]] = r;
    return map;
  } catch (err) {
    console.error(err);
    return null;
  }
}

// Para tableros con `photoLookup`: trae la hoja de fotos (ej. IMAGENES) y la
// indexa por nombre, igual que fetchLookup pero para el enlace a la foto en
// vez de valores del formulario.
async function fetchPhotoLookup(board) {
  const src = board.photoLookup;
  if (!src) return null;
  try {
    const rows = await fetchBoardItems(currentModule.spreadsheetId, src.board);
    const map = {};
    for (const r of rows) map[r[src.keyField]] = r;
    return map;
  } catch (err) {
    console.error(err);
    return null;
  }
}

// Convierte un enlace normal de "Compartir" de Google Drive (el que da el
// botón "Copiar enlace") en una URL que se puede usar directamente como
// <img src>. Si no es un enlace de Drive, o ya viene en ese formato, se deja
// tal cual.
function driveImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const m = raw.match(/\/d\/([a-zA-Z0-9_-]{10,})/) || raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w600` : raw;
}

// Recalcula campos de fecha derivados (ej. Quitar giro / Eclosión máx.) cada
// vez que cambia alguno de sus campos de origen (ej. Especie / Fecha inicio).
function wireAutoCalc(lookup, runInitial) {
  if (!currentBoard.autoCalc || !lookup) return;
  const recalc = () => {
    const values = {};
    for (const f of currentBoard.fields) {
      if (f.type === 'computed') continue;
      const input = el(`f_${f.key}`);
      if (input) values[f.key] = input.value;
    }
    for (const calc of currentBoard.autoCalc) {
      const targetInput = el(`f_${calc.targetKey}`);
      if (!targetInput) continue;
      const val = calc.compute(values, lookup);
      if (val) targetInput.value = val;
      else if (calc.clearWhenEmpty) targetInput.value = '';
    }
  };
  const deps = new Set();
  currentBoard.autoCalc.forEach((c) => c.dependsOn.forEach((k) => deps.add(k)));
  deps.forEach((key) => {
    const input = el(`f_${key}`);
    if (!input) return;
    // 'input' cubre selección de <datalist> y tecleo; 'change' cubre <select>
    // y el caso en que el navegador solo dispare al perder el foco.
    input.addEventListener('input', recalc);
    input.addEventListener('change', recalc);
  });
  // En alta, los campos dependientes ya tienen valor por defecto (especie,
  // fecha de hoy): calculamos una vez para no dejar las fechas vacías.
  if (runInitial) recalc();
}

// Si el tablero define `selectFromLookup`, convierte ese campo de texto en un
// <select> con las opciones obtenidas del tablero de referencia.
function resolveField(f, lookup) {
  if (!lookup || !currentBoard.selectFromLookup) return f;
  const configs = Array.isArray(currentBoard.selectFromLookup) ? currentBoard.selectFromLookup : [currentBoard.selectFromLookup];
  const cfg = configs.find((c) => c.fieldKey === f.key);
  if (!cfg) return f;
  // Sin valueField: las opciones son las claves del lookup (ej. especies).
  // Con valueField: las opciones son los valores únicos de ese campo (ej. proveedores).
  const options = cfg.valueField
    ? [...new Set(Object.values(lookup).map((r) => r[cfg.valueField]).filter(Boolean))]
    : Object.keys(lookup);
  options.sort((a, b) => a.localeCompare(b, 'es'));
  return { ...f, type: 'select', options };
}

// Combos dependientes: un `selectFromLookup` con `filterBy` (ej. Animal filtrado
// por Especie) solo ofrece las filas del lookup cuyo `lookupField` coincide con
// el valor elegido en el combo `filterBy.fieldKey`. Se reconstruyen las opciones
// cada vez que cambia el combo padre; al abrir una ficha de edición se conserva
// el valor ya guardado aunque no figure en la lista.
function wireDependentSelects(lookup, isEdit) {
  if (!lookup || !currentBoard.selectFromLookup) return;
  const configs = Array.isArray(currentBoard.selectFromLookup) ? currentBoard.selectFromLookup : [currentBoard.selectFromLookup];
  for (const cfg of configs.filter((c) => c.filterBy && c.valueField)) {
    const child = el(`f_${cfg.fieldKey}`);
    const parent = el(`f_${cfg.filterBy.fieldKey}`);
    if (!child || !parent || child.tagName !== 'SELECT') continue;
    const rebuild = (keepStored) => {
      const parentVal = normalizeMatch(parent.value);
      const options = [...new Set(
        Object.values(lookup)
          .filter((r) => normalizeMatch(r[cfg.filterBy.lookupField]) === parentVal)
          .map((r) => r[cfg.valueField])
          .filter(Boolean)
      )].sort((a, b) => a.localeCompare(b, 'es'));
      const current = child.value;
      if (keepStored && current && !options.includes(current)) options.push(current);
      child.innerHTML = '';
      for (const opt of options) {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt;
        child.appendChild(o);
      }
      child.value = options.includes(current) ? current : (options[0] || '');
    };
    parent.addEventListener('change', () => {
      rebuild(false);
      // El cambio de Animal es programático: avisamos a los cálculos (ej. UGM).
      child.dispatchEvent(new Event('change'));
    });
    rebuild(isEdit);
  }
}

// "Añadida por (Fecha añadida)" en la esquina superior derecha de la ficha,
// junto al botón de cerrar — solo texto, sin etiquetas ("David Cuenca
// (14/09/2026)"). Aparece SOLO en openEditModal(), para tableros que tengan
// los campos type:'auto' anadidaPor/fechaAnadida (ver su propio comentario
// más abajo) Y cuando el registro ya tiene un valor en anadidaPor — los
// registros creados antes de que este campo existiera quedan en blanco, así
// que no se muestra nada para ellos en vez de un "(vacío)" feo. El resto de
// fichas (alta, solo-lectura, cierre) lo dejan vacío.
function updateModalMeta(it) {
  const hasAutoMeta = currentBoard && currentBoard.fields.some((f) => f.key === 'anadidaPor');
  if (hasAutoMeta && it && it.anadidaPor) {
    modalMeta.textContent = it.fechaAnadida ? `${it.anadidaPor} (${it.fechaAnadida})` : it.anadidaPor;
  } else {
    modalMeta.textContent = '';
  }
}

async function openAddModal() {
  editingRow = null;
  editingItem = null;
  modalTitle.textContent = 'Añadir';
  modalMeta.textContent = '';
  deleteBtn.classList.add('hidden');
  itemForm.classList.remove('hidden');
  fichaContent.classList.add('hidden');
  dynamicFields.innerHTML = '';
  const lookup = await fetchLookup(currentBoard);
  for (const f of currentBoard.fields) {
    if (f.type === 'computed' || f.type === 'fixed' || f.type === 'auto') continue;
    dynamicFields.appendChild(buildFieldInput(resolveField(f, lookup), null));
  }
  wireDependentSelects(lookup, false);
  wireAutoCalc(lookup, true);
  modalOverlay.classList.remove('hidden');
}

async function openEditModal(it) {
  editingRow = it.row;
  editingItem = it;
  modalTitle.textContent = 'Editar';
  updateModalMeta(it);
  deleteBtn.classList.remove('hidden');
  itemForm.classList.remove('hidden');
  fichaContent.classList.add('hidden');
  dynamicFields.innerHTML = '';
  if (currentBoard.photoLookup && photoMap) {
    const match = lookupValue(photoMap, it[currentBoard.photoLookup.matchField]);
    const url = match && match.imagen ? driveImageUrl(match.imagen) : '';
    const extra = currentBoard.photoLookup.extraField && match ? match[currentBoard.photoLookup.extraField.key] : '';
    if (url || extra) {
      const wrap = document.createElement('div');
      wrap.className = 'modal-photo-wrap';
      wrap.innerHTML = `
        ${url ? `<img class="modal-photo" src="${escapeHtml(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
        ${extra ? `<p class="modal-photo-extra"><b>${escapeHtml(currentBoard.photoLookup.extraField.label)}:</b> ${escapeHtml(extra)}</p>` : ''}
      `;
      dynamicFields.appendChild(wrap);
    }
  }
  const lookup = await fetchLookup(currentBoard);
  for (const f of currentBoard.fields) {
    if (f.type === 'computed' || f.type === 'fixed' || f.type === 'auto') continue;
    const val = f.type === 'date' ? toDateInputValue(it[f.key]) : it[f.key];
    dynamicFields.appendChild(buildFieldInput(resolveField(f, lookup), val));
  }
  wireDependentSelects(lookup, true);
  wireAutoCalc(lookup);
  modalOverlay.classList.remove('hidden');
}

// Ficha de solo lectura para un elemento de un tablero readOnly (ej. tabla de
// referencia de incubación): un renglón por cada campo, sin edición posible.
function openInfoFicha(it) {
  editingRow = null;
  editingItem = null;
  modalTitle.textContent = it[currentBoard.titleField];
  modalMeta.textContent = '';
  itemForm.classList.add('hidden');
  fichaContent.classList.remove('hidden');
  const rowsHtml = currentBoard.fields
    .filter((f) => f.type !== 'computed' && f.type !== 'auto' && f.key !== currentBoard.titleField)
    .map((f) => `
      <div class="ficha-row">
        <span class="ficha-loc">${escapeHtml(f.label || f.key)}</span>
        <span class="ficha-qty">${escapeHtml(it[f.key] || '—')}</span>
      </div>`)
    .join('');
  fichaContent.innerHTML = `<div class="ficha-rows">${rowsHtml}</div>`;
  modalOverlay.classList.remove('hidden');
}

// Ficha de solo lectura para un grupo del Resumen de Congelados.
function openFicha(group) {
  editingRow = null;
  editingItem = null;
  modalTitle.textContent = group.descripcion;
  modalMeta.textContent = '';
  itemForm.classList.add('hidden');
  fichaContent.classList.remove('hidden');
  const rowsHtml = group.rows
    .map((r) => `
      <div class="ficha-row">
        <span class="ficha-loc">${escapeHtml(r.ubicacion || '—')}</span>
        <span class="ficha-size">${escapeHtml(r.tamano || '—')}</span>
        <span class="ficha-qty">${escapeHtml(String(r.congelada))} uds</span>
      </div>`)
    .join('');
  fichaContent.innerHTML = `
    <div class="ficha-total">
      <div class="num">${escapeHtml(String(group.total))}</div>
      <div class="lbl">uds congeladas en total</div>
    </div>
    <div class="ficha-rows">${rowsHtml}</div>
  `;
  modalOverlay.classList.remove('hidden');
}

// Ficha de solo lectura para un grupo del resumen agregado (Gastos/Población):
// desglose por subgrupo con los valores calculados (suma/última fecha…).
function openFichaAgg(group) {
  editingRow = null;
  editingItem = null;
  modalTitle.textContent = group.group;
  modalMeta.textContent = '';
  itemForm.classList.add('hidden');
  fichaContent.classList.remove('hidden');
  const board = currentBoard;
  const rowsHtml = group.subgroups
    .map((sg) => {
      const valuesHtml = board.aggregates
        .map((a) => `<span class="ficha-agg-val"><b>${escapeHtml(formatAggValue(sg.values[a.key], a))}</b> ${escapeHtml(a.label)}</span>`)
        .join('');
      return `
        <div class="ficha-row-agg">
          <div class="ficha-row-title">${escapeHtml(sg.label)}</div>
          <div class="ficha-row-values">${valuesHtml}</div>
        </div>`;
    })
    .join('');
  fichaContent.innerHTML = `<div class="ficha-rows">${rowsHtml}</div>`;
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  editingRow = null;
  editingItem = null;
  modalMeta.textContent = '';
  itemForm.classList.remove('hidden');
  fichaContent.classList.add('hidden');
}

itemForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const values = {};
  for (const f of currentBoard.fields) {
    if (f.type === 'computed') continue;
    if (f.type === 'fixed') { values[f.key] = f.value; continue; }
    if (f.type === 'auto') {
      // Alta nueva: se calcula ahora mismo (nombre de usuario / fecha de
      // hoy). Edición: se conserva el valor que ya tenía la fila (no hay
      // input en el DOM para este campo, así que hay que leerlo del item
      // original, no recalcularlo) — así "Añadida por"/"Fecha añadida"
      // nunca cambian al editar un registro ya existente.
      values[f.key] = editingRow ? (editingItem ? editingItem[f.key] : '') : f.compute();
      continue;
    }
    const input = el(`f_${f.key}`);
    let v = input.value.trim ? input.value.trim() : input.value;
    // Un <input type="date"> solo puede mostrar fechas que toDateInputValue()
    // sepa interpretar (ver su comentario más arriba). Si el valor guardado
    // en la hoja NO encajaba (ej. texto suelto tecleado a mano antes de que
    // existiera este selector), el campo aparece en blanco en la ficha — y
    // si el usuario no lo toca, sin este guardado se perdería para siempre
    // al pulsar Guardar (se reescribiría como '' encima del texto original).
    // Por eso, en edición, un campo de fecha que se queda vacío Y cuyo valor
    // original tampoco se pudo interpretar como fecha conserva ese valor
    // original tal cual en vez de borrarlo.
    if (f.type === 'date' && !v && editingRow && editingItem && editingItem[f.key] && !toDateInputValue(editingItem[f.key])) {
      v = editingItem[f.key];
    }
    values[f.key] = v;
  }
  // Regla del usuario (2026-09-14): si se marca una tarea como Realizada,
  // el % de Realización pasa automáticamente a 100 — esto ya lo hacía el
  // botón rápido "Terminado" (ver TODO_QUICK_ACTIONS), pero no cuando se
  // cambia el campo "Realizada" a mano dentro de la ficha y se pulsa
  // Guardar; con esto queda igual en los dos casos, en cualquier tablero que
  // tenga ambos campos (los 4 de Tareas).
  if (values.realizada === 'Si' && currentBoard.fields.some((f) => f.key === 'realizada') && currentBoard.fields.some((f) => f.key === 'porcentajeRealizacion')) {
    values.porcentajeRealizacion = 100;
  }
  // Un título derivado (ver `derived` en parseRow) no es un campo del formulario.
  const tituloDerivado = (currentBoard.derived || []).some((d) => d.key === currentBoard.titleField);
  if (currentBoard.titleField && !tituloDerivado && !values[currentBoard.titleField]) return;

  const submitBtn = itemForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    if (editingRow) {
      await updateItem(editingRow, values);
      showToast('Guardado', false);
    } else {
      await appendItem(values);
      showToast('Añadido', false);
    }
    closeModal();
    await loadItems();
  } catch (err) {
    console.error(err);
    showToast(err.message, true);
  } finally {
    submitBtn.disabled = false;
  }
});

deleteBtn.addEventListener('click', async () => {
  if (!editingRow) return;
  if (!confirm('¿Eliminar este elemento de la hoja?')) return;
  try {
    await deleteItemRow(editingRow);
    showToast('Eliminado', false);
    closeModal();
    await loadItems();
  } catch (err) {
    console.error(err);
    showToast(err.message, true);
  }
});

// ---------- Utilidades ----------
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// Convierte valores numéricos leídos de la hoja (que pueden venir con coma
// decimal por el locale español, o con símbolo de moneda) a un Number JS.
function parseNum(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/[€\s]/g, '');
  if (!s) return 0;
  if (/,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function formatEuro(v) {
  return `${(Math.round(parseNum(v) * 100) / 100).toFixed(2).replace('.', ',')} €`;
}

// Paleta de colores determinista a partir de un texto (ej. especie de animal).
// Usa índices ya repartidos a mano para que valores distintos, aunque el hash
// colisione, tiendan a caer en huecos distintos de la paleta.
const HUE_CLASSES = ['hue-a', 'hue-e', 'hue-b', 'hue-f', 'hue-c', 'hue-g', 'hue-d', 'hue-h'];
function hashClass(str) {
  let h = 0;
  for (const c of String(str || '')) h = (h * 131 + c.charCodeAt(0)) % 7919;
  return HUE_CLASSES[h % HUE_CLASSES.length];
}

// Las hojas guardan fechas como dd/mm/aaaa; los <input type=date> usan aaaa-mm-dd.
// Admite también "-" y "." como separador (ej. 05-10-2026, 05.10.2026): hay
// columnas de fecha, como "Fecha límite" de Tareas, que ya tenían valores
// tecleados a mano en la hoja antes de que la ficha tuviera un selector de
// fecha, y no todos se escribieron con "/". Si el texto no encaja en ningún
// formato reconocido, devuelve '' (ver el comentario en itemForm.submit más
// abajo sobre por qué eso, por sí solo, ya no borra el valor original).
function toDateInputValue(str) {
  const m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec((str || '').trim());
  if (!m) return '';
  const [, d, mo, y] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

// Días entre hoy y una fecha dd/mm/aaaa (negativo si ya ha pasado). null si no es una fecha válida.
function daysUntil(ddmmyyyy) {
  const iso = toDateInputValue(ddmmyyyy);
  if (!iso) return null;
  const [y, mo, d] = iso.split('-').map(Number);
  const [ty, tmo, td] = todayISO().split('-').map(Number);
  return Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(ty, tmo - 1, td)) / 86400000);
}

function fromDateInputValue(str) {
  if (!str) return '';
  // Solo convierte valores con pinta de aaaa-mm-dd (lo que realmente escribe
  // un <input type=date>). Si no encaja, se deja tal cual: puede ser texto
  // original conservado tal cual porque no se pudo interpretar como fecha
  // (ver el comentario en itemForm.submit sobre por qué no se borra) — sin
  // este chequeo, ese texto se destrozaba aquí (ej. "antes de Navidad" se
  // convertía en "undefined/undefined/antes de Navidad").
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (!m) return str;
  const [, y, mo, d] = m;
  return `${d}/${mo}/${y}`;
}

// Suma días a una fecha en formato de <input type=date> (aaaa-mm-dd).
function addDaysISO(iso, days) {
  if (!iso) return '';
  const [y, mo, d] = (iso || '').split('-').map(Number);
  if (!y || !mo || !d) return '';
  // Aritmética en UTC puro para no desplazar el día por la zona horaria local.
  const dt = new Date(Date.UTC(y, mo - 1, d));
  dt.setUTCDate(dt.getUTCDate() + Math.round(parseNum(days)));
  return dt.toISOString().slice(0, 10);
}

let toastTimer = null;
function showToast(msg, isError) {
  toastEl.textContent = msg;
  toastEl.className = 'toast ' + (isError ? 'error' : 'ok');
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3500);
}

// ---------- Módulo "Electricidad el Rellano" (esquema eléctrico fijo) ----------
// No lee ninguna hoja: los datos vienen de electricidad-data.js. La pantalla
// muestra el cuadro de automáticos (mod.controles), pestañas para elegir el
// plano de cada zona (mod.planos) y, superpuestos sobre la imagen del plano,
// unos "hotspots" en la posición de cada interruptor/enchufe (icon.x/y/w/h,
// fracciones 0..1 del tamaño de la imagen). Al seleccionar un automático se
// "iluminan" (clase .active) los hotspots cuyo `breaker` está controlado por
// ese automático, en el plano visible en ese momento.
function openElectricidad(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  electricidadScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;

  elecMod = mod;
  elecSelectedControl = null;
  elecActivePlano = mod.planos[0].id;
  renderElecPanel();
  renderElecPlanoTabs();
  renderElecPlano();
}

function elecFindControl(id) {
  for (const row of elecMod.controles) {
    const found = row.items.find((it) => it.id === id);
    if (found) return found;
  }
  return null;
}

// Un automático "afecta" a un `breaker` si es el mismo automático, si es el
// interruptor general (id '0', apaga todo) o si es una llave de fila (L1/L2)
// que agrupa varios automáticos (item.covers).
function elecBreakerActive(breaker) {
  if (!elecSelectedControl || !breaker) return false;
  if (elecSelectedControl === '0') return true;
  const control = elecFindControl(elecSelectedControl);
  if (!control) return false;
  return control.covers ? control.covers.includes(breaker) : breaker === elecSelectedControl;
}

function renderElecPanel() {
  elecPanel.innerHTML = '';
  for (const row of elecMod.controles) {
    const rowEl = document.createElement('div');
    rowEl.className = 'elec-row';
    for (const item of row.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = elecSelectedControl === item.id;
      btn.className = `elec-btn elec-btn-${item.kind}${isActive ? ' active' : ''}`;
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        elecSelectedControl = isActive ? null : item.id;
        renderElecPanel();
        renderElecHotspots();
      });
      rowEl.appendChild(btn);
    }
    elecPanel.appendChild(rowEl);
  }
}

function renderElecPlanoTabs() {
  elecPlanoTabs.innerHTML = '';
  for (const plano of elecMod.planos) {
    const btn = document.createElement('button');
    btn.className = 'chip' + (plano.id === elecActivePlano ? ' active' : '');
    btn.textContent = plano.title;
    btn.addEventListener('click', () => {
      if (elecActivePlano === plano.id) return;
      elecActivePlano = plano.id;
      renderElecPlanoTabs();
      renderElecPlano();
    });
    elecPlanoTabs.appendChild(btn);
  }
}

function elecCurrentPlano() {
  return elecMod.planos.find((p) => p.id === elecActivePlano);
}

function renderElecPlano() {
  const plano = elecCurrentPlano();
  elecPlanoImg.src = plano.img;
  elecPlanoImg.alt = plano.title;
  renderElecHotspots();
  elecNotes.innerHTML = (plano.notes || [])
    .map((n) => `<p class="elec-note">${escapeHtml(n)}</p>`)
    .join('');
}

// Solo repinta los hotspots (no la imagen ni las pestañas): se llama al
// seleccionar/deseleccionar un automático, para que el plano visible no parpadee.
// Los propios hotspots también son clicables: tocar un interruptor/enchufe
// selecciona su automático (mismo estado `elecSelectedControl` que usan los
// botones del cuadro), así que el botón correspondiente se enciende igual
// que si se hubiera pulsado directamente en el panel.
function renderElecHotspots() {
  const plano = elecCurrentPlano();
  elecHotspots.innerHTML = '';
  for (const icon of plano.icons) {
    const div = document.createElement('div');
    const active = elecBreakerActive(icon.breaker);
    div.className = `elec-hotspot elec-hotspot-${icon.kind}${active ? ' active' : ''}`;
    div.style.left = `${icon.x * 100}%`;
    div.style.top = `${icon.y * 100}%`;
    div.style.width = `${icon.w * 100}%`;
    div.style.height = `${icon.h * 100}%`;
    div.title = icon.label;
    if (icon.breaker) {
      div.addEventListener('click', () => {
        elecSelectedControl = elecSelectedControl === icon.breaker ? null : icon.breaker;
        renderElecPanel();
        renderElecHotspots();
      });
    }
    elecHotspots.appendChild(div);
  }
}

elecAparatosBtn.addEventListener('click', () => {
  const aparatos = elecMod.aparatos;
  elecAparatosImg.src = aparatos.img;
  elecAparatosLegend.innerHTML = aparatos.items
    .map((it) => `
      <div class="elec-aparatos-item${elecBreakerActive(it.breaker) ? ' active' : ''}">
        <span class="elec-aparatos-num">${escapeHtml(it.breaker)}</span>
        <span>${escapeHtml(it.label)}</span>
      </div>`)
    .join('');
  elecAparatosOverlay.classList.remove('hidden');
});
elecAparatosClose.addEventListener('click', () => elecAparatosOverlay.classList.add('hidden'));
elecAparatosOverlay.addEventListener('click', (e) => {
  if (e.target === elecAparatosOverlay) elecAparatosOverlay.classList.add('hidden');
});

// ---------- Módulo "Fontanería" (instalación de agua, en tres tramos) ----------
// No lee ninguna hoja. Al abrir el módulo se ve primero un submenú
// (openFontaneriaMenu) con los tres tramos de FONTANERIA_SECCIONES (ver
// fontaneria-data.js): solo "Manantial a Depósito" (kind: 'diagram') tiene
// esquema propio hoy; los otros dos (kind: 'proximamente') abren un aviso
// simple (openFontProximamente) hasta que se les dibuje el suyo. El backBtn
// desde el esquema o desde el aviso vuelve a este submenú, no directamente a
// Módulos (ver el handler de backBtn más arriba).
function openFontaneriaMenu(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;

  fontMod = mod;
  renderFontMenu();
}

function renderFontMenu() {
  fontMenuList.innerHTML = '';
  for (const sec of fontMod.secciones) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${sec.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(sec.titulo)}</p>
        <div class="card-meta">${escapeHtml(sec.subtitulo || '')}</div>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => {
      if (sec.id === 'manantial-deposito') {
        openFontaneria(fontMod, sec);
      } else if (sec.id === 'deposito-casa') {
        openFontDepositoCasa(fontMod, sec);
      } else if (sec.id === 'interior-casa') {
        openFontInteriorCasa(fontMod, sec);
      } else if (sec.kind === 'proximamente') {
        openFontProximamente(sec);
      }
    });
    fontMenuList.appendChild(card);
  }
}

// Aviso simple para un tramo de Fontanería que todavía no tiene esquema
// propio (kind: 'proximamente' en FONTANERIA_SECCIONES). El backBtn lo trata
// igual que la pantalla del esquema: vuelve al submenú, no a Módulos.
function openFontProximamente(sec) {
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  fontProximamenteScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = sec.icon;
  topTitle.textContent = sec.titulo;

  fontProximamenteIcon.textContent = sec.icon;
  fontProximamenteTitle.textContent = sec.titulo;
  fontProximamenteText.textContent = sec.mensaje || 'Esta sección todavía no tiene contenido.';
}

// Esquema fijo del tramo "Manantial a Depósito" (el único tramo de Fontanería
// con contenido dibujado hoy). Las descripciones de cada elemento (título/
// texto) vienen de fontaneria-data.js; el propio dibujo (dos vistas SVG,
// lateral y en planta) está directamente en index.html. SOLO los badges
// numerados son clicables (class="font-hotspot" data-id="<clave>"); las
// formas del dibujo (arqueta, abrevaderos, codo…) llevan el mismo data-id
// pero NO son clicables — solo se resaltan cuando su número está
// seleccionado. Un único estado (`fontSelectedId`) controla la selección en
// las dos vistas a la vez: tocar un badge lo selecciona o deselecciona,
// resalta TODAS las copias de ese id (forma + badge) en ambas vistas (para
// que la selección se vea igual si se cambia de vista) y muestra su título y
// descripción debajo del esquema. No hay texto explicativo ni leyenda fijos
// sobre el dibujo: la leyenda vive en un modal aparte, abierto a demanda.
// `sec` es opcional (la sección de FONTANERIA_SECCIONES que llevó aquí,
// para el icono/título de la cabecera); si no se pasa —como hacían las
// pruebas anteriores llamando a esta función directamente— se busca sola.
function openFontaneria(mod, sec) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  fontaneriaScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  sec = sec || (mod.secciones || []).find((s) => s.id === 'manantial-deposito');
  topIcon.textContent = sec ? sec.icon : mod.icon;
  topTitle.textContent = sec ? sec.titulo : mod.title;

  fontMod = mod;
  fontSelectedId = null;
  renderFontInfo();
  renderFontSelection();
}

// Esquema fijo del tramo "Depósito a Casa": bomba dentro del depósito, cuadro
// de presión (caja de activación + presurómetro), caja de registro con su
// cruz de conexiones, y los tres ramales que salen de ella (cabaña, boca de
// agua derecha, boca de agua izquierda -> gallinero). Mismo patrón que
// openFontaneria/renderFontInfo/renderFontSelection (ver comentario arriba),
// pero con su propio estado (`fontDCSelectedId`) y una única vista — este
// tramo no depende de la altura (el agua va a presión, no por gravedad), así
// que no hace falta la distinción lateral/planta del primer tramo.
function openFontDepositoCasa(mod, sec) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  sec = sec || (mod.secciones || []).find((s) => s.id === 'deposito-casa');
  topIcon.textContent = sec ? sec.icon : mod.icon;
  topTitle.textContent = sec ? sec.titulo : mod.title;

  fontMod = mod;
  fontDCSelectedId = null;
  renderFontDCInfo();
  renderFontDCSelection();
}

function renderFontDCInfo() {
  if (!fontDCSelectedId) {
    fontDCInfo.innerHTML = '<p class="font-info-hint">Toca un elemento del esquema para ver su descripción.</p>';
    return;
  }
  const info = fontMod.elementosDepositoCasa[fontDCSelectedId];
  if (!info) return;
  const prefix = info.numero != null ? `${info.numero}. ` : '';
  fontDCInfo.innerHTML = `
    <p class="font-info-title">${escapeHtml(prefix + info.titulo)}</p>
    <p class="font-info-desc">${escapeHtml(info.descripcion)}</p>
  `;
}

function renderFontDCSelection() {
  document.querySelectorAll('#fontDepositoCasaScreen [data-id]').forEach((elm) => {
    elm.classList.toggle('font-selected', fontDCSelectedId != null && elm.dataset.id === fontDCSelectedId);
  });
}

document.querySelectorAll('#fontDepositoCasaScreen .font-hotspot').forEach((elm) => {
  elm.addEventListener('click', () => {
    const id = elm.dataset.id;
    fontDCSelectedId = fontDCSelectedId === id ? null : id;
    renderFontDCSelection();
    renderFontDCInfo();
  });
});

// Esquema fijo del tramo "Interior Casa": la instalación dentro de la
// vivienda, dibujada como dos rectángulos apilados (uno por planta) — Planta
// Baja (con contenido: tubo de entrada, baño con llave principal, y los
// cuatro ramales WC/lavabo/cuarto del calentador/fregadero) y Planta Primera
// (arriba, todavía sin contenido propio, solo una etiqueta "próximamente").
// Mismo patrón que openFontaneria/openFontDepositoCasa (ver comentarios
// arriba), con su propio estado (`fontICSelectedId`) y una única vista.
function openFontInteriorCasa(mod, sec) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  sec = sec || (mod.secciones || []).find((s) => s.id === 'interior-casa');
  topIcon.textContent = sec ? sec.icon : mod.icon;
  topTitle.textContent = sec ? sec.titulo : mod.title;

  fontMod = mod;
  fontICSelectedId = null;
  renderFontICInfo();
  renderFontICSelection();
}

function renderFontICInfo() {
  if (!fontICSelectedId) {
    fontICInfo.innerHTML = '<p class="font-info-hint">Toca un elemento del esquema para ver su descripción.</p>';
    return;
  }
  const info = fontMod.elementosInteriorCasa[fontICSelectedId];
  if (!info) return;
  const prefix = info.numero != null ? `${info.numero}. ` : '';
  fontICInfo.innerHTML = `
    <p class="font-info-title">${escapeHtml(prefix + info.titulo)}</p>
    <p class="font-info-desc">${escapeHtml(info.descripcion)}</p>
  `;
}

function renderFontICSelection() {
  document.querySelectorAll('#fontInteriorCasaScreen [data-id]').forEach((elm) => {
    elm.classList.toggle('font-selected', fontICSelectedId != null && elm.dataset.id === fontICSelectedId);
  });
}

document.querySelectorAll('#fontInteriorCasaScreen .font-hotspot').forEach((elm) => {
  elm.addEventListener('click', () => {
    const id = elm.dataset.id;
    fontICSelectedId = fontICSelectedId === id ? null : id;
    renderFontICSelection();
    renderFontICInfo();
  });
});

function renderFontInfo() {
  if (!fontSelectedId) {
    fontInfo.innerHTML = '<p class="font-info-hint">Toca un elemento del esquema para ver su descripción.</p>';
    return;
  }
  const info = fontMod.elementos[fontSelectedId];
  if (!info) return;
  const prefix = info.numero != null ? `${info.numero}. ` : '';
  fontInfo.innerHTML = `
    <p class="font-info-title">${escapeHtml(prefix + info.titulo)}</p>
    <p class="font-info-desc">${escapeHtml(info.descripcion)}</p>
  `;
}

// Aplica/quita .font-selected a TODAS las copias de un id (forma + badge, en
// las dos vistas a la vez), para que la selección no dependa de qué vista
// esté visible en ese momento. Ojo: esto recorre TODO elemento con data-id
// (no solo .font-hotspot), porque solo los badges numerados son clicables
// pero la forma del dibujo (arqueta, abrevaderos…) también debe iluminarse.
function renderFontSelection() {
  document.querySelectorAll('#fontaneriaScreen [data-id]').forEach((elm) => {
    elm.classList.toggle('font-selected', fontSelectedId != null && elm.dataset.id === fontSelectedId);
  });
}

// Solo los badges numerados llevan class="font-hotspot" (las formas del
// dibujo no son clicables, solo se resaltan — ver renderFontSelection). El
// dibujo es markup estático (no se regenera con datos), así que los
// listeners se enlazan una sola vez al cargar el script, igual que el resto
// de botones fijos de la app.
document.querySelectorAll('#fontaneriaScreen .font-hotspot').forEach((elm) => {
  elm.addEventListener('click', () => {
    const id = elm.dataset.id;
    fontSelectedId = fontSelectedId === id ? null : id;
    renderFontSelection();
    renderFontInfo();
  });
});

fontViewTabs.querySelectorAll('.chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('active')) return;
    fontViewTabs.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    const view = btn.dataset.view;
    fontSvgLateral.classList.toggle('hidden', view !== 'lateral');
    fontSvgPlanta.classList.toggle('hidden', view !== 'planta');
  });
});

fontLeyendaBtn.addEventListener('click', () => fontLeyendaOverlay.classList.remove('hidden'));
fontLeyendaClose.addEventListener('click', () => fontLeyendaOverlay.classList.add('hidden'));
fontLeyendaOverlay.addEventListener('click', (e) => {
  if (e.target === fontLeyendaOverlay) fontLeyendaOverlay.classList.add('hidden');
});

// ---------- Módulo "Recetas" (recetario fijo, en cuatro apartados) ----------
// No lee ninguna hoja. Al abrir el módulo se ve primero un submenú
// (openRecetasMenu) con los cuatro apartados de RECETAS_SECCIONES (ver
// recetas-data.js: Salsas, Encurtidos, Postres, Comidas). Tocar un apartado
// abre su lista de recetas (openRecetasSeccion, RECETAS_POR_SECCION[id] —
// vacía todavía para Encurtidos/Postres/Comidas, se muestra un aviso en vez
// de una lista vacía). Tocar una receta de la lista abre su ficha a pantalla
// completa (openRecetaFicha): título, ingredientes y preparación. El backBtn
// desde la ficha vuelve a la lista de su apartado, y desde la lista vuelve al
// submenú (no directamente a Módulos) — mismo patrón de navegación en tres
// niveles que Fontanería (ver backBtn más arriba).
function openRecetasMenu(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  recetasMenuScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;

  recetasMod = mod;
  recetasSeccionActual = null;
  renderRecetasMenu();
}

function renderRecetasMenu() {
  recetasMenuList.innerHTML = '';
  for (const sec of recetasMod.secciones) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${sec.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(sec.titulo)}</p>
        <div class="card-meta">${escapeHtml(sec.subtitulo || '')}</div>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => openRecetasSeccion(recetasMod, sec));
    recetasMenuList.appendChild(card);
  }
}

// Lista de recetas de un apartado concreto. Si el apartado todavía no tiene
// ninguna receta (Encurtidos/Postres/Comidas de momento, RECETAS_POR_SECCION
// vacío para esos ids), se muestra un aviso simple en vez de una lista vacía
// — mismo criterio que el "próximamente" de Fontanería para un tramo sin
// esquema todavía, pero aquí no hace falta una pantalla propia: el mensaje
// cabe dentro de esta misma lista.
function openRecetasSeccion(mod, sec) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  recetasSeccionScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = sec.icon;
  topTitle.textContent = sec.titulo;

  recetasMod = mod;
  recetasSeccionActual = sec;
  renderRecetasSeccionList();
}

function renderRecetasSeccionList() {
  const recetas = (recetasMod.recetasPorSeccion && recetasMod.recetasPorSeccion[recetasSeccionActual.id]) || [];
  recetasSeccionList.innerHTML = '';
  // Aviso a nivel de apartado (p.ej. la regla de oro de seguridad
  // alimentaria de Encurtidos y Conservas) — se muestra por encima de la
  // lista de recetas, y también por encima del aviso de "todavía no hay
  // recetas" si el apartado sigue vacío, porque aplica igualmente.
  if (recetasSeccionActual.nota) {
    const nota = document.createElement('div');
    nota.className = 'receta-seccion-nota';
    nota.innerHTML = `<p>${escapeHtml(recetasSeccionActual.nota)}</p>`;
    recetasSeccionList.appendChild(nota);
  }
  if (recetas.length === 0) {
    const empty = document.createElement('div');
    empty.innerHTML = `
      <div class="receta-empty">
        <span class="receta-empty-icon">${recetasSeccionActual.icon}</span>
        <p>Todavía no hay recetas en ${escapeHtml(recetasSeccionActual.titulo)}.</p>
      </div>
    `;
    recetasSeccionList.appendChild(empty.firstElementChild);
    return;
  }
  for (const receta of recetas) {
    const card = document.createElement('div');
    card.className = 'card receta-card';
    card.innerHTML = `
      <div class="card-main">
        <p class="card-title">${escapeHtml(receta.titulo)}</p>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => openRecetaFicha(recetasMod, recetasSeccionActual, receta));
    recetasSeccionList.appendChild(card);
  }
}

// Ficha de una receta concreta: ingredientes (lista) + preparación (pasos
// numerados, en el mismo orden en que se escribieron). Pantalla completa, no
// modal — mismo criterio que el resto de pantallas "de detalle" de este
// módulo. El backBtn vuelve a la lista de recetas del apartado (ver backBtn
// más arriba).
function openRecetaFicha(mod, sec, receta) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  recetaFichaScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = sec.icon;
  topTitle.textContent = receta.titulo;

  recetasMod = mod;
  recetasSeccionActual = sec;
  renderRecetaFicha(receta);
}

function renderRecetaFicha(receta) {
  // Cada ingrediente puede ser un string simple (recetas de mojo) o un
  // objeto { nombre, cantidad } (fichas de conservas, con su propia
  // "cantidad / proporción recomendada" como en el PDF origen) — se
  // distingue con typeof y cada uno se renderiza con su propio marcado.
  const ingredientesHtml = (receta.ingredientes || [])
    .map((ing) => {
      if (typeof ing === 'string') return `<li>${escapeHtml(ing)}</li>`;
      return `
        <li>
          <span class="receta-ing-nombre">${escapeHtml(ing.nombre)}</span>
          <span class="receta-ing-cantidad">${escapeHtml(ing.cantidad)}</span>
        </li>
      `;
    })
    .join('');
  const pasosHtml = (receta.pasos || [])
    .map((paso, i) => `
      <div class="receta-paso">
        <span class="receta-paso-num">${i + 1}</span>
        <p class="receta-paso-text">${escapeHtml(paso)}</p>
      </div>
    `)
    .join('');
  const resumenHtml = receta.resumen ? `<p class="receta-ficha-meta">${escapeHtml(receta.resumen)}</p>` : '';
  const notaHtml = receta.notaConservacion
    ? `<div class="receta-nota"><strong>Conservación:</strong> ${escapeHtml(receta.notaConservacion)}</div>`
    : '';
  recetaFichaBody.innerHTML = `
    <h2 class="receta-ficha-title">${escapeHtml(receta.titulo)}</h2>
    ${resumenHtml}
    <h3 class="receta-ficha-section-title">Ingredientes</h3>
    <ul class="receta-ingredientes">${ingredientesHtml}</ul>
    <h3 class="receta-ficha-section-title">Preparación</h3>
    <div class="receta-pasos">${pasosHtml}</div>
    ${notaHtml}
  `;
}

// ---------- Módulo "Guías" (galería de imágenes) ----------
// Datos en GUIAS_LISTA (guias-data.js). Listado principal (openGuiasMenu):
// tocar una guía la abre directamente (openGuiaImagen) salvo que tenga
// varias fotos (`imagenes`, ej. Multímetro: Uso y Símbolos), en cuyo caso
// se abre antes un submenú con esos apartados (openGuiaSub) — mismo patrón
// de navegación en tres niveles que Fontanería/Recetas (ver backBtn más
// arriba, sección "Guías").
function openGuiasMenu(mod) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  guiasScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = mod.icon;
  topTitle.textContent = mod.title;

  guiasMod = mod;
  guiaActual = null;
  renderGuiasList();
}

function renderGuiasList() {
  guiasList.innerHTML = '';
  for (const guia of guiasMod.lista) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${guia.icon || guiasMod.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(guia.titulo)}</p>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => {
      if (guia.imagenes) openGuiaSub(guiasMod, guia);
      else openGuiaImagen(guiasMod, guia, null);
    });
    guiasList.appendChild(card);
  }
}

// Submenú de apartados de una guía con varias fotos (de momento solo
// Multímetro: Uso y Símbolos). Tocar un apartado abre su imagen.
function openGuiaSub(mod, guia) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaImagenScreen.classList.add('hidden');
  guiaSubScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  topIcon.textContent = guia.icon || mod.icon;
  topTitle.textContent = guia.titulo;

  guiasMod = mod;
  guiaActual = guia;
  renderGuiaSubList();
}

function renderGuiaSubList() {
  guiaSubList.innerHTML = '';
  for (const sub of guiaActual.imagenes) {
    const card = document.createElement('div');
    card.className = 'card module-card';
    card.innerHTML = `
      <div class="module-icon">${guiaActual.icon || guiasMod.icon}</div>
      <div class="card-main">
        <p class="card-title">${escapeHtml(sub.titulo)}</p>
      </div>
      <div class="chevron">›</div>
    `;
    card.addEventListener('click', () => openGuiaImagen(guiasMod, guiaActual, sub));
    guiaSubList.appendChild(card);
  }
}

// Imagen de una guía a pantalla completa. `sub` es el apartado concreto
// (Uso/Símbolos) cuando la guía tiene varias fotos, o null cuando la guía
// tiene una sola imagen y se abrió directamente desde el listado principal.
function openGuiaImagen(mod, guia, sub) {
  currentModule = mod;
  currentBoard = null;
  navStack = [];
  modulesScreen.classList.add('hidden');
  categoryScreen.classList.add('hidden');
  boardsScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  electricidadScreen.classList.add('hidden');
  fontaneriaMenuScreen.classList.add('hidden');
  fontaneriaScreen.classList.add('hidden');
  fontDepositoCasaScreen.classList.add('hidden');
  fontProximamenteScreen.classList.add('hidden');
  fontInteriorCasaScreen.classList.add('hidden');
  recetasMenuScreen.classList.add('hidden');
  recetasSeccionScreen.classList.add('hidden');
  recetaFichaScreen.classList.add('hidden');
  guiasScreen.classList.add('hidden');
  guiaSubScreen.classList.add('hidden');
  guiaImagenScreen.classList.remove('hidden');
  backBtn.classList.remove('hidden');
  const titulo = sub ? sub.titulo : guia.titulo;
  topIcon.textContent = guia.icon || mod.icon;
  topTitle.textContent = titulo;

  guiasMod = mod;
  guiaActual = guia;
  // Guías con `html` (ficha de texto, ej. Cuadro eléctrico): se pinta el
  // contenido propio de guias-data.js en vez de la imagen.
  const esFicha = !sub && !!guia.html;
  guiaImagenImg.parentElement.classList.toggle('hidden', esFicha);
  guiaDocBody.classList.toggle('hidden', !esFicha);
  if (esFicha) {
    guiaDocBody.innerHTML = guia.html;
    guiaDocBody.scrollTop = 0;
    window.scrollTo(0, 0);
    // Buscador de una ficha con tabla (ej. Precios SAT Barbas): oculta las filas
    // `tr[data-q]` que no contienen el texto, sin distinguir mayúsculas ni tildes.
    const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    guiaDocBody.querySelectorAll('.guia-filtro').forEach((inp) => {
      inp.addEventListener('input', () => {
        const q = sinTildes(inp.value.trim());
        guiaDocBody.querySelectorAll('tr[data-q]').forEach((tr) => { tr.hidden = !sinTildes(tr.dataset.q).includes(q); });
      });
    });
    guiaDocBody.querySelectorAll('.guia-plano').forEach((p) => {
      p.addEventListener('click', () => { p.classList.toggle('ampliado'); ajustarPlano(p); });
      ajustarPlano(p);
    });
  } else {
    guiaDocBody.innerHTML = '';
    guiaImagenImg.src = sub ? sub.imagen : guia.imagen;
    guiaImagenImg.alt = titulo;
  }
}

// Plano de tamaño fijo en píxeles (ej. el de Esquema Cabaña, 1711 × 1262 — ver
// cabana-data.js): se escala para caber en el ancho de la pantalla, y al
// tocarlo (clase `ampliado`) pasa a 60 % con scroll para poder leer los textos.
const PLANO_ZOOM = 0.6;
function ajustarPlano(plano) {
  const inner = plano.firstElementChild;
  const w = Number(plano.dataset.w), h = Number(plano.dataset.h);
  const ampliado = plano.classList.contains('ampliado');
  const escala = ampliado ? PLANO_ZOOM : Math.min(1, plano.clientWidth / w);
  inner.style.transform = `scale(${escala})`;
  plano.style.height = `${Math.round(h * escala)}px`;
}
window.addEventListener('resize', () => {
  document.querySelectorAll('.guia-plano').forEach(ajustarPlano);
});

// Aviso de errores inesperados de la app: sin esto un fallo de JavaScript deja la
// pantalla en blanco sin ninguna pista. Muestra el mensaje y el archivo:línea en
// una franja roja fija arriba, que se cierra tocándola.
function mostrarErrorApp(texto) {
  console.error(texto);
  let banda = document.getElementById('errorApp');
  if (!banda) {
    banda = document.createElement('div');
    banda.id = 'errorApp';
    banda.addEventListener('click', () => banda.remove());
    document.body.appendChild(banda);
  }
  banda.textContent = 'Error de la app (toca para cerrar): ' + texto;
}
window.addEventListener('error', (e) => {
  const donde = e.filename ? ` [${e.filename.split('/').pop()}:${e.lineno}]` : '';
  mostrarErrorApp((e.message || 'error desconocido') + donde);
});
window.addEventListener('unhandledrejection', (e) => {
  mostrarErrorApp(String((e.reason && e.reason.message) || e.reason || 'promesa rechazada'));
});

// Pie "Versión … · Actualizar app" (login y menú de módulos). La versión es la
// de la caché del service worker en uso (congelados-vNN, ver sw.js). "Actualizar
// app" borra el service worker y todas las cachés y recarga: sirve cuando el
// navegador se queda con archivos viejos (p. ej. módulos nuevos que no aparecen).
async function pintarVersionApp() {
  let version = 'sin caché';
  try {
    const claves = (await caches.keys()).filter((k) => k.startsWith('congelados-'));
    if (claves.length) version = claves[0].replace('congelados-', '');
  } catch (e) { /* sin Cache API */ }
  document.querySelectorAll('.app-version').forEach((p) => {
    p.innerHTML = `Versión ${escapeHtml(version)} · <button type="button" class="link-btn">Actualizar app</button>`;
    p.querySelector('button').addEventListener('click', actualizarApp);
  });
}

async function actualizarApp() {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch (e) { console.error(e); }
  location.reload();
}

window.addEventListener('load', pintarVersionApp);

// ---------- Service worker (instalación como app) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
