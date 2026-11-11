/**
 * UPPCL Excel (.xlsx) Export Service
 * Produces structured multi-tab Excel workbooks for collections, single records, and Master 5-module exports.
 */

import * as XLSX from 'xlsx';
import {
  exportBreakerMaintenanceExcel,
  exportTransformerMaintenanceExcel,
} from './breaker-maintenance-excel';
import { resolveRecordTicketId } from './ticketing';

export {
  exportBreakerMaintenanceExcel,
  exportTransformerMaintenanceExcel,
} from './breaker-maintenance-excel';

export interface ExcelExportMetadata {
  moduleName: string;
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

export type ExcelModuleType =
  | 'BREAKER'
  | 'TRANSFORMER'
  | 'TRANSFORMER_TESTING'
  | 'TESTING'
  | 'RELAY'
  | 'TELEMETRY'
  | 'ACTIVITY';

export interface ExcelExportOptions {
  module: ExcelModuleType;
  filename?: string;
  records: any[];
  metadata: ExcelExportMetadata;
}

/**
 * Calculates auto-fitted column widths for a worksheet.
 */
function calculateColumnWidths(dataRows: (string | number)[][], headers: string[]) {
  const colWidths = headers.map((h) => ({ wch: Math.max(h.length + 4, 14) }));

  dataRows.forEach((row) => {
    row.forEach((cell, colIdx) => {
      if (colIdx < colWidths.length) {
        const valStr = cell !== null && cell !== undefined ? String(cell) : '';
        const len = valStr.includes('\n')
          ? Math.max(...valStr.split('\n').map((l) => l.length))
          : valStr.length;
        if (len + 3 > colWidths[colIdx].wch) {
          colWidths[colIdx].wch = Math.min(len + 3, 60);
        }
      }
    });
  });

  return colWidths;
}

function createInfoSheet(
  metadata: ExcelExportMetadata,
  recordCount: number,
  extraSummaryRows: (string | number)[][] = []
): XLSX.WorkSheet {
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
    second: '2-digit',
  });

  const infoRows: (string | number)[][] = [
    ['UTTAR PRADESH POWER CORPORATION LIMITED (UPPCL)'],
    ['Sub-Station Operations & Maintenance Portal — Official Data Export'],
    [''],
    ['EXPORT METADATA SUMMARY'],
    ['Module Name', metadata.moduleName],
    [
      'Exported By',
      `${metadata.userFullName || 'Authorized Officer'} (${metadata.userRole || 'Supervisory'}, ${metadata.userAuthority || 'UPPCL'})`,
    ],
    ['Exported On', `${dateStr} at ${timeStr}`],
    ['Total Records', recordCount],
    [''],
    ['APPLIED FILTER CRITERIA'],
    ['Sub-Station', metadata.substation || 'All Sub-Stations'],
    ['Division / Sub-Division', metadata.division || 'All Divisions'],
    ['Report Period', metadata.datePeriod || 'All Dates'],
    ['Staff / Logged By', metadata.loggedBy || 'All Staff'],
  ];

  if (metadata.additionalFilters) {
    Object.entries(metadata.additionalFilters).forEach(([k, v]) => {
      infoRows.push([k, v]);
    });
  }

  if (extraSummaryRows.length > 0) {
    infoRows.push(['']);
    infoRows.push(...extraSummaryRows);
  }

  infoRows.push(['']);
  infoRows.push([
    'Confidentiality Note',
    'This Excel extract contains official operational data for authorized supervisory use only.',
  ]);

  const ws = XLSX.utils.aoa_to_sheet(infoRows);
  ws['!cols'] = [{ wch: 28 }, { wch: 55 }];
  return ws;
}

function formatJeRemark(rec: any): string {
  if (rec.jeRemark && rec.jeRemark.trim()) {
    const author = rec.actionTakenBy || 'JE (Test)';
    return `"${rec.jeRemark.trim()}" — By: ${author}`;
  }
  return '—';
}

function formatAeClosureRemark(rec: any): string {
  const closer = rec.closedBy || rec.remarkGivenBy;
  const supRemark = (rec.supervisoryRemarks || '').trim();

  if (rec.ticketStatus === 'CLOSED' || rec.ticketStatus === 'RESOLVED / CLOSED' || closer) {
    const closerName = closer || 'AE Meter / EE (Test)';
    if (supRemark && supRemark !== 'Completed') {
      return `"${supRemark}" — Closed By: ${closerName}`;
    }
    return `Closed By: ${closerName} (No remark added)`;
  }
  if (supRemark && supRemark !== 'Completed') {
    return `"${supRemark}"`;
  }
  return '—';
}

