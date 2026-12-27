// Configuración de la app. CLIENT_ID: ver README.md para cómo se crea.
const CONFIG = {
  // Client ID de OAuth 2.0 (tipo "Aplicación web") creado en Google Cloud Console.
  CLIENT_ID: '533970188000-bnae6dgrpvrb1d97gvmohm1k1rf0lb97.apps.googleusercontent.com',

  // Permisos que se piden al usuario: leer y escribir en Google Sheets (cualquier hoja suya),
  // más su nombre de perfil de Google (userinfo.profile/email) — se usa solo para rellenar
  // automáticamente el campo "Añadida por" con quien está conectado (ver anadidaPorField
  // más abajo y fetchCurrentUserName() en app.js). Añadido 2026-09-14: los usuarios que ya
  // habían iniciado sesión antes de este cambio verán una pantalla de consentimiento de
  // Google nueva la próxima vez que inicien sesión, para aceptar este permiso adicional.
  SCOPES: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
};

// Campos Si/No reutilizados en varios tableros.
const SI_NO = ['Si', 'No'];

// Campos genéricos "Añadida Por" / "Fecha añadida", reutilizados en Tareas,
// y Lista de Lectura. Son de solo lectura: NO
// aparecen en la ficha de alta/edición (openAddModal/openEditModal los
// saltan igual que los campos 'computed'/'fixed'), se rellenan SOLOS al
// crear el registro (nombre de la cuenta de Google conectada + fecha de
// hoy) y, en una edición posterior, conservan su valor original sin
// tocarlo — el submit handler de app.js distingue alta de edición para no
// sobrescribirlos. `col` se pasa aparte porque cada tablero tiene sus
// columnas ya usadas hasta una letra distinta.
function anadidaPorField(col) {
  return { key: 'anadidaPor', label: 'Añadida por', col, type: 'auto', compute: () => currentUserName };
}
function fechaAnadidaField(col) {
  return { key: 'fechaAnadida', label: 'Fecha añadida', col, type: 'auto', compute: () => fromDateInputValue(todayISO()) };
}

// Botón rápido "Cambiar ubicación" de Congelador y Despensa (ver moveItem y
// openMoveDialog en app.js): mueve unidades de un producto de una ubicación a
// la otra. `opciones` son las dos ubicaciones ({ value, label }; value es lo
// que se guarda en la hoja, ej. "Arcon"). Un producto es "el mismo" en la otra
// ubicación si coinciden descripción, categoría y tamaño: si ya existe esa fila
// se le suman las unidades; si no, se crea. Si se mueven todas las unidades y
// no existe en destino, basta con cambiar la ubicación de la fila.
function moverUbicacionAction(opciones) {
  return {
    label: 'Cambiar ubicación',
    variant: 'warn',
    hideWhen: (it) => parseNum(it.congelada) <= 0,
    move: {
      field: 'ubicacion',
      options: opciones,
      match: ['descripcion', 'categoria', 'tamano'],
      countKey: 'congelada',
      inKey: 'metida',
      outKey: 'sacada',
      dateInKey: 'fechaEntrada',
      dateOutKey: 'fechaSalida',
    },
  };
}

// "★★★☆☆" a partir de un número de estrellas.
function starsText(n) {
  n = Math.round(parseNum(n));
  return '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
}

// Filtros compartidos por los tableros de Family To Dos (Tareas).
// Una tarea "En Barbecho" desaparece del resto de filtros.
const TODO_FILTERS = [
  { label: 'Pendientes', match: (it) => it.enBarbecho !== 'Si' && it.iniciada !== 'Si' && it.realizada !== 'Si' },
  { label: 'Iniciadas', match: (it) => it.enBarbecho !== 'Si' && it.iniciada === 'Si' && it.realizada !== 'Si' },
  { label: 'Hechas', match: (it) => it.enBarbecho !== 'Si' && it.realizada === 'Si' },
  { label: 'En Barbecho', match: (it) => it.enBarbecho === 'Si' },
];

// Botones rápidos compartidos por los tableros de Family To Dos (Tareas).
const TODO_QUICK_ACTIONS = [
  {
    label: 'Iniciar',
    variant: 'success',
    hideWhen: (it) => it.iniciada === 'Si',
    apply: (values) => {
      values.iniciada = 'Si';
      values.fechaInicio = todayISO();
    },
  },
  {
    label: 'Terminado',
    variant: 'primary',
    hideWhen: (it) => it.realizada === 'Si',
    apply: (values) => {
      values.realizada = 'Si';
      values.fechaFin = todayISO();
      // Regla del usuario: si Realizada = Si, el % de realización pasa a 100.
      values.porcentajeRealizacion = 100;
    },
  },
  {
    label: 'Postponer',
    variant: 'warn',
    hideWhen: (it) => it.enBarbecho === 'Si',
    apply: (values) => {
      values.enBarbecho = 'Si';
    },
  },
];

// ---------------------------------------------------------------------------
// ANIMALES: hoja con una pestaña "{Año} - GASTOS" y "{Año} - POBLACION" por
// cada año. El módulo usa un "árbol" de navegación (Año → Gastos/Población →
// Resumen/Detalle) en vez de la lista plana de tableros que usan los demás.
// ---------------------------------------------------------------------------
const ANIMALES_SPREADSHEET_ID = '1sUIJEddbucc5SyYfwnrNulOxL2I6fRI5GINo3uYSD84';
const ANIMALES_YEARS = [2026, 2025];

// Hoja de referencia de los animales (pestaña "IMAGENES" en la misma hoja de
// cálculo de Animales, no por año): columna A el nombre del animal, B un
// enlace a su foto, C su UGM unitario y D su especie. Se usa desde
// `photoLookup` en Población → Detalle para mostrar la foto de cada animal
// (ver fetchPhotoLookup/driveImageUrl en app.js) y desde `speciesLookup` para
// los desplegables Especie/Animal y el cálculo del UGM de cada combinación
// Animal + Especie.
const animalesImagenesBoard = {
  sheetName: 'IMAGENES',
  titleField: 'nombre',
  fields: [
    { key: 'nombre', col: 'A' },
    { key: 'imagen', col: 'B' },
    { key: 'ugm', col: 'C' },
    { key: 'especie', col: 'D' },
  ],
};
// Clave compuesta Animal + Especie para localizar su fila en IMAGENES.
function animalEspecieKey(animal, especie) {
  return `${String(animal || '').trim()}|${String(especie || '').trim()}`;
}
const PLANTAS_SPREADSHEET_ID = '17yCW3G1Fj4cJU_akGp0VIEfg_XpF6J5udMKdS4nb_Mk';
const PLANTAS_YEARS = [2026];

// Hoja de referencia con las fotos (y una nota de época) de árboles y plantas
// de huerta (pestaña "imagenes" en la misma hoja de cálculo de Plantas, no
// por año). A diferencia de Animales, aquí árboles y plantas comparten UNA
// sola tabla: columna A Tipo ("Arbol"/"Planta"), B Elemento (nombre), C URL
// (foto), D Época Siembra/Poda (texto libre). Se filtra por Tipo (fixedFilter)
// para que cada tablero (Árboles / Huerta → Detalle) solo vea sus propias
// filas al buscar por nombre.
const plantasImagenesArbolesBoard = {
  sheetName: 'imagenes',
  titleField: 'elemento',
  fixedFilter: { field: 'tipo', value: 'Arbol' },
  fields: [
    { key: 'tipo', col: 'A' },
    { key: 'elemento', col: 'B' },
    { key: 'imagen', col: 'C' },
    { key: 'epoca', col: 'D' },
  ],
};
const plantasImagenesHuertaBoard = {
  sheetName: 'imagenes',
  titleField: 'elemento',
  fixedFilter: { field: 'tipo', value: 'Planta' },
  fields: [
    { key: 'tipo', col: 'A' },
    { key: 'elemento', col: 'B' },
    { key: 'imagen', col: 'C' },
    { key: 'epoca', col: 'D' },
  ],
};
const ALMACEN_PRECIOS_SPREADSHEET_ID = '1yKc2UlePpejKCC1bQWftuCBPaXWfRYbpOQRyvt_001k';

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function mesDe(it) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((it.fecha || '').trim());
  return m ? m[2].padStart(2, '0') : '';
}

function buildAnimalYear(year) {
  const gastosSheet = `${year} - GASTOS`;
  const poblacionSheet = `${year} - POBLACION`;
  return {
    type: 'picker',
    title: String(year),
    icon: '📅',
    items: [
      {
        type: 'picker',
        title: 'Gastos',
        icon: '💰',
        items: [
          {
            id: `gastos-resumen-${year}`,
            kind: 'resumen',
            sheetName: gastosSheet,
            title: 'Resumen',
            titleField: 'animal',
            groupField: 'animal',
            subGroupField: 'tipo',
            aggregates: [
              { key: 'importe', op: 'sum', label: 'Importe', format: 'euro' },
              { key: 'fecha', op: 'max', label: 'Última fecha', type: 'date' },
            ],
            fields: [
              { key: 'animal', col: 'A' },
              { key: 'tipo', col: 'B' },
              { key: 'importe', col: 'G' },
              { key: 'fecha', col: 'H' },
            ],
          },
          {
            id: `gastos-detalle-${year}`,
            sheetName: gastosSheet,
            title: 'Detalle',
            titleField: 'producto',
            subtitleFields: ['animal', 'tipo'],
            badge: { key: 'importe', label: '', format: 'euro' },
            searchFields: ['producto'],
            sort: { field: 'fecha', type: 'date', dir: 'desc' },
            facetFilters: [
              { key: 'mes', label: 'Mes', value: mesDe, optionLabel: (v) => MONTH_NAMES[Number(v) - 1] || v },
              { key: 'tipo', label: 'Tipo', value: (it) => it.tipo },
              { key: 'animal', label: 'Animal', value: (it) => it.animal },
            ],
            // "Lugar de compra" y "Peso" son columnas nuevas en la hoja (insertadas antes de
            // Producto y Cantidad respectivamente); solo aparecen en el formulario de alta/edición,
            // no se usan para agrupar, filtrar ni en la tarjeta de la lista.
            fields: [
              { key: 'animal', label: 'Animal', col: 'A', type: 'text', required: true, list: ['AVES', 'PERRA'] },
              { key: 'tipo', label: 'Tipo', col: 'B', type: 'text', required: true, list: ['ALIMENTACION', 'LIMPIEZA', 'VETERINARIO'] },
              { key: 'lugarCompra', label: 'Lugar de compra', col: 'C', type: 'text' },
              { key: 'producto', label: 'Producto', col: 'D', type: 'text', required: true },
              { key: 'peso', label: 'Peso', col: 'E', type: 'number', step: '0.01' },
              { key: 'cantidad', label: 'Cantidad', col: 'F', type: 'number', default: 1 },
              { key: 'importe', label: 'Importe (€)', col: 'G', type: 'number', step: '0.01', required: true },
              { key: 'fecha', label: 'Fecha', col: 'H', type: 'date', default: 'today' },
            ],
          },
        ],
      },
      buildPoblacionPicker(year, poblacionSheet),
    ],
  };
}

