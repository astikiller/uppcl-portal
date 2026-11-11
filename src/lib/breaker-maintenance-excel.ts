/**
 * UPPCL Breaker & Power Transformer Maintenance Register Excel Generator (ExcelJS)
 * Loads "/templates/BREAKER_MAINTENANCE_FORMAT.xlsx" or
 * "/templates/POWER_TRANSFORMER_MAINTENANCE_FORMAT.xlsx" via workbook.xlsx.load(buffer)
 * with full programmatic styling fallback, reproducing the exact cell coordinates,
 * merges, Times New Roman typography, thin black borders, embedded UPPCL logo in A1:A3,
 * 10-column layout (merging I:R for AE/EE Supervision Remark & Name, S for Status),
 * and the 7-column official UPPCL signatories footer.
 */

import ExcelJS from 'exceljs';
import { resolveRecordTicketId } from './ticketing';

export type MaintenanceTemplateMode = 'BREAKER' | 'TRANSFORMER';

export interface BreakerReportMetadata {
  moduleName?: string;
  userFullName?: string;
  userRole?: string;
  userAuthority?: string;
  substation?: string;
  division?: string;
  subDivision?: string;
  voltageLevel?: string;
  transformerName?: string;
  datePeriod?: string;
  loggedBy?: string;
  additionalFilters?: Record<string, string>;
}

export interface BreakerExcelOptions {
  records: any[];
  metadata?: BreakerReportMetadata;
  filename?: string;
  templateBuffer?: ArrayBuffer | Uint8Array;
  logoData?: { base64: string; extension: 'jpeg' | 'png' } | null;
}

const THIN_BLACK_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

function safeMerge(ws: ExcelJS.Worksheet, range: string) {
  try {
    const existing = ws.model.merges || [];
    if (existing.includes(range)) return;
    const [start] = range.split(':');
    if (ws.getCell(start).isMerged) return;
    ws.mergeCells(range);
  } catch {
    // Ignore if already merged under overlapping template range
  }
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function formatBreakerDateDDMMYYYY(rawDate?: string): string {
  const s = (rawDate || '').toString().trim();
  if (!s) return '—';
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}/${iso[1]}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }
  return s;
}

export function normalizeBreakerStatusLabel(rec: any): string {
  const ticketId = resolveRecordTicketId(rec);
  const raw = (rec.ticketStatus || '').toString().toUpperCase().trim();
  if (!raw) {
    return ticketId && ticketId !== '—' ? 'OPEN' : 'DIRECT ENTRY';
  }
  if (raw.includes('CLOSED')) return 'CLOSED';
  if (raw.includes('HOLD')) return 'TICKET ON HOLD';
  if (raw.includes('AWAITING')) return 'AWAITING MATERIAL';
  if (raw.includes('OPEN')) return 'OPEN';
  return raw;
}

export function formatBreakerDefectIdentified(rec: any): string {
  const defect = (rec.defect || '—').toString().trim();
  const reportedBy = (
    rec.defectReportedBy ||
    rec.reportedBy ||
    (rec.officerName
      ? `${rec.officerName}${rec.role ? ` (${rec.role})` : ''}`
      : 'Distribution Officer')
  )
    .toString()
    .trim();
  return `${defect} [Reported By: ${reportedBy}]`;
}

export function formatBreakerJeRemarkAndName(rec: any): string {
  const jeRem = (rec.jeRemark || '').toString().trim();
  const jeName = (rec.actionTakenBy || 'JE (Test)').toString().trim();
  if (jeRem) {
    return `${jeRem} — By: ${jeName}`;
  }
  return '—';
}

export function formatBreakerSupRemarkAndName(rec: any): string {
  const closer = (rec.closedBy || rec.remarkGivenBy || '').toString().trim();
  const supRemark = (rec.supervisoryRemarks || '').toString().trim();
  const statusNorm = normalizeBreakerStatusLabel(rec);

  if (supRemark && supRemark !== 'Completed') {
    const reviewer = closer || 'AE Meter / EE (Test)';
    return `${supRemark} — By: ${reviewer}`;
  }
  if (statusNorm === 'CLOSED' || closer) {
    return `Closed (No remark) — By: ${closer || 'AE Meter / EE (Test)'}`;
  }
  return '—';
}

