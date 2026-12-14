// Exportación a PDF en el navegador (jsPDF + autoTable), con el mismo contenido que el Excel.
import type { FilaComparativo } from '../dominio/tipos';
import type { TablaReporte } from './columnas';

const VERDE: [number, number, number] = [27, 94, 32];

async function nuevoPdf(lineas: string[], detalle: string[]) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const ancho = doc.internal.pageSize.getWidth();
  let y = 36;
  lineas.forEach((t, i) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(i === 0 ? 13 : 10.5);
    doc.text(t, ancho / 2, y, { align: 'center' }); y += i === 0 ? 17 : 14;
  });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90);
  for (const d of detalle) { doc.text(d, 40, y + 4); y += 12; }
  doc.setTextColor(0);
  return { doc, autoTable, y: y + 8 };
}

function pie(doc: any) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Página ${i} de ${n}`, doc.internal.pageSize.getWidth() - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }
}

export async function generarPdfTabla(lineas: string[], detalle: string[], tabla: TablaReporte): Promise<Blob> {
  const { doc, autoTable, y } = await nuevoPdf(lineas, detalle);
  const suma = tabla.anchos.reduce((a, b) => a + b, 0);
  const util = doc.internal.pageSize.getWidth() - 60;
  autoTable(doc, {
    startY: y, margin: { left: 30, right: 30 }, head: [tabla.titulos], body: tabla.filas.map((f) => f.map(String)),
    styles: { fontSize: 7, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: VERDE, textColor: 255, halign: 'center' },
    alternateRowStyles: { fillColor: [244, 247, 244] },
    columnStyles: Object.fromEntries(tabla.anchos.map((a, i) => [i, { cellWidth: (a / suma) * util }])),
  });
  pie(doc);
  return doc.output('blob');
}

export async function generarPdfComparativo(filas: FilaComparativo[], nombreA: string, nombreB: string): Promise<Blob> {
  const { doc, autoTable, y } = await nuevoPdf(['UNIVERSIDAD POPULAR DEL CESAR', 'Vicerrectoría Académica', 'COMPARATIVO SALIDAS A PRÁCTICAS ESTUDIANTILES', `${nombreA} vs. ${nombreB}`], []);
  const suma = (k: 'periodoA' | 'periodoB' | 'diferencia') => filas.reduce((a, f) => a + f[k], 0);
  autoTable(doc, {
    startY: y, margin: { left: 30, right: 30 }, head: [['Facultad', 'Programa', nombreA, nombreB, 'Diferencia']],
    body: filas.map((f) => [f.facultad, f.programa, f.periodoA, f.periodoB, f.diferencia]),
    foot: [['TOTAL', '', suma('periodoA'), suma('periodoB'), suma('diferencia')]],
    styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: VERDE, textColor: 255, halign: 'center' },
    footStyles: { fillColor: [230, 236, 230], textColor: 0 },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
  });
  pie(doc);
  return doc.output('blob');
}