function buildPoblacionPicker(year, poblacionSheet) {
  const resumenBoard = {
    id: `poblacion-resumen-${year}`,
    kind: 'resumen',
    sheetName: poblacionSheet,
    title: 'Resumen',
    titleField: 'especie',
    groupField: 'especie',
    subGroupField: 'animales',
    groupBadge: { key: 'totalUgm', label: 'UGM total' },
    aggregates: [
      { key: 'cantidad', op: 'sum', label: 'Cantidad', decimals: 0 },
      { key: 'totalUgm', op: 'sum', label: 'UGM total', decimals: 3 },
      { key: 'fechaRevision', op: 'max', label: 'Última revisión', type: 'date' },
    ],
    fields: [
      { key: 'especie', col: 'A' },
      { key: 'animales', col: 'B' },
      { key: 'cantidad', col: 'C' },
      { key: 'totalUgm', col: 'E' },
      { key: 'fechaRevision', col: 'H' },
    ],
  };
  return {
    type: 'picker',
    title: 'Población',
    icon: '🐔',
    statBadge: { board: resumenBoard, key: 'totalUgm', op: 'sum', label: 'UGM total', decimals: 3 },
    items: [
      resumenBoard,
      {
            id: `poblacion-detalle-${year}`,
            sheetName: poblacionSheet,
            title: 'Detalle',
            titleField: 'animales',
            subtitleFields: ['especie', 'fechaRevision'],
            badge: { key: 'cantidad', label: 'cant.' },
            searchFields: ['animales', 'especie'],
            sort: { field: 'fechaRevision', type: 'date', dir: 'desc' },
            facetFilters: [
              { key: 'especie', label: 'Especie', value: (it) => it.especie },
            ],
            cardClass: (it) => hashClass(it.especie),
            // Los desplegables Especie y Animal se nutren de las columnas D y A de la
            // pestaña IMAGENES; el UGM sale de la fila de IMAGENES con esa misma
            // combinación Animal + Especie.
            speciesLookup: { board: animalesImagenesBoard, keyFn: (r) => animalEspecieKey(r.nombre, r.especie) },
            selectFromLookup: [
              { fieldKey: 'especie', valueField: 'especie' },
              // El combo Animal solo ofrece los animales de la Especie elegida.
              { fieldKey: 'animales', valueField: 'nombre', filterBy: { fieldKey: 'especie', lookupField: 'especie' } },
            ],
            // Foto del animal: se busca en la pestaña IMAGENES por nombre (columna
            // "Animal" de esta hoja == columna "nombre" de IMAGENES).
            photoLookup: { board: animalesImagenesBoard, keyField: 'nombre', matchField: 'animales' },
            autoCalc: [
              {
                // UGM = Cantidad × UGM unitario (columna C de IMAGENES) de esa
                // combinación Animal + Especie. Si no existe la combinación, se vacía.
                targetKey: 'ugm',
                dependsOn: ['especie', 'animales', 'cantidad'],
                clearWhenEmpty: true,
                compute: (values, lookup) => {
                  const row = lookupValue(lookup, animalEspecieKey(values.animales, values.especie));
                  if (!row || !row.ugm) return '';
                  return Math.round(parseNum(values.cantidad) * parseNum(row.ugm) * 1000) / 1000;
                },
              },
            ],
            fields: [
              { key: 'especie', label: 'Especie', col: 'A', type: 'text', required: true, list: ['PERRO', 'PAJARO', 'OCA', 'PATO', 'GALLINA'] },
              { key: 'animales', label: 'Animal', col: 'B', type: 'text', required: true },
              { key: 'cantidad', label: 'Cantidad', col: 'C', type: 'number', default: 1 },
              { key: 'ugm', label: 'UGM', col: 'D', type: 'number', step: '0.001' },
              { key: 'totalUgm', label: 'UGM total', col: 'E', type: 'computed', compute: (v) => parseNum(v.ugm) },
              { key: 'precio', label: 'Precio', col: 'F', type: 'number', step: '0.01' },
              { key: 'totalPrecio', label: 'Total precio', col: 'G', type: 'computed', compute: (v) => parseNum(v.cantidad) * parseNum(v.precio) },
              { key: 'fechaRevision', label: 'Fecha revisión', col: 'H', type: 'date', default: 'today' },
            ],
          },
        ],
      };
}

function buildAnimalesModule() {
  return {
    id: 'animales',
    title: 'Animales',
    subtitle: 'Gastos y población por año',
    icon: '🐾',
    spreadsheetId: ANIMALES_SPREADSHEET_ID,
    tree: ANIMALES_YEARS.map(buildAnimalYear),
  };
}

// Tablero de una pestaña del módulo Visitas (una por región: Cantabria, Rioja…).
// Todas las pestañas comparten columnas A-M, así que solo cambian id y sheetName.
// Visitada = Si/No (las visitadas se muestran con el fondo de "terminado").
function buildBodegasBoard(id, sheetName) {
  return {
    id, sheetName, title: sheetName,
    titleField: 'nombre', subtitleFields: ['ubicacion', 'igp'],
    badge: { key: 'valoracionVisita', label: 'visita' },
    searchFields: ['nombre', 'ubicacion', 'igp', 'vinos'],
    sort: { field: 'nombre', type: 'text', dir: 'asc' },
    filters: [
      { label: 'Todas' },
      { label: 'Pendientes', match: (it) => it.visitada !== 'Si' },
      { label: 'Visitadas', match: (it) => it.visitada === 'Si' },
    ],
    cardClass: (it) => (it.visitada === 'Si' ? 'finished' : ''),
    facetFilters: [
      { key: 'igp', label: 'IGP', value: (it) => it.igp },
      { key: 'enoturismo', label: 'Enoturismo', value: (it) => it.enoturismo },
    ],
    // Teléfono, Email, Precio y Vinos pueden tener varias líneas.
    fields: [
      { key: 'nombre', label: 'Nombre bodega', col: 'A', type: 'text', required: true },
      { key: 'igp', label: 'IGP', col: 'B', type: 'text' },
      { key: 'url', label: 'URL', col: 'C', type: 'url' },
      { key: 'ubicacion', label: 'Ubicación', col: 'D', type: 'text' },
      { key: 'telefono', label: 'Teléfono', col: 'L', type: 'textarea', rows: 3 },
      { key: 'email', label: 'Email', col: 'M', type: 'textarea', rows: 3 },
      { key: 'vinos', label: 'Vinos', col: 'E', type: 'textarea', rows: 5 },
      { key: 'enoturismo', label: 'Enoturismo / Cata pública', col: 'F', type: 'select', options: ['Si', 'No', 'Sin Confirmar'], default: 'Sin Confirmar' },
      { key: 'precio', label: 'Precio', col: 'G', type: 'textarea', rows: 3, placeholder: 'Ej. 30 - visita + cata + pinchos' },
      { key: 'visitada', label: 'Visitada', col: 'H', type: 'select', options: SI_NO, default: 'No' },
      { key: 'fechaVisita', label: 'Fecha visita', col: 'I', type: 'date' },
      { key: 'valoracionVisita', label: 'Valoración visita (0-10)', col: 'J', type: 'number', step: '0.5', min: 0, max: 10 },
      { key: 'valoracionVinos', label: 'Valoración vinos (0-10)', col: 'K', type: 'number', step: '0.5', min: 0, max: 10 },
    ],
  };
}