export function formatBreakerFeederDisplay(rec: any): string {
  const feeder = (
    rec.feederName ||
    [rec.incomingFeeder, rec.outgoingFeeder]
      .filter((x) => x && x !== '(Main Incomer)')
      .join(' / ') ||
    rec.outgoingFeeder ||
    rec.incomingFeeder ||
    '—'
  )
    .toString()
    .trim();
  const volt = (rec.voltageLevel || '').toString().trim();
  return volt && !feeder.toUpperCase().includes(volt.toUpperCase())
    ? `${feeder} (${volt})`
    : feeder;
}

export function formatTransformerFeederDisplay(rec: any): string {
  const feeder = (
    rec.feederName ||
    rec.outgoingFeeder ||
    rec.incomingFeeder ||
    '—'
  )
    .toString()
    .trim();
  const tName = (rec.transformerName || '').toString().trim();
  if (feeder !== '—' && tName) {
    return `${feeder} (${tName})`;
  }
  return tName || feeder || '—';
}

export interface ResolvedBreakerMeta {
  division: string;
  subDivision: string;
  substation: string;
  voltage: string;
  transformerName: string;
  testingDate: string;
}

export function resolveBreakerReportMetadata(
  records: any[],
  metadata?: BreakerReportMetadata
): ResolvedBreakerMeta {
  const uniqueFromRecords = (key: string) =>
    Array.from(
      new Set(
        records
          .map((r) => (r?.[key] || '').toString().trim())
          .filter(Boolean)
      )
    );

  // Division & Sub-Division (supports combined "DIV / SUBDIV" strings gracefully)
  let division = (metadata?.division || '').trim();
  let subDivision = (metadata?.subDivision || '').trim();
  if (division.includes(' / ') && !subDivision) {
    const parts = division.split(' / ').map((p) => p.trim());
    division = parts[0] || '';
    subDivision = parts[1] || '';
  }

  if (!division || division.toUpperCase() === 'ALL' || division.toUpperCase() === 'ALL DIVISIONS') {
    const divs = uniqueFromRecords('division');
    division = divs.length === 1 ? divs[0] : divs.length > 1 ? divs.join(', ') : 'ALL DIVISIONS';
  }
  if (
    !subDivision ||
    subDivision.toUpperCase() === 'ALL' ||
    subDivision.toUpperCase() === 'ALL SUB-DIVISIONS'
  ) {
    const subDivs = uniqueFromRecords('subDivision');
    subDivision =
      subDivs.length === 1 ? subDivs[0] : subDivs.length > 1 ? subDivs.join(', ') : 'ALL SUB-DIVISIONS';
  }

  // Substation
  let substation = (metadata?.substation || '').trim();
  if (!substation || substation.toUpperCase() === 'ALL' || substation.toUpperCase() === 'ALL SUBSTATIONS' || substation.toUpperCase() === 'ALL SUB-STATIONS') {
    const subs = uniqueFromRecords('substation');
    substation = subs.length === 1 ? subs[0] : 'ALL SUB-STATIONS';
  }

  // Voltage Level: "33KV", "11KV", or "33KV / 11KV"
  let voltage = (metadata?.voltageLevel || '').trim().toUpperCase();
  if (!voltage || voltage === 'ALL') {
    const volts = Array.from(
      new Set(
        uniqueFromRecords('voltageLevel').map((v) =>
          v.toUpperCase().includes('33') ? '33KV' : v.toUpperCase().includes('11') ? '11KV' : v.toUpperCase()
        )
      )
    );
    if (volts.length === 1) voltage = volts[0];
    else voltage = '33KV / 11KV';
  }

  // Transformer Name (for Power Transformer Maintenance reports)
  let transformerName = (metadata?.transformerName || '').trim();
  if (
    !transformerName ||
    transformerName.toUpperCase() === 'ALL' ||
    transformerName.toUpperCase() === 'ALL TRANSFORMERS'
  ) {
    const tfs = uniqueFromRecords('transformerName');
    transformerName = tfs.length === 1 ? tfs[0] : 'ALL TRANSFORMERS';
  }

  // Testing Date / Period
  let testingDate = (metadata?.datePeriod || '').trim();
  if (!testingDate) {
    const dates = uniqueFromRecords('date').map(formatBreakerDateDDMMYYYY);
    testingDate = dates.length === 1 ? dates[0] : dates.length > 1 ? `${dates[0]} to ${dates[dates.length - 1]}` : 'All Dates';
  }

  return {
    division: division.toUpperCase(),
    subDivision: subDivision.toUpperCase(),
    substation: substation.toUpperCase(),
    voltage,
    transformerName,
    testingDate,
  };
}

