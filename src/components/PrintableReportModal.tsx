"use client";

import React from 'react';
import { generateMaintenancePdf } from '@/lib/pdf-generator';
import {
  MaintenanceReportFilterCriteria,
  formatReportPeriodLabel,
  generateReportFilename,
} from '@/lib/pdf-filter';
import { canExportExcel } from '@/lib/rbac';
import {
  exportToExcelFile,
  formatRelayFeederName,
  formatRelayRemarksWithReviewer,
} from '@/lib/excel-export';
import {
  formatBreakerDateDDMMYYYY,
  formatBreakerDefectIdentified,
  formatBreakerFeederDisplay,
  formatBreakerJeRemarkAndName,
  formatBreakerSupRemarkAndName,
  formatTransformerFeederDisplay,
  normalizeBreakerStatusLabel,
  resolveBreakerReportMetadata,
} from '@/lib/breaker-maintenance-excel';
import { resolveRecordTicketId } from '@/lib/ticketing';

export interface PrintableReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  reportType: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY' | 'ACTIVITY';
  records: any[];
  userFullName?: string;
  userRole?: string;
  userAuthority?: string;
  substation?: string;
  division?: string;
  subDivision?: string;
  filterPeriod?: string;
  filteredStaff?: string;
  criteria?: MaintenanceReportFilterCriteria;
}

