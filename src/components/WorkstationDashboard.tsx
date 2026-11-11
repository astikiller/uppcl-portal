"use client";

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { canReviewAndRemark, isStaffViewOnly } from '@/lib/rbac';

interface WorkstationDashboardProps {
  onSelectWorkstation: (tab: string) => void;
  onOpenActivity: () => void;
  openBreakerTicketsCount?: number;
  openTransformerTicketsCount?: number;
  currentSubstation?: string;
}

export function WorkstationDashboard({
  onSelectWorkstation,
  onOpenActivity,
  openBreakerTicketsCount = 0,
  openTransformerTicketsCount = 0,
  currentSubstation = 'Bareilly Zone',
}: WorkstationDashboardProps) {
  const { user } = useAuth();

  const isSupervisorOrStaff = user
    ? canReviewAndRemark(user.role) || isStaffViewOnly(user.role)
    : false;

  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="space-y-8 max-w-6xl mx-auto py-2 animate-fadeIn">
      {/* Header & Quick Status Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* User Welcome & Badges */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                Operations &amp; Maintenance Workstation Hub
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Welcome, {user?.fullName || user?.username || 'Officer'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-normal">
              Select a specialized workstation module below to manage telemetry, relay settings, or maintenance registers.
            </p>
          </div>

          {/* Quick Status Bar */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Role & Authority Pill */}
            <div className="px-3.5 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-blue-800 dark:text-blue-300 flex items-center gap-2 shadow-xs">
              <span className="text-sm">🎖️</span>
              <div className="text-left">
                <span className="text-[10px] font-bold block uppercase tracking-wider opacity-70">Role &amp; Authority</span>
                <span className="text-xs font-bold font-mono">
                  {user?.shortTitle || user?.role} • {user?.authority}
                </span>
              </div>
            </div>

            {/* Substation Location Pill */}
            <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 flex items-center gap-2 shadow-xs">
              <span className="text-sm">📍</span>
              <div className="text-left">
                <span className="text-[10px] font-bold block uppercase tracking-wider opacity-70">Zone / Substation</span>
                <span className="text-xs font-bold">{currentSubstation || 'Bareilly Region'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Workstation Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Card 1: Telemetry Station */}
        <div
          onClick={() => onSelectWorkstation('telemetry')}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-blue-500/50 cursor-pointer flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                ⚡
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-mono">
                Live Data
              </span>
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Telemetry Station (Instantaneous V &amp; I)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Log and inspect real-time bus voltage and feeder currents with daily operations sheet syncing.
              </p>
            </div>
          </div>

          <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400">
            <span>Enter Station</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 2: Relay Protection & SIR Relay */}
        <div
          onClick={() => onSelectWorkstation('relay')}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-indigo-500/50 cursor-pointer flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                🛡️
              </div>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full font-mono ${
                user?.authority === 'DISTRIBUTION'
                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300'
              }`}>
                {user?.authority === 'DISTRIBUTION' ? 'Read-Only View' : 'CTR & Protection'}
              </span>
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                {user?.authority === 'DISTRIBUTION' ? 'View Relay Settings & Test Remarks' : 'Relay Protection & SIR Relay'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {user?.authority === 'DISTRIBUTION'
                  ? 'Inspect feeder relay settings, CTR protection thresholds, action taken, and remarks logged by Test Authority officers.'
                  : 'Manage feeder relay settings, tripping records, CTR parameters, and direct officer SIR entries.'}
              </p>
            </div>
          </div>

          <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            <span>{user?.authority === 'DISTRIBUTION' ? 'View Relay Settings (Read-Only)' : 'Enter Relay Bay'}</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 3: Breaker Maintenance Hub */}
        <div
          onClick={() => onSelectWorkstation('breaker_maint')}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-amber-500/50 cursor-pointer flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                🔧
              </div>
              {openBreakerTicketsCount > 0 ? (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-mono animate-pulse">
                  {openBreakerTicketsCount} Open Ticket{openBreakerTicketsCount === 1 ? '' : 's'}
                </span>
              ) : (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 font-mono">
                  All Normal
                </span>
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                Breaker Maintenance Hub
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Report circuit breaker defects, track material requests, log repairs, and resolve defect tickets.
              </p>
            </div>
          </div>

          <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-amber-600 dark:text-amber-400">
            <span>Manage Breakers</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 4: Power Transformer Maintenance */}
        <div
          onClick={() => onSelectWorkstation('transformer_maint')}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-cyan-500/50 cursor-pointer flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200/60 dark:border-cyan-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                🔌
              </div>
              {openTransformerTicketsCount > 0 ? (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border border-cyan-500/30 font-mono animate-pulse">
                  {openTransformerTicketsCount} Open Ticket{openTransformerTicketsCount === 1 ? '' : 's'}
                </span>
              ) : (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 font-mono">
                  Master Linked
                </span>
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                Power Transformer Maintenance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Log maintenance, defect tickets, and complete official Power Transformer Testing Proforma diagnostics.
              </p>
            </div>
          </div>

          <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <span>{user?.authority === 'TEST' ? '⚡ Open Testing Proforma' : 'Manage Transformers'}</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Card 5: Hierarchical Review & Remarks (Supervisors & Staff View) */}
        {isSupervisorOrStaff && (
          <div
            onClick={() => onSelectWorkstation('review')}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-purple-500/50 cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/60 dark:border-purple-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                  📋
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-mono">
                  Audit &amp; Oversight
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                  Hierarchical Review &amp; Remarks
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Supervisory review panel with date/substation filtering, cross-authority remarking, and full audit trail.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-purple-600 dark:text-purple-400">
              <span>Open Review Dashboard</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>
        )}

        {/* Card 6: My Activity & Submissions */}
        <div
          onClick={onOpenActivity}
          className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-emerald-500/50 cursor-pointer flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                📑
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-mono">
                Personal Logs
              </span>
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                My Activity &amp; Submissions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                View all personal submissions, remarks history, verified SIR readings, and tracked defect tickets.
              </p>
            </div>
          </div>

          <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <span>View My Activity</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </div>

        {/* Admin Only Card: Master Data & Users */}
        {isAdmin && (
          <div
            onClick={() => onSelectWorkstation('master')}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 hover:-translate-y-1.5 transition-all duration-200 shadow-sm hover:shadow-xl hover:border-rose-500/50 cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-800/40 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                  ⚙️
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 font-mono">
                  Administrative
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                  Master Data &amp; Users
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Configure divisions, substations, feeder meters, transformer capacity, and user role credentials.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-semibold text-rose-600 dark:text-rose-400">
              <span>Open Master Data</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

