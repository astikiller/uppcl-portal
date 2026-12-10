"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Navbar } from '@/components/Navbar';
import { Authority, Role, ROLE_DEFINITIONS, canExportExcel, isDistributionDefectOnly, canResolveDefectTicket, canFinalCloseTicket } from '@/lib/rbac';
import { PrintableReportModal } from '@/components/PrintableReportModal';
import { MaintenancePdfExportModal } from '@/components/MaintenancePdfExportModal';
import { RegisterDateFilterBar } from '@/components/RegisterDateFilterBar';
import { RelayProtectionRegister } from '@/components/RelayProtectionRegister';
import { WorkstationHeader } from '@/components/WorkstationHeader';
import {
  DateFilterMode,
  MaintenanceReportFilterCriteria,
  filterMaintenanceRecords,
  formatReportPeriodLabel,
} from '@/lib/pdf-filter';
import { ReviewDashboard } from '@/components/ReviewDashboard';
import { generateMaintenancePdf } from '@/lib/pdf-generator';
import { exportToExcelFile } from '@/lib/excel-export';
import MyActivityModal from '@/components/MyActivityModal';
import DefectTicketResolveModal, { TicketToResolve } from '@/components/DefectTicketResolveModal';
import { resolveRecordTicketId } from '@/lib/ticketing';
import SplashScreen from '@/components/SplashScreen';
import { WorkstationDashboard } from '@/components/WorkstationDashboard';
import PowerTransformerTestingForm, { TestingProformaHeaderActions } from '@/components/PowerTransformerTestingForm';