export function formatRelayRemarksWithReviewer(rec: any): string {
  const parts: string[] = [];
  if (rec.relayRemark && String(rec.relayRemark).trim()) {
    parts.push(`Relay Remark: ${String(rec.relayRemark).trim()}`);
  }
  if (rec.officerSir && String(rec.officerSir).trim()) {
    parts.push(`Officer SIR: ${String(rec.officerSir).trim()}`);
  }
  if (rec.supervisoryRemarks && String(rec.supervisoryRemarks).trim()) {
    parts.push(`Review: ${String(rec.supervisoryRemarks).trim()}`);
  }
  return parts.length > 0 ? parts.join(' | ') : '—';
}

export function formatRelayFeederName(rec: any): string {
  const inc = (rec.incomingFeeder || '').trim();
  const out = (rec.outgoingFeeder || '').trim();
  if (inc && out && out !== '(Main Incomer)') {
    return `${inc} -> ${out}`;
  }
  return out || inc || '—';
}

function buildMaintenanceRows(records: any[], module: 'BREAKER' | 'TRANSFORMER') {
  const headers = [
    'Ticket ID',
    'Status',
    'Date',
    'Division',
    'Sub-Division',
    'Sub-Station',
    'Voltage / Transformer Name',
    'Feeder Name',
    'Defect Identified',
    'Reported By (Dist.)',
    'Material Required',
    'Action Taken',
    'Rectified By (JE Test)',
    'JE (Test) Remark & Name',
    'AE Meter / EE Supervision Remark & Name',
  ];

  const rows = records.map((rec, idx) => {
    const ticketId = resolveRecordTicketId(rec, idx + 1);
    const status = rec.ticketStatus || (ticketId !== '—' ? 'OPEN (Defect Reported)' : 'DIRECT ENTRY');
    const dateVal = `${rec.date || ''}${rec.time ? ` ${rec.time}` : ''}`.trim() || '—';
    const voltageOrTransformer =
      module === 'BREAKER' ? rec.voltageLevel || '11KV' : rec.transformerName || '—';
    const feeder =
      module === 'BREAKER'
        ? rec.feederName || rec.outgoingFeeder || rec.incomingFeeder || '—'
        : rec.feederName || '—';
    const reportedBy = rec.defectReportedBy || rec.reportedBy || rec.officerName || 'Distribution Staff';
    const rectifiedBy = rec.actionTakenBy || (rec.actionTaken ? 'JE (Test)' : '—');

    return [
      ticketId,
      status,
      dateVal,
      rec.division || '—',
      rec.subDivision || '—',
      rec.substation || '—',
      voltageOrTransformer,
      feeder,
      rec.defect || '—',
      reportedBy,
      rec.materialRequired || '—',
      rec.actionTaken || '—',
      rectifiedBy,
      formatJeRemark(rec),
      formatAeClosureRemark(rec),
    ];
  });

  return {
    headers,
    rows,
    sheetName: module === 'BREAKER' ? 'Breaker_Maintenance' : 'Transformer_Maintenance',
  };
}

function buildTestingRecordRows(records: any[]) {
  const headers = [
    'S.No',
    'Date & Time',
    'Division',
    'Sub-Division',
    'Sub-Station',
    'Transformer Name',
    'Testing Type',
    'HV-LV Megger (MΩ)',
    'HV-E Megger (MΩ)',
    'LV-E Megger (MΩ)',
    'Polarization Index',
    'Oil BDV (kV)',
    'Moisture (PPM)',
    'Winding Resistance (Ω)',
    'Protection Status',
    'Tested By (Name & Role)',
    'Officer Remark',
    'Supervisory Remarks',
  ];

  const rows = records.map((rec, idx) => [
    idx + 1,
    `${rec.date || ''} ${rec.time || ''}`.trim() || '—',
    rec.division || '—',
    rec.subDivision || '—',
    rec.substation || '—',
    rec.transformerName || '—',
    rec.testingType || 'Routine Diagnostic Testing',
    rec.hvLvMegger || '—',
    rec.hvEMegger || '—',
    rec.lvEMegger || '—',
    rec.polarizationIndex || '—',
    rec.oilBdv || '—',
    rec.moisturePpm || '—',
    rec.windingResistance || '—',
    rec.protectionStatus || 'Normal',
    `${rec.officerName || 'Officer'} (${rec.role || ''}${rec.authority ? `, ${rec.authority}` : ''})`,
    rec.remarks || '—',
    rec.supervisoryRemarks || '—',
  ]);

  return { headers, rows, sheetName: 'Transformer_Testing' };
}