// ---------------------------------------------------------------------------
// MÓDULOS: cada uno es una hoja de cálculo. Cada módulo tiene uno o varios
// "tableros" (pestañas de esa hoja), que pueden tener columnas distintas.
// ---------------------------------------------------------------------------
const MODULES = [
  {
    id: 'congelados',
    title: 'Congelador',
    subtitle: 'Inventario de nevera y arcón',
    icon: '🧊',
    spreadsheetId: '1xtBrpzA9EaLztJ7-KR_XmyfxuywBK_Uf5xFxd1Usijk',
    boards: [
      {
        // Vista de solo lectura: lista de productos (con unidades > 0) agrupados
        // por descripción; al tocar uno se ve el desglose por tamaño/ubicación.
        id: 'resumen',
        kind: 'resumen',
        sheetName: 'Contenido',
        title: 'Resumen',
        titleField: 'descripcion',
        // Igual que en Detalles: el desplegable de Categoría se combina con la
        // búsqueda por texto del resumen.
        facetFilters: [
          { key: 'categoria', label: 'Categoría', value: (it) => it.categoria },
        ],
        fields: [
          { key: 'descripcion', col: 'A' },
          { key: 'categoria', col: 'B' },
          { key: 'ubicacion', col: 'C' },
          { key: 'tamano', col: 'D' },
          { key: 'congelada', col: 'G' },
        ],
      },
      {
        id: 'contenido',
        sheetName: 'Contenido',
        title: 'Detalles',
        titleField: 'descripcion',
        subtitleFields: ['ubicacion', 'tamano'],
        badge: { key: 'congelada', label: 'uds' },
        searchFields: ['descripcion'],
        sort: { field: 'descripcion', type: 'text', dir: 'asc' },
        filters: [
          { label: 'Todos', match: (it) => parseNum(it.congelada) > 0 },
          { label: 'Nevera', match: (it) => it.ubicacion === 'Nevera' && parseNum(it.congelada) > 0 },
          { label: 'Arcón', match: (it) => it.ubicacion === 'Arcon' && parseNum(it.congelada) > 0 },
          { label: 'Consumidos', match: (it) => parseNum(it.congelada) <= 0 },
        ],
        // Categoría se puede combinar con el filtro de arriba (Nevera/Arcón/...):
        // el desplegable de faceta y el chip de filtro se aplican a la vez.
        facetFilters: [
          { key: 'categoria', label: 'Categoría', value: (it) => it.categoria },
        ],
        cardClass: (it) => (it.ubicacion === 'Nevera' ? 'nevera' : it.ubicacion === 'Arcon' ? 'arcon' : ''),
        quickActions: [
          {
            label: 'Sacar',
            variant: 'danger',
            hideWhen: (it) => parseNum(it.congelada) <= 0,
            apply: (values) => {
              values.sacada = String(parseNum(values.sacada) + 1);
              values.fechaSalida = todayISO();
            },
          },
          {
            label: 'Añadir',
            variant: 'primary',
            apply: (values) => {
              values.metida = String(parseNum(values.metida) + 1);
              values.fechaEntrada = todayISO();
            },
          },
          moverUbicacionAction([{ value: 'Nevera', label: 'Nevera' }, { value: 'Arcon', label: 'Arcón' }]),
        ],
        // Categoría se rellena como <select> con los valores de categoría que ya
        // existan entre los productos cargados (sin lista fija en el código).
        speciesLookup: { fromItems: true, keyField: 'categoria' },
        selectFromLookup: { fieldKey: 'categoria' },
        fields: [
          { key: 'descripcion', label: 'Descripción', col: 'A', type: 'text', required: true, placeholder: 'Ej. Merluza' },
          { key: 'categoria', label: 'Categoría', col: 'B', type: 'text' },
          { key: 'ubicacion', label: 'Ubicación', col: 'C', type: 'select', options: ['Nevera', 'Arcon'], default: 'Nevera' },
          { key: 'tamano', label: 'Tamaño', col: 'D', type: 'text', placeholder: 'Ej. 500gr, Bolsa, Tupper…' },
          { key: 'metida', label: 'Cantidad metida', col: 'E', type: 'number', default: 1 },
          { key: 'sacada', label: 'Cantidad sacada', col: 'F', type: 'number', default: 0 },
          { key: 'congelada', label: 'Cantidad Congelada', col: 'G', type: 'computed', compute: (v) => parseNum(v.metida) - parseNum(v.sacada) },
          { key: 'fechaEntrada', label: 'Fecha última entrada', col: 'H', type: 'date', default: 'today' },
          { key: 'fechaSalida', label: 'Fecha última salida', col: 'I', type: 'date' },
          anadidaPorField('J'),
          fechaAnadidaField('K'),
        ],
      },
    ],
  },

  {
    // Módulo idéntico a Congelador (mismo tablero/pestaña "Contenido", mismas
    // columnas y quickActions), apuntando a una hoja de cálculo distinta —
    // solo cambian título/icono y las opciones de Ubicación (Cocina/Despensa
    // en vez de Nevera/Arcón). El color de cada tarjeta según Ubicación se
    // saca con hashClass() (determinista, sin CSS nuevo) en vez de la lista
    // fija Nevera/Arcón que usa Congelador.
    id: 'despensa',
    title: 'Despensa',
    subtitle: 'Inventario de cocina y despensa',
    icon: '🥫',
    spreadsheetId: '1qou9QSuawQoGHrXZa0SPQQRtk1SRny46dWv5CwxNFxY',
    boards: [
      {
        id: 'resumen',
        kind: 'resumen',
        sheetName: 'Contenido',
        title: 'Resumen',
        titleField: 'descripcion',
        facetFilters: [
          { key: 'categoria', label: 'Categoría', value: (it) => it.categoria },
        ],
        fields: [
          { key: 'descripcion', col: 'A' },
          { key: 'categoria', col: 'B' },
          { key: 'ubicacion', col: 'C' },
          { key: 'tamano', col: 'D' },
          { key: 'congelada', col: 'G' },
        ],
      },
      {
        id: 'contenido',
        sheetName: 'Contenido',
        title: 'Detalles',
        titleField: 'descripcion',
        subtitleFields: ['ubicacion', 'tamano'],
        badge: { key: 'congelada', label: 'uds' },
        searchFields: ['descripcion'],
        sort: { field: 'descripcion', type: 'text', dir: 'asc' },
        filters: [
          { label: 'Todos', match: (it) => parseNum(it.congelada) > 0 },
          { label: 'Cocina', match: (it) => it.ubicacion === 'Cocina' && parseNum(it.congelada) > 0 },
          { label: 'Despensa', match: (it) => it.ubicacion === 'Despensa' && parseNum(it.congelada) > 0 },
          { label: 'Consumidos', match: (it) => parseNum(it.congelada) <= 0 },
        ],
        facetFilters: [
          { key: 'categoria', label: 'Categoría', value: (it) => it.categoria },
        ],
        cardClass: (it) => hashClass(it.ubicacion),
        quickActions: [
          {
            label: 'Sacar',
            variant: 'danger',
            hideWhen: (it) => parseNum(it.congelada) <= 0,
            apply: (values) => {
              values.sacada = String(parseNum(values.sacada) + 1);
              values.fechaSalida = todayISO();
            },
          },
          {
            label: 'Añadir',
            variant: 'primary',
            apply: (values) => {
              values.metida = String(parseNum(values.metida) + 1);
              values.fechaEntrada = todayISO();
            },
          },
          moverUbicacionAction([{ value: 'Cocina', label: 'Cocina' }, { value: 'Despensa', label: 'Despensa' }]),
        ],
        speciesLookup: { fromItems: true, keyField: 'categoria' },
        selectFromLookup: { fieldKey: 'categoria' },
        fields: [
          { key: 'descripcion', label: 'Descripción', col: 'A', type: 'text', required: true, placeholder: 'Ej. Arroz' },
          { key: 'categoria', label: 'Categoría', col: 'B', type: 'text' },
          { key: 'ubicacion', label: 'Ubicación', col: 'C', type: 'select', options: ['Cocina', 'Despensa'], default: 'Cocina' },
          { key: 'tamano', label: 'Tamaño', col: 'D', type: 'text', placeholder: 'Ej. 500gr, Bolsa, Tupper…' },
          { key: 'metida', label: 'Cantidad metida', col: 'E', type: 'number', default: 1 },
          { key: 'sacada', label: 'Cantidad sacada', col: 'F', type: 'number', default: 0 },
          { key: 'congelada', label: 'Cantidad', col: 'G', type: 'computed', compute: (v) => parseNum(v.metida) - parseNum(v.sacada) },
          { key: 'fechaEntrada', label: 'Fecha última entrada', col: 'H', type: 'date', default: 'today' },
          { key: 'fechaSalida', label: 'Fecha última salida', col: 'I', type: 'date' },
          anadidaPorField('J'),
          fechaAnadidaField('K'),
        ],
      },
    ],
  },

  {
    id: 'familytodos',
    title: 'Tareas',
    subtitle: 'Tareas pendientes por casa',
    icon: '✅',
    spreadsheetId: '1KB6u9gM9iCF4vrX2bOn4QQIb9zVBISN0V6D07WZ1_Bg',
    boards: [
      {
        id: 'cabana', sheetName: 'Cabaña', title: 'Cabaña',
        titleField: 'tarea', subtitleFields: ['tipo'],
        badge: { key: 'prioridad', label: 'prio.' },
        doneField: 'realizada',
        searchFields: ['tarea', 'descripcion', 'tipo'],
        sort: { field: 'prioridad', type: 'number', dir: 'asc' },
        filters: TODO_FILTERS,
        filterCounts: true,
        quickActions: TODO_QUICK_ACTIONS,
        // Barra de progreso en la tarjeta del listado, solo para tareas iniciadas.
        progressBar: { key: 'porcentajeRealizacion', showWhen: (it) => it.iniciada === 'Si' },
        fields: [
          { key: 'prioridad', label: 'Prioridad (1 = más urgente)', col: 'A', type: 'number', default: 3 },
          { key: 'tarea', label: 'Tarea', col: 'B', type: 'text', required: true },
          { key: 'tipo', label: 'Tipo', col: 'C', type: 'text', placeholder: 'Ej. Construccion, Compra…', list: ['Construccion', 'Solicitud', 'Carpinteria', 'Compra', 'Electricidad', 'Burocratica', 'Pintar'] },
          { key: 'descripcion', label: 'Descripción', col: 'D', type: 'textarea' },
          { key: 'tiempoEstimado', label: 'Tiempo estimado (días)', col: 'E', type: 'number' },
          { key: 'costeEstimado', label: 'Coste estimado', col: 'F', type: 'number' },
          { key: 'fechaLimite', label: 'Fecha límite', col: 'G', type: 'date' },
          { key: 'iniciada', label: 'Iniciada', col: 'H', type: 'select', options: SI_NO, default: 'No' },
          { key: 'porcentajeRealizacion', label: '% Realización', col: 'I', type: 'number', min: 0, max: 100, default: 0 },
          { key: 'realizada', label: 'Realizada', col: 'J', type: 'select', options: SI_NO, default: 'No' },
          { key: 'fechaInicio', label: 'Fecha inicio', col: 'K', type: 'date' },
          { key: 'fechaFin', label: 'Fecha fin', col: 'L', type: 'date' },
          { key: 'enBarbecho', label: 'En barbecho', col: 'M', type: 'select', options: SI_NO, default: 'No' },
          { key: 'documento', label: 'Documentos', col: 'N', type: 'url', placeholder: 'Enlace de Google Drive' },
          anadidaPorField('O'),
          fechaAnadidaField('P'),
        ],
      },
      {
        id: 'cisneros', sheetName: 'Cisneros', title: 'Cisneros',
        titleField: 'tarea', subtitleFields: ['tipo'],
        badge: { key: 'prioridad', label: 'prio.' },
        doneField: 'realizada',
        searchFields: ['tarea', 'descripcion', 'tipo'],
        sort: { field: 'prioridad', type: 'number', dir: 'asc' },
        filters: TODO_FILTERS,
        filterCounts: true,
        quickActions: TODO_QUICK_ACTIONS,
        // Barra de progreso en la tarjeta del listado, solo para tareas iniciadas.
        progressBar: { key: 'porcentajeRealizacion', showWhen: (it) => it.iniciada === 'Si' },
        fields: [
          { key: 'prioridad', label: 'Prioridad (1 = más urgente)', col: 'A', type: 'number', default: 3 },
          { key: 'tarea', label: 'Tarea', col: 'B', type: 'text', required: true },
          { key: 'tipo', label: 'Tipo', col: 'C', type: 'text', placeholder: 'Ej. Pintar, Burocratica…' },
          { key: 'descripcion', label: 'Descripción', col: 'D', type: 'textarea' },
          { key: 'tiempoEstimado', label: 'Tiempo estimado (días)', col: 'E', type: 'number' },
          { key: 'costeEstimado', label: 'Coste estimado', col: 'F', type: 'number' },
          { key: 'fechaLimite', label: 'Fecha límite', col: 'G', type: 'date' },
          { key: 'iniciada', label: 'Iniciada', col: 'H', type: 'select', options: SI_NO, default: 'No' },
          { key: 'porcentajeRealizacion', label: '% Realización', col: 'I', type: 'number', min: 0, max: 100, default: 0 },
          { key: 'realizada', label: 'Realizada', col: 'J', type: 'select', options: SI_NO, default: 'No' },
          { key: 'fechaInicio', label: 'Fecha inicio', col: 'K', type: 'date' },
          { key: 'fechaFin', label: 'Fecha fin', col: 'L', type: 'date' },
          { key: 'enBarbecho', label: 'En barbecho', col: 'M', type: 'select', options: SI_NO, default: 'No' },
          { key: 'documento', label: 'Documentos', col: 'N', type: 'url', placeholder: 'Enlace de Google Drive' },
          anadidaPorField('O'),
          fechaAnadidaField('P'),
        ],
      },
      {
        id: 'clinica', sheetName: 'Clinica', title: 'Clínica',
        titleField: 'tarea', subtitleFields: ['tipo'],
        badge: { key: 'prioridad', label: 'prio.' },
        doneField: 'realizada',
        searchFields: ['tarea', 'descripcion', 'tipo'],
        sort: { field: 'prioridad', type: 'number', dir: 'asc' },
        filters: TODO_FILTERS,
        filterCounts: true,
        quickActions: TODO_QUICK_ACTIONS,
        // Barra de progreso en la tarjeta del listado, solo para tareas iniciadas.
        progressBar: { key: 'porcentajeRealizacion', showWhen: (it) => it.iniciada === 'Si' },
        fields: [
          { key: 'prioridad', label: 'Prioridad (1 = más urgente)', col: 'A', type: 'number', default: 3 },
          { key: 'tarea', label: 'Tarea', col: 'B', type: 'text', required: true },
          { key: 'tipo', label: 'Tipo', col: 'C', type: 'text', placeholder: 'Ej. Compra, Electricidad…' },
          { key: 'descripcion', label: 'Descripción', col: 'D', type: 'textarea' },
          { key: 'tiempoEstimado', label: 'Tiempo estimado (días)', col: 'E', type: 'number' },
          { key: 'costeEstimado', label: 'Coste estimado', col: 'F', type: 'number' },
          { key: 'fechaLimite', label: 'Fecha límite', col: 'G', type: 'date' },
          { key: 'iniciada', label: 'Iniciada', col: 'H', type: 'select', options: SI_NO, default: 'No' },
          { key: 'porcentajeRealizacion', label: '% Realización', col: 'I', type: 'number', min: 0, max: 100, default: 0 },
          { key: 'realizada', label: 'Realizada', col: 'J', type: 'select', options: SI_NO, default: 'No' },
          { key: 'fechaInicio', label: 'Fecha inicio', col: 'K', type: 'date' },
          { key: 'fechaFin', label: 'Fecha fin', col: 'L', type: 'date' },
          { key: 'enBarbecho', label: 'En barbecho', col: 'M', type: 'select', options: SI_NO, default: 'No' },
          { key: 'documento', label: 'Documentos', col: 'N', type: 'url', placeholder: 'Enlace de Google Drive' },
          anadidaPorField('O'),
          fechaAnadidaField('P'),
        ],
      },
      {
        id: 'general', sheetName: 'General', title: 'General',
        titleField: 'tarea', subtitleFields: ['tipo'],
        badge: { key: 'prioridad', label: 'prio.' },
        doneField: 'realizada',
        searchFields: ['tarea', 'descripcion', 'tipo'],
        sort: { field: 'prioridad', type: 'number', dir: 'asc' },
        filters: TODO_FILTERS,
        filterCounts: true,
        quickActions: TODO_QUICK_ACTIONS,
        // Barra de progreso en la tarjeta del listado, solo para tareas iniciadas.
        progressBar: { key: 'porcentajeRealizacion', showWhen: (it) => it.iniciada === 'Si' },
        fields: [
          { key: 'prioridad', label: 'Prioridad (1 = más urgente)', col: 'A', type: 'number', default: 3 },
          { key: 'tarea', label: 'Tarea', col: 'B', type: 'text', required: true },
          { key: 'tipo', label: 'Tipo', col: 'C', type: 'text' },
          { key: 'descripcion', label: 'Descripción', col: 'D', type: 'textarea' },
          { key: 'tiempoEstimado', label: 'Tiempo estimado (días)', col: 'E', type: 'number' },
          { key: 'costeEstimado', label: 'Coste estimado', col: 'F', type: 'number' },
          { key: 'fechaLimite', label: 'Fecha límite', col: 'G', type: 'date' },
          { key: 'iniciada', label: 'Iniciada', col: 'H', type: 'select', options: SI_NO, default: 'No' },
          { key: 'porcentajeRealizacion', label: '% Realización', col: 'I', type: 'number', min: 0, max: 100, default: 0 },
          { key: 'realizada', label: 'Realizada', col: 'J', type: 'select', options: SI_NO, default: 'No' },
          { key: 'fechaInicio', label: 'Fecha inicio', col: 'K', type: 'date' },
          { key: 'fechaFin', label: 'Fecha fin', col: 'L', type: 'date' },
          { key: 'enBarbecho', label: 'En barbecho', col: 'M', type: 'select', options: SI_NO, default: 'No' },
          { key: 'documento', label: 'Documentos', col: 'N', type: 'url', placeholder: 'Enlace de Google Drive' },
          anadidaPorField('O'),
          fechaAnadidaField('P'),
        ],
      },
    ],
  },

  {
    id: 'listalectura',
    title: 'Lista de Lectura',
    subtitle: 'Libros pendientes y leídos',
    icon: '📚',
    spreadsheetId: '1GptVxUE5TPgvo6bAMewT7yO_8UpPP9xTjSX7_pNVbYk',
    boards: [
      {
        id: 'hoja1', sheetName: 'Hoja 1', title: 'Lista de Lectura',
        titleField: 'libro', subtitleFields: ['autor'],
        badge: { key: 'interes', label: 'interés' },
        searchFields: ['libro', 'autor'],
        sort: { field: 'interes', type: 'number', dir: 'desc' },
        filters: [
          { label: 'Todos' },
          { label: 'Pendientes', match: (it) => !it.fechaLectura && it.iniciado !== 'Si' },
          { label: 'Leyendo', match: (it) => !it.fechaLectura && it.iniciado === 'Si' },
          { label: 'Leídos', match: (it) => !!it.fechaLectura },
        ],
        quickActions: [
          {
            label: 'Iniciar lectura', field: 'iniciado', value: 'Si', variant: 'success',
            hideWhen: (it) => it.iniciado === 'Si',
          },
          {
            label: 'Leído', field: 'fechaLectura', value: 'today', variant: 'primary',
            hideWhen: (it) => !!it.fechaLectura,
          },
        ],
        // Fondo de la tarjeta según el estado de lectura.
        cardClass: (it) => {
          if (it.fechaLectura) return 'finished';
          if (it.iniciado === 'Si') return 'reading';
          return '';
        },
        // Estrellas de valoración, solo se muestran en la tarjeta si hay valor.
        extraTags: (it) => (parseNum(it.valoracion) > 0 ? [starsText(it.valoracion)] : []),
        fields: [
          { key: 'libro', label: 'Libro', col: 'A', type: 'text', required: true },
          { key: 'tema', label: 'Tema', col: 'B', type: 'textarea' },
          { key: 'autor', label: 'Autor', col: 'C', type: 'text' },
          { key: 'interes', label: 'Interés (0-10)', col: 'D', type: 'number', step: '0.5', min: 0, max: 10 },
          { key: 'enBiblioteca', label: 'En biblioteca', col: 'E', type: 'select', options: SI_NO, default: 'No' },
          { key: 'enEbook', label: 'En ebook', col: 'F', type: 'select', options: SI_NO, default: 'No' },
          { key: 'iniciado', label: 'Iniciado', col: 'G', type: 'select', options: SI_NO, default: 'No' },
          { key: 'fechaLectura', label: 'Fecha de lectura', col: 'H', type: 'date' },
          { key: 'valoracion', label: 'Valoración', col: 'I', type: 'stars', max: 5 },
          anadidaPorField('J'),
          fechaAnadidaField('K'),
        ],
      },
    ],
  },

  // Visitas: bodegas para visitar (hoja "Visitas"), una pestaña por región. Al entrar
  // se elige la pestaña (Cantabria / Rioja); todas tienen las mismas columnas A-M.
  {
    id: 'visitas',
    title: 'Visitas',
    subtitle: 'Bodegas de Cantabria y Rioja',
    icon: '🍷',
    spreadsheetId: '176aUlIV12cUXxdRbn865AiLAi5V4Kv34SRCcnvYQNcE',
    boards: [
      buildBodegasBoard('bodegas-cantabria', 'Bodegas Cantabria'),
      buildBodegasBoard('bodegas-rioja', 'Bodegas Rioja'),
    ],
  },

  // Dónde comer: restaurantes recomendados (hoja "Donde Comer"). La única pestaña
  // de la hoja se llama "Bodegas Cantabria" (heredada de otra hoja): hay que usar
  // ese nombre exacto aunque no tenga que ver con el contenido.
  {
    id: 'dondecomer',
    title: 'Dónde comer',
    subtitle: 'Restaurantes y bares recomendados',
    icon: '🍴',
    spreadsheetId: '194-t9h9sgcFavaakbs9_NaLOFDdPC8i_uDJ2KuoM1wM',
    boards: [
      {
        id: 'restaurantes', sheetName: 'Restaurantes', title: 'Dónde comer',
        titleField: 'nombre', subtitleFields: ['provincia', 'ubicacion'],
        badge: { key: 'precio', label: '€' },
        searchFields: ['nombre', 'ubicacion', 'provincia', 'opinion'],
        sort: { field: 'nombre', type: 'text', dir: 'asc' },
        facetFilters: [
          { key: 'provincia', label: 'Provincia', value: (it) => it.provincia },
        ],
        fields: [
          { key: 'nombre', label: 'Nombre', col: 'A', type: 'text', required: true },
          { key: 'url', label: 'URL', col: 'B', type: 'url' },
          { key: 'ubicacion', label: 'Ubicación', col: 'C', type: 'textarea', rows: 2 },
          { key: 'provincia', label: 'Provincia', col: 'D', type: 'text' },
          { key: 'precio', label: 'Precio (€ por persona)', col: 'E', type: 'text', placeholder: 'Ej. 20-30' },
          { key: 'telefono', label: 'Teléfono', col: 'F', type: 'textarea', rows: 2 },
          { key: 'opinion', label: 'Opinión', col: 'G', type: 'textarea', rows: 4 },
        ],
      },
    ],
  },

  buildAnimalesModule(),

  buildIncubacionesModule(),

  buildPlantasModule(),

  buildAlmacenPreciosModule(),

  buildElectricidadElRellanoModule(),

  buildFontaneriaModule(),

  buildRecetasModule(),

  buildGuiasModule(),

  buildCabanaModule(),

  buildHuertoModule(),

  buildBarbasModule(),

  buildViajeModule({ id: 'viaje-navidades-2026', title: 'Navidades 2026', icon: '🎄', spreadsheetId: '13K4jkdbWr1Z8wKc1GQQjdPIt4A9yhOUdy1wlbZpIx3k' }),
];

