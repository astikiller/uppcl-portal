"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  Authority,
  Role,
  canExportExcel,
  canFinalCloseTicket,
  canJeTestWorkOnTicket,
  canResolveDefectTicket,
} from '@/lib/rbac';
import {
  MaintenanceReportFilterCriteria,
  formatReportPeriodLabel,
  normalizeDateToISO,
  normalizeLocationKey,
} from '@/lib/pdf-filter';
import {
  PdfReportModule,
  generateMaintenancePdf,
  generateMasterAllModulesPdf,
  generateSingleRecordPdf,
} from '@/lib/pdf-generator';
import {
  ExcelModuleType,
  exportMasterAllModulesExcel,
  exportSingleRecordExcel,
  exportToExcelFile,
} from '@/lib/excel-export';
import { exportTransformerProformaExcel } from '@/lib/transformer-proforma-excel';
import { exportTransformerProformaPDF } from '@/lib/transformer-proforma-pdf';
import { TransformerProformaData } from '@/lib/transformer-proforma-types';
import { WorkstationHeader } from '@/components/WorkstationHeader';
import { resolveRecordTicketId } from '@/lib/ticketing';

export type MasterDataRow = {
  id: number;
  division: string;
  subDivision: string;
  substation: string;
  incomingFeeder: string;
  powerTransformer: string;
  capacity: string;
  outgoingFeeder: string;
  feederNature: string;
  meterNumber: string;
  meterMake: string;
};

export type RelayRecord = {
  rowIndex: number;
  id: number;
  date: string;
  time: string;
  officerName: string;
  role: Role;
  authority: Authority;
  division: string;
  subDivision: string;
  substation: string;
  incomingFeeder: string;
  outgoingFeeder: string;
  meterNumber?: string;
  vr?: string;
  vy?: string;
  vb?: string;
  ir?: string;
  iy?: string;
  ib?: string;
  tg2Sir?: string;
  ctr?: string;
  i_pickup?: string;
  t_delay?: string;
  i_highset?: string;
  t_highset?: string;
  io_pickup?: string;
  to_delay?: string;
  io_highset?: string;
  to_highset?: string;
  relayRemark?: string;
  officerSir?: string;
  supervisoryRemarks?: string;
};

export type BreakerRecord = {
  rowIndex: number;
  id: number;
  date: string;
  time: string;
  officerName: string;
  role: Role;
  authority: Authority;
  division: string;
  subDivision: string;
  substation: string;
  voltageLevel: string;
  incomingFeeder: string;
  outgoingFeeder: string;
  feederName: string;
  defect: string;
  materialRequired: string;
  actionTaken: string;
  supervisoryRemarks?: string;
  ticketId?: string;
  ticketStatus?: string;
  defectReportedBy?: string;
  actionTakenBy?: string;
  remarkGivenBy?: string;
  jeRemark?: string;
  closedBy?: string;
};

export type TransformerRecord = {
  rowIndex: number;
  id: number;
  date: string;
  time: string;
  officerName: string;
  role: Role;
  authority: Authority;
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  feederName: string;
  defect: string;
  materialRequired: string;
  actionTaken: string;
  supervisoryRemarks?: string;
  ticketId?: string;
  ticketStatus?: string;
  defectReportedBy?: string;
  actionTakenBy?: string;
  remarkGivenBy?: string;
  jeRemark?: string;
  closedBy?: string;
};

export type TransformerTestingRecord = {
  rowIndex: number;
  id: number;
  date: string;
  time: string;
  officerName: string;
  role: Role;
  authority: Authority;
  division: string;
  subDivision: string;
  substation: string;
  transformerName: string;
  testingType: string;
  hvLvMegger?: string;
  hvEMegger?: string;
  lvEMegger?: string;
  polarizationIndex?: string;
  oilBdv?: string;
  moisturePpm?: string;
  windingResistance?: string;
  protectionStatus?: string;
  remarks?: string;
  supervisoryRemarks?: string;
  proformaData?: TransformerProformaData | null;
};

export type TelemetryReviewRecord = {
  id: string | number;
  rowIndex: number;
  sheetTitle: string;
  date: string;
  time: string;
  clerkName: string;
  officerName: string;
  role: Role;
  authority: Authority;
  substation: string;
  division?: string;
  subDivision?: string;
  incomingFeeder: string;
  outgoingFeeder: string;
  meterNumber?: string;
  meterMake?: string;
  vr?: string;
  vy?: string;
  vb?: string;
  ir?: string;
  iy?: string;
  ib?: string;
  sir?: string;
  tg2Sir?: string;
  supervisoryRemarks?: string;
};

type ReviewTabKey = 'telemetry' | 'relay' | 'breaker' | 'transformer' | 'testing';

interface ReviewDashboardProps {
  masterData: MasterDataRow[];
  externalTelemetryRecords?: any[];
  externalRelayRecords?: any[];
  externalBreakerRecords?: any[];
  externalTransformerRecords?: any[];
  onRecordUpdated?: () => void;
  onBack?: () => void;
  onOpenReportModal?: (
    type: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY',
    title: string,
    records: any[],
    criteria?: MaintenanceReportFilterCriteria
  ) => void;
}

