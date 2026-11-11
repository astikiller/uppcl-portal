"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { UserActivityItem } from '@/app/api/user/activity/route';
import { WorkstationHeader } from '@/components/WorkstationHeader';
import { canExportExcel } from '@/lib/rbac';
import { generateMaintenancePdf } from '@/lib/pdf-generator';
import { exportToExcelFile } from '@/lib/excel-export';

interface MyActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrintPreview?: (title: string, records: UserActivityItem[]) => void;
}

export default function MyActivityModal({ isOpen, onClose, onOpenPrintPreview }: MyActivityModalProps) {
  const { user } = useAuth();
  const [activities, setActivities] = useState<UserActivityItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [activeTab, setActiveTab] = useState<'ALL' | 'ENTRY_CREATED' | 'REMARK_GIVEN'>('ALL');
  const [selectedModule, setSelectedModule] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'DESC' | 'ASC'>('DESC');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchActivities = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        username: user.username,
        fullName: user.fullName || '',
        role: user.role,
        authority: user.authority,
      });
      const res = await fetch(`/api/user/activity?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setActivities(data.activities || []);
      } else {
        setError(data.error || 'Failed to load activity logs.');
      }
    } catch (err: any) {
      console.error('Error fetching activities:', err);
      setError(err.message || 'Network error fetching activity history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && user) {
      fetchActivities();
    }
  }, [isOpen, user]);

  // Tab counts
  const countEntriesCreated = useMemo(
    () => activities.filter((a) => a.type === 'ENTRY_CREATED').length,
    [activities]
  );
  const countRemarksGiven = useMemo(
    () => activities.filter((a) => a.type === 'REMARK_GIVEN').length,
    [activities]
  );

  // Filtered & Sorted Activities
  const filteredActivities = useMemo(() => {
    let result = [...activities];

    // Filter by Tab
    if (activeTab === 'ENTRY_CREATED') {
      result = result.filter((a) => a.type === 'ENTRY_CREATED');
    } else if (activeTab === 'REMARK_GIVEN') {
      result = result.filter((a) => a.type === 'REMARK_GIVEN');
    }

    // Filter by Module
    if (selectedModule !== 'ALL') {
      result = result.filter((a) => a.module === selectedModule);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((a) => {
        return (
          a.substation.toLowerCase().includes(q) ||
          (a.feederOrEquipment && a.feederOrEquipment.toLowerCase().includes(q)) ||
          a.details.toLowerCase().includes(q) ||
          (a.remarkContent && a.remarkContent.toLowerCase().includes(q)) ||
          (a.statusOrTicket && a.statusOrTicket.toLowerCase().includes(q)) ||
          (a.targetEntry && a.targetEntry.toLowerCase().includes(q))
        );
      });
    }

    // Sorting
    const parseDateToMs = (dStr?: string) => {
      if (!dStr) return 0;
      const clean = dStr.trim().replace(/\//g, '-');
      const dmy = clean.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
      if (dmy) {
        return new Date(`${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`).getTime();
      }
      const ymd = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (ymd) {
        return new Date(`${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`).getTime();
      }
      return 0;
    };

    result.sort((a, b) => {
      const diff = parseDateToMs(b.date) - parseDateToMs(a.date);
      return sortOrder === 'DESC' ? diff : -diff;
    });

    return result;
  }, [activities, activeTab, selectedModule, searchQuery, sortOrder]);

  if (!isOpen) return null;

  const handleDownloadActivityPdf = () => {
    generateMaintenancePdf({
      reportType: 'ACTIVITY',
      title: `UPPCL User Activity & Remarks History — ${user?.fullName || user?.username || 'Officer'}`,
      records: filteredActivities,
      userFullName: user?.fullName || user?.username,
      userRole: user?.roleTitle || user?.role,
      userAuthority: user?.authority,
      substation: selectedModule === 'ALL' ? 'All Sub-Stations' : selectedModule,
      filterDate: sortOrder === 'DESC' ? 'All Dates (Newest First)' : 'All Dates (Oldest First)',
      filteredStaff: user?.fullName || user?.username || 'Self',
    });
  };

  const handleExportActivityExcel = async () => {
    await exportToExcelFile({
      module: 'ACTIVITY',
      records: filteredActivities,
      metadata: {
        moduleName: 'UPPCL My Activity & Remarks History',
        userFullName: user?.fullName || user?.username,
        userRole: user?.roleTitle || user?.role,
        userAuthority: user?.authority,
        substation: selectedModule === 'ALL' ? 'All Modules' : selectedModule,
        datePeriod: 'Complete Activity Log',
        loggedBy: user?.fullName || user?.username,
      },
    });
  };

  const handlePrintPreview = () => {
    if (onOpenPrintPreview) {
      onOpenPrintPreview(
        `UPPCL Activity & Remarks History — ${user?.fullName || user?.username || 'Officer'}`,
        filteredActivities
      );
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-7xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Standardized Workstation Header */}
        <div className="p-4 sm:p-5 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
          <WorkstationHeader
            icon="📑"
            title="My Activity & Remarks History"
            roleBadge={`${user?.shortTitle || user?.role || 'Officer'} (${user?.authority || 'UPPCL'})`}
            subtitle="Complete chronological audit log of all entries submitted and supervisory remarks given."
            onBack={onClose}
            backLabel="Workstations"
            onRefresh={fetchActivities}
            isRefreshing={loading}
            onDownloadPdf={handleDownloadActivityPdf}
            pdfDisabled={filteredActivities.length === 0}
            pdfTitle="Download My Activity & Remarks History as PDF"
            showExcel={canExportExcel(user?.role, user?.authority)}
            onExportExcel={handleExportActivityExcel}
            excelDisabled={filteredActivities.length === 0}
            excelTitle="Export My Activity & Remarks History to Excel (.xlsx)"
            onPrintPreview={handlePrintPreview}
            printDisabled={filteredActivities.length === 0}
            className="!mb-0"
          />
        </div>

        {/* Toolbar: Navigation Tabs & Global Controls */}
        <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {/* Main Category Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'ALL'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Activity ({activities.length})
            </button>
            <button
              onClick={() => setActiveTab('ENTRY_CREATED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'ENTRY_CREATED'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ✍️ Entries Created ({countEntriesCreated})
            </button>
            <button
              onClick={() => setActiveTab('REMARK_GIVEN')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'REMARK_GIVEN'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              💬 Remarks Given ({countRemarksGiven})
            </button>
          </div>

          {/* Module Filter, Sort & Search */}
          <div className="flex items-center flex-wrap gap-2">
            {/* Module Filter */}
            <select
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-slate-300 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">All Modules</option>
              <option value="TELEMETRY">⚡ Instantaneous (V & I)</option>
              <option value="RELAY">🛡️ Relay Protection</option>
              <option value="BREAKER">🔧 Breaker Maintenance</option>
              <option value="TRANSFORMER">⚡ Transformer Maint.</option>
            </select>

            {/* Sort Toggle */}
            <button
              onClick={() => setSortOrder(sortOrder === 'DESC' ? 'ASC' : 'DESC')}
              className="flex items-center gap-1 bg-slate-950 border border-slate-700 text-slate-300 text-xs rounded-lg px-2.5 py-1.5 hover:bg-slate-800 transition-colors"
              title="Toggle Date Sort Order"
            >
              <span>{sortOrder === 'DESC' ? '⬇️ Newest' : '⬆️ Oldest'}</span>
            </button>

            {/* Refresh */}
            <button
              onClick={fetchActivities}
              disabled={loading}
              className="p-1.5 bg-slate-950 border border-slate-700 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              title="Refresh Activity"
            >
              🔄
            </button>

            {/* Search Input */}
            <div className="relative">
              <input
                type="text"
                placeholder="Search substation, feeder, ticket..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded-lg pl-7 pr-3 py-1.5 w-48 sm:w-60 focus:outline-none focus:border-blue-500 placeholder-slate-500"
              />
              <span className="absolute left-2.5 top-1.5 text-xs text-slate-500">🔍</span>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <div className="animate-spin text-3xl mb-3">⚡</div>
              <p className="text-sm font-medium">Scanning sheets & aggregating activity records...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
              <span className="font-bold">Error:</span> {error}
            </div>
          ) : filteredActivities.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 border border-dashed border-slate-800 rounded-xl">
              <span className="text-4xl mb-2">📭</span>
              <p className="text-sm font-semibold text-slate-300">No activity logs match your filter criteria.</p>
              <p className="text-xs text-slate-500 mt-1">
                Try switching modules, search terms, or submitting maintenance/telemetry entries.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredActivities.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 bg-slate-950/70 border border-slate-800 hover:border-slate-700 rounded-xl transition-all shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-3"
                >
                  {/* Left Column: Module & Description */}
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      {/* Entry Type Badge */}
                      {item.type === 'ENTRY_CREATED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          ✍️ Created Entry
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                          💬 Remark / Action Given
                        </span>
                      )}

                      {/* Module Badge */}
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                        {item.moduleLabel}
                      </span>

                      {/* Ticket / Status Badge if applicable */}
                      {item.statusOrTicket && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          {item.statusOrTicket}
                        </span>
                      )}
                    </div>

                    {/* Hierarchy & Location */}
                    <div className="text-sm font-bold text-slate-200 flex items-center gap-2">
                      <span>📍 {item.substation || 'Substation'}</span>
                      {item.feederOrEquipment && (
                        <>
                          <span className="text-slate-600">•</span>
                          <span className="text-blue-400 font-semibold">{item.feederOrEquipment}</span>
                        </>
                      )}
                    </div>

                    {/* Details */}
                    <div className="text-xs text-slate-300 bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 font-mono">
                      {item.details}
                    </div>

                    {/* Remark Content if present */}
                    {item.remarkContent && (
                      <div className="text-xs text-purple-300 bg-purple-950/30 border border-purple-800/40 p-2 rounded-lg">
                        <span className="font-bold text-purple-200">Remark / Note:</span> {item.remarkContent}
                      </div>
                    )}

                    {/* Target entry context if this was a remark */}
                    {item.targetEntry && (
                      <div className="text-[11px] text-slate-400 italic">
                        Target Context: {item.targetEntry}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Date & Timestamp */}
                  <div className="text-left md:text-right shrink-0">
                    <div className="text-xs font-bold text-slate-200">{item.date}</div>
                    {item.time && <div className="text-[11px] text-slate-400">{item.time}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>
            Showing <strong className="text-slate-200">{filteredActivities.length}</strong> of{' '}
            <strong className="text-slate-200">{activities.length}</strong> recorded activities
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