// ---------------------------------------------------------------------------
// ALMACÉN PRECIOS: hoja "Listado" con los precios de productos de varias
// tiendas, todos en la misma pestaña (columna "Tienda" para distinguirlos).
// La app lee esa columna y genera un submódulo (tablero) por cada tienda que
// encuentre — si añades una tienda nueva en la hoja, aparece sola la próxima
// vez que abras el módulo, sin tocar este archivo.
// ---------------------------------------------------------------------------

// Campos de la hoja "Listado". Con `tiendaFija` construye los campos de un
// tablero de una tienda concreta (la columna Tienda queda fija a ese valor y
// no se muestra en el formulario); sin ella, se usan para detectar qué
// tiendas hay (recorrido inicial de toda la hoja).
function almacenPreciosFields(tiendaFija) {
  return [
    { key: 'tienda', label: 'Tienda', col: 'A', type: tiendaFija != null ? 'fixed' : 'text', value: tiendaFija },
    { key: 'producto', label: 'Producto', col: 'B', type: 'text', required: true },
    { key: 'peso', label: 'Peso', col: 'C', type: 'number', step: '0.01' },
    { key: 'importe', label: 'Importe (€)', col: 'D', type: 'number', step: '0.01', required: true },
    { key: 'medida', label: 'Medida', col: 'E', type: 'text' },
  ];
}

