// Datos del módulo "Precios SAT Barbas" (categoría Agricultura y Ganadería):
// no lee ninguna hoja — es la tabla de la tarifa "SAT BARBAS · PRECIOS 2026"
// (página 106 del catálogo; PDF "Lista BARBAS", escaneado y transcrito a mano),
// con el precio de cada planta por cada 100 plantas, en manojos o en bandejas.
// Es un módulo aparte de Plantas, que sí lee su hoja de cálculo. Usa la misma
// pantalla de fichas de texto que el módulo Guías (`custom: 'guias'`, entradas
// con `html`; ver guias-data.js y openGuiaImagen en app.js).
//
// En el PDF los alvéolos por bandeja, la temporada y a veces el precio de
// manojos son celdas combinadas que abarcan varios productos seguidos; aquí se
// repiten en cada fila. Cuando el PDF da dos valores ("10,55 / 11,80") se dejan
// tal cual: son los de las variantes que enumera el nombre del producto, en el
// mismo orden. Una única corrección de forma: "PRI-VERA-OTO" (col) se escribe
// "PRI-VER-OTO". null = celda vacía en el PDF.

// [código(s), producto, €/100 plantas manojos, €/100 plantas bandejas, alvéolos/bandeja, temporada]
const BARBAS_PRECIOS = [
  ['394, 1013, 1072', 'ACELGA AMARILLA, A. ROJA, A. VERDE', '15,00', '9,05', '216', 'PRI. - VER.'],
  ['2158', 'ACHICORIA', '15,00', '6,05', '294', 'OTO. - INV.'],
  ['2821', 'ALBAHACA GIGANTE', '15,00', '6,75', '216', 'PRI. - VER.'],
  ['1060', 'ALCACHOFA', '50,00', '35,60', '150', 'VER.'],
  ['2165', 'APIO', '15,00', '10,85', '294', 'PRI. - VER.'],
  ['181', 'BERENJENA', '20,00', '18,95', '216', 'PRI.'],
  ['232', 'BRÓCOLI', '12,00', '7,90', '216', 'PRI. - VER.'],
  ['615, 2705', 'CALABACÍN VERDE', '50,00', '43,10', '150', 'PRI. - VER.'],
  ['1818', 'CALABACÍN BLANCO', '50,00', '37,60', '150', 'PRI. - VER.'],
  ['1415', 'CALABAZA VASCA DE MALLORCA', '50,00', '23,05', '150', 'PRI. - VER.'],
  ['14, 2727', 'CEBOLLA BLANCA BABOSA, LULÚ', '4,80', '4,40', '726/384', 'OTO. - INV.'],
  ['13, 19', 'CEBOLLA BLANCA AÑO, ROJA AÑO', '4,80', '3,85 / 4,35', '726/384', 'INV. - PRI.'],
  ['3446', 'CEBOLLA BLANCA AÑO BRIGANTIUM', '5,00', '4,65', '726', 'INV. - PRI.'],
  ['738', 'CEBOLLA POTES', '5,00', '4,65', '726', 'INV. - PRI.'],
  ['22, 23', 'COL BERZA AMARILLA, CÁNTARO', '12,00', '5,95', '216', 'PRI-VER-OTO'],
  ['845', 'COL REPOLLO LISO', '12,00', '6,15', '216', 'PRI-VER-OTO'],
  ['32, 1590', 'COL REPOLLO RIZOSO', '12,00', '6,95', '216', 'PRI-VER-OTO'],
  ['1594, 34', 'COL PICUDO MURDOC, CORAZÓN', '14,00', '8,7 / 5,95', '216', 'PRI-VER-OTO'],
  ['2684', 'COL BRUSELAS', '14,00', '11,00', '216', 'PRI-VER-OTO'],
  ['1311', 'COL LOMBARDA', '14,00', '8,20', '216', 'PRI-VER-OTO'],
  ['2428, 2422', 'COL KALE VERDE, KALE ROJA', '14,00', '8,75 / 9,65', '216', 'PRI-VER-OTO'],
  ['39, 778', 'COLIFLOR TARDÍA, TEMPRANA', '14,00', '8,55 / 11,25', '216', 'PRI-VER-OTO'],
  ['2664', 'ESCAROLA', '8,00', '5,90', '294', 'OTO-INV'],
  ['2850', 'ESPINACA', '10,00', '5,30', '294', 'TODO EL AÑO'],
  ['2790', 'FRESÓN SAN ANDREAS', '75,00', '72,85', '120', 'PRI.'],
  ['848', 'GUISANTE DORIAN', '25,00', '20,15', '150', 'OTO-INV-PRI'],
  ['3185', 'HABA SOFÍA', '25,00', '21,90', '150', 'OTO-INV'],
  ['171', 'JUDÍA', '25,00', '24,30', '150', 'PRI. VER.'],
  ['440, 913', 'LECHUGA BATAVIA, MARAVILLA DE VERANO', '6,00', '4,35', '294', 'TODO EL AÑO'],
  ['3420', 'LECHUGA LOLLO', '8,00', '6,40', '294', 'TODO EL AÑO'],
  ['1766, 3419', 'LECHUGA ROBLE', '8,00', '6,35', '294', 'TODO EL AÑO'],
  ['2756, 2853', 'LECHUGA TROCADERO', '8,00', '6,15', '294', 'TODO EL AÑO'],
  ['184', 'MELÓN', '50,00', '28,85', '150', 'PRI. - VER.'],
  ['80', 'PEPINO', '50,00', '32,10', '150', 'PRI. - VER.'],
  ['2658', 'PEPINILLO ÚBEDA', '50,00', '25,80', '150', 'PRI. - VER.'],
  ['583', 'PEREJIL', '15,00', '4,70', '384', 'PRI-VER-OTO'],
  ['82, 960', 'PIMIENTO CHORIC. NORMAL, BARBAS (TIPO GERNIKA)', '12,00', '10,55 / 11,80', '294 / 216', 'PRI.'],
  ['2458, 200', 'PIMIENTO CHORIC. HÍBRIDO MINERVA, LÍPARI', '50,00', '36,70 / 43,25', '150', 'PRI.'],
  ['2657', 'PIMIENTO LAMUYO AMARILLO', '50,00', '42,45', '150', 'PRI.'],
  ['83', 'PIMIENTO DULCE ITALIANO', '16,00', '14,00', '216', 'PRI.'],
  ['1260', 'PIMIENTO CUERNO CABRA', '16,00', '14,00', '216', 'PRI.'],
  ['460', 'PIMIENTO DE CRISTAL', '16,00', '12,40', '216', 'PRI.'],
  ['84, 85, 537', 'PIMIENTO GORDO ASTA, ISLA, PIQUILLO', '16,00', '11,85', '216', 'PRI.'],
  ['90', 'PIMIENTO PADRÓN', '16,00', '10,55', '294', 'PRI.'],
  ['86', 'PIMIENTO GUINDILLA AMARILLA', '16,00', '11,80 / 10,55', '216/294', 'PRI.'],
  ['1383', 'PIMIENTO GUINDILLA ROJA', '16,00', '10,55', '294', 'PRI.'],
  ['875', 'PIMIENTO PADRÓN DULCE', '45,00', '33,50', '150', 'PRI.'],
  ['3131', 'PIMIENTO JALAPEÑO', '30,00', '21,85', '150', 'PRI.'],
  ['1136, 1320, 1385', 'PUERRO', '5,00', '4,75', '384', 'PRI-VER-OTO'],
  ['1815', 'REMOLACHA', '10,00', '5,30', '294', 'PRI. - VER.'],
  ['1557', 'ROMANESCU', '15,00', '12,30', '216', 'PRI. - VER.'],
  ['878', 'SANDÍA', '50,00', '23,60', '150', 'PRI. - VER.'],
  ['267', 'TOMATE NORMAL (TRESCANTOS)', '16,00', '12,55', '216', 'PRI.'],
  ['255', 'TOMATE HÍBRIDO F2 (MONTECARLO)', '20,00', '17,05', '216', 'PRI.'],
  ['2169, 1023, 179', 'TOMATE HÍBRIDO F1', '50,00', '44,45', '150', 'PRI.'],
  ['2354', 'TOMATE CHERRY', '50,00', '37,00', '150', 'PRI.'],
  ['755', 'TOMATE RAF', '60,00', '53,80', '150', 'PRI.'],
  ['3107', 'TOMATE BARBA AZUL', '60,00', '45,15', '150', 'PRI.'],
  ['3372', 'TOMATE PERA RUMBA F1', '45,00', '41,05', '150', 'PRI.'],
  ['2170, 2174', 'TOMATE ROSA, CORAZÓN DE BUEY', '45,00', '36,60', '150', 'PRI.'],
  ['1271, 2195', 'TOMATE NEGRO', '30,00', '23,4 / 25,9', '150', 'PRI.'],
  ['3150', 'TOMATE HONEY MOON', '60,00', '59,05', '150', 'PRI.'],
  ['179', 'TOMATE HIDROPÓNICO (1pl. taco / 2pl. taco)', '100 / 75', '91,75 / 71,20', '48', 'PRI.'],
  ['1122', 'TOMATE INJERTO TURBA (1 Guía / 2 Guías)', '150,00', '122,20 / 148,20', '75', 'PRI.'],
  ['1122', 'TOMATE INJERTO LANA (1 Guía / 2 Guías)', '170 / 200', '164 / 183,85', '48', 'PRI.'],
  ['949, 950', 'EUCALIPTUS NITENS', '50,00', '30,50', '150', 'TODO EL AÑO'],
  ['56', 'EUCALIPTUS GLÓBULUS', null, null, '150', 'TODO EL AÑO'],
  ['2088', 'ZANAHORIA', '9,00', '5,05', '294', 'PRI. - VER.'],
];