export function prepareModuleData(
  module: ExcelModuleType,
  records: any[]
): { headers: string[]; rows: (string | number)[][]; sheetName: string } {
  switch (module) {
    case 'BREAKER':
      return buildMaintenanceRows(records, 'BREAKER');

    case 'TRANSFORMER':
      return buildMaintenanceRows(records, 'TRANSFORMER');

    case 'TESTING':
      return buildTestingRecordRows(records);

    case 'TRANSFORMER_TESTING': {
      if (records && records.length > 0) {
        return buildTestingRecordRows(records);
      }
      const headers = [
        'Module ID',
        'Test Category',
        'Parameter / Test Condition',
        'Unit of Measurement',
        'Acceptance / Standard Criteria',
        'Status',
      ];

      const rows = [
        ['TEST-01', 'Insulation Resistance (Megger)', 'HV to LV Winding (15s / 60s / 600s)', 'Mega Ohms (MΩ)', '> 1000 MΩ', 'Schema Ready'],
        ['TEST-02', 'Insulation Resistance (Megger)', 'HV to Earth / Ground (15s / 60s / 600s)', 'Mega Ohms (MΩ)', '> 1000 MΩ', 'Schema Ready'],
        ['TEST-03', 'Insulation Resistance (Megger)', 'LV to Earth / Ground (15s / 60s / 600s)', 'Mega Ohms (MΩ)', '> 500 MΩ', 'Schema Ready'],
        ['TEST-04', 'Insulation Resistance (Megger)', 'Polarization Index (PI = R600s / R60s)', 'Ratio', '>= 1.3 (Acceptable), >= 2.0 (Good)', 'Schema Ready'],
        ['TEST-05', 'Winding Resistance Measurement', 'Primary HV Winding Resistance (1U-1V, 1V-1W, 1W-1U)', 'Ohms (Ω)', 'Balanced within 2% deviation', 'Schema Ready'],
        ['TEST-06', 'Winding Resistance Measurement', 'Secondary LV Winding Resistance (2U-2V, 2V-2W, 2W-2U)', 'Ohms (Ω)', 'Balanced within 2% deviation', 'Schema Ready'],
        ['TEST-07', 'Voltage Ratio & Vector Group', 'Voltage Transformation Ratio (All tap positions 1-17)', 'Ratio (kV/kV)', 'Within ± 0.5% of nameplate ratio', 'Schema Ready'],
        ['TEST-08', 'Magnetic Balance & Magnetizing Current', 'Applied 230V Single Phase on HV with other phases open', 'mA / V', 'Middle phase symmetry check', 'Schema Ready'],
        ['TEST-09', 'Transformer Oil Diagnostics (BDV & Moisture)', 'Dielectric Breakdown Voltage (BDV)', 'kV (2.5mm gap)', '>= 50 kV (Filtered Oil)', 'Schema Ready'],
        ['TEST-10', 'Transformer Oil Diagnostics (BDV & Moisture)', 'Moisture Content (Karl Fischer Test)', 'PPM', '<= 20 PPM', 'Schema Ready'],
      ];

      return { headers, rows, sheetName: 'Transformer_Testing_Schema' };
    }

    case 'RELAY': {
      const headers = [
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
        'Logged By (Name & Role)',
        'Remarks (with Reviewer Name)',
      ];

      const rows = records.map((rec, idx) => {
        const loggedByStr = `${rec.officerName || 'Officer'} (${rec.role || ''}${rec.authority ? `, ${rec.authority}` : ''})`;

        return [
          idx + 1,
          `${rec.date || ''} ${rec.time || ''}`.trim() || '—',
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
          loggedByStr,
          formatRelayRemarksWithReviewer(rec),
        ];
      });

      return { headers, rows, sheetName: 'Relay_Protection_SIR' };
    }

    case 'ACTIVITY': {
      const headers = [
        'S.No',
        'Date',
        'Time',
        'Activity Type',
        'Module',
        'Sub-Station',
        'Feeder / Equipment',
        'Details / Summary',
        'Remark / Note',
        'Status / Ticket',
        'Target Context',
      ];

      const rows = records.map((rec, idx) => [
        idx + 1,
        rec.date || '—',
        rec.time || '—',
        rec.type === 'REMARK_GIVEN' ? 'Remark / Action Given' : 'Entry Created',
        rec.moduleLabel || rec.module || '—',
        rec.substation || '—',
        rec.feederOrEquipment || '—',
        rec.details || '—',
        rec.remarkContent || '—',
        rec.statusOrTicket || '—',
        rec.targetEntry || '—',
      ]);

      return { headers, rows, sheetName: 'My_Activity_History' };
    }

    case 'TELEMETRY':
    default: {
      const headers = [
        'S.No',
        'Date',
        'Time',
        'Sub-Station',
        'Division',
        'Sub-Division',
        'Incoming Feeder',
        'Outgoing Feeder',
        'Meter Number',
        'Voltage R (kV)',
        'Voltage Y (kV)',
        'Voltage B (kV)',
        'Current R (A)',
        'Current Y (A)',
        'Current B (A)',
        'TG2 / Field SIR Status',
        'Logged By',
        'Role',
        'Authority',
        'Supervisory Remarks',
      ];

      const rows = records.map((rec, idx) => [
        idx + 1,
        rec.date || '',
        rec.time || '',
        rec.substation || '',
        rec.division || '',
        rec.subDivision || '',
        rec.incomingFeeder || '',
        rec.outgoingFeeder || '',
        rec.meterNumber || '—',
        rec.vr || '',
        rec.vy || '',
        rec.vb || '',
        rec.ir || '',
        rec.iy || '',
        rec.ib || '',
        rec.sir || rec.tg2Sir || 'Normal',
        rec.clerkName || rec.officerName || 'Staff',
        rec.role || '',
        rec.authority || '',
        rec.supervisoryRemarks || 'Completed / No Remarks',
      ]);

      return { headers, rows, sheetName: 'Instantaneous_Telemetry' };
    }
  }
}

