"use client";

import React from 'react';
import {
  DateFilterMode,
  formatReportPeriodLabel,
  parseDateToIso,
} from '@/lib/pdf-filter';

export interface RegisterDateFilterBarProps {
  dateMode: DateFilterMode;
  onDateModeChange: (mode: DateFilterMode) => void;
  singleDate: string;
  onSingleDateChange: (val: string) => void;
  fromDate: string;
  onFromDateChange: (val: string) => void;
  toDate: string;
  onToDateChange: (val: string) => void;
  uniqueDates?: string[];
  totalCount: number;
  filteredCount: number;
  accentColor?: 'blue' | 'cyan' | 'indigo';
  normalizeDateKey?: (d?: string) => string;
  countForDate?: (d: string) => number;
}

const ACCENT_MAP = {
  blue: {
    activeBtn: 'bg-blue-600 text-white shadow-sm',
    chipActive: 'bg-blue-600 text-white border-blue-600 shadow-sm font-semibold',
    countText: 'text-blue-600 dark:text-blue-400 font-bold',
    inputBorder: 'border-blue-500/50 focus:ring-blue-500',
  },
  cyan: {
    activeBtn: 'bg-cyan-600 text-white shadow-sm',
    chipActive: 'bg-cyan-600 text-white border-cyan-600 shadow-sm font-semibold',
    countText: 'text-cyan-600 dark:text-cyan-400 font-bold',
    inputBorder: 'border-cyan-500/50 focus:ring-cyan-500',
  },
  indigo: {
    activeBtn: 'bg-indigo-600 text-white shadow-sm',
    chipActive: 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-semibold',
    countText: 'text-indigo-600 dark:text-indigo-400 font-bold',
    inputBorder: 'border-indigo-500/50 focus:ring-indigo-500',
  },
};

export function RegisterDateFilterBar({
  dateMode,
  onDateModeChange,
  singleDate,
  onSingleDateChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  uniqueDates = [],
  totalCount,
  filteredCount,
  accentColor = 'blue',
  normalizeDateKey = (d) => (d || '').trim().replace(/\//g, '-'),
  countForDate,
}: RegisterDateFilterBarProps) {
  const accent = ACCENT_MAP[accentColor] || ACCENT_MAP.blue;
  const periodLabel = formatReportPeriodLabel(dateMode, singleDate, fromDate, toDate, '');

  return (
    <div className="bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Date Filter:
          </span>

          {/* 3-Mode Toggle */}
          <div className="inline-flex flex-wrap rounded-xl bg-slate-200 dark:bg-white/5 p-1 border border-slate-300 dark:border-white/10 gap-0.5">
            <button
              type="button"
              onClick={() => onDateModeChange('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                dateMode === 'ALL'
                  ? accent.activeBtn
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>📅 All Dates</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/15 dark:bg-white/20">
                {totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onDateModeChange('SINGLE');
                if (!singleDate && uniqueDates.length > 0) {
                  onSingleDateChange(parseDateToIso(uniqueDates[0]) || uniqueDates[0]);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                dateMode === 'SINGLE'
                  ? accent.activeBtn
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>📅 Specific Date</span>
            </button>

            <button
              type="button"
              onClick={() => onDateModeChange('RANGE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                dateMode === 'RANGE'
                  ? accent.activeBtn
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>📆 Date Range</span>
            </button>
          </div>

          {/* Specific Date Picker */}
          {dateMode === 'SINGLE' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                Date:
              </label>
              <input
                type="date"
                value={parseDateToIso(singleDate) || singleDate}
                onChange={(e) => onSingleDateChange(e.target.value)}
                className={`bg-white dark:bg-[#0c1222] border rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 shadow-sm ${accent.inputBorder}`}
              />
            </div>
          )}

          {/* From Date - To Date Pickers */}
          {dateMode === 'RANGE' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                  From Date:
                </label>
                <input
                  type="date"
                  value={parseDateToIso(fromDate) || fromDate}
                  onChange={(e) => onFromDateChange(e.target.value)}
                  className={`bg-white dark:bg-[#0c1222] border rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 shadow-sm ${accent.inputBorder}`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                  To Date:
                </label>
                <input
                  type="date"
                  value={parseDateToIso(toDate) || toDate}
                  onChange={(e) => onToDateChange(e.target.value)}
                  className={`bg-white dark:bg-[#0c1222] border rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 shadow-sm ${accent.inputBorder}`}
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    onFromDateChange('');
                    onToDateChange('');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                >
                  Clear Range
                </button>
              )}
            </div>
          )}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
          <span>
            Showing <strong className={accent.countText}>{filteredCount}</strong> of{' '}
            <strong>{totalCount}</strong> total records
          </span>
          {periodLabel && (
            <span className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-mono text-[11px]">
              {periodLabel}
            </span>
          )}
        </div>
      </div>

      {/* Quick Date Chips when in Specific Date mode */}
      {dateMode === 'SINGLE' && uniqueDates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-white/5">
          <span className="text-[11px] text-slate-500 mr-1 font-medium">Quick Dates:</span>
          {uniqueDates.slice(0, 12).map((d) => {
            const isSelected =
              parseDateToIso(singleDate) === parseDateToIso(d) ||
              normalizeDateKey(singleDate) === normalizeDateKey(d);
            const count = countForDate ? countForDate(d) : undefined;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSingleDateChange(parseDateToIso(d) || d)}
                className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all ${
                  isSelected
                    ? accent.chipActive
                    : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10 hover:border-blue-400'
                }`}
              >
                {d}
                {typeof count === 'number' ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