function buildAlmacenPreciosBoard(tienda) {
  return {
    id: `almacenprecios-${tienda}`,
    sheetName: 'Listado',
    title: tienda,
    titleField: 'producto',
    // Peso solo se muestra si esa fila lo tiene informado (subtitleFields ya
    // descarta los valores vacíos).
    subtitleFields: ['peso', 'medida'],
    badge: { key: 'importe', label: '', format: 'euro' },
    searchFields: ['producto'],
    sort: { field: 'producto', type: 'text', dir: 'asc' },
    // Solo se listan/editan filas de esta tienda; al guardar, la columna
    // Tienda se rellena sola con este valor (ver campo type: 'fixed' arriba).
    fixedFilter: { field: 'tienda', value: tienda },
    fields: almacenPreciosFields(tienda),
  };
}

function buildAlmacenPreciosModule() {
  return {
    id: 'almacenprecios',
    title: 'Almacén Precios',
    subtitle: 'Precios por tienda',
    icon: '🏷️',
    spreadsheetId: ALMACEN_PRECIOS_SPREADSHEET_ID,
    // Árbol dinámico: en vez de una lista fija de nodos (como los años de
    // Animales/Plantas), la app rellena esto al abrir el módulo, leyendo las
    // tiendas que haya en ese momento en la hoja.
    dynamicTree: {
      sheetName: 'Listado',
      groupField: 'tienda',
      fields: almacenPreciosFields(),
      buildBoard: buildAlmacenPreciosBoard,
    },
  };
}

function buildIncubacionesModule() {
  // Tabla de referencia (solo lectura): parámetros de incubación por especie.
  // La cabecera está en la fila 3 y hay una nota a pie de tabla en la fila 23.
  const informacionBoard = {
    id: 'informacion',
    sheetName: 'BBDD',
    title: 'Información',
    dataStartRow: 4,
    dataEndRow: 22,
    readOnly: true,
    titleField: 'especie',
    searchFields: ['especie'],
    sort: { field: 'especie', type: 'text', dir: 'asc' },
    extraTags: (it) => [`${it.periodoMin}-${it.periodoMax} días`, `${it.temp}°C`],
    fields: [
      { key: 'especie', label: 'Especie', col: 'A', type: 'text' },
      { key: 'periodoMin', label: 'Periodo incub. mín. (días)', col: 'B', type: 'number' },
      { key: 'periodoMax', label: 'Periodo incub. máx. (días)', col: 'C', type: 'number' },
      { key: 'temp', label: 'Temperatura (°C)', col: 'D', type: 'text' },
      { key: 'humedad', label: 'Humedad', col: 'E', type: 'text' },
      { key: 'noVuelta', label: 'No dar vuelta después del día', col: 'F', type: 'number' },
      { key: 'humedadUlt3', label: 'Humedad últimos 3 días', col: 'G', type: 'text' },
      { key: 'ventilacion', label: 'Ventilación totalmente abierta', col: 'H', type: 'text' },
    ],
  };

  const registroBoard = {
    // Registro editable de incubaciones en curso o realizadas.
    // La cabecera está en la fila 2 (fila 1 vacía).
    id: 'registro',
    sheetName: 'Registro Incubaciones',
    title: 'Registro Incubaciones',
    dataStartRow: 3,
    titleField: 'especie',
    subtitleFields: ['tipoIncubacion'],
    extraTags: (it) => [
      it.fechaInicio ? `Inicio: ${it.fechaInicio}` : null,
      it.eclosionMax ? `Fin: ${it.eclosionMax}` : null,
    ].filter(Boolean),
    badge: { key: 'resultado', label: 'result.' },
    searchFields: ['especie'],
    sort: { field: 'fechaInicio', type: 'date', dir: 'desc' },
    filters: [
      { label: 'En curso', match: (it) => !it.resultado },
      { label: 'Finalizadas', match: (it) => !!it.resultado },
    ],
    // Naranja si está en curso (sin resultado) y quedan 7 días o menos para la eclosión.
    cardClass: (it) => {
      if (it.resultado) return '';
      const d = daysUntil(it.eclosionMax);
      return d != null && d <= 7 ? 'warn' : '';
    },
    // El campo Especie se rellena como <select> con las especies de Información.
    speciesLookup: { board: informacionBoard, keyField: 'especie' },
    selectFromLookup: { fieldKey: 'especie' },
    // Quitar giro y Eclosión máx. se recalculan al elegir Especie o Fecha inicio,
    // usando los datos de esa especie en Información.
    autoCalc: [
      {
        targetKey: 'quitarGiro',
        dependsOn: ['especie', 'fechaInicio'],
        compute: (values, lookup) => {
          const sp = lookupValue(lookup, values.especie);
          if (!sp || !values.fechaInicio) return '';
          return addDaysISO(values.fechaInicio, sp.noVuelta);
        },
      },
      {
        targetKey: 'eclosionMax',
        dependsOn: ['especie', 'fechaInicio'],
        compute: (values, lookup) => {
          const sp = lookupValue(lookup, values.especie);
          if (!sp || !values.fechaInicio) return '';
          return addDaysISO(values.fechaInicio, sp.periodoMax);
        },
      },
    ],
    fields: [
      { key: 'especie', label: 'Especie', col: 'A', type: 'text', required: true },
      { key: 'tipoIncubacion', label: 'Tipo incubación', col: 'B', type: 'select', options: ['Incubadora', 'Natural'], default: 'Incubadora' },
      { key: 'huevos', label: 'Huevos', col: 'C', type: 'number', default: 1 },
      { key: 'fechaInicio', label: 'Fecha inicio', col: 'D', type: 'date', default: 'today' },
      { key: 'quitarGiro', label: 'Quitar giro', col: 'E', type: 'date' },
      { key: 'eclosionMax', label: 'Eclosión máx.', col: 'F', type: 'date' },
      { key: 'resultado', label: 'Resultado (huevos eclosionados)', col: 'G', type: 'number' },
    ],
  };

  return {
    id: 'incubaciones',
    title: 'Incubaciones',
    subtitle: 'Tabla de referencia y registro de incubaciones',
    icon: '🥚',
    spreadsheetId: '1i7ZyxM4B8cRzhOnEX_5g0uJ2mDPHNY-xt_SHaKd8_zs',
    boards: [informacionBoard, registroBoard],
  };
}