function buildModuleWorksheet(
  module: ExcelModuleType,
  records: any[],
  metadata: ExcelExportMetadata
): { sheet: XLSX.WorkSheet; sheetName: string } {
  const { headers, rows, sheetName } = prepareModuleData(module, records);
  const periodStr = metadata.datePeriod || 'All Dates';
  const subStr = metadata.substation || 'All Sub-Stations';
  const divStr = metadata.division || 'All Divisions';
  const staffStr = metadata.loggedBy || 'All Staff';

  const bannerRow1 = [`UTTAR PRADESH POWER CORPORATION LIMITED (UPPCL) — ${metadata.moduleName || module}`];
  const bannerRow2 = [
    `${periodStr}   |   Division: ${divStr}   |   Sub-Station: ${subStr}   |   Logged By: ${staffStr}   |   Total Entries: ${records.length}`,
  ];
  const fullData = [bannerRow1, bannerRow2, [], headers, ...rows];
  const dataSheet = XLSX.utils.aoa_to_sheet(fullData);
  dataSheet['!cols'] = calculateColumnWidths(rows, headers);

  return { sheet: dataSheet, sheetName };
}

/**
 * Builds the complete Excel workbook with Export_Summary and Primary Data sheets.
 */
export function buildExcelWorkbook(options: ExcelExportOptions): XLSX.WorkBook {
  const { module, records, metadata } = options;

  const wb = XLSX.utils.book_new();
  const infoSheet = createInfoSheet(metadata, records.length);
  XLSX.utils.book_append_sheet(wb, infoSheet, 'Export_Summary');

  const { sheet, sheetName } = buildModuleWorksheet(module, records, metadata);
  XLSX.utils.book_append_sheet(wb, sheet, sheetName);

  return wb;
}

/**
 * Client-Side Trigger: Generates collection workbook and prompts browser download.
 * Uses ExcelJS template matching for BREAKER module (`exportBreakerMaintenanceExcel`).
 */