function barbasTabla() {
  const celda = (v) => (v === null ? '<span class="barbas-nada">—</span>' : v);
  const filas = BARBAS_PRECIOS.map(([cod, prod, manojos, bandejas, alveolos, temporada]) => `
      <tr data-q="${(prod + ' ' + cod).toLowerCase()}">
        <td><strong>${prod}</strong><br><span class="barbas-cod">Cód. ${cod}</span></td>
        <td class="num">${celda(manojos)}</td>
        <td class="num">${celda(bandejas)}</td>
        <td class="num">${alveolos}</td>
        <td>${temporada}</td>
      </tr>`).join('');
  return `
  <p>SAT Barbas · Precios 2026. Precio en euros por cada 100 plantas, en manojos o en bandejas. Dos valores separados por «/» son los de las variantes que indica el nombre del producto, en el mismo orden. Temporada: PRI = primavera, VER = verano, OTO = otoño, INV = invierno.</p>
  <input type="search" class="guia-filtro" placeholder="Buscar planta o código…" autocomplete="off">
  <div class="guia-doc-scroll">
    <table class="barbas-tabla">
      <thead><tr><th>Producto</th><th class="num">€/100 manojos</th><th class="num">€/100 bandejas</th><th class="num">Alvéolos / bandeja</th><th>Temporada</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </div>
  <p class="guia-doc-ayuda">${BARBAS_PRECIOS.length} productos. Fuente: tarifa SAT Barbas, precios 2026 (página 106).</p>`;
}

const BARBAS_LISTA = [
  { id: 'precios-2026', icon: '🧾', titulo: 'Tabla de precios 2026', html: barbasTabla() },
];
