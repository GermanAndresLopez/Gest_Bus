// Exportación a Excel con el formato oficial (RF12). Se genera en el navegador para que funcione igual con ambos backends.
import type { Workbook, Worksheet } from 'exceljs';
import type { FilaComparativo, Salida, Tutoria } from '../dominio/tipos';
import { armarTabla, COLUMNAS_SALIDAS, COLUMNAS_TUTORIAS, type TablaReporte } from './columnas';

const VERDE = 'FF1B5E20';
const BORDE = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as const;

function titulo(ws: Worksheet, lineas: string[], columnas: number) {
  lineas.forEach((t, i) => {
    const fila = ws.getRow(i + 1);
    fila.getCell(1).value = t;
    ws.mergeCells(i + 1, 1, i + 1, columnas);
    fila.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    fila.getCell(1).font = { bold: true, size: i === 0 ? 14 : 12 };
  });
}

function encabezados(ws: Worksheet, filaN: number, textos: string[], anchos: number[]) {
  const fila = ws.getRow(filaN);
  textos.forEach((t, i) => {
    const c = fila.getCell(i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = BORDE;
    ws.getColumn(i + 1).width = anchos[i];
  });
  fila.height = 30;
}

function estilizarFila(ws: Worksheet, n: number, columnas: number) {
  const fila = ws.getRow(n);
  for (let c = 1; c <= columnas; c++) {
    const celda = fila.getCell(c);
    celda.border = BORDE;
    celda.alignment = { vertical: 'top', wrapText: true };
  }
}

async function nuevoLibro(): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Universidad Popular del Cesar';
  return wb;
}

async function aBlob(wb: Workbook): Promise<Blob> {
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

async function excelTabla(nombreHoja: string, lineas: string[], tabla: TablaReporte): Promise<Blob> {
  const wb = await nuevoLibro();
  const filaEnc = lineas.length + 1;
  const ws = wb.addWorksheet(nombreHoja, { views: [{ state: 'frozen', ySplit: filaEnc }] });
  const n = Math.max(tabla.titulos.length, 1);
  titulo(ws, lineas, n);
  encabezados(ws, filaEnc, tabla.titulos, tabla.anchos);
  tabla.filas.forEach((valores, i) => {
    const fila = filaEnc + 1 + i;
    ws.getRow(fila).values = valores;
    estilizarFila(ws, fila, n);
    if (tabla.indiceFacultad >= 0 && valores[tabla.indiceFacultad]) ws.getRow(fila).getCell(tabla.indiceFacultad + 1).font = { bold: true };
  });
  return aBlob(wb);
}

export const lineasSalidas = (periodo: string) => ['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'SALIDAS PRÁCTICAS ESTUDIANTILES', 'Consolidado Facultades', `Periodo Académico: ${periodo}`];
export const lineasTutorias = (periodo: string) => ['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'TUTORÍAS Y SUPERVISIONES DOCENTES DE PRÁCTICAS ESTUDIANTILES', `Periodo Académico: ${periodo}`];

export const generarExcelSalidas = (salidas: Salida[], periodo: string, ids = COLUMNAS_SALIDAS.map((c) => c.id)) =>
  excelTabla('Salidas', lineasSalidas(periodo), armarTabla('salidas', salidas, ids));

export const generarExcelTutorias = (tutorias: Tutoria[], periodo: string, ids = COLUMNAS_TUTORIAS.map((c) => c.id)) =>
  excelTabla('Tutorías', lineasTutorias(periodo), armarTabla('tutorias', tutorias, ids));

export async function generarExcelComparativo(filas: FilaComparativo[], nombreA: string, nombreB: string): Promise<Blob> {
  const wb = await nuevoLibro();
  const ws = wb.addWorksheet('Comparativo');
  const COLS = ['Facultad', 'Programa', nombreA, nombreB, 'Diferencia'];
  titulo(ws, ['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'COMPARATIVO SALIDAS A PRÁCTICAS ESTUDIANTILES', `${nombreA} vs. ${nombreB}`], COLS.length);
  encabezados(ws, 5, COLS, [34, 44, 14, 14, 14]);
  let fila = 6; let previa = '';
  for (const f of filas) {
    ws.getRow(fila).values = [f.facultad !== previa ? f.facultad : '', f.programa, f.periodoA, f.periodoB, f.diferencia];
    estilizarFila(ws, fila, COLS.length);
    previa = f.facultad; fila++;
  }
  const total = ws.getRow(fila);
  total.values = ['TOTAL', '', filas.reduce((a, f) => a + f.periodoA, 0), filas.reduce((a, f) => a + f.periodoB, 0), filas.reduce((a, f) => a + f.diferencia, 0)];
  estilizarFila(ws, fila, COLS.length);
  total.font = { bold: true };
  return aBlob(wb);
}

export function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
