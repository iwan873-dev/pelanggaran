import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSetting } from '../types/sipps';

export function exportRowsToExcel(
  rows: Record<string, unknown>[],
  sheetName: string,
  fileName: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];
  const sheet = workbook.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}

export interface PdfReportConfig {
  title: string;
  subtitle?: string;
  periodLabel: string;
  studentIdentity?: { label: string; value: string }[];
  columns: string[];
  rows: (string | number)[][];
  settings: SchoolSetting;
  signerLeftTitle?: string;
  signerLeftName?: string;
  signerRightTitle?: string;
  signerRightName?: string;
  fileName: string;
}

export function exportOfficialPdf(config: PdfReportConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Sekolah Header
  doc.setFillColor(15, 23, 42);
  doc.rect(14, 12, 14, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('SIPPS', 21, 20.5, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(config.settings.schoolName.toUpperCase(), 32, 16.5);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`NPSN: ${config.settings.npsn || '-'}  |  ${config.settings.address || '-'}`, 32, 21.5);
  doc.text('Sistem Informasi Poin Pelanggaran Siswa (SIPPS)', 32, 25.5);

  // Double horizontal line under Kop Sekolah
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(14, 29, pageWidth - 14, 29);
  doc.setLineWidth(0.2);
  doc.line(14, 30.2, pageWidth - 14, 30.2);

  // Report Title & Period
  let cursorY = 38;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(config.title.toUpperCase(), pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  if (config.subtitle) {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(config.subtitle, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 5;
  }

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(`Periode: ${config.periodLabel}`, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 7;

  // Optional Student / Class Identity Block
  if (config.studentIdentity && config.studentIdentity.length > 0) {
    doc.setFontSize(9);
    for (const item of config.studentIdentity) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${item.label}`, 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(`: ${item.value}`, 52, cursorY);
      cursorY += 5;
    }
    cursorY += 3;
  }

  // Data Table
  autoTable(doc, {
    startY: cursorY,
    head: [config.columns],
    body: config.rows.length > 0 ? config.rows : [['-', 'Tidak ada data untuk periode yang dipilih']],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 20;
  let sigY = finalY + 12;
  if (sigY > 250) {
    doc.addPage();
    sigY = 25;
  }

  const printDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Dicetak pada: ${printDate}`, pageWidth - 14, sigY, { align: 'right' });
  sigY += 8;

  // Signatures: Left (Wali Kelas) & Right (Wakasek Kesiswaan)
  const leftTitle = config.signerLeftTitle || 'Mengetahui, Wali Kelas';
  const leftName = config.signerLeftName || '________________________';
  const rightTitle = config.signerRightTitle || 'Wakasek Bidang Kesiswaan';
  const rightName = config.signerRightName || config.settings.vicePrincipalStudentAffairs || '________________________';

  doc.text(leftTitle, 24, sigY);
  doc.text(rightTitle, pageWidth - 74, sigY);

  doc.text(leftName, 24, sigY + 22);
  doc.text(rightName, pageWidth - 74, sigY + 22);

  doc.save(config.fileName.endsWith('.pdf') ? config.fileName : `${config.fileName}.pdf`);
}