export async function exportToExcelFile(options: ExcelExportOptions): Promise<string> {
  if (options.module === 'BREAKER') {
    return await exportBreakerMaintenanceExcel({
      records: options.records,
      metadata: options.metadata,
      filename: options.filename,
    });
  }

  if (options.module === 'TRANSFORMER') {
    return await exportTransformerMaintenanceExcel({
      records: options.records,
      metadata: options.metadata,
      filename: options.filename,
    });
  }

  const wb = buildExcelWorkbook(options);
  const cleanModule = options.module.toLowerCase();
  const cleanSub = (options.metadata.substation || 'All_Substations').replace(/[^a-zA-Z0-9]/g, '_');
  const dateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const filename = options.filename || `UPPCL_${cleanModule}_export_${cleanSub}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, filename);
  return filename;
}

/**
 * Generates and downloads a standalone Excel dossier for ONE specific record (including full remark trail).
 */
export async function exportSingleRecordExcel(
  module: ExcelModuleType,
  record: any,
  metadata: ExcelExportMetadata
): Promise<string> {
  if (module === 'BREAKER' || module === 'TRANSFORMER') {
    const cleanSub = (record.substation || 'Station').replace(/[^a-zA-Z0-9]/g, '_');
    const resolvedTkt = resolveRecordTicketId(record);
    const cleanId = String(resolvedTkt !== '—' ? resolvedTkt : record.id || record.rowIndex || '1').replace(/[^a-zA-Z0-9_-]/g, '_');
    const exporter =
      module === 'TRANSFORMER' ? exportTransformerMaintenanceExcel : exportBreakerMaintenanceExcel;
    return await exporter({
      records: [record],
      metadata: {
        ...metadata,
        substation: record.substation || metadata.substation,
        division: record.division || metadata.division,
        subDivision: record.subDivision || metadata.subDivision,
        voltageLevel: record.voltageLevel || metadata.voltageLevel,
        transformerName: record.transformerName || metadata.transformerName,
        datePeriod: record.date || metadata.datePeriod,
      },
      filename: `UPPCL_${module}_Entry_${cleanSub}_${cleanId}.xlsx`,
    });
  }
  const wb = XLSX.utils.book_new();
  const infoSheet = createInfoSheet(metadata, 1, [
    ['RECORD IDENTIFIER', `Entry #${record.id || record.rowIndex || 1}`],
    ['Sub-Station', record.substation || '—'],
    ['Entry Date & Time', `${record.date || ''} ${record.time || ''}`.trim() || '—'],
  ]);
  XLSX.utils.book_append_sheet(wb, infoSheet, 'Export_Summary');

  // Primary table representation of the single record
  const { sheet, sheetName } = buildModuleWorksheet(module, [record], metadata);
  XLSX.utils.book_append_sheet(wb, sheet, sheetName);

  // Full vertical Key-Value Dossier + Line-by-line Remark History sheet
  const detailRows: (string | number)[][] = [
    ['FIELD / PARAMETER', 'VALUE'],
    ['Record ID / Sheet Row', `${record.id || '—'} (Row #${record.rowIndex || '—'})`],
    ['Date & Time', `${record.date || ''} ${record.time || ''}`.trim() || '—'],
    ['Division / Sub-Division', `${record.division || '—'} / ${record.subDivision || '—'}`],
    ['Sub-Station', record.substation || '—'],
    ['Submitted By', `${record.clerkName || record.officerName || 'Staff'} (${record.role || ''}, ${record.authority || ''})`],
  ];

  if (module === 'TELEMETRY') {
    detailRows.push(
      ['Incoming Feeder', record.incomingFeeder || '—'],
      ['Outgoing Feeder', record.outgoingFeeder || '—'],
      ['Meter Number & Make', `${record.meterNumber || '—'} (${record.meterMake || '—'})`],
      ['Voltages (VR / VY / VB)', `${record.vr || '—'} / ${record.vy || '—'} / ${record.vb || '—'}`],
      ['Currents (IR / IY / IB)', `${record.ir || '—'} / ${record.iy || '—'} / ${record.ib || '—'}`],
      ['Field SIR', record.sir || record.tg2Sir || 'Normal']
    );
  } else if (module === 'RELAY') {
    detailRows.push(
      ['Feeder Name', formatRelayFeederName(record)],
      ['CTR', record.ctr || '—'],
      ['I> (Phase O/C Low-Set Pickup)', record.i_pickup || '—'],
      ['t> (Phase O/C Low-Set Delay)', record.t_delay || '—'],
      ['I>> (Phase O/C High-Set Pickup)', record.i_highset || '—'],
      ['t>> (Phase O/C High-Set Delay)', record.t_highset || '—'],
      ['Io> (Earth Fault Low-Set Pickup)', record.io_pickup || '—'],
      ['to> (Earth Fault Low-Set Delay)', record.to_delay || '—'],
      ['Io>> (Earth Fault High-Set Pickup)', record.io_highset || '—'],
      ['to>> (Earth Fault High-Set Delay)', record.to_highset || '—'],
      ['Relay Remark', record.relayRemark || '—'],
      ['Officer SIR', record.officerSir || '—']
    );
  } else {
    detailRows.push(
      ['Power Transformer', record.transformerName || '—'],
      ['Testing Type', record.testingType || 'Routine Diagnostic Testing'],
      ['HV-LV / HV-E / LV-E Megger (MΩ)', `${record.hvLvMegger || '—'} / ${record.hvEMegger || '—'} / ${record.lvEMegger || '—'}`],
      ['Polarization Index', record.polarizationIndex || '—'],
      ['Oil BDV (kV) / Moisture (PPM)', `${record.oilBdv || '—'} kV / ${record.moisturePpm || '—'} PPM`],
      ['Winding Resistance (Ω)', record.windingResistance || '—'],
      ['Protection Status', record.protectionStatus || 'Normal'],
      ['Testing Remark', record.remarks || '—']
    );
  }

  detailRows.push([''], ['SUPERVISORY REMARKS & AUDIT TRAIL']);
  const remarkLines = String(record.supervisoryRemarks || '').split('\n').filter(Boolean);
  if (remarkLines.length === 0) {
    detailRows.push(['Status', 'Pending Supervisory Review']);
  } else {
    remarkLines.forEach((line: string, i: number) => {
      detailRows.push([`Remark #${i + 1}`, line]);
    });
  }

  const dossierSheet = XLSX.utils.aoa_to_sheet(detailRows);
  dossierSheet['!cols'] = [{ wch: 30 }, { wch: 65 }];
  XLSX.utils.book_append_sheet(wb, dossierSheet, 'Record_Details');

  const cleanSub = (record.substation || 'Station').replace(/[^a-zA-Z0-9]/g, '_');
  const cleanId = String(record.ticketId || record.id || record.rowIndex || '1').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `UPPCL_${module}_Entry_${cleanSub}_${cleanId}.xlsx`;

  XLSX.writeFile(wb, filename);
  return filename;
}

