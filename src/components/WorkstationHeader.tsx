"use client";

import React from 'react';

export interface WorkstationHeaderProps {
  icon: string;
  title: string;
  roleBadge?: string;
  secondaryBadge?: string;
  subtitle: string;
  onBack: () => void;
  backLabel?: string;
  onDownloadPdf?: () => void;
  pdfDisabled?: boolean;
  pdfTitle?: string;
  showExcel?: boolean;
  onExportExcel?: () => void;
  excelDisabled?: boolean;
  excelTitle?: string;
  onPrintPreview?: () => void;
  printDisabled?: boolean;
  printTitle?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  refreshLabel?: string;
  className?: string;
}

/**
 * Unified top workstation header bar matching the clean white pill-card layout.
 */
export function WorkstationHeader({
  icon,
  title,
  roleBadge,
  secondaryBadge,
  subtitle,
  onBack,
  backLabel = 'Workstations',
  onDownloadPdf,
  pdfDisabled = false,
  pdfTitle = 'Download filtered PDF Report',
  showExcel = false,
  onExportExcel,
  excelDisabled = false,
  excelTitle = 'Export records to Excel (.xlsx)',
  onPrintPreview,
  printDisabled = false,
  printTitle = 'Open Printable Report Preview',
  onRefresh,
  isRefreshing = false,
  refreshLabel = 'Refresh',
  className = '',
}: WorkstationHeaderProps) {
  const pillBtnClass =
    'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-full px-4 py-2 text-xs font-medium shadow-2xs flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm px-6 py-4 mb-6 flex flex-wrap items-center justify-between gap-4 ${className}`.trim()}
    >
      {/* Left Section: Back Pill + Title/Badge/Subtitle */}
      <div className="flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full px-4 py-2 text-xs font-medium transition shrink-0 flex items-center gap-1.5"
          title="Return to Workstations Hub"
        >
          <span>←</span>
          <span>{backLabel}</span>
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{icon}</span>
              <span>{title}</span>
            </h2>
            {roleBadge && (
              <span className="bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 rounded-full px-3 py-0.5 text-xs font-mono font-medium">
                {roleBadge}
              </span>
            )}
            {secondaryBadge && (
              <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                {secondaryBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>

      {/* Right Section: Uniform Pill Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className={pillBtnClass}
            title="Refresh records from Google Sheets"
          >
            <span className={isRefreshing ? 'animate-spin inline-block' : ''}>🔄</span>
            <span>{isRefreshing ? 'Refreshing...' : refreshLabel}</span>
          </button>
        )}

        {onDownloadPdf && (
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={pdfDisabled}
            className={pillBtnClass}
            title={pdfTitle}
          >
            <span>📥</span>
            <span>Download PDF Report</span>
          </button>
        )}

        {showExcel && onExportExcel && (
          <button
            type="button"
            onClick={onExportExcel}
            disabled={excelDisabled}
            className={pillBtnClass}
            title={excelTitle}
          >
            <span>📊</span>
            <span>Export to Excel (.xlsx)</span>
          </button>
        )}

        {onPrintPreview && (
          <button
            type="button"
            onClick={onPrintPreview}
            disabled={printDisabled}
            className={pillBtnClass}
            title={printTitle}
          >
            <span>🖨️</span>
            <span>Print Preview</span>
          </button>
        )}
      </div>
    </div>
  );
}