function getTodayDateString(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function mapTabToPdfModule(tab: ReviewTabKey): 'TELEMETRY' | 'RELAY' | 'BREAKER' | 'TRANSFORMER' | 'TESTING' {
  if (tab === 'telemetry') return 'TELEMETRY';
  if (tab === 'relay') return 'RELAY';
  if (tab === 'breaker') return 'BREAKER';
  if (tab === 'transformer') return 'TRANSFORMER';
  return 'TESTING';
}

function mapTabToExcelModule(tab: ReviewTabKey): ExcelModuleType {
  if (tab === 'telemetry') return 'TELEMETRY';
  if (tab === 'relay') return 'RELAY';
  if (tab === 'breaker') return 'BREAKER';
  if (tab === 'transformer') return 'TRANSFORMER';
  return 'TESTING';
}

function getRecordSelectionKey(tab: ReviewTabKey, rec: any, fallbackIdx: number): string {
  return `${tab}::${rec.sheetTitle || ''}::${rec.rowIndex || rec.id || fallbackIdx}`;
}

function mergeSheetAndExternal<T extends { id?: any; rowIndex?: number; sheetTitle?: string; ticketId?: string }>(
  sheetRows: T[],
  externalRows: T[] = []
): T[] {
  if (!externalRows || externalRows.length === 0) return sheetRows;
  const seen = new Set<string>();
  const keyFor = (r: any) =>
    r.ticketId && r.ticketId !== '—'
      ? `TKT:${r.ticketId}`
      : `${r.sheetTitle || ''}:${r.rowIndex || r.id || ''}:${r.date || ''}:${r.time || ''}`;
  sheetRows.forEach((r) => seen.add(keyFor(r)));
  const merged = [...sheetRows];
  externalRows.forEach((ext) => {
    if (!seen.has(keyFor(ext))) {
      merged.push(ext);
    }
  });
  return merged;
}

export function ReviewDashboard({
  masterData,
  externalTelemetryRecords,
  externalRelayRecords,
  externalBreakerRecords,
  externalTransformerRecords,
  onRecordUpdated,
  onBack,
  onOpenReportModal,
}: ReviewDashboardProps) {
  const { user, canRemarkOn, isStaffViewOnly } = useAuth();

  // Target Review Sheet Tab
  const [activeSheet, setActiveSheet] = useState<ReviewTabKey>('telemetry');

  // Filter State (All Sub-Stations + All Dates supported cleanly)
  const [filterDivision, setFilterDivision] = useState<string>('');
  const [filterSubDivision, setFilterSubDivision] = useState<string>('');
  const [filterSubstation, setFilterSubstation] = useState<string>('ALL');

  const [dateMode, setDateMode] = useState<'all' | 'single' | 'range'>('all');
  const [filterSingleDate, setFilterSingleDate] = useState<string>('');
  const [filterFromDate, setFilterFromDate] = useState<string>('');
  const [filterToDate, setFilterToDate] = useState<string>('');

  // Optional Supervisory Filters
  const [submissionScope, setSubmissionScope] = useState<'ALL' | 'MINE'>('ALL');
  const [showOptionalFilters, setShowOptionalFilters] = useState<boolean>(false);
  const [filterStaffRole, setFilterStaffRole] = useState<'ALL' | Role | 'JMT' | 'SSO_TG2' | 'JE'>('ALL');
  const [filterStaffSearch, setFilterStaffSearch] = useState<string>('');
  const [filterReviewStatus, setFilterReviewStatus] = useState<'ALL' | 'PENDING' | 'JE' | 'AE_SDO' | 'EE_SE'>('ALL');
  const [filterAuthorityScope, setFilterAuthorityScope] = useState<'ALL' | Authority>('ALL');

  // Data Storage Across All 5 Tabs
  const [telemetryRecords, setTelemetryRecords] = useState<TelemetryReviewRecord[]>([]);
  const [relayRecords, setRelayRecords] = useState<RelayRecord[]>([]);
  const [breakerRecords, setBreakerRecords] = useState<BreakerRecord[]>([]);
  const [transformerRecords, setTransformerRecords] = useState<TransformerRecord[]>([]);
  const [testingRecords, setTestingRecords] = useState<TransformerTestingRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  // Row Multi-Selection State
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());

  // Inspect, Remark & Ticket Status Modal State
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [remarkInput, setRemarkInput] = useState<string>('');
  const [ticketActionTakenInput, setTicketActionTakenInput] = useState<string>('');
  const [ticketMaterialInput, setTicketMaterialInput] = useState<string>('');
  const [isSubmittingRemark, setIsSubmittingRemark] = useState<boolean>(false);
  const [isUpdatingTicketStatus, setIsUpdatingTicketStatus] = useState<boolean>(false);
  const [modalFeedback, setModalFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Build Substation -> { division, subDivision } Lookup from Master Data
  const substationHierarchyMap = useMemo(() => {
    const map = new Map<string, { division: string; subDivision: string }>();
    masterData.forEach((m) => {
      const k = normalizeLocationKey(m.substation);
      if (k && !map.has(k)) {
        map.set(k, { division: m.division || '', subDivision: m.subDivision || '' });
      }
    });
    return map;
  }, [masterData]);

  const enrichWithHierarchy = useCallback(
    <T extends { substation?: string; division?: string; subDivision?: string }>(rows: T[]): T[] => {
      return rows.map((r) => {
        if (r.division && r.subDivision) return r;
        const meta = substationHierarchyMap.get(normalizeLocationKey(r.substation));
        if (!meta) return r;
        return {
          ...r,
          division: r.division || meta.division,
          subDivision: r.subDivision || meta.subDivision,
        };
      });
    },
    [substationHierarchyMap]
  );

  // Synchronize ALL 5 tabs concurrently from backend cached endpoints
  const loadSheetData = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const results = await Promise.allSettled([
        fetch('/api/admin/tg2-readings?all=true').then((r) => r.json()),
        fetch('/api/admin/relay').then((r) => r.json()),
        fetch('/api/maintenance/breaker').then((r) => r.json()),
        fetch('/api/maintenance/transformer').then((r) => r.json()),
        fetch('/api/maintenance/transformer-testing').then((r) => r.json()),
      ]);

      const errors: string[] = [];

      if (results[0].status === 'fulfilled' && results[0].value?.success) {
        setTelemetryRecords(
          enrichWithHierarchy(
            mergeSheetAndExternal(results[0].value.readings || [], externalTelemetryRecords)
          )
        );
      } else {
        errors.push('Telemetry (V & I)');
      }

      if (results[1].status === 'fulfilled' && results[1].value?.success) {
        setRelayRecords(
          enrichWithHierarchy(
            mergeSheetAndExternal(results[1].value.records || [], externalRelayRecords)
          )
        );
      } else {
        errors.push('Relay Protection');
      }

      if (results[2].status === 'fulfilled' && results[2].value?.success) {
        setBreakerRecords(
          enrichWithHierarchy(
            mergeSheetAndExternal(results[2].value.records || [], externalBreakerRecords)
          )
        );
      } else {
        errors.push('Breaker Maintenance');
      }

      if (results[3].status === 'fulfilled' && results[3].value?.success) {
        setTransformerRecords(
          enrichWithHierarchy(
            mergeSheetAndExternal(results[3].value.records || [], externalTransformerRecords)
          )
        );
      } else {
        errors.push('Transformer Maintenance');
      }

      if (results[4].status === 'fulfilled' && results[4].value?.success) {
        setTestingRecords(enrichWithHierarchy(results[4].value.records || []));
      } else {
        errors.push('Transformer Testing');
      }

      if (errors.length > 0) {
        setLoadError(`Partial sync warning — failed to refresh: ${errors.join(', ')}`);
      }
      setLastSyncedAt(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch (err: any) {
      setLoadError(err.message || 'Network error while syncing records across tabs.');
    } finally {
      setIsLoading(false);
    }
  }, [
    enrichWithHierarchy,
    externalTelemetryRecords,
    externalRelayRecords,
    externalBreakerRecords,
    externalTransformerRecords,
  ]);

  // Fetch all 5 tabs on initial mount and whenever external records update
  useEffect(() => {
    loadSheetData();
  }, [loadSheetData]);

  // Aggregate unique divisions, sub-divisions, and substations from BOTH masterData & live records
  const allCombinedRecords = useMemo(
    () => [
      ...telemetryRecords,
      ...relayRecords,
      ...breakerRecords,
      ...transformerRecords,
      ...testingRecords,
    ],
    [telemetryRecords, relayRecords, breakerRecords, transformerRecords, testingRecords]
  );

  const divisions = useMemo(() => {
    const map = new Map<string, string>();
    [...masterData, ...allCombinedRecords].forEach((item: any) => {
      const k = normalizeLocationKey(item.division);
      if (k && !map.has(k)) map.set(k, String(item.division).trim());
    });
    return Array.from(map.values()).sort();
  }, [masterData, allCombinedRecords]);

  const subDivisions = useMemo(() => {
    const map = new Map<string, string>();
    const targetDiv = normalizeLocationKey(filterDivision);
    [...masterData, ...allCombinedRecords].forEach((item: any) => {
      if (targetDiv && normalizeLocationKey(item.division) !== targetDiv) return;
      const k = normalizeLocationKey(item.subDivision);
      if (k && !map.has(k)) map.set(k, String(item.subDivision).trim());
    });
    return Array.from(map.values()).sort();
  }, [masterData, allCombinedRecords, filterDivision]);

  const substations = useMemo(() => {
    const map = new Map<string, string>();
    const targetDiv = normalizeLocationKey(filterDivision);
    const targetSubDiv = normalizeLocationKey(filterSubDivision);
    [...masterData, ...allCombinedRecords].forEach((item: any) => {
      if (targetDiv && normalizeLocationKey(item.division) !== targetDiv) return;
      if (targetSubDiv && normalizeLocationKey(item.subDivision) !== targetSubDiv) return;
      const k = normalizeLocationKey(item.substation);
      if (k && !map.has(k)) map.set(k, String(item.substation).trim());
    });
    return Array.from(map.values()).sort();
  }, [masterData, allCombinedRecords, filterDivision, filterSubDivision]);

  // Selection Validation (Supports "ALL" Sub-Stations & "all" Date Mode)
  const isSubstationSelected = Boolean(filterSubstation && filterSubstation.trim() !== '');
  const isDateSelected =
    dateMode === 'all' ||
    (dateMode === 'single'
      ? Boolean(filterSingleDate && filterSingleDate.trim() !== '')
      : Boolean(filterFromDate && filterToDate));

  const isMandatorySatisfied = isSubstationSelected && isDateSelected;

  // Reusable Filtering Pipeline (shared across active tab, all 5 badge counters & 5-module Master Export)
  const filterRecordsForTab = useCallback(
    (recordsPool: any[]): any[] => {
      if (!isMandatorySatisfied) return [];

      const targetDiv = normalizeLocationKey(filterDivision);
      const targetSubDiv = normalizeLocationKey(filterSubDivision);
      const targetSub = normalizeLocationKey(filterSubstation);
      const targetSingleIso = dateMode === 'single' ? normalizeDateToISO(filterSingleDate) : null;
      let targetFromIso = dateMode === 'range' ? normalizeDateToISO(filterFromDate) : null;
      let targetToIso = dateMode === 'range' ? normalizeDateToISO(filterToDate) : null;
      if (targetFromIso && targetToIso && targetFromIso > targetToIso) {
        const tmp = targetFromIso;
        targetFromIso = targetToIso;
        targetToIso = tmp;
      }

      return recordsPool.filter((rec: any) => {
        // 1. Cascading Location Matching (normalized case & whitespace)
        if (targetSub === 'ALL') {
          if (targetDiv && normalizeLocationKey(rec.division) !== targetDiv) return false;
          if (targetSubDiv && normalizeLocationKey(rec.subDivision) !== targetSubDiv) return false;
        } else {
          const recSub = normalizeLocationKey(rec.substation);
          if (recSub !== targetSub) return false;
        }

        // 2. Date Format-Normalized Filtering (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD -> YYYY-MM-DD)
        if (dateMode !== 'all') {
          const recDateNorm = normalizeDateToISO(rec.date);
          if (!recDateNorm) return false;

          if (dateMode === 'single') {
            if (targetSingleIso && recDateNorm !== targetSingleIso) return false;
          } else if (dateMode === 'range') {
            if (targetFromIso && recDateNorm < targetFromIso) return false;
            if (targetToIso && recDateNorm > targetToIso) return false;
          }
        }

        // 3. Opt-in Submission Ownership Filter (Default 'ALL' lets JMT & SSO/TG2 view all entries across tabs)
        if (submissionScope === 'MINE' && user) {
          const uName = (user.fullName || '').toLowerCase().trim();
          const uHandle = (user.username || '').toLowerCase().trim();
          const candidateActors = [
            rec.officerName,
            rec.clerkName,
            rec.defectReportedBy,
            rec.actionTakenBy,
          ]
            .map((v) => String(v || '').toLowerCase().trim())
            .filter(Boolean);

          const nameMatch = candidateActors.some(
            (actor) =>
              (uName.length > 0 && (actor.includes(uName) || uName.includes(actor))) ||
              (uHandle.length > 0 && (actor.includes(uHandle) || uHandle.includes(actor)))
          );
          const roleAuthMatch = rec.role === user.role && rec.authority === user.authority;
          if (!nameMatch && !roleAuthMatch) return false;
        }

        // 4. Optional Supervisory Filters
        if (filterStaffRole !== 'ALL') {
          const recRole = String(rec.role || '');
          if (filterStaffRole === 'JE') {
            if (!recRole.includes('JE')) return false;
          } else if (filterStaffRole === 'JMT') {
            if (recRole !== 'JMT') return false;
          } else if (filterStaffRole === 'SSO_TG2') {
            if (recRole !== 'SSO_TG2' && !recRole.includes('TG2') && !recRole.includes('SSO')) return false;
          } else if (recRole !== filterStaffRole) {
            return false;
          }
        }

        if (filterStaffSearch.trim()) {
          const term = filterStaffSearch.toLowerCase().trim();
          const officer = `${rec.officerName || ''} ${rec.clerkName || ''}`.toLowerCase();
          if (!officer.includes(term)) return false;
        }

        const remarks = (rec.supervisoryRemarks || '').trim();
        if (filterReviewStatus === 'PENDING') {
          if (remarks.length > 0) return false;
        } else if (filterReviewStatus === 'JE') {
          if (!remarks.toUpperCase().includes('JE_') && !remarks.toUpperCase().includes('(JE')) return false;
        } else if (filterReviewStatus === 'AE_SDO') {
          if (
            !remarks.toUpperCase().includes('AE_') &&
            !remarks.toUpperCase().includes('(AE') &&
            !remarks.toUpperCase().includes('SDO')
          ) {
            return false;
          }
        } else if (filterReviewStatus === 'EE_SE') {
          if (
            !remarks.toUpperCase().includes('EE_') &&
            !remarks.toUpperCase().includes('(EE') &&
            !remarks.toUpperCase().includes('SE_') &&
            !remarks.toUpperCase().includes('(SE')
          ) {
            return false;
          }
        }

        if (filterAuthorityScope !== 'ALL' && rec.authority !== filterAuthorityScope) {
          return false;
        }

        return true;
      });
    },
    [
      isMandatorySatisfied,
      filterDivision,
      filterSubDivision,
      filterSubstation,
      dateMode,
      filterSingleDate,
      filterFromDate,
      filterToDate,
      submissionScope,
      user,
      filterStaffRole,
      filterStaffSearch,
      filterReviewStatus,
      filterAuthorityScope,
    ]
  );

  // Live filtered arrays across all 5 modules
  const filteredTelemetry = useMemo(() => filterRecordsForTab(telemetryRecords), [telemetryRecords, filterRecordsForTab]);
  const filteredRelay = useMemo(() => filterRecordsForTab(relayRecords), [relayRecords, filterRecordsForTab]);
  const filteredBreaker = useMemo(() => filterRecordsForTab(breakerRecords), [breakerRecords, filterRecordsForTab]);
  const filteredTransformer = useMemo(() => filterRecordsForTab(transformerRecords), [transformerRecords, filterRecordsForTab]);
  const filteredTesting = useMemo(() => filterRecordsForTab(testingRecords), [testingRecords, filterRecordsForTab]);

  // Fixed: activeSheet === 'telemetry' now returns telemetryRecords cleanly!
  const currentRawRecords = useMemo(() => {
    if (activeSheet === 'telemetry') return telemetryRecords;
    if (activeSheet === 'relay') return relayRecords;
    if (activeSheet === 'breaker') return breakerRecords;
    if (activeSheet === 'transformer') return transformerRecords;
    return testingRecords;
  }, [activeSheet, telemetryRecords, relayRecords, breakerRecords, transformerRecords, testingRecords]);

  const filteredRecords = useMemo(() => {
    if (activeSheet === 'telemetry') return filteredTelemetry;
    if (activeSheet === 'relay') return filteredRelay;
    if (activeSheet === 'breaker') return filteredBreaker;
    if (activeSheet === 'transformer') return filteredTransformer;
    return filteredTesting;
  }, [activeSheet, filteredTelemetry, filteredRelay, filteredBreaker, filteredTransformer, filteredTesting]);

  // Clear checkbox selection when changing sheet or filters
  useEffect(() => {
    setSelectedRowKeys(new Set());
  }, [activeSheet, filterDivision, filterSubDivision, filterSubstation, dateMode, filterSingleDate, filterFromDate, filterToDate, submissionScope]);

  const selectedRecordsList = useMemo(() => {
    if (selectedRowKeys.size === 0) return [];
    return filteredRecords.filter((rec, idx) =>
      selectedRowKeys.has(getRecordSelectionKey(activeSheet, rec, idx))
    );
  }, [filteredRecords, selectedRowKeys, activeSheet]);

  const pendingCount = useMemo(
    () => filteredRecords.filter((r: any) => !(r.supervisoryRemarks || '').trim()).length,
    [filteredRecords]
  );
  const reviewedCount = filteredRecords.length - pendingCount;

  const activePeriodLabel = useMemo(() => {
    const mappedMode = dateMode === 'single' ? 'SINGLE' : dateMode === 'range' ? 'RANGE' : 'ALL';
    return formatReportPeriodLabel(mappedMode, filterSingleDate, filterFromDate, filterToDate, 'All Dates');
  }, [dateMode, filterSingleDate, filterFromDate, filterToDate]);

  const activeCriteria: MaintenanceReportFilterCriteria = useMemo(
    () => ({
      scope: mapTabToPdfModule(activeSheet) === 'TELEMETRY' ? 'CURRENT_VIEW' : (mapTabToPdfModule(activeSheet) as any),
      division: filterDivision || 'ALL',
      subDivision: filterSubDivision || 'ALL',
      substation: filterSubstation || 'ALL',
      dateMode: dateMode === 'single' ? 'SINGLE' : dateMode === 'range' ? 'RANGE' : 'ALL',
      singleDate: filterSingleDate,
      startDate: filterFromDate,
      endDate: filterToDate,
      loggedBy: filterStaffSearch || 'ALL',
    }),
    [activeSheet, filterDivision, filterSubDivision, filterSubstation, dateMode, filterSingleDate, filterFromDate, filterToDate, filterStaffSearch]
  );

  const isRecordRemarkableByUser = useCallback(
    (rec: any): boolean => {
      if (!rec || isStaffViewOnly || !user) return false;
      if ((activeSheet === 'relay' || activeSheet === 'testing') && user.authority === 'DISTRIBUTION') {
        return false;
      }
      return canRemarkOn(rec.authority);
    },
    [activeSheet, canRemarkOn, isStaffViewOnly, user]
  );

  // Instant In-Place State Patcher (No Page Reload Required)
  const applyInPlaceRecordPatch = useCallback(
    (tab: ReviewTabKey, targetRec: any, patch: Record<string, any>) => {
      const isMatch = (r: any) =>
        (r.sheetTitle || '') === (targetRec.sheetTitle || '') &&
        r.rowIndex === targetRec.rowIndex &&
        String(r.id) === String(targetRec.id);

      const updater = (prev: any[]) => prev.map((r) => (isMatch(r) ? { ...r, ...patch } : r));

      if (tab === 'telemetry') setTelemetryRecords(updater);
      else if (tab === 'relay') setRelayRecords(updater);
      else if (tab === 'breaker') setBreakerRecords(updater);
      else if (tab === 'transformer') setTransformerRecords(updater);
      else if (tab === 'testing') setTestingRecords(updater);

      setSelectedRecord((prev: any) => (prev && isMatch(prev) ? { ...prev, ...patch } : prev));
    },
    []
  );

  // Submit Supervisory Remark (Persists to Google Sheet + Immediate In-Place React Update)
  const handleSubmitRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedRecord) return;

    if (!remarkInput.trim()) {
      setModalFeedback({ type: 'error', message: 'Please enter a valid official remark or instruction.' });
      return;
    }

    if (!isRecordRemarkableByUser(selectedRecord)) {
      setModalFeedback({
        type: 'error',
        message:
          (activeSheet === 'relay' || activeSheet === 'testing') && user.authority === 'DISTRIBUTION'
            ? `Access Denied: Distribution Authority (${user.role}) cannot remark on ${
                activeSheet === 'relay' ? 'Relay Protection / SIR Relay' : 'Transformer Testing'
              } records.`
            : `Cross-Authority Restriction: As a ${user.authority} officer, you cannot remark on ${selectedRecord.authority} Authority entries.`,
      });
      return;
    }

    setIsSubmittingRemark(true);
    setModalFeedback(null);

    try {
      const endpoint =
        activeSheet === 'telemetry'
          ? '/api/admin/tg2-readings'
          : activeSheet === 'relay'
          ? '/api/admin/relay'
          : activeSheet === 'breaker'
          ? '/api/maintenance/breaker'
          : activeSheet === 'transformer'
          ? '/api/maintenance/transformer'
          : '/api/maintenance/transformer-testing';

      const payload =
        activeSheet === 'telemetry'
          ? {
              sheetTitle: selectedRecord.sheetTitle,
              rowIndex: selectedRecord.rowIndex,
              entryAuthority: selectedRecord.authority,
              remark: remarkInput.trim(),
              userRole: user.role,
              userAuthority: user.authority,
              userName: user.fullName || user.username,
            }
          : {
              rowIndex: selectedRecord.rowIndex,
              entryAuthority: selectedRecord.authority,
              remark: remarkInput.trim(),
              userRole: user.role,
              userAuthority: user.authority,
              userName: user.fullName || user.username,
            };

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record remark.');
      }

      const patchFields: Record<string, any> = {
        supervisoryRemarks: data.updatedRemark || selectedRecord.supervisoryRemarks,
      };
      if (data.remarkGivenBy) patchFields.remarkGivenBy = data.remarkGivenBy;
      if (activeSheet === 'testing' && selectedRecord.proformaData) {
        patchFields.proformaData = {
          ...selectedRecord.proformaData,
          supervisoryRemarks: data.updatedRemark || selectedRecord.supervisoryRemarks,
        };
      }

      // Immediate in-place update so badge counts & table reflect without reload
      applyInPlaceRecordPatch(activeSheet, selectedRecord, patchFields);
      setRemarkInput('');
      setModalFeedback({
        type: 'success',
        message: `✓ Supervisory remark persisted to Google Sheets row #${selectedRecord.rowIndex} and synced immediately.`,
      });

      onRecordUpdated?.();
      loadSheetData();
    } catch (err: any) {
      setModalFeedback({ type: 'error', message: err.message || 'Failed to submit remark.' });
    } finally {
      setIsSubmittingRemark(false);
    }
  };

  // Immediate Ticket Status Update / Closure from Review Modal (Breaker & Transformer)
  const handleTicketLifecycleAction = async (
    action: 'save_material' | 'complete_work' | 'final_close'
  ) => {
    if (!user || !selectedRecord || (activeSheet !== 'breaker' && activeSheet !== 'transformer')) return;

    if (action === 'save_material' && !ticketMaterialInput.trim()) {
      setModalFeedback({ type: 'error', message: 'Enter Material Required before saving as AWAITING MATERIAL.' });
      return;
    }
    if (action === 'complete_work' && !ticketActionTakenInput.trim()) {
      setModalFeedback({ type: 'error', message: 'Enter Action Taken before marking ticket as TICKET ON HOLD.' });
      return;
    }

    setIsUpdatingTicketStatus(true);
    setModalFeedback(null);

    const endpoint =
      activeSheet === 'breaker' ? '/api/maintenance/breaker' : '/api/maintenance/transformer';

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          rowIndex: selectedRecord.rowIndex,
          userRole: user.role,
          userAuthority: user.authority,
          userName: user.fullName || user.username,
          materialRequired: ticketMaterialInput.trim() || selectedRecord.materialRequired || '',
          actionTaken: ticketActionTakenInput.trim() || selectedRecord.actionTaken || '',
          remark: remarkInput.trim(),
          supervisoryRemarks: remarkInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update ticket status.');
      }

      const fallbackStatus =
        action === 'final_close'
          ? 'CLOSED'
          : action === 'save_material'
          ? 'AWAITING MATERIAL'
          : 'TICKET ON HOLD';
      const patch: Record<string, any> = {
        ticketStatus: data.ticketStatus || fallbackStatus,
      };
      if (data.actionTakenBy) patch.actionTakenBy = data.actionTakenBy;
      if (data.closedBy) patch.closedBy = data.closedBy;
      if (ticketActionTakenInput.trim()) patch.actionTaken = ticketActionTakenInput.trim();
      if (ticketMaterialInput.trim()) patch.materialRequired = ticketMaterialInput.trim();
      if (remarkInput.trim() && action === 'final_close') {
        patch.supervisoryRemarks = `[Approved/Closed - ${user.fullName || user.username}]: ${remarkInput.trim()}`;
      }

      applyInPlaceRecordPatch(activeSheet, selectedRecord, patch);
      setModalFeedback({
        type: 'success',
        message: data.message || `Ticket status updated to ${patch.ticketStatus}.`,
      });
      onRecordUpdated?.();
      loadSheetData();
    } catch (err: any) {
      setModalFeedback({ type: 'error', message: err.message || 'Ticket update failed.' });
    } finally {
      setIsUpdatingTicketStatus(false);
    }
  };

  // Single-Record Export Helpers
  const handleSingleRecordPdf = (rec: any) => {
    if (activeSheet === 'testing' && rec.proformaData) {
      exportTransformerProformaPDF(rec.proformaData);
      return;
    }
    generateSingleRecordPdf({
      module: mapTabToPdfModule(activeSheet),
      record: rec,
      userFullName: user?.fullName || user?.username,
      userRole: user?.roleTitle || user?.role,
      userAuthority: user?.authority,
    });
  };

  const handleSingleRecordExcel = async (rec: any) => {
    if (activeSheet === 'testing' && rec.proformaData) {
      await exportTransformerProformaExcel(rec.proformaData);
      return;
    }
    const mod = mapTabToExcelModule(activeSheet);
    await exportSingleRecordExcel(mod, rec, {
      moduleName: `UPPCL ${mod} Single Entry Export`,
      userFullName: user?.fullName || user?.username,
      userRole: user?.roleTitle || user?.role,
      userAuthority: user?.authority,
      substation: rec.substation || 'Station',
      division: rec.division,
      datePeriod: rec.date || 'Single Record',
      loggedBy: rec.clerkName || rec.officerName || undefined,
    });
  };

  const handleDownloadCollectionPdf = (recordsToExport: any[], suffixLabel = '') => {
    const type = mapTabToPdfModule(activeSheet);
    const baseTitle =
      type === 'TELEMETRY'
        ? 'UPPCL - Instantaneous Telemetry (V & I) Operations Register'
        : type === 'RELAY'
        ? 'UPPCL - SIR Relay & Feeder Relay Protection Settings Register'
        : type === 'TESTING'
        ? 'UPPCL - Power Transformer Testing Diagnostics Register'
        : 'UPPCL - Sub-Station Maintenance Report';

    generateMaintenancePdf({
      reportType: type,
      title: suffixLabel ? `${baseTitle} (${suffixLabel})` : baseTitle,
      records: recordsToExport,
      userFullName: user?.fullName || user?.username,
      userRole: user?.roleTitle || user?.role,
      userAuthority: user?.authority,
      division: filterDivision || undefined,
      subDivision: filterSubDivision || undefined,
      substation: filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation,
      filterDate: activePeriodLabel,
      filteredStaff: filterStaffSearch || (filterStaffRole !== 'ALL' ? filterStaffRole : 'All Staff'),
      criteria: activeCriteria,
    });
  };

  const handleDownloadCollectionExcel = async (recordsToExport: any[]) => {
    const mod = mapTabToExcelModule(activeSheet);
    await exportToExcelFile({
      module: mod,
      records: recordsToExport,
      metadata: {
        moduleName: `UPPCL ${mod} Register`,
        userFullName: user?.fullName || user?.username,
        userRole: user?.roleTitle || user?.role,
        userAuthority: user?.authority,
        substation: filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation,
        division: filterDivision || 'All Divisions',
        subDivision: filterSubDivision || 'All Sub-Divisions',
        datePeriod: activePeriodLabel,
        loggedBy: filterStaffSearch || (filterStaffRole !== 'ALL' ? filterStaffRole : 'All Staff'),
      },
    });
  };

  const handleMasterExportExcel = () => {
    exportMasterAllModulesExcel({
      telemetryRecords: filteredTelemetry,
      relayRecords: filteredRelay,
      breakerRecords: filteredBreaker,
      transformerRecords: filteredTransformer,
      testingRecords: filteredTesting,
      metadata: {
        moduleName: 'UPPCL Combined All 5 Modules Master Report',
        userFullName: user?.fullName || user?.username,
        userRole: user?.roleTitle || user?.role,
        userAuthority: user?.authority,
        substation: filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation,
        division: filterDivision ? `${filterDivision}${filterSubDivision ? ` / ${filterSubDivision}` : ''}` : 'All Divisions',
        datePeriod: activePeriodLabel,
        loggedBy: filterStaffSearch || (filterStaffRole !== 'ALL' ? filterStaffRole : 'All Staff'),
      },
    });
  };

  const handleMasterExportPdf = () => {
    generateMasterAllModulesPdf({
      telemetryRecords: filteredTelemetry,
      relayRecords: filteredRelay,
      breakerRecords: filteredBreaker,
      transformerRecords: filteredTransformer,
      testingRecords: filteredTesting,
      userFullName: user?.fullName || user?.username,
      userRole: user?.roleTitle || user?.role,
      userAuthority: user?.authority,
      substation: filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation,
      division: filterDivision || 'All Divisions',
      subDivision: filterSubDivision || 'All Sub-Divisions',
      periodLabel: activePeriodLabel,
      staffLabel: filterStaffSearch || (filterStaffRole !== 'ALL' ? filterStaffRole : 'All Staff'),
    });
  };

  const handleQuickPresetToday = () => {
    setFilterSubstation('ALL');
    setDateMode('single');
    setFilterSingleDate(getTodayDateString());
  };

  const handleShowAllRecords = () => {
    setFilterDivision('');
    setFilterSubDivision('');
    setFilterSubstation('ALL');
    setDateMode('all');
    setFilterSingleDate('');
    setFilterFromDate('');
    setFilterToDate('');
    setSubmissionScope('ALL');
  };

  const canExcelHere = activeSheet === 'telemetry' || canExportExcel(user?.role, user?.authority);
  const allVisibleKeys = useMemo(
    () => filteredRecords.map((rec, idx) => getRecordSelectionKey(activeSheet, rec, idx)),
    [filteredRecords, activeSheet]
  );
  const areAllSelected =
    allVisibleKeys.length > 0 && allVisibleKeys.every((k) => selectedRowKeys.has(k));

  const toggleSelectAll = () => {
    if (areAllSelected) {
      setSelectedRowKeys(new Set());
    } else {
      setSelectedRowKeys(new Set(allVisibleKeys));
    }
  };

  const toggleRowKey = (key: string) => {
    setSelectedRowKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openInspectModal = (rec: any) => {
    setSelectedRecord(rec);
    setRemarkInput('');
    setTicketActionTakenInput(rec.actionTaken || '');
    setTicketMaterialInput(rec.materialRequired || '');
    setModalFeedback(null);
  };

  return (
    <div className="max-w-7xl w-full mx-auto">
      <WorkstationHeader
        icon="📋"
        title="Hierarchical Review & Remarks"
        roleBadge={`${user?.shortTitle || user?.role || 'Officer'} (${user?.authority || 'UPPCL'})`}
        secondaryBadge={lastSyncedAt ? `Synced ${lastSyncedAt}` : undefined}
        subtitle="Real-time multi-tab supervisory review dashboard with normalized date/substation matching, bulk & individual downloads, and in-place remarks."
        onBack={onBack || (() => {})}
        onRefresh={loadSheetData}
        isRefreshing={isLoading}
        refreshLabel="Sync 5 Tabs"
        onDownloadPdf={() => handleDownloadCollectionPdf(filteredRecords)}
        pdfDisabled={!isMandatorySatisfied || filteredRecords.length === 0}
        pdfTitle="Download PDF of all filtered entries in active tab"
        showExcel={canExcelHere}
        onExportExcel={() => handleDownloadCollectionExcel(filteredRecords)}
        excelDisabled={!isMandatorySatisfied || filteredRecords.length === 0}
        excelTitle="Export all filtered entries in active tab to Excel (.xlsx)"
        onPrintPreview={
          onOpenReportModal
            ? () => {
                const type = mapTabToPdfModule(activeSheet);
                const subLabel = filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation;
                onOpenReportModal(
                  type,
                  `UPPCL ${type} Register - ${subLabel}`,
                  filteredRecords,
                  activeCriteria
                );
              }
            : undefined
        }
        printDisabled={!isMandatorySatisfied || filteredRecords.length === 0}
      />

      <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-4 sm:p-6 shadow-xl w-full space-y-6">

      {loadError && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
          ⚠️ {loadError}
        </div>
      )}

      {/* Target Sheet Selection Tabs (Live Filtered Counts Across All 5 Tabs) */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3 overflow-x-auto no-scrollbar">
        {[
          { key: 'telemetry' as const, label: '⚡ Instantaneous (V & I)', count: isMandatorySatisfied ? filteredTelemetry.length : telemetryRecords.length },
          { key: 'relay' as const, label: '🛡️ Relay Protection / SIR', count: isMandatorySatisfied ? filteredRelay.length : relayRecords.length },
          { key: 'breaker' as const, label: '🔧 Breaker Maintenance', count: isMandatorySatisfied ? filteredBreaker.length : breakerRecords.length },
          { key: 'transformer' as const, label: '⚡ Transformer Maint.', count: isMandatorySatisfied ? filteredTransformer.length : transformerRecords.length },
          { key: 'testing' as const, label: '🧪 Transformer Testing', count: isMandatorySatisfied ? filteredTesting.length : testingRecords.length },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveSheet(tab.key);
              setSelectedRecord(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
              activeSheet === tab.key
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* 2. FILTERS PANEL */}
      <div className="bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
              🔍 Query &amp; Location / Date Filters
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Opt-in Submission Scope Toggle Chip (Default: All Submissions) */}
            <div
              role="group"
              aria-label="Submission visibility scope"
              className="inline-flex items-center rounded-lg bg-slate-200/80 dark:bg-white/10 p-0.5 border border-slate-300/70 dark:border-white/10"
            >
              <button
                type="button"
                onClick={() => setSubmissionScope('ALL')}
                className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                  submissionScope === 'ALL'
                    ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                👥 All Submissions
              </button>
              <button
                type="button"
                onClick={() => setSubmissionScope('MINE')}
                className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                  submissionScope === 'MINE'
                    ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                👤 My Submissions Only
              </button>
            </div>
            <button
              type="button"
              onClick={handleShowAllRecords}
              className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-medium transition-colors"
            >
              🌐 All Stations &amp; All Dates
            </button>
            <button
              type="button"
              onClick={handleQuickPresetToday}
              className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-medium transition-colors"
            >
              ⚡ Quick: Today
            </button>
            <button
              type="button"
              onClick={() => setShowOptionalFilters(!showOptionalFilters)}
              className="text-xs px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-700 dark:text-slate-300 font-medium transition-colors"
            >
              {showOptionalFilters ? '▲ Hide Advanced Filters' : '▼ Advanced / Optional Filters'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Sub-Station Filter with "ALL" */}
          <div className="space-y-1.5 lg:col-span-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Sub-Station *</span>
              {!filterSubstation ? (
                <span className="text-[10px] text-rose-500 font-normal">Selection Required</span>
              ) : (
                <span className="text-[10px] text-emerald-500 font-semibold">
                  ✓ {filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation}
                </span>
              )}
            </label>
            <select
              value={filterSubstation}
              onChange={(e) => setFilterSubstation(e.target.value)}
              className={`w-full bg-white dark:bg-slate-900 border rounded-xl p-2.5 text-xs text-slate-900 dark:text-white transition-all ${
                !filterSubstation
                  ? 'border-rose-400 dark:border-rose-500/50 ring-1 ring-rose-400/20'
                  : 'border-slate-300 dark:border-white/10 focus:border-blue-500'
              }`}
            >
              <option value="">-- Choose Sub-Station (Mandatory) --</option>
              <option value="ALL">🌐 All Sub-Stations ({substations.length})</option>
              {substations.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            {/* Narrow by Division & Sub-Division */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
              <span>Narrow by:</span>
              <select
                value={filterDivision}
                onChange={(e) => {
                  setFilterDivision(e.target.value);
                  setFilterSubDivision('');
                  if (filterSubstation !== 'ALL') setFilterSubstation('ALL');
                }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded px-1.5 py-0.5 text-[10px] text-slate-800 dark:text-slate-200"
              >
                <option value="">All Divisions</option>
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={filterSubDivision}
                onChange={(e) => {
                  setFilterSubDivision(e.target.value);
                  if (filterSubstation !== 'ALL') setFilterSubstation('ALL');
                }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded px-1.5 py-0.5 text-[10px] text-slate-800 dark:text-slate-200"
              >
                <option value="">All Sub-Divisions</option>
                {subDivisions.map((sd) => (
                  <option key={sd} value={sd}>
                    {sd}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date Filter (All Dates | Single Date | Date Range) */}
          <div className="space-y-1.5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <span>Date Filter *</span>
                {!isDateSelected ? (
                  <span className="text-[10px] text-rose-500 font-normal">Date Selection Required</span>
                ) : (
                  <span className="text-[10px] text-emerald-500 font-semibold">✓ {activePeriodLabel}</span>
                )}
              </label>

              <div className="flex items-center gap-1 bg-slate-200 dark:bg-white/10 p-0.5 rounded-lg text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setDateMode('all')}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    dateMode === 'all' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  🌐 All Dates
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('single');
                    if (!filterSingleDate) setFilterSingleDate(getTodayDateString());
                  }}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    dateMode === 'single' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  📅 Single Date
                </button>
                <button
                  type="button"
                  onClick={() => setDateMode('range')}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    dateMode === 'range' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  📆 Date Range (From - To)
                </button>
              </div>
            </div>

            {dateMode === 'all' ? (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <span>Showing records across all recorded historical dates. Switch to Single Date or Date Range to narrow down.</span>
              </div>
            ) : dateMode === 'single' ? (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={filterSingleDate}
                  onChange={(e) => setFilterSingleDate(e.target.value)}
                  className={`flex-1 bg-white dark:bg-slate-900 border rounded-xl p-2.5 text-xs text-slate-900 dark:text-white transition-all ${
                    !filterSingleDate
                      ? 'border-rose-400 dark:border-rose-500/50 ring-1 ring-rose-400/20'
                      : 'border-slate-300 dark:border-white/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setFilterSingleDate(getTodayDateString())}
                  className="px-3 py-2.5 text-xs font-medium rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  Today
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-500 block mb-0.5">From Date:</span>
                  <input
                    type="date"
                    value={filterFromDate}
                    onChange={(e) => setFilterFromDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block mb-0.5">To Date:</span>
                  <input
                    type="date"
                    value={filterToDate}
                    onChange={(e) => setFilterToDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Optional Advanced Filters */}
        {showOptionalFilters && (
          <div className="pt-3 border-t border-slate-200 dark:border-white/5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Submitting Role
              </label>
              <select
                value={filterStaffRole}
                onChange={(e) => setFilterStaffRole(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Submitting Roles</option>
                <option value="JMT">JMT (Test Staff)</option>
                <option value="SSO_TG2">SSO / TG-2 (Dist. Staff)</option>
                <option value="JE">JE (Junior Engineer)</option>
                <option value="AE_TEST">AE (Test)</option>
                <option value="SDO">SDO (Distribution)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Officer Name Search
              </label>
              <input
                type="text"
                placeholder="Search staff name..."
                value={filterStaffSearch}
                onChange={(e) => setFilterStaffSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Supervisory Status
              </label>
              <select
                value={filterReviewStatus}
                onChange={(e) => setFilterReviewStatus(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending Review (Unremarked)</option>
                <option value="JE">Reviewed by JE</option>
                <option value="AE_SDO">Reviewed by AE / SDO</option>
                <option value="EE_SE">Reviewed by EE / SE</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Entry Authority Scope
              </label>
              <select
                value={filterAuthorityScope}
                onChange={(e) => setFilterAuthorityScope(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/10 rounded-xl p-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Authorities</option>
                <option value="TEST">Test Authority Entries Only</option>
                <option value="DISTRIBUTION">Distribution Authority Only</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* 3. RESULTS TOOLBAR & TABLE */}
      {!isMandatorySatisfied ? (
        <div className="py-14 text-center border-2 border-dashed border-slate-300 dark:border-white/10 rounded-3xl p-8 space-y-3 bg-slate-50/50 dark:bg-white/[0.01]">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-2xl text-amber-500">
            🔍
          </div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
            Select Sub-Station &amp; Date Filter
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Choose a specific <strong>Sub-Station</strong> (or <strong>All Sub-Stations</strong>) and a <strong>Date / Date Range / All Dates</strong> filter above to inspect and export entries.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleShowAllRecords}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow transition-all inline-flex items-center gap-1.5"
            >
              <span>🌐 View All Sub-Stations &amp; All Dates</span>
            </button>
            <button
              type="button"
              onClick={handleQuickPresetToday}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow transition-all inline-flex items-center gap-1.5"
            >
              <span>⚡ Set Today</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Collection, Selected & Combined Master Export Toolbar */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-100 dark:bg-white/5 px-4 py-3 rounded-xl border border-slate-200 dark:border-white/5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation}
                  {filterDivision ? ` (${filterDivision}${filterSubDivision ? ` / ${filterSubDivision}` : ''})` : ''}:
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold">
                  {filteredRecords.length} of {currentRawRecords.length} Entries
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {pendingCount} Pending Review
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {reviewedCount} Remarked
                </span>
              </div>

              {/* Combined 5-Module Master Export Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleMasterExportPdf}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 shadow-xs transition"
                  title="Download All 5 Modules Combined into one Master PDF Report"
                >
                  <span>📘 Master Report (PDF)</span>
                </button>

                {(canExportExcel(user?.role, user?.authority)) && (
                  <button
                    type="button"
                    onClick={handleMasterExportExcel}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-purple-700 hover:bg-purple-600 text-white flex items-center gap-1.5 shadow-xs transition"
                    title="Export All 5 Modules Combined into a multi-sheet Master Excel workbook"
                  >
                    <span>📦 Master Report (.xlsx)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Selected Rows Batch Export Bar */}
            {selectedRecordsList.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs">
                <span className="font-semibold text-blue-800 dark:text-blue-300">
                  ☑ {selectedRecordsList.length} specific record{selectedRecordsList.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadCollectionPdf(selectedRecordsList, `${selectedRecordsList.length} Selected`)}
                    className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-xs"
                  >
                    📥 Download Selected ({selectedRecordsList.length}) PDF
                  </button>
                  {canExcelHere && (
                    <button
                      type="button"
                      onClick={() => handleDownloadCollectionExcel(selectedRecordsList)}
                      className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold shadow-xs"
                    >
                      📊 Export Selected ({selectedRecordsList.length}) .xlsx
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedRowKeys(new Set())}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-300"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          {isLoading && currentRawRecords.length === 0 ? (
            <div className="py-16 text-center text-slate-500 space-y-2">
              <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="text-xs">Syncing records from all 5 Google Sheets tabs...</p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl space-y-1">
              <p className="text-sm font-semibold">No entries found matching your query criteria.</p>
              <p className="text-xs text-slate-400">
                Sub-Station: <strong>{filterSubstation === 'ALL' ? 'All Sub-Stations' : filterSubstation}</strong> •{' '}
                <strong>{activePeriodLabel}</strong>
              </p>
            </div>
          ) : (
            <div className="w-full overflow-hidden border border-slate-200 dark:border-white/10 rounded-2xl">
              <table className="w-full table-fixed border-collapse text-left text-xs">
                <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold text-[11px]">
                  <tr>
                    <th className="w-[22%] pl-4 pr-3 py-3">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areAllSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all visible records"
                          className="rounded border-slate-400"
                        />
                        <span>Date, Sub-Station &amp; Status</span>
                      </label>
                    </th>
                    <th className="w-[15%] px-3 py-3">Logged By</th>
                    <th className="w-[30%] px-3 py-3">
                      {activeSheet === 'telemetry' ? 'Voltage, Current & Meter' : 'Technical Details & Action'}
                    </th>
                    <th className="w-[21%] px-3 py-3">Review &amp; Remarks History</th>
                    <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                  {filteredRecords.map((rec: any, idx: number) => {
                    const isAllowedToRemark = isRecordRemarkableByUser(rec);
                    const hasRemarks = Boolean((rec.supervisoryRemarks || '').trim());
                    const selKey = getRecordSelectionKey(activeSheet, rec, idx);
                    const isChecked = selectedRowKeys.has(selKey);

                    const renderRowActions = () => (
                      <div className="flex flex-col items-end gap-1.5">
                        {isStaffViewOnly ? (
                          <button
                            type="button"
                            onClick={() => openInspectModal(rec)}
                            className="w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 transition-colors text-center"
                          >
                            👁️ Inspect
                          </button>
                        ) : isAllowedToRemark ? (
                          <button
                            type="button"
                            onClick={() => openInspectModal(rec)}
                            className="w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-all text-center"
                          >
                            ✍️ Remark
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openInspectModal(rec)}
                            className="w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition-all text-center"
                            title="Distribution officers cannot remark on Test Authority records"
                          >
                            🔒 Inspect
                          </button>
                        )}
                        <div className="w-full flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleSingleRecordPdf(rec)}
                            className="flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 transition-colors text-center"
                            title="Download standalone PDF for this specific entry"
                          >
                            📄 PDF
                          </button>
                          {canExcelHere && (
                            <button
                              type="button"
                              onClick={() => handleSingleRecordExcel(rec)}
                              className="flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition-colors text-center"
                              title={
                                activeSheet === 'testing' && rec.proformaData
                                  ? 'Export full official 92-row POWER TF TESTING Proforma (.xlsx)'
                                  : 'Download standalone Excel (.xlsx) for this specific entry'
                              }
                            >
                              📊 Excel
                            </button>
                          )}
                        </div>
                      </div>
                    );

                    const primaryAssetLabel =
                      activeSheet === 'telemetry'
                        ? rec.outgoingFeeder && rec.outgoingFeeder !== '(Main Incomer)'
                          ? rec.outgoingFeeder
                          : rec.incomingFeeder || 'Main Incomer'
                        : rec.transformerName ||
                          rec.feederName ||
                          (rec.outgoingFeeder && rec.outgoingFeeder !== '(Main Incomer)'
                            ? rec.outgoingFeeder
                            : rec.incomingFeeder) ||
                          'Substation Record';

                    const officerDisplay =
                      activeSheet === 'telemetry'
                        ? rec.clerkName || rec.officerName || 'Staff'
                        : rec.officerName || 'Officer';

                    const statusLabel =
                      rec.ticketStatus ||
                      (activeSheet === 'testing'
                        ? rec.testingType || 'Diagnostic'
                        : activeSheet === 'telemetry'
                        ? hasRemarks
                          ? 'REVIEWED'
                          : 'LOGGED'
                        : 'RECORDED');

                    const statusBadgeClass = rec.ticketStatus?.toUpperCase().includes('CLOSED')
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : rec.ticketStatus?.toUpperCase().includes('HOLD')
                      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                      : rec.ticketStatus?.toUpperCase().includes('AWAITING')
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                      : hasRemarks
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20';

                    const technicalTooltip = [
                      activeSheet === 'telemetry'
                        ? `V: ${rec.vr || '—'} / ${rec.vy || '—'} / ${rec.vb || '—'} | I: ${rec.ir || '—'} / ${rec.iy || '—'} / ${rec.ib || '—'}`
                        : '',
                      rec.ctr ? `CTR: ${rec.ctr}` : '',
                      activeSheet === 'relay'
                        ? `O/C: I> ${rec.i_pickup || '—'} | t> ${rec.t_delay || '—'} | I>> ${rec.i_highset || '—'} | t>> ${rec.t_highset || '—'}`
                        : '',
                      activeSheet === 'relay'
                        ? `E/F: Io> ${rec.io_pickup || '—'} | to> ${rec.to_delay || '—'} | Io>> ${rec.io_highset || '—'} | to>> ${rec.to_highset || '—'}`
                        : '',
                      rec.relayRemark ? `Action: ${rec.relayRemark}` : '',
                      rec.defect ? `Defect: ${rec.defect}` : '',
                      rec.materialRequired ? `Material: ${rec.materialRequired}` : '',
                      rec.actionTaken ? `Action: ${rec.actionTaken}` : '',
                      rec.testingType ? `Type: ${rec.testingType}` : '',
                    ]
                      .filter(Boolean)
                      .join(' • ');

                    return (
                      <tr key={selKey} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                        {/* Col 1: Date, Sub-Station & Status (22%) */}
                        <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRowKey(selKey)}
                              aria-label={`Select row ${idx + 1}`}
                              className="mt-0.5 shrink-0 rounded border-slate-400"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug break-words">
                                {rec.substation || '—'}
                                {rec.division ? (
                                  <span className="font-normal text-[11px] text-slate-500 dark:text-slate-400">
                                    {' '}({rec.division})
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 break-words leading-snug">
                                {primaryAssetLabel}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono leading-tight break-all">
                                #{idx + 1} • {rec.date || '—'} {rec.time || ''}
                                {rec.id && activeSheet !== 'telemetry' ? ` • ${rec.id}` : ''}
                                {(() => {
                                  const tktDisplay = resolveRecordTicketId(rec, idx + 1);
                                  return tktDisplay !== '—' ? ` • ${tktDisplay}` : '';
                                })()}
                              </div>
                              <div>
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${statusBadgeClass}`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Col 2: Logged By (15%) */}
                        <td className="px-3 py-3 align-top break-words whitespace-normal">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs text-slate-900 dark:text-white leading-snug break-words">
                              {officerDisplay}
                            </div>
                            <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 break-words">
                              {rec.role || '—'}
                            </div>
                            <div>
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  rec.authority === 'TEST'
                                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                    : rec.authority === 'DISTRIBUTION'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30'
                                }`}
                              >
                                {rec.authority || 'STAFF'}
                              </span>
                            </div>
                            {rec.actionTakenBy && (
                              <div className="text-[10px] text-blue-600 dark:text-blue-400 font-medium break-words">
                                Action: {rec.actionTakenBy}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Col 3: Technical Details / Defect & Action (30%) */}
                        <td
                          className="px-3 py-3 align-top break-words whitespace-normal text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                          title={technicalTooltip}
                        >
                          <div className={activeSheet === 'relay' ? 'space-y-1.5' : 'space-y-1 line-clamp-4'}>
                            {activeSheet === 'telemetry' && (
                              <>
                                <div className="font-mono text-[11px] flex flex-wrap gap-x-2 gap-y-0.5">
                                  <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">V:</span>
                                  <span className="text-rose-500 font-semibold">R:{rec.vr || '—'}</span>
                                  <span className="text-amber-500 font-semibold">Y:{rec.vy || '—'}</span>
                                  <span className="text-blue-500 font-semibold">B:{rec.vb || '—'}</span>
                                </div>
                                <div className="font-mono text-[11px] flex flex-wrap gap-x-2 gap-y-0.5">
                                  <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">I (A):</span>
                                  <span className="text-rose-400">R:{rec.ir || '—'}</span>
                                  <span className="text-amber-400">Y:{rec.iy || '—'}</span>
                                  <span className="text-blue-400">B:{rec.ib || '—'}</span>
                                </div>
                                {rec.meterNumber && rec.meterNumber !== '—' && (
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    Meter: {rec.meterNumber}{' '}
                                    {rec.meterMake && rec.meterMake !== '—' ? `(${rec.meterMake})` : ''}
                                  </div>
                                )}
                              </>
                            )}
                            {activeSheet === 'relay' && (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-sans text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    CTR:
                                  </span>
                                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                                    {rec.ctr || '—'}
                                  </span>
                                </div>
                                <div className="font-mono text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-700 dark:text-slate-200 leading-snug">
                                  <span className="font-sans font-semibold text-[10px] text-slate-500 dark:text-slate-400">
                                    O/C:
                                  </span>
                                  <span>
                                    I&gt;: <strong className="text-slate-900 dark:text-white">{rec.i_pickup || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    t&gt;: <strong className="text-slate-900 dark:text-white">{rec.t_delay || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    I&gt;&gt;: <strong className="text-slate-900 dark:text-white">{rec.i_highset || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    t&gt;&gt;: <strong className="text-slate-900 dark:text-white">{rec.t_highset || '—'}</strong>
                                  </span>
                                </div>
                                <div className="font-mono text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-700 dark:text-slate-200 leading-snug">
                                  <span className="font-sans font-semibold text-[10px] text-slate-500 dark:text-slate-400">
                                    E/F:
                                  </span>
                                  <span>
                                    Io&gt;: <strong className="text-slate-900 dark:text-white">{rec.io_pickup || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    to&gt;: <strong className="text-slate-900 dark:text-white">{rec.to_delay || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    Io&gt;&gt;: <strong className="text-slate-900 dark:text-white">{rec.io_highset || '—'}</strong>
                                  </span>
                                  <span className="text-slate-400">|</span>
                                  <span>
                                    to&gt;&gt;: <strong className="text-slate-900 dark:text-white">{rec.to_highset || '—'}</strong>
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 break-words">
                                  <strong className="text-slate-700 dark:text-slate-300">Action:</strong>{' '}
                                  {rec.relayRemark || rec.officerSir || rec.tg2Sir || '—'}
                                </div>
                              </div>
                            )}
                            {activeSheet === 'breaker' && (
                              <>
                                <div>
                                  <span className="inline-block px-1.5 py-0.5 mr-1.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                    {rec.voltageLevel || '11KV'}
                                  </span>
                                  {rec.defect && (
                                    <span>
                                      <strong>Defect:</strong> {rec.defect}
                                    </span>
                                  )}
                                </div>
                                {rec.materialRequired && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                    <strong>Material:</strong> {rec.materialRequired}
                                  </div>
                                )}
                                {rec.actionTaken && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                    <strong>Action:</strong> {rec.actionTaken}
                                  </div>
                                )}
                              </>
                            )}
                            {activeSheet === 'transformer' && (
                              <>
                                {rec.defect && (
                                  <div>
                                    <strong>Defect:</strong> {rec.defect}
                                  </div>
                                )}
                                {rec.materialRequired && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                    <strong>Material:</strong> {rec.materialRequired}
                                  </div>
                                )}
                                {rec.actionTaken && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                    <strong>Action:</strong> {rec.actionTaken}
                                  </div>
                                )}
                              </>
                            )}
                            {activeSheet === 'testing' && (
                              <>
                                <div>
                                  <strong>Type:</strong> {rec.testingType || 'Routine Diagnostic'}
                                </div>
                                {rec.protectionStatus && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                    <strong>Protection:</strong> {rec.protectionStatus}
                                  </div>
                                )}
                                {rec.proformaData && (
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                    Official 92-Row Proforma Attached
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </td>

                        {/* Col 4: Review & Remarks History (21%) */}
                        <td
                          className="px-3 py-3 align-top break-words whitespace-normal text-xs leading-relaxed"
                          title={rec.supervisoryRemarks || 'Pending Review'}
                        >
                          {hasRemarks ? (
                            <div className="space-y-1">
                              <div className="text-slate-700 dark:text-slate-300 font-mono text-[11px] break-words whitespace-normal line-clamp-4">
                                {rec.supervisoryRemarks}
                              </div>
                              {rec.closedBy && (
                                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                                  Closed by: {rec.closedBy}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 italic text-[11px] font-medium">
                              Pending Review
                            </span>
                          )}
                        </td>

                        {/* Col 5: Actions (12%) */}
                        <td className="pl-3 pr-4 py-3 text-right align-top">{renderRowActions()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* 4. RECORD DETAIL, TICKET UPDATE & SUPERVISORY REMARK MODAL */}
      {selectedRecord && (() => {
        const isAllowedToRemark = isRecordRemarkableByUser(selectedRecord);
        const canJeWork =
          (activeSheet === 'breaker' || activeSheet === 'transformer') &&
          canJeTestWorkOnTicket(user?.role, user?.authority);
        const canResolveTicket =
          (activeSheet === 'breaker' || activeSheet === 'transformer') &&
          canResolveDefectTicket(user?.role, user?.authority);
        const canCloseTicket =
          (activeSheet === 'breaker' || activeSheet === 'transformer') &&
          canFinalCloseTicket(user?.role, user?.authority);
        const isTicketClosed = Boolean(selectedRecord.ticketStatus?.toUpperCase().includes('CLOSED'));

        const titleLabel =
          selectedRecord.outgoingFeeder && selectedRecord.outgoingFeeder !== '(Main Incomer)'
            ? selectedRecord.outgoingFeeder
            : selectedRecord.transformerName ||
              selectedRecord.feederName ||
              selectedRecord.incomingFeeder ||
              `Entry #${selectedRecord.id}`;

        const rawRemarks = (selectedRecord.supervisoryRemarks || '').split('\n').filter(Boolean);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10">
                      Row #{selectedRecord.rowIndex}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{titleLabel}</h3>
                    {selectedRecord.ticketStatus && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                        {selectedRecord.ticketStatus}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Logged by <strong>{selectedRecord.clerkName || selectedRecord.officerName}</strong> ({selectedRecord.role}) on {selectedRecord.date} at {selectedRecord.time}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSingleRecordPdf(selectedRecord)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                  >
                    📄 PDF
                  </button>
                  {canExcelHere && (
                    <button
                      type="button"
                      onClick={() => handleSingleRecordExcel(selectedRecord)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    >
                      📊 Excel
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedRecord(null)}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center text-sm font-bold"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Record Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5">
                  <span className="text-[10px] text-slate-500 block">Sub-Station:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{selectedRecord.substation}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5">
                  <span className="text-[10px] text-slate-500 block">Authority:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedRecord.authority}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5">
                  <span className="text-[10px] text-slate-500 block">Division / Sub-Div:</span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate block">
                    {selectedRecord.division || '—'} / {selectedRecord.subDivision || '—'}
                  </span>
                </div>
              </div>

              {activeSheet === 'telemetry' && (
                <div className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-amber-900 dark:text-amber-300">⚡ Instantaneous Telemetry Parameters (V &amp; I):</p>
                    {selectedRecord.sheetTitle && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-200/50 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200">
                        Date Tab: {selectedRecord.sheetTitle}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-amber-200/50 dark:border-amber-900/20 space-y-1">
                      <span className="text-[10px] text-slate-500 block font-sans font-bold">Voltage (kV / V):</span>
                      <div className="text-rose-600 font-semibold">VR: {selectedRecord.vr || '—'}</div>
                      <div className="text-amber-600 font-semibold">VY: {selectedRecord.vy || '—'}</div>
                      <div className="text-blue-600 font-semibold">VB: {selectedRecord.vb || '—'}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-amber-200/50 dark:border-amber-900/20 space-y-1">
                      <span className="text-[10px] text-slate-500 block font-sans font-bold">Current (Amperes):</span>
                      <div className="text-rose-500 font-semibold">IR: {selectedRecord.ir || '—'} A</div>
                      <div className="text-amber-500 font-semibold">IY: {selectedRecord.iy || '—'} A</div>
                      <div className="text-blue-500 font-semibold">IB: {selectedRecord.ib || '—'} A</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-amber-200/50 dark:border-amber-900/20 space-y-1">
                      <span className="text-[10px] text-slate-500 block font-sans font-bold">Meter &amp; Field Status:</span>
                      <div>Meter No: <strong className="text-slate-900 dark:text-white">{selectedRecord.meterNumber || '—'}</strong></div>
                      <div>Meter Make: {selectedRecord.meterMake || '—'}</div>
                      <div>Field SIR: <strong className="text-emerald-600">{selectedRecord.sir || selectedRecord.tg2Sir || 'Normal'}</strong></div>
                    </div>
                  </div>
                </div>
              )}

              {activeSheet === 'relay' && (
                <div className="p-3.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/30 text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-blue-900 dark:text-blue-300">Protection Relay Parameters (Cols Q–Y):</p>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                      CTR: {selectedRecord.ctr || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">I&gt; (O/C Low):</span>
                      <strong>{selectedRecord.i_pickup || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">t&gt; (O/C Time):</span>
                      <strong>{selectedRecord.t_delay || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">I&gt;&gt; (O/C High):</span>
                      <strong>{selectedRecord.i_highset || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">t&gt;&gt; (High Time):</span>
                      <strong>{selectedRecord.t_highset || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">Io&gt; (E/F Low):</span>
                      <strong>{selectedRecord.io_pickup || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">to&gt; (E/F Time):</span>
                      <strong>{selectedRecord.to_delay || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">Io&gt;&gt; (E/F High):</span>
                      <strong>{selectedRecord.io_highset || '—'}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white/70 dark:bg-black/20 border border-blue-200/60 dark:border-blue-900/30">
                      <span className="text-[10px] text-slate-500 block">to&gt;&gt; (High Time):</span>
                      <strong>{selectedRecord.to_highset || '—'}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-blue-200 dark:border-blue-900/30">
                    <strong>Action / Officer Remark:</strong> {selectedRecord.relayRemark || selectedRecord.officerSir || '—'}
                  </p>
                </div>
              )}

              {(activeSheet === 'breaker' || activeSheet === 'transformer') && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/5 text-xs space-y-1.5">
                  {activeSheet === 'breaker' ? (
                    <div><strong>Voltage Level:</strong> {selectedRecord.voltageLevel || '11KV'}</div>
                  ) : (
                    <div><strong>Power Transformer:</strong> {selectedRecord.transformerName || '—'}</div>
                  )}
                  <div><strong>Defect / Shortcoming:</strong> {selectedRecord.defect || '—'}</div>
                  <div><strong>Material Required:</strong> {selectedRecord.materialRequired || '—'}</div>
                  <div><strong>Action Taken:</strong> {selectedRecord.actionTaken || '—'}</div>
                  {selectedRecord.jeRemark && <div><strong>JE (Test) Remark:</strong> {selectedRecord.jeRemark}</div>}
                  {selectedRecord.closedBy && <div><strong>Closed By:</strong> {selectedRecord.closedBy}</div>}
                </div>
              )}

              {activeSheet === 'testing' && (
                <div className="p-3.5 rounded-2xl bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200 dark:border-cyan-900/30 text-xs space-y-1.5">
                  <div><strong>Transformer:</strong> {selectedRecord.transformerName || '—'}</div>
                  <div><strong>Test Type:</strong> {selectedRecord.testingType || 'Routine Diagnostic Testing'}</div>
                  <div><strong>Megger (MΩ):</strong> HV-LV: {selectedRecord.hvLvMegger || '—'} | HV-E: {selectedRecord.hvEMegger || '—'} | LV-E: {selectedRecord.lvEMegger || '—'}</div>
                  <div><strong>Oil BDV / PPM:</strong> {selectedRecord.oilBdv || '—'} kV / {selectedRecord.moisturePpm || '—'} PPM</div>
                  {selectedRecord.remarks && <div><strong>Testing Note:</strong> {selectedRecord.remarks}</div>}
                </div>
              )}

              {/* Supervisory Remarks Trail */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Supervisory Remarks History ({rawRemarks.length})
                </h4>
                {rawRemarks.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5 text-center text-xs text-slate-400 italic">
                    No supervisory remarks appended yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {rawRemarks.map((rem: string, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono">
                        {rem}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {modalFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium ${
                    modalFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      : 'bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400'
                  }`}
                >
                  {modalFeedback.message}
                </div>
              )}

              {/* In-Place Ticket Workflow Update (for Breaker/Transformer tickets) */}
              {selectedRecord.ticketId && selectedRecord.ticketId !== '—' && !isTicketClosed && canResolveTicket && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      🔧 Quick Ticket Status &amp; Action Update
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">Current: {selectedRecord.ticketStatus || 'OPEN'}</span>
                  </div>
                  {canJeWork && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={ticketMaterialInput}
                        onChange={(e) => setTicketMaterialInput(e.target.value)}
                        placeholder="Material Required..."
                        className="bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={ticketActionTakenInput}
                        onChange={(e) => setTicketActionTakenInput(e.target.value)}
                        placeholder="Action Taken..."
                        className="bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {canJeWork && (
                      <>
                        <button
                          type="button"
                          disabled={isUpdatingTicketStatus}
                          onClick={() => handleTicketLifecycleAction('save_material')}
                          className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs"
                        >
                          📦 Save Material (Awaiting Material)
                        </button>
                        <button
                          type="button"
                          disabled={isUpdatingTicketStatus}
                          onClick={() => handleTicketLifecycleAction('complete_work')}
                          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold text-xs"
                        >
                          🔧 Save Action &amp; Hold Ticket
                        </button>
                      </>
                    )}
                    {canCloseTicket && (
                      <button
                        type="button"
                        disabled={isUpdatingTicketStatus}
                        onClick={() => handleTicketLifecycleAction('final_close')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs"
                      >
                        ✓ Final Close Ticket
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!isAllowedToRemark ? (
                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitRemark} className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Add Official Supervisory Remark
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Signed off as {user?.fullName} ({user?.shortTitle}, {user?.authority})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="text-slate-400">Quick suggestions:</span>
                    {[
                      'Values checked and verified on site. Found satisfactory.',
                      'Rectification completed and cleared for normal operation.',
                      'Discrepancy noted in parameters. Re-test advised.',
                    ].map((txt) => (
                      <button
                        key={txt}
                        type="button"
                        onClick={() => setRemarkInput(txt)}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10"
                      >
                        {txt}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={3}
                    value={remarkInput}
                    onChange={(e) => setRemarkInput(e.target.value)}
                    placeholder="Enter supervisory instructions, approval, or defect feedback..."
                    disabled={isSubmittingRemark}
                    className="w-full bg-slate-50 dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRecord(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingRemark || !remarkInput.trim()}
                      className="px-5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow flex items-center gap-1.5"
                    >
                      {isSubmittingRemark ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>Saving Remark...</span>
                        </>
                      ) : (
                        <span>✓ Submit Official Remark</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}
      </div>
    </div>
  );
}
