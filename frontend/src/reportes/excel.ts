// Exportación a Excel con el formato oficial (RF12). Se genera en el navegador para que funcione igual con ambos backends.
import type { Workbook, Worksheet } from 'exceljs';
import type { FilaComparativo, Salida, Tutoria } from '../dominio/tipos';
import { duracionSalida, fmtDias, fmtFecha, fmtFechaHora } from '../dominio/fechas';
import { textoObservacion } from '../dominio/utilidades';

const VERDE = 'FF1B5E20';
const BORDE = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as const;

function observacionesTexto(o: { texto: string; valor: string | null }[], libre: string | null): string {
  return [...o.map((x) => textoObservacion(x.texto, x.valor)), ...(libre ? [libre] : [])].join('. ');
}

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

export async function generarExcelSalidas(salidas: Salida[], periodo: string): Promise<Blob> {
  const wb = await nuevoLibro();
  const ws = wb.addWorksheet('Salidas', { views: [{ state: 'frozen', ySplit: 6 }] });
  const COLS = ['Facultad', 'No.', 'Programa', 'Asignatura', 'Ciudad de Práctica', 'Lugar de Práctica', 'No. Estud.', 'Docente Tutor',
    'Objetivo Práctica', 'Fecha Salida', 'Fecha Regreso', 'Duración', 'Observ.'];
  titulo(ws, ['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'SALIDAS PRÁCTICAS ESTUDIANTILES', 'Consolidado Facultades', `Periodo Académico: ${periodo}`], COLS.length);
  encabezados(ws, 6, COLS, [28, 6, 32, 30, 24, 30, 10, 30, 45, 20, 20, 18, 45]);

  // Una fila por salida; agrupado por facultad (nombre solo en la primera fila del grupo) y numeración consecutiva.
  const facultadDe = (s: Salida) => [...new Set(s.programas.map((p) => p.facultadNombre))].sort().join(' / ');
  const ordenadas = [...salidas].sort((a, b) => facultadDe(a).localeCompare(facultadDe(b)) || a.fechas[0].fechaHoraSalida.localeCompare(b.fechas[0].fechaHoraSalida));

  let n = 0; let previa = ''; let fila = 7;
  for (const s of ordenadas) {
    const fac = facultadDe(s);
    n++;
    ws.getRow(fila).values = [
      fac !== previa ? fac : '', n, s.programas.map((p) => p.nombre).join('\n'), s.asignaturas.map((a) => a.nombre).join('\n'),
      s.ciudades.map((c) => c.nombre).join(', '), s.lugar, s.numEstudiantes, s.docentes.map((d) => d.nombreCompleto).join('\n'), s.objetivo,
      s.fechas.map((f) => fmtFechaHora(f.fechaHoraSalida)).join('\n'), s.fechas.map((f) => fmtFechaHora(f.fechaHoraRegreso)).join('\n'),
      s.fechas.map((f) => duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)).join('\n'), observacionesTexto(s.observaciones, s.observacionLibre),
    ];
    estilizarFila(ws, fila, COLS.length);
    if (fac !== previa) ws.getRow(fila).getCell(1).font = { bold: true };
    previa = fac; fila++;
  }
  return aBlob(wb);
}

export async function generarExcelTutorias(tutorias: Tutoria[], periodo: string): Promise<Blob> {
  const wb = await nuevoLibro();
  const ws = wb.addWorksheet('Tutorías', { views: [{ state: 'frozen', ySplit: 5 }] });
  const COLS = ['Facultad', 'No.', 'Docente Tutor/Superv.', 'Programa', 'Asignatura', 'Ciudad de Práctica', 'Lugar de Tutoría/Supervisión',
    'Nombre Estudiantes', 'Fecha Salida', 'Fecha Regreso', 'Duración', 'Observación'];
  titulo(ws, ['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'TUTORÍAS Y SUPERVISIONES DOCENTES DE PRÁCTICAS ESTUDIANTILES', `Periodo Académico: ${periodo}`], COLS.length);
  encabezados(ws, 5, COLS, [28, 6, 30, 32, 30, 24, 32, 36, 14, 14, 12, 45]);

  const ordenadas = [...tutorias].sort((a, b) => a.facultadNombre.localeCompare(b.facultadNombre) || a.fechaSalida.localeCompare(b.fechaSalida));
  let n = 0; let previa = ''; let fila = 6;
  for (const t of ordenadas) {
    n++;
    ws.getRow(fila).values = [
      t.facultadNombre !== previa ? t.facultadNombre : '', n, t.docenteNombre, t.programaNombre, t.asignaturaNombre,
      t.ciudades.map((c) => c.nombre).join(', '), t.lugar, t.estudiantes.map((e) => e.nombre).join('\n'),
      fmtFecha(t.fechaSalida), fmtFecha(t.fechaRegreso), `${fmtDias(t.duracionDias)} días`, observacionesTexto(t.observaciones, t.observacionLibre),
    ];
    estilizarFila(ws, fila, COLS.length);
    if (t.facultadNombre !== previa) ws.getRow(fila).getCell(1).font = { bold: true };
    previa = t.facultadNombre; fila++;
  }
  return aBlob(wb);
}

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