export async function buildMaintenanceTemplateWorkbookExcelJS(
  mode: MaintenanceTemplateMode,
  options: BreakerExcelOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  const { records = [], metadata, templateBuffer, logoData } = options;
  const resolved = resolveBreakerReportMetadata(records, metadata);

  const templateUrl =
    mode === 'TRANSFORMER'
      ? '/templates/POWER_TRANSFORMER_MAINTENANCE_FORMAT.xlsx'
      : '/templates/BREAKER_MAINTENANCE_FORMAT.xlsx';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'UPPCL Sub-Station Operations Portal';
  workbook.created = new Date();

  let loadedFromTemplate = false;
  if (templateBuffer) {
    try {
      await workbook.xlsx.load(templateBuffer as any);
      loadedFromTemplate = workbook.worksheets.length > 0;
    } catch {
      loadedFromTemplate = false;
    }
  } else if (typeof window !== 'undefined') {
    try {
      const res = await fetch(templateUrl);
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        await workbook.xlsx.load(buffer);
        loadedFromTemplate = workbook.worksheets.length > 0;
      }
    } catch {
      loadedFromTemplate = false;
    }
  }

  const ws = loadedFromTemplate
    ? workbook.worksheets[0]
    : workbook.addWorksheet('Sheet1');

  // =========================================================================
  // 1. HEADER & LOGO BLOCK (ROWS 1-3)
  // =========================================================================
  safeMerge(ws, 'A1:A3');
  safeMerge(ws, 'B1:K1');
  safeMerge(ws, 'B2:K2');
  safeMerge(ws, 'B3:K3');

  // Clear legacy Excel #VALUE! error in A1:A3
  ['A1', 'A2', 'A3'].forEach((addr) => {
    ws.getCell(addr).value = null;
  });

  // Embed UPPCL emblem centered inside A1:A3
  if (ws.getImages().length === 0) {
    let resolvedLogo = logoData || null;
    if (!resolvedLogo && typeof window !== 'undefined') {
      const jpegUrl = await fetchImageAsDataUrl('/uppcl-logo.jpg');
      if (jpegUrl) {
        resolvedLogo = { base64: jpegUrl, extension: 'jpeg' };
      } else {
        const pngUrl = await fetchImageAsDataUrl('/mvvnl-logo.png');
        if (pngUrl) resolvedLogo = { base64: pngUrl, extension: 'png' };
      }
    }
    if (resolvedLogo?.base64) {
      const logoId = workbook.addImage({
        base64: resolvedLogo.base64,
        extension: resolvedLogo.extension,
      });
      ws.addImage(logoId, {
        tl: { col: 0.36, row: 0.12 },
        ext: { width: 58, height: 54 },
        editAs: 'oneCell',
      });
    }
  }

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 18;
  ws.getRow(3).height = 18;

  const setStyledCell = (
    addr: string,
    value: string | number | null,
    opts?: {
      bold?: boolean;
      size?: number;
      horizontal?: ExcelJS.Alignment['horizontal'];
      vertical?: ExcelJS.Alignment['vertical'];
      wrapText?: boolean;
      border?: boolean;
      fillArgb?: string;
    }
  ) => {
    const cell = ws.getCell(addr);
    cell.value = value;
    cell.font = {
      name: 'Times New Roman',
      size: opts?.size ?? 10,
      bold: opts?.bold ?? false,
      color: { argb: 'FF000000' },
    };
    cell.alignment = {
      horizontal: opts?.horizontal ?? 'left',
      vertical: opts?.vertical ?? 'middle',
      wrapText: opts?.wrapText ?? false,
    };
    if (opts?.border) {
      cell.border = THIN_BLACK_BORDER;
    }
    if (opts?.fillArgb) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: opts.fillArgb },
      };
    }
  };

  setStyledCell('B1', 'ELECTRICAL TEST DIVISION', {
    bold: true,
    size: 18,
    horizontal: 'center',
    vertical: 'middle',
  });
  setStyledCell('B2', 'KATJU MARG, OPPOSITE CIRCUIT HOUSE', {
    bold: true,
    size: 11,
    horizontal: 'center',
    vertical: 'middle',
  });
  setStyledCell('B3', 'BAREILLY', {
    bold: true,
    size: 11,
    horizontal: 'center',
    vertical: 'middle',
  });

  // =========================================================================
  // 2. SUBSTATION & FILTER METADATA BLOCK (ROWS 5-8)
  // =========================================================================
  ws.getRow(4).height = 10;
  for (let r = 5; r <= 8; r++) {
    ws.getRow(r).height = 20;
  }
  ws.getRow(9).height = 12;
  ws.getRow(10).height = 12;

  safeMerge(ws, 'C5:F5');
  safeMerge(ws, 'I5:K5');
  safeMerge(ws, 'C6:F6');
  safeMerge(ws, 'C7:F7');
  safeMerge(ws, 'C8:F8');

  setStyledCell('A5', 'NAME OF DIVISION', { bold: true, size: 10, horizontal: 'left' });
  setStyledCell('B5', ':', { bold: true, size: 10, horizontal: 'center' });
  setStyledCell('C5', resolved.division, { bold: true, size: 10, horizontal: 'left', wrapText: true });

  setStyledCell('H5', 'TESTING DATE', { bold: true, size: 10, horizontal: 'left' });
  setStyledCell('I5', resolved.testingDate, { bold: true, size: 10, horizontal: 'left', wrapText: true });

  setStyledCell('A6', 'NAME OF SUB DIVISION', { bold: true, size: 10, horizontal: 'left' });
  setStyledCell('B6', ':', { bold: true, size: 10, horizontal: 'center' });
  setStyledCell('C6', resolved.subDivision, { bold: true, size: 10, horizontal: 'left', wrapText: true });

  setStyledCell('A7', 'NAME OF SUB STATION', { bold: true, size: 10, horizontal: 'left' });
  setStyledCell('B7', ':', { bold: true, size: 10, horizontal: 'center' });
  setStyledCell('C7', resolved.substation, { bold: true, size: 10, horizontal: 'left', wrapText: true });

  setStyledCell('A8', mode === 'TRANSFORMER' ? 'Tranformer Name' : 'Voltage ', {
    bold: true,
    size: 11,
    horizontal: 'left',
  });
  setStyledCell('B8', ':', { bold: true, size: 10, horizontal: 'center' });
  setStyledCell('C8', mode === 'TRANSFORMER' ? resolved.transformerName : resolved.voltage, {
    bold: true,
    size: 10,
    horizontal: 'left',
    wrapText: true,
  });

  // =========================================================================
  // 3. MAINTENANCE TABLE HEADER (ROW 11) & DATA ROWS (ROW 12+)
  // =========================================================================
  safeMerge(ws, 'I11:R11');
  ws.getRow(11).height = 28;

  const headerMap: Record<string, string> = {
    A11: 'Ticket ID',
    B11: 'Feeder Name',
    C11: 'Date',
    D11: 'Defect Identified',
    E11: 'Material Required',
    F11: 'Action Taken',
    G11: 'Rectified By (JE Test)',
    H11: 'JE (Test) Remark & Name',
    I11: 'AE Meter / EE Supervision Remark & Name',
    S11: 'Status',
  };

  for (let c = 1; c <= 19; c++) {
    const cell = ws.getRow(11).getCell(c);
    cell.border = THIN_BLACK_BORDER;
    cell.font = {
      name: 'Times New Roman',
      size: 10,
      bold: true,
      color: { argb: 'FF000000' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
  }
  Object.entries(headerMap).forEach(([addr, text]) => {
    ws.getCell(addr).value = text;
  });

  // Populate data rows starting at Row 12
  const rowsToWrite = records.length > 0 ? records : [];
  let lastDataRow = 12;

  if (rowsToWrite.length === 0) {
    safeMerge(ws, 'A12:S12');
    ws.getRow(12).height = 26;
    for (let c = 1; c <= 19; c++) {
      const cell = ws.getRow(12).getCell(c);
      cell.border = THIN_BLACK_BORDER;
      cell.font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: 'FF475569' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
    ws.getCell('A12').value =
      mode === 'TRANSFORMER'
        ? 'No Power Transformer Maintenance records found for the selected filter criteria.'
        : 'No Breaker Maintenance records found for the selected filter criteria.';
    lastDataRow = 12;
  } else {
    rowsToWrite.forEach((rec, idx) => {
      const r = 12 + idx;
      lastDataRow = r;
      safeMerge(ws, `I${r}:R${r}`);

      const ticketId = resolveRecordTicketId(rec, idx + 1);
      const feederDisplay =
        mode === 'TRANSFORMER' ? formatTransformerFeederDisplay(rec) : formatBreakerFeederDisplay(rec);
      const dateStr = formatBreakerDateDDMMYYYY(rec.date);
      const defectStr = formatBreakerDefectIdentified(rec);
      const materialStr = (rec.materialRequired || '—').toString().trim() || '—';
      const actionStr = (rec.actionTaken || '—').toString().trim() || '—';
      const rectifiedBy = (rec.actionTakenBy || (rec.actionTaken ? 'JE (Test)' : '—')).toString().trim();
      const jeRemarkStr = formatBreakerJeRemarkAndName(rec);
      const aeSupStr = formatBreakerSupRemarkAndName(rec);
      const statusStr = normalizeBreakerStatusLabel(rec);

      const cellValues: Record<number, string> = {
        1: ticketId,
        2: feederDisplay,
        3: dateStr,
        4: defectStr,
        5: materialStr,
        6: actionStr,
        7: rectifiedBy,
        8: jeRemarkStr,
        9: aeSupStr,
        19: statusStr,
      };

      let maxLines = 1;
      for (let c = 1; c <= 19; c++) {
        const cell = ws.getRow(r).getCell(c);
        cell.border = THIN_BLACK_BORDER;
        cell.font = {
          name: 'Times New Roman',
          size: 10,
          bold: c === 1 || c === 19,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          horizontal: c === 1 || c === 3 || c === 19 ? 'center' : 'left',
          vertical: 'middle',
          wrapText: true,
        };
      }

      Object.entries(cellValues).forEach(([colIdxStr, val]) => {
        const colIdx = Number(colIdxStr);
        ws.getRow(r).getCell(colIdx).value = val;
        const approxColWidth = colIdx === 9 ? 50 : colIdx === 4 || colIdx === 8 ? 26 : 20;
        const lines = String(val)
          .split('\n')
          .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / approxColWidth)), 0);
        if (lines > maxLines) maxLines = lines;
      });

      ws.getRow(r).height = Math.max(24, maxLines * 14 + 6);
    });
  }

  // =========================================================================
  // 4. OFFICIAL UPPCL SIGNATORIES FOOTER (2 ROWS BELOW LAST DATA ROW)
  // =========================================================================
  const sigSpacerRow = lastDataRow + 1;
  ws.getRow(sigSpacerRow).height = 24;
  const sigRow = lastDataRow + 2;
  ws.getRow(sigRow).height = 22;

  const signatories: { range: string; firstCell: string; label: string }[] = [
    { range: `A${sigRow}`, firstCell: `A${sigRow}`, label: 'SSO ON DUTY' },
    { range: `B${sigRow}`, firstCell: `B${sigRow}`, label: 'JE (D)' },
    { range: `C${sigRow}:D${sigRow}`, firstCell: `C${sigRow}`, label: 'SDO' },
    { range: `E${sigRow}:F${sigRow}`, firstCell: `E${sigRow}`, label: 'JE (M)' },
    { range: `G${sigRow}:H${sigRow}`, firstCell: `G${sigRow}`, label: 'AE (M)' },
    { range: `I${sigRow}:N${sigRow}`, firstCell: `I${sigRow}`, label: 'EE (D)' },
    { range: `O${sigRow}:S${sigRow}`, firstCell: `O${sigRow}`, label: 'EE (T)' },
  ];

  signatories.forEach(({ range, firstCell, label }) => {
    if (range.includes(':')) safeMerge(ws, range);
    setStyledCell(firstCell, label, {
      bold: true,
      size: 10,
      horizontal: 'center',
      vertical: 'middle',
    });
  });

  // =========================================================================
  // 5. BALANCED COLUMN WIDTHS & LANDSCAPE A4 PRINT SETUP
  // =========================================================================
  // Ensures zero blank unbordered gaps between I and S and crisp fit-to-1-page width
  const colWidths: Record<number, number> = {
    1: 24,  // A: Ticket ID
    2: 22,  // B: Feeder Name
    3: 13,  // C: Date
    4: 28,  // D: Defect Identified
    5: 20,  // E: Material Required
    6: 24,  // F: Action Taken
    7: 20,  // G: Rectified By (JE Test)
    8: 26,  // H: JE (Test) Remark & Name
    9: 10,  // I..R merged (total ~53 chars wide; I:K = 22 for Testing Date)
    10: 6,
    11: 6,
    12: 4.5,
    13: 4.5,
    14: 4.5,
    15: 4.5,
    16: 4.5,
    17: 4.5,
    18: 4.5,
    19: 18, // S: Status
  };
  Object.entries(colWidths).forEach(([colIdxStr, width]) => {
    ws.getColumn(Number(colIdxStr)).width = width;
  });

  ws.pageSetup = {
    ...ws.pageSetup,
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };

  const cleanSub = resolved.substation.replace(/[^a-zA-Z0-9]/g, '_');
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const prefix =
    mode === 'TRANSFORMER' ? 'UPPCL_Transformer_Maintenance' : 'UPPCL_Breaker_Maintenance';
  const filename = options.filename || `${prefix}_${cleanSub}_${todayStr}.xlsx`;

  return { workbook, filename };
}

export async function buildBreakerMaintenanceWorkbookExcelJS(
  options: BreakerExcelOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  return buildMaintenanceTemplateWorkbookExcelJS('BREAKER', options);
}

export async function buildTransformerMaintenanceWorkbookExcelJS(
  options: BreakerExcelOptions
): Promise<{ workbook: ExcelJS.Workbook; filename: string }> {
  return buildMaintenanceTemplateWorkbookExcelJS('TRANSFORMER', options);
}

async function triggerExcelBufferDownload(
  workbook: ExcelJS.Workbook,
  filename: string
): Promise<string> {
  const outBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return filename;
}

export async function exportBreakerMaintenanceExcel(
  options: BreakerExcelOptions
): Promise<string> {
  const { workbook, filename } = await buildBreakerMaintenanceWorkbookExcelJS(options);
  return triggerExcelBufferDownload(workbook, filename);
}

export async function exportTransformerMaintenanceExcel(
  options: BreakerExcelOptions
): Promise<string> {
  const { workbook, filename } = await buildTransformerMaintenanceWorkbookExcelJS(options);
  return triggerExcelBufferDownload(workbook, filename);
}

