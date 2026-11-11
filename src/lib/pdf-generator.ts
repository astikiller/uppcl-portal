import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  MaintenanceReportFilterCriteria,
  formatReportPeriodLabel,
  generateReportFilename,
} from './pdf-filter';
import { formatRelayFeederName, formatRelayRemarksWithReviewer } from './excel-export';
import { UPPCL_LOGO_BASE64 } from './uppcl-logo-base64';
import {
  formatBreakerDateDDMMYYYY,
  formatBreakerDefectIdentified,
  formatBreakerFeederDisplay,
  formatBreakerJeRemarkAndName,
  formatBreakerSupRemarkAndName,
  formatTransformerFeederDisplay,
  normalizeBreakerStatusLabel,
  resolveBreakerReportMetadata,
} from './breaker-maintenance-excel';
import { resolveRecordTicketId } from './ticketing';

export type PdfReportModule = 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY' | 'ACTIVITY';

export interface MaintenancePdfOptions {
  reportType: PdfReportModule;
  title?: string;
  records: any[];
  userFullName?: string;
  userRole?: string;
  userAuthority?: string;
  division?: string;
  subDivision?: string;
  substation?: string;
  voltageLevel?: string;
  transformerName?: string;
  filterDate?: string;
  filteredStaff?: string;
  criteria?: MaintenanceReportFilterCriteria;
  customFilename?: string;
}