// ---------------------------------------------------------------------------
// PLANTAS: hoja con pestañas "{Año} - Huerta", "{Año} - Arboles" y
// "{Año} - Productos" por cada año. Igual que Animales, el Año es el primer
// nivel; dentro, tres tableros planos (sin Resumen).
// ---------------------------------------------------------------------------

function buildPlantasYear(year) {
  const huertaSheet = `${year} - Huerta`;
  const arbolesSheet = `${year} - Arboles`;
  const productosSheet = `${year} - Productos`;

  const arbolesBoard = {
    id: `arboles-${year}`,
    sheetName: arbolesSheet,
    title: 'Árboles',
    titleField: 'arbol',
    subtitleFields: ['obtencion'],
    badge: { key: 'cantidad', label: 'cant.' },
    searchFields: ['arbol', 'obtencion'],
    sort: { field: 'fechaPlantacion', type: 'date', dir: 'desc' },
    // Foto + época de poda: se buscan en la pestaña "imagenes" por nombre
    // (columna "Árbol" de esta hoja == columna "Elemento" de imagenes, con Tipo="Arbol").
    photoLookup: { board: plantasImagenesArbolesBoard, keyField: 'elemento', matchField: 'arbol', extraField: { key: 'epoca', label: 'Poda' } },
    fields: [
      { key: 'obtencion', label: 'Obtención', col: 'A', type: 'text', required: true, placeholder: 'Ej. Comprado, Regalo…' },
      { key: 'arbol', label: 'Árbol', col: 'B', type: 'text', required: true },
      { key: 'precio', label: 'Precio', col: 'C', type: 'number', step: '0.01', default: 0 },
      { key: 'cantidad', label: 'Cantidad', col: 'D', type: 'number', default: 1 },
      { key: 'fechaCompra', label: 'Fecha compra', col: 'E', type: 'date', default: 'today' },
      { key: 'fechaPlantacion', label: 'Fecha plantación', col: 'F', type: 'date', default: 'today' },
      { key: 'sobreviven', label: 'Sobreviven', col: 'G', type: 'number' },
    ],
  };
  // Árboles no tiene columna de importe total en la hoja: se calcula como Precio × Cantidad.
  arbolesBoard.statBadge = {
    board: arbolesBoard,
    compute: (it) => parseNum(it.precio) * parseNum(it.cantidad),
    op: 'sum',
    label: 'Importe total',
    format: 'euro',
  };

  // --- Productos: Resumen (agrupado por Tipo Producto → Producto) + Detalle ---
  const productosDetalleBoard = {
    id: `productos-detalle-${year}`,
    sheetName: productosSheet,
    title: 'Detalle',
    dataStartRow: 4,
    titleField: 'producto',
    subtitleFields: ['tipoProducto', 'lugarCompra'],
    badge: { key: 'total', label: '', format: 'euro' },
    searchFields: ['producto', 'lugarCompra'],
    sort: { field: 'fecha', type: 'date', dir: 'desc' },
    fields: [
      { key: 'lugarCompra', label: 'Lugar de compra', col: 'A', type: 'text', required: true },
      { key: 'tipoProducto', label: 'Tipo producto', col: 'B', type: 'text', required: true, list: ['Insecticida', 'Herbicida', 'Abono'] },
      { key: 'producto', label: 'Producto', col: 'C', type: 'text', required: true },
      { key: 'precioUnitario', label: 'Precio unitario (€)', col: 'D', type: 'number', step: '0.0001', required: true },
      { key: 'cantidad', label: 'Cantidad', col: 'E', type: 'number', default: 1 },
      { key: 'total', label: 'Total', col: 'F', type: 'computed', compute: (v) => parseNum(v.precioUnitario) * parseNum(v.cantidad) },
      { key: 'fecha', label: 'Fecha', col: 'G', type: 'date', default: 'today' },
    ],
  };
  const productosResumenBoard = {
    id: `productos-resumen-${year}`,
    kind: 'resumen',
    sheetName: productosSheet,
    title: 'Resumen',
    dataStartRow: 4,
    titleField: 'tipoProducto',
    groupField: 'tipoProducto',
    subGroupField: 'producto',
    groupBadge: { key: 'total', label: '', format: 'euro' },
    groupTags: (g) => [`Última compra: ${g.totals.fecha || '—'}`],
    aggregates: [
      { key: 'total', op: 'sum', label: 'Total', format: 'euro' },
      { key: 'cantidad', op: 'sum', label: 'Cantidad', decimals: 0 },
      { key: 'fecha', op: 'max', label: 'Última compra', type: 'date' },
    ],
    fields: [
      { key: 'tipoProducto', col: 'B' },
      { key: 'producto', col: 'C' },
      { key: 'cantidad', col: 'E' },
      { key: 'total', col: 'F' },
      { key: 'fecha', col: 'G' },
    ],
  };
  const productosPicker = {
    type: 'picker',
    title: 'Productos',
    icon: '🧺',
    statBadge: { board: productosDetalleBoard, key: 'total', op: 'sum', label: 'Importe total', format: 'euro' },
    items: [productosResumenBoard, productosDetalleBoard],
  };

  // --- Huerta: Resumen (agrupado por Planta) + Detalle ---
  const huertaLookupBoard = {
    sheetName: huertaSheet,
    titleField: 'planta',
    fields: [
      { key: 'proveedor', col: 'J' },
      { key: 'planta', col: 'K' },
      { key: 'precioCiento', col: 'L' },
      { key: 'precioUnidad', col: 'M' },
    ],
  };
  const huertaDetalleBoard = {
    id: `huerta-detalle-${year}`,
    sheetName: huertaSheet,
    title: 'Detalle',
    titleField: 'planta',
    subtitleFields: ['lugarCompra'],
    badge: { key: 'importe', label: '', format: 'euro' },
    searchFields: ['planta', 'lugarCompra'],
    sort: { field: 'fecha', type: 'date', dir: 'desc' },
    // El Importe Unitario y el Lugar de compra se rellenan desde la tabla de
    // precios de la propia hoja (columnas J a M: Proveedor, Planta, Precio Ciento, Precio Unidad).
    speciesLookup: { board: huertaLookupBoard, keyField: 'planta' },
    // Foto + época de siembra: se buscan en la pestaña "imagenes" por nombre
    // (columna "Planta" de esta hoja == columna "Elemento" de imagenes, con Tipo="Planta").
    photoLookup: { board: plantasImagenesHuertaBoard, keyField: 'elemento', matchField: 'planta', extraField: { key: 'epoca', label: 'Siembra' } },
    selectFromLookup: [
      { fieldKey: 'planta' },
      { fieldKey: 'lugarCompra', valueField: 'proveedor' },
    ],
    autoCalc: [
      {
        targetKey: 'importeUnitario',
        dependsOn: ['planta'],
        compute: (values, lookup) => {
          const sp = lookupValue(lookup, values.planta);
          return sp && sp.precioUnidad ? String(parseNum(sp.precioUnidad)) : '';
        },
      },
    ],
    fields: [
      { key: 'lugarCompra', label: 'Lugar de compra', col: 'A', type: 'text', required: true },
      { key: 'planta', label: 'Planta', col: 'B', type: 'text', required: true },
      { key: 'importeUnitario', label: 'Importe unitario (€)', col: 'C', type: 'number', step: '0.0001' },
      { key: 'cantidadCompra', label: 'Cantidad', col: 'D', type: 'number', default: 1 },
      { key: 'importe', label: 'Importe', col: 'E', type: 'computed', compute: (v) => parseNum(v.importeUnitario) * parseNum(v.cantidadCompra) },
      { key: 'fecha', label: 'Fecha compra', col: 'F', type: 'date', default: 'today' },
    ],
  };
  const huertaResumenBoard = {
    id: `huerta-resumen-${year}`,
    kind: 'resumen',
    sheetName: huertaSheet,
    title: 'Resumen',
    titleField: 'planta',
    groupField: 'planta',
    groupBadge: { key: 'importe', label: '', format: 'euro' },
    groupTags: (g) => [
      `Cantidad: ${formatAggValue(g.totals.cantidadCompra, { decimals: 0 })}`,
      `Última compra: ${g.totals.fecha || '—'}`,
    ],
    // Foto + época de siembra: igual que en Huerta → Detalle, buscadas en la
    // pestaña "imagenes" por nombre de planta (el nombre del grupo == "planta").
    photoLookup: { board: plantasImagenesHuertaBoard, keyField: 'elemento', matchField: 'planta', extraField: { key: 'epoca', label: 'Siembra' } },
    // Filtro por época: combo con las 4 estaciones fijas; se queda un grupo si
    // ALGUNA de sus filas tiene una planta cuyo texto de Siembra contiene la
    // palabra elegida (comparación por subcadena, sin distinguir mayúsculas).
    containsFilters: [
      {
        key: 'siembra',
        label: 'Época siembra',
        options: ['PRIMAVERA', 'VERANO', 'OTOÑO', 'INVIERNO'],
        value: (it) => {
          const m = lookupValue(photoMap, it.planta);
          return m ? m.epoca : '';
        },
      },
    ],
    aggregates: [
      { key: 'importe', op: 'sum', label: 'Importe', format: 'euro' },
      { key: 'cantidadCompra', op: 'sum', label: 'Cantidad', decimals: 0 },
      { key: 'fecha', op: 'max', label: 'Última compra', type: 'date' },
    ],
    fields: [
      { key: 'planta', col: 'B' },
      { key: 'cantidadCompra', col: 'D' },
      { key: 'importe', col: 'E' },
      { key: 'fecha', col: 'F' },
    ],
  };
  const huertaPicker = {
    type: 'picker',
    title: 'Huerta',
    icon: '🥕',
    statBadge: { board: huertaDetalleBoard, key: 'importe', op: 'sum', label: 'Importe total', format: 'euro' },
    items: [huertaResumenBoard, huertaDetalleBoard],
  };

  return {
    type: 'picker',
    title: String(year),
    icon: '📅',
    items: [productosPicker, arbolesBoard, huertaPicker],
  };
}