/**
 * Generates a single Master Excel workbook combining filtered records from ALL 5 operational tabs.
 */
export function exportMasterAllModulesExcel(params: {
  telemetryRecords: any[];
  relayRecords: any[];
  breakerRecords: any[];
  transformerRecords: any[];
  testingRecords: any[];
  metadata: ExcelExportMetadata;
}): string {
  const {
    telemetryRecords,
    relayRecords,
    breakerRecords,
    transformerRecords,
    testingRecords,
    metadata,
  } = params;

  const totalCount =
    telemetryRecords.length +
    relayRecords.length +
    breakerRecords.length +
    transformerRecords.length +
    testingRecords.length;

  const wb = XLSX.utils.book_new();
  const infoSheet = createInfoSheet(metadata, totalCount, [
    ['MODULE RECORD COUNTS (ACTIVE FILTERS)'],
    ['1. Instantaneous Telemetry (V & I)', telemetryRecords.length],
    ['2. Relay Protection / SIR Relay', relayRecords.length],
    ['3. Breaker Maintenance', breakerRecords.length],
    ['4. Transformer Maintenance', transformerRecords.length],
    ['5. Transformer Testing', testingRecords.length],
  ]);
  XLSX.utils.book_append_sheet(wb, infoSheet, 'Export_Summary');

  const modules: { mod: ExcelModuleType; title: string; list: any[]; tab: string }[] = [
    { mod: 'TELEMETRY', title: 'Instantaneous Telemetry (V & I)', list: telemetryRecords, tab: 'Telemetry_VI' },
    { mod: 'RELAY', title: 'Relay Protection / SIR Relay', list: relayRecords, tab: 'Relay_Protection_SIR' },
    { mod: 'BREAKER', title: 'Breaker Maintenance Register', list: breakerRecords, tab: 'Breaker_Maintenance' },
    { mod: 'TRANSFORMER', title: 'Transformer Maintenance Register', list: transformerRecords, tab: 'Transformer_Maintenance' },
    { mod: 'TESTING', title: 'Transformer Testing Register', list: testingRecords, tab: 'Transformer_Testing' },
  ];

  modules.forEach(({ mod, title, list, tab }) => {
    const { sheet } = buildModuleWorksheet(mod, list, {
      ...metadata,
      moduleName: title,
    });
    XLSX.utils.book_append_sheet(wb, sheet, tab);
  });

  const cleanSub = (metadata.substation || 'All_Substations').replace(/[^a-zA-Z0-9]/g, '_');
  const dateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const filename = `UPPCL_Master_Combined_Report_${cleanSub}_${dateStr}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}