function buildPdfTableSpec(
  reportType: PdfReportModule,
  records: any[]
): { head: string[][]; body: (string | number)[][]; columnStyles: Record<number, any> } {
  const formatJeRemarkText = (rec: any): string => {
    if (rec.jeRemark && rec.jeRemark.trim()) {
      const author = rec.actionTakenBy || 'JE (Test)';
      return `"${rec.jeRemark.trim()}"\n— By: ${author}`;
    }
    return '—';
  };

  const formatAeClosureText = (rec: any): string => {
    const closer = rec.closedBy || rec.remarkGivenBy;
    const supRemark = (rec.supervisoryRemarks || '').trim();

    if (rec.ticketStatus === 'CLOSED' || rec.ticketStatus === 'RESOLVED / CLOSED' || closer) {
      const closerName = closer || 'AE Meter / EE (Test)';
      if (supRemark && supRemark !== 'Completed') {
        return `"${supRemark}"\n— Closed By: ${closerName}`;
      }
      return `Closed By: ${closerName}\n(No remark added)`;
    }
    if (supRemark && supRemark !== 'Completed') {
      return `"${supRemark}"`;
    }
    return '—';
  };

  if (reportType === 'BREAKER' || reportType === 'TRANSFORMER') {
    return {
      head: [
        [
          'Ticket ID',
          'Feeder Name',
          'Date',
          'Defect Identified',
          'Material Required',
          'Action Taken',
          'Rectified By (JE Test)',
          'JE (Test) Remark & Name',
          'AE Meter / EE Supervision Remark & Name',
          'Status',
        ],
      ],
      body: records.map((rec, idx) => {
        const ticketId = resolveRecordTicketId(rec, idx + 1);
        return [
          ticketId,
          reportType === 'TRANSFORMER' ? formatTransformerFeederDisplay(rec) : formatBreakerFeederDisplay(rec),
          formatBreakerDateDDMMYYYY(rec.date),
          formatBreakerDefectIdentified(rec),
          (rec.materialRequired || '—').toString().trim() || '—',
          (rec.actionTaken || '—').toString().trim() || '—',
          (rec.actionTakenBy || (rec.actionTaken ? 'JE (Test)' : '—')).toString().trim(),
          formatBreakerJeRemarkAndName(rec),
          formatBreakerSupRemarkAndName(rec),
          normalizeBreakerStatusLabel(rec),
        ];
      }),
      columnStyles: {
        0: { cellWidth: 26, halign: 'center' },
        1: { cellWidth: 24 },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 38 },
        4: { cellWidth: 24 },
        5: { cellWidth: 28 },
        6: { cellWidth: 25 },
        7: { cellWidth: 31 },
        8: { cellWidth: 43 },
        9: { cellWidth: 20, halign: 'center' },
      },
    };
  }

  if (reportType === 'RELAY') {
    return {
      head: [
        [
          'S.No',
          'Date & Time',
          'Division',
          'Sub-Division',
          'Sub-Station',
          'Feeder Name',
          'CTR',
          'I>',
          't>',
          'I>>',
          't>>',
          'Io>',
          'to>',
          'Io>>',
          'to>>',
          'Logged By',
          'Remarks (with Reviewer)',
        ],
      ],
      body: records.map((rec, idx) => [
        idx + 1,
        `${rec.date || ''}\n${rec.time || ''}`.trim() || '—',
        rec.division || '—',
        rec.subDivision || '—',
        rec.substation || '—',
        formatRelayFeederName(rec),
        rec.ctr || '—',
        rec.i_pickup || '—',
        rec.t_delay || '—',
        rec.i_highset || '—',
        rec.t_highset || '—',
        rec.io_pickup || '—',
        rec.to_delay || '—',
        rec.io_highset || '—',
        rec.to_highset || '—',
        `${rec.officerName || 'Officer'}\n(${rec.role || ''}${rec.authority ? ` • ${rec.authority}` : ''})`,
        formatRelayRemarksWithReviewer(rec),
      ]),
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 18, halign: 'center' },
        2: { cellWidth: 15 },
        3: { cellWidth: 15 },
        4: { cellWidth: 22 },
        5: { cellWidth: 24 },
        6: { cellWidth: 13, halign: 'center' },
        7: { cellWidth: 10, halign: 'center' },
        8: { cellWidth: 10, halign: 'center' },
        9: { cellWidth: 11, halign: 'center' },
        10: { cellWidth: 11, halign: 'center' },
        11: { cellWidth: 10, halign: 'center' },
        12: { cellWidth: 10, halign: 'center' },
        13: { cellWidth: 11, halign: 'center' },
        14: { cellWidth: 11, halign: 'center' },
        15: { cellWidth: 25 },
        16: { cellWidth: 39 },
      },
    };
  }

  if (reportType === 'TESTING') {
    return {
      head: [
        [
          'S.No',
          'Date & Time',
          'Sub-Station & Division',
          'Transformer & Test Type',
          'Megger (HV-LV / HV-E / LV-E)',
          'Oil BDV / PPM / WR',
          'Tested By',
          'Remarks & Supervisory Trail',
        ],
      ],
      body: records.map((rec, idx) => [
        idx + 1,
        `${rec.date || ''}\n${rec.time || ''}`.trim() || '—',
        `${rec.substation || '—'}\n(${rec.division || '—'} / ${rec.subDivision || '—'})`,
        `${rec.transformerName || '—'}\n${rec.testingType || 'Diagnostic Test'}`,
        `HV-LV: ${rec.hvLvMegger || '—'}\nHV-E: ${rec.hvEMegger || '—'}\nLV-E: ${rec.lvEMegger || '—'}`,
        `BDV: ${rec.oilBdv || '—'} kV\nPPM: ${rec.moisturePpm || '—'}\nStatus: ${rec.protectionStatus || 'Normal'}`,
        `${rec.officerName || 'Officer'}\n(${rec.role || ''}, ${rec.authority || ''})`,
        [rec.remarks ? `Note: ${rec.remarks}` : '', rec.supervisoryRemarks ? `Review: ${rec.supervisoryRemarks}` : '']
          .filter(Boolean)
          .join('\n') || '—',
      ]),
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 22, halign: 'center' },
        2: { cellWidth: 34 },
        3: { cellWidth: 40 },
        4: { cellWidth: 36 },
        5: { cellWidth: 34 },
        6: { cellWidth: 32 },
        7: { cellWidth: 67 },
      },
    };
  }

  if (reportType === 'ACTIVITY') {
    return {
      head: [
        [
          'S.No',
          'Date & Time',
          'Activity Type',
          'Module',
          'Sub-Station & Feeder / Bay',
          'Details / Summary',
          'Remarks / Status',
        ],
      ],
      body: records.map((rec, idx) => [
        idx + 1,
        `${rec.date || ''}\n${rec.time || ''}`.trim() || '—',
        rec.type === 'REMARK_GIVEN' ? 'Remark / Action' : 'Entry Created',
        rec.moduleLabel || rec.module || '—',
        `${rec.substation || '—'}${rec.feederOrEquipment ? `\n${rec.feederOrEquipment}` : ''}`,
        rec.details || '—',
        [rec.remarkContent ? `Remark: ${rec.remarkContent}` : '', rec.statusOrTicket ? `Status: ${rec.statusOrTicket}` : '']
          .filter(Boolean)
          .join('\n') || '—',
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 26, halign: 'center' },
        2: { cellWidth: 28 },
        3: { cellWidth: 34 },
        4: { cellWidth: 44 },
        5: { cellWidth: 74 },
        6: { cellWidth: 57 },
      },
    };
  }

  // TELEMETRY (V & I)
  return {
    head: [
      [
        '#',
        'Date & Time',
        'Sub-Station',
        'Feeder (In / Out)',
        'Meter No.',
        'Voltage (kV/V)',
        'Current (A)',
        'Field SIR',
        'Logged By',
        'Supervisory Remarks',
      ],
    ],
    body: records.map((rec, idx) => [
      idx + 1,
      `${rec.date || ''}\n${rec.time || ''}`,
      rec.substation || '—',
      `${rec.incomingFeeder || 'Main Incomer'}\n${rec.outgoingFeeder || ''}`.trim(),
      rec.meterNumber || '—',
      `R: ${rec.vr || '—'}\nY: ${rec.vy || '—'}\nB: ${rec.vb || '—'}`,
      `R: ${rec.ir || '—'}\nY: ${rec.iy || '—'}\nB: ${rec.ib || '—'}`,
      rec.sir || rec.tg2Sir || 'Normal',
      `${rec.clerkName || rec.officerName || 'Staff'}\n(${rec.role || ''} • ${rec.authority || ''})`,
      rec.supervisoryRemarks || 'Completed / No Remarks',
    ]),
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 26 },
      3: { cellWidth: 38 },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: 24, halign: 'center' },
      6: { cellWidth: 24, halign: 'center' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 28, halign: 'center' },
      9: { cellWidth: 58 },
    },
  };
}

