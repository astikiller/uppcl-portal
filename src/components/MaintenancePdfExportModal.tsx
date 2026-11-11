"use client";

import React, { useState, useMemo, useEffect } from 'react';
import {
  ReportScope,
  DateFilterMode,
  MaintenanceReportFilterCriteria,
  filterMaintenanceRecords,
  formatReportPeriodLabel,
  getUniqueDivisions,
  getUniqueStaffList,
  getUniqueSubDivisions,
  getUniqueSubstations,
  parseDateToIso,
  generateReportFilename,
} from '@/lib/pdf-filter';
import { generateMaintenancePdf } from '@/lib/pdf-generator';
import { canExportExcel } from '@/lib/rbac';
import { exportToExcelFile } from '@/lib/excel-export';

export interface MaintenancePdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialScope?: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'CURRENT_VIEW';
  initialCriteria?: Partial<MaintenanceReportFilterCriteria>;
  breakerRecords: any[];
  transformerRecords: any[];
  relayRecords?: any[];
  currentViewRecords?: any[];
  currentViewType?: 'BREAKER' | 'TRANSFORMER' | 'RELAY';
  availableSubstations?: string[];
  masterData?: any[];
  user?: any;
  onPreview: (
    filteredRecords: any[],
    reportType: 'BREAKER' | 'TRANSFORMER' | 'RELAY',
    criteria: MaintenanceReportFilterCriteria
  ) => void;
}

