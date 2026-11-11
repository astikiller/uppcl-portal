"use client";

import React, { useMemo } from 'react';
import {
  DateFilterMode,
  MaintenanceReportFilterCriteria,
  formatReportPeriodLabel,
  getUniqueDivisions,
  getUniqueStaffList,
  getUniqueSubDivisions,
  getUniqueSubstations,
} from '@/lib/pdf-filter';
import { formatRelayFeederName, formatRelayRemarksWithReviewer } from '@/lib/excel-export';
import { RegisterDateFilterBar } from '@/components/RegisterDateFilterBar';

export interface RelayProtectionRegisterProps {
  allRecords: any[];
  filteredRecords: any[];
  isLoading: boolean;
  masterData: any[];
  division: string;
  onDivisionChange: (v: string) => void;
  subDivision: string;
  onSubDivisionChange: (v: string) => void;
  substation: string;
  onSubstationChange: (v: string) => void;
  loggedBy: string;
  onLoggedByChange: (v: string) => void;
  dateMode: DateFilterMode;
  onDateModeChange: (m: DateFilterMode) => void;
  singleDate: string;
  onSingleDateChange: (d: string) => void;
  fromDate: string;
  onFromDateChange: (d: string) => void;
  toDate: string;
  onToDateChange: (d: string) => void;
  canExportExcel: boolean;
  onRefresh: () => void;
  onOpenPdfModal: () => void;
  onPrintPreview: () => void;
  onExportExcel: () => void;
  onInspectRecord?: (rec: any) => void;
}