function drawDocumentBanner(doc: jsPDF, pageWidth: number, subtitle: string) {
  doc.setFillColor(0, 51, 102);
  doc.rect(0, 0, pageWidth, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 51, 102);
  doc.text('UTTAR PRADESH POWER CORPORATION LIMITED (UPPCL)', pageWidth / 2, 11.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'SUB-STATION OPERATIONS & MAINTENANCE DEPARTMENT • DISTRIBUTION & TESTING WINGS',
    pageWidth / 2,
    16,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(subtitle, pageWidth / 2, 21.5, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(12, 24, pageWidth - 12, 24);
}

function drawBreakerTemplateHeader(doc: jsPDF, pageWidth: number) {
  const margin = 10;
  try {
    if (UPPCL_LOGO_BASE64) {
      doc.addImage(UPPCL_LOGO_BASE64, 'JPEG', margin + 2, 5.5, 17, 17);
    }
  } catch (e) {
    console.warn('Failed to render UPPCL emblem in Breaker PDF header:', e);
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(0, 0, 0);
  doc.text('ELECTRICAL TEST DIVISION', pageWidth / 2, 11, { align: 'center' });

  doc.setFontSize(11);
  doc.text('KATJU MARG, OPPOSITE CIRCUIT HOUSE', pageWidth / 2, 16.5, { align: 'center' });
  doc.text('BAREILLY', pageWidth / 2, 21.5, { align: 'center' });

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.line(margin, 24.5, pageWidth - margin, 24.5);
}

/**
 * Generates and downloads an official UPPCL Breaker or Power Transformer Maintenance Register PDF
 * matching the official Excel template layout cell-for-cell.
 */
function exportMaintenanceTemplatePDF(
  mode: 'BREAKER' | 'TRANSFORMER',
  options: MaintenancePdfOptions
): void {
  const {
    records = [],
    division,
    subDivision,
    substation,
    voltageLevel,
    transformerName,
    filterDate,
    criteria,
    customFilename,
  } = options;

  let displayPeriod = filterDate || '';
  if (criteria) {
    displayPeriod = formatReportPeriodLabel(
      criteria.dateMode,
      criteria.singleDate,
      criteria.startDate,
      criteria.endDate,
      'All Dates'
    );
  }

  const resolved = resolveBreakerReportMetadata(records, {
    division:
      division || (criteria?.division && criteria.division !== 'ALL' ? criteria.division : undefined),
    subDivision:
      subDivision ||
      (criteria?.subDivision && criteria.subDivision !== 'ALL' ? criteria.subDivision : undefined),
    substation:
      substation ||
      (criteria?.substation && criteria.substation !== 'ALL' ? criteria.substation : undefined),
    voltageLevel,
    transformerName,
    datePeriod: displayPeriod || undefined,
  });

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 10;

  drawBreakerTemplateHeader(doc, pageWidth);

  // Substation & Filter Metadata Block (Rows 5-8 equivalent)
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  doc.text('NAME OF DIVISION', margin, 30.5);
  doc.text(':', margin + 45, 30.5);
  doc.text(resolved.division, margin + 49, 30.5);

  doc.text('TESTING DATE', pageWidth - margin - 88, 30.5);
  doc.text(':', pageWidth - margin - 57, 30.5);
  doc.text(resolved.testingDate, pageWidth - margin - 53, 30.5);

  doc.text('NAME OF SUB DIVISION', margin, 36);
  doc.text(':', margin + 45, 36);
  doc.text(resolved.subDivision, margin + 49, 36);

  doc.text('NAME OF SUB STATION', margin, 41.5);
  doc.text(':', margin + 45, 41.5);
  doc.text(resolved.substation, margin + 49, 41.5);

  doc.text(mode === 'TRANSFORMER' ? 'Tranformer Name' : 'Voltage ', margin, 47);
  doc.text(':', margin + 45, 47);
  doc.text(mode === 'TRANSFORMER' ? resolved.transformerName : resolved.voltage, margin + 49, 47);

  const { head, body, columnStyles } = buildPdfTableSpec(mode, records);
  const emptyRow = [
    '—',
    '—',
    '—',
    mode === 'TRANSFORMER'
      ? 'No Power Transformer Maintenance records found for the selected filter criteria.'
      : 'No Breaker Maintenance records found for the selected filter criteria.',
    '—',
    '—',
    '—',
    '—',
    '—',
    '—',
  ];

  autoTable(doc, {
    head,
    body: body.length > 0 ? body : [emptyRow],
    startY: 52,
    margin: { left: margin, right: margin, bottom: 26 },
    styles: {
      font: 'times',
      fontSize: 8.5,
      textColor: [0, 0, 0],
      cellPadding: 2,
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [0, 0, 0],
      font: 'times',
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
    },
    columnStyles,
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawBreakerTemplateHeader(doc, pageWidth);
      }
      doc.setFont('times', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        mode === 'TRANSFORMER'
          ? 'UPPCL Electrical Test Division, Katju Marg, Bareilly • Official Power Transformer Maintenance Report'
          : 'UPPCL Electrical Test Division, Katju Marg, Bareilly • Official Breaker Maintenance Report',
        margin,
        pageHeight - 5
      );
      doc.text(`Page ${data.pageNumber} of ${doc.getNumberOfPages()}`, pageWidth - margin, pageHeight - 5, {
        align: 'right',
      });
    },
  });

  // Official Signatory Footer Row: SSO ON DUTY | JE (D) | SDO | JE (M) | AE (M) | EE (D) | EE (T)
  const finalY = (doc as any).lastAutoTable?.finalY || 140;
  let sigY = finalY + 14;
  if (sigY + 12 > pageHeight - 8) {
    doc.addPage();
    drawBreakerTemplateHeader(doc, pageWidth);
    sigY = 44;
  }

  const signatoryLabels = ['SSO ON DUTY', 'JE (D)', 'SDO', 'JE (M)', 'AE (M)', 'EE (D)', 'EE (T)'];
  const usableWidth = pageWidth - margin * 2;
  const colW = usableWidth / signatoryLabels.length;

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);

  signatoryLabels.forEach((label, idx) => {
    const centerX = margin + colW * idx + colW / 2;
    doc.setLineDashPattern([1, 1], 0);
    doc.line(centerX - 14, sigY - 5, centerX + 14, sigY - 5);
    doc.setLineDashPattern([], 0);
    doc.text(label, centerX, sigY, { align: 'center' });
  });

  let resolvedFilename = customFilename;
  if (!resolvedFilename) {
    if (criteria) {
      resolvedFilename = generateReportFilename(mode, criteria);
    } else {
      const cleanSub = resolved.substation.replace(/[^a-zA-Z0-9]/g, '_');
      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      resolvedFilename = `UPPCL_${mode}_${cleanSub}_${todayStr}.pdf`;
    }
  }

  doc.save(resolvedFilename);
}