export function MaintenancePdfExportModal({
  isOpen,
  onClose,
  initialScope = 'BREAKER',
  initialCriteria,
  breakerRecords = [],
  transformerRecords = [],
  relayRecords = [],
  currentViewRecords = [],
  currentViewType = 'BREAKER',
  masterData = [],
  user,
  onPreview,
}: MaintenancePdfExportModalProps) {
  const [scope, setScope] = useState<ReportScope>(initialScope);
  const [division, setDivision] = useState<string>('ALL');
  const [subDivision, setSubDivision] = useState<string>('ALL');
  const [substation, setSubstation] = useState<string>('ALL');
  const [dateMode, setDateMode] = useState<DateFilterMode>('ALL');
  const [singleDate, setSingleDate] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [loggedBy, setLoggedBy] = useState<string>('ALL');
  const [warningMsg, setWarningMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Sync initial scope & pre-seeded filter criteria whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setScope(initialScope);
      setDivision(initialCriteria?.division || 'ALL');
      setSubDivision(initialCriteria?.subDivision || 'ALL');
      setSubstation(initialCriteria?.substation || 'ALL');
      setDateMode(initialCriteria?.dateMode || 'ALL');
      setSingleDate(initialCriteria?.singleDate || '');
      setStartDate(initialCriteria?.startDate || '');
      setEndDate(initialCriteria?.endDate || '');
      setLoggedBy(initialCriteria?.loggedBy || 'ALL');
      setWarningMsg('');
      setSuccessMsg('');
    }
  }, [isOpen, initialScope, initialCriteria]);

  const activeRecordsPool = useMemo(() => {
    if (scope === 'BREAKER') return breakerRecords;
    if (scope === 'TRANSFORMER') return transformerRecords;
    if (scope === 'RELAY') return relayRecords;
    return currentViewRecords.length > 0 ? currentViewRecords : breakerRecords;
  }, [scope, breakerRecords, transformerRecords, relayRecords, currentViewRecords]);

  const resolvedReportType: 'BREAKER' | 'TRANSFORMER' | 'RELAY' = useMemo(() => {
    if (scope === 'BREAKER') return 'BREAKER';
    if (scope === 'TRANSFORMER') return 'TRANSFORMER';
    if (scope === 'RELAY') return 'RELAY';
    return currentViewType || 'BREAKER';
  }, [scope, currentViewType]);

  const divisionsList = useMemo(
    () => getUniqueDivisions(activeRecordsPool, masterData),
    [activeRecordsPool, masterData]
  );

  const subDivisionsList = useMemo(
    () => getUniqueSubDivisions(activeRecordsPool, masterData, division),
    [activeRecordsPool, masterData, division]
  );

  const substationsList = useMemo(
    () => getUniqueSubstations(activeRecordsPool, masterData, division, subDivision),
    [activeRecordsPool, masterData, division, subDivision]
  );

  const staffOptions = useMemo(
    () => getUniqueStaffList(activeRecordsPool),
    [activeRecordsPool]
  );

  const detectedDates = useMemo(() => {
    const dates = Array.from(new Set(activeRecordsPool.map((r) => r.date).filter(Boolean)));
    return dates.slice(0, 8);
  }, [activeRecordsPool]);

  const criteria: MaintenanceReportFilterCriteria = useMemo(
    () => ({
      scope,
      division,
      subDivision,
      substation,
      dateMode,
      singleDate,
      startDate,
      endDate,
      loggedBy,
    }),
    [scope, division, subDivision, substation, dateMode, singleDate, startDate, endDate, loggedBy]
  );

  const filteredRecords = useMemo(
    () => filterMaintenanceRecords(activeRecordsPool, criteria),
    [activeRecordsPool, criteria]
  );

  if (!isOpen) return null;

  const resolveTitle = () => {
    if (resolvedReportType === 'BREAKER') {
      return 'UPPCL - Breaker Maintenance & Defect Rectification Report';
    }
    if (resolvedReportType === 'TRANSFORMER') {
      return 'UPPCL - Power Transformer Maintenance & Diagnostic Report';
    }
    return 'UPPCL - SIR Relay & Feeder Relay Protection Settings Register';
  };

  const handleDownloadPdf = () => {
    setWarningMsg('');
    setSuccessMsg('');

    if (filteredRecords.length === 0) {
      setWarningMsg('No records found for the selected filter criteria. Please adjust your filters.');
      return;
    }

    try {
      const filename = generateReportFilename(resolvedReportType, criteria);
      generateMaintenancePdf({
        reportType: resolvedReportType,
        title: resolveTitle(),
        records: filteredRecords,
        userFullName: user?.fullName || user?.username || 'Authorized Officer',
        userRole: user?.roleTitle || user?.role || 'Officer',
        userAuthority: user?.authority || 'UPPCL',
        division: division !== 'ALL' ? division : undefined,
        subDivision: subDivision !== 'ALL' ? subDivision : undefined,
        substation: substation !== 'ALL' ? substation : undefined,
        criteria,
        customFilename: filename,
      });

      setSuccessMsg(`PDF successfully generated (${filteredRecords.length} entries). Download started.`);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error('Failed to generate PDF:', err);
      setWarningMsg('An error occurred while generating the PDF. Please try again.');
    }
  };

  const handlePreviewReport = () => {
    setWarningMsg('');
    setSuccessMsg('');

    if (filteredRecords.length === 0) {
      setWarningMsg('No records found for the selected filter criteria. Please adjust your filters.');
      return;
    }

    onPreview(filteredRecords, resolvedReportType, criteria);
  };

  const handleDownloadExcel = async () => {
    setWarningMsg('');
    setSuccessMsg('');

    if (!canExportExcel(user?.role, user?.authority)) {
      setWarningMsg('Access denied. Excel export is authorized for AE (Test / Meter), EE, JE (Test), SE (Test), and Admin.');
      return;
    }

    if (filteredRecords.length === 0) {
      setWarningMsg('No records found for the selected filter criteria. Please adjust your filters.');
      return;
    }

    const periodLabel = formatReportPeriodLabel(dateMode, singleDate, startDate, endDate, 'All Dates');
    const moduleTitle =
      resolvedReportType === 'BREAKER'
        ? 'UPPCL Breaker Maintenance Register'
        : resolvedReportType === 'TRANSFORMER'
        ? 'UPPCL Power Transformer Maintenance Register'
        : 'UPPCL SIR Relay & Relay Protection Register';

    try {
      const filename = await exportToExcelFile({
        module: resolvedReportType,
        records: filteredRecords,
        metadata: {
          moduleName: moduleTitle,
          userFullName: user?.fullName || user?.username,
          userRole: user?.roleTitle || user?.role,
          userAuthority: user?.authority,
          substation: substation !== 'ALL' ? substation : undefined,
          division:
            division !== 'ALL'
              ? division
              : masterData?.find((m: any) => m.substation === substation)?.division,
          subDivision:
            subDivision !== 'ALL'
              ? subDivision
              : masterData?.find((m: any) => m.substation === substation)?.subDivision,
          datePeriod: periodLabel,
          loggedBy: loggedBy !== 'ALL' ? loggedBy : undefined,
        },
      });

      setSuccessMsg(`Excel (.xlsx) file "${filename}" downloaded (${filteredRecords.length} records).`);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error('Failed to export Excel file:', err);
      setWarningMsg('Failed to generate Excel file: ' + (err.message || 'Unknown error'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-xl">
              📄
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg">Generate Filtered PDF / Excel Report</h3>
              <p className="text-xs text-slate-400">
                Configure targeted Division, Sub-Station, Date Range, and Staff criteria
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors text-sm"
          >
            ✕
          </button>
        </div>

        {/* Modal Body / Filter Controls */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs sm:text-sm">
          {warningMsg && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2 animate-shake">
              <span className="text-base">⚠️</span>
              <p className="font-medium">{warningMsg}</p>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2">
              <span className="text-base">✓</span>
              <p className="font-medium">{successMsg}</p>
            </div>
          )}

          {/* 1. Report Scope Dropdown */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              1. Report Scope / Register Type
            </label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ReportScope)}
              className="w-full bg-slate-50 dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            >
              <option value="BREAKER">Breaker Maintenance Register ({breakerRecords.length} records)</option>
              <option value="TRANSFORMER">Power Transformer Maintenance Register ({transformerRecords.length} records)</option>
              <option value="RELAY">SIR Relay &amp; Relay Protection Register ({relayRecords.length} records)</option>
              {currentViewRecords.length > 0 && (
                <option value="CURRENT_VIEW">Current On-Screen Filtered View ({currentViewRecords.length} records)</option>
              )}
            </select>
          </div>

          {/* 2. Division -> Sub-Division -> Sub-Station Hierarchy Filters */}
          <div className="space-y-2.5 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                2. Division / Sub-Division / Sub-Station Filter
              </label>
              {(division !== 'ALL' || subDivision !== 'ALL' || substation !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setDivision('ALL');
                    setSubDivision('ALL');
                    setSubstation('ALL');
                  }}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Reset Location
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Division:</label>
                <select
                  value={division}
                  onChange={(e) => {
                    setDivision(e.target.value);
                    setSubDivision('ALL');
                    setSubstation('ALL');
                  }}
                  className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Divisions</option>
                  {divisionsList.map((div) => (
                    <option key={div} value={div}>
                      {div}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Sub-Division:</label>
                <select
                  value={subDivision}
                  onChange={(e) => {
                    setSubDivision(e.target.value);
                    setSubstation('ALL');
                  }}
                  className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Sub-Divisions</option>
                  {subDivisionsList.map((sd) => (
                    <option key={sd} value={sd}>
                      {sd}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">Sub-Station:</label>
                <select
                  value={substation}
                  onChange={(e) => setSubstation(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Sub-Stations ({substationsList.length})</option>
                  {substationsList.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Date Filter: Radio Toggle (All Dates | Specific Date | Date Range) */}
          <div className="space-y-2.5 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5 rounded-2xl p-4">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              3. Date &amp; Period Filter
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-medium transition-all text-center ${
                  dateMode === 'ALL'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:border-blue-400'
                }`}
              >
                <input
                  type="radio"
                  name="dateMode"
                  value="ALL"
                  checked={dateMode === 'ALL'}
                  onChange={() => setDateMode('ALL')}
                  className="sr-only"
                />
                <span>📅 All Dates</span>
              </label>

              <label
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-medium transition-all text-center ${
                  dateMode === 'SINGLE'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:border-blue-400'
                }`}
              >
                <input
                  type="radio"
                  name="dateMode"
                  value="SINGLE"
                  checked={dateMode === 'SINGLE'}
                  onChange={() => setDateMode('SINGLE')}
                  className="sr-only"
                />
                <span>📅 Specific Date</span>
              </label>

              <label
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-medium transition-all text-center ${
                  dateMode === 'RANGE'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:border-blue-400'
                }`}
              >
                <input
                  type="radio"
                  name="dateMode"
                  value="RANGE"
                  checked={dateMode === 'RANGE'}
                  onChange={() => setDateMode('RANGE')}
                  className="sr-only"
                />
                <span>📆 Date Range</span>
              </label>
            </div>

            {dateMode === 'SINGLE' && (
              <div className="pt-2 space-y-2">
                <div>
                  <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                    Select Specific Date:
                  </label>
                  <input
                    type="date"
                    value={parseDateToIso(singleDate) || singleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {detectedDates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-400 mr-1">Quick Select:</span>
                    {detectedDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSingleDate(d)}
                        className={`text-[10px] px-2 py-0.5 rounded-lg border transition-all ${
                          singleDate === d
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:border-blue-400'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {dateMode === 'RANGE' && (
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                    From Date:
                  </label>
                  <input
                    type="date"
                    value={parseDateToIso(startDate) || startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                    To Date:
                  </label>
                  <input
                    type="date"
                    value={parseDateToIso(endDate) || endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Logged By Filter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                4. Logged By / Operating Personnel
              </label>
              {loggedBy !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setLoggedBy('ALL')}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Reset to All Staff
                </button>
              )}
            </div>
            <select
              value={loggedBy}
              onChange={(e) => setLoggedBy(e.target.value)}
              className="w-full bg-slate-50 dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">All Staff / Operating Personnel (No Staff Filter)</option>
              {staffOptions.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          {/* Real-time Match Summary Badge */}
          <div
            className={`p-4 rounded-2xl border transition-all ${
              filteredRecords.length > 0
                ? 'bg-blue-500/10 border-blue-500/20 text-slate-800 dark:text-slate-200'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-400'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <span>{filteredRecords.length > 0 ? '📊' : '⚠️'}</span>
                <span>Filtered Dataset Preview:</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                  filteredRecords.length > 0 ? 'bg-blue-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {filteredRecords.length} of {activeRecordsPool.length} Records
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
              {filteredRecords.length > 0
                ? `Ready to generate PDF/Excel report (${formatReportPeriodLabel(dateMode, singleDate, startDate, endDate, 'All Dates')}) containing ${filteredRecords.length} records.`
                : 'No records match the chosen combination of filters. Adjust criteria above.'}
            </p>
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="bg-slate-100 dark:bg-slate-900/60 px-6 py-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePreviewReport}
            disabled={filteredRecords.length === 0}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white transition-all shadow flex items-center gap-1.5"
            title="Preview report in printable browser format"
          >
            <span>👁️ Print Preview</span>
          </button>
          {canExportExcel(user?.role, user?.authority) && (
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={filteredRecords.length === 0}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-all shadow flex items-center gap-1.5"
              title="Export filtered records to Excel (.xlsx)"
            >
              <span>📊 Export to Excel (.xlsx)</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={filteredRecords.length === 0}
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-all shadow flex items-center gap-1.5"
            title="Download PDF directly to your device"
          >
            <span>📥 Download PDF Report</span>
          </button>
        </div>
      </div>
    </div>
  );
}