function buildPlantasModule() {
  return {
    id: 'plantas',
    title: 'Plantas',
    subtitle: 'Huerta, árboles y productos por año',
    icon: '🌱',
    spreadsheetId: PLANTAS_SPREADSHEET_ID,
    tree: PLANTAS_YEARS.map(buildPlantasYear),
  };
}

// ---------------------------------------------------------------------------
// ELECTRICIDAD EL RELLANO: no lee ninguna hoja de cálculo — es un esquema
// eléctrico fijo (cuadro de automáticos + planos por zona), reconstruido a
// partir de "Electricidad el Rellano.pptx". Los datos (ELECTRICIDAD_*) están
// en electricidad-data.js. `custom: 'electricidad'` hace que app.js abra una
// pantalla propia (openElectricidad) en vez del flujo normal de tableros.
// ---------------------------------------------------------------------------
function buildElectricidadElRellanoModule() {
  return {
    id: 'electricidad-el-rellano',
    title: 'Electricidad el Rellano',
    subtitle: 'Cuadro eléctrico y planos por zona',
    icon: '⚡',
    custom: 'electricidad',
    controles: ELECTRICIDAD_CONTROLES,
    aparatos: ELECTRICIDAD_APARATOS,
    planos: ELECTRICIDAD_PLANOS,
  };
}

// ---------------------------------------------------------------------------
// FONTANERÍA: tampoco lee ninguna hoja — es la instalación de agua completa,
// dividida en tres tramos (FONTANERIA_SECCIONES en fontaneria-data.js): al
// abrir el módulo se ve primero un submenú con los tres. Los dos primeros
// ("Manantial a Depósito" y "Depósito a Casa") tienen esquema propio (dibujo
// SVG directamente en index.html; las descripciones de cada elemento
// clicable están en fontaneria-data.js); el tercero ("Interior Casa") es
// todavía un placeholder. `custom: 'fontaneria'` hace que app.js abra una
// pantalla propia (openFontaneriaMenu) en vez del flujo normal de tableros.
// ---------------------------------------------------------------------------
function buildFontaneriaModule() {
  return {
    id: 'fontaneria',
    title: 'Fontanería',
    subtitle: 'Manantial, depósito e instalación de la casa',
    icon: '🚰',
    custom: 'fontaneria',
    elementos: FONTANERIA_ELEMENTOS,
    elementosDepositoCasa: FONTANERIA_DEPOSITO_CASA_ELEMENTOS,
    elementosInteriorCasa: FONTANERIA_INTERIOR_CASA_ELEMENTOS,
    secciones: FONTANERIA_SECCIONES,
  };
}

// ---------------------------------------------------------------------------
// RECETAS: tampoco lee ninguna hoja — es un recetario fijo, dividido en
// cuatro apartados (RECETAS_SECCIONES en recetas-data.js: Salsas,
// Encurtidos, Postres, Comidas). Al abrir el módulo se ve un submenú con los
// cuatro (mismo patrón que el submenú de Fontanería); cada apartado muestra
// su propia lista de recetas (RECETAS_POR_SECCION[id] — de momento solo
// Salsas tiene contenido), y tocar una receta abre su ficha (ingredientes +
// preparación) a pantalla completa. `custom: 'recetas'` hace que app.js abra
// una pantalla propia (openRecetasMenu) en vez del flujo normal de tableros.
// ---------------------------------------------------------------------------
function buildRecetasModule() {
  return {
    id: 'recetas',
    title: 'Recetas',
    subtitle: 'Salsas, encurtidos, postres y comidas',
    icon: '🍲',
    custom: 'recetas',
    secciones: RECETAS_SECCIONES,
    recetasPorSeccion: RECETAS_POR_SECCION,
  };
}

// ---------------------------------------------------------------------------
// GUÍAS: tampoco lee ninguna hoja — es una galería fija de imágenes de
// guías rápidas (GUIAS_LISTA en guias-data.js: herramientas, tornillería,
// etc.). Al abrir el módulo se ve un listado con el nombre de cada guía;
// tocar una la abre directamente a pantalla completa, salvo que tenga varias
// fotos (ej. Multímetro: Uso y Símbolos), en cuyo caso se ve antes un
// submenú con esos apartados (mismo patrón que el submenú de
// Fontanería/Recetas). `custom: 'guias'` hace que app.js abra una pantalla
// propia (openGuiasMenu) en vez del flujo normal de tableros.
// ---------------------------------------------------------------------------
function buildGuiasModule() {
  return {
    id: 'guias',
    title: 'Guías',
    subtitle: 'Fichas rápidas de herramientas y materiales',
    icon: '📘',
    custom: 'guias',
    lista: GUIAS_LISTA,
  };
}

// ---------------------------------------------------------------------------
// ESQUEMA CABAÑA: tampoco lee ninguna hoja — una ficha fija (CABANA_LISTA en
// cabana-data.js) con el plano de situación y, debajo, la tabla de volúmenes.
// Reutiliza la pantalla de Guías (`custom: 'guias'`): la ficha se abre como
// ficha de texto (`html`).
// ---------------------------------------------------------------------------
function buildCabanaModule() {
  return {
    id: 'cabana',
    title: 'Esquema Cabaña',
    subtitle: 'Plano y tabla de volúmenes',
    icon: '🛖',
    custom: 'guias',
    // Si cabana-data.js no se ha cargado, el módulo sale vacío en vez de romper toda la app.
    lista: typeof CABANA_LISTA !== 'undefined' ? CABANA_LISTA : [],
  };
}

// ---------------------------------------------------------------------------
// CALENDARIO DEL HUERTO: tampoco lee ninguna hoja — 12 fichas fijas, una por
// mes (HUERTO_LISTA en huerto-data.js), con el contenido del PDF de Ediciones
// Mimura. Es aparte del módulo Plantas (que lee su hoja). Reutiliza la
// pantalla de Guías (`custom: 'guias'`): listado de meses y cada mes se abre
// como ficha de texto (`html`).
// ---------------------------------------------------------------------------
function buildHuertoModule() {
  return {
    id: 'huerto',
    title: 'Calendario del huerto',
    subtitle: 'Qué sembrar, trasplantar y recolectar cada mes',
    icon: '🗓️',
    custom: 'guias',
    // Si huerto-data.js no se ha cargado, el módulo sale vacío en vez de romper toda la app.
    lista: typeof HUERTO_LISTA !== 'undefined' ? HUERTO_LISTA : [],
  };
}

// ---------------------------------------------------------------------------
// PRECIOS SAT BARBAS: tampoco lee ninguna hoja — la tabla de la tarifa de
// plantel "SAT BARBAS · PRECIOS 2026" (BARBAS_LISTA en barbas-data.js). Es
// aparte del módulo Plantas (que lee su hoja). Reutiliza la pantalla de Guías
// (`custom: 'guias'`): la tabla se abre como ficha de texto (`html`), con un
// buscador.
// ---------------------------------------------------------------------------
function buildBarbasModule() {
  return {
    id: 'barbas',
    title: 'Precios SAT Barbas',
    subtitle: 'Plantel 2026 · precio por 100 plantas',
    icon: '🌿',
    custom: 'guias',
    // Si barbas-data.js no se ha cargado, el módulo sale vacío en vez de romper toda la app.
    lista: typeof BARBAS_LISTA !== 'undefined' ? BARBAS_LISTA : [],
  };
}

// ---------------------------------------------------------------------------
// VIAJES: contabilidad de viajes. Cada Excel de viaje es un módulo (su título es
// el nombre del Excel). Al abrirlo se ve el resumen de costes de su pestaña
// TOTAL (`summary`: solo lectura, lo calculan las fórmulas de la hoja) y, debajo,
// un tablero por cada una de las demás pestañas, con alta/edición/borrado.
//
// Particularidades de estas hojas (todas las pestañas): la fila 1 son las
// cabeceras, la fila 2 es una fila TOTAL con SUM(...3:...1000) y los datos
// empiezan en la fila 3 (`dataStartRow: 3`); los importes "aproximado" y
// "diferencia" son FÓRMULAS de la hoja (campos `computed` con `formula`, que se
// escriben como fórmula en la fila de cada registro, no como valor fijo); y las
// altas se escriben en la primera fila vacía (`appendMode: 'OVERWRITE'`) para que
// el registro nuevo quede dentro del rango del SUM de la fila TOTAL.
// `rawValues`: se leen los valores sin formato (ver valuesPath en app.js).
//
// Para añadir otro viaje: otro `buildViajeModule({...})` en MODULES con el id del
// Excel (y su id en la categoría 'viajes' de MODULE_CATEGORIES).
// ---------------------------------------------------------------------------
// Chips Todos / Sin pagar / Pagados según la columna de lo pagado.
function viajeFiltros(pagadoKey) {
  return [
    { label: 'Todos' },
    { label: 'Sin pagar', match: (it) => parseNum(it[pagadoKey]) <= 0 },
    { label: 'Pagados', match: (it) => parseNum(it[pagadoKey]) > 0 },
  ];
}
// Etiqueta "Pagado: 82,00 €" para las tarjetas (vacía si no se ha pagado nada).
function viajePagadoTag(it, pagadoKey) {
  return parseNum(it[pagadoKey]) > 0 ? [`Pagado: ${formatEuro(it[pagadoKey])}`] : [];
}

// Color de la tarjeta según lo pagado frente al aproximado: sin pagar, sin color;
// pagado igual o menor, verde; pagado de más, rojo. Se compara en céntimos.
function viajeColor(it, pagadoKey, aproxKey) {
  const pagado = Math.round(parseNum(it[pagadoKey]) * 100);
  if (pagado <= 0) return '';
  return pagado > Math.round(parseNum(it[aproxKey]) * 100) ? 'over' : 'finished';
}