export function RelayProtectionRegister({
  allRecords,
  filteredRecords,
  isLoading,
  masterData,
  division,
  onDivisionChange,
  subDivision,
  onSubDivisionChange,
  substation,
  onSubstationChange,
  loggedBy,
  onLoggedByChange,
  dateMode,
  onDateModeChange,
  singleDate,
  onSingleDateChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  canExportExcel,
  onRefresh,
  onOpenPdfModal,
  onPrintPreview,
  onExportExcel,
  onInspectRecord,
}: RelayProtectionRegisterProps) {
  const divisionsList = useMemo(
    () => getUniqueDivisions(allRecords, masterData),
    [allRecords, masterData]
  );

  const subDivisionsList = useMemo(
    () => getUniqueSubDivisions(allRecords, masterData, division),
    [allRecords, masterData, division]
  );

  const substationsList = useMemo(
    () => getUniqueSubstations(allRecords, masterData, division, subDivision),
    [allRecords, masterData, division, subDivision]
  );

  const staffOptions = useMemo(() => getUniqueStaffList(allRecords), [allRecords]);

  const uniqueDates = useMemo(
    () => Array.from(new Set(allRecords.map((r) => r.date).filter(Boolean))),
    [allRecords]
  );

  const normalizeDateKey = (d?: string) => (d || '').trim().replace(/\//g, '-');
  const countForDate = (d: string) =>
    allRecords.filter((r) => normalizeDateKey(r.date) === normalizeDateKey(d)).length;

  const periodLabel = formatReportPeriodLabel(dateMode, singleDate, fromDate, toDate, 'All Dates');

  return (
    <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-4 sm:p-6 shadow-xl max-w-7xl w-full mx-auto mt-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>🛡️ Live SIR Relay &amp; Protection Register</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Filter records by hierarchy, Logged By, Specific Date, or Date Range before viewing or exporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
          >
            <span>{isLoading ? '🔄 Loading...' : '🔄 Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenPdfModal}
            disabled={allRecords.length === 0}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
            title="Open targeted PDF / Print Preview export dialog"
          >
            <span>📥 Download PDF Report</span>
          </button>
          {canExportExcel && (
            <button
              type="button"
              onClick={onExportExcel}
              disabled={filteredRecords.length === 0}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
              title="Export displayed Relay Protection records to Excel (.xlsx)"
            >
              <span>📊 Export to Excel (.xlsx)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onPrintPreview}
            disabled={filteredRecords.length === 0}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1.5"
            title="Preview printable report for current filter"
          >
            <span>🖨️ Print View</span>
          </button>
        </div>
      </div>

      {/* Hierarchy + Staff Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-2xl p-4">
        <div>
          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">
            Division
          </label>
          <select
            value={division}
            onChange={(e) => {
              onDivisionChange(e.target.value);
              onSubDivisionChange('ALL');
              onSubstationChange('ALL');
            }}
            className="w-full bg-white dark:bg-[#0c1222] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Divisions</option>
            {divisionsList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">
            Sub-Division
          </label>
          <select
            value={subDivision}
            onChange={(e) => {
              onSubDivisionChange(e.target.value);
              onSubstationChange('ALL');
            }}
            className="w-full bg-white dark:bg-[#0c1222] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">
            Sub-Station
          </label>
          <select
            value={substation}
            onChange={(e) => onSubstationChange(e.target.value)}
            className="w-full bg-white dark:bg-[#0c1222] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Sub-Stations ({substationsList.length})</option>
            {substationsList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">
            Logged By
          </label>
          <select
            value={loggedBy}
            onChange={(e) => onLoggedByChange(e.target.value)}
            className="w-full bg-white dark:bg-[#0c1222] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Personnel</option>
            {staffOptions.map((st) => (
              <option key={st.name} value={st.name}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3-Mode Date Filter Toggle Bar */}
      <RegisterDateFilterBar
        dateMode={dateMode}
        onDateModeChange={onDateModeChange}
        singleDate={singleDate}
        onSingleDateChange={onSingleDateChange}
        fromDate={fromDate}
        onFromDateChange={onFromDateChange}
        toDate={toDate}
        onToDateChange={onToDateChange}
        uniqueDates={uniqueDates}
        totalCount={allRecords.length}
        filteredCount={filteredRecords.length}
        accentColor="indigo"
        normalizeDateKey={normalizeDateKey}
        countForDate={countForDate}
      />

      {/* Records Table */}
      {isLoading ? (
        <div className="py-12 text-center text-slate-500">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
          <p className="text-xs">Fetching Relay Protection &amp; SIR Relay records...</p>
        </div>
      ) : allRecords.length === 0 ? (
        <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
          <p className="text-sm font-semibold">No Relay Protection or SIR Relay entries logged yet.</p>
          <p className="text-xs mt-1">Submit your first entry using the form above.</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
          <p className="text-sm font-semibold">No Relay records found for {periodLabel}</p>
          <p className="text-xs mt-1">Adjust your Division/Sub-Station, Logged By, or Date Range filter above.</p>
        </div>
      ) : (
        <div className="w-full overflow-hidden border border-slate-200 dark:border-white/10 rounded-2xl">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 uppercase font-semibold text-[11px]">
              <tr>
                <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Feeder</th>
                <th className="w-[15%] px-3 py-3">Logged By</th>
                <th className="w-[30%] px-3 py-3">CTR, O/C &amp; E/F Settings</th>
                <th className="w-[21%] px-3 py-3">Review &amp; Remarks History</th>
                <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/5">
              {filteredRecords.map((rec, idx) => {
                const remarksText = formatRelayRemarksWithReviewer(rec);
                return (
                  <tr key={rec.id || idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                    {/* Col 1: Date, Sub-Station & Feeder (22%) */}
                    <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug break-words">
                          {rec.substation || '—'}
                        </div>
                        <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 break-words leading-snug">
                          {formatRelayFeederName(rec)}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {rec.division || '—'} / {rec.subDivision || '—'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          #{idx + 1} • {rec.date || '—'} {rec.time || ''}
                        </div>
                      </div>
                    </td>

                    {/* Col 2: Logged By (15%) */}
                    <td className="px-3 py-3 align-top break-words whitespace-normal">
                      <div className="space-y-1">
                        <div className="font-semibold text-xs text-slate-900 dark:text-white break-words">
                          {rec.officerName || 'Officer'}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-words">
                          {rec.role || '—'}
                        </div>
                        {rec.authority && (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              rec.authority === 'TEST'
                                ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            }`}
                          >
                            {rec.authority}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Col 3: CTR, O/C & E/F Settings (30%) */}
                    <td className="px-3 py-3 align-top break-words whitespace-normal font-mono text-[11px] leading-relaxed">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-sans font-bold text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            CTR:
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                            {rec.ctr || '—'}
                          </span>
                        </div>
                        <div className="text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="font-sans font-semibold text-[10px] text-slate-500 dark:text-slate-400">O/C:</span>
                          <span>I&gt;: <strong>{rec.i_pickup || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>t&gt;: <strong>{rec.t_delay || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>I&gt;&gt;: <strong>{rec.i_highset || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>t&gt;&gt;: <strong>{rec.t_highset || '—'}</strong></span>
                        </div>
                        <div className="text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="font-sans font-semibold text-[10px] text-slate-500 dark:text-slate-400">E/F:</span>
                          <span>Io&gt;: <strong>{rec.io_pickup || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>to&gt;: <strong>{rec.to_delay || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>Io&gt;&gt;: <strong>{rec.io_highset || '—'}</strong></span>
                          <span className="text-slate-400">|</span>
                          <span>to&gt;&gt;: <strong>{rec.to_highset || '—'}</strong></span>
                        </div>
                        <div className="font-sans text-[11px] text-slate-600 dark:text-slate-400">
                          <strong className="text-slate-700 dark:text-slate-300">Action:</strong>{' '}
                          {rec.relayRemark || rec.officerSir || rec.tg2Sir || '—'}
                        </div>
                      </div>
                    </td>

                    {/* Col 4: Review & Remarks History (21%) */}
                    <td
                      className="px-3 py-3 align-top break-words whitespace-normal text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                      title={remarksText}
                    >
                      <div className="line-clamp-4 break-words whitespace-normal">{remarksText}</div>
                    </td>

                    {/* Col 5: Actions (12%) */}
                    <td className="pl-3 pr-4 py-3 text-right align-top">
                      {onInspectRecord ? (
                        <button
                          type="button"
                          onClick={() => onInspectRecord(rec)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 transition-colors text-center"
                        >
                          ✍️ Remark
                        </button>
                      ) : (
                        <span className="inline-block px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 text-[11px] font-medium text-slate-500">
                          SIR Entry
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