type MasterDataRow = {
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

type RelayRecord = {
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

type BreakerRecord = {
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

type TransformerRecord = {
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

export default function HomePage() {
  const {
    user,
    isAuthenticated,
    isLoading: isAuthLoading,
    sessionExpiredMessage,
    clearExpiredMessage,
    login,
    canFillTelemetry,
    canFillRelaySetting,
    canBypassRelayFieldLock,
    canFillBreakerProblem,
    canFillTransformerTesting,
    canAccessSirRelay,
    canReviewAndRemark,
    canManageMasterData,
    canRemarkOn,
  } = useAuth();

  // Active dashboard tab (defaults to Workstations Hub)
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [showSplash, setShowSplash] = useState<boolean>(false);

  // Login form state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [selectedAuthorityFilter, setSelectedAuthorityFilter] = useState<'ALL' | Authority>('ALL');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Master data for cascading dropdowns
  const [masterData, setMasterData] = useState<MasterDataRow[]>([]);
  const [isLoadingMaster, setIsLoadingMaster] = useState(false);

  // Cascading Selection State for Telemetry Form
  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedSubDivision, setSelectedSubDivision] = useState('');
  const [selectedSubstation, setSelectedSubstation] = useState('');
  const [selectedIncomingFeeder, setSelectedIncomingFeeder] = useState('');
  const [selectedFeederId, setSelectedFeederId] = useState<number | null>(null);

  // Form submission state for Telemetry
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // ========================================================
  // PHASE 2: DECOUPLED RELAY & "SIR RELAY" FORM STATE
  // ========================================================
  const [relayDate, setRelayDate] = useState<string>('');
  const [availableDailyDates, setAvailableDailyDates] = useState<string[]>([]);

  const dailyDateOptions = useMemo(() => {
    const list = [...availableDailyDates].reverse();
    const today = (() => {
      const d = new Date();
      const year = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' });
      const month = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: '2-digit' });
      const day = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: '2-digit' });
      return `${day}-${month}-${year}`;
    })();
    if (!list.includes(today)) {
      list.unshift(today);
    }
    return list;
  }, [availableDailyDates]);
  const [relayDivision, setRelayDivision] = useState('');
  const [relaySubDivision, setRelaySubDivision] = useState('');
  const [relaySubstation, setRelaySubstation] = useState('');
  const [relayIncomingFeeder, setRelayIncomingFeeder] = useState('');
  const [relayFeederId, setRelayFeederId] = useState<number | null>(null);

  // Relay Parameters
  const [relayCtr, setRelayCtr] = useState('');
  const [relayIPickup, setRelayIPickup] = useState('');
  const [relayTDelay, setRelayTDelay] = useState('');
  const [relayIHighset, setRelayIHighset] = useState('');
  const [relayTHighset, setRelayTHighset] = useState('');
  const [relayIoPickup, setRelayIoPickup] = useState('');
  const [relayToDelay, setRelayToDelay] = useState('');
  const [relayIoHighset, setRelayIoHighset] = useState('');
  const [relayToHighset, setRelayToHighset] = useState('');
  const [relayRemark, setRelayRemark] = useState('');
  const [relayOfficerSir, setRelayOfficerSir] = useState('');

  // Optional V/I fields for standard relay form
  const [includeViInRelay, setIncludeViInRelay] = useState(false);
  const [relayVr, setRelayVr] = useState('');
  const [relayVy, setRelayVy] = useState('');
  const [relayVb, setRelayVb] = useState('');
  const [relayIr, setRelayIr] = useState('');
  const [relayIy, setRelayIy] = useState('');
  const [relayIb, setRelayIb] = useState('');

  const [isRelaySubmitting, setIsRelaySubmitting] = useState(false);
  const [relaySuccessMsg, setRelaySuccessMsg] = useState('');
  const [relayErrorMsg, setRelayErrorMsg] = useState('');

  // Field Readings (logged by JMT, JE, SSO on daily sheets) for Relay Inspection & SIR
  const [relayFieldReadings, setRelayFieldReadings] = useState<any[]>([]);
  const [isLoadingFieldReadings, setIsLoadingFieldReadings] = useState(false);
  const [selectedFieldReading, setSelectedFieldReading] = useState<any | null>(null);

  // Live Relay Protection Sheet Records (entries done by JMT, JE, AE) for Viewing, Filtering & Exporting
  const [relayProtectionRecords, setRelayProtectionRecords] = useState<RelayRecord[]>([]);
  const [isLoadingRelayProtectionRecords, setIsLoadingRelayProtectionRecords] = useState(false);
  const [relayRegDivision, setRelayRegDivision] = useState<string>('ALL');
  const [relayRegSubDivision, setRelayRegSubDivision] = useState<string>('ALL');
  const [relayRegSubstation, setRelayRegSubstation] = useState<string>('ALL');
  const [relayRegLoggedBy, setRelayRegLoggedBy] = useState<string>('ALL');
  const [relayDateMode, setRelayDateMode] = useState<DateFilterMode>('ALL');
  const [relaySingleDate, setRelaySingleDate] = useState<string>('');
  const [relayFromDate, setRelayFromDate] = useState<string>('');
  const [relayToDate, setRelayToDate] = useState<string>('');

  // Modal State for Viewing an Entry done by JMT/JE/AE & Doing SIR / Review
  const [sirModalRecord, setSirModalRecord] = useState<RelayRecord | null>(null);
  const [sirModalOfficerSir, setSirModalOfficerSir] = useState('');
  const [sirModalRemark, setSirModalRemark] = useState('');
  const [isSubmittingSirModal, setIsSubmittingSirModal] = useState(false);
  const [sirModalFeedback, setSirModalFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // ========================================================
  // PHASE 3: BREAKER MAINTENANCE STATE & CASCADING
  // ========================================================
  const [bmDivision, setBmDivision] = useState('');
  const [bmSubDivision, setBmSubDivision] = useState('');
  const [bmSubstation, setBmSubstation] = useState('');
  const [bmVoltageLevel, setBmVoltageLevel] = useState<'33KV' | '11KV'>('11KV');
  const [bmIncomingFeeder, setBmIncomingFeeder] = useState('');
  const [bmOutgoingFeeder, setBmOutgoingFeeder] = useState('');
  const [bmFeederName, setBmFeederName] = useState('');
  const [bmDefect, setBmDefect] = useState('');
  const [bmMaterialRequired, setBmMaterialRequired] = useState('');
  const [bmActionTaken, setBmActionTaken] = useState('');
  const [isBmSubmitting, setIsBmSubmitting] = useState(false);
  const [bmSuccessMsg, setBmSuccessMsg] = useState('');
  const [bmErrorMsg, setBmErrorMsg] = useState('');
  const [bmRecords, setBmRecords] = useState<BreakerRecord[]>([]);
  const [isLoadingBmRecords, setIsLoadingBmRecords] = useState(false);
  const [bmDateMode, setBmDateMode] = useState<DateFilterMode>('ALL');
  const [bmSingleDate, setBmSingleDate] = useState<string>('');
  const [bmFromDate, setBmFromDate] = useState<string>('');
  const [bmToDate, setBmToDate] = useState<string>('');

  // ========================================================
  // PHASE 3: POWER TRANSFORMER MAINTENANCE & MASTER DATA
  // ========================================================
  const [tmDivision, setTmDivision] = useState('');
  const [tmSubDivision, setTmSubDivision] = useState('');
  const [tmSubstation, setTmSubstation] = useState('');
  const [tmTransformerName, setTmTransformerName] = useState('');
  const [tmCustomTransformer, setTmCustomTransformer] = useState('');
  const [tmTransformersList, setTmTransformersList] = useState<{ id: string; name: string; capacity?: string }[]>([]);
  const [isLoadingTransformers, setIsLoadingTransformers] = useState(false);
  const [tmFeederName, setTmFeederName] = useState('');
  const [tmDefect, setTmDefect] = useState('');
  const [tmMaterialRequired, setTmMaterialRequired] = useState('');
  const [tmActionTaken, setTmActionTaken] = useState('');
  const [isTmSubmitting, setIsTmSubmitting] = useState(false);
  const [tmSuccessMsg, setTmSuccessMsg] = useState('');
  const [tmErrorMsg, setTmErrorMsg] = useState('');
  const [tmRecords, setTmRecords] = useState<TransformerRecord[]>([]);
  const [isLoadingTmRecords, setIsLoadingTmRecords] = useState(false);
  const [tmDateMode, setTmDateMode] = useState<DateFilterMode>('ALL');
  const [tmSingleDate, setTmSingleDate] = useState<string>('');
  const [tmFromDate, setTmFromDate] = useState<string>('');
  const [tmToDate, setTmToDate] = useState<string>('');
  const [transformerSubTab, setTransformerSubTab] = useState<'maintenance' | 'testing_preview'>('maintenance');
  const testingProformaActionsRef = useRef<TestingProformaHeaderActions | null>(null);

  // ========================================================
  // TARGETED PDF EXPORT & PRINTABLE REPORT MODAL STATE
  // ========================================================
  const [isPdfExportModalOpen, setIsPdfExportModalOpen] = useState(false);
  const [pdfExportScope, setPdfExportScope] = useState<'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'CURRENT_VIEW'>('BREAKER');
  const [pdfExportInitialCriteria, setPdfExportInitialCriteria] = useState<Partial<MaintenanceReportFilterCriteria> | undefined>(undefined);
  const [printCriteria, setPrintCriteria] = useState<MaintenanceReportFilterCriteria | undefined>(undefined);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printModalTitle, setPrintModalTitle] = useState('');
  const [printModalType, setPrintModalType] = useState<'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY' | 'ACTIVITY'>('BREAKER');
  const [printModalRecords, setPrintModalRecords] = useState<any[]>([]);

  // ========================================================
  // USER ACTIVITY & DEFECT TICKET RESOLUTION STATE
  // ========================================================
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [resolveModalTicket, setResolveModalTicket] = useState<TicketToResolve | null>(null);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);

  // Telemetry (V & I) Universal Download Center State & Client Cache
  const [telemetryDownloadSubstation, setTelemetryDownloadSubstation] = useState<string>('ALL');
  const [telemetryDownloadDate, setTelemetryDownloadDate] = useState<string>('ALL');
  const [isDownloadingTelemetry, setIsDownloadingTelemetry] = useState<boolean>(false);
  const [cachedAllTelemetryReadings, setCachedAllTelemetryReadings] = useState<any[] | null>(null);
  const [cachedTelemetryByKey, setCachedTelemetryByKey] = useState<Record<string, any[]>>({});
  const [telemetryDownloadAlert, setTelemetryDownloadAlert] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
  } | null>(null);

  // ========================================================
  // PHASE 2 & 4: REVIEW & REMARKS WORKFLOW STATE
  // ========================================================
  const [reviewActiveSheet, setReviewActiveSheet] = useState<'relay' | 'breaker' | 'transformer'>('relay');
  const [reviewRecords, setReviewRecords] = useState<RelayRecord[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [selectedReviewRecord, setSelectedReviewRecord] = useState<RelayRecord | null>(null);
  const [selectedBreakerReviewRecord, setSelectedBreakerReviewRecord] = useState<BreakerRecord | null>(null);
  const [selectedTransformerReviewRecord, setSelectedTransformerReviewRecord] = useState<TransformerRecord | null>(null);
  const [supervisoryRemarkText, setSupervisoryRemarkText] = useState('');
  const [isSubmittingRemark, setIsSubmittingRemark] = useState(false);
  const [remarkSuccessMsg, setRemarkSuccessMsg] = useState('');
  const [remarkErrorMsg, setRemarkErrorMsg] = useState('');

  // Helper to check if maintenance ticket is active/open (not closed or direct entry)
  const isTicketActive = (status?: string) => {
    const s = (status || '').toUpperCase().trim();
    return s !== 'CLOSED' && s !== 'RESOLVED / CLOSED' && s !== 'DIRECT ENTRY' && s !== '';
  };

  // Open ticket counts for workstation dashboard cards
  const openBreakerTicketsCount = useMemo(
    () => bmRecords.filter((r) => isTicketActive(r.ticketStatus)).length,
    [bmRecords]
  );
  const openTransformerTicketsCount = useMemo(
    () => tmRecords.filter((r) => isTicketActive(r.ticketStatus)).length,
    [tmRecords]
  );

  // Load Master Data when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      setIsLoadingMaster(true);
      fetch('/api/master')
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setMasterData(data.data);
          }
        })
        .catch((err) => console.error('Failed to load master data:', err))
        .finally(() => setIsLoadingMaster(false));
    }
  }, [isAuthenticated]);

  // Fetch Review Records when Review tab is activated
  const loadReviewRecords = useCallback(() => {
    if (!isAuthenticated) return;
    setIsLoadingReviews(true);
    fetch('/api/admin/relay')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setReviewRecords(data.records || []);
        }
      })
      .catch((err) => console.error('Failed to load review records:', err))
      .finally(() => setIsLoadingReviews(false));
  }, [isAuthenticated]);

  // Load Relay Protection Sheet live records (logged by JMT, JE, AE)
  const loadRelayProtectionRecords = useCallback((sub?: string) => {
    if (!isAuthenticated) return;
    setIsLoadingRelayProtectionRecords(true);
    const url = sub ? `/api/admin/relay?substation=${encodeURIComponent(sub)}` : '/api/admin/relay';
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setRelayProtectionRecords(data.records || []);
        }
      })
      .catch((err) => console.error('Failed to load relay protection records:', err))
      .finally(() => setIsLoadingRelayProtectionRecords(false));
  }, [isAuthenticated]);

  // Load Field Readings from datewise daily sheets (logged by SSO / TG2 / JMT)
  const loadRelayFieldReadings = useCallback((dateStr?: string, sub?: string, inc?: string, out?: string) => {
    if (!isAuthenticated || !sub || !inc) {
      setRelayFieldReadings([]);
      return;
    }
    setIsLoadingFieldReadings(true);
    let url = `/api/admin/tg2-readings?substation=${encodeURIComponent(sub)}&incoming=${encodeURIComponent(inc)}`;
    if (dateStr) url += `&date=${encodeURIComponent(dateStr)}`;
    if (out) url += `&outgoing=${encodeURIComponent(out)}`;
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setRelayFieldReadings(data.readings || []);
        } else {
          setRelayFieldReadings([]);
        }
      })
      .catch((err) => console.error('Failed to load field readings:', err))
      .finally(() => setIsLoadingFieldReadings(false));
  }, [isAuthenticated]);

  // Load available date sheet tabs from Google Sheets
  useEffect(() => {
    if (isAuthenticated) {
      fetch('/api/admin/tg2-readings?action=dates')
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.dates) && data.dates.length > 0) {
            setAvailableDailyDates(data.dates);
            // Default relayDate to the latest available daily sheet tab (e.g. "30-10-2026")
            const latest = data.dates[data.dates.length - 1];
            setRelayDate(latest);
          }
        })
        .catch((err) => console.error('Failed to load available daily dates:', err));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!relayDate && dailyDateOptions.length > 0) {
      setRelayDate(dailyDateOptions[0]);
    }
  }, [dailyDateOptions, relayDate]);

  // Load Breaker Maintenance records
  const loadBreakerRecords = useCallback(() => {
    if (!isAuthenticated) return;
    setIsLoadingBmRecords(true);
    fetch('/api/maintenance/breaker')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setBmRecords(data.records || []);
        }
      })
      .catch((err) => console.error('Failed to load breaker records:', err))
      .finally(() => setIsLoadingBmRecords(false));
  }, [isAuthenticated]);

  // Load Transformer Maintenance records
  const loadTransformerRecords = useCallback(() => {
    if (!isAuthenticated) return;
    setIsLoadingTmRecords(true);
    fetch('/api/maintenance/transformer')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setTmRecords(data.records || []);
        }
      })
      .catch((err) => console.error('Failed to load transformer records:', err))
      .finally(() => setIsLoadingTmRecords(false));
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeTab === 'review') {
      if (reviewActiveSheet === 'relay') loadReviewRecords();
      else if (reviewActiveSheet === 'breaker') loadBreakerRecords();
      else if (reviewActiveSheet === 'transformer') loadTransformerRecords();
    } else if (activeTab === 'dashboard') {
      loadBreakerRecords();
      loadTransformerRecords();
    } else if (activeTab === 'breaker_maint') {
      loadBreakerRecords();
    } else if (activeTab === 'transformer_maint') {
      loadTransformerRecords();
    } else if (activeTab === 'relay' || activeTab === 'sir_relay') {
      loadRelayProtectionRecords();
    }
  }, [activeTab, reviewActiveSheet, loadReviewRecords, loadBreakerRecords, loadTransformerRecords, loadRelayProtectionRecords]);

  // Handle Login
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError('');

    const res = await login({
      username: loginUsername,
      password: loginPassword,
      authority: selectedAuthorityFilter !== 'ALL' ? selectedAuthorityFilter : undefined,
    });

    if (!res.success) {
      setLoginError(res.error || 'Authentication failed. Please verify credentials.');
    } else {
      setShowSplash(true);
      setActiveTab('dashboard');
      loadBreakerRecords();
      loadTransformerRecords();
    }
    setIsLoggingIn(false);
  };

  // Unique Divisions from Master Data
  const divisions = useMemo(() => {
    return Array.from(new Set(masterData.map((f) => f.division).filter(Boolean)));
  }, [masterData]);

  useEffect(() => {
    if (divisions.length === 1) {
      if (!selectedDivision) setSelectedDivision(divisions[0]);
      if (!relayDivision) setRelayDivision(divisions[0]);
      if (!bmDivision) setBmDivision(divisions[0]);
      if (!tmDivision) setTmDivision(divisions[0]);
    }
  }, [divisions, selectedDivision, relayDivision, bmDivision, tmDivision]);

  // Sub-Divisions filtered by selected Division
  const subDivisions = useMemo(() => {
    if (!selectedDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === selectedDivision)
          .map((f) => f.subDivision)
          .filter(Boolean)
      )
    );
  }, [masterData, selectedDivision]);

  // Substations filtered by Division and Sub-Division
  const substations = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === selectedDivision && f.subDivision === selectedSubDivision)
          .map((f) => f.substation)
          .filter(Boolean)
      )
    );
  }, [masterData, selectedDivision, selectedSubDivision]);

  // Incoming Feeders filtered by Substation
  const incomingFeeders = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation) return [];
    return Array.from(
      new Set(
        masterData
          .filter(
            (f) =>
              f.division === selectedDivision &&
              f.subDivision === selectedSubDivision &&
              f.substation === selectedSubstation
          )
          .map((f) => f.incomingFeeder)
          .filter(Boolean)
      )
    );
  }, [masterData, selectedDivision, selectedSubDivision, selectedSubstation]);

  // Outgoi g Feeders matching the hierarchy
  const availableFeeders = useMemo(() => {
    if (!selectedDivision || !selectedSubDivision || !selectedSubstation || !selectedIncomingFeeder) return [];
    return masterData.filter(
      (f) =>
        f.division === selectedDivision &&
        f.subDivision === selectedSubDivision &&
        f.substation === selectedSubstation &&
        f.incomingFeeder === selectedIncomingFeeder
    );
  }, [masterData, selectedDivision, selectedSubDivision, selectedSubstation, selectedIncomingFeeder]);

  const currentFeeder = useMemo(() => {
    if (selectedFeederId === null) return null;
    return masterData.find((f) => f.id === selectedFeederId) || null;
  }, [masterData, selectedFeederId]);

  // All unique substations from master data
  const allSubstations = useMemo(() => {
    return Array.from(new Set(masterData.map((f) => f.substation).filter(Boolean)));
  }, [masterData]);

  // -------------------------------------------------------------
  // Cascading Helpers for Relay Forms (Decoupled & "SIR Relay")
  // -------------------------------------------------------------
  const relaySubDivisions = useMemo(() => {
    if (!relayDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === relayDivision)
          .map((f) => f.subDivision)
          .filter(Boolean)
      )
    );
  }, [masterData, relayDivision]);

  const relaySubstations = useMemo(() => {
    if (!relayDivision || !relaySubDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === relayDivision && f.subDivision === relaySubDivision)
          .map((f) => f.substation)
          .filter(Boolean)
      )
    );
  }, [masterData, relayDivision, relaySubDivision]);

  const relayIncomingFeeders = useMemo(() => {
    if (!relayDivision || !relaySubDivision || !relaySubstation) return [];
    return Array.from(
      new Set(
        masterData
          .filter(
            (f) =>
              f.division === relayDivision &&
              f.subDivision === relaySubDivision &&
              f.substation === relaySubstation
          )
          .map((f) => f.incomingFeeder)
          .filter(Boolean)
      )
    );
  }, [masterData, relayDivision, relaySubDivision, relaySubstation]);

  const relayAvailableFeeders = useMemo(() => {
    if (!relayDivision || !relaySubDivision || !relaySubstation || !relayIncomingFeeder) return [];
    return masterData.filter(
      (f) =>
        f.division === relayDivision &&
        f.subDivision === relaySubDivision &&
        f.substation === relaySubstation &&
        f.incomingFeeder === relayIncomingFeeder
    );
  }, [masterData, relayDivision, relaySubDivision, relaySubstation, relayIncomingFeeder]);

  const currentRelayFeeder = useMemo(() => {
    if (relayFeederId === null) return null;
    return masterData.find((f) => f.id === relayFeederId) || null;
  }, [masterData, relayFeederId]);

  // Load datewise field readings whenever Date, Substation, Incoming Feeder, and Outgoing Feeder are selected for Relay
  useEffect(() => {
    if (activeTab === 'relay') {
      if (relaySubstation && relayIncomingFeeder && relayFeederId !== null && currentRelayFeeder?.outgoingFeeder) {
        loadRelayFieldReadings(relayDate, relaySubstation, relayIncomingFeeder, currentRelayFeeder.outgoingFeeder);
      } else {
        setRelayFieldReadings([]);
        setSelectedFieldReading(null);
      }
    } else if (activeTab === 'sir_relay') {
      if (relaySubstation && relayIncomingFeeder) {
        loadRelayFieldReadings(relayDate, relaySubstation, relayIncomingFeeder);
      } else {
        setRelayFieldReadings([]);
      }
    }
  }, [activeTab, relayDate, relaySubstation, relayIncomingFeeder, relayFeederId, currentRelayFeeder, loadRelayFieldReadings]);

  // -------------------------------------------------------------
  // Cascading Helpers for Breaker Maintenance
  // -------------------------------------------------------------
  const bmSubDivisions = useMemo(() => {
    if (!bmDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === bmDivision)
          .map((f) => f.subDivision)
          .filter(Boolean)
      )
    );
  }, [masterData, bmDivision]);

  const bmSubstations = useMemo(() => {
    if (!bmDivision || !bmSubDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === bmDivision && f.subDivision === bmSubDivision)
          .map((f) => f.substation)
          .filter(Boolean)
      )
    );
  }, [masterData, bmDivision, bmSubDivision]);

  const bmIncomingFeeders = useMemo(() => {
    if (!bmDivision || !bmSubDivision || !bmSubstation) return [];
    return Array.from(
      new Set(
        masterData
          .filter(
            (f) =>
              f.division === bmDivision &&
              f.subDivision === bmSubDivision &&
              f.substation === bmSubstation
          )
          .map((f) => f.incomingFeeder)
          .filter(Boolean)
      )
    );
  }, [masterData, bmDivision, bmSubDivision, bmSubstation]);

  const bmOutgoingFeeders = useMemo(() => {
    if (!bmDivision || !bmSubDivision || !bmSubstation || !bmIncomingFeeder) return [];
    return Array.from(
      new Set(
        masterData
          .filter(
            (f) =>
              f.division === bmDivision &&
              f.subDivision === bmSubDivision &&
              f.substation === bmSubstation &&
              f.incomingFeeder === bmIncomingFeeder
          )
          .map((f) => f.outgoingFeeder)
          .filter(Boolean)
      )
    );
  }, [masterData, bmDivision, bmSubDivision, bmSubstation, bmIncomingFeeder]);

  // -------------------------------------------------------------
  // Cascading Helpers for Power Transformer Maintenance
  // -------------------------------------------------------------
  const tmSubDivisions = useMemo(() => {
    if (!tmDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === tmDivision)
          .map((f) => f.subDivision)
          .filter(Boolean)
      )
    );
  }, [masterData, tmDivision]);

  const tmSubstations = useMemo(() => {
    if (!tmDivision || !tmSubDivision) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.division === tmDivision && f.subDivision === tmSubDivision)
          .map((f) => f.substation)
          .filter(Boolean)
      )
    );
  }, [masterData, tmDivision, tmSubDivision]);

  const tmSubstationFeeders = useMemo(() => {
    if (!tmSubstation) return [];
    return Array.from(
      new Set(
        masterData
          .filter((f) => f.substation === tmSubstation)
          .flatMap((f) => [f.incomingFeeder, f.outgoingFeeder])
          .filter(Boolean)
      )
    );
  }, [masterData, tmSubstation]);

  // Dynamic fetch of Transformers when tmSubstation changes (strictly from Transformer_Master sheet)
  useEffect(() => {
    if (!tmSubstation) {
      setTmTransformersList([]);
      setTmTransformerName('');
      return;
    }
    let active = true;
    setIsLoadingTransformers(true);
    setTmTransformersList([]);
    setTmTransformerName('');
    fetch(`/api/master/transformers?substation=${encodeURIComponent(tmSubstation)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.success && Array.isArray(data.transformers)) {
          const normSub = tmSubstation.trim().toLowerCase();
          const strictActive = data.transformers
            .filter((t: any) => {
              const tName = String(t?.transformerName || t?.name || '').trim();
              const tSub = String(t?.substation || '').trim().toLowerCase();
              const tStatus = String(t?.status || '').trim().toLowerCase();
              const tAddedBy = String(t?.addedBy || '').trim().toLowerCase();
              return (
                tName.length > 0 &&
                tSub === normSub &&
                tStatus === 'active' &&
                !tAddedBy.includes('fallback')
              );
            })
            .map((t: any) => ({
              id: String(t.id || t.transformerName || t.name),
              name: String(t.transformerName || t.name).trim(),
              capacity: t.capacityRating || t.capacity || '',
            }));
          setTmTransformersList(strictActive);
          if (strictActive.length > 0) {
            setTmTransformerName(strictActive[0].name);
          } else {
            setTmTransformerName('');
          }
        } else {
          setTmTransformersList([]);
          setTmTransformerName('');
        }
      })
      .catch((err) => {
        console.error('Failed to load transformers from master:', err);
        if (active) {
          setTmTransformersList([]);
          setTmTransformerName('');
        }
      })
      .finally(() => {
        if (active) setIsLoadingTransformers(false);
      });
    return () => {
      active = false;
    };
  }, [tmSubstation]);

  // Helper to normalize dates for comparison (e.g. "09/11/2026" and "09-11-2026")
  const normalizeDateKey = (d?: string) => (d || '').trim().replace(/\//g, '-');

  // Date Filter (All / Specific Date / Inclusive Date Range) helpers for Live Breaker Maintenance Register
  const bmUniqueDates = useMemo(() => {
    return Array.from(new Set(bmRecords.map((r) => r.date).filter(Boolean)));
  }, [bmRecords]);

  const bmActiveCriteria: MaintenanceReportFilterCriteria = useMemo(
    () => ({
      scope: 'BREAKER',
      substation: 'ALL',
      dateMode: bmDateMode,
      singleDate: bmSingleDate,
      startDate: bmFromDate,
      endDate: bmToDate,
      loggedBy: 'ALL',
    }),
    [bmDateMode, bmSingleDate, bmFromDate, bmToDate]
  );

  const displayedBmRecords = useMemo(() => {
    return filterMaintenanceRecords(bmRecords, bmActiveCriteria);
  }, [bmRecords, bmActiveCriteria]);

  const bmActivePeriodLabel = useMemo(
    () => formatReportPeriodLabel(bmDateMode, bmSingleDate, bmFromDate, bmToDate, 'All Dates'),
    [bmDateMode, bmSingleDate, bmFromDate, bmToDate]
  );

  // Date Filter (All / Specific Date / Inclusive Date Range) helpers for Live Transformer Maintenance Register
  const tmUniqueDates = useMemo(() => {
    return Array.from(new Set(tmRecords.map((r) => r.date).filter(Boolean)));
  }, [tmRecords]);

  const tmActiveCriteria: MaintenanceReportFilterCriteria = useMemo(
    () => ({
      scope: 'TRANSFORMER',
      substation: 'ALL',
      dateMode: tmDateMode,
      singleDate: tmSingleDate,
      startDate: tmFromDate,
      endDate: tmToDate,
      loggedBy: 'ALL',
    }),
    [tmDateMode, tmSingleDate, tmFromDate, tmToDate]
  );

  const displayedTmRecords = useMemo(() => {
    return filterMaintenanceRecords(tmRecords, tmActiveCriteria);
  }, [tmRecords, tmActiveCriteria]);

  const tmActivePeriodLabel = useMemo(
    () => formatReportPeriodLabel(tmDateMode, tmSingleDate, tmFromDate, tmToDate, 'All Dates'),
    [tmDateMode, tmSingleDate, tmFromDate, tmToDate]
  );

  // Relay / SIR Relay Register Filter Criteria & Filtered List
  const relayActiveCriteria: MaintenanceReportFilterCriteria = useMemo(
    () => ({
      scope: 'RELAY',
      division: relayRegDivision,
      subDivision: relayRegSubDivision,
      substation: relayRegSubstation,
      dateMode: relayDateMode,
      singleDate: relaySingleDate,
      startDate: relayFromDate,
      endDate: relayToDate,
      loggedBy: relayRegLoggedBy,
    }),
    [
      relayRegDivision,
      relayRegSubDivision,
      relayRegSubstation,
      relayDateMode,
      relaySingleDate,
      relayFromDate,
      relayToDate,
      relayRegLoggedBy,
    ]
  );

  const displayedRelayRecords = useMemo(() => {
    return filterMaintenanceRecords(relayProtectionRecords, relayActiveCriteria);
  }, [relayProtectionRecords, relayActiveCriteria]);

  const relayActivePeriodLabel = useMemo(
    () => formatReportPeriodLabel(relayDateMode, relaySingleDate, relayFromDate, relayToDate, 'All Dates'),
    [relayDateMode, relaySingleDate, relayFromDate, relayToDate]
  );

  // Handle Breaker Maintenance Submit
  const handleBreakerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!bmDivision || !bmSubstation || !bmIncomingFeeder) {
      alert('Please select Division, Substation, and Incoming Feeder.');
      return;
    }

    if (bmVoltageLevel === '11KV' && !bmOutgoingFeeder) {
      alert('For 11KV voltage level, please select the Outgoing Feeder.');
      return;
    }

    if (!bmDefect.trim()) {
      alert('Please specify the Defect / Problem.');
      return;
    }

    setIsBmSubmitting(true);
    setBmSuccessMsg('');
    setBmErrorMsg('');

    const targetFeederName = bmFeederName.trim() || (bmVoltageLevel === '33KV' ? bmIncomingFeeder : bmOutgoingFeeder);

    try {
      const res = await fetch('/api/maintenance/breaker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userRole: user.role,
          authority: user.authority,
          officerName: user.fullName || user.username,
          division: bmDivision,
          subDivision: bmSubDivision,
          substation: bmSubstation,
          voltageLevel: bmVoltageLevel,
          incomingFeeder: bmIncomingFeeder,
          outgoingFeeder: bmVoltageLevel === '33KV' ? '' : bmOutgoingFeeder,
          feederName: targetFeederName,
          defect: bmDefect,
          materialRequired: bmMaterialRequired,
          actionTaken: bmActionTaken,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save breaker maintenance record.');
      }

      if (data.ticketId) {
        setBmSuccessMsg(`✓ Defect Ticket #${data.ticketId} raised successfully (Status: ${data.ticketStatus || 'OPEN'}).`);
      } else {
        setBmSuccessMsg(`✓ Breaker Maintenance entry saved to "BREAKER MAINTENANCE" sheet for ${targetFeederName}!`);
      }
      setBmDefect('');
      setBmMaterialRequired('');
      setBmActionTaken('');
      setBmFeederName('');
      loadBreakerRecords();

      setTimeout(() => setBmSuccessMsg(''), 6000);
    } catch (err: any) {
      setBmErrorMsg(err.message || 'Error submitting breaker maintenance.');
    } finally {
      setIsBmSubmitting(false);
    }
  };

  // Handle Power Transformer Maintenance Submit
  const handleTransformerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const chosenTransformer = tmTransformerName === '__CUSTOM__' ? tmCustomTransformer.trim() : tmTransformerName.trim();

    if (!tmDivision || !tmSubstation || !chosenTransformer) {
      alert('Please select Division, Substation, and Power Transformer Name.');
      return;
    }

    if (!tmDefect.trim()) {
      alert('Please enter Defect/Short Coming/Problem in Feeder.');
      return;
    }

    setIsTmSubmitting(true);
    setTmSuccessMsg('');
    setTmErrorMsg('');

    try {
      const res = await fetch('/api/maintenance/transformer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userRole: user.role,
          authority: user.authority,
          officerName: user.fullName || user.username,
          division: tmDivision,
          subDivision: tmSubDivision,
          substation: tmSubstation,
          transformerName: chosenTransformer,
          feederName: tmFeederName.trim(),
          defect: tmDefect,
          materialRequired: tmMaterialRequired,
          actionTaken: tmActionTaken,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save transformer maintenance record.');
      }

      if (data.ticketId) {
        setTmSuccessMsg(`✓ Defect Ticket #${data.ticketId} raised successfully (Status: ${data.ticketStatus || 'OPEN'}).`);
      } else {
        setTmSuccessMsg(`✓ Power Transformer Maintenance entry saved to "POWER TRANSFORMER MAINTENANCE" sheet for ${chosenTransformer}!`);
      }
      setTmDefect('');
      setTmMaterialRequired('');
      setTmActionTaken('');
      setTmFeederName('');
      loadTransformerRecords();

      setTimeout(() => setTmSuccessMsg(''), 6000);
    } catch (err: any) {
      setTmErrorMsg(err.message || 'Error submitting transformer maintenance.');
    } finally {
      setIsTmSubmitting(false);
    }
  };

  // Targeted PDF Export Modal Trigger
  const openExportModal = (
    scope: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'CURRENT_VIEW' = 'BREAKER',
    initialCriteria?: Partial<MaintenanceReportFilterCriteria>
  ) => {
    setPdfExportScope(scope);
    setPdfExportInitialCriteria(initialCriteria);
    setIsPdfExportModalOpen(true);
  };

  // Preview callback from Export Modal -> opens PrintableReportModal with active criteria
  const handlePreviewFromExportModal = (
    filteredRecords: any[],
    reportType: 'BREAKER' | 'TRANSFORMER' | 'RELAY',
    criteria: MaintenanceReportFilterCriteria
  ) => {
    setPrintModalType(reportType);
    setPrintModalRecords(filteredRecords);
    setPrintCriteria(criteria);
    const subTitle = criteria.substation && criteria.substation !== 'ALL' ? ` - ${criteria.substation}` : '';
    setPrintModalTitle(
      reportType === 'BREAKER'
        ? `UPPCL Breaker Maintenance Register${subTitle}`
        : reportType === 'TRANSFORMER'
        ? `UPPCL Power Transformer Maintenance Register${subTitle}`
        : `UPPCL SIR Relay & Relay Protection Settings Register${subTitle}`
    );
    setIsPdfExportModalOpen(false);
    setPrintModalOpen(true);
  };

  // Quick helper to open Printable PDF Report
  const openPrintReport = (
    type: 'BREAKER' | 'TRANSFORMER' | 'RELAY' | 'TESTING' | 'TELEMETRY' | 'ACTIVITY',
    records: any[],
    title?: string,
    criteria?: MaintenanceReportFilterCriteria
  ) => {
    setPrintModalType(type);
    setPrintModalRecords(records);
    setPrintCriteria(criteria);
    setPrintModalTitle(
      title ||
        (type === 'BREAKER'
          ? 'UPPCL Breaker Maintenance Register'
          : type === 'TRANSFORMER'
          ? 'UPPCL Power Transformer Maintenance Register'
          : type === 'RELAY'
          ? 'UPPCL SIR Relay & Relay Protection Settings Register'
          : 'UPPCL Instantaneous Telemetry (V & I) Operations Register')
    );
    setPrintModalOpen(true);
  };

  // Excel Export Helper
  const handleExportExcel = async (
    module: 'BREAKER' | 'TRANSFORMER' | 'TRANSFORMER_TESTING' | 'RELAY' | 'TELEMETRY',
    records: any[],
    meta: { substation?: string; division?: string; subDivision?: string; voltageLevel?: string; transformerName?: string; datePeriod?: string; loggedBy?: string } = {}
  ) => {
    if (module !== 'TELEMETRY' && !canExportExcel(user?.role, user?.authority)) {
      alert('Access denied. Excel export is authorized for AE (Test / Meter), EE, JE (Test), SE (Test), and Admin.');
      return;
    }

    if (records.length === 0 && module !== 'TRANSFORMER_TESTING') {
      alert('No records available to export for the selected filter.');
      return;
    }

    try {
      await exportToExcelFile({
        module,
        records,
        metadata: {
          moduleName: `UPPCL ${module.replace('_', ' ')} Register`,
          userFullName: user?.fullName || user?.username,
          userRole: user?.roleTitle || user?.role,
          userAuthority: user?.authority,
          substation: meta.substation,
          division: meta.division,
          subDivision: meta.subDivision,
          voltageLevel: meta.voltageLevel,
          transformerName: meta.transformerName,
          datePeriod: meta.datePeriod,
          loggedBy: meta.loggedBy,
        },
      });
    } catch (err: any) {
      console.error('Failed to export Excel file:', err);
      alert('Failed to generate Excel file: ' + (err.message || 'Unknown error'));
    }
  };

  // Dedicated Open Telemetry Download Handler (Excel & PDF for all logged-in roles)
  const handleDownloadTelemetry = async (format?: 'EXCEL' | 'PDF' | 'DIRECT_PDF', forceRefresh = false) => {
    setTelemetryDownloadAlert(null);
    setIsDownloadingTelemetry(true);
    try {
      let sourceReadings: any[] | null = null;
      const cacheKey = `${telemetryDownloadDate}::${telemetryDownloadSubstation}`;

      if (!forceRefresh) {
        // 1. Reuse full telemetry dataset already loaded in React state
        if (cachedAllTelemetryReadings) {
          sourceReadings = cachedAllTelemetryReadings.filter((r: any) => {
            const matchesDate =
              telemetryDownloadDate === 'ALL' ||
              (r.sheetTitle || '').toLowerCase() === telemetryDownloadDate.toLowerCase() ||
              (r.date || '').replace(/\//g, '-') === telemetryDownloadDate;
            const matchesSub =
              telemetryDownloadSubstation === 'ALL' ||
              (r.substation || '').toLowerCase().includes(telemetryDownloadSubstation.toLowerCase());
            return matchesDate && matchesSub;
          });
        } else if (cachedTelemetryByKey[cacheKey]) {
          // 2. Reuse cached response matching exact date & substation criteria
          sourceReadings = cachedTelemetryByKey[cacheKey];
        } else if (
          relayFieldReadings.length > 0 &&
          telemetryDownloadDate !== 'ALL' &&
          telemetryDownloadDate === relayDate &&
          telemetryDownloadSubstation !== 'ALL' &&
          telemetryDownloadSubstation === relaySubstation
        ) {
          // 3. Reuse relayFieldReadings already loaded on screen
          sourceReadings = relayFieldReadings;
        }
      }

      if (sourceReadings === null) {
        let url = `/api/admin/tg2-readings?`;
        if (telemetryDownloadDate === 'ALL') {
          url += `all=true`;
        } else if (telemetryDownloadDate) {
          url += `date=${encodeURIComponent(telemetryDownloadDate)}`;
        }
        if (telemetryDownloadSubstation !== 'ALL') {
          url += `&substation=${encodeURIComponent(telemetryDownloadSubstation)}`;
        }

        const res = await fetch(url);
        const data = await res.json();

        if (!res.ok || !data.success || !Array.isArray(data.readings)) {
          const errMsg = data?.error || `Failed to load telemetry records (HTTP ${res.status}).`;
          const isRateLimit =
            errMsg.toLowerCase().includes('quota') ||
            errMsg.toLowerCase().includes('rate') ||
            res.status === 429;
          setTelemetryDownloadAlert({
            type: 'error',
            message: isRateLimit
              ? 'Google Sheets API rate limit temporarily reached. Please wait a few seconds and try again.'
              : errMsg,
          });
          return;
        }

        sourceReadings = data.readings;

        // Store in client-side cache for subsequent downloads/filtering
        if (telemetryDownloadDate === 'ALL' && telemetryDownloadSubstation === 'ALL') {
          setCachedAllTelemetryReadings(sourceReadings);
        } else {
          setCachedTelemetryByKey((prev) => ({ ...prev, [cacheKey]: sourceReadings! }));
        }
      }

      let readings = sourceReadings || [];
      if (telemetryDownloadSubstation !== 'ALL') {
        readings = readings.filter((r: any) =>
          (r.substation || '').toLowerCase().includes(telemetryDownloadSubstation.toLowerCase())
        );
      }

      if (forceRefresh && !format) {
        setTelemetryDownloadAlert({
          type: 'success',
          message: `Synced ${readings.length} telemetry record(s) cleanly from Google Sheets.`,
        });
        return;
      }

      if (readings.length === 0) {
        setTelemetryDownloadAlert({
          type: 'info',
          message: 'No telemetry records found for the selected Sub-Station and Date criteria.',
        });
        return;
      }

      const meta = {
        substation: telemetryDownloadSubstation !== 'ALL' ? telemetryDownloadSubstation : 'All Substations',
        datePeriod: telemetryDownloadDate !== 'ALL' ? telemetryDownloadDate : 'All Available Dates',
      };

      if (format === 'EXCEL') {
        await exportToExcelFile({
          module: 'TELEMETRY',
          records: readings,
          metadata: {
            moduleName: 'UPPCL Instantaneous Telemetry (V & I) Operations Register',
            userFullName: user?.fullName || user?.username,
            userRole: user?.roleTitle || user?.role,
            userAuthority: user?.authority,
            substation: meta.substation,
            datePeriod: meta.datePeriod,
          },
        });
      } else if (format === 'DIRECT_PDF') {
        generateMaintenancePdf({
          reportType: 'TELEMETRY',
          title: `UPPCL Instantaneous Telemetry (V & I) Register — ${meta.substation} (${meta.datePeriod})`,
          records: readings,
          userFullName: user?.fullName || user?.username,
          userRole: user?.roleTitle || user?.role,
          userAuthority: user?.authority,
          substation: meta.substation,
          filterDate: meta.datePeriod,
        });
      } else if (format === 'PDF') {
        openPrintReport(
          'TELEMETRY',
          readings,
          `UPPCL Instantaneous Telemetry (V & I) Register — ${meta.substation} (${meta.datePeriod})`
        );
      }
    } catch (err: any) {
      setTelemetryDownloadAlert({
        type: 'error',
        message: err?.message || 'Unable to connect while fetching telemetry records. Please verify your connection and retry.',
      });
    } finally {
      setIsDownloadingTelemetry(false);
    }
  };

  // Handle Telemetry Form Submission
  const handleTelemetrySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    if (selectedFeederId === null) {
      alert('Please select a target feeder from the cascading dropdowns.');
      return;
    }

    setIsSubmitting(true);
    setSyncSuccess(false);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const data: Record<string, any> = Object.fromEntries(formData.entries());

    data.role = user.role.toLowerCase().includes('admin') ? 'admin' : 'clerk';
    data.userRole = user.role;
    data.authority = user.authority;
    data.username = user.fullName || user.username;
    data.target_feeder = selectedFeederId;

    if (currentFeeder) {
      data.division = currentFeeder.division;
      data.sub_division = currentFeeder.subDivision;
      data.substation = currentFeeder.substation;
      data.incoming_feeder = currentFeeder.incomingFeeder;
      data.outgoing_feeder = currentFeeder.outgoingFeeder;
      data.meter_type = currentFeeder.meterMake;
      data.meter_number = currentFeeder.meterNumber;
      data.project_area = currentFeeder.feederNature;
    }

    try {
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        setStatusMessage(result.error || 'Failed to sync telemetry to Google Sheets');
        alert(result.error || 'Failed to sync telemetry to Google Sheets');
        return;
      }

      // Invalidate client-side cached telemetry readings so exports reflect the new entry
      setCachedAllTelemetryReadings(null);
      setCachedTelemetryByKey({});

      setSyncSuccess(true);
      setStatusMessage('Instantaneous readings synced to today\'s Google Sheet tab successfully!');
      form.reset();

      setTimeout(() => {
        setSyncSuccess(false);
        setStatusMessage('');
      }, 5000);
    } catch (err: any) {
      console.error(err);
      alert(`Error syncing data: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // Handle Relay Submission (Decoupled Form OR Standalone "SIR Relay")
  // -------------------------------------------------------------
  const handleRelaySubmit = async (e: React.FormEvent, isSirRelay: boolean = false) => {
    e.preventDefault();
    if (!user) return;

    if (!relayDivision || !relaySubstation || !relayIncomingFeeder || relayFeederId === null) {
      alert('Please complete the cascading feeder selection (Division, Substation, Incoming, and Outgoing Feeder).');
      return;
    }

    if (!isSirRelay && !selectedFieldReading && !canBypassRelayFieldLock) {
      alert('Please select a specific SSO / TG2 field entry from the datewise sheet before saving relay settings.');
      return;
    }

    setIsRelaySubmitting(true);
    setRelaySuccessMsg('');
    setRelayErrorMsg('');

    const targetFeederObj = currentRelayFeeder;

    // Format date DD-MM-YYYY
    let formattedDate = relayDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(relayDate)) {
      const [yyyy, mm, dd] = relayDate.split('-');
      formattedDate = `${dd}-${mm}-${yyyy}`;
    }

    const payload = {
      isSirRelay,
      userRole: user.role,
      authority: user.authority,
      officerName: user.fullName || user.username,
      date: selectedFieldReading?.date || formattedDate,
      time: selectedFieldReading?.time || '',
      clerkName: selectedFieldReading?.clerkName || '',
      tg2Sir: selectedFieldReading?.sir || '',
      division: relayDivision,
      subDivision: relaySubDivision,
      substation: relaySubstation,
      incomingFeeder: relayIncomingFeeder,
      outgoingFeeder: targetFeederObj?.outgoingFeeder || '',
      meterNumber: selectedFieldReading?.meterNumber || targetFeederObj?.meterNumber || '',
      meterMake: selectedFieldReading?.meterMake || targetFeederObj?.meterMake || '',
      // V/I telemetry: left blank for SIR Relay or direct JE Test / Admin entry without a linked field reading
      vr: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.vr || (includeViInRelay ? relayVr : ''),
      vy: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.vy || (includeViInRelay ? relayVy : ''),
      vb: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.vb || (includeViInRelay ? relayVb : ''),
      ir: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.ir || (includeViInRelay ? relayIr : ''),
      iy: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.iy || (includeViInRelay ? relayIy : ''),
      ib: isSirRelay || !selectedFieldReading ? '' : selectedFieldReading.ib || (includeViInRelay ? relayIb : ''),
      // Relay Protection Parameters
      ctr: relayCtr,
      i_pickup: relayIPickup,
      t_delay: relayTDelay,
      i_highset: relayIHighset,
      t_highset: relayTHighset,
      io_pickup: relayIoPickup,
      to_delay: relayToDelay,
      io_highset: relayIoHighset,
      to_highset: relayToHighset,
      relayRemark,
      officerSir: relayOfficerSir,
    };

    try {
      const res = await fetch('/api/admin/relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save Relay Protection entry.');
      }

      setRelaySuccessMsg(
        isSirRelay
          ? `✓ "SIR Relay" entry successfully saved to RELAY PROTECTION SHEET for ${targetFeederObj?.outgoingFeeder} (V/I blank).`
          : `✓ Relay Setting Breaker successfully synchronized to Google Sheets for ${targetFeederObj?.outgoingFeeder}!`
      );

      // Reset relay parameters
      setRelayCtr('');
      setRelayIPickup('');
      setRelayTDelay('');
      setRelayIHighset('');
      setRelayTHighset('');
      setRelayIoPickup('');
      setRelayToDelay('');
      setRelayIoHighset('');
      setRelayToHighset('');
      setRelayRemark('');
      setRelayOfficerSir('');
      setRelayVr('');
      setRelayVy('');
      setRelayVb('');
      setRelayIr('');
      setRelayIy('');
      setRelayIb('');

      loadRelayProtectionRecords();
      setTimeout(() => setRelaySuccessMsg(''), 6000);
    } catch (err: any) {
      setRelayErrorMsg(err.message || 'Error saving relay protection entry.');
    } finally {
      setIsRelaySubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // Handle Supervisory Remark Submission (Cross-Authority Enforced)
  // -------------------------------------------------------------
  const handleRemarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const targetRecord =
      reviewActiveSheet === 'relay'
        ? selectedReviewRecord
        : reviewActiveSheet === 'breaker'
        ? selectedBreakerReviewRecord
        : selectedTransformerReviewRecord;

    if (!targetRecord) return;

    if (!supervisoryRemarkText.trim()) {
      alert('Please enter your remark / review comment.');
      return;
    }

    // Client-side Cross-Authority Rule Pre-check
    const allowed = canRemarkOn(targetRecord.authority);
    if (!allowed) {
      alert(
        `Cross-Authority Rule Violation: ${user.authority} Authority officers cannot remark on ${targetRecord.authority} Authority entries.`
      );
      return;
    }

    setIsSubmittingRemark(true);
    setRemarkSuccessMsg('');
    setRemarkErrorMsg('');

    const endpoint =
      reviewActiveSheet === 'relay'
        ? '/api/admin/relay'
        : reviewActiveSheet === 'breaker'
        ? '/api/maintenance/breaker'
        : '/api/maintenance/transformer';

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rowIndex: targetRecord.rowIndex,
          entryAuthority: targetRecord.authority,
          remark: supervisoryRemarkText,
          userRole: user.role,
          userAuthority: user.authority,
          userName: user.fullName || user.username,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit supervisory remark.');
      }

      setRemarkSuccessMsg(`✓ Remark recorded successfully on entry #${targetRecord.id}!`);
      setSupervisoryRemarkText('');
      setSelectedReviewRecord(null);
      setSelectedBreakerReviewRecord(null);
      setSelectedTransformerReviewRecord(null);

      if (reviewActiveSheet === 'relay') loadReviewRecords();
      else if (reviewActiveSheet === 'breaker') loadBreakerRecords();
      else if (reviewActiveSheet === 'transformer') loadTransformerRecords();

      setTimeout(() => setRemarkSuccessMsg(''), 5000);
    } catch (err: any) {
      setRemarkErrorMsg(err.message || 'Failed to submit remark.');
    } finally {
      setIsSubmittingRemark(false);
    }
  };

  // -------------------------------------------------------------
  // Handle Officer SIR & Supervisory Review Submission on Relay Entry
  // -------------------------------------------------------------
  const handleSubmitSirModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !sirModalRecord) return;

    if (!sirModalOfficerSir.trim() && !sirModalRemark.trim()) {
      setSirModalFeedback({
        type: 'error',
        message: 'Please enter either an Officer SIR status or a Supervisory Remark before submitting.',
      });
      return;
    }

    // Client-side Cross-Authority Rule Pre-check
    const allowed = canRemarkOn(sirModalRecord.authority);
    if (!allowed) {
      setSirModalFeedback({
        type: 'error',
        message: `Cross-Authority Rule Violation: Users with ${user.authority} Authority cannot submit SIR or remark on entries submitted under ${sirModalRecord.authority} Authority.`,
      });
      return;
    }

    setIsSubmittingSirModal(true);
    setSirModalFeedback(null);

    try {
      const res = await fetch('/api/admin/relay', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rowIndex: sirModalRecord.rowIndex,
          entryAuthority: sirModalRecord.authority,
          officerSir: sirModalOfficerSir,
          remark: sirModalRemark,
          userRole: user.role,
          userAuthority: user.authority,
          userName: user.fullName || user.username,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit Officer SIR & remark.');
      }

      setSirModalFeedback({
        type: 'success',
        message: '✓ Officer SIR & Review recorded successfully in Google Sheets!',
      });

      // Reload live relay records
      loadRelayProtectionRecords();

      setTimeout(() => {
        setSirModalRecord(null);
        setSirModalOfficerSir('');
        setSirModalRemark('');
        setSirModalFeedback(null);
      }, 1500);
    } catch (err: any) {
      setSirModalFeedback({
        type: 'error',
        message: err.message || 'Failed to submit Officer SIR & remark.',
      });
    } finally {
      setIsSubmittingSirModal(false);
    }
  };

  // 1. Loading state
  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Initializing UPPCL Security Session...
          </p>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated State (Login Screen)
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
        <Navbar />

        <main className="max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full">
          {sessionExpiredMessage && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <svg className="w-5 h-5 shrink-0 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="text-sm font-medium">{sessionExpiredMessage}</p>
              </div>
              <button
                onClick={clearExpiredMessage}
                className="text-xs text-amber-700 dark:text-amber-400 hover:underline ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-xl relative overflow-hidden">
            <div className="mb-8 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-white/10 shadow-sm shrink-0 overflow-hidden flex items-center justify-center">
                <img
                  src="/uppcl-logo.jpg"
                  alt="UPPCL Logo"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Official Government Portal
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold mt-1 text-slate-900 dark:text-white">
                  Sign In to Sub-Station Portal
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Enter your authorized credentials. Sessions are automatically secured with a 15-minute inactivity timeout.
                </p>
              </div>
            </div>

            {/* Authority Scope Selection Tabs */}
            <div className="mb-6">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-2">
                Authority Scope
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['ALL', 'DISTRIBUTION', 'TEST', 'ADMIN'] as const).map((authScope) => (
                  <button
                    key={authScope}
                    type="button"
                    onClick={() => {
                      setSelectedAuthorityFilter(authScope);
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all text-center ${
                      selectedAuthorityFilter === authScope
                        ? authScope === 'TEST'
                          ? 'bg-cyan-500/20 border-cyan-500 text-cyan-600 dark:text-cyan-400'
                          : authScope === 'DISTRIBUTION'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                          : authScope === 'ADMIN'
                          ? 'bg-purple-500/20 border-purple-500 text-purple-600 dark:text-purple-400'
                          : 'bg-blue-500/20 border-blue-500 text-blue-600 dark:text-blue-400'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    {authScope === 'ALL'
                      ? '🌐 All Authorities'
                      : authScope === 'DISTRIBUTION'
                      ? '⚡ Distribution'
                      : authScope === 'TEST'
                      ? '🛡️ Test Authority'
                      : '⚙️ Administrative'}
                  </button>
                ))}
              </div>
            </div>

            {loginError && (
              <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="w-full bg-slate-50 dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-slate-50 dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || !loginUsername || !loginPassword}
                className="w-full mt-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl transition-all shadow-[0_0_20px_rgba(59,130,246,0.3)] flex items-center justify-center gap-2"
              >
                {isLoggingIn ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>Verifying Authority & Roles...</span>
                  </>
                ) : (
                  <span>Sign In to Portal</span>
                )}
              </button>
            </form>
          </div>
        </main>

        <footer className="py-4 text-center text-xs text-slate-500 border-t border-slate-200 dark:border-white/5">
          UPPCL Sub-Station Operations &amp; Maintenance Portal
        </footer>
      </div>
    );
  }

  // 3. Authenticated Dashboard State
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
      {/* Animated Splash Screen Upon Login */}
      {showSplash && (
        <SplashScreen
          onComplete={() => setShowSplash(false)}
          userFullName={user?.fullName || loginUsername}
          userRole={user?.shortTitle || user?.roleTitle}
        />
      )}

      <Navbar activeTab={activeTab} onTabChange={setActiveTab} onOpenActivity={() => setIsActivityModalOpen(true)} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* TAB 0: WORKSTATION SELECTION DASHBOARD (LANDING HUB) */}
        {activeTab === 'dashboard' && (
          <WorkstationDashboard
            onSelectWorkstation={(tab) => {
              if (tab === 'transformer_proforma') {
                setActiveTab('transformer_maint');
                setTransformerSubTab('testing_preview');
              } else {
                setActiveTab(tab);
                if (tab === 'transformer_maint') {
                  if (user?.authority === 'TEST') {
                    setTransformerSubTab('testing_preview');
                  } else {
                    setTransformerSubTab('maintenance');
                  }
                }
              }
            }}
            onOpenActivity={() => setIsActivityModalOpen(true)}
            openBreakerTicketsCount={openBreakerTicketsCount}
            openTransformerTicketsCount={openTransformerTicketsCount}
            currentSubstation={selectedSubstation || bmSubstation || tmSubstation || 'Bareilly Region'}
          />
        )}

        {/* TAB 1: INSTANTANEOUS PARAMETERS (V & I) */}
        {activeTab === 'telemetry' && (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="⚡"
              title="Instantaneous Parameters (V & I)"
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle="Select a substation feeder and record primary voltage & current telemetry to the daily operations sheet."
              onBack={() => setActiveTab('dashboard')}
            />

            {!canFillTelemetry ? (
              <div className="p-8 rounded-3xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-center max-w-xl mx-auto">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Telemetry submission is not available for this account.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {canAccessSirRelay && (
                    <button
                      onClick={() => setActiveTab('sir_relay')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
                    >
                      Go to "SIR Relay" Entry
                    </button>
                  )}
                  {canReviewAndRemark && (
                    <button
                      onClick={() => setActiveTab('review')}
                      className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-500"
                    >
                      Go to Review &amp; Remarks
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-xl max-w-7xl w-full mx-auto">

                {syncSuccess && (
                  <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                    <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{statusMessage}</span>
                  </div>
                )}

                <form onSubmit={handleTelemetrySubmit} className="space-y-8">
                  {/* Cascading Feeder Selection */}
                  <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      1. Sub-Station & Feeder Hierarchy
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Division
                        </label>
                        <select
                          value={selectedDivision}
                          onChange={(e) => {
                            setSelectedDivision(e.target.value);
                            setSelectedSubDivision('');
                            setSelectedSubstation('');
                            setSelectedIncomingFeeder('');
                            setSelectedFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select Division --</option>
                          {divisions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Sub-Division
                        </label>
                        <select
                          value={selectedSubDivision}
                          disabled={!selectedDivision}
                          onChange={(e) => {
                            setSelectedSubDivision(e.target.value);
                            setSelectedSubstation('');
                            setSelectedIncomingFeeder('');
                            setSelectedFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Sub-Division --</option>
                          {subDivisions.map((sd) => (
                            <option key={sd} value={sd}>
                              {sd}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Substation
                        </label>
                        <select
                          value={selectedSubstation}
                          disabled={!selectedSubDivision}
                          onChange={(e) => {
                            setSelectedSubstation(e.target.value);
                            setSelectedIncomingFeeder('');
                            setSelectedFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Substation --</option>
                          {substations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Incoming Feeder
                        </label>
                        <select
                          value={selectedIncomingFeeder}
                          disabled={!selectedSubstation}
                          onChange={(e) => {
                            setSelectedIncomingFeeder(e.target.value);
                            setSelectedFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Incoming --</option>
                          {incomingFeeders.map((inc) => (
                            <option key={inc} value={inc}>
                              {inc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {selectedIncomingFeeder && (
                      <div className="pt-3 border-t border-slate-200 dark:border-white/10">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                          Select Specific Outgoing Feeder:
                        </label>
                        <select
                          value={selectedFeederId ?? ''}
                          onChange={(e) => setSelectedFeederId(e.target.value ? parseInt(e.target.value, 10) : null)}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm"
                        >
                          <option value="">-- Select Outgoing Feeder --</option>
                          {availableFeeders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.outgoingFeeder} {f.meterNumber ? `(Meter: ${f.meterNumber})` : ''} [{f.feederNature || 'Normal'}]
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {currentFeeder && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-blue-50 dark:bg-blue-950/20 p-3 rounded-xl border border-blue-200 dark:border-blue-800/30">
                        <div>
                          <span className="text-slate-500 block">Meter Number:</span>
                          <span className="font-mono font-semibold">{currentFeeder.meterNumber || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Meter Make:</span>
                          <span className="font-semibold">{currentFeeder.meterMake || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Transformer:</span>
                          <span className="font-semibold">{currentFeeder.powerTransformer || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Feeder Nature:</span>
                          <span className="font-semibold">{currentFeeder.feederNature || 'Normal'}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Voltage & Current Readings */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500"></span>
                        Phase Voltages (V)
                      </h3>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Vr</label>
                          <input
                            type="number"
                            step="0.01"
                            name="vr"
                            required
                            placeholder="Volts"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Vy</label>
                          <input
                            type="number"
                            step="0.01"
                            name="vy"
                            required
                            placeholder="Volts"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Vb</label>
                          <input
                            type="number"
                            step="0.01"
                            name="vb"
                            required
                            placeholder="Volts"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                        Phase Currents (I)
                      </h3>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Ir</label>
                          <input
                            type="number"
                            step="0.01"
                            name="ir"
                            required
                            placeholder="Amps"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Iy</label>
                          <input
                            type="number"
                            step="0.01"
                            name="iy"
                            required
                            placeholder="Amps"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Ib</label>
                          <input
                            type="number"
                            step="0.01"
                            name="ib"
                            required
                            placeholder="Amps"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                      Field Remark / Status
                    </label>
                    <input
                      type="text"
                      name="sir"
                      placeholder="e.g. Normal, Feeder on load, Breaker healthy, Breakdown attended"
                      className="w-full bg-slate-50 dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmitting || selectedFeederId === null}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-8 py-3.5 rounded-xl transition-all shadow-[0_0_20px_rgba(59,130,246,0.3)] disabled:opacity-50 text-sm flex items-center gap-2"
                    >
                      {isSubmitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>Syncing to Google Sheets...</span>
                        </>
                      ) : (
                        <span>Save Telemetry to Daily Sheet</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DECOUPLED RELAY SETTING BREAKER FORM */}
        {activeTab === 'relay' && (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="🛡️"
              title="Relay Setting Breaker"
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle={
                user?.authority === 'DISTRIBUTION'
                  ? 'Inspect active CTR parameters, Overcurrent & Earth Fault thresholds, action taken, and supervisory remarks.'
                  : 'Log feeder CTR, Overcurrent (O/C), Earth Fault (E/F) settings, and relay remarks.'
              }
              onBack={() => setActiveTab('dashboard')}
              onRefresh={user?.authority === 'DISTRIBUTION' ? () => loadRelayProtectionRecords() : undefined}
              isRefreshing={isLoadingRelayProtectionRecords}
              onDownloadPdf={() => openExportModal('RELAY', relayActiveCriteria)}
              pdfDisabled={relayProtectionRecords.length === 0}
              pdfTitle="Filter and download Relay Protection PDF Report"
              showExcel={canExportExcel(user?.role, user?.authority)}
              onExportExcel={() =>
                handleExportExcel('RELAY', displayedRelayRecords, {
                  substation: relayRegSubstation !== 'ALL' ? relayRegSubstation : relaySubstation || 'All Substations',
                  division: relayRegDivision !== 'ALL' ? relayRegDivision : relayDivision,
                  datePeriod: relayActivePeriodLabel,
                  loggedBy: relayRegLoggedBy !== 'ALL' ? relayRegLoggedBy : undefined,
                })
              }
              excelDisabled={displayedRelayRecords.length === 0}
              onPrintPreview={() =>
                openPrintReport(
                  'RELAY',
                  displayedRelayRecords,
                  'UPPCL SIR Relay & Protection Settings Register',
                  relayActiveCriteria
                )
              }
              printDisabled={displayedRelayRecords.length === 0}
            />

            {user?.authority === 'DISTRIBUTION' ? (
              /* ========================================================
                 DISTRIBUTION AUTHORITY: DEDICATED READ-ONLY RELAY SETTINGS & REMARKS VIEW
                 ======================================================== */
              <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-5 sm:p-8 shadow-xl max-w-7xl w-full mx-auto space-y-8">
                {/* Cascading Selection Bar */}
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      1. Select Target Sub-Station &amp; Feeder Bay
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Select substation and feeder to inspect protection values
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    {/* Division */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Division
                      </label>
                      <select
                        value={relayDivision}
                        onChange={(e) => {
                          setRelayDivision(e.target.value);
                          setRelaySubDivision('');
                          setRelaySubstation('');
                          setRelayIncomingFeeder('');
                          setRelayFeederId(null);
                        }}
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                      >
                        <option value="">-- Select Division --</option>
                        {divisions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Sub-Division */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Sub-Division
                      </label>
                      <select
                        value={relaySubDivision}
                        disabled={!relayDivision}
                        onChange={(e) => {
                          setRelaySubDivision(e.target.value);
                          setRelaySubstation('');
                          setRelayIncomingFeeder('');
                          setRelayFeederId(null);
                        }}
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                      >
                        <option value="">-- Select Sub-Division --</option>
                        {relaySubDivisions.map((sd) => (
                          <option key={sd} value={sd}>
                            {sd}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Substation */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Substation
                      </label>
                      <select
                        value={relaySubstation}
                        disabled={!relaySubDivision}
                        onChange={(e) => {
                          setRelaySubstation(e.target.value);
                          setRelayIncomingFeeder('');
                          setRelayFeederId(null);
                        }}
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                      >
                        <option value="">-- Select Substation --</option>
                        {relaySubstations.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Feeder Bay (Incoming) */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Incoming Feeder
                      </label>
                      <select
                        value={relayIncomingFeeder}
                        disabled={!relaySubstation}
                        onChange={(e) => {
                          setRelayIncomingFeeder(e.target.value);
                          setRelayFeederId(null);
                        }}
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                      >
                        <option value="">-- Select Incoming --</option>
                        {relayIncomingFeeders.map((inc) => (
                          <option key={inc} value={inc}>
                            {inc}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Outgoing Feeder Bay Selector */}
                  {relayIncomingFeeder && relayAvailableFeeders.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/60 dark:border-white/5">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        Protected Outgoing Feeder Bay
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {relayAvailableFeeders.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setRelayFeederId(f.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold text-left transition-all border ${
                              relayFeederId === f.id
                                ? 'bg-blue-600 text-white border-blue-500 shadow'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                            }`}
                          >
                            <div className="font-bold truncate">{f.outgoingFeeder}</div>
                            <div className="text-[10px] opacity-75 font-mono">{f.feederNature || 'Feeder'}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Protection Data Display */}
                {(() => {
                  const selectedOutgoingFeederName = currentRelayFeeder?.outgoingFeeder || '';
                  const matchingRelayRecords = relayProtectionRecords.filter((r) => {
                    const matchesSub = !relaySubstation || (r.substation || '').toLowerCase() === relaySubstation.toLowerCase();
                    const matchesFeeder = !selectedOutgoingFeederName ||
                      (r.outgoingFeeder || '').toLowerCase() === selectedOutgoingFeederName.toLowerCase() ||
                      (r.incomingFeeder || '').toLowerCase() === (relayIncomingFeeder || '').toLowerCase();
                    return matchesSub && matchesFeeder;
                  });
                  const latestRecord = matchingRelayRecords.length > 0 ? matchingRelayRecords[matchingRelayRecords.length - 1] : null;

                  if (!relaySubstation) {
                    return (
                      <div className="p-8 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-center max-w-xl mx-auto space-y-2">
                        <span className="text-3xl block">📍</span>
                        <h4 className="text-sm font-bold text-blue-700 dark:text-blue-300">
                          Select a Sub-Station to View Relay Protection Settings
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Choose Division, Sub-Division, and Substation above to inspect verified CTR values, Overcurrent/Earth-Fault trip settings, and testing officer remarks.
                        </p>
                      </div>
                    );
                  }

                  if (!latestRecord && relaySubstation) {
                    return (
                      <div className="p-8 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center max-w-xl mx-auto space-y-2">
                        <span className="text-3xl block">📋</span>
                        <h4 className="text-sm font-bold text-amber-700 dark:text-amber-400">
                          No Relay Protection Record Logged Yet
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          No protection setting records have been submitted yet for {selectedOutgoingFeederName || relaySubstation}. Parameters will display here once recorded and verified by Test Authority engineers.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-6">
                      {/* 4 Cards Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Card 1: CTR & Feeder Rating */}
                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <span>⚡ Current Transformer Ratio (CTR)</span>
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                              Active Setting
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Primary/Secondary CTR</span>
                              <span className="text-lg font-mono font-extrabold text-blue-600 dark:text-blue-400">
                                {latestRecord?.ctr || 'Not Specified'}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Target Feeder</span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {latestRecord?.outgoingFeeder || selectedOutgoingFeederName || latestRecord?.incomingFeeder || 'All Feeders'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Card 2: Testing Officer Actions & Remarks */}
                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <span>👨‍💼 Tested By &amp; Remarks</span>
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {latestRecord?.date} {latestRecord?.time}
                            </span>
                          </div>
                          <div className="text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500 text-[11px]">Testing Officer:</span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {latestRecord?.officerName || 'Test Authority'} ({latestRecord?.role || 'JE Test'})
                              </span>
                            </div>
                            {latestRecord?.relayRemark && (
                              <div>
                                <span className="text-slate-500 text-[10px] block font-bold uppercase">Action Taken / Work Done:</span>
                                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 bg-white/60 dark:bg-black/30 p-2 rounded-lg border border-slate-200/60 dark:border-white/5">
                                  {latestRecord.relayRemark}
                                </p>
                              </div>
                            )}
                            {latestRecord?.supervisoryRemarks && (
                              <div>
                                <span className="text-emerald-600 dark:text-emerald-400 text-[10px] block font-bold uppercase">Supervisory Remarks:</span>
                                <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 p-2 rounded-lg border border-emerald-200 dark:border-emerald-900/40">
                                  {latestRecord.supervisoryRemarks}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card 3: Overcurrent (O/C) Protection */}
                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <span>⚡ Overcurrent Protection (O/C)</span>
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold">
                              O/C Parameters
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">I&gt; (Pickup)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.i_pickup || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">t&gt; (Delay)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.t_delay || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">I&gt;&gt; (Highset)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.i_highset || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">t&gt;&gt; (Delay)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.t_highset || '—'}</strong>
                            </div>
                          </div>
                        </div>

                        {/* Card 4: Earth Fault (E/F) Protection */}
                        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <span>🌍 Earth Fault Protection (E/F)</span>
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold">
                              E/F Parameters
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">Io&gt; (Pickup)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.io_pickup || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">to&gt; (Delay)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.to_delay || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">Io&gt;&gt; (Highset)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.io_highset || '—'}</strong>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-500 block">to&gt;&gt; (Delay)</span>
                              <strong className="text-sm text-slate-900 dark:text-white">{latestRecord?.to_highset || '—'}</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Historical Protection Log for this Feeder */}
                      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/10">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            Relay Protection Test History ({matchingRelayRecords.length} records)
                          </h4>
                        </div>

                        <div className="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                          <table className="w-full table-fixed border-collapse text-left text-xs">
                            <thead className="bg-slate-100 dark:bg-white/5 text-[11px] uppercase font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
                              <tr>
                                <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Feeder</th>
                                <th className="w-[15%] px-3 py-3">Tested By</th>
                                <th className="w-[30%] px-3 py-3">CTR, O/C &amp; E/F Settings</th>
                                <th className="w-[21%] px-3 py-3">Supervisory Remarks</th>
                                <th className="w-[12%] pl-3 pr-4 py-3 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-[11px]">
                              {matchingRelayRecords.map((r, i) => (
                                <tr key={i} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                                  <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                                    <div className="font-bold text-slate-900 dark:text-white leading-snug">
                                      {r.substation || '—'}
                                    </div>
                                    <div className="font-medium text-blue-600 dark:text-blue-400 break-words mt-0.5">
                                      {r.outgoingFeeder || r.incomingFeeder || '—'}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                      {r.date} {r.time}
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 align-top break-words whitespace-normal">
                                    <div className="font-semibold text-slate-900 dark:text-white">
                                      {r.officerName || 'Officer'}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-500">
                                      {r.role || '—'}
                                    </div>
                                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                                      {r.authority || 'TEST'}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 align-top break-words whitespace-normal font-mono leading-relaxed">
                                    <div>
                                      <span className="font-sans font-semibold text-slate-500">CTR:</span>{' '}
                                      <strong>{r.ctr || '—'}</strong>
                                    </div>
                                    <div>
                                      <span className="font-sans font-semibold text-slate-500">O/C:</span>{' '}
                                      {r.i_pickup || '—'} / {r.t_delay || '—'}
                                    </div>
                                    <div>
                                      <span className="font-sans font-semibold text-slate-500">E/F:</span>{' '}
                                      {r.io_pickup || '—'} / {r.to_delay || '—'}
                                    </div>
                                    {r.relayRemark && (
                                      <div className="font-sans text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2" title={r.relayRemark}>
                                        <strong>Action:</strong> {r.relayRemark}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 align-top break-words whitespace-normal text-emerald-700 dark:text-emerald-400" title={r.supervisoryRemarks}>
                                    <div className="line-clamp-3">
                                      {r.supervisoryRemarks || <span className="text-slate-400 italic">No remarks yet</span>}
                                    </div>
                                  </td>
                                  <td className="pl-3 pr-4 py-3 text-right align-top">
                                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                      Read-Only
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : !canFillRelaySetting ? (
              <div className="p-8 rounded-3xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-center max-w-xl mx-auto">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Direct Relay Setting Breaker submission is unavailable for this role.
                </p>
                {canAccessSirRelay && (
                  <button
                    onClick={() => setActiveTab('sir_relay')}
                    className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
                  >
                    Open &ldquo;SIR Relay&rdquo; Entry →
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-5 sm:p-8 shadow-xl max-w-7xl w-full mx-auto">
                {canAccessSirRelay && (
                  <div className="mb-6 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('sir_relay')}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50 transition flex items-center gap-1.5"
                      title="Switch to SIR Relay entry"
                    >
                      <span>⭐ Switch to SIR Relay →</span>
                    </button>
                  </div>
                )}

                {relaySuccessMsg && (
                  <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                    <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{relaySuccessMsg}</span>
                  </div>
                )}

                {relayErrorMsg && (
                  <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
                    {relayErrorMsg}
                  </div>
                )}

                <form onSubmit={(e) => handleRelaySubmit(e, false)} className="space-y-8">
                  {/* Cascading Feeder Selection */}
                  <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      1. Target Sub-Station, Feeder &amp; Entry Date
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {/* Date Dropdown */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Date (Datewise Sheet)
                        </label>
                        <select
                          value={relayDate}
                          onChange={(e) => {
                            setRelayDate(e.target.value);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select Date Sheet --</option>
                          {dailyDateOptions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Division */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Division
                        </label>
                        <select
                          value={relayDivision}
                          onChange={(e) => {
                            setRelayDivision(e.target.value);
                            setRelaySubDivision('');
                            setRelaySubstation('');
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select Division --</option>
                          {divisions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Sub-Division */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Sub-Division
                        </label>
                        <select
                          value={relaySubDivision}
                          disabled={!relayDivision}
                          onChange={(e) => {
                            setRelaySubDivision(e.target.value);
                            setRelaySubstation('');
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Sub-Division --</option>
                          {relaySubDivisions.map((sd) => (
                            <option key={sd} value={sd}>
                              {sd}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Substation */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Substation
                        </label>
                        <select
                          value={relaySubstation}
                          disabled={!relaySubDivision}
                          onChange={(e) => {
                            setRelaySubstation(e.target.value);
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Substation --</option>
                          {relaySubstations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Incoming Feeder */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Incoming Feeder
                        </label>
                        <select
                          value={relayIncomingFeeder}
                          disabled={!relaySubstation}
                          onChange={(e) => {
                            setRelayIncomingFeeder(e.target.value);
                            setRelayFeederId(null);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Incoming --</option>
                          {relayIncomingFeeders.map((inc) => (
                            <option key={inc} value={inc}>
                              {inc}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Outgoing Feeder */}
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Outgoing Feeder
                        </label>
                        <select
                          value={relayFeederId ?? ''}
                          disabled={!relayIncomingFeeder}
                          onChange={(e) => {
                            setRelayFeederId(e.target.value ? parseInt(e.target.value, 10) : null);
                            setSelectedFieldReading(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Outgoing Feeder --</option>
                          {relayAvailableFeeders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.outgoingFeeder} {f.meterNumber ? `(${f.meterNumber})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* STEP 2: SSO / TG2 DATEWISE SHEET ENTRIES (GATING STEP) */}
                  {relaySubstation && relayIncomingFeeder && relayFeederId !== null && (
                    <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                            <span>⚡</span>
                            <span>
                              2. Select SSO / TG2 Entry from Datewise Sheet ({relayDate})
                              {canBypassRelayFieldLock && (
                                <span className="ml-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 normal-case">
                                  (Optional for {user?.shortTitle})
                                </span>
                              )}
                            </span>
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {canBypassRelayFieldLock ? (
                              <>
                                Data for <strong>{currentRelayFeeder?.outgoingFeeder}</strong> fetched from sheet tab. You may optionally link a shift reading below, or enter relay protection settings directly.
                              </>
                            ) : (
                              <>
                                Data for <strong>{currentRelayFeeder?.outgoingFeeder}</strong> fetched from sheet tab. You must select an entry to unlock protection settings.
                              </>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (currentRelayFeeder?.outgoingFeeder) {
                              loadRelayFieldReadings(relayDate, relaySubstation, relayIncomingFeeder, currentRelayFeeder.outgoingFeeder);
                            }
                          }}
                          disabled={isLoadingFieldReadings}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5 shrink-0"
                        >
                          <span className={isLoadingFieldReadings ? 'animate-spin' : ''}>🔄</span>
                          <span>Re-check Sheet</span>
                        </button>
                      </div>

                      {isLoadingFieldReadings ? (
                        <div className="p-8 text-center bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 rounded-2xl">
                          <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Fetching SSO / TG2 entries from sheet for <strong>{relayDate}</strong>...
                          </p>
                        </div>
                      ) : relayFieldReadings.length === 0 ? (
                        <div className="p-6 text-center bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2">
                          <span className="text-2xl block">⚠️</span>
                          <h4 className="text-sm font-bold text-amber-700 dark:text-amber-400">
                            No SSO / TG2 Entries Found on Date "{relayDate}" for this Feeder
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                            {canBypassRelayFieldLock
                              ? 'No SSO / TG2 reading is logged yet for this date. You can fill the relay settings directly below.'
                              : 'Select an SSO / TG2 reading for this date above before filling relay settings.'}
                          </p>
                          <div className="pt-2 flex justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => loadRelayFieldReadings(relayDate, relaySubstation, relayIncomingFeeder)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-300 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/20 text-slate-700 dark:text-slate-300 font-medium"
                            >
                              🔍 Show all entries on this Incomer
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {selectedFieldReading ? (
                            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm">✓</span>
                                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
                                    Selected SSO / TG2 Reading
                                  </span>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-200 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-mono">
                                    {selectedFieldReading.time || 'Logged'}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-700 dark:text-slate-300 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                  <span>Logged by: <strong>{selectedFieldReading.clerkName || 'Field Operator'}</strong></span>
                                  <span>• Meter: <span className="font-mono">{selectedFieldReading.meterNumber || 'N/A'}</span></span>
                                  <span className="font-mono">Vr: {selectedFieldReading.vr || '-'}V, Vy: {selectedFieldReading.vy || '-'}V, Vb: {selectedFieldReading.vb || '-'}V</span>
                                  <span className="font-mono">Ir: {selectedFieldReading.ir || '-'}A, Iy: {selectedFieldReading.iy || '-'}A, Ib: {selectedFieldReading.ib || '-'}A</span>
                                </div>
                                {selectedFieldReading.sir && (
                                  <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 italic">
                                    Field SIR: &ldquo;{selectedFieldReading.sir}&rdquo;
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedFieldReading(null);
                                  setIncludeViInRelay(false);
                                  setRelayVr('');
                                  setRelayVy('');
                                  setRelayVb('');
                                  setRelayIr('');
                                  setRelayIy('');
                                  setRelayIb('');
                                }}
                                className="text-xs px-3 py-1.5 rounded-xl border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 font-semibold transition-colors shrink-0"
                              >
                                🔄 Change Entry
                              </button>
                            </div>
                          ) : (
                            <div>
                              <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  Click the desired SSO / TG2 reading below to unlock relay protection settings:
                                </span>
                                <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                                  {relayFieldReadings.length} {relayFieldReadings.length === 1 ? 'entry' : 'entries'} found
                                </span>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                                {relayFieldReadings.map((r) => {
                                  const isSelected = selectedFieldReading?.id === r.id;
                                  return (
                                    <div
                                      key={r.id}
                                      onClick={() => {
                                        setSelectedFieldReading(r);
                                        setRelayVr(r.vr || '');
                                        setRelayVy(r.vy || '');
                                        setRelayVb(r.vb || '');
                                        setRelayIr(r.ir || '');
                                        setRelayIy(r.iy || '');
                                        setRelayIb(r.ib || '');
                                        setIncludeViInRelay(true);
                                        if (r.sir) {
                                          setRelayOfficerSir(`Verified (${r.clerkName || 'SSO/TG2'}): ${r.sir}`);
                                        }
                                      }}
                                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                                        isSelected
                                          ? 'bg-cyan-500/15 border-cyan-500 ring-2 ring-cyan-500 shadow-md'
                                          : 'bg-white dark:bg-black/30 border-slate-200 dark:border-white/10 hover:border-cyan-400 hover:shadow-sm'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                                          {r.outgoingFeeder}
                                        </span>
                                        <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                                          {r.time || 'Shift Entry'}
                                        </span>
                                      </div>
                                      <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                                        <span>By: <strong className="text-slate-700 dark:text-slate-300">{r.clerkName || 'SSO/TG2'}</strong></span>
                                        <span>• Date: {r.date}</span>
                                        {r.meterNumber && <span>• Meter: <span className="font-mono">{r.meterNumber}</span></span>}
                                      </div>
                                      <div className="mt-2 font-mono text-[10px] bg-slate-100 dark:bg-white/5 p-2 rounded-xl text-slate-700 dark:text-slate-300 flex justify-between">
                                        <span>V: {r.vr || '-'}/{r.vy || '-'}/{r.vb || '-'} V</span>
                                        <span>I: {r.ir || '-'}/{r.iy || '-'}/{r.ib || '-'} A</span>
                                      </div>
                                      {r.sir && (
                                        <div className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400 italic">
                                          Field SIR: &ldquo;{r.sir}&rdquo;
                                        </div>
                                      )}
                                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/5 flex justify-end">
                                        <span className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
                                          👉 Choose this SSO/TG2 Entry &rarr;
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 3: RELAY PROTECTION SETTINGS */}
                  {!selectedFieldReading && !canBypassRelayFieldLock ? (
                    <div className="p-8 rounded-2xl bg-slate-100/70 dark:bg-white/[0.02] border border-dashed border-slate-300 dark:border-white/10 text-center space-y-2">
                      <span className="text-3xl block">🔒</span>
                      <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        Select SSO / TG2 Reading Above
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Choose an SSO / TG2 entry above to unlock <strong>CTR, Overcurrent (O/C), Earth Fault (E/F), and Relay Remark</strong>.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* 3. Primary CT Ratio */}
                      <div className="p-5 rounded-2xl bg-cyan-500/5 border border-cyan-500/20">
                        <label className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400 block mb-1">
                          Current Transformer Ratio (CTR)
                        </label>
                        <input
                          type="text"
                          value={relayCtr}
                          onChange={(e) => setRelayCtr(e.target.value)}
                          placeholder="e.g. 200/5, 400/5, 600/5, 800/1"
                          required
                          className="w-full sm:w-1/2 bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>

                      {/* 4. Overcurrent (O/C) Protection Parameters */}
                      <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-cyan-500"></span>
                          Overcurrent (O/C) Protection Settings
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">I&gt; (Pickup)</label>
                            <input
                              type="text"
                              required
                              value={relayIPickup}
                              onChange={(e) => setRelayIPickup(e.target.value)}
                              placeholder="e.g. 1.0"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">t&gt; (Time Delay)</label>
                            <input
                              type="text"
                              required
                              value={relayTDelay}
                              onChange={(e) => setRelayTDelay(e.target.value)}
                              placeholder="e.g. 0.2s"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">I&gt;&gt; (Highset)</label>
                            <input
                              type="text"
                              value={relayIHighset}
                              onChange={(e) => setRelayIHighset(e.target.value)}
                              placeholder="e.g. 5.0"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">t&gt;&gt; (Highset Time)</label>
                            <input
                              type="text"
                              value={relayTHighset}
                              onChange={(e) => setRelayTHighset(e.target.value)}
                              placeholder="e.g. 0.05s"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 5. Earth Fault (E/F) Protection Parameters */}
                      <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                          Earth Fault (E/F) Protection Settings
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">Io&gt; (Pickup)</label>
                            <input
                              type="text"
                              required
                              value={relayIoPickup}
                              onChange={(e) => setRelayIoPickup(e.target.value)}
                              placeholder="e.g. 0.2"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">to&gt; (Time Delay)</label>
                            <input
                              type="text"
                              required
                              value={relayToDelay}
                              onChange={(e) => setRelayToDelay(e.target.value)}
                              placeholder="e.g. 0.2s"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">Io&gt;&gt; (Highset)</label>
                            <input
                              type="text"
                              value={relayIoHighset}
                              onChange={(e) => setRelayIoHighset(e.target.value)}
                              placeholder="e.g. 2.0"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">to&gt;&gt; (Highset Time)</label>
                            <input
                              type="text"
                              value={relayToHighset}
                              onChange={(e) => setRelayToHighset(e.target.value)}
                              placeholder="e.g. 0.05s"
                              className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 6. Remarks */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                            Relay Remark
                          </label>
                          <input
                            type="text"
                            value={relayRemark}
                            onChange={(e) => setRelayRemark(e.target.value)}
                            placeholder="e.g. Relay tested healthy, CT secondary checked"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                            Officer SIR / Status
                          </label>
                          <input
                            type="text"
                            value={relayOfficerSir}
                            onChange={(e) => setRelayOfficerSir(e.target.value)}
                            placeholder="e.g. Normal, Feeder on full load, Verified"
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
                        <button
                          type="submit"
                          disabled={isRelaySubmitting || relayFeederId === null}
                          className="bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-8 py-3.5 rounded-xl transition-all shadow-[0_0_20px_rgba(6,182,212,0.3)] disabled:opacity-50 text-sm flex items-center gap-2"
                        >
                          {isRelaySubmitting ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                              <span>Saving Relay Settings...</span>
                            </>
                          ) : (
                            <span>
                              {selectedFieldReading
                                ? 'Save Relay Settings with Selected SSO/TG2 Reading'
                                : 'Save Relay Protection Settings'}
                            </span>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </form>
                <RelayProtectionRegister
                  allRecords={relayProtectionRecords}
                  filteredRecords={displayedRelayRecords}
                  isLoading={isLoadingRelayProtectionRecords}
                  masterData={masterData}
                  division={relayRegDivision}
                  onDivisionChange={setRelayRegDivision}
                  subDivision={relayRegSubDivision}
                  onSubDivisionChange={setRelayRegSubDivision}
                  substation={relayRegSubstation}
                  onSubstationChange={setRelayRegSubstation}
                  loggedBy={relayRegLoggedBy}
                  onLoggedByChange={setRelayRegLoggedBy}
                  dateMode={relayDateMode}
                  onDateModeChange={setRelayDateMode}
                  singleDate={relaySingleDate}
                  onSingleDateChange={setRelaySingleDate}
                  fromDate={relayFromDate}
                  onFromDateChange={setRelayFromDate}
                  toDate={relayToDate}
                  onToDateChange={setRelayToDate}
                  canExportExcel={canExportExcel(user?.role, user?.authority)}
                  onRefresh={() => loadRelayProtectionRecords()}
                  onOpenPdfModal={() => openExportModal('RELAY', relayActiveCriteria)}
                  onPrintPreview={() =>
                    openPrintReport(
                      'RELAY',
                      displayedRelayRecords,
                      'UPPCL SIR Relay & Protection Settings Register',
                      relayActiveCriteria
                    )
                  }
                  onExportExcel={() =>
                    handleExportExcel('RELAY', displayedRelayRecords, {
                      substation: relayRegSubstation !== 'ALL' ? relayRegSubstation : relaySubstation || 'All Substations',
                      division: relayRegDivision !== 'ALL' ? relayRegDivision : relayDivision,
                      datePeriod: relayActivePeriodLabel,
                      loggedBy: relayRegLoggedBy !== 'ALL' ? relayRegLoggedBy : undefined,
                    })
                  }
                  onInspectRecord={(rec) => {
                    setSirModalRecord(rec);
                    setSirModalOfficerSir(rec.officerSir || '');
                    setSirModalRemark('');
                    setSirModalFeedback(null);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 3: "SIR RELAY" (STANDALONE ENTRY - V/I LEFT BLANK) */}
        {activeTab === 'sir_relay' && (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="⭐"
              title="SIR Relay Entry"
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle='Log direct relay protection & SIR entries to "RELAY PROTECTION SHEET".'
              onBack={() => setActiveTab('dashboard')}
              onDownloadPdf={
                user?.authority !== 'DISTRIBUTION' && canAccessSirRelay
                  ? () => openExportModal('RELAY', relayActiveCriteria)
                  : undefined
              }
              pdfDisabled={relayProtectionRecords.length === 0}
              pdfTitle="Filter and download SIR Relay PDF Report"
              showExcel={user?.authority !== 'DISTRIBUTION' && canAccessSirRelay && canExportExcel(user?.role, user?.authority)}
              onExportExcel={() =>
                handleExportExcel('RELAY', displayedRelayRecords, {
                  substation: relayRegSubstation !== 'ALL' ? relayRegSubstation : relaySubstation || 'All Substations',
                  division: relayRegDivision !== 'ALL' ? relayRegDivision : relayDivision,
                  datePeriod: relayActivePeriodLabel,
                  loggedBy: relayRegLoggedBy !== 'ALL' ? relayRegLoggedBy : undefined,
                })
              }
              excelDisabled={displayedRelayRecords.length === 0}
              onPrintPreview={
                user?.authority !== 'DISTRIBUTION' && canAccessSirRelay
                  ? () =>
                      openPrintReport(
                        'RELAY',
                        displayedRelayRecords,
                        'UPPCL SIR Relay & Protection Settings Register',
                        relayActiveCriteria
                      )
                  : undefined
              }
              printDisabled={displayedRelayRecords.length === 0}
            />

            {user?.authority === 'DISTRIBUTION' ? (
              <div className="p-8 rounded-3xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-center max-w-xl mx-auto space-y-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('relay')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow transition-all"
                >
                  Open Relay Settings Register →
                </button>
              </div>
            ) : !canAccessSirRelay ? (
              <div className="p-8 rounded-3xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-center max-w-xl mx-auto">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  SIR Relay entry is unavailable for this account.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-5 sm:p-8 shadow-xl max-w-7xl w-full mx-auto">
                {canFillRelaySetting && (
                  <div className="mb-6 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('relay')}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-900/30 dark:hover:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-700/50 transition flex items-center gap-1.5"
                      title="Switch to Relay Setting Breaker"
                    >
                      <span>🛡️ Switch to Relay Setting Breaker →</span>
                    </button>
                  </div>
                )}

                {relaySuccessMsg && (
                  <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                    <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{relaySuccessMsg}</span>
                  </div>
                )}

                {relayErrorMsg && (
                  <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
                    {relayErrorMsg}
                  </div>
                )}

                <form onSubmit={(e) => handleRelaySubmit(e, true)} className="space-y-8">
                  {/* Cascading Feeder Selection */}
                  <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      1. Target Sub-Station & Feeder
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Division
                        </label>
                        <select
                          value={relayDivision}
                          onChange={(e) => {
                            setRelayDivision(e.target.value);
                            setRelaySubDivision('');
                            setRelaySubstation('');
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                        >
                          <option value="">-- Select Division --</option>
                          {divisions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Sub-Division
                        </label>
                        <select
                          value={relaySubDivision}
                          disabled={!relayDivision}
                          onChange={(e) => {
                            setRelaySubDivision(e.target.value);
                            setRelaySubstation('');
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Sub-Division --</option>
                          {relaySubDivisions.map((sd) => (
                            <option key={sd} value={sd}>
                              {sd}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Substation
                        </label>
                        <select
                          value={relaySubstation}
                          disabled={!relaySubDivision}
                          onChange={(e) => {
                            setRelaySubstation(e.target.value);
                            setRelayIncomingFeeder('');
                            setRelayFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Substation --</option>
                          {relaySubstations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          Incoming Feeder
                        </label>
                        <select
                          value={relayIncomingFeeder}
                          disabled={!relaySubstation}
                          onChange={(e) => {
                            setRelayIncomingFeeder(e.target.value);
                            setRelayFeederId(null);
                          }}
                          required
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                        >
                          <option value="">-- Select Incoming --</option>
                          {relayIncomingFeeders.map((inc) => (
                            <option key={inc} value={inc}>
                              {inc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {relayIncomingFeeder && (
                      <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-3">
                        {/* Option A: Available Field Readings from daily logs (by JMT, JE, SSO) */}
                        {isLoadingFieldReadings ? (
                          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 flex items-center gap-2 text-xs text-slate-500">
                            <div className="w-3.5 h-3.5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                            <span>Checking for field entries by JMT / JE / SSO on {relayIncomingFeeder}...</span>
                          </div>
                        ) : relayFieldReadings.length > 0 ? (
                          <div className="p-3.5 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                                <span>⚡</span>
                                <span>Available Field Readings on {relayIncomingFeeder} (by JMT / JE / SSO)</span>
                              </label>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 font-medium">
                                {relayFieldReadings.length} {relayFieldReadings.length === 1 ? 'Reading Available' : 'Readings Available'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Click a field entry to select the feeder and perform Officer SIR (V/I will remain unlinked in sheet):
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                              {relayFieldReadings.map((r) => {
                                const isSelected = selectedFieldReading?.id === r.id;
                                return (
                                  <div
                                    key={r.id}
                                    onClick={() => {
                                      setSelectedFieldReading(r);
                                      const matched = relayAvailableFeeders.find(
                                        (f) =>
                                          f.outgoingFeeder.toLowerCase().trim() === r.outgoingFeeder.toLowerCase().trim() ||
                                          f.outgoingFeeder.toLowerCase().includes(r.outgoingFeeder.toLowerCase()) ||
                                          r.outgoingFeeder.toLowerCase().includes(f.outgoingFeeder.toLowerCase())
                                      );
                                      if (matched) {
                                        setRelayFeederId(matched.id);
                                      }
                                      if (r.sir) {
                                        setRelayOfficerSir(`Inspected (${r.clerkName || 'Field'}): ${r.sir}`);
                                      }
                                    }}
                                    className={`p-3 rounded-xl border cursor-pointer transition-all text-xs ${
                                      isSelected
                                        ? 'bg-indigo-500/15 border-indigo-500 shadow-sm'
                                        : 'bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/10 hover:border-indigo-400'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                                      <span>{r.outgoingFeeder}</span>
                                      {isSelected && <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">✓ Selected</span>}
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span>Logged by: <strong className="text-slate-700 dark:text-slate-300">{r.clerkName || 'Field Staff'}</strong></span>
                                      <span>• {r.date} {r.time}</span>
                                      {r.meterNumber && <span>• Meter: <span className="font-mono">{r.meterNumber}</span></span>}
                                    </div>
                                    {r.sir && (
                                      <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 italic">
                                        Field SIR: &ldquo;{r.sir}&rdquo;
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        {/* Direct Outgoing Feeder Selector */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                            {selectedFieldReading ? 'Selected Outgoing Feeder (or change manually):' : 'Select Outgoing Feeder:'}
                          </label>
                          <select
                            value={relayFeederId ?? ''}
                            onChange={(e) => {
                              setRelayFeederId(e.target.value ? parseInt(e.target.value, 10) : null);
                              setSelectedFieldReading(null);
                            }}
                            required
                            className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm"
                          >
                            <option value="">-- Select Outgoing Feeder --</option>
                            {relayAvailableFeeders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.outgoingFeeder} {f.meterNumber ? `(Meter: ${f.meterNumber})` : ''} [{f.feederNature || 'Normal'}]
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Primary CTR */}
                  <div className="p-5 rounded-2xl bg-indigo-500/5 border border-indigo-500/20">
                    <label className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block mb-1">
                      Current Transformer Ratio (CTR)
                    </label>
                    <input
                      type="text"
                      value={relayCtr}
                      onChange={(e) => setRelayCtr(e.target.value)}
                      placeholder="e.g. 200/5, 400/5, 800/1"
                      required
                      className="w-full sm:w-1/2 bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>

                  {/* Overcurrent (O/C) Protection */}
                  <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                      Overcurrent (O/C) Protection Settings
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">I&gt; (Pickup)</label>
                        <input
                          type="text"
                          required
                          value={relayIPickup}
                          onChange={(e) => setRelayIPickup(e.target.value)}
                          placeholder="e.g. 1.0"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">t&gt; (Time Delay)</label>
                        <input
                          type="text"
                          required
                          value={relayTDelay}
                          onChange={(e) => setRelayTDelay(e.target.value)}
                          placeholder="e.g. 0.2s"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">I&gt;&gt; (Highset)</label>
                        <input
                          type="text"
                          value={relayIHighset}
                          onChange={(e) => setRelayIHighset(e.target.value)}
                          placeholder="e.g. 5.0"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">t&gt;&gt; (Highset Time)</label>
                        <input
                          type="text"
                          value={relayTHighset}
                          onChange={(e) => setRelayTHighset(e.target.value)}
                          placeholder="e.g. 0.05s"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Earth Fault (E/F) Protection */}
                  <div className="p-5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                      Earth Fault (E/F) Protection Settings
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">Io&gt; (Pickup)</label>
                        <input
                          type="text"
                          required
                          value={relayIoPickup}
                          onChange={(e) => setRelayIoPickup(e.target.value)}
                          placeholder="e.g. 0.2"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">to&gt; (Time Delay)</label>
                        <input
                          type="text"
                          required
                          value={relayToDelay}
                          onChange={(e) => setRelayToDelay(e.target.value)}
                          placeholder="e.g. 0.2s"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">Io&gt;&gt; (Highset)</label>
                        <input
                          type="text"
                          value={relayIoHighset}
                          onChange={(e) => setRelayIoHighset(e.target.value)}
                          placeholder="e.g. 2.0"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">to&gt;&gt; (Highset Time)</label>
                        <input
                          type="text"
                          value={relayToHighset}
                          onChange={(e) => setRelayToHighset(e.target.value)}
                          placeholder="e.g. 0.05s"
                          className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Remarks */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                        Relay Protection Remark
                      </label>
                      <input
                        type="text"
                        value={relayRemark}
                        onChange={(e) => setRelayRemark(e.target.value)}
                        placeholder="e.g. Standalone relay verified by SDO/AE"
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                        Officer SIR / Inspection Status
                      </label>
                      <input
                        type="text"
                        value={relayOfficerSir}
                        onChange={(e) => setRelayOfficerSir(e.target.value)}
                        placeholder="e.g. Approved, Feeder commissioned"
                        className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
                    <button
                      type="submit"
                      disabled={isRelaySubmitting || relayFeederId === null}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-8 py-3.5 rounded-xl transition-all shadow-[0_0_20px_rgba(99,102,241,0.3)] disabled:opacity-50 text-sm flex items-center gap-2"
                    >
                      {isRelaySubmitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>Submitting "SIR Relay" Entry...</span>
                        </>
                      ) : (
                        <span>Save "SIR Relay" to Sheet (V/I Blank)</span>
                      )}
                    </button>
                  </div>
                </form>
                <RelayProtectionRegister
                  allRecords={relayProtectionRecords}
                  filteredRecords={displayedRelayRecords}
                  isLoading={isLoadingRelayProtectionRecords}
                  masterData={masterData}
                  division={relayRegDivision}
                  onDivisionChange={setRelayRegDivision}
                  subDivision={relayRegSubDivision}
                  onSubDivisionChange={setRelayRegSubDivision}
                  substation={relayRegSubstation}
                  onSubstationChange={setRelayRegSubstation}
                  loggedBy={relayRegLoggedBy}
                  onLoggedByChange={setRelayRegLoggedBy}
                  dateMode={relayDateMode}
                  onDateModeChange={setRelayDateMode}
                  singleDate={relaySingleDate}
                  onSingleDateChange={setRelaySingleDate}
                  fromDate={relayFromDate}
                  onFromDateChange={setRelayFromDate}
                  toDate={relayToDate}
                  onToDateChange={setRelayToDate}
                  canExportExcel={canExportExcel(user?.role, user?.authority)}
                  onRefresh={() => loadRelayProtectionRecords()}
                  onOpenPdfModal={() => openExportModal('RELAY', relayActiveCriteria)}
                  onPrintPreview={() =>
                    openPrintReport(
                      'RELAY',
                      displayedRelayRecords,
                      'UPPCL SIR Relay & Protection Settings Register',
                      relayActiveCriteria
                    )
                  }
                  onExportExcel={() =>
                    handleExportExcel('RELAY', displayedRelayRecords, {
                      substation: relayRegSubstation !== 'ALL' ? relayRegSubstation : relaySubstation || 'All Substations',
                      division: relayRegDivision !== 'ALL' ? relayRegDivision : relayDivision,
                      datePeriod: relayActivePeriodLabel,
                      loggedBy: relayRegLoggedBy !== 'ALL' ? relayRegLoggedBy : undefined,
                    })
                  }
                  onInspectRecord={(rec) => {
                    setSirModalRecord(rec);
                    setSirModalOfficerSir(rec.officerSir || '');
                    setSirModalRemark('');
                    setSirModalFeedback(null);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 4: BREAKER MAINTENANCE SHEET */}
        {activeTab === 'breaker_maint' && (() => {
          const isDistDefect = isDistributionDefectOnly(user?.role, user?.authority);
          const canResolveTickets = canResolveDefectTicket(user?.role, user?.authority);
          const canFinalClose = canFinalCloseTicket(user?.role, user?.authority);
          const openBreakerTickets = bmRecords.filter(
            (r) => isTicketActive(r.ticketStatus)
          );

          return (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="🔧"
              title="Breaker Maintenance Hub"
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle="Field defect logging, material requisition, and rectification actions."
              onBack={() => setActiveTab('dashboard')}
              onDownloadPdf={() => openExportModal('BREAKER', bmActiveCriteria)}
              pdfDisabled={bmRecords.length === 0}
              pdfTitle="Generate and download filtered official UPPCL Breaker Maintenance PDF"
              showExcel={canExportExcel(user?.role, user?.authority)}
              onExportExcel={() =>
                handleExportExcel('BREAKER', displayedBmRecords, {
                  substation: bmSubstation || 'ALL SUB-STATIONS',
                  division: bmDivision || undefined,
                  subDivision: bmSubDivision || undefined,
                  voltageLevel: bmVoltageLevel || undefined,
                  datePeriod: bmActivePeriodLabel,
                })
              }
              excelDisabled={displayedBmRecords.length === 0}
              excelTitle="Export displayed Breaker Maintenance records to Excel (.xlsx)"
              onPrintPreview={() =>
                openPrintReport(
                  'BREAKER',
                  displayedBmRecords,
                  `UPPCL Breaker Maintenance Register${bmSubstation ? ` - ${bmSubstation}` : ''}`,
                  bmActiveCriteria
                )
              }
              printDisabled={displayedBmRecords.length === 0}
            />

            {/* Test Authority: Open & Pending Defect Tickets Queue (All Authorities) */}
            {canResolveTickets && (
              <div className="p-5 sm:p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-amber-500/20 text-amber-500 text-lg">📬</span>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-300">
                        Open &amp; Pending Defect Tickets (All Authorities)
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Open and pending breaker defect tickets raised across Distribution and Test authorities.
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {openBreakerTickets.length} Open Ticket{openBreakerTickets.length === 1 ? '' : 's'}
                  </span>
                </div>

                {openBreakerTickets.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white/40 dark:bg-black/20 border border-amber-500/20 text-center text-xs text-slate-600 dark:text-slate-400">
                    ✓ No open or pending defect tickets.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {openBreakerTickets.map((tkt) => (
                      <div
                        key={tkt.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-500/30 shadow-sm flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                                {resolveRecordTicketId(tkt)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                                  tkt.ticketStatus?.includes('CLOSED')
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                    : tkt.ticketStatus?.includes('ON HOLD')
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                                    : tkt.ticketStatus?.includes('AWAITING')
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                }`}
                              >
                                {tkt.ticketStatus || 'OPEN'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {tkt.date} {tkt.time}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            📍 {tkt.substation} • {tkt.feederName || tkt.outgoingFeeder || tkt.incomingFeeder} ({tkt.voltageLevel || '11KV'})
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                            <div>
                              <strong className="text-amber-600 dark:text-amber-400 text-[10px] uppercase block">
                                Defect Identified:
                              </strong>
                              {tkt.defect}
                            </div>
                            {tkt.materialRequired && (
                              <div className="text-[11px] text-sky-400 pt-1 border-t border-white/5">
                                <strong>Material Req:</strong> {tkt.materialRequired}
                              </div>
                            )}
                            {tkt.actionTaken && (
                              <div className="text-[11px] text-emerald-400">
                                <strong>Action Taken:</strong> {tkt.actionTaken}
                              </div>
                            )}
                            {tkt.jeRemark && (
                              <div className="text-[11px] text-purple-300 italic">
                                <strong>JE (Test) Remark:</strong> {tkt.jeRemark}
                              </div>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span>
                              Reported by:{' '}
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {tkt.defectReportedBy || tkt.officerName}
                              </span>
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
                                tkt.authority === 'TEST'
                                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                                  : tkt.authority === 'ADMIN'
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {tkt.authority || 'DISTRIBUTION'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setResolveModalTicket({
                                rowIndex: tkt.rowIndex,
                                ticketId: resolveRecordTicketId(tkt),
                                module: 'BREAKER',
                                substation: tkt.substation,
                                equipmentName: tkt.feederName || tkt.outgoingFeeder || tkt.incomingFeeder,
                                voltageLevel: tkt.voltageLevel,
                                defect: tkt.defect,
                                reportedBy: tkt.defectReportedBy || tkt.officerName,
                                reportedByAuthority: tkt.authority,
                                date: tkt.date,
                                time: tkt.time,
                                ticketStatus: tkt.ticketStatus,
                                materialRequired: tkt.materialRequired,
                                actionTaken: tkt.actionTaken,
                                actionTakenBy: tkt.actionTakenBy,
                                jeRemark: tkt.jeRemark,
                                supervisionRemark: tkt.supervisoryRemarks,
                                remarkGivenBy: tkt.remarkGivenBy,
                                closedBy: tkt.closedBy,
                              });
                              setIsResolveModalOpen(true);
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white shadow transition-all flex items-center gap-1.5 ${
                              canFinalClose && tkt.ticketStatus === 'TICKET ON HOLD'
                                ? 'bg-purple-600 hover:bg-purple-500'
                                : tkt.ticketStatus === 'AWAITING MATERIAL'
                                ? 'bg-sky-600 hover:bg-sky-500'
                                : 'bg-blue-600 hover:bg-blue-500'
                            }`}
                          >
                            <span>{canFinalClose && tkt.ticketStatus === 'TICKET ON HOLD' ? '⚖️ Review & Final Close' : '🛠️ Work on Ticket'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {canFillBreakerProblem && (
              <>
                {bmSuccessMsg && (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                    <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{bmSuccessMsg}</span>
                  </div>
                )}

                {bmErrorMsg && (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
                    {bmErrorMsg}
                  </div>
                )}

                <form onSubmit={handleBreakerSubmit} className="space-y-6">
                  {/* Step Card 1: Sub-Station & Voltage Hierarchy */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        01
                      </span>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Sub-Station &amp; Voltage Hierarchy
                      </h3>
                    </div>

                    {/* 4-column clean grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                          Division
                        </label>
                        <select
                          value={bmDivision}
                          onChange={(e) => {
                            setBmDivision(e.target.value);
                            setBmSubDivision('');
                            setBmSubstation('');
                            setBmIncomingFeeder('');
                            setBmOutgoingFeeder('');
                            setBmFeederName('');
                          }}
                          required
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none"
                        >
                          <option value="">-- Select Division --</option>
                          {divisions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                          Sub-division
                        </label>
                        <select
                          value={bmSubDivision}
                          disabled={!bmDivision}
                          onChange={(e) => {
                            setBmSubDivision(e.target.value);
                            setBmSubstation('');
                            setBmIncomingFeeder('');
                            setBmOutgoingFeeder('');
                            setBmFeederName('');
                          }}
                          required
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                        >
                          <option value="">-- Select Sub-Division --</option>
                          {bmSubDivisions.map((sd) => (
                            <option key={sd} value={sd}>
                              {sd}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                          Substation
                        </label>
                        <select
                          value={bmSubstation}
                          disabled={!bmSubDivision}
                          onChange={(e) => {
                            setBmSubstation(e.target.value);
                            setBmIncomingFeeder('');
                            setBmOutgoingFeeder('');
                            setBmFeederName('');
                          }}
                          required
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                        >
                          <option value="">-- Select Substation --</option>
                          {bmSubstations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                          Voltage level
                        </label>
                        <select
                          value={bmVoltageLevel}
                          onChange={(e) => {
                            const val = e.target.value as '33KV' | '11KV';
                            setBmVoltageLevel(val);
                            if (val === '33KV') {
                              setBmOutgoingFeeder('');
                              if (bmIncomingFeeder) setBmFeederName(bmIncomingFeeder);
                            } else {
                              setBmFeederName('');
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-white transition-all outline-none"
                        >
                          <option value="11KV">11kV (Distribution Feeders)</option>
                          <option value="33KV">33kV (Incoming / Transmission)</option>
                        </select>
                      </div>
                    </div>

                    {/* Feeders selection with 33kV smooth collapse */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div>
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                          Incoming feeder
                        </label>
                        <select
                          value={bmIncomingFeeder}
                          disabled={!bmSubstation}
                          onChange={(e) => {
                            setBmIncomingFeeder(e.target.value);
                            setBmOutgoingFeeder('');
                            if (bmVoltageLevel === '33KV') {
                              setBmFeederName(e.target.value);
                            }
                          }}
                          required
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                        >
                          <option value="">-- Select Incoming Feeder --</option>
                          {bmIncomingFeeders.map((inc) => (
                            <option key={inc} value={inc}>
                              {inc}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* CONDITIONAL COLLAPSIBLE LOGIC: If 33KV, smoothly collapse Outgoing Feeder */}
                      {bmVoltageLevel === '11KV' ? (
                        <div className="transition-all duration-300 ease-in-out">
                          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                            Outgoing feeder <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={bmOutgoingFeeder}
                            disabled={!bmIncomingFeeder}
                            onChange={(e) => {
                              setBmOutgoingFeeder(e.target.value);
                              setBmFeederName(e.target.value);
                            }}
                            required
                            className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                          >
                            <option value="">-- Select Outgoing Feeder --</option>
                            {bmOutgoingFeeders.map((out) => (
                              <option key={out} value={out}>
                                {out}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="flex items-center px-4 py-2 rounded-xl bg-slate-100/70 dark:bg-slate-950/40 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          <span className="text-sm mr-2 text-blue-500">ℹ️</span>
                          <span>Outgoing feeder omitted for 33kV incoming circuit breaker.</span>
                        </div>
                      )}
                    </div>

                    {/* Feeder Name Input */}
                    <div className="pt-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                        Feeder name (Report heading)
                      </label>
                      <input
                        type="text"
                        value={bmFeederName}
                        onChange={(e) => setBmFeederName(e.target.value)}
                        placeholder={bmVoltageLevel === '33KV' ? bmIncomingFeeder || '33kV Feeder Name' : bmOutgoingFeeder || 'Feeder Name'}
                        required
                        className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>

                  {/* Step Card 2: Defect, Material Required, and Action Taken */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        02
                      </span>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Maintenance &amp; Rectification Details
                      </h3>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                          Defect / Shortcoming / Problem identified <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={bmDefect}
                          onChange={(e) => setBmDefect(e.target.value)}
                          placeholder="e.g. Breaker tripping on high earth leakage. Contact resistance high on Y-phase."
                          className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                      </div>

                      {isDistDefect ? (
                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                          <span className="text-base shrink-0">🔒</span>
                          <div className="leading-relaxed">
                            <p className="font-semibold text-amber-900 dark:text-amber-200">
                              Distribution Authority Defect Logging
                            </p>
                            <p className="text-[11px] text-amber-700 dark:text-amber-300/80 mt-0.5">
                              Submitting this entry raises an official Defect Ticket (<span className="font-mono font-medium">TKT-[YYYYMMDD]-[SUBSTATION]-[AUTO_INCREMENT]</span>) with status <strong>OPEN</strong>. Material specifications and rectification actions are completed by Test Authority (JE/AE Test).
                            </p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                              Material required for maintenance
                            </label>
                            <input
                              type="text"
                              value={bmMaterialRequired}
                              onChange={(e) => setBmMaterialRequired(e.target.value)}
                              placeholder="e.g. SF6 Gas cylinder, CTC cleaning solvent, 1 set Tulip contacts"
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                              Action taken / Work done
                            </label>
                            <textarea
                              rows={3}
                              value={bmActionTaken}
                              onChange={(e) => setBmActionTaken(e.target.value)}
                              placeholder="e.g. Mechanism overhauled, contacts cleaned, SF6 gas topped up to 5.5 bar, breaker tested and charged."
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={isBmSubmitting || !bmDivision || !bmSubstation || (bmVoltageLevel === '11KV' && !bmOutgoingFeeder)}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-8 py-3 rounded-xl transition-all shadow-md disabled:opacity-50 text-xs sm:text-sm flex items-center gap-2"
                    >
                      {isBmSubmitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>{isDistDefect ? 'Raising Defect Ticket...' : 'Recording to Sheet...'}</span>
                        </>
                      ) : isDistDefect ? (
                        <span>📢 Raise Defect Ticket (Distribution)</span>
                      ) : (
                        <span>Save to "BREAKER MAINTENANCE" Sheet</span>
                      )}
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* Logged Breaker Maintenance Register Table */}
            <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    📋 Logged Breaker Maintenance Register
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live records from Google Sheets tab: "BREAKER MAINTENANCE SHEET".
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={loadBreakerRecords}
                    disabled={isLoadingBmRecords}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  >
                    <span>🔄 Refresh</span>
                  </button>
                  <button
                    onClick={() => openExportModal('BREAKER', bmActiveCriteria)}
                    disabled={bmRecords.length === 0}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
                    title="Generate targeted PDF report with filters"
                  >
                    <span>📥 Download PDF Report</span>
                  </button>
                  {canExportExcel(user?.role, user?.authority) && (
                    <button
                      onClick={() =>
                        handleExportExcel('BREAKER', displayedBmRecords, {
                          substation: bmSubstation || 'All Substations',
                          division: bmDivision,
                          datePeriod: bmActivePeriodLabel,
                        })
                      }
                      disabled={displayedBmRecords.length === 0}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
                      title="Export displayed Breaker records to Excel (.xlsx)"
                    >
                      <span>📊 Export to Excel (.xlsx)</span>
                    </button>
                  )}
                  <button
                    onClick={() =>
                      openPrintReport(
                        'BREAKER',
                        displayedBmRecords,
                        `UPPCL Breaker Maintenance Register${bmSubstation ? ` - ${bmSubstation}` : ''}`,
                        bmActiveCriteria
                      )
                    }
                    disabled={displayedBmRecords.length === 0}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1.5"
                    title="Preview printable report for current view"
                  >
                    <span>🖨️ Print View</span>
                  </button>
                </div>
              </div>

              {/* Date Filter (All Dates | Specific Date | Date Range) */}
              <RegisterDateFilterBar
                dateMode={bmDateMode}
                onDateModeChange={setBmDateMode}
                singleDate={bmSingleDate}
                onSingleDateChange={setBmSingleDate}
                fromDate={bmFromDate}
                onFromDateChange={setBmFromDate}
                toDate={bmToDate}
                onToDateChange={setBmToDate}
                uniqueDates={bmUniqueDates}
                totalCount={bmRecords.length}
                filteredCount={displayedBmRecords.length}
                accentColor="blue"
                normalizeDateKey={normalizeDateKey}
                countForDate={(d) => bmRecords.filter((r) => normalizeDateKey(r.date) === normalizeDateKey(d)).length}
              />

              {isLoadingBmRecords ? (
                <div className="py-12 text-center text-slate-500">
                  <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                  <p className="text-xs">Fetching Breaker Maintenance records...</p>
                </div>
              ) : bmRecords.length === 0 ? (
                <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
                  <p className="text-sm font-semibold">No Breaker Maintenance records logged yet.</p>
                  <p className="text-xs mt-1">Submit your first maintenance entry above.</p>
                </div>
              ) : displayedBmRecords.length === 0 ? (
                <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
                  <p className="text-sm font-semibold">No Breaker Maintenance records found for {bmActivePeriodLabel}</p>
                  <p className="text-xs mt-1">Adjust your date range/filter above or switch to &quot;All Dates&quot;.</p>
                </div>
              ) : (
                <div className="w-full overflow-hidden border border-slate-200 dark:border-white/10 rounded-2xl">
                  <table className="w-full table-fixed border-collapse text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold text-[11px]">
                      <tr>
                        <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Status</th>
                        <th className="w-[15%] px-3 py-3">Logged By</th>
                        <th className="w-[30%] px-3 py-3">Technical Details, Defect &amp; Action</th>
                        <th className="w-[21%] px-3 py-3">Review &amp; Remarks History</th>
                        <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {displayedBmRecords.map((rec) => {
                        const feederLabel = rec.feederName || rec.outgoingFeeder || rec.incomingFeeder || '—';
                        const hasTicket = Boolean(rec.ticketId && rec.ticketId !== '—');
                        const displayTicketId = resolveRecordTicketId(rec);
                        const statusText = hasTicket ? rec.ticketStatus || 'OPEN' : 'Direct Entry';
                        const statusClass = !hasTicket
                          ? 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-white/10'
                          : rec.ticketStatus?.includes('CLOSED')
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : rec.ticketStatus?.includes('ON HOLD')
                          ? 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/30'
                          : rec.ticketStatus?.includes('AWAITING')
                          ? 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/30'
                          : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30';

                        return (
                          <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                            {/* Col 1: Date, Sub-Station & Status (22%) */}
                            <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                              <div className="space-y-1">
                                <div className="font-bold text-slate-900 dark:text-white leading-snug">
                                  {rec.substation || '—'}
                                  {rec.division ? (
                                    <span className="font-normal text-[11px] text-slate-500"> ({rec.division})</span>
                                  ) : null}
                                </div>
                                <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400 break-words">
                                  {feederLabel}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 leading-tight break-all">
                                  {rec.id} • {rec.date} {rec.time || ''}
                                  {displayTicketId !== '—' ? ` • ${displayTicketId}` : ''}
                                </div>
                                <div>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block font-mono border ${statusClass}`}>
                                    {statusText}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Col 2: Logged By (15%) */}
                            <td className="px-3 py-3 align-top break-words whitespace-normal">
                              <div className="space-y-0.5">
                                <div className="font-medium text-slate-900 dark:text-white">{rec.officerName}</div>
                                <div className="text-[10px] text-slate-500 font-mono">{rec.role}</div>
                                {rec.actionTakenBy && (
                                  <div className="text-[10px] text-blue-500 font-medium break-words">
                                    Action: {rec.actionTakenBy}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Col 3: Technical Details, Defect & Action (30%) */}
                            <td
                              className="px-3 py-3 align-top break-words whitespace-normal text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                              title={[rec.defect, rec.materialRequired, rec.actionTaken].filter(Boolean).join(' • ')}
                            >
                              <div className="space-y-1 line-clamp-4">
                                <div>
                                  <span
                                    className={`inline-block px-1.5 py-0.5 mr-1.5 rounded font-bold text-[10px] ${
                                      rec.voltageLevel === '33KV'
                                        ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                                        : 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                                    }`}
                                  >
                                    {rec.voltageLevel || '11KV'}
                                  </span>
                                  <span>
                                    <strong>Defect:</strong> {rec.defect || '—'}
                                  </span>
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
                              </div>
                            </td>

                            {/* Col 4: Review & Remarks History (21%) */}
                            <td
                              className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed"
                              title={rec.supervisoryRemarks}
                            >
                              <div className="line-clamp-4">
                                {rec.supervisoryRemarks || <span className="text-slate-400 italic">Pending Review</span>}
                              </div>
                            </td>

                            {/* Col 5: Actions (12%) */}
                            <td className="pl-3 pr-4 py-3 text-right align-top">
                              {hasTicket && canResolveTickets && isTicketActive(rec.ticketStatus) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResolveModalTicket({
                                      rowIndex: rec.rowIndex,
                                      ticketId: resolveRecordTicketId(rec),
                                      module: 'BREAKER',
                                      substation: rec.substation,
                                      equipmentName: rec.feederName || rec.outgoingFeeder || rec.incomingFeeder,
                                      voltageLevel: rec.voltageLevel,
                                      defect: rec.defect,
                                      reportedBy: rec.defectReportedBy || rec.officerName,
                                      reportedByAuthority: rec.authority,
                                      date: rec.date,
                                      time: rec.time,
                                      ticketStatus: rec.ticketStatus,
                                      materialRequired: rec.materialRequired,
                                      actionTaken: rec.actionTaken,
                                      actionTakenBy: rec.actionTakenBy,
                                      jeRemark: rec.jeRemark,
                                      supervisionRemark: rec.supervisoryRemarks,
                                      remarkGivenBy: rec.remarkGivenBy,
                                      closedBy: rec.closedBy,
                                    });
                                    setIsResolveModalOpen(true);
                                  }}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-white text-xs font-semibold inline-flex items-center justify-center gap-1 shadow-sm ${
                                    canFinalClose && rec.ticketStatus === 'TICKET ON HOLD'
                                      ? 'bg-purple-600 hover:bg-purple-500'
                                      : 'bg-blue-600 hover:bg-blue-500'
                                  }`}
                                >
                                  <span>🛠️</span>
                                  <span>{canFinalClose && rec.ticketStatus === 'TICKET ON HOLD' ? 'Close' : 'Action'}</span>
                                </button>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-white/5 text-[10px] font-mono text-slate-500">
                                  {rec.ticketStatus?.includes('CLOSED') ? 'Closed' : 'Logged'}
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
          </div>
          );
        })()}

        {/* TAB 5: POWER TRANSFORMER MAINTENANCE & TESTING */}
        {activeTab === 'transformer_maint' && (() => {
          const isDistDefect = isDistributionDefectOnly(user?.role, user?.authority);
          const canResolveTickets = canResolveDefectTicket(user?.role, user?.authority);
          const canFinalClose = canFinalCloseTicket(user?.role, user?.authority);
          const openTransformerTickets = tmRecords.filter(
            (r) => isTicketActive(r.ticketStatus)
          );

          return (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="⚡"
              title={
                transformerSubTab === 'testing_preview'
                  ? 'Power Transformer Testing Proforma'
                  : 'Power Transformer Maintenance'
              }
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle={
                transformerSubTab === 'testing_preview'
                  ? 'Electrical Test Division Bareilly • Official 92-Row Diagnostic Schema covering Megger, Continuity, Open Circuit, Magnetization, Short Circuit & Interlocks.'
                  : 'Substation power transformer defect reporting, oil/silica servicing, and maintenance register.'
              }
              onBack={() => setActiveTab('dashboard')}
              onDownloadPdf={() => {
                if (transformerSubTab === 'testing_preview') {
                  testingProformaActionsRef.current?.downloadPdf();
                } else {
                  openExportModal('TRANSFORMER', tmActiveCriteria);
                }
              }}
              pdfDisabled={transformerSubTab === 'maintenance' && tmRecords.length === 0}
              pdfTitle={
                transformerSubTab === 'testing_preview'
                  ? 'Download Official Power Transformer Testing Proforma PDF'
                  : 'Generate and download filtered official UPPCL Power Transformer Maintenance PDF'
              }
              showExcel={canExportExcel(user?.role, user?.authority)}
              onExportExcel={() => {
                if (transformerSubTab === 'testing_preview') {
                  testingProformaActionsRef.current?.exportExcel();
                } else {
                  handleExportExcel('TRANSFORMER', displayedTmRecords, {
                    substation: tmSubstation || 'ALL SUB-STATIONS',
                    division: tmDivision || undefined,
                    subDivision: tmSubDivision || undefined,
                    transformerName: tmTransformerName || undefined,
                    datePeriod: tmActivePeriodLabel,
                  });
                }
              }}
              excelDisabled={transformerSubTab === 'maintenance' && displayedTmRecords.length === 0}
              excelTitle={
                transformerSubTab === 'testing_preview'
                  ? 'Export Official 92-Row Power Transformer Testing Proforma (.xlsx)'
                  : 'Export displayed Power Transformer Maintenance records to Excel (.xlsx)'
              }
              onPrintPreview={() => {
                if (transformerSubTab === 'testing_preview') {
                  testingProformaActionsRef.current?.printPreview();
                } else {
                  openPrintReport(
                    'TRANSFORMER',
                    displayedTmRecords,
                    `UPPCL Power Transformer Maintenance Register${tmSubstation ? ` - ${tmSubstation}` : ''}`,
                    tmActiveCriteria
                  );
                }
              }}
              printDisabled={transformerSubTab === 'maintenance' && displayedTmRecords.length === 0}
            />

            {/* Test Authority: Open & Pending Defect Tickets Queue (All Authorities) */}
            {canResolveTickets && (
              <div className="p-5 sm:p-6 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-lg">📬</span>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-cyan-950 dark:text-cyan-300">
                        Open &amp; Pending Defect Tickets (All Authorities)
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Open and pending power transformer defect tickets raised across Distribution and Test authorities.
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border border-cyan-500/30">
                    {openTransformerTickets.length} Open Ticket{openTransformerTickets.length === 1 ? '' : 's'}
                  </span>
                </div>

                {openTransformerTickets.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white/40 dark:bg-black/20 border border-cyan-500/20 text-center text-xs text-slate-600 dark:text-slate-400">
                    ✓ No open or pending defect tickets.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {openTransformerTickets.map((tkt) => (
                      <div
                        key={tkt.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-cyan-500/30 shadow-sm flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                                {resolveRecordTicketId(tkt)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                                  tkt.ticketStatus?.includes('CLOSED')
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                    : tkt.ticketStatus?.includes('ON HOLD')
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                                    : tkt.ticketStatus?.includes('AWAITING')
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                }`}
                              >
                                {tkt.ticketStatus || 'OPEN'}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {tkt.date} {tkt.time}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            📍 {tkt.substation} • {tkt.transformerName} {tkt.feederName ? `(${tkt.feederName})` : ''}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                            <div>
                              <strong className="text-cyan-600 dark:text-cyan-400 text-[10px] uppercase block">
                                Defect Identified:
                              </strong>
                              {tkt.defect}
                            </div>
                            {tkt.materialRequired && (
                              <div className="text-[11px] text-sky-400 pt-1 border-t border-white/5">
                                <strong>Material Req:</strong> {tkt.materialRequired}
                              </div>
                            )}
                            {tkt.actionTaken && (
                              <div className="text-[11px] text-emerald-400">
                                <strong>Action Taken:</strong> {tkt.actionTaken}
                              </div>
                            )}
                            {tkt.jeRemark && (
                              <div className="text-[11px] text-purple-300 italic">
                                <strong>JE (Test) Remark:</strong> {tkt.jeRemark}
                              </div>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span>
                              Reported by:{' '}
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {tkt.defectReportedBy || tkt.officerName}
                              </span>
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
                                tkt.authority === 'TEST'
                                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                                  : tkt.authority === 'ADMIN'
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {tkt.authority || 'DISTRIBUTION'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setResolveModalTicket({
                                rowIndex: tkt.rowIndex,
                                ticketId: resolveRecordTicketId(tkt),
                                module: 'TRANSFORMER',
                                substation: tkt.substation,
                                equipmentName: tkt.transformerName,
                                defect: tkt.defect,
                                reportedBy: tkt.defectReportedBy || tkt.officerName,
                                reportedByAuthority: tkt.authority,
                                date: tkt.date,
                                time: tkt.time,
                                ticketStatus: tkt.ticketStatus,
                                materialRequired: tkt.materialRequired,
                                actionTaken: tkt.actionTaken,
                                actionTakenBy: tkt.actionTakenBy,
                                jeRemark: tkt.jeRemark,
                                supervisionRemark: tkt.supervisoryRemarks,
                                remarkGivenBy: tkt.remarkGivenBy,
                                closedBy: tkt.closedBy,
                              });
                              setIsResolveModalOpen(true);
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white shadow transition-all flex items-center gap-1.5 ${
                              canFinalClose && tkt.ticketStatus === 'TICKET ON HOLD'
                                ? 'bg-purple-600 hover:bg-purple-500'
                                : tkt.ticketStatus === 'AWAITING MATERIAL'
                                ? 'bg-sky-600 hover:bg-sky-500'
                                : 'bg-cyan-600 hover:bg-cyan-500'
                            }`}
                          >
                            <span>{canFinalClose && tkt.ticketStatus === 'TICKET ON HOLD' ? '⚖️ Review & Final Close' : '🛠️ Work on Ticket'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab Navigation */}
            <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 w-fit">
              <button
                type="button"
                onClick={() => setTransformerSubTab('maintenance')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  transformerSubTab === 'maintenance'
                    ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🔧 Transformer Maintenance Register
              </button>
              <button
                type="button"
                onClick={() => setTransformerSubTab('testing_preview')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  transformerSubTab === 'testing_preview'
                    ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                ⚡ Power Transformer Testing Proforma
              </button>
            </div>

            {transformerSubTab === 'maintenance' ? (
              <>
                {(canFillTransformerTesting || canFillBreakerProblem) && (
                  <>
                    {tmSuccessMsg && (
                      <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3">
                        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span>{tmSuccessMsg}</span>
                      </div>
                    )}

                    {tmErrorMsg && (
                      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
                        {tmErrorMsg}
                      </div>
                    )}

                    <form onSubmit={handleTransformerSubmit} className="space-y-6">
                      {/* Step Card 1: Substation & Transformer Asset Selection */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                            01
                          </span>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            Sub-Station &amp; Transformer Asset Selection
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                          <div>
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                              Division
                            </label>
                            <select
                              value={tmDivision}
                              onChange={(e) => {
                                setTmDivision(e.target.value);
                                setTmSubDivision('');
                                setTmSubstation('');
                                setTmTransformerName('');
                                setTmFeederName('');
                              }}
                              required
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none"
                            >
                              <option value="">-- Select Division --</option>
                              {divisions.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                              Sub-division
                            </label>
                            <select
                              value={tmSubDivision}
                              disabled={!tmDivision}
                              onChange={(e) => {
                                setTmSubDivision(e.target.value);
                                setTmSubstation('');
                                setTmTransformerName('');
                                setTmFeederName('');
                              }}
                              required
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                            >
                              <option value="">-- Select Sub-Division --</option>
                              {tmSubDivisions.map((sd) => (
                                <option key={sd} value={sd}>
                                  {sd}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                              Substation
                            </label>
                            <select
                              value={tmSubstation}
                              disabled={!tmSubDivision}
                              onChange={(e) => {
                                setTmSubstation(e.target.value);
                                setTmTransformerName('');
                                setTmFeederName('');
                              }}
                              required
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                            >
                              <option value="">-- Select Substation --</option>
                              {tmSubstations.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Transformer Selection & Protected Feeder */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                Name of power transformer <span className="text-red-500">*</span>
                              </label>
                              {isLoadingTransformers ? (
                                <span className="text-[10px] text-cyan-500 animate-pulse">Loading Master Data...</span>
                              ) : tmSubstation ? (
                                <span
                                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                                    tmTransformersList.length > 0
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {tmTransformersList.length > 0
                                    ? `${tmTransformersList.length} Active in Master Data`
                                    : '0 in Master Data'}
                                </span>
                              ) : null}
                            </div>
                            <select
                              value={tmTransformerName}
                              disabled={!tmSubstation || isLoadingTransformers}
                              onChange={(e) => setTmTransformerName(e.target.value)}
                              required
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-white transition-all outline-none disabled:opacity-50"
                            >
                              <option value="">
                                {tmSubstation && !isLoadingTransformers && tmTransformersList.length === 0
                                  ? '-- No Active Transformer in Master Data --'
                                  : '-- Select Power Transformer --'}
                              </option>
                              {tmTransformersList.map((t) => (
                                <option key={t.id || t.name} value={t.name}>
                                  {t.name} {t.capacity ? `[${t.capacity}]` : ''}
                                </option>
                              ))}
                              <option value="__CUSTOM__">➕ Enter Custom Transformer Name</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                              Feeder name (Connected/Protected)
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={tmFeederName}
                                onChange={(e) => setTmFeederName(e.target.value)}
                                placeholder="e.g. 33kV Incoming or Transformer Bay 1"
                                className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                              />
                              {tmSubstationFeeders.length > 0 && (
                                <select
                                  onChange={(e) => {
                                    if (e.target.value) setTmFeederName(e.target.value);
                                  }}
                                  className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2 text-xs text-slate-700 dark:text-slate-300 max-w-[120px]"
                                  defaultValue=""
                                >
                                  <option value="" disabled>Feeders</option>
                                  {tmSubstationFeeders.map((f) => (
                                    <option key={f} value={f}>{f}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Fallback Custom Transformer Input if __CUSTOM__ is chosen */}
                        {(tmTransformerName === '__CUSTOM__' || (tmSubstation && tmTransformersList.length === 0 && !isLoadingTransformers)) && (
                          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                            {tmTransformersList.length === 0 && !isLoadingTransformers && (
                              <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                                ⚠️ No active Power Transformer found in the Master Data Sheet for <strong>{tmSubstation}</strong>. Please commission it in Power Transformer Testing (<strong>🆕 New T/F</strong>) first, or enter a custom name below:
                              </p>
                            )}
                            <label className="text-xs font-semibold text-cyan-800 dark:text-cyan-300 block">
                              Enter custom power transformer name:
                            </label>
                            <input
                              type="text"
                              required
                              value={tmCustomTransformer}
                              onChange={(e) => setTmCustomTransformer(e.target.value)}
                              placeholder="e.g. 10MVA T-1 (50Hz Dyn11 BHEL)"
                              className="w-full bg-white dark:bg-slate-950 border border-cyan-400/80 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none"
                            />
                          </div>
                        )}
                      </div>

                      {/* Step Card 2: Defect, Material Required, and Action Taken */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                            02
                          </span>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            Transformer Defect &amp; Maintenance Details
                          </h3>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                              Defect / Shortcoming / Problem in feeder <span className="text-red-500">*</span>
                            </label>
                            <textarea
                              rows={3}
                              required
                              value={tmDefect}
                              onChange={(e) => setTmDefect(e.target.value)}
                              placeholder="e.g. Oil level low in Conservator tank, silica gel pink/saturated, high temperature alarm during peak load."
                              className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                          </div>

                          {isDistDefect ? (
                            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                              <span className="text-base shrink-0">🔒</span>
                              <div className="leading-relaxed">
                                <p className="font-semibold text-amber-900 dark:text-amber-200">
                                  Distribution Authority Defect Logging
                                </p>
                                <p className="text-[11px] text-amber-700 dark:text-amber-300/80 mt-0.5">
                                  Submitting this entry raises an official Defect Ticket (<span className="font-mono font-medium">TKT-[YYYYMMDD]-[SUBSTATION]-[AUTO_INCREMENT]</span>) with status <strong>OPEN</strong>. Material specifications and rectification actions are completed by Test Authority (JE/AE Test).
                                </p>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div>
                                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                                  Material required for maintenance
                                </label>
                                <input
                                  type="text"
                                  value={tmMaterialRequired}
                                  onChange={(e) => setTmMaterialRequired(e.target.value)}
                                  placeholder="e.g. 200L Transformer Oil (IS 335), 5kg Blue Silica Gel, Cork Gasket sheet"
                                  className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                />
                              </div>

                              <div>
                                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                                  Action taken / Work done
                                </label>
                                <textarea
                                  rows={3}
                                  value={tmActionTaken}
                                  onChange={(e) => setTmActionTaken(e.target.value)}
                                  placeholder="e.g. Transformer oil topped up, BDV test conducted (found 58kV), silica gel replaced and breather oil cup refilled."
                                  className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 dark:focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white transition-all outline-none resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="submit"
                          disabled={isTmSubmitting || !tmDivision || !tmSubstation || (!tmTransformerName && !tmCustomTransformer)}
                          className="bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-8 py-3 rounded-xl transition-all shadow-md disabled:opacity-50 text-xs sm:text-sm flex items-center gap-2"
                        >
                          {isTmSubmitting ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                              <span>{isDistDefect ? 'Raising Defect Ticket...' : 'Recording to Sheet...'}</span>
                            </>
                          ) : isDistDefect ? (
                            <span>📢 Raise Defect Ticket (Distribution)</span>
                          ) : (
                            <span>Save to "POWER TRANSFORMER MAINTENANCE" Sheet</span>
                          )}
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {/* Logged Transformer Maintenance Register Table */}
                <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        📋 Logged Power Transformer Maintenance Register
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Live records from Google Sheets tab: "POWER TRANSFORMER MAINTENANCE SHEET".
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={loadTransformerRecords}
                        disabled={isLoadingTmRecords}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                      >
                        <span>🔄 Refresh</span>
                      </button>
                      <button
                        onClick={() => openExportModal('TRANSFORMER', tmActiveCriteria)}
                        disabled={tmRecords.length === 0}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
                        title="Generate targeted PDF report with filters"
                      >
                        <span>📥 Download PDF Report</span>
                      </button>
                      {canExportExcel(user?.role, user?.authority) && (
                        <button
                          onClick={() =>
                            handleExportExcel('TRANSFORMER', displayedTmRecords, {
                              substation: tmSubstation || 'All Substations',
                              division: tmDivision,
                              datePeriod: tmActivePeriodLabel,
                            })
                          }
                          disabled={displayedTmRecords.length === 0}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow"
                          title="Export displayed Transformer records to Excel (.xlsx)"
                        >
                          <span>📊 Export to Excel (.xlsx)</span>
                        </button>
                      )}
                      <button
                        onClick={() =>
                          openPrintReport(
                            'TRANSFORMER',
                            displayedTmRecords,
                            `UPPCL Power Transformer Maintenance Register${tmSubstation ? ` - ${tmSubstation}` : ''}`,
                            tmActiveCriteria
                          )
                        }
                        disabled={displayedTmRecords.length === 0}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1.5"
                        title="Preview printable report for current view"
                      >
                        <span>🖨️ Print View</span>
                      </button>
                    </div>
                  </div>

                  {/* Date Filter (All Dates | Specific Date | Date Range) */}
                  <RegisterDateFilterBar
                    dateMode={tmDateMode}
                    onDateModeChange={setTmDateMode}
                    singleDate={tmSingleDate}
                    onSingleDateChange={setTmSingleDate}
                    fromDate={tmFromDate}
                    onFromDateChange={setTmFromDate}
                    toDate={tmToDate}
                    onToDateChange={setTmToDate}
                    uniqueDates={tmUniqueDates}
                    totalCount={tmRecords.length}
                    filteredCount={displayedTmRecords.length}
                    accentColor="cyan"
                    normalizeDateKey={normalizeDateKey}
                    countForDate={(d) => tmRecords.filter((r) => normalizeDateKey(r.date) === normalizeDateKey(d)).length}
                  />

                  {isLoadingTmRecords ? (
                    <div className="py-12 text-center text-slate-500">
                      <div className="w-8 h-8 border-2 border-cyan-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                      <p className="text-xs">Fetching Transformer Maintenance records...</p>
                    </div>
                  ) : tmRecords.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
                      <p className="text-sm font-semibold">No Transformer Maintenance records logged yet.</p>
                      <p className="text-xs mt-1">Submit your first maintenance entry above.</p>
                    </div>
                  ) : displayedTmRecords.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/10 rounded-2xl">
                      <p className="text-sm font-semibold">No Transformer Maintenance records found for {tmActivePeriodLabel}</p>
                      <p className="text-xs mt-1">Adjust your date range/filter above or switch to &quot;All Dates&quot;.</p>
                    </div>
                  ) : (
                    <div className="w-full overflow-hidden border border-slate-200 dark:border-white/10 rounded-2xl">
                      <table className="w-full table-fixed border-collapse text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold text-[11px]">
                          <tr>
                            <th className="w-[22%] pl-4 pr-3 py-3">Date, Sub-Station &amp; Status</th>
                            <th className="w-[15%] px-3 py-3">Logged By</th>
                            <th className="w-[30%] px-3 py-3">Technical Details, Defect &amp; Action</th>
                            <th className="w-[21%] px-3 py-3">Review &amp; Remarks History</th>
                            <th className="w-[12%] pl-3 pr-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                          {displayedTmRecords.map((rec) => {
                            const hasTicket = Boolean(rec.ticketId && rec.ticketId !== '—');
                            const displayTicketId = resolveRecordTicketId(rec);
                            const statusText = hasTicket ? rec.ticketStatus || 'OPEN' : 'Direct Entry';
                            const statusClass = !hasTicket
                              ? 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-white/10'
                              : rec.ticketStatus?.includes('CLOSED')
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              : rec.ticketStatus?.includes('ON HOLD')
                              ? 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/30'
                              : rec.ticketStatus?.includes('AWAITING')
                              ? 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/30'
                              : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30';

                            return (
                              <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                                {/* Col 1: Date, Sub-Station & Status (22%) */}
                                <td className="pl-4 pr-3 py-3 align-top break-words whitespace-normal">
                                  <div className="space-y-1">
                                    <div className="font-bold text-slate-900 dark:text-white leading-snug">
                                      {rec.substation || '—'}
                                      {rec.division ? (
                                        <span className="font-normal text-[11px] text-slate-500"> ({rec.division})</span>
                                      ) : null}
                                    </div>
                                    <div className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 break-words">
                                      {rec.transformerName || '—'}
                                      {rec.feederName ? (
                                        <span className="font-normal text-slate-600 dark:text-slate-300"> • {rec.feederName}</span>
                                      ) : null}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-500 leading-tight break-all">
                                      {rec.id} • {rec.date} {rec.time || ''}
                                      {displayTicketId !== '—' ? ` • ${displayTicketId}` : ''}
                                    </div>
                                    <div>
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block font-mono border ${statusClass}`}>
                                        {statusText}
                                      </span>
                                    </div>
                                  </div>
                                </td>

                                {/* Col 2: Logged By (15%) */}
                                <td className="px-3 py-3 align-top break-words whitespace-normal">
                                  <div className="space-y-0.5">
                                    <div className="font-medium text-slate-900 dark:text-white">{rec.officerName}</div>
                                    <div className="text-[10px] text-slate-500 font-mono">{rec.role}</div>
                                    {rec.actionTakenBy && (
                                      <div className="text-[10px] text-cyan-600 dark:text-cyan-400 font-medium break-words">
                                        Action: {rec.actionTakenBy}
                                      </div>
                                    )}
                                  </div>
                                </td>

                                {/* Col 3: Technical Details, Defect & Action (30%) */}
                                <td
                                  className="px-3 py-3 align-top break-words whitespace-normal text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                                  title={[rec.defect, rec.materialRequired, rec.actionTaken].filter(Boolean).join(' • ')}
                                >
                                  <div className="space-y-1 line-clamp-4">
                                    <div>
                                      <strong>Defect:</strong> {rec.defect || '—'}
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
                                  </div>
                                </td>

                                {/* Col 4: Review & Remarks History (21%) */}
                                <td
                                  className="px-3 py-3 align-top break-words whitespace-normal text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed"
                                  title={rec.supervisoryRemarks}
                                >
                                  <div className="line-clamp-4">
                                    {rec.supervisoryRemarks || <span className="text-slate-400 italic">Pending Review</span>}
                                  </div>
                                </td>

                                {/* Col 5: Actions (12%) */}
                                <td className="pl-3 pr-4 py-3 text-right align-top">
                                  {hasTicket && canResolveTickets && isTicketActive(rec.ticketStatus) ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResolveModalTicket({
                                          rowIndex: rec.rowIndex,
                                          ticketId: resolveRecordTicketId(rec),
                                          module: 'TRANSFORMER',
                                          substation: rec.substation,
                                          equipmentName: rec.transformerName,
                                          defect: rec.defect,
                                          reportedBy: rec.defectReportedBy || rec.officerName,
                                          reportedByAuthority: rec.authority,
                                          date: rec.date,
                                          time: rec.time,
                                          ticketStatus: rec.ticketStatus,
                                          materialRequired: rec.materialRequired,
                                          actionTaken: rec.actionTaken,
                                          actionTakenBy: rec.actionTakenBy,
                                          jeRemark: rec.jeRemark,
                                          supervisionRemark: rec.supervisoryRemarks,
                                          remarkGivenBy: rec.remarkGivenBy,
                                          closedBy: rec.closedBy,
                                        });
                                        setIsResolveModalOpen(true);
                                      }}
                                      className={`w-full px-2.5 py-1.5 rounded-lg text-white text-xs font-semibold inline-flex items-center justify-center gap-1 shadow-sm ${
                                        canFinalClose && rec.ticketStatus === 'TICKET ON HOLD'
                                          ? 'bg-purple-600 hover:bg-purple-500'
                                          : 'bg-cyan-600 hover:bg-cyan-500'
                                      }`}
                                    >
                                      <span>🛠️</span>
                                      <span>{canFinalClose && rec.ticketStatus === 'TICKET ON HOLD' ? 'Close' : 'Action'}</span>
                                    </button>
                                  ) : (
                                    <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-white/5 text-[10px] font-mono text-slate-500">
                                      {rec.ticketStatus?.includes('CLOSED') ? 'Closed' : 'Logged'}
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
              </>
            ) : (
              /* Sub-tab 2: Power Transformer Testing Proforma Schema & Diagnostic Tool */
              <PowerTransformerTestingForm
                user={{
                  username: user?.username || '',
                  fullName: user?.fullName || '',
                  role: user?.role || '',
                  authority: user?.authority || '',
                }}
                masterSubstations={allSubstations}
                masterData={masterData}
                actionsRef={testingProformaActionsRef}
                onOpenPrintPreview={(recs) =>
                  openPrintReport(
                    'TESTING',
                    recs,
                    'UPPCL Power Transformer Testing Diagnostics Register'
                  )
                }
              />
            )}
          </div>
          );
        })()}

        {/* TAB 6: REVIEW & REMARKS WORKFLOW (CROSS-AUTHORITY ENFORCED & MANDATORY FILTERS) */}
        {activeTab === 'review' && (
          <div className="max-w-7xl w-full mx-auto">
            <ReviewDashboard
              masterData={masterData}
              externalTelemetryRecords={cachedAllTelemetryReadings || undefined}
              externalRelayRecords={relayProtectionRecords}
              externalBreakerRecords={bmRecords}
              externalTransformerRecords={tmRecords}
              onBack={() => setActiveTab('dashboard')}
              onRecordUpdated={() => {
                loadBreakerRecords();
                loadTransformerRecords();
                loadRelayProtectionRecords();
              }}
              onOpenReportModal={(type, title, records, criteria) => {
                setPrintModalType(type);
                setPrintModalTitle(title);
                setPrintModalRecords(records);
                setPrintCriteria(criteria);
                setPrintModalOpen(true);
              }}
            />
          </div>
        )}

        {/* TAB 7: MASTER DATA & USER CONFIGURATION (ADMIN ONLY) */}
        {activeTab === 'master' && (
          <div className="space-y-6 max-w-7xl w-full mx-auto">
            <WorkstationHeader
              icon="⚙️"
              title="Master Data & Users Configuration"
              roleBadge={`${user?.shortTitle || user?.role} (${user?.authority})`}
              subtitle="Add or manage Substation, Transformer, and Feeder assets in the Master_Data Google Sheet."
              onBack={() => setActiveTab('dashboard')}
            />
            {!canManageMasterData ? (
              <div className="p-8 rounded-3xl bg-red-500/10 border border-red-500/30 text-center max-w-md mx-auto">
                <span className="text-3xl block mb-2">🚫</span>
                <h3 className="text-lg font-bold text-red-600 dark:text-red-400">
                  Access Denied
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                  Master Data & User Configuration is restricted to System Administrators only.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-xl max-w-7xl w-full mx-auto">
                <div className="p-6 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-sm text-purple-700 dark:text-purple-300 flex items-center justify-between">
                  <div>
                    <p className="font-semibold">Full Administrative Console</p>
                    <p className="text-xs mt-1">
                      You can manage master assets, relay protection logs, and user roles.
                    </p>
                  </div>
                  <Link
                    href="/admin"
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
                  >
                    Open Dedicated Admin Portal →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 border-t border-slate-200 dark:border-white/5">
        UPPCL Sub-Station Operations &amp; Maintenance Portal
      </footer>

      {/* Officer Special Inspection Report (SIR) & Supervisory Review Modal */}
      {sirModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl my-8">
            <div className="flex items-start justify-between pb-4 border-b border-slate-200 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🛡️</span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    Officer Special Inspection Report (SIR)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Inspect Relay Protection entry #{sirModalRecord.id} and update Officer SIR (Column AD) / Supervisory Remarks (Column AE).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSirModalRecord(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Entry Technical Summary */}
            <div className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Substation</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{sirModalRecord.substation}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Incomer / Outgoing</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {sirModalRecord.incomingFeeder} → {sirModalRecord.outgoingFeeder}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Logged By</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {sirModalRecord.officerName} ({sirModalRecord.role}, {sirModalRecord.authority})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Date &amp; Time</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{sirModalRecord.date} {sirModalRecord.time}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px]">CTR:</span>
                  <span className="font-semibold text-cyan-600 dark:text-cyan-400">{sirModalRecord.ctr || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">O/C Settings:</span>
                  <span>I&gt; {sirModalRecord.i_pickup || '-'}, t&gt; {sirModalRecord.t_delay || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">E/F Settings:</span>
                  <span>Io&gt; {sirModalRecord.io_pickup || '-'}, to&gt; {sirModalRecord.to_delay || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Highsets:</span>
                  <span>I&gt;&gt; {sirModalRecord.i_highset || '-'}, Io&gt;&gt; {sirModalRecord.io_highset || '-'}</span>
                </div>
              </div>

              {(sirModalRecord.vr || sirModalRecord.ir || sirModalRecord.meterNumber) && (
                <div className="pt-2 border-t border-slate-200 dark:border-white/5 flex flex-wrap gap-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {sirModalRecord.meterNumber && <span>Meter: {sirModalRecord.meterNumber}</span>}
                  {(sirModalRecord.vr || sirModalRecord.vy || sirModalRecord.vb) && (
                    <span>Voltages: {sirModalRecord.vr || '-'}/{sirModalRecord.vy || '-'}/{sirModalRecord.vb || '-'} V</span>
                  )}
                  {(sirModalRecord.ir || sirModalRecord.iy || sirModalRecord.ib) && (
                    <span>Currents: {sirModalRecord.ir || '-'}/{sirModalRecord.iy || '-'}/{sirModalRecord.ib || '-'} A</span>
                  )}
                </div>
              )}

              {(sirModalRecord.tg2Sir || sirModalRecord.relayRemark) && (
                <div className="pt-2 border-t border-slate-200 dark:border-white/5 text-[11px] text-slate-600 dark:text-slate-300">
                  {sirModalRecord.tg2Sir && (
                    <p><strong className="text-slate-700 dark:text-slate-300">Field / TG2 SIR:</strong> {sirModalRecord.tg2Sir}</p>
                  )}
                  {sirModalRecord.relayRemark && (
                    <p><strong className="text-slate-700 dark:text-slate-300">Relay Remark:</strong> {sirModalRecord.relayRemark}</p>
                  )}
                </div>
              )}
            </div>

            {/* Cross-Authority Rule Check */}
            {!canRemarkOn(sirModalRecord.authority) ? (
              <div className="mt-5 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs">
                <strong>🚫 Cross-Authority Action Prohibited:</strong>
                <p className="mt-1">
                  Users under <strong>{user?.authority}</strong> Authority ({user?.role}) are not permitted to submit Officer SIR or remarks on entries submitted under <strong>{sirModalRecord.authority}</strong> Authority.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitSirModal} className="mt-5 space-y-4">
                {sirModalFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs ${
                      sirModalFeedback.type === 'success'
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        : 'bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {sirModalFeedback.message}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Officer SIR (Special Inspection Report / Status) — Column AD
                    </label>
                    <span className="text-[10px] text-slate-400">Synced to "Admin SIR" in Sheets</span>
                  </div>
                  <textarea
                    rows={2}
                    value={sirModalOfficerSir}
                    onChange={(e) => setSirModalOfficerSir(e.target.value)}
                    placeholder="e.g. Inspected on site, trip timing verified, relay healthy on secondary injection test..."
                    className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                  {/* Quick suggestion chips */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="text-[10px] text-slate-400 self-center">Quick Presets:</span>
                    {[
                      'Relay tested healthy, trip timings verified',
                      'Settings verified on site with secondary injection',
                      'Normal, Feeder on full load, Verified',
                      'Defect noted, calibration required',
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSirModalOfficerSir(chip)}
                        className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-cyan-50 dark:hover:bg-cyan-900/30 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Supervisory Remarks (Column AE)
                    </label>
                    <span className="text-[10px] text-slate-400">Audit &amp; Review Remarks</span>
                  </div>
                  <textarea
                    rows={2}
                    value={sirModalRemark}
                    onChange={(e) => setSirModalRemark(e.target.value)}
                    placeholder="Enter supervisory comments, approval notes, or instructions for field staff..."
                    className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/10 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSirModalRecord(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingSirModal}
                    className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition-all shadow-md disabled:opacity-50 flex items-center gap-2"
                  >
                    {isSubmittingSirModal ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        <span>Saving to Sheet...</span>
                      </>
                    ) : (
                      <span>Save Officer SIR &amp; Review</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Targeted PDF / Excel Export Filter Modal */}
      <MaintenancePdfExportModal
        isOpen={isPdfExportModalOpen}
        onClose={() => setIsPdfExportModalOpen(false)}
        initialScope={pdfExportScope}
        initialCriteria={pdfExportInitialCriteria}
        breakerRecords={bmRecords}
        transformerRecords={tmRecords}
        relayRecords={relayProtectionRecords}
        currentViewRecords={
          pdfExportScope === 'TRANSFORMER'
            ? displayedTmRecords
            : pdfExportScope === 'RELAY'
            ? displayedRelayRecords
            : displayedBmRecords
        }
        currentViewType={
          pdfExportScope === 'TRANSFORMER'
            ? 'TRANSFORMER'
            : pdfExportScope === 'RELAY'
            ? 'RELAY'
            : 'BREAKER'
        }
        availableSubstations={allSubstations}
        masterData={masterData}
        user={user}
        onPreview={handlePreviewFromExportModal}
      />

      {/* Official UPPCL Printable Maintenance Report Modal */}
      <PrintableReportModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={printModalTitle}
        reportType={printModalType}
        records={printModalRecords}
        userFullName={user?.fullName || user?.username}
        userRole={user?.roleTitle || user?.role}
        userAuthority={user?.authority}
        criteria={printCriteria}
      />

      {/* User Activity & Remarks History Modal */}
      <MyActivityModal
        isOpen={isActivityModalOpen}
        onClose={() => setIsActivityModalOpen(false)}
        onOpenPrintPreview={(title, recs) => openPrintReport('ACTIVITY', recs, title)}
      />

      {/* Test Authority Defect Ticket Resolution Modal */}
      <DefectTicketResolveModal
        isOpen={isResolveModalOpen}
        ticket={resolveModalTicket}
        onClose={() => {
          setIsResolveModalOpen(false);
          setResolveModalTicket(null);
        }}
        onResolved={() => {
          loadBreakerRecords();
          loadTransformerRecords();
        }}
      />
    </div>
  );
}