function buildViajeRecorridoBoard() {
  return {
    id: 'recorrido', sheetName: 'Recorrido', title: 'Recorrido', icon: '🚗',
    dataStartRow: 3, rawValues: true, appendMode: 'OVERWRITE',
    titleField: 'viaje',
    extraTags: (it) => [it.fecha, it.distancia ? `${String(parseNum(it.distancia)).replace('.', ',')} km` : '', ...viajePagadoTag(it, 'importePagado')].filter(Boolean),
    badge: { key: 'importeAprox', label: 'aprox.', format: 'euro' },
    searchFields: ['viaje', 'observaciones'],
    filters: viajeFiltros('importePagado'),
    cardClass: (it) => viajeColor(it, 'importePagado', 'importeAprox'),
    fields: [
      { key: 'fecha', label: 'Fecha', col: 'A', type: 'date' },
      { key: 'viaje', label: 'Viaje', col: 'B', type: 'text', required: true, placeholder: 'Ej. Santander → Salamanca' },
      { key: 'distancia', label: 'Distancia (km)', col: 'C', type: 'number', step: '0.01' },
      // Gasolina aproximada: 50 € cada 500 km (misma fórmula que la hoja).
      { key: 'importeAprox', label: 'Importe aprox.', col: 'D', type: 'computed', compute: () => '', formula: (r) => `=C${r}*(50/500)` },
      { key: 'importePagado', label: 'Importe pagado (€)', col: 'E', type: 'number', step: '0.01' },
      { key: 'diferencia', label: 'Diferencia', col: 'F', type: 'computed', compute: () => '', formula: (r) => `=D${r}-E${r}` },
      { key: 'tiempo', label: 'Tiempo (min)', col: 'G', type: 'number', step: '1' },
      { key: 'observaciones', label: 'Observaciones', col: 'H', type: 'textarea', rows: 4 },
    ],
  };
}

function buildViajeHotelesBoard() {
  return {
    id: 'hoteles', sheetName: 'Hoteles', title: 'Hoteles', icon: '🏨',
    dataStartRow: 3, rawValues: true, appendMode: 'OVERWRITE',
    titleField: 'hotel',
    extraTags: (it) => [
      it.ciudad,
      it.dia ? `Día ${it.dia}` : '',
      it.cancelacion ? `Cancelación: ${it.cancelacion}` : '',
      ...viajePagadoTag(it, 'pagado'),
    ].filter(Boolean),
    badge: { key: 'precio', label: 'precio', format: 'euro' },
    searchFields: ['hotel', 'ciudad'],
    filters: viajeFiltros('pagado'),
    cardClass: (it) => viajeColor(it, 'pagado', 'precio'),
    fields: [
      { key: 'dia', label: 'Día', col: 'A', type: 'number', step: '1' },
      { key: 'ciudad', label: 'Ciudad', col: 'B', type: 'text', required: true },
      { key: 'hotel', label: 'Hotel', col: 'C', type: 'text', required: true },
      { key: 'pdf', label: 'PDF de la reserva (enlace)', col: 'D', type: 'url' },
      { key: 'cancelacion', label: 'Cancelación antes del', col: 'E', type: 'date' },
      { key: 'entrada', label: 'Hora de entrada', col: 'F', type: 'time' },
      { key: 'salida', label: 'Hora de salida', col: 'G', type: 'time' },
      { key: 'precio', label: 'Precio (€)', col: 'H', type: 'number', step: '0.01' },
      { key: 'pagado', label: 'Pagado (€)', col: 'I', type: 'number', step: '0.01' },
      { key: 'diferencia', label: 'Diferencia', col: 'J', type: 'computed', compute: () => '', formula: (r) => `=H${r}-I${r}` },
    ],
  };
}

function buildViajeRestauracionBoard() {
  return {
    id: 'restauracion', sheetName: 'Restauracion', title: 'Restauración', icon: '🍽️',
    dataStartRow: 3, rawValues: true, appendMode: 'OVERWRITE',
    // Las filas no siempre tienen restaurante: el título es "Ciudad · Turno".
    derived: [{ key: 'titulo', fn: (it) => [it.ciudad, it.turno].filter(Boolean).join(' · ') }],
    titleField: 'titulo',
    extraTags: (it) => [
      it.dia ? `Día ${it.dia}` : '',
      it.restaurante,
      it.telefono,
      it.confirmado === 'Si' ? '✔ Confirmado' : '',
      ...viajePagadoTag(it, 'totalPagado'),
    ].filter(Boolean),
    badge: { key: 'totalAprox', label: 'aprox.', format: 'euro' },
    searchFields: ['ciudad', 'turno', 'restaurante'],
    filters: viajeFiltros('totalPagado'),
    facetFilters: [
      { key: 'ciudad', label: 'Ciudad', value: (it) => it.ciudad },
      { key: 'turno', label: 'Turno', value: (it) => it.turno },
    ],
    cardClass: (it) => viajeColor(it, 'totalPagado', 'totalAprox'),
    fields: [
      { key: 'dia', label: 'Día', col: 'A', type: 'number', step: '1' },
      { key: 'ciudad', label: 'Ciudad', col: 'B', type: 'text', required: true },
      { key: 'turno', label: 'Turno', col: 'C', type: 'select', options: ['Desayuno', 'Comida', 'Cena', 'Otros'], default: 'Comida' },
      { key: 'restaurante', label: 'Restaurante', col: 'D', type: 'text' },
      { key: 'telefono', label: 'Teléfono', col: 'E', type: 'text' },
      { key: 'confirmado', label: 'Confirmado', col: 'F', type: 'select', options: ['', 'Si', 'No'], default: '' },
      { key: 'precioPersona', label: 'Precio aprox. por persona (€)', col: 'G', type: 'number', step: '0.01' },
      // Total aproximado: precio por persona × 3 personas (misma fórmula que la hoja).
      { key: 'totalAprox', label: 'Total aprox.', col: 'H', type: 'computed', compute: () => '', formula: (r) => `=G${r}*3` },
      { key: 'totalPagado', label: 'Total pagado (€)', col: 'I', type: 'number', step: '0.01' },
      { key: 'diferencia', label: 'Diferencia', col: 'J', type: 'computed', compute: () => '', formula: (r) => `=H${r}-I${r}` },
    ],
  };
}

function buildViajeOtrosBoard() {
  return {
    id: 'otros', sheetName: 'Otros', title: 'Otros gastos', icon: '🧾',
    dataStartRow: 3, rawValues: true, appendMode: 'OVERWRITE',
    titleField: 'gasto',
    extraTags: (it) => [it.fecha, it.lugar].filter(Boolean),
    badge: { key: 'importe', label: '', format: 'euro' },
    searchFields: ['gasto', 'lugar'],
    // En Otros el importe es siempre el real: todo lo introducido está pagado.
    cardClass: (it) => (parseNum(it.importe) > 0 ? 'finished' : ''),
    fields: [
      { key: 'fecha', label: 'Fecha', col: 'A', type: 'date', default: 'today' },
      { key: 'lugar', label: 'Lugar', col: 'B', type: 'text' },
      { key: 'gasto', label: 'Gasto', col: 'C', type: 'text', required: true },
      { key: 'importe', label: 'Importe (€)', col: 'D', type: 'number', step: '0.01', required: true },
    ],
  };
}

function buildViajeModule({ id, title, icon, spreadsheetId }) {
  return {
    id,
    title,
    subtitle: 'Resumen de costes y gastos del viaje',
    icon,
    spreadsheetId,
    summary: { sheetName: 'TOTAL', range: 'B1:E6', title: 'Resumen de costes' },
    boards: [
      buildViajeRecorridoBoard(),
      buildViajeHotelesBoard(),
      buildViajeRestauracionBoard(),
      buildViajeOtrosBoard(),
    ],
  };
}

// ---------------------------------------------------------------------------
// CATEGORÍAS DE MÓDULOS: agrupa los módulos de MODULES en un nivel superior
// de navegación (Módulos → categoría → módulo, en vez de Módulos → módulo
// directamente). Cada categoría es solo `{id, icon, title, subtitle,
// moduleIds}` — `moduleIds` referencia los `id` de MODULES por string, no
// los objetos en sí, así que el orden de este array es independiente del
// orden de MODULES (y da igual si esta constante se define antes o después).
// app.js (renderModules/renderCategoryModules en la sección "Categorías de
// módulos") resuelve cada id contra MODULES en el momento de renderizar. Si
// se añade un módulo nuevo, hay que añadir su id a la categoría que
// corresponda aquí — si no aparece en ninguna, no se mostrará en ningún
// sitio (a diferencia de MODULES, no hay un aviso/log si un id se queda
// huérfano, así que conviene revisar este array al añadir un módulo).
// ---------------------------------------------------------------------------
const MODULE_CATEGORIES = [
  {
    id: 'por-hacer',
    icon: '📝',
    title: 'Por hacer',
    subtitle: 'Tareas, Lista de Lectura y Visitas',
    moduleIds: ['familytodos', 'listalectura', 'visitas'],
  },
  {
    id: 'agricultura-ganaderia',
    icon: '🌾',
    title: 'Agricultura y Ganadería',
    subtitle: 'Animales, Incubaciones, Plantas, Calendario del huerto y Precios SAT Barbas',
    moduleIds: ['animales', 'incubaciones', 'plantas', 'huerto', 'barbas'],
  },
  {
    id: 'alimentacion',
    icon: '🍽️',
    title: 'Alimentación',
    subtitle: 'Congelador, Recetas, Almacén de Precios y Dónde comer',
    moduleIds: ['congelados', 'despensa', 'recetas', 'almacenprecios', 'dondecomer'],
  },
  {
    id: 'infraestructura',
    icon: '🛠️',
    title: 'Infraestructura',
    subtitle: 'Fontanería, Electricidad, Guías y Esquema Cabaña',
    moduleIds: ['fontaneria', 'electricidad-el-rellano', 'guias', 'cabana'],
  },
  {
    id: 'viajes',
    icon: '✈️',
    title: 'Viajes',
    subtitle: 'Contabilidad de viajes: Navidades 2026',
    moduleIds: ['viaje-navidades-2026'],
  },
];