export function PrintableReportModal({
  isOpen,
  onClose,
  title,
  reportType,
  records,
  userFullName = 'Authorized Officer',
  userRole = 'Officer',
  userAuthority = 'UPPCL',
  substation,
  division,
  subDivision,
  filterPeriod,
  filteredStaff,
  criteria,
}: PrintableReportModalProps) {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const currentDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const currentTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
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

  let displayPeriod = filterPeriod || 'All Historical Dates';
  if (criteria) {
    displayPeriod = formatReportPeriodLabel(
      criteria.dateMode,
      criteria.singleDate,
      criteria.startDate,
      criteria.endDate,
      'All Dates'
    );
  }

  const activeFilteredStaff = filteredStaff || (criteria?.loggedBy !== 'ALL' ? criteria?.loggedBy : null) || 'All Staff';

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      {/* Container */}
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-300">
        {/* Action Header (Hidden in Print) */}
        <div className="print:hidden bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-xl">🖨️</span>
            <div>
              <h3 className="font-bold text-sm sm:text-base">Official UPPCL Maintenance Report Generator</h3>
              <p className="text-xs text-slate-400">High-Contrast Printable White Layout</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => {
                const filename = criteria ? generateReportFilename(reportType, criteria) : undefined;
                generateMaintenancePdf({
                  reportType,
                  title,
                  records,
                  userFullName,
                  userRole,
                  userAuthority,
                  substation: activeSubstation,
                  division: activeDivision,
                  subDivision: activeSubDivision,
                  filterDate: displayPeriod,
                  filteredStaff: activeFilteredStaff,
                  criteria,
                  customFilename: filename,
                });
              }}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl transition-all shadow flex items-center gap-1.5"
              title="Download formal UPPCL PDF with official signature blocks"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>Download PDF</span>
            </button>
            {canExportExcel(userRole, userAuthority) && (
              <button
                onClick={async () => {
                  await exportToExcelFile({
                    module: reportType,
                    records,
                    metadata: {
                      moduleName: `UPPCL ${
                        reportType === 'BREAKER'
                          ? 'Breaker Maintenance'
                          : reportType === 'TRANSFORMER'
                          ? 'Power Transformer Maintenance'
                          : reportType === 'RELAY'
                          ? 'SIR Relay & Protection Settings'
                          : reportType === 'TESTING'
                          ? 'Power Transformer Testing Diagnostics'
                          : 'Instantaneous Telemetry (V & I)'
                      } Register`,
                      userFullName,
                      userRole,
                      userAuthority,
                      substation: activeSubstation,
                      division: activeDivision,
                      subDivision: activeSubDivision,
                      datePeriod: displayPeriod,
                      loggedBy: activeFilteredStaff,
                    },
                  });
                }}
                disabled={records.length === 0}
                className="bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl transition-all shadow flex items-center gap-1.5"
                title="Export filtered records to raw Excel (.xlsx)"
              >
                <span>📊 Export to Excel (.xlsx)</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl transition-all shadow flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>Print Page</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-xs sm:text-sm px-3 py-2 rounded-xl hover:bg-white/10 transition-colors"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {/* Printable Area */}
        <div id="printable-report-area" className="p-8 sm:p-12 overflow-y-auto flex-1 font-serif bg-white text-black print:p-0 print:m-0">
          {/* Official Letterhead */}
          {reportType === 'BREAKER' || reportType === 'TRANSFORMER' ? (() => {
            const maintMeta = resolveBreakerReportMetadata(records, {
              division: activeDivision,
              subDivision: activeSubDivision,
              substation: activeSubstation,
              datePeriod: displayPeriod,
            });
            return (
              <>
                <div className="flex items-center justify-between border-b border-black pb-3 mb-4">
                  <div className="w-20 h-16 shrink-0 flex items-center justify-center">
                    <img
                      src="/uppcl-logo.jpg"
                      alt="UPPCL Logo"
                      className="w-14 h-14 object-contain"
                    />
                  </div>
                  <div className="text-center flex-1 px-4 font-serif text-black">
                    <h1 className="text-xl sm:text-2xl font-bold uppercase tracking-wide">
                      ELECTRICAL TEST DIVISION
                    </h1>
                    <p className="text-xs font-bold uppercase tracking-wide mt-0.5">
                      KATJU MARG, OPPOSITE CIRCUIT HOUSE
                    </p>
                    <p className="text-xs font-bold uppercase tracking-wide">
                      BAREILLY
                    </p>
                  </div>
                  <div className="w-20 h-16 shrink-0" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 border border-black p-3 mb-5 text-xs font-serif text-black">
                  <div>
                    <span className="font-bold">NAME OF DIVISION : </span>
                    <span>{maintMeta.division}</span>
                  </div>
                  <div>
                    <span className="font-bold">TESTING DATE : </span>
                    <span>{maintMeta.testingDate}</span>
                  </div>
                  <div>
                    <span className="font-bold">NAME OF SUB DIVISION : </span>
                    <span>{maintMeta.subDivision}</span>
                  </div>
                  <div />
                  <div>
                    <span className="font-bold">NAME OF SUB STATION : </span>
                    <span>{maintMeta.substation}</span>
                  </div>
                  <div />
                  <div>
                    <span className="font-bold">
                      {reportType === 'TRANSFORMER' ? 'Tranformer Name : ' : 'Voltage : '}
                    </span>
                    <span>
                      {reportType === 'TRANSFORMER' ? maintMeta.transformerName : maintMeta.voltage}
                    </span>
                  </div>
                </div>
              </>
            );
          })() : (
            <>
              <div className="flex items-center justify-between border-b-2 border-black pb-3 mb-5">
                <div className="w-16 h-16 shrink-0 flex items-center justify-center">
                  <img
                    src="/uppcl-logo.jpg"
                    alt="UPPCL Logo"
                    className="w-14 h-14 object-contain"
                  />
                </div>
                <div className="text-center flex-1 px-4">
                  <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-black">
                    UTTAR PRADESH POWER CORPORATION LIMITED (UPPCL)
                  </h1>
                  <p className="text-xs uppercase tracking-widest text-gray-700 mt-0.5 font-sans font-semibold">
                    Sub-Station Operations &amp; Maintenance Department • Distribution &amp; Transmission Wings
                  </p>
                  <div className="mt-2 inline-block border-2 border-black px-4 py-1">
                    <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide">
                      {title ||
                        (reportType === 'RELAY'
                          ? 'SIR RELAY & RELAY PROTECTION SETTINGS REGISTER'
                          : reportType === 'TESTING'
                          ? 'POWER TRANSFORMER TESTING DIAGNOSTICS REGISTER'
                          : 'OFFICIAL INSTANTANEOUS TELEMETRY (V & I) OPERATIONS REGISTER')}
                    </h2>
                  </div>
                </div>
                <div className="w-16 h-16 shrink-0 flex items-center justify-center opacity-0 print:hidden" aria-hidden="true">
                  <div className="w-14 h-14" />
                </div>
              </div>

              {/* 2-Column Metadata Grid */}
              <div className="grid grid-cols-2 gap-4 border border-black p-3 mb-6 text-xs font-sans bg-gray-50/50">
                {/* Column 1 */}
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">Sub-Station: </span>
                    <span className="font-semibold">{activeSubstation}</span>
                  </div>
                  <div>
                    <span className="font-bold">Division / Sub-Division: </span>
                    <span>{activeDivision} / {activeSubDivision}</span>
                  </div>
                  <div>
                    <span className="font-bold">Report Period / Date: </span>
                    <span>{displayPeriod}</span>
                  </div>
                </div>

                {/* Column 2 */}
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">Filtered By Staff: </span>
                    <span>{activeFilteredStaff}</span>
                  </div>
                  <div>
                    <span className="font-bold">Generated On: </span>
                    <span>{currentDate} at {currentTime} (Total: {records.length} entries)</span>
                  </div>
                  <div>
                    <span className="font-bold">Generated By: </span>
                    <span>{userFullName} ({userRole}, {userAuthority})</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Records Table */}
          {records.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-gray-400 my-4 font-sans text-gray-600">
              <p className="font-semibold text-sm">No maintenance records found for the selected criteria.</p>
              <p className="text-xs mt-1">Submit an entry or adjust the report filters.</p>
            </div>
          ) : (
            <table className="w-full text-left text-[11px] font-sans border-collapse border border-black mb-8">
              <thead>
                {reportType === 'BREAKER' || reportType === 'TRANSFORMER' ? (
                  <tr className="bg-slate-100 border-b border-black text-black font-serif font-bold text-[10px]">
                    <th className="border border-black px-2 py-2 text-center">Ticket ID</th>
                    <th className="border border-black px-2 py-2">Feeder Name</th>
                    <th className="border border-black px-2 py-2 text-center">Date</th>
                    <th className="border border-black px-2 py-2">Defect Identified</th>
                    <th className="border border-black px-2 py-2">Material Required</th>
                    <th className="border border-black px-2 py-2">Action Taken</th>
                    <th className="border border-black px-2 py-2">Rectified By (JE Test)</th>
                    <th className="border border-black px-2 py-2">JE (Test) Remark &amp; Name</th>
                    <th className="border border-black px-2 py-2">AE Meter / EE Supervision Remark &amp; Name</th>
                    <th className="border border-black px-2 py-2 text-center">Status</th>
                  </tr>
                ) : (
                  <tr className="bg-gray-100 border-b border-black text-black uppercase font-bold text-[10px]">
                    <th className="border border-black px-2 py-1.5 w-8 text-center">S.No</th>
                    <th className="border border-black px-2 py-1.5 w-24">Date</th>
                    {reportType === 'RELAY' ? (
                    <>
                      <th className="border border-black px-2 py-1.5">Division</th>
                      <th className="border border-black px-2 py-1.5">Sub-Division</th>
                      <th className="border border-black px-2 py-1.5">Sub-Station</th>
                      <th className="border border-black px-2 py-1.5">Feeder Name</th>
                      <th className="border border-black px-2 py-1.5 text-center">CTR</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">I&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">t&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">I&gt;&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">t&gt;&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">Io&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">to&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">Io&gt;&gt;</th>
                      <th className="border border-black px-1.5 py-1.5 text-center">to&gt;&gt;</th>
                      <th className="border border-black px-2 py-1.5">Logged By (Name &amp; Role)</th>
                      <th className="border border-black px-2 py-1.5">Remarks (with Reviewer Name)</th>
                    </>
                  ) : reportType === 'TESTING' ? (
                    <>
                      <th className="border border-black px-2 py-1.5">Sub-Station</th>
                      <th className="border border-black px-2 py-1.5">Transformer &amp; Test Type</th>
                      <th className="border border-black px-2 py-1.5">Megger (HV-LV / HV-E / LV-E)</th>
                      <th className="border border-black px-2 py-1.5">Oil BDV / PPM / Status</th>
                      <th className="border border-black px-2 py-1.5">Tested By</th>
                      <th className="border border-black px-2 py-1.5">Supervisory Remarks</th>
                    </>
                  ) : reportType === 'ACTIVITY' ? (
                    <>
                      <th className="border border-black px-2 py-1.5">Activity Type</th>
                      <th className="border border-black px-2 py-1.5">Module</th>
                      <th className="border border-black px-2 py-1.5">Sub-Station &amp; Feeder / Bay</th>
                      <th className="border border-black px-2 py-1.5">Details / Summary</th>
                      <th className="border border-black px-2 py-1.5">Remarks / Status</th>
                    </>
                  ) : (
                    <>
                      <th className="border border-black px-2 py-1.5">Feeder (In / Out)</th>
                      <th className="border border-black px-2 py-1.5">Meter No.</th>
                      <th className="border border-black px-2 py-1.5">Voltage (Vr/Vy/Vb)</th>
                      <th className="border border-black px-2 py-1.5">Current (Ir/Iy/Ib)</th>
                      <th className="border border-black px-2 py-1.5">Field SIR</th>
                      <th className="border border-black px-2 py-1.5 w-28">Logged By</th>
                      <th className="border border-black px-2 py-1.5">Remarks / Status</th>
                    </>
                  )}
                </tr>
                )}
              </thead>
              <tbody>
                {records.map((rec, idx) => {
                  const ticketId = resolveRecordTicketId(rec, idx + 1);
                  const status = rec.ticketStatus || (ticketId !== '—' ? 'OPEN (Defect Reported)' : 'DIRECT ENTRY');
                  const reportedBy = rec.defectReportedBy || rec.reportedBy || rec.officerName || 'Staff';
                  const rectifiedBy = rec.actionTakenBy || 'JE (Test)';

                  // Dual remark formatting
                  let jeRemarkText = '—';
                  if (rec.jeRemark && rec.jeRemark.trim()) {
                    jeRemarkText = `"${rec.jeRemark.trim()}" — By: ${rec.actionTakenBy || 'JE (Test)'}`;
                  }

                  let aeClosureText = '—';
                  const closer = rec.closedBy || rec.remarkGivenBy;
                  const supRemark = (rec.supervisoryRemarks || '').trim();
                  if (rec.ticketStatus === 'CLOSED' || rec.ticketStatus === 'RESOLVED / CLOSED' || closer) {
                    const closerName = closer || 'AE Meter / EE (Test)';
                    if (supRemark && supRemark !== 'Completed') {
                      aeClosureText = `"${supRemark}" — Closed By: ${closerName}`;
                    } else {
                      aeClosureText = `Closed By: ${closerName} (No remark added)`;
                    }
                  } else if (supRemark && supRemark !== 'Completed') {
                    aeClosureText = `"${supRemark}"`;
                  }

                  return (
                    <tr key={rec.id || idx} className="border-b border-black/50">
                      {reportType === 'BREAKER' || reportType === 'TRANSFORMER' ? (
                        <>
                          <td className="border border-black px-2 py-1.5 text-center font-serif font-bold">
                            {ticketId}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {reportType === 'TRANSFORMER'
                              ? formatTransformerFeederDisplay(rec)
                              : formatBreakerFeederDisplay(rec)}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center font-serif whitespace-nowrap">
                            {formatBreakerDateDDMMYYYY(rec.date)}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {formatBreakerDefectIdentified(rec)}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {(rec.materialRequired || '—').toString().trim() || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {(rec.actionTaken || '—').toString().trim() || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {(rec.actionTakenBy || (rec.actionTaken ? 'JE (Test)' : '—')).toString().trim()}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {formatBreakerJeRemarkAndName(rec)}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-serif">
                            {formatBreakerSupRemarkAndName(rec)}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center font-serif font-bold">
                            {normalizeBreakerStatusLabel(rec)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="border border-black px-2 py-1.5 text-center font-bold">{idx + 1}</td>
                          <td className="border border-black px-2 py-1.5 whitespace-nowrap">
                            <div className="font-semibold">{rec.date}</div>
                            <div className="text-[9px] text-gray-600">{rec.time}</div>
                          </td>
                          {reportType === 'RELAY' ? (
                        <>
                          <td className="border border-black px-2 py-1.5 text-[10px]">{rec.division || '—'}</td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">{rec.subDivision || '—'}</td>
                          <td className="border border-black px-2 py-1.5 font-semibold text-[10px]">{rec.substation || '—'}</td>
                          <td className="border border-black px-2 py-1.5 font-bold text-[10px]">{formatRelayFeederName(rec)}</td>
                          <td className="border border-black px-2 py-1.5 font-mono font-bold text-center text-[10px]">{rec.ctr || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.i_pickup || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.t_delay || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.i_highset || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.t_highset || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.io_pickup || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.to_delay || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.io_highset || '—'}</td>
                          <td className="border border-black px-1.5 py-1.5 font-mono text-center text-[10px]">{rec.to_highset || '—'}</td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            <div className="font-semibold">{rec.officerName || 'Officer'}</div>
                            <div className="text-[9px] text-gray-600 font-mono">
                              {rec.role || ''} {rec.authority ? `(${rec.authority})` : ''}
                            </div>
                          </td>
                          <td className="border border-black px-2 py-1.5 text-gray-900 font-sans text-[10px]">
                            {formatRelayRemarksWithReviewer(rec)}
                          </td>
                        </>
                      ) : reportType === 'TESTING' ? (
                        <>
                          <td className="border border-black px-2 py-1.5 font-semibold text-[10px]">
                            {rec.substation || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            <div className="font-bold">{rec.transformerName || '—'}</div>
                            <div className="text-[9px] text-gray-600">{rec.testingType || 'Diagnostic Test'}</div>
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px]">
                            <div>HV-LV: {rec.hvLvMegger || '—'}</div>
                            <div>HV-E: {rec.hvEMegger || '—'} / LV-E: {rec.lvEMegger || '—'}</div>
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px]">
                            <div>BDV: {rec.oilBdv || '—'} kV | PPM: {rec.moisturePpm || '—'}</div>
                            <div>Status: {rec.protectionStatus || 'Normal'}</div>
                          </td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            <div className="font-semibold">{rec.officerName || 'Officer'}</div>
                            <div className="text-[9px] text-gray-600 font-mono">
                              {rec.role || ''} {rec.authority ? `(${rec.authority})` : ''}
                            </div>
                          </td>
                          <td className="border border-black px-2 py-1.5 text-gray-900 font-sans text-[10px]">
                            {rec.supervisoryRemarks || rec.remarks || '—'}
                          </td>
                        </>
                      ) : reportType === 'ACTIVITY' ? (
                        <>
                          <td className="border border-black px-2 py-1.5 font-semibold text-[10px]">
                            {rec.type === 'REMARK_GIVEN' ? 'Remark / Action' : 'Entry Created'}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            {rec.moduleLabel || rec.module || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            <div className="font-bold">{rec.substation || '—'}</div>
                            {rec.feederOrEquipment && <div className="text-[9px] text-gray-700">{rec.feederOrEquipment}</div>}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px]">
                            {rec.details || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-[10px]">
                            {[rec.remarkContent, rec.statusOrTicket].filter(Boolean).join(' • ') || '—'}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="border border-black px-2 py-1.5 font-bold">
                            {rec.outgoingFeeder && rec.outgoingFeeder !== '(Main Incomer)'
                              ? rec.outgoingFeeder
                              : rec.incomingFeeder || 'Main Incomer'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px]">
                            {rec.meterNumber || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px] whitespace-nowrap">
                            R:{rec.vr || '—'} Y:{rec.vy || '—'} B:{rec.vb || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-mono text-[10px] whitespace-nowrap">
                            R:{rec.ir || '—'} Y:{rec.iy || '—'} B:{rec.ib || '—'}
                          </td>
                          <td className="border border-black px-2 py-1.5 font-semibold text-center text-emerald-700">
                            {rec.sir || rec.tg2Sir || 'Normal'}
                          </td>
                          <td className="border border-black px-2 py-1.5 whitespace-nowrap">
                            <div className="font-semibold">{rec.clerkName || rec.officerName || 'Staff'}</div>
                            <div className="text-[9px] text-gray-600 font-mono">
                              {rec.role || ''} {rec.authority ? `(${rec.authority})` : ''}
                            </div>
                          </td>
                          <td className="border border-black px-2 py-1.5 text-gray-900 font-sans text-[10px]">
                            {rec.supervisoryRemarks ? (
                              <span className="italic">{rec.supervisoryRemarks}</span>
                            ) : (
                              <span className="text-gray-500">Completed</span>
                            )}
                          </td>
                        </>
                      )}
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* Official Signatures Block */}
          <div className="mt-12 pt-8 border-t border-black font-sans">
            {reportType === 'BREAKER' || reportType === 'TRANSFORMER' ? (
              <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-serif font-bold text-black pt-6">
                {['SSO ON DUTY', 'JE (D)', 'SDO', 'JE (M)', 'AE (M)', 'EE (D)', 'EE (T)'].map((roleLabel) => (
                  <div key={roleLabel} className="pt-4 border-t border-dashed border-gray-500">
                    {roleLabel}
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-4 text-center text-xs">
                <div className="space-y-12">
                  <div className="h-10"></div>
                  <div className="border-t border-black pt-1">
                    <p className="font-bold text-[11px] text-blue-950">[ Prepared By / Logged By ]</p>
                    <p className="text-[10px] font-semibold text-gray-800">SSO / TG-2 / JMT</p>
                    <p className="text-[9px] text-gray-500">Operating Personnel</p>
                  </div>
                </div>

                <div className="space-y-12">
                  <div className="h-10"></div>
                  <div className="border-t border-black pt-1">
                    <p className="font-bold text-[11px] text-blue-950">[ Checked By (JE) ]</p>
                    <p className="text-[10px] font-semibold text-gray-800">Junior Engineer (JE)</p>
                    <p className="text-[9px] text-gray-500">Section Incharge</p>
                  </div>
                </div>

                <div className="space-y-12">
                  <div className="h-10"></div>
                  <div className="border-t border-black pt-1">
                    <p className="font-bold text-[11px] text-blue-950">[ Verified By (AE / SDO) ]</p>
                    <p className="text-[10px] font-semibold text-gray-800">Assistant Engineer / SDO</p>
                    <p className="text-[9px] text-gray-500">Sub-Division Incharge</p>
                  </div>
                </div>

                <div className="space-y-12">
                  <div className="h-10"></div>
                  <div className="border-t border-black pt-1">
                    <p className="font-bold text-[11px] text-blue-950">[ Approved By (EE / SE) ]</p>
                    <p className="text-[10px] font-semibold text-gray-800">Executive Engineer / SE</p>
                    <p className="text-[9px] text-gray-500">Divisional / Circle Head</p>
                  </div>
                </div>
              </div>
            )}
            <p className="text-[10px] text-center text-gray-500 mt-6 italic">
              This document is an official certified operational record generated from the UPPCL Sub-Station Operations &amp; Maintenance Portal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