export function exportBreakerMaintenancePDF(options: MaintenancePdfOptions): void {
  exportMaintenanceTemplatePDF('BREAKER', options);
}

export function exportTransformerMaintenancePDF(options: MaintenancePdfOptions): void {
  exportMaintenanceTemplatePDF('TRANSFORMER', options);
}

/**
 * Generates and downloads an official UPPCL Sub-Station Maintenance / Relay / Testing Collection PDF.
 */
export function generateMaintenancePdf(options: MaintenancePdfOptions): void {
  if (options.reportType === 'BREAKER') {
    exportBreakerMaintenancePDF(options);
    return;
  }
  if (options.reportType === 'TRANSFORMER') {
    exportTransformerMaintenancePDF(options);
    return;
  }
  const {
    reportType,
    title,
    records,
    userFullName = 'Authorized Officer',
    userRole = 'Officer',
    userAuthority = 'UPPCL',
    division,
    subDivision,
    substation,
    filterDate,
    filteredStaff,
    criteria,
    customFilename,
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });

  const sampleRec = records[0] || {};
  const activeSubstation =
    substation ||
    (criteria?.substation && criteria.substation !== 'ALL' ? criteria.substation : null) ||
    sampleRec.substation ||
    'All Sub-Stations';
  const activeDivision =
    division ||
    (criteria?.division && criteria.division !== 'ALL' ? criteria.division : null) ||
    sampleRec.division ||
    'All Divisions';
  const activeSubDivision =
    subDivision ||
    (criteria?.subDivision && criteria.subDivision !== 'ALL' ? criteria.subDivision : null) ||
    sampleRec.subDivision ||
    'All Sub-Divisions';

  let displayPeriod = filterDate || 'All Dates';
  if (criteria) {
    displayPeriod = formatReportPeriodLabel(
      criteria.dateMode,
      criteria.singleDate,
      criteria.startDate,
      criteria.endDate,
      'All Dates'
    );
  }

  const activeFilteredStaff =
    filteredStaff ||
    (criteria?.loggedBy && criteria.loggedBy !== 'ALL' ? criteria.loggedBy : null) ||
    'All Staff';
  const generatedByLabel = `${userFullName} (${userRole}${userAuthority ? `, ${userAuthority}` : ''})`;

  const defaultSubtitle =
    reportType === 'RELAY'
      ? 'SIR Relay & Feeder Relay Protection Settings Register'
      : reportType === 'TESTING'
      ? 'Power Transformer Testing Diagnostics Register'
      : reportType === 'ACTIVITY'
      ? 'User Activity, Submissions & Remarks History'
      : 'Instantaneous Telemetry (V & I) Operations Register';

  drawDocumentBanner(doc, pageWidth, title || defaultSubtitle);

  // 2-Column Metadata Grid
  const startY = 26;
  const cardHeight = 22;
  const margin = 12;
  const gap = 6;
  const colWidth = (pageWidth - margin * 2 - gap) / 2;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, startY, colWidth, cardHeight, 1.5, 1.5, 'FD');

  const rightX = margin + colWidth + gap;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(rightX, startY, colWidth, cardHeight, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('SUB-STATION:', margin + 4, startY + 5.5);
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(String(activeSubstation), margin + 30, startY + 5.5);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('DIVISION / SUB-DIV:', margin + 4, startY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`${activeDivision} / ${activeSubDivision}`, margin + 36, startY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('REPORT PERIOD:', margin + 4, startY + 17.5);
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(String(displayPeriod), margin + 32, startY + 17.5);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('FILTERED BY STAFF:', rightX + 4, startY + 5.5);
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(String(activeFilteredStaff), rightX + 36, startY + 5.5);

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('GENERATED ON:', rightX + 4, startY + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`${dateStr} at ${timeStr} • Total Entries: ${records.length}`, rightX + 30, startY + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('GENERATED BY:', rightX + 4, startY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(generatedByLabel, rightX + 30, startY + 17.5);

  const { head, body, columnStyles } = buildPdfTableSpec(reportType, records);
  const colCount = head[0]?.length || 9;
  const emptyRow = Array.from({ length: colCount }, (_, i) =>
    i === Math.min(3, colCount - 1) ? 'No records found matching the filter criteria.' : '—'
  );

  autoTable(doc, {
    head,
    body: body.length > 0 ? body : [emptyRow],
    startY: 51,
    margin: { left: 12, right: 12, bottom: 28 },
    styles: {
      fontSize: reportType === 'RELAY' ? 6.5 : 7.5,
      textColor: [15, 23, 42],
      cellPadding: reportType === 'RELAY' ? 1.4 : 2,
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [0, 51, 102],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: reportType === 'RELAY' ? 6.5 : 7.5,
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawDocumentBanner(doc, pageWidth, title || defaultSubtitle);
      }

      const pageStr = `Page ${data.pageNumber} of ${doc.getNumberOfPages()}`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);

      doc.text(
        'UPPCL Sub-Station Operations & Maintenance Portal • Official Certified Record',
        12,
        pageHeight - 6
      );
      doc.text(pageStr, pageWidth - 12, pageHeight - 6, { align: 'right' });
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 150;
  const signatureHeight = 22;

  if (finalY + signatureHeight > pageHeight - 12) {
    doc.addPage();
    drawDocumentBanner(doc, pageWidth, title || defaultSubtitle);
    renderSignatureBlocks(doc, 40, pageWidth, reportType, records, userFullName, userRole);
  } else {
    renderSignatureBlocks(
      doc,
      Math.max(finalY + 6, pageHeight - 26),
      pageWidth,
      reportType,
      records,
      userFullName,
      userRole
    );
  }

  let resolvedFilename = customFilename;
  if (!resolvedFilename) {
    if (criteria) {
      resolvedFilename = generateReportFilename(reportType, criteria);
    } else {
      const cleanSub = String(activeSubstation).replace(/[^a-zA-Z0-9]/g, '_');
      const cleanDate = dateStr.replace(/[^a-zA-Z0-9]/g, '-');
      resolvedFilename = `UPPCL_${reportType}_${cleanSub}_${cleanDate}.pdf`;
    }
  }

  doc.save(resolvedFilename);
}

/**
 * Generates an official single-record A4 PDF dossier with complete field details & remark audit trail.
 */
export function generateSingleRecordPdf(options: {
  module: PdfReportModule;
  record: any;
  userFullName?: string;
  userRole?: string;
  userAuthority?: string;
}): void {
  const { module, record, userFullName = 'Officer', userRole = '', userAuthority = '' } = options;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const subtitle =
    module === 'BREAKER'
      ? 'Individual Breaker Maintenance & Ticket Record'
      : module === 'TRANSFORMER'
      ? 'Individual Power Transformer Maintenance & Ticket Record'
      : module === 'RELAY'
      ? 'Individual SIR Relay / Protection Setting Record'
      : module === 'TESTING'
      ? 'Individual Power Transformer Diagnostic Test Record'
      : 'Individual Instantaneous Telemetry (V & I) Record';

  drawDocumentBanner(doc, pageWidth, subtitle);

  const pairs: [string, string][] = [
    ['Entry / Row ID', `#${record.id || '—'} (Sheet Row #${record.rowIndex || '—'})`],
    ['Sub-Station', record.substation || '—'],
    ['Division / Sub-Division', `${record.division || '—'} / ${record.subDivision || '—'}`],
    ['Date & Time', `${record.date || '—'} ${record.time || ''}`.trim()],
    [
      'Submitted By',
      `${record.clerkName || record.officerName || 'Officer'} (${record.role || ''}${record.authority ? `, ${record.authority}` : ''})`,
    ],
  ];

  if (module === 'TELEMETRY') {
    pairs.push(
      ['Incoming Feeder', record.incomingFeeder || '—'],
      ['Outgoing Feeder', record.outgoingFeeder || '—'],
      ['Meter Number & Make', `${record.meterNumber || '—'} (${record.meterMake || '—'})`],
      ['Bus Voltages (VR / VY / VB)', `${record.vr || '—'} / ${record.vy || '—'} / ${record.vb || '—'}`],
      ['Feeder Currents (IR / IY / IB)', `${record.ir || '—'} A / ${record.iy || '—'} A / ${record.ib || '—'} A`],
      ['Field SIR', record.sir || record.tg2Sir || 'Normal']
    );
  } else if (module === 'RELAY') {
    pairs.push(
      ['Feeder Name', formatRelayFeederName(record)],
      ['CTR (Current Transformer Ratio)', record.ctr || '—'],
      ['I> (Phase O/C Low-Set Pickup)', record.i_pickup || '—'],
      ['t> (Phase O/C Low-Set Delay)', record.t_delay || '—'],
      ['I>> (Phase O/C High-Set Pickup)', record.i_highset || '—'],
      ['t>> (Phase O/C High-Set Delay)', record.t_highset || '—'],
      ['Io> (Earth Fault Low-Set Pickup)', record.io_pickup || '—'],
      ['to> (Earth Fault Low-Set Delay)', record.to_delay || '—'],
      ['Io>> (Earth Fault High-Set Pickup)', record.io_highset || '—'],
      ['to>> (Earth Fault High-Set Delay)', record.to_highset || '—'],
      ['Relay Remark', record.relayRemark || '—'],
      ['Officer SIR / Status', record.officerSir || '—']
    );
  } else if (module === 'BREAKER' || module === 'TRANSFORMER') {
    pairs.push(
      ['Ticket ID', resolveRecordTicketId(record)],
      ['Ticket Status', record.ticketStatus || 'OPEN (Defect Reported)'],
      [module === 'BREAKER' ? 'Voltage Level' : 'Power Transformer', module === 'BREAKER' ? record.voltageLevel || '11KV' : record.transformerName || '—'],
      ['Feeder / Bay Name', record.feederName || record.outgoingFeeder || record.incomingFeeder || '—'],
      ['Defect / Shortcoming', record.defect || '—'],
      ['Reported By (Dist.)', record.defectReportedBy || record.reportedBy || record.officerName || '—'],
      ['Material Required', record.materialRequired || '—'],
      ['Action Taken', record.actionTaken || '—'],
      ['Rectified By (JE Test)', record.actionTakenBy || '—'],
      ['JE (Test) Remark', record.jeRemark || '—'],
      ['Closed By', record.closedBy || record.remarkGivenBy || '—']
    );
  } else {
    pairs.push(
      ['Power Transformer', record.transformerName || '—'],
      ['Testing Type', record.testingType || 'Routine Diagnostic Testing'],
      ['Megger (HV-LV / HV-E / LV-E)', `${record.hvLvMegger || '—'} / ${record.hvEMegger || '—'} / ${record.lvEMegger || '—'} MΩ`],
      ['Polarization Index (PI)', record.polarizationIndex || '—'],
      ['Oil BDV / Moisture (PPM)', `${record.oilBdv || '—'} kV / ${record.moisturePpm || '—'} PPM`],
      ['Winding Resistance', `${record.windingResistance || '—'} Ω`],
      ['Protection Status', record.protectionStatus || 'Normal'],
      ['Officer Remark', record.remarks || '—']
    );
  }

  autoTable(doc, {
    head: [['PARAMETER / ATTRIBUTE', 'RECORDED VALUE']],
    body: pairs,
    startY: 28,
    margin: { left: 12, right: 12 },
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [0, 51, 102], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 124 },
    },
  });

  const remarkLines = String(record.supervisoryRemarks || '').split('\n').filter(Boolean);
  const remarkRows =
    remarkLines.length > 0
      ? remarkLines.map((line: string, idx: number) => [`#${idx + 1}`, line])
      : [['—', 'Pending Supervisory Review — No supervisory remarks appended yet.']];

  const afterDetailsY = ((doc as any).lastAutoTable?.finalY || 130) + 6;
  autoTable(doc, {
    head: [['S.NO', 'SUPERVISORY REMARKS & AUDIT TRAIL']],
    body: remarkRows,
    startY: afterDetailsY,
    margin: { left: 12, right: 12, bottom: 28 },
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 170 },
    },
  });

  const afterRemarksY = (doc as any).lastAutoTable?.finalY || 190;
  if (afterRemarksY + 24 < pageHeight - 10) {
    renderSignatureBlocks(doc, Math.max(afterRemarksY + 8, pageHeight - 30), pageWidth, module, [record], userFullName, userRole);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated by ${userFullName} (${userRole}${userAuthority ? `, ${userAuthority}` : ''}) • UPPCL Official Dossier`, 12, pageHeight - 6);

  const cleanSub = (record.substation || 'Station').replace(/[^a-zA-Z0-9]/g, '_');
  const resolvedTkt = resolveRecordTicketId(record);
  const cleanId = String(resolvedTkt !== '—' ? resolvedTkt : record.id || record.rowIndex || '1').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`UPPCL_${module}_Entry_${cleanSub}_${cleanId}.pdf`);
}

/**
 * Generates a single combined UPPCL Master PDF containing filtered records across ALL 5 operational modules.
 */
export function generateMasterAllModulesPdf(params: {
  telemetryRecords: any[];
  relayRecords: any[];
  breakerRecords: any[];
  transformerRecords: any[];
  testingRecords: any[];
  userFullName?: string;
  userRole?: string;
  userAuthority?: string;
  substation?: string;
  division?: string;
  subDivision?: string;
  periodLabel?: string;
  staffLabel?: string;
}): void {
  const {
    telemetryRecords,
    relayRecords,
    breakerRecords,
    transformerRecords,
    testingRecords,
    userFullName = 'Authorized Officer',
    userRole = 'Officer',
    userAuthority = 'UPPCL',
    substation = 'All Sub-Stations',
    division = 'All Divisions',
    subDivision = 'All Sub-Divisions',
    periodLabel = 'All Dates',
    staffLabel = 'All Staff',
  } = params;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const sections: { type: PdfReportModule; heading: string; list: any[] }[] = [
    { type: 'TELEMETRY', heading: 'SECTION 1: INSTANTANEOUS TELEMETRY (V & I)', list: telemetryRecords },
    { type: 'RELAY', heading: 'SECTION 2: SIR RELAY & RELAY PROTECTION SETTINGS', list: relayRecords },
    { type: 'BREAKER', heading: 'SECTION 3: BREAKER MAINTENANCE & TICKET REGISTER', list: breakerRecords },
    { type: 'TRANSFORMER', heading: 'SECTION 4: POWER TRANSFORMER MAINTENANCE REGISTER', list: transformerRecords },
    { type: 'TESTING', heading: 'SECTION 5: POWER TRANSFORMER TESTING DIAGNOSTICS', list: testingRecords },
  ];

  drawDocumentBanner(doc, pageWidth, 'MASTER COMBINED OPERATIONS & MAINTENANCE REPORT (ALL 5 MODULES)');

  // Master Summary Band
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Sub-Station: ${substation}  |  Division / Sub-Div: ${division} / ${subDivision}  |  ${periodLabel}  |  Staff: ${staffLabel}`,
    12,
    30
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Totals — Telemetry: ${telemetryRecords.length}  •  Relay/SIR: ${relayRecords.length}  •  Breaker Maint.: ${breakerRecords.length}  •  Transformer Maint.: ${transformerRecords.length}  •  Transformer Testing: ${testingRecords.length}   |   Generated by ${userFullName} (${userRole}, ${userAuthority})`,
    12,
    35
  );

  let cursorY = 40;

  sections.forEach((sec, secIdx) => {
    if (secIdx > 0) {
      if (cursorY > pageHeight - 55) {
        doc.addPage();
        drawDocumentBanner(doc, pageWidth, 'MASTER COMBINED OPERATIONS & MAINTENANCE REPORT (ALL 5 MODULES)');
        cursorY = 29;
      } else {
        cursorY += 6;
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 51, 102);
    doc.text(`${sec.heading} (${sec.list.length} records)`, 12, cursorY);

    const { head, body, columnStyles } = buildPdfTableSpec(sec.type, sec.list);
    const colCount = head[0]?.length || 8;
    const emptyRow = Array.from({ length: colCount }, (_, i) =>
      i === Math.min(2, colCount - 1) ? 'No matching entries in this module for active filter.' : '—'
    );

    autoTable(doc, {
      head,
      body: body.length > 0 ? body : [emptyRow],
      startY: cursorY + 2.5,
      margin: { left: 12, right: 12, bottom: 16 },
      styles: {
        fontSize: sec.type === 'RELAY' ? 6.8 : 7.2,
        textColor: [15, 23, 42],
        cellPadding: 1.8,
        overflow: 'linebreak',
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: [0, 51, 102],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7,
        halign: 'center',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles,
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawDocumentBanner(doc, pageWidth, 'MASTER COMBINED OPERATIONS & MAINTENANCE REPORT (ALL 5 MODULES)');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.text('UPPCL Master Certified Report', 12, pageHeight - 5);
        doc.text(`Page ${data.pageNumber}`, pageWidth - 12, pageHeight - 5, { align: 'right' });
      },
    });

    cursorY = (doc as any).lastAutoTable?.finalY || cursorY + 20;
  });

  const cleanSub = String(substation).replace(/[^a-zA-Z0-9]/g, '_');
  const dateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  doc.save(`UPPCL_Master_Combined_Report_${cleanSub}_${dateStr}.pdf`);
}

function renderSignatureBlocks(
  doc: jsPDF,
  startY: number,
  pageWidth: number,
  reportType?: string,
  records: any[] = [],
  userFullName?: string,
  userRole?: string
): void {
  const margin = 12;

  if (reportType === 'BREAKER' || reportType === 'TRANSFORMER') {
    const gap = 6;
    const totalWidth = pageWidth - margin * 2;
    const boxWidth = (totalWidth - gap * 2) / 3;
    const boxHeight = 20;

    const firstWithReporter = records.find((r) => r.defectReportedBy || r.reportedBy);
    const reportedByName =
      firstWithReporter?.defectReportedBy ||
      firstWithReporter?.reportedBy ||
      firstWithReporter?.officerName ||
      'Distribution Officer';

    const firstWithJe = records.find(
      (r) => r.actionTakenBy && (r.actionTakenBy.includes('JE') || r.actionTakenBy.includes('TEST'))
    );
    const fallbackJe = records.find((r) => r.actionTakenBy)?.actionTakenBy;
    const jeTestName =
      firstWithJe?.actionTakenBy ||
      fallbackJe ||
      (userRole?.includes('JE') ? `${userFullName || 'Staff'} (JE Test)` : 'JE (Test)');

    const firstWithCloser = records.find(
      (r) => r.closedBy || (r.remarkGivenBy && (r.remarkGivenBy.includes('AE') || r.remarkGivenBy.includes('EE')))
    );
    const fallbackCloser = records.find((r) => r.closedBy || r.remarkGivenBy);
    let aeEeName =
      firstWithCloser?.closedBy ||
      firstWithCloser?.remarkGivenBy ||
      fallbackCloser?.closedBy ||
      fallbackCloser?.remarkGivenBy;
    if (!aeEeName && userRole && (userRole.includes('AE') || userRole.includes('EE'))) {
      aeEeName = `${userFullName || 'Officer'} (${userRole})`;
    }
    if (!aeEeName) {
      aeEeName = 'AE Meter / EE (Test)';
    }

    const blocks = [
      {
        primary: '[ Reported By (Dist.) ]',
        designation: 'Junior Engineer / SDO',
        attributedName: reportedByName,
        subtext: 'Distribution Reporting Authority',
      },
      {
        primary: '[ Action & Remark By (JE Test) ]',
        designation: 'Junior Engineer (Test)',
        attributedName: jeTestName,
        subtext: 'Rectification & Field Test Action',
      },
      {
        primary: '[ Final Closure & Remark By ]',
        designation: 'AE Meter / EE (Test)',
        attributedName: aeEeName,
        subtext: 'Supervision Approval & Closure',
      },
    ];

    blocks.forEach((r, idx) => {
      const x = margin + idx * (boxWidth + gap);

      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(255, 255, 255);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, startY, boxWidth, boxHeight, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 51, 102);
      doc.text(r.primary, x + boxWidth / 2, startY + 4, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(30, 41, 59);
      doc.text(r.designation, x + boxWidth / 2, startY + 7.5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(3, 105, 161);
      const cleanAttributed = r.attributedName.length > 45 ? `${r.attributedName.slice(0, 42)}...` : r.attributedName;
      doc.text(cleanAttributed, x + boxWidth / 2, startY + 11.5, { align: 'center' });

      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([1, 1], 0);
      doc.line(x + 4, startY + 15, x + boxWidth - 4, startY + 15);
      doc.setLineDashPattern([], 0);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(r.subtext, x + 4, startY + 18.5);
      doc.text('Date: ________', x + boxWidth - 4, startY + 18.5, { align: 'right' });
    });
    return;
  }

  const gap = 4;
  const totalWidth = pageWidth - margin * 2;
  const boxWidth = (totalWidth - gap * 3) / 4;
  const boxHeight = 18;

  const roles =
    reportType === 'RELAY' || reportType === 'TESTING'
      ? [
          {
            primary: '[ Prepared / Tested By ]',
            designation: 'JMT / JE (Test)',
            subtext: 'Testing Wing',
          },
          {
            primary: '[ Checked By (JE Test) ]',
            designation: 'Junior Engineer (Test)',
            subtext: 'Section Verification',
          },
          {
            primary: '[ Verified By (AE Test) ]',
            designation: 'AE (Test / Meter)',
            subtext: 'Testing Sub-Division',
          },
          {
            primary: '[ Approved By (EE) ]',
            designation: 'EE (Test) / SE (Test)',
            subtext: 'Divisional / Circle Head',
          },
        ]
      : [
          {
            primary: '[ Prepared By / Logged By ]',
            designation: 'SSO / TG-2 / JMT',
            subtext: 'Operating Personnel',
          },
          {
            primary: '[ Checked By (JE) ]',
            designation: 'Junior Engineer (JE)',
            subtext: 'Section Incharge',
          },
          {
            primary: '[ Verified By (AE / SDO) ]',
            designation: 'Assistant Engineer / SDO',
            subtext: 'Sub-Division Incharge',
          },
          {
            primary: '[ Approved By (EE / SE) ]',
            designation: 'Executive Engineer / SE',
            subtext: 'Divisional / Circle Head',
          },
        ];

  roles.forEach((r, idx) => {
    const x = margin + idx * (boxWidth + gap);

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, boxWidth, boxHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(0, 51, 102);
    doc.text(r.primary, x + boxWidth / 2, startY + 4, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(30, 41, 59);
    doc.text(r.designation, x + boxWidth / 2, startY + 7.5, { align: 'center' });

    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(x + 4, startY + 13, x + boxWidth - 4, startY + 13);
    doc.setLineDashPattern([], 0);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    doc.text(r.subtext, x + 4, startY + 16);
    doc.text('Date: ________', x + boxWidth - 4, startY + 16, { align: 'right' });
  });
}
